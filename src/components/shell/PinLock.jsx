import { useEffect, useState } from "react";
import { Delete, Loader2, LockKeyhole } from "lucide-react";
import { useServerFn } from "@tanstack/react-start";
import { LogoMark, BANK_NAME, APP_NAME } from "@/components/Brand";
import { verifyPin } from "@/lib/profile-fns";
import { cn } from "@/lib/utils";

const KEYS = ["1", "2", "3", "4", "5", "6", "7", "8", "9", "", "0", "del"];

export default function PinLock({ name, onUnlock }) {
  const verify = useServerFn(verifyPin);
  const [pin, setPin] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  const press = (key) => {
    if (busy) return;
    setError("");
    if (key === "del") return setPin((v) => v.slice(0, -1));
    if (pin.length >= 5) return;
    const next = pin + key;
    setPin(next);
    if (next.length === 5) submit(next);
  };

  const submit = async (value) => {
    setBusy(true);
    try {
      const res = await verify({ data: { pin: value } });
      if (res.ok) {
        onUnlock();
      } else {
        setError("Неверный PIN-код");
        setPin("");
      }
    } catch (e) {
      setError(e.message || "Не удалось проверить PIN");
      setPin("");
    } finally {
      setBusy(false);
    }
  };

  useEffect(() => {
    const onKey = (e) => {
      if (/^\d$/.test(e.key)) press(e.key);
      if (e.key === "Backspace") press("del");
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  });

  return (
    <div className="kb-fade-in fixed inset-0 z-[60] flex flex-col items-center justify-center bg-background px-6">
      <div className="pointer-events-none absolute -top-24 left-1/2 h-72 w-72 -translate-x-1/2 rounded-full bg-brand/15 blur-3xl" />
      <div className="relative flex flex-col items-center">
        <LogoMark size={64} className="kb-float shadow-lg" />
        <p className="mt-4 font-heading text-[17px] font-extrabold tracking-tight">{BANK_NAME}</p>
        <p className="text-[10px] font-semibold uppercase tracking-[0.22em] text-muted-foreground">{APP_NAME}</p>

        <p className="mt-8 text-[13px] font-semibold">
          {name ? `С возвращением, ${name}` : "Введите PIN-код"}
        </p>
        <p className="mt-1 flex items-center gap-1.5 text-[11.5px] text-muted-foreground">
          <LockKeyhole className="h-3.5 w-3.5" /> Пять цифр для входа в приложение
        </p>

        <div className="mt-6 flex gap-3">
          {[0, 1, 2, 3, 4].map((i) => (
            <span
              key={i}
              className={cn(
                "h-3 w-3 rounded-full border transition-all duration-200",
                i < pin.length ? "scale-110 border-brand bg-brand" : "border-border bg-transparent",
                error && "border-destructive",
              )}
            />
          ))}
        </div>
        <p className={cn("mt-3 h-4 text-[11.5px] font-semibold text-destructive", !error && "opacity-0")}>
          {error || "—"}
        </p>

        <div className="mt-2 grid w-[264px] grid-cols-3 gap-2.5">
          {KEYS.map((k, i) =>
            k === "" ? (
              <span key={`empty-${i}`} />
            ) : (
              <button
                key={k}
                type="button"
                onClick={() => press(k)}
                disabled={busy}
                className={cn(
                  "kb-tap flex h-[58px] items-center justify-center rounded-2xl border border-border bg-card text-[19px] font-bold",
                  "hover:border-brand/40 hover:bg-secondary active:bg-secondary",
                )}
              >
                {busy && k === "del" ? <Loader2 className="h-4 w-4 animate-spin" /> : k === "del" ? <Delete className="h-4 w-4" /> : k}
              </button>
            ),
          )}
        </div>
        <p className="mt-6 max-w-[260px] text-center text-[10.5px] leading-relaxed text-muted-foreground">
          Забыли PIN? Войдите заново по email и задайте новый код в настройках профиля.
        </p>
      </div>
    </div>
  );
}