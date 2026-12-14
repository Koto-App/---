import { createFileRoute, Link } from "@tanstack/react-router";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { ArrowLeft, Lock, RefreshCw } from "lucide-react";
import { useEffect, useState } from "react";
import { toast } from "sonner";
import BankCard, { CARD_TYPE_LABEL } from "@/components/BankCard";
import { EmptyState, Section } from "@/components/PageParts";
import StatusBadge from "@/components/StatusBadge";
import TxList from "@/components/TxList";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
import { listCards, listTransactions, reissueCard, setCardStatus, updateCard } from "@/lib/server-fns";

export const Route = createFileRoute("/_authed/cards_/$cardId")({
  component: CardDetailPage,
});

function CardDetailPage() {
  const { cardId } = Route.useParams();
  const queryClient = useQueryClient();
  const fetchCards = useServerFn(listCards);
  const fetchTx = useServerFn(listTransactions);
  const statusFn = useServerFn(setCardStatus);
  const updateFn = useServerFn(updateCard);
  const reissueFn = useServerFn(reissueCard);

  const { data: cards = [] } = useQuery({ queryKey: ["cards"], queryFn: () => fetchCards() });
  const { data: txPage } = useQuery({ queryKey: ["transactions", 100], queryFn: () => fetchTx({ data: { limit: 100 } }) });
  const card = cards.find((c) => c.id === cardId);

  const [daily, setDaily] = useState("100000");
  const [monthly, setMonthly] = useState("500000");
  const [contactless, setContactless] = useState(true);
  const [online, setOnline] = useState(true);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (card) {
      setDaily(String(card.daily_limit ?? 100000));
      setMonthly(String(card.monthly_limit ?? 500000));
      setContactless(card.contactless !== false);
      setOnline(card.online_payments !== false);
    }
  }, [card?.id]);

  if (!card) return <EmptyState title="Карта не найдена" />;

  const refresh = async () => {
    await queryClient.invalidateQueries({ queryKey: ["cards"] });
    await queryClient.invalidateQueries({ queryKey: ["overview"] });
  };

  const toggle = async () => {
    setBusy(true);
    try {
      await statusFn({ data: { cardId: card.id, action: "block" } });
      toast.success("Карта заблокирована. Разблокировать сможет поддержка");
      await refresh();
    } catch (e) {
      toast.error(e.message || "Ошибка");
    } finally {
      setBusy(false);
    }
  };

  const saveLimits = async () => {
    setBusy(true);
    try {
      await updateFn({
        data: {
          cardId: card.id,
          daily_limit: Number(daily) || 0,
          monthly_limit: Number(monthly) || 0,
          contactless,
          online_payments: online,
        },
      });
      toast.success("Настройки карты сохранены");
      await refresh();
    } catch (e) {
      toast.error(e.message || "Не удалось сохранить");
    } finally {
      setBusy(false);
    }
  };

  const reissue = async () => {
    setBusy(true);
    try {
      await reissueFn({ data: { cardId: card.id } });
      toast.success("Карта перевыпущена");
      await refresh();
    } catch (e) {
      toast.error(e.message || "Не удалось перевыпустить");
    } finally {
      setBusy(false);
    }
  };

  const history = (txPage?.items || []).filter((t) => t.card_id === card.id || t.from_account_id === card.account_id);

  return (
    <div className="space-y-6">
      <Link to="/cards" className="inline-flex items-center gap-1.5 text-[12.5px] font-semibold text-muted-foreground hover:text-foreground">
        <ArrowLeft className="h-3.5 w-3.5" /> Все карты
      </Link>

      <div className="grid gap-6 lg:grid-cols-[minmax(0,360px)_minmax(0,1fr)]">
        <div className="space-y-4">
          <BankCard card={card} />
          <div className="flex items-center justify-between rounded-xl border border-border bg-card px-3.5 py-2.5">
            <div>
              <p className="text-[12.5px] font-semibold">{CARD_TYPE_LABEL[card.type]}</p>
              <p className="text-[11px] text-muted-foreground">{card.name}</p>
            </div>
            <StatusBadge status={card.status} />
          </div>
          {card.status === "blocked" && (
            <p className="rounded-xl border border-destructive/25 bg-destructive/10 px-3.5 py-2.5 text-[11.5px] font-medium text-destructive">
              Карта заблокирована. Разблокировать её может только поддержка КотоБанка — создайте обращение, и
              сотрудник восстановит карту.
            </p>
          )}
          <div className="flex gap-2">
            {card.status === "blocked" ? (
              <Button asChild className="flex-1 gap-1.5">
                <Link to="/support">Написать в поддержку</Link>
              </Button>
            ) : (
              <Button className="flex-1 gap-1.5" variant="outline" onClick={toggle} disabled={busy}>
                <Lock className="h-4 w-4" /> Заблокировать карту
              </Button>
            )}
            <Button variant="secondary" className="gap-1.5" onClick={reissue} disabled={busy}>
              <RefreshCw className="h-4 w-4" /> Перевыпуск
            </Button>
          </div>
        </div>

        <div className="space-y-6">
          <Section title="Настройки карты">
            <div className="space-y-4 rounded-[calc(var(--radius)+4px)] border border-border bg-card p-4">
              <div className="grid gap-3 sm:grid-cols-2">
                <div className="space-y-1.5">
                  <Label>Дневной лимит, ₽</Label>
                  <Input type="number" value={daily} onChange={(e) => setDaily(e.target.value)} />
                </div>
                <div className="space-y-1.5">
                  <Label>Месячный лимит, ₽</Label>
                  <Input type="number" value={monthly} onChange={(e) => setMonthly(e.target.value)} />
                </div>
              </div>
              <div className="flex items-center justify-between">
                <div>
                  <p className="text-[12.5px] font-semibold">Бесконтактная оплата</p>
                  <p className="text-[11px] text-muted-foreground">KPay и оплата на терминалах</p>
                </div>
                <Switch checked={contactless} onCheckedChange={setContactless} />
              </div>
              <div className="flex items-center justify-between">
                <div>
                  <p className="text-[12.5px] font-semibold">Интернет-платежи</p>
                  <p className="text-[11px] text-muted-foreground">Оплата услуг и подписок</p>
                </div>
                <Switch checked={online} onCheckedChange={setOnline} />
              </div>
              <Button onClick={saveLimits} disabled={busy}>
                Сохранить настройки
              </Button>
            </div>
          </Section>

          <Section title="История платежей">
            <TxList items={history} empty="Платежей по этой карте пока нет" showStatus />
          </Section>
        </div>
      </div>
    </div>
  );
}