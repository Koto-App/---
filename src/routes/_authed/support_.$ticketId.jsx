import { createFileRoute, Link } from "@tanstack/react-router";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { ArrowLeft, Ban, CheckCircle2, Send, ShieldCheck } from "lucide-react";
import { useState } from "react";
import { toast } from "sonner";
import { EmptyState } from "@/components/PageParts";
import StatusBadge from "@/components/StatusBadge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { adminSetClientStatus, adminUnblockCard } from "@/lib/admin-ops-fns";
import { closeTicket, getTicket, replyTicket, setTicketStatus } from "@/lib/support-fns";
import { fmtDateTime } from "@/lib/format";
import { cn } from "@/lib/utils";

export const Route = createFileRoute("/_authed/support_/$ticketId")({
  component: TicketPage,
});

function TicketPage() {
  const { ticketId } = Route.useParams();
  const queryClient = useQueryClient();
  const fetchTicket = useServerFn(getTicket);
  const replyFn = useServerFn(replyTicket);
  const closeFn = useServerFn(closeTicket);
  const statusFn = useServerFn(setTicketStatus);
  const accountFn = useServerFn(adminSetClientStatus);
  const unblockCardFn = useServerFn(adminUnblockCard);

  const { data, isLoading } = useQuery({
    queryKey: ["ticket", ticketId],
    queryFn: () => fetchTicket({ data: { ticketId } }),
    refetchInterval: 8000,
  });

  const [body, setBody] = useState("");
  const [busy, setBusy] = useState(false);

  const refresh = async () => {
    await queryClient.invalidateQueries();
  };

  const send = async () => {
    setBusy(true);
    try {
      await replyFn({ data: { ticketId, body, asStaff: !!data?.isStaff } });
      setBody("");
      await refresh();
    } catch (e) {
      toast.error(e.message || "Не удалось отправить");
    } finally {
      setBusy(false);
    }
  };

  const close = async () => {
    setBusy(true);
    try {
      await closeFn({ data: { ticketId } });
      toast.success("Обращение закрыто");
      await refresh();
    } catch (e) {
      toast.error(e.message || "Не удалось закрыть");
    } finally {
      setBusy(false);
    }
  };

  const setStatus = async (status) => {
    setBusy(true);
    try {
      await statusFn({ data: { ticketId, status } });
      toast.success("Статус обновлён");
      await refresh();
    } catch (e) {
      toast.error(e.message || "Не удалось изменить статус");
    } finally {
      setBusy(false);
    }
  };

  const toggleAccount = async () => {
    const blocked = data?.client?.account_status === "blocked";
    setBusy(true);
    try {
      await accountFn({
        data: {
          userId: data.client.id,
          status: blocked ? "active" : "blocked",
          note: blocked ? "Доступ восстановлен поддержкой КотоБанка" : undefined,
        },
      });
      toast.success(blocked ? "Аккаунт разблокирован" : "Аккаунт заблокирован");
      await refresh();
    } catch (e) {
      toast.error(e.message || "Не удалось изменить статус аккаунта");
    } finally {
      setBusy(false);
    }
  };

  const unblockCard = async (cardId) => {
    setBusy(true);
    try {
      await unblockCardFn({ data: { cardId } });
      toast.success("Карта разблокирована");
      await refresh();
    } catch (e) {
      toast.error(e.message || "Не удалось разблокировать карту");
    } finally {
      setBusy(false);
    }
  };

  if (isLoading) return <div className="h-64 animate-pulse rounded-2xl bg-secondary/60" />;
  if (!data) return <EmptyState title="Обращение не найдено" />;

  const { ticket, messages, isStaff, client, cards } = data;
  const blockedCards = (cards || []).filter((c) => c.status === "blocked");

  return (
    <div className="mx-auto max-w-3xl">
      <Link
        to={isStaff ? "/admin/support" : "/support"}
        className="inline-flex items-center gap-1.5 text-[12.5px] font-semibold text-muted-foreground hover:text-foreground"
      >
        <ArrowLeft className="h-3.5 w-3.5" /> {isStaff ? "Все обращения" : "Мои обращения"}
      </Link>

      <div className="mt-4 flex items-start justify-between gap-3">
        <div>
          <h1 className="font-heading text-xl font-extrabold">{ticket.subject}</h1>
          <p className="text-[11.5px] text-muted-foreground">
            Обращение {ticket.number}
            {client ? ` · ${client.full_name || client.email}` : ""}
          </p>
        </div>
        <StatusBadge status={ticket.status} />
      </div>

      {isStaff && client && (
        <div className="mt-4 rounded-2xl border border-border bg-secondary/40 p-4">
          <p className="flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-[0.12em] text-muted-foreground">
            <ShieldCheck className="h-3.5 w-3.5 text-brand" /> Инструменты поддержки
          </p>
          <div className="mt-2 flex flex-wrap items-center gap-x-4 gap-y-1 text-[12px]">
            <span className="text-muted-foreground">
              {client.email} {client.phone ? `· ${client.phone}` : ""}
            </span>
            <StatusBadge status={client.account_status} />
          </div>
          <div className="mt-3 flex flex-wrap gap-2">
            <Button size="sm" variant={client.account_status === "blocked" ? "default" : "outline"} onClick={toggleAccount} disabled={busy} className="gap-1.5">
              {client.account_status === "blocked" ? <CheckCircle2 className="h-4 w-4" /> : <Ban className="h-4 w-4" />}
              {client.account_status === "blocked" ? "Разблокировать аккаунт" : "Заблокировать аккаунт"}
            </Button>
            {ticket.status !== "resolved" && (
              <Button size="sm" variant="outline" onClick={() => setStatus("resolved")} disabled={busy}>
                Пометить решённым
              </Button>
            )}
          </div>

          {blockedCards.length > 0 && (
            <div className="mt-3 space-y-1.5">
              <p className="text-[11px] font-semibold text-muted-foreground">Заблокированные карты клиента</p>
              {blockedCards.map((c) => (
                <div key={c.id} className="flex items-center justify-between gap-2 rounded-xl bg-card px-3 py-2">
                  <span className="text-[12px] font-semibold">
                    {c.name} •••• {c.last4}
                  </span>
                  <Button size="sm" variant="secondary" onClick={() => unblockCard(c.id)} disabled={busy}>
                    Разблокировать
                  </Button>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      <div className="mt-5 space-y-2.5">
        {messages.map((m) => {
          const mine = m.author_role === "client" ? !isStaff : isStaff;
          return (
            <div key={m.id} className={cn("flex", mine ? "justify-end" : "justify-start")}>
              <div
                className={cn(
                  "max-w-[85%] rounded-2xl px-3.5 py-2.5 text-[12.5px]",
                  mine ? "bg-primary text-primary-foreground" : "border border-border bg-card",
                )}
              >
                <p className={cn("mb-1 text-[10px] font-semibold uppercase tracking-[0.1em]", mine ? "opacity-70" : "text-brand")}>
                  {m.author_role === "staff" ? "Поддержка КотоБанка" : m.author_name}
                </p>
                <p className="whitespace-pre-wrap leading-relaxed">{m.body}</p>
                <p className={cn("mt-1 text-[10px]", mine ? "opacity-60" : "text-muted-foreground")}>
                  {fmtDateTime(m.created_date)}
                </p>
              </div>
            </div>
          );
        })}
      </div>

      {ticket.status !== "closed" && (
        <div className="mt-5 flex gap-2">
          <Input
            value={body}
            onChange={(e) => setBody(e.target.value)}
            placeholder={isStaff ? "Ответ клиенту от имени поддержки…" : "Ваше сообщение…"}
            onKeyDown={(e) => {
              if (e.key === "Enter" && body.trim() && !busy) send();
            }}
          />
          <Button className="gap-1.5" onClick={send} disabled={busy || !body.trim()}>
            <Send className="h-4 w-4" />
          </Button>
        </div>
      )}

      {ticket.status !== "closed" && (
        <Button variant="ghost" size="sm" className="mt-3" onClick={close} disabled={busy}>
          Закрыть обращение
        </Button>
      )}
    </div>
  );
}