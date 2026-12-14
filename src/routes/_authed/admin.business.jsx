import { createFileRoute } from "@tanstack/react-router";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { useState } from "react";
import { toast } from "sonner";
import { PageHeader } from "@/components/PageParts";
import StatusBadge from "@/components/StatusBadge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { adminBusinesses, adminReviewBusiness, adminSetBusinessRate } from "@/lib/admin-fns";
import { fmtDate, money } from "@/lib/format";
import { cn } from "@/lib/utils";

export const Route = createFileRoute("/_authed/admin/business")({
  component: AdminBusinessPage,
});

const TABS = [
  { value: "requests", label: "Новые заявки" },
  { value: "all", label: "Все" },
  { value: "approved", label: "Действующие" },
  { value: "suspended", label: "Приостановленные" },
  { value: "rejected", label: "Отклонённые" },
];

function AdminBusinessPage() {
  const queryClient = useQueryClient();
  const fetchBusinesses = useServerFn(adminBusinesses);
  const reviewFn = useServerFn(adminReviewBusiness);
  const rateFn = useServerFn(adminSetBusinessRate);
  const [tab, setTab] = useState("requests");
  const { data: rows = [], isLoading } = useQuery({
    queryKey: ["admin-business", tab],
    queryFn: () => fetchBusinesses({ data: { status: tab } }),
  });
  const [comment, setComment] = useState("");
  const [rate, setRate] = useState("");
  const [busy, setBusy] = useState(false);

  const review = async (business, decision) => {
    setBusy(true);
    try {
      await reviewFn({ data: { businessId: business.id, decision, comment: comment || undefined } });
      toast.success("Решение сохранено");
      setComment("");
      await queryClient.invalidateQueries();
    } catch (e) {
      toast.error(e.message || "Ошибка");
    } finally {
      setBusy(false);
    }
  };

  const saveRate = async (business) => {
    setBusy(true);
    try {
      await rateFn({ data: { businessId: business.id, rate: Number(rate) || 0 } });
      toast.success("Индивидуальный тариф сохранён");
      setRate("");
      await queryClient.invalidateQueries();
    } catch (e) {
      toast.error(e.message || "Ошибка");
    } finally {
      setBusy(false);
    }
  };

  return (
    <div>
      <PageHeader title="Предприятия и ИП" subtitle="Заявки, действующие ИП и обороты" />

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
      ) : rows.length === 0 ? (
        <p className="rounded-2xl border border-dashed border-border px-4 py-10 text-center text-[12.5px] text-muted-foreground">
          Заявок в этой вкладке нет
        </p>
      ) : (
        <div className="grid gap-3 lg:grid-cols-2">
          {rows.map((b) => (
            <div key={b.id} className="rounded-[calc(var(--radius)+4px)] border border-border bg-card p-4">
              <div className="flex items-start justify-between gap-2">
                <div>
                  <p className="text-[13.5px] font-bold">{b.name}</p>
                  <p className="text-[11px] text-muted-foreground">
                    {b.business_code || "без ID"} · {b.category} · {b.owner_email}
                  </p>
                </div>
                <StatusBadge status={b.status} />
              </div>

              <dl className="mt-3 grid grid-cols-2 gap-x-3 gap-y-1.5 text-[11.5px]">
                <Row k="Владелец" v={b.owner_name} />
                <Row k="Телефон" v={b.phone} />
                <Row k="Адрес" v={b.address} />
                <Row k="Доход/мес" v={money(b.monthly_income)} />
                <Row k="Баланс" v={money(b.balance)} />
                <Row k="Подана" v={fmtDate(b.created_date)} />
              </dl>
              {b.description && <p className="mt-2 text-[11.5px] leading-relaxed text-muted-foreground">{b.description}</p>}
              {b.admin_comment && (
                <p className="mt-2 rounded-lg bg-secondary/60 px-2.5 py-1.5 text-[11px]">Комментарий: {b.admin_comment}</p>
              )}

              <div className="mt-3 flex flex-wrap items-center gap-2">
                {["submitted", "review", "changes"].includes(b.status) && (
                  <>
                    <Input
                      value={comment}
                      onChange={(e) => setComment(e.target.value)}
                      placeholder="Комментарий к решению"
                      className="h-8 max-w-[180px] text-[11.5px]"
                    />
                    <Button size="sm" onClick={() => review(b, "approve")} disabled={busy}>
                      Одобрить
                    </Button>
                    <Button size="sm" variant="outline" onClick={() => review(b, "changes")} disabled={busy}>
                      На доработку
                    </Button>
                    <Button size="sm" variant="ghost" onClick={() => review(b, "reject")} disabled={busy}>
                      Отклонить
                    </Button>
                  </>
                )}
                {b.status === "approved" && (
                  <>
                    <Button size="sm" variant="outline" onClick={() => review(b, "suspend")} disabled={busy}>
                      Приостановить
                    </Button>
                    <Input
                      value={rate}
                      onChange={(e) => setRate(e.target.value)}
                      placeholder="% комиссии"
                      className="h-8 w-24 text-[11.5px]"
                    />
                    <Button size="sm" variant="secondary" onClick={() => saveRate(b)} disabled={busy || !rate}>
                      Сохранить тариф
                    </Button>
                  </>
                )}
                {b.status === "suspended" && (
                  <Button size="sm" onClick={() => review(b, "resume")} disabled={busy}>
                    Возобновить
                  </Button>
                )}
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

function Row({ k, v }) {
  return (
    <div>
      <dt className="text-[10px] uppercase tracking-[0.06em] text-muted-foreground">{k}</dt>
      <dd className="truncate font-medium">{v || "—"}</dd>
    </div>
  );
}