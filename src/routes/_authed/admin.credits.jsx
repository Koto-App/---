import { createFileRoute } from "@tanstack/react-router";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { useState } from "react";
import { toast } from "sonner";
import { PageHeader } from "@/components/PageParts";
import StatusBadge from "@/components/StatusBadge";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { adminCredits, adminReviewCredit } from "@/lib/admin-fns";
import { fmtDate, money } from "@/lib/format";
import { cn } from "@/lib/utils";

export const Route = createFileRoute("/_authed/admin/credits")({
  component: AdminCreditsPage,
});

const TABS = [
  { value: "requests", label: "Заявки" },
  { value: "all", label: "Все" },
  { value: "active", label: "Действующие" },
  { value: "closed", label: "Закрытые" },
  { value: "rejected", label: "Отклонённые" },
];

const TYPE_LABEL = {
  consumer: "Потребительский",
  installment: "Рассрочка",
  auto: "Автокредит",
  mortgage: "Ипотека RP",
  business: "Бизнес-кредит",
};

function AdminCreditsPage() {
  const queryClient = useQueryClient();
  const fetchCredits = useServerFn(adminCredits);
  const reviewFn = useServerFn(adminReviewCredit);
  const [tab, setTab] = useState("requests");
  const { data: rows = [], isLoading } = useQuery({
    queryKey: ["admin-credits", tab],
    queryFn: () => fetchCredits({ data: { status: tab } }),
  });

  const [selected, setSelected] = useState(null);
  const [form, setForm] = useState({ amount: "", term: "", rate: "", comment: "" });
  const [busy, setBusy] = useState(false);

  const openReview = (credit) => {
    setSelected(credit);
    setForm({
      amount: String(credit.amount || ""),
      term: String(credit.term_months || ""),
      rate: String(credit.rate || 18),
      comment: "",
    });
  };

  const review = async (decision) => {
    setBusy(true);
    try {
      await reviewFn({
        data: {
          creditId: selected.id,
          decision,
          amount: Number(form.amount) || undefined,
          term_months: Number(form.term) || undefined,
          rate: Number(form.rate) || undefined,
          comment: form.comment || undefined,
        },
      });
      toast.success(decision === "approve" ? "Кредит одобрен" : decision === "reject" ? "Заявка отклонена" : "Запрошены данные");
      setSelected(null);
      await queryClient.invalidateQueries();
    } catch (e) {
      toast.error(e.message || "Ошибка");
    } finally {
      setBusy(false);
    }
  };

  return (
    <div>
      <PageHeader title="Кредиты" subtitle="Заявки, действующие и закрытые кредиты" />

      <div className="mb-4 flex flex-wrap gap-1.5">
        {TABS.map((t) => (
          <button
            key={t.value}
            type="button"
            onClick={() => setTab(t.value)}
            className={cn(
              "rounded-full px-3 py-1.5 text-[12px] font-semibold transition-colors",
              tab === t.value ? "bg-primary text-primary-foreground" : "bg-secondary text-muted-foreground",
            )}
          >
            {t.label}
          </button>
        ))}
      </div>

      {isLoading ? (
        <div className="h-64 animate-pulse rounded-2xl bg-secondary/60" />
      ) : (
        <div className="overflow-x-auto rounded-[calc(var(--radius)+6px)] border border-border bg-card">
          <table className="w-full min-w-[860px] text-left text-[12px]">
            <thead className="border-b border-border bg-secondary/50 text-[10.5px] uppercase tracking-[0.08em] text-muted-foreground">
              <tr>
                <th className="px-3 py-2.5 font-semibold">Клиент</th>
                <th className="px-3 py-2.5 font-semibold">Тип</th>
                <th className="px-3 py-2.5 text-right font-semibold">Сумма</th>
                <th className="px-3 py-2.5 text-center font-semibold">Срок</th>
                <th className="px-3 py-2.5 text-center font-semibold">Ставка</th>
                <th className="px-3 py-2.5 text-right font-semibold">Платёж</th>
                <th className="px-3 py-2.5 font-semibold">Дата</th>
                <th className="px-3 py-2.5 font-semibold">Статус</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-border">
              {rows.length === 0 && (
                <tr>
                  <td colSpan={8} className="px-3 py-10 text-center text-muted-foreground">
                    Заявок нет
                  </td>
                </tr>
              )}
              {rows.map((c) => (
                <tr key={c.id} className="cursor-pointer hover:bg-secondary/30" onClick={() => openReview(c)}>
                  <td className="px-3 py-2.5 font-semibold">{c.user_name || c.user_id.slice(-8)}</td>
                  <td className="px-3 py-2.5 text-muted-foreground">{TYPE_LABEL[c.type] || c.type}</td>
                  <td className="kb-num px-3 py-2.5 text-right font-semibold">{money(c.approved_amount || c.amount)}</td>
                  <td className="px-3 py-2.5 text-center">{c.approved_term || c.term_months}</td>
                  <td className="px-3 py-2.5 text-center">{c.approved_rate || c.rate}%</td>
                  <td className="kb-num px-3 py-2.5 text-right">{c.monthly_payment ? money(c.monthly_payment) : "—"}</td>
                  <td className="px-3 py-2.5 text-muted-foreground">{fmtDate(c.created_date)}</td>
                  <td className="px-3 py-2.5">
                    <StatusBadge status={c.status} />
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      <Dialog open={!!selected} onOpenChange={(v) => !v && setSelected(null)}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Рассмотрение заявки</DialogTitle>
          </DialogHeader>
          {selected && (
            <div className="space-y-3">
              <div className="rounded-xl bg-secondary/60 p-3 text-[12px]">
                <p className="font-semibold">{selected.user_name}</p>
                <p className="text-muted-foreground">
                  {TYPE_LABEL[selected.type]} · запрошено {money(selected.amount)} на {selected.term_months} мес.
                </p>
                {selected.purpose && <p className="mt-1 text-muted-foreground">Цель: {selected.purpose}</p>}
              </div>
              <div className="grid grid-cols-3 gap-2">
                <div className="space-y-1.5">
                  <Label>Сумма</Label>
                  <Input value={form.amount} onChange={(e) => setForm((f) => ({ ...f, amount: e.target.value }))} />
                </div>
                <div className="space-y-1.5">
                  <Label>Срок</Label>
                  <Input value={form.term} onChange={(e) => setForm((f) => ({ ...f, term: e.target.value }))} />
                </div>
                <div className="space-y-1.5">
                  <Label>Ставка, %</Label>
                  <Input value={form.rate} onChange={(e) => setForm((f) => ({ ...f, rate: e.target.value }))} />
                </div>
              </div>
              <div className="space-y-1.5">
                <Label>Комментарий</Label>
                <Input value={form.comment} onChange={(e) => setForm((f) => ({ ...f, comment: e.target.value }))} />
              </div>
            </div>
          )}
          <DialogFooter className="flex-wrap gap-2">
            <Button variant="secondary" onClick={() => review("review")} disabled={busy}>
              На рассмотрение
            </Button>
            <Button variant="outline" onClick={() => review("reject")} disabled={busy}>
              Отклонить
            </Button>
            <Button onClick={() => review("approve")} disabled={busy}>
              Одобрить и выдать
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}