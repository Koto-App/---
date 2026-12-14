import { createFileRoute, Link } from "@tanstack/react-router";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { Landmark, PiggyBank, Plus } from "lucide-react";
import { useState } from "react";
import { toast } from "sonner";
import { AccountSelect } from "@/components/AccountParts";
import { EmptyState, PageHeader, Section } from "@/components/PageParts";
import StatusBadge from "@/components/StatusBadge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { applyCredit, calcCreditPreview, getCreditsData, payCredit } from "@/lib/credits-fns";
import { fmtDate, money, plural } from "@/lib/format";
import { cn } from "@/lib/utils";

export const Route = createFileRoute("/_authed/credits")({
  component: CreditsPage,
});

const TYPES = [
  { value: "consumer", label: "Потребительский" },
  { value: "installment", label: "Рассрочка" },
  { value: "auto", label: "Автокредит" },
  { value: "mortgage", label: "Ипотека RP" },
  { value: "business", label: "Бизнес-кредит" },
];

function CreditsPage() {
  const queryClient = useQueryClient();
  const fetchData = useServerFn(getCreditsData);
  const applyFn = useServerFn(applyCredit);
  const payFn = useServerFn(payCredit);
  const previewFn = useServerFn(calcCreditPreview);
  const { data, isLoading } = useQuery({ queryKey: ["credits"], queryFn: () => fetchData() });

  const accounts = data?.accounts || [];
  const credits = data?.credits || [];
  const baseRate = data?.baseRate || 18;

  const [type, setType] = useState("consumer");
  const [amount, setAmount] = useState("100000");
  const [term, setTerm] = useState("12");
  const [purpose, setPurpose] = useState("");
  const [preview, setPreview] = useState(null);
  const [accountId, setAccountId] = useState("");
  const [busy, setBusy] = useState(false);

  const calc = async () => {
    try {
      const res = await previewFn({ data: { amount: Number(amount), term_months: Number(term), rate: baseRate } });
      setPreview(res);
    } catch (e) {
      toast.error(e.message || "Не удалось рассчитать");
    }
  };

  const submit = async () => {
    setBusy(true);
    try {
      await applyFn({ data: { type, amount: Number(amount), term_months: Number(term), purpose } });
      toast.success("Заявка отправлена на рассмотрение");
      setPurpose("");
      await queryClient.invalidateQueries();
    } catch (e) {
      toast.error(e.message || "Не удалось отправить заявку");
    } finally {
      setBusy(false);
    }
  };

  const pay = async (credit) => {
    setBusy(true);
    try {
      await payFn({ data: { creditId: credit.id, accountId: accountId || accounts[0]?.id } });
      toast.success("Платёж по кредиту выполнен");
      await queryClient.invalidateQueries();
    } catch (e) {
      toast.error(e.message || "Платёж не прошёл");
    } finally {
      setBusy(false);
    }
  };

  const active = credits.filter((c) => c.status === "active");
  const requests = credits.filter((c) => ["submitted", "review", "approved"].includes(c.status));
  const closed = credits.filter((c) => ["closed", "rejected"].includes(c.status));

  return (
    <div>
      <PageHeader title="Кредиты" subtitle="Кредиты и рассрочка КотоБанка" />

      <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_380px]">
        <div className="space-y-6">
          <Section title="Мои кредиты">
            {isLoading ? (
              <div className="h-40 animate-pulse rounded-2xl bg-secondary/60" />
            ) : active.length === 0 ? (
              <EmptyState icon={Landmark} title="Действующих кредитов нет" description="Подайте заявку — администратор рассмотрит её." />
            ) : (
              <div className="space-y-3">
                {active.map((c) => {
                  const total = Number(c.approved_amount || c.amount);
                  const paid = Number(c.paid_amount || 0);
                  const pct = Math.min(100, Math.round((paid / total) * 100));
                  return (
                    <div key={c.id} className="rounded-[calc(var(--radius)+4px)] border border-border bg-card p-4">
                      <div className="flex items-start justify-between gap-3">
                        <div>
                          <p className="text-[13.5px] font-bold">{TYPES.find((t) => t.value === c.type)?.label || "Кредит"}</p>
                          <p className="text-[11px] text-muted-foreground">
                            №{String(c.id).slice(-6).toUpperCase()} · {c.approved_term || c.term_months}{" "}
                            {plural(c.approved_term || c.term_months, "месяц", "месяца", "месяцев")} · {c.approved_rate || c.rate}%
                          </p>
                        </div>
                        <StatusBadge status={c.status} />
                      </div>
                      <div className="mt-3 grid grid-cols-3 gap-2 text-[11.5px]">
                        <div>
                          <p className="text-muted-foreground">Остаток</p>
                          <p className="kb-num font-bold">{money(c.remaining)}</p>
                        </div>
                        <div>
                          <p className="text-muted-foreground">Платёж</p>
                          <p className="kb-num font-bold">{money(c.monthly_payment || 0)}</p>
                        </div>
                        <div>
                          <p className="text-muted-foreground">Следующий</p>
                          <p className="font-bold">{c.next_payment_date ? fmtDate(c.next_payment_date) : "—"}</p>
                        </div>
                      </div>
                      <div className="mt-3 h-1.5 overflow-hidden rounded-full bg-secondary">
                        <div className="h-full rounded-full bg-brand" style={{ width: `${pct}%` }} />
                      </div>
                      <div className="mt-3 flex flex-wrap items-center gap-2">
                        <AccountSelect accounts={accounts} value={accountId || accounts[0]?.id || ""} onChange={setAccountId} className="max-w-[220px] py-2 text-[12px]" />
                        <Button size="sm" onClick={() => pay(c)} disabled={busy}>
                          Оплатить платёж
                        </Button>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </Section>

          {requests.length > 0 && (
            <Section title="Заявки на рассмотрении">
              <div className="space-y-2">
                {requests.map((c) => (
                  <div key={c.id} className="flex items-center justify-between gap-3 rounded-xl border border-border bg-card px-3.5 py-2.5">
                    <div className="min-w-0">
                      <p className="truncate text-[12.5px] font-semibold">{TYPES.find((t) => t.value === c.type)?.label}</p>
                      <p className="text-[11px] text-muted-foreground">
                        {money(c.amount)} · {c.term_months} мес · {fmtDate(c.created_date)}
                      </p>
                    </div>
                    <StatusBadge status={c.status} />
                  </div>
                ))}
              </div>
            </Section>
          )}

          {closed.length > 0 && (
            <Section title="Архив">
              <div className="space-y-2">
                {closed.map((c) => (
                  <div key={c.id} className="flex items-center justify-between gap-3 rounded-xl border border-border bg-card px-3.5 py-2.5">
                    <div className="min-w-0">
                      <p className="truncate text-[12.5px] font-semibold">{TYPES.find((t) => t.value === c.type)?.label}</p>
                      <p className="text-[11px] text-muted-foreground">{money(c.approved_amount || c.amount)}</p>
                    </div>
                    <StatusBadge status={c.status} />
                  </div>
                ))}
              </div>
            </Section>
          )}
        </div>

        <div className="space-y-4">
          <div className="rounded-[calc(var(--radius)+8px)] border border-border bg-card p-5">
            <p className="kb-label">Заявка на кредит</p>
            <div className="mt-3 space-y-3">
              <div className="space-y-1.5">
                <Label>Тип</Label>
                <select
                  value={type}
                  onChange={(e) => setType(e.target.value)}
                  className="w-full rounded-xl border border-input bg-background px-3.5 py-2.5 text-[13px] outline-none focus:border-brand"
                >
                  {TYPES.map((t) => (
                    <option key={t.value} value={t.value}>
                      {t.label}
                    </option>
                  ))}
                </select>
              </div>
              <div className="space-y-1.5">
                <Label>Сумма, ₽</Label>
                <Input type="number" value={amount} onChange={(e) => setAmount(e.target.value)} />
              </div>
              <div className="space-y-1.5">
                <Label>Срок, месяцев</Label>
                <Input type="number" value={term} onChange={(e) => setTerm(e.target.value)} />
              </div>
              <div className="space-y-1.5">
                <Label>Цель</Label>
                <Input value={purpose} onChange={(e) => setPurpose(e.target.value)} placeholder="Необязательно" />
              </div>

              <Button variant="secondary" className="w-full" onClick={calc} disabled={!Number(amount) || !Number(term)}>
                Рассчитать платёж
              </Button>

              {preview && (
                <div className="rounded-xl bg-secondary/60 p-3 text-[12px]">
                  <div className="flex justify-between">
                    <span className="text-muted-foreground">Платёж в месяц</span>
                    <span className="kb-num font-bold">{money(preview.monthly)}</span>
                  </div>
                  <div className="mt-1 flex justify-between">
                    <span className="text-muted-foreground">Переплата</span>
                    <span className="kb-num font-bold">{money(preview.overpay)}</span>
                  </div>
                  <p className="mt-2 text-[10.5px] text-muted-foreground">Ставка {baseRate}% годовых, настраивается банком.</p>
                </div>
              )}

              <Button className="w-full" onClick={submit} disabled={busy || !Number(amount) || !Number(term)}>
                Подать заявку
              </Button>
            </div>
          </div>

          <div className="rounded-xl border border-border bg-secondary/50 p-4 text-[11.5px] leading-relaxed text-muted-foreground">
            Кредит выдаётся только виртуальными средствами. Решение принимает кредитный менеджер в
            административной панели — после одобрения сумма зачисляется на основной счёт.
          </div>
        </div>
      </div>
    </div>
  );
}