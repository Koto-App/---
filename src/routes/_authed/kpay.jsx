import { createFileRoute, Link } from "@tanstack/react-router";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { motion, AnimatePresence } from "framer-motion";
import { CheckCircle2, Loader2, MapPin, Nfc, RefreshCw, ShieldCheck, Store, Wifi } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { toast } from "sonner";
import CardPicker from "@/components/CardPicker";
import { PageHeader } from "@/components/PageParts";
import { Button } from "@/components/ui/button";
import { kpayNearbyTerminals } from "@/lib/kpay-fns";
import { listKpayTerminals, payTerminalPayment } from "@/lib/payment-fns";
import { listCards } from "@/lib/server-fns";
import { money } from "@/lib/format";
import { cn } from "@/lib/utils";

export const Route = createFileRoute("/_authed/kpay")({
  component: KPayPage,
});

const STAGES = ["Поиск терминала", "Связь с терминалом", "Проверка карты", "Проведение платежа"];

function KPayPage() {
  const queryClient = useQueryClient();
  const nearbyFn = useServerFn(kpayNearbyTerminals);
  const fetchTerminals = useServerFn(listKpayTerminals);
  const fetchCards = useServerFn(listCards);
  const payFn = useServerFn(payTerminalPayment);

  const [coords, setCoords] = useState(null);
  const [geoState, setGeoState] = useState("idle"); // idle | asking | ok | denied
  const [nearby, setNearby] = useState([]);
  const [step, setStep] = useState("scan"); // scan | confirm | processing | success
  const [selected, setSelected] = useState(null);
  const [cardId, setCardId] = useState("");
  const [stage, setStage] = useState(0);
  const [result, setResult] = useState(null);
  const [manual, setManual] = useState(false);
  const timers = useRef([]);

  const { data: cards = [] } = useQuery({ queryKey: ["cards"], queryFn: () => fetchCards() });
  const { data: allTerminals = [] } = useQuery({
    queryKey: ["kpay-terminals"],
    queryFn: () => fetchTerminals(),
    enabled: manual,
    refetchInterval: manual ? 8000 : false,
  });
  const activeCards = cards.filter((c) => c.status === "active");

  useEffect(() => {
    if (activeCards.length && !cardId) setCardId(activeCards[0].id);
  }, [activeCards.length]);

  const askGeo = () => {
    if (!navigator.geolocation) {
      setGeoState("denied");
      setManual(true);
      return;
    }
    setGeoState("asking");
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        setCoords({ latitude: pos.coords.latitude, longitude: pos.coords.longitude });
        setGeoState("ok");
      },
      () => {
        setGeoState("denied");
        setManual(true);
      },
      { enableHighAccuracy: true, timeout: 10000, maximumAge: 5000 },
    );
  };

  useEffect(() => {
    if (step === "scan" && geoState === "idle") askGeo();
  }, [step]);

  useEffect(() => {
    if (!coords || step !== "scan") return;
    let alive = true;
    const tick = async () => {
      try {
        const found = await nearbyFn({ data: { ...coords, radius: 400 } });
        if (!alive) return;
        setNearby(found || []);
        if (found?.length && !selected) {
          setSelected(found[0]);
          setStep("confirm");
        }
      } catch {
        /* тихо игнорируем — повторим на следующем тике */
      }
    };
    tick();
    const id = setInterval(tick, 4000);
    return () => {
      alive = false;
      clearInterval(id);
    };
  }, [coords, step, selected]);

  const clearTimers = () => {
    timers.current.forEach(clearTimeout);
    timers.current = [];
  };

  const pay = async () => {
    if (!selected || !cardId) return;
    setStep("processing");
    setStage(0);
    timers.current = [
      setTimeout(() => setStage(1), 700),
      setTimeout(() => setStage(2), 1400),
      setTimeout(() => setStage(3), 2100),
    ];
    try {
      const res = await payFn({ data: { paymentId: selected.pending.id, cardId, channel: "kpay" } });
      setResult(res.payment);
      setStep("success");
      await queryClient.invalidateQueries();
    } catch (e) {
      toast.error(e.message || "Оплата не прошла");
      setStep("scan");
      setSelected(null);
    } finally {
      clearTimers();
    }
  };

  const reset = () => {
    setStep("scan");
    setSelected(null);
    setResult(null);
    setNearby([]);
  };

  const pickTerminal = (terminal) => {
    setSelected(terminal);
    setStep("confirm");
  };

  if (step === "success" && result) {
    return (
      <div className="mx-auto max-w-md py-8 text-center">
        <motion.div
          initial={{ scale: 0.5, opacity: 0 }}
          animate={{ scale: 1, opacity: 1 }}
          transition={{ type: "spring", stiffness: 200, damping: 14 }}
          className="relative mx-auto flex h-24 w-24 items-center justify-center rounded-full bg-emerald-500/10"
        >
          <span className="kb-pulse-ring absolute inset-0 rounded-full border-2 border-emerald-500/40" />
          <CheckCircle2 className="h-12 w-12 text-emerald-600" />
        </motion.div>
        <p className="mt-5 text-[11px] font-bold uppercase tracking-[0.3em] text-brand">KPay</p>
        <h1 className="mt-1 font-heading text-2xl font-extrabold">Оплачено</h1>
        <p className="mt-1 text-[12.5px] text-muted-foreground">{result.store_name}</p>
        <p className="kb-num mt-3 font-heading text-4xl font-extrabold">{money(result.amount)}</p>
        <div className="mt-5 space-y-1.5 rounded-2xl border border-border bg-card p-4 text-left text-[12px]">
          <Row label="Комиссия банка" value={`${money(result.commission)} (${result.percent}%)`} />
          <Row label="Заказ" value={result.order_no} />
        </div>
        <div className="mt-6 flex justify-center gap-2">
          <Button onClick={reset}>Новая оплата</Button>
          <Link to="/history">
            <Button variant="secondary">История</Button>
          </Link>
        </div>
      </div>
    );
  }

  if (step === "processing") {
    return (
      <div className="mx-auto max-w-md py-10">
        <div className="relative mx-auto flex h-28 w-28 items-center justify-center rounded-full bg-brand-soft">
          <span className="kb-radar absolute inset-0 rounded-full border-2 border-brand/40" />
          <span className="kb-radar absolute inset-0 rounded-full border-2 border-brand/25" style={{ animationDelay: "0.9s" }} />
          <Nfc className="h-11 w-11 animate-pulse text-brand" />
        </div>
        <h1 className="mt-6 text-center font-heading text-xl font-extrabold">Проводим оплату</h1>
        <p className="mt-1 text-center text-[12.5px] text-muted-foreground">{selected?.store_name}</p>
        <div className="mt-6 space-y-2 rounded-2xl border border-border bg-card p-4">
          {STAGES.map((s, i) => (
            <div key={s} className="flex items-center gap-2.5 text-[12.5px]">
              {i < stage ? (
                <CheckCircle2 className="h-4 w-4 text-emerald-600" />
              ) : i === stage ? (
                <Loader2 className="h-4 w-4 animate-spin text-brand" />
              ) : (
                <span className="h-4 w-4 rounded-full border border-border" />
              )}
              <span className={i <= stage ? "font-semibold" : "text-muted-foreground"}>{s}</span>
            </div>
          ))}
        </div>
      </div>
    );
  }

  if (step === "confirm" && selected) {
    return (
      <div className="mx-auto max-w-md">
        <motion.div
          initial={{ opacity: 0, y: 18 }}
          animate={{ opacity: 1, y: 0 }}
          className="rounded-[calc(var(--radius)+10px)] border border-border bg-card p-5"
        >
          <div className="flex items-center gap-3">
            <span className="flex h-11 w-11 items-center justify-center rounded-2xl bg-brand-soft text-brand">
              <Store className="h-5 w-5" />
            </span>
            <div className="min-w-0">
              <p className="truncate font-heading text-[15px] font-extrabold">{selected.store_name}</p>
              <p className="truncate text-[11px] text-muted-foreground">
                {selected.business_name} · {selected.distance != null ? `${selected.distance} м от вас` : selected.code}
              </p>
            </div>
          </div>

          <p className="kb-num mt-5 text-center font-heading text-4xl font-extrabold tracking-tight">
            {money(selected.pending?.amount)}
          </p>
          <p className="mt-1 text-center text-[11px] text-muted-foreground">Заказ {selected.pending?.order_no}</p>

          <div className="mt-5 space-y-2">
            <p className="kb-label">Карта оплаты</p>
            <CardPicker cards={activeCards} value={cardId} onChange={setCardId} />
          </div>

          <Button className="mt-5 w-full gap-2" onClick={pay} disabled={!cardId}>
            <Nfc className="h-4 w-4" /> Оплатить {money(selected.pending?.amount)}
          </Button>
          <Button variant="ghost" className="mt-2 w-full" onClick={reset}>
            Отмена
          </Button>
          <p className="mt-3 flex items-center justify-center gap-1.5 text-[10.5px] text-muted-foreground">
            <ShieldCheck className="h-3 w-3" /> Терминал найден по геолокации — оплата защищена
          </p>
        </motion.div>
      </div>
    );
  }

  return (
    <div>
      <PageHeader
        title="KPay"
        subtitle="Бесконтактная оплата: телефон сам найдёт терминал рядом"
        action={
          <Button variant="ghost" size="sm" className="gap-1.5" onClick={() => { setManual(true); askGeo(); }}>
            <RefreshCw className="h-4 w-4" /> Обновить
          </Button>
        }
      />

      <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_320px]">
        <div className="relative overflow-hidden rounded-[calc(var(--radius)+12px)] border border-border bg-card p-8 text-center">
          <div className="pointer-events-none absolute inset-0 bg-[radial-gradient(70%_60%_at_50%_0%,hsl(var(--brand)/0.12),transparent)]" />
          <div className="relative mx-auto flex h-44 w-44 items-center justify-center">
            {[0, 1, 2].map((i) => (
              <span
                key={i}
                className="kb-radar absolute inset-0 rounded-full border border-brand/35"
                style={{ animationDelay: `${i * 0.8}s` }}
              />
            ))}
            <span className="flex h-24 w-24 items-center justify-center rounded-full bg-brand-soft">
              <Nfc className="h-11 w-11 animate-pulse text-brand" />
            </span>
          </div>

          <AnimatePresence mode="wait">
            <motion.div
              key={geoState}
              initial={{ opacity: 0, y: 8 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0 }}
              className="relative"
            >
              <h1 className="mt-6 font-heading text-[22px] font-extrabold leading-tight">
                {geoState === "asking" ? "Определяем геопозицию…" : "Поднесите устройство к терминалу"}
              </h1>
              <p className="mx-auto mt-2 max-w-sm text-[12.5px] leading-relaxed text-muted-foreground">
                {geoState === "denied"
                  ? "Ничего страшного — геолокация нужна только чтобы найти терминал рядом с вами. Оплатить можно и без неё: отсканируйте QR-код на терминале или введите его код вручную."
                  : "KPay ищет терминалы со счётом к оплате в радиусе 400 метров. Держите телефон рядом с терминалом кассира."}
              </p>
              <div className="mt-4 flex flex-wrap items-center justify-center gap-2 text-[11px] text-muted-foreground">
                <span className="inline-flex items-center gap-1.5 rounded-full bg-secondary px-2.5 py-1">
                  <MapPin className="h-3 w-3 text-brand" />
                  {geoState === "ok" ? "геолокация включена" : geoState === "denied" ? "геолокация недоступна" : "запрашиваем доступ"}
                </span>
                <span className="inline-flex items-center gap-1.5 rounded-full bg-secondary px-2.5 py-1">
                  <Wifi className="h-3 w-3 text-brand" />
                  найдено терминалов: {nearby.length}
                </span>
              </div>
              {geoState === "denied" && (
                <Button className="mt-4 gap-1.5" onClick={askGeo}>
                  <MapPin className="h-4 w-4" /> Разрешить геолокацию
                </Button>
              )}
            </motion.div>
          </AnimatePresence>
        </div>

        <div className="space-y-3">
          <div className="rounded-[calc(var(--radius)+4px)] border border-border bg-card p-4">
            <p className="text-[12px] font-bold">Терминалы рядом</p>
            {geoState === "denied" && (
              <p className="mt-2 rounded-xl border border-dashed border-border px-3 py-4 text-center text-[11.5px] text-muted-foreground">
                Поиск рядом выключен без геолокации. На оплату это не влияет — отсканируйте QR-код терминала или введите его код.
              </p>
            )}
            <div className="mt-2 space-y-2">
              {geoState !== "denied" && nearby.length === 0 && (
                <p className="rounded-xl border border-dashed border-border px-3 py-4 text-center text-[11.5px] text-muted-foreground">
                  Пока нет терминалов со счётом к оплате. Попросите кассира выставить сумму.
                </p>
              )}
              {geoState !== "denied" && nearby.map((t) => (
                <button
                  key={t.id}
                  type="button"
                  onClick={() => pickTerminal(t)}
                  className="flex w-full items-center gap-2.5 rounded-xl border border-border bg-background px-3 py-2.5 text-left transition-colors hover:border-brand/50"
                >
                  <Store className="h-4 w-4 shrink-0 text-brand" />
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-[12px] font-semibold">{t.store_name}</p>
                    <p className="truncate text-[10.5px] text-muted-foreground">{t.distance} м · {t.code}</p>
                  </div>
                  <span className="kb-num text-[12px] font-bold">{money(t.pending.amount)}</span>
                </button>
              ))}
            </div>
          </div>

          <div className="rounded-[calc(var(--radius)+4px)] border border-border bg-card p-4">
            <button
              type="button"
              onClick={() => setManual((v) => !v)}
              className="text-[12px] font-semibold text-brand hover:underline"
            >
              {manual ? "Скрыть список всех терминалов" : "Выбрать терминал вручную"}
            </button>
            {manual && (
              <div className="mt-2 space-y-1.5">
                {allTerminals.map((t) => (
                  <button
                    key={t.id}
                    type="button"
                    disabled={!t.pending}
                    onClick={() => pickTerminal(t)}
                    className={cn(
                      "flex w-full items-center justify-between gap-2 rounded-lg px-2.5 py-2 text-left text-[11.5px]",
                      t.pending ? "bg-secondary/60 hover:bg-secondary" : "opacity-50",
                    )}
                  >
                    <span className="truncate">{t.store_name}</span>
                    <span className="kb-num shrink-0 font-semibold">
                      {t.pending ? money(t.pending.amount) : "нет счёта"}
                    </span>
                  </button>
                ))}
                {allTerminals.length === 0 && (
                  <p className="text-[11.5px] text-muted-foreground">Терминалов нет.</p>
                )}
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}

function Row({ label, value }) {
  return (
    <div className="flex items-center justify-between gap-3 border-b border-border pb-1.5 last:border-0 last:pb-0">
      <span className="text-muted-foreground">{label}</span>
      <span className="font-semibold">{value}</span>
    </div>
  );
}