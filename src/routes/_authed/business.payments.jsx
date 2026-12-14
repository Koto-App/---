import { createFileRoute } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { Percent, Receipt, Wallet } from "lucide-react";
import { useState } from "react";
import { PageHeader, Section, StatCard } from "@/components/PageParts";
import StatusBadge from "@/components/StatusBadge";
import { getBusinessData } from "@/lib/business-fns";
import { fmtDateTime, money } from "@/lib/format";
import { cn } from "@/lib/utils";

export const Route = createFileRoute("/_authed/business/payments")({
  component: BusinessPaymentsPage,
});

function BusinessPaymentsPage() {
  const fetchBusiness = useServerFn(getBusinessData);
  const { data, isLoading } = useQuery({ queryKey: ["business"], queryFn: () => fetchBusiness() });
  const [tab, setTab] = useState("payments");

  if (isLoading) return <div className="h-64 animate-pulse rounded-2xl bg-secondary/60" />;
  const stats = data?.stats || {};
  const payments = data?.payments || [];
  const transactions = data?.transactions || [];

  return (
    <div>
      <PageHeader title="История платежей" subtitle="Поступления, комиссии и обороты ИП" />

      <div className="mb-6 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        <StatCard label="Доход за месяц" value={money(stats.monthIncome)} icon={Wallet} tone="brand" />
        <StatCard label="Удержано комиссий" value={money(stats.commissions)} icon={Percent} />
        <StatCard label="Платежей" value={stats.paymentsCount || 0} icon={Receipt} />
        <StatCard label="Доступный баланс" value={money(data?.balance)} />
      </div>

      <div className="mb-4 flex gap-1.5">
        {[
          { key: "payments", label: "Платежи на терминалах" },
          { key: "transactions", label: "Доходы и комиссии" },
        ].map((t) => (
          <button
            key={t.key}
            type="button"
            onClick={() => setTab(t.key)}
            className={cn(
              "rounded-full px-3 py-1.5 text-[12px] font-semibold transition-colors",
              tab === t.key ? "bg-primary text-primary-foreground" : "bg-secondary text-muted-foreground",
            )}
          >
            {t.label}
          </button>
        ))}
      </div>

      {tab === "payments" ? (
        <Section title="Платежи">
          {payments.length === 0 ? (
            <p className="rounded-2xl border border-dashed border-border px-4 py-10 text-center text-[12.5px] text-muted-foreground">
              Платежей пока нет. Создайте счёт на терминале, чтобы клиент смог оплатить.
            </p>
          ) : (
            <div className="overflow-hidden rounded-[calc(var(--radius)+6px)] border border-border bg-card">
              <div className="divide-y divide-border">
                {payments.map((p) => (
                  <div key={p.id} className="flex items-center gap-3 px-4 py-3">
                    <div className="min-w-0 flex-1">
                      <p className="truncate text-[13px] font-semibold">{p.store_name}</p>
                      <p className="truncate text-[11px] text-muted-foreground">
                        {p.order_no} · {fmtDateTime(p.created_date)} · {p.channel === "kpay" ? "KPay" : "QR"}
                      </p>
                    </div>
                    <div className="text-right">
                      <p className="kb-num text-[13px] font-bold">{money(p.amount)}</p>
                      <p className="text-[10.5px] text-muted-foreground">
                        {p.status === "success" ? `чистыми ${money(p.net_amount || 0)}` : ""}
                      </p>
                    </div>
                    <StatusBadge status={p.status} />
                  </div>
                ))}
              </div>
            </div>
          )}
        </Section>
      ) : (
        <Section title="Доходы и комиссии">
          {transactions.length === 0 ? (
            <p className="rounded-2xl border border-dashed border-border px-4 py-10 text-center text-[12.5px] text-muted-foreground">
              Операций пока нет.
            </p>
          ) : (
            <div className="divide-y divide-border overflow-hidden rounded-[calc(var(--radius)+6px)] border border-border bg-card">
              {transactions.map((t) => (
                <div key={t.id} className="flex items-center gap-3 px-4 py-3">
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-[13px] font-semibold">{t.description}</p>
                    <p className="truncate text-[11px] text-muted-foreground">
                      {t.reference} · {fmtDateTime(t.created_date)}
                    </p>
                  </div>
                  <div className="text-right">
                    <p className="kb-num text-[13px] font-bold text-emerald-600 dark:text-emerald-400">
                      +{money(t.net_amount ?? t.amount)}
                    </p>
                    <p className="text-[10.5px] text-muted-foreground">комиссия {money(t.commission || 0)}</p>
                  </div>
                </div>
              ))}
            </div>
          )}
        </Section>
      )}
    </div>
  );
}