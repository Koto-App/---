import { useState } from "react";
import { useServerFn } from "@tanstack/react-start";
import { KeyRound, Loader2 } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { changePin } from "@/lib/profile-fns";

export default function PinChangeCard({ pinSet }) {
  const saveFn = useServerFn(changePin);
  const [open, setOpen] = useState(false);
  const [current, setCurrent] = useState("");
  const [next, setNext] = useState("");
  const [busy, setBusy] = useState(false);

  const save = async () => {
    setBusy(true);
    try {
      await saveFn({ data: { currentPin: current || undefined, newPin: next } });
      toast.success("PIN-код обновлён");
      setOpen(false);
      setCurrent("");
      setNext("");
    } catch (e) {
      toast.error(e.message || "Не удалось изменить PIN");
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="rounded-[calc(var(--radius)+4px)] border border-border bg-card p-4">
      <div className="flex items-start justify-between gap-3">
        <div>
          <p className="flex items-center gap-1.5 text-[12.5px] font-semibold">
            <KeyRound className="h-4 w-4 text-brand" /> PIN-код входа
          </p>
          <p className="mt-1 text-[11.5px] leading-relaxed text-muted-foreground">
            {pinSet
              ? "Пять цифр, которые приложение спрашивает при каждом открытии."
              : "PIN-код ещё не задан — установите его для защиты входа."}
          </p>
        </div>
        <Button size="sm" variant="outline" onClick={() => setOpen((v) => !v)}>
          {pinSet ? "Изменить" : "Задать"}
        </Button>
      </div>

      {open && (
        <div className="mt-3 space-y-2.5">
          {pinSet && (
            <div className="space-y-1.5">
              <Label>Текущий PIN</Label>
              <Input
                value={current}
                onChange={(e) => setCurrent(e.target.value.replace(/\D/g, "").slice(0, 5))}
                inputMode="numeric"
                placeholder="•••••"
                className="tracking-[0.4em]"
              />
            </div>
          )}
          <div className="space-y-1.5">
            <Label>Новый PIN (5 цифр)</Label>
            <Input
              value={next}
              onChange={(e) => setNext(e.target.value.replace(/\D/g, "").slice(0, 5))}
              inputMode="numeric"
              placeholder="•••••"
              className="tracking-[0.4em]"
            />
          </div>
          <Button size="sm" onClick={save} disabled={busy || next.length !== 5 || (pinSet && current.length !== 5)}>
            {busy ? <Loader2 className="h-4 w-4 animate-spin" /> : "Сохранить PIN"}
          </Button>
        </div>
      )}
    </div>
  );
}