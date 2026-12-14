import { createFileRoute, Link } from "@tanstack/react-router";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { ArrowLeft, Ban, CheckCircle2, MessageSquare } from "lucide-react";
import { useState } from "react";
import { toast } from "sonner";
import { EmptyState, Section } from "@/components/PageParts";
import StatusBadge from "@/components/StatusBadge";
import TxList from "@/components/TxList";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { adminUserDetail } from "@/lib/admin-fns";
import { adminSetClientStatus, adminUnblockCard } from "@/lib/admin-ops-fns";
import { fmtDate, money } from "@/lib/format";

export const Route = createFileRoute("/_authed/admin/users_/$userId")({
  component: AdminUserPage,
});

function AdminUserPage() {
  const { userId } = Route.useParams();
  const queryClient = useQueryClient();
  const fetchDetail = useServerFn(adminUserDetail);
  const statusFn = useServerFn(adminSetClientStatus);
  const unblockCardFn = useServerFn(adminUnblockCard);
  const { data, isLoading } = useQuery({ queryKey: ["admin-user", userId], queryFn: () => fetchDetail({ data: { userId } }) });
  const [note, setNote] = useState("");
  const [busy, setBusy] = useState(false);

  if (isLoading) return <div className="h-96 animate-pulse rounded-2xl bg-secondary/60" />;
  if (!data) return <EmptyState title="Клиент не найден" />;

  const { user, accounts, cards, transactions, credits, deposits, business } = data;
  const total = accounts.reduce((s, a) => s + Number(a.balance || 0), 0);

  const unblockCard = async (cardId) => {
    setBusy(true);
    try {
      await unblockCardFn({ data: { cardId } });
      toast.success("Карта разблокирована");
      await queryClient.invalidateQueries();
    } catch (e) {
      toast.error(e.message || "Не удалось разблокировать карту");
    } finally {
      setBusy(false);
    }
  };

  const setStatus = async (status) => {
    setBusy(true);
    try {
      await statusFn({ data: { userId, status, note } });
      toast.success(status === "blocked" ? "Аккаунт заблокирован" : "Аккаунт разблокирован");
      setNote("");
      await queryClient.invalidateQueries();
    } catch (e) {
      toast.error(e.message || "Не удалось изменить статус");
    } finally {
      setBusy(false);
    }
  };

  return (
    <div>
      <Link to="/admin/users" className="inline-flex items-center gap-1.5 text-[12.5px] font-semibold text-muted-foreground hover:text-foreground">
        <ArrowLeft className="h-3.5 w-3.5" /> Все пользователи
      </Link>

      <div className="mt-4 rounded-[calc(var(--radius)+8px)] border border-border bg-card p-5">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <h1 className="font-heading text-xl font-extrabold">{user.full_name}</h1>
            <p className="text-[12px] text-muted-foreground">{user.email}</p>
            <p className="mt-1 text-[10.5px] uppercase tracking-[0.12em] text-muted-foreground">
              {user.client_id || user.id} · регистрация {fmtDate(user.created_date)}
            </p>
          </div>
          <StatusBadge status={user.account_status || "active"} />
        </div>

        <div className="mt-4 grid grid-cols-2 gap-3 text-[12px] sm:grid-cols-4">
          <Info label="Общий баланс" value={money(total)} />
          <Info label="Счетов" value={accounts.length} />
          <Info label="Карт" value={cards.length} />
          <Info label="ИП" value={business?.name || "нет"} />
        </div>

        <div className="mt-4 flex flex-wrap items-center gap-2">
          <Input
            value={note}
            onChange={(e) => setNote(e.target.value)}
            placeholder="Комментарий / текст уведомления"
            className="max-w-xs"
          />
          {user.account_status === "blocked" ? (
            <Button size="sm" className="gap-1.5" onClick={() => setStatus("active")} disabled={busy}>
              <CheckCircle2 className="h-4 w-4" /> Разблокировать
            </Button>
          ) : (
            <Button size="sm" variant="outline" className="gap-1.5" onClick={() => setStatus("blocked")} disabled={busy}>
              <Ban className="h-4 w-4" /> Заблокировать
            </Button>
          )}
          <span className="inline-flex items-center gap-1 text-[11px] text-muted-foreground">
            <MessageSquare className="h-3.5 w-3.5" /> уведомление отправится клиенту
          </span>
        </div>
      </div>

      <div className="mt-6 grid gap-6 lg:grid-cols-2">
        <Section title="Счета">
          <div className="space-y-2">
            {accounts.map((a) => (
              <div key={a.id} className="flex items-center justify-between rounded-xl border border-border bg-card px-3.5 py-2.5">
                <div>
                  <p className="text-[12.5px] font-semibold">{a.name}</p>
                  <p className="text-[10.5px] text-muted-foreground">{a.number}</p>
                </div>
                <p className="kb-num text-[12.5px] font-bold">{money(a.balance, a.currency)}</p>
              </div>
            ))}
            {accounts.length === 0 && <p className="text-[12px] text-muted-foreground">Счетов нет</p>}
          </div>
        </Section>

        <Section title="Карты">
          <div className="space-y-2">
            {cards.map((c) => (
              <div key={c.id} className="flex items-center justify-between rounded-xl border border-border bg-card px-3.5 py-2.5">
                <div>
                  <p className="text-[12.5px] font-semibold">{c.name}</p>
                  <p className="text-[10.5px] text-muted-foreground">•••• {c.last4}</p>
                </div>
                <div className="flex items-center gap-2">
                  <StatusBadge status={c.status} />
                  {c.status === "blocked" && (
                    <Button size="sm" variant="outline" onClick={() => unblockCard(c.id)} disabled={busy}>
                      Разблокировать
                    </Button>
                  )}
                </div>
              </div>
            ))}
            {cards.length === 0 && <p className="text-[12px] text-muted-foreground">Карт нет</p>}
          </div>
        </Section>

        <Section title="Кредиты и вклады">
          <div className="space-y-2">
            {credits.map((c) => (
              <div key={c.id} className="flex items-center justify-between rounded-xl border border-border bg-card px-3.5 py-2.5">
                <p className="text-[12.5px] font-semibold">{money(c.approved_amount || c.amount)}</p>
                <StatusBadge status={c.status} />
              </div>
            ))}
            {deposits.map((d) => (
              <div key={d.id} className="flex items-center justify-between rounded-xl border border-border bg-card px-3.5 py-2.5">
                <p className="text-[12.5px] font-semibold">Вклад {money(d.amount)}</p>
                <StatusBadge status={d.status} />
              </div>
            ))}
            {credits.length + deposits.length === 0 && (
              <p className="text-[12px] text-muted-foreground">Продуктов нет</p>
            )}
          </div>
        </Section>

        <Section title="Последние операции">
          <TxList items={transactions.slice(0, 8)} empty="Операций нет" showStatus />
        </Section>
      </div>
    </div>
  );
}

function Info({ label, value }) {
  return (
    <div className="rounded-lg bg-secondary/60 px-3 py-2">
      <p className="text-[10px] uppercase tracking-[0.08em] text-muted-foreground">{label}</p>
      <p className="truncate font-semibold">{value}</p>
    </div>
  );
}