import { createFileRoute, Link } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { ArrowLeftRight, Plus, Wallet } from "lucide-react";
import { useState } from "react";
import { toast } from "sonner";
import AccountRow, { ACCOUNT_TYPES, AccountSelect } from "@/components/AccountParts";
import { EmptyState, PageHeader, Section } from "@/components/PageParts";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { listAccounts, openAccount, transferOwn } from "@/lib/server-fns";

export const Route = createFileRoute("/_authed/accounts")({
  component: AccountsPage,
});

function AccountsPage() {
  const fetchAccounts = useServerFn(listAccounts);
  const openFn = useServerFn(openAccount);
  const transferFn = useServerFn(transferOwn);
  const { data: accounts = [], isLoading, refetch } = useQuery({
    queryKey: ["accounts"],
    queryFn: () => fetchAccounts(),
  });

  const [openDialog, setOpenDialog] = useState(false);
  const [newType, setNewType] = useState("savings");
  const [newName, setNewName] = useState("Накопительный счёт");
  const [fromId, setFromId] = useState("");
  const [toId, setToId] = useState("");
  const [moveAmount, setMoveAmount] = useState("");
  const [busy, setBusy] = useState(false);

  const active = accounts.filter((a) => a.status === "active");

  const handleOpen = async () => {
    setBusy(true);
    try {
      await openFn({ data: { type: newType, name: newName } });
      toast.success("Счёт открыт");
      setOpenDialog(false);
      await refetch();
    } catch (e) {
      toast.error(e.message || "Не удалось открыть счёт");
    } finally {
      setBusy(false);
    }
  };

  const handleMove = async () => {
    setBusy(true);
    try {
      await transferFn({ data: { fromId, toId, amount: Number(moveAmount) } });
      toast.success("Перевод между счетами выполнен");
      setMoveAmount("");
      await refetch();
    } catch (e) {
      toast.error(e.message || "Перевод не выполнен");
    } finally {
      setBusy(false);
    }
  };

  return (
    <div>
      <PageHeader
        title="Счета"
        subtitle="Все ваши счета в КотоБанке"
        action={
          <Dialog open={openDialog} onOpenChange={setOpenDialog}>
            <DialogTrigger asChild>
              <Button size="sm" className="gap-1.5">
                <Plus className="h-4 w-4" /> Открыть счёт
              </Button>
            </DialogTrigger>
            <DialogContent>
              <DialogHeader>
                <DialogTitle>Новый счёт</DialogTitle>
              </DialogHeader>
              <div className="space-y-4">
                <div className="space-y-1.5">
                  <Label>Тип счёта</Label>
                  <select
                    value={newType}
                    onChange={(e) => {
                      setNewType(e.target.value);
                      const found = ACCOUNT_TYPES.find((t) => t.value === e.target.value);
                      setNewName(found ? `${found.label} счёт` : "Новый счёт");
                    }}
                    className="w-full rounded-xl border border-input bg-background px-3.5 py-2.5 text-[13px] outline-none focus:border-brand"
                  >
                    {ACCOUNT_TYPES.map((t) => (
                      <option key={t.value} value={t.value}>
                        {t.label}
                      </option>
                    ))}
                  </select>
                </div>
                <div className="space-y-1.5">
                  <Label>Название</Label>
                  <Input value={newName} onChange={(e) => setNewName(e.target.value)} maxLength={60} />
                </div>
                <p className="text-[11.5px] text-muted-foreground">
                  Номер счёта и уникальный ID создаются автоматически на сервере.
                </p>
              </div>
              <DialogFooter>
                <Button onClick={handleOpen} disabled={busy || !newName.trim()}>
                  {busy ? "Открываем…" : "Открыть счёт"}
                </Button>
              </DialogFooter>
            </DialogContent>
          </Dialog>
        }
      />

      <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_360px]">
        <Section title="Мои счета">
          {isLoading ? (
            <div className="h-40 animate-pulse rounded-2xl bg-secondary/60" />
          ) : accounts.length === 0 ? (
            <EmptyState icon={Wallet} title="Счетов нет" description="Откройте первый счёт, чтобы начать." />
          ) : (
            <div className="space-y-2">
              {accounts.map((a) => (
                <Link key={a.id} to="/accounts/$accountId" params={{ accountId: a.id }} className="block">
                  <AccountRow account={a} />
                </Link>
              ))}
            </div>
          )}
        </Section>

        <div className="space-y-6">
          <Section title="Между своими счетами">
            <div className="space-y-3 rounded-[calc(var(--radius)+4px)] border border-border bg-card p-4">
              <AccountSelect accounts={active} value={fromId} onChange={setFromId} />
              <div className="flex justify-center">
                <ArrowLeftRight className="h-4 w-4 rotate-90 text-muted-foreground" />
              </div>
              <AccountSelect accounts={active} value={toId} onChange={setToId} />
              <div className="flex gap-2">
                <Input
                  type="number"
                  inputMode="decimal"
                  placeholder="Сумма"
                  value={moveAmount}
                  onChange={(e) => setMoveAmount(e.target.value)}
                />
                <Button
                  variant="secondary"
                  onClick={handleMove}
                  disabled={busy || !fromId || !toId || fromId === toId || !Number(moveAmount)}
                >
                  Перевести
                </Button>
              </div>
              <p className="text-[11px] leading-relaxed text-muted-foreground">
                Пополнение счёта возможно только переводом с другого вашего счёта или поступлением от клиента —
                деньги не появляются из ниоткуда.
              </p>
            </div>
          </Section>
        </div>
      </div>
    </div>
  );
}