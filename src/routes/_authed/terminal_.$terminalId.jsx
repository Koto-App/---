import { createFileRoute, Link } from "@tanstack/react-router";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { ArrowLeft, CheckCircle2, Delete, Maximize2, Minimize2, Nfc, QrCode, Wifi, XCircle } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { toast } from "sonner";
import { LogoMark } from "@/components/Brand";
import StatusBadge from "@/components/StatusBadge";
import { Button } from "@/components/ui/button";
import { setTerminalLocation } from "@/lib/kpay-fns";
import { cancelTerminalPayment, createTerminalPayment, getTerminalPayment, getTerminalScreen } from "@/lib/payment-fns";
import { fmtTime, money } from "@/lib/format";
import { cn } from "@/lib/utils";

export const Route = createFileRoute("/_authed/terminal_/$terminalId")({
  component: TerminalPage,
});

const KEYS = ["1", "2", "3", "4", "5", "6", "7", "8", "9", "00", "0", "del"];

function TerminalPage() {
  const { terminalId } = Route.useParams();
  const queryClient = useQueryClient();
  const screenFn = useServerFn(getTerminalScreen);
  const createFn = useServerFn(createTerminalPayment);
  const cancelFn = useServerFn(cancelTerminalPayment);
  const getFn = useServerFn(getTerminalPayment);
  const geoFn = useServerFn(setTerminalLocation);
  const shellRef = useRef(null);
  const [fullscreen, setFullscreen] = useState(false);

  const { data, isLoading, refetch } = useQuery({
    queryKey: ["terminal", terminalId],
    queryFn: () => screenFn({ data: { terminalId } }),
    refetchInterval: 15000,
  });

  const [amount, setAmount] = useState("");
  const [paymentId, setPaymentId] = useState(null);
  const [busy, setBusy] = useState(false);
  const [origin, setOrigin] = useState("");
  const [qrFailed, setQrFailed] = useState(false);

  useEffect(() => {
    setOrigin(window.location.origin);
  }, []);

  // Терминал сообщает банку свою точку — клиенты находят его в KPay по геолокации.
  useEffect(() => {
    if (!navigator.geolocation) return;
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        geoFn({ data: { terminalId, latitude: pos.coords.latitude, longitude: pos.coords.longitude } }).catch(() => null);
      },
      () => null,
      { enableHighAccuracy: true, timeout: 10000 },
    );
  }, [terminalId]);

  // Полноэкранный режим терминала: на iPhone системный Fullscreen API недоступен,
  // поэтому корпус разворачивается на весь экран средствами вёрстки — работает и в PWA.
  const toggleFullscreen = async () => {
    const next = !fullscreen;
    setFullscreen(next);
    try {
      if (next && shellRef.current?.requestFullscreen && !document.fullscreenElement) {
        await shellRef.current.requestFullscreen().catch(() => null);
      } else if (!next && document.fullscreenElement) {
        await document.exitFullscreen().catch(() => null);
      }
    } catch {
      /* в PWA на iOS системный API не нужен — экран уже развёрнут вёрсткой */
    }
  };

  useEffect(() => {
    if (data?.active?.id) setPaymentId(data.active.id);
  }, [data?.active?.id]);

  const { data: payment } = useQuery({
    queryKey: ["terminal-payment", paymentId],
    queryFn: () => getFn({ data: { paymentId } }),
    enabled: !!paymentId,
    refetchInterval: (query) =>
      ["pending", "processing"].includes(query.state.data?.status) ? 2500 : false,
  });

  const terminal = data?.terminal;
  const business = data?.business;

  const press = (key) => {
    if (key === "del") setAmount((v) => v.slice(0, -1));
    else setAmount((v) => (v.length >= 9 ? v : (v + key).replace(/^0+(?=\d)/, "")));
  };

  const create = async () => {
    setBusy(true);
    try {
      const created = await createFn({ data: { terminalId, amount: Number(amount) } });
      setPaymentId(created.id);
      setAmount("");
      await refetch();
    } catch (e) {
      toast.error(e.message || "Не удалось создать платёж");
    } finally {
      setBusy(false);
    }
  };

  const cancel = async () => {
    setBusy(true);
    try {
      await cancelFn({ data: { paymentId } });
      setPaymentId(null);
      await refetch();
    } catch (e) {
      toast.error(e.message || "Не удалось отменить");
    } finally {
      setBusy(false);
    }
  };

  const reset = async () => {
    setPaymentId(null);
    await queryClient.invalidateQueries();
  };

  if (isLoading) return <div className="h-96 animate-pulse rounded-3xl bg-secondary/60" />;
  if (!terminal) return <p className="py-10 text-center text-[13px] text-muted-foreground">Терминал не найден</p>;

  const status = payment?.status;
  const qrUrl =
    payment?.token && origin
      ? `https://api.qrserver.com/v1/create-qr-code/?size=360x360&margin=8&data=${encodeURIComponent(
          `${origin}/qr?token=${payment.token}`,
        )}`
      : "";

  return (
    <div className="mx-auto max-w-3xl">
      <div className="mb-4 flex items-center justify-between">
        <Link to="/business/terminals" className="inline-flex items-center gap-1.5 text-[12.5px] font-semibold text-muted-foreground hover:text-foreground">
          <ArrowLeft className="h-3.5 w-3.5" /> Терминалы
        </Link>
        <div className="flex items-center gap-2">
          <span className="inline-flex items-center gap-1.5 text-[11px] font-semibold text-emerald-600">
            <Wifi className="h-3.5 w-3.5" /> Подключён
          </span>
          <Button size="sm" variant="outline" className="gap-1.5" onClick={toggleFullscreen}>
            {fullscreen ? <Minimize2 className="h-3.5 w-3.5" /> : <Maximize2 className="h-3.5 w-3.5" />}
            {fullscreen ? "Свернуть" : "На весь экран"}
          </Button>
        </div>
      </div>

      {/* Корпус терминала */}
      <div
        ref={shellRef}
        className={`relative overflow-hidden border border-black/20 bg-[#141312] shadow-[0_30px_80px_-40px_rgba(0,0,0,0.8)] ${
          fullscreen ? "fixed inset-0 z-[80] flex items-center justify-center rounded-none p-2 sm:p-3" : "rounded-[32px] p-3 sm:p-4"
        }`}
      >
        {fullscreen && (
          <button
            type="button"
            onClick={toggleFullscreen}
            className="absolute right-3 top-3 z-20 flex items-center gap-1.5 rounded-full bg-white/15 px-3 py-1.5 text-[11px] font-semibold text-white backdrop-blur"
          >
            <Minimize2 className="h-3.5 w-3.5" /> Свернуть
          </button>
        )}
        <div className="rounded-[24px] bg-gradient-to-b from-[#1c1a18] to-[#121110] p-4 sm:p-6">
          <div className="flex items-start justify-between gap-3">
            <div>
              <div className="mb-1 flex items-center gap-2">
                <LogoMark size={22} className="ring-1 ring-white/20" />
                <p className="text-[10px] font-bold uppercase tracking-[0.3em] text-amber-400/80">КотоБанк</p>
              </div>
              <h1 className="mt-1 font-heading text-xl font-extrabold text-[#f6efe4] sm:text-2xl">
                {terminal.store_name || terminal.name}
              </h1>
              <p className="text-[11px] text-[#f6efe4]/60">
                {business?.name} · {terminal.code}
              </p>
            </div>
            <div className="text-right">
              <StatusBadge status={terminal.status} />
              <p className="mt-1 text-[10px] uppercase tracking-[0.14em] text-[#f6efe4]/50">{terminal.type}</p>
            </div>
          </div>

          {terminal.status === "blocked" && (
            <div className="mt-4 rounded-2xl border border-red-500/40 bg-red-500/15 px-4 py-3 text-center text-[12px] font-bold uppercase tracking-wider text-red-300">
              ОПЛАТА НЕВОЗМОЖНА. ТЕРМИНАЛ ЗАБЛОКИРОВАН БАНКОМ
            </div>
          )}

          {/* Экран */}
          <div className="mt-5 min-h-[380px] rounded-[20px] bg-[#0d0c0b] p-4 sm:p-6">
            {status === "success" ? (
              <div className="py-10 text-center">
                <div className="relative mx-auto flex h-20 w-20 items-center justify-center rounded-full bg-emerald-500/15">
                  <span className="kb-pulse-ring absolute inset-0 rounded-full border-2 border-emerald-400/40" />
                  <CheckCircle2 className="h-10 w-10 text-emerald-400" />
                </div>
                <p className="mt-5 font-heading text-2xl font-extrabold uppercase tracking-wide text-emerald-400">
                  Оплата успешна
                </p>
                <p className="kb-num mt-2 text-3xl font-extrabold text-[#f6efe4]">{money(payment.amount)}</p>
                <p className="mt-1 text-[11px] text-[#f6efe4]/50">
                  Заказ {payment.order_no} · комиссия {money(payment.commission || 0)}
                </p>
                <Button className="mt-6" onClick={reset}>
                  Новый платёж
                </Button>
              </div>
            ) : ["failed", "expired", "cancelled"].includes(status) ? (
              <div className="py-10 text-center">
                <XCircle className="mx-auto h-14 w-14 text-red-400" />
                <p className="mt-4 font-heading text-xl font-extrabold uppercase tracking-wide text-red-400">
                  Оплата не прошла
                </p>
                <p className="mt-2 text-[12px] text-[#f6efe4]/70">{payment?.fail_reason || "Операция отклонена"}</p>
                <Button className="mt-6" onClick={reset}>
                  Попробовать снова
                </Button>
              </div>
            ) : paymentId && payment ? (
              <div className="grid gap-5 sm:grid-cols-[auto_minmax(0,1fr)] sm:items-center">
                <div className="mx-auto rounded-2xl bg-white p-2.5">
                  {qrUrl && !qrFailed ? (
                    <img
                      src={qrUrl}
                      alt="QR-код для оплаты"
                      width={220}
                      height={220}
                      className="h-[220px] w-[220px]"
                      onError={() => setQrFailed(true)}
                    />
                  ) : (
                    <div className="flex h-[220px] w-[220px] flex-col items-center justify-center gap-2 bg-secondary px-3 text-center text-muted-foreground">
                      <QrCode className="h-8 w-8" />
                      <span className="break-all font-mono text-[9px] leading-tight">{payment.token}</span>
                    </div>
                  )}
                </div>
                <div>
                  <p className="text-[10px] uppercase tracking-[0.24em] text-amber-400/80">Ожидание оплаты</p>
                  <p className="kb-num mt-1 font-heading text-4xl font-extrabold text-[#f6efe4]">
                    {money(payment.amount)}
                  </p>
                  <p className="mt-1 text-[11.5px] text-[#f6efe4]/60">Заказ {payment.order_no}</p>
                  <div className="mt-3 rounded-xl bg-white/5 px-3 py-2">
                    <p className="text-[10px] uppercase tracking-[0.14em] text-[#f6efe4]/40">Код для KPay / QR</p>
                    <p className="mt-0.5 break-all font-mono text-[11px] text-[#f6efe4]/80">{payment.token}</p>
                  </div>
                  <div className="mt-3 flex items-center gap-2 text-[11px] text-[#f6efe4]/60">
                    <Nfc className="h-3.5 w-3.5" /> Клиент может оплатить через KPay или по QR
                  </div>
                  <Button variant="secondary" size="sm" className="mt-4" onClick={cancel} disabled={busy}>
                    Отменить платёж
                  </Button>
                </div>
              </div>
            ) : (
              <div>
                <p className="text-center text-[10px] uppercase tracking-[0.24em] text-amber-400/80">Сумма платежа</p>
                <p className="kb-num mt-2 text-center font-heading text-5xl font-extrabold text-[#f6efe4]">
                  {amount ? money(Number(amount)) : "0 ₽"}
                </p>
                <div className="mx-auto mt-5 grid max-w-xs grid-cols-3 gap-2">
                  {KEYS.map((k) => (
                    <button
                      key={k}
                      type="button"
                      onClick={() => press(k)}
                      className="flex h-12 items-center justify-center rounded-xl bg-white/5 text-[16px] font-bold text-[#f6efe4] transition-colors hover:bg-white/10 active:bg-white/15"
                    >
                      {k === "del" ? <Delete className="h-4 w-4" /> : k}
                    </button>
                  ))}
                </div>
                <Button
                  className="mx-auto mt-4 flex w-full max-w-xs items-center justify-center gap-2 bg-amber-500 text-black hover:bg-amber-400"
                  onClick={create}
                  disabled={busy || !Number(amount) || terminal.status !== "active"}
                >
                  <QrCode className="h-4 w-4" /> Создать платёж
                </Button>
                {terminal.status !== "active" && (
                  <p className="mt-2 text-center text-[11px] text-red-300">
                    Терминал неактивен — включите его в кабинете предпринимателя.
                  </p>
                )}
              </div>
            )}
          </div>

          <p className="mt-3 text-center text-[9px] font-semibold uppercase tracking-[0.16em] text-[#f6efe4]/35">
            КотоБанк · платёжный терминал · KPay
          </p>
        </div>
      </div>

      {/* История операций терминала */}
      <div className="mt-6">
        <h2 className="mb-2 text-[12px] font-bold uppercase tracking-[0.12em] text-muted-foreground">
          Последние операции
        </h2>
        <div className="divide-y divide-border overflow-hidden rounded-[calc(var(--radius)+6px)] border border-border bg-card">
          {(data?.payments || []).length === 0 && (
            <p className="px-4 py-6 text-center text-[12px] text-muted-foreground">Операций пока нет</p>
          )}
          {(data?.payments || []).slice(0, 8).map((p) => (
            <div key={p.id} className="flex items-center gap-3 px-4 py-2.5">
              <div className="min-w-0 flex-1">
                <p className="truncate text-[12.5px] font-semibold">{p.order_no}</p>
                <p className="text-[10.5px] text-muted-foreground">{fmtTime(p.paid_at || p.created_date)}</p>
              </div>
              <p className="kb-num text-[12.5px] font-bold">{money(p.amount)}</p>
              <StatusBadge status={p.status} />
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}