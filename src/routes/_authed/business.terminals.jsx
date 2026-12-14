import { createFileRoute, Link } from "@tanstack/react-router";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { Monitor, Plus } from "lucide-react";
import { useState } from "react";
import { toast } from "sonner";
import { EmptyState, PageHeader } from "@/components/PageParts";
import StatusBadge from "@/components/StatusBadge";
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
import { Textarea } from "@/components/ui/textarea";
import { createTerminal, getBusinessData, setTerminalStatus } from "@/lib/business-fns";
import { money } from "@/lib/format";

export const Route = createFileRoute("/_authed/business/terminals")({
  component: TerminalsPage,
});

const TYPES = [
  { value: "counter", label: "Кассовый" },
  { value: "portable", label: "Переносной" },
  { value: "selfservice", label: "Самообслуживание" },
  { value: "online", label: "Интернет-терминал" },
];

function TerminalsPage() {
  const queryClient = useQueryClient();
  const fetchBusiness = useServerFn(getBusinessData);
  const createFn = useServerFn(createTerminal);
  const statusFn = useServerFn(setTerminalStatus);
  const { data, isLoading } = useQuery({ queryKey: ["business"], queryFn: () => fetchBusiness() });

  const [open, setOpen] = useState(false);
  const [form, setForm] = useState({ name: "", store_name: "", address: "", type: "counter", description: "" });
  const [busy, setBusy] = useState(false);

  const terminals = data?.terminals || [];
  const set = (k) => (e) => setForm((f) => ({ ...f, [k]: e.target.value }));

  const create = async () => {
    setBusy(true);
    try {
      await createFn({ data: form });
      toast.success("Терминал создан");
      setOpen(false);
      setForm({ name: "", store_name: "", address: "", type: "counter", description: "" });
      await queryClient.invalidateQueries();
    } catch (e) {
      toast.error(e.message || "Не удалось создать терминал");
    } finally {
      setBusy(false);
    }
  };

  const changeStatus = async (terminal, status) => {
    setBusy(true);
    try {
      await statusFn({ data: { terminalId: terminal.id, status } });
      toast.success("Статус терминала обновлён");
      await queryClient.invalidateQueries();
    } catch (e) {
      toast.error(e.message || "Не удалось изменить статус");
    } finally {
      setBusy(false);
    }
  };

  if (isLoading) return <div className="h-64 animate-pulse rounded-2xl bg-secondary/60" />;
  if (!data?.business) return <EmptyState title="Сначала оформите ИП" />;

  return (
    <div>
      <PageHeader
        title="Мои терминалы"
        subtitle="Виртуальные платёжные терминалы КотоБанка"
        action={
          <Dialog open={open} onOpenChange={setOpen}>
            <DialogTrigger asChild>
              <Button size="sm" className="gap-1.5" disabled={data.business.status !== "approved"}>
                <Plus className="h-4 w-4" /> Создать терминал
              </Button>
            </DialogTrigger>
            <DialogContent>
              <DialogHeader>
                <DialogTitle>Новый терминал</DialogTitle>
              </DialogHeader>
              <div className="space-y-3">
                <div className="space-y-1.5">
                  <Label>Название терминала</Label>
                  <Input value={form.name} onChange={set("name")} placeholder="Касса №2" />
                </div>
                <div className="space-y-1.5">
                  <Label>Название магазина</Label>
                  <Input value={form.store_name} onChange={set("store_name")} placeholder="КотоМаркет" />
                </div>
                <div className="space-y-1.5">
                  <Label>Адрес расположения</Label>
                  <Input value={form.address} onChange={set("address")} placeholder="г. Котоград, ул. Мурлыкина, 12" />
                </div>
                <div className="space-y-1.5">
                  <Label>Тип терминала</Label>
                  <select
                    value={form.type}
                    onChange={set("type")}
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
                  <Label>Описание</Label>
                  <Textarea value={form.description} onChange={set("description")} rows={3} />
                </div>
              </div>
              <DialogFooter>
                <Button onClick={create} disabled={busy || !form.name.trim() || !form.store_name.trim() || !form.address.trim()}>
                  Создать
                </Button>
              </DialogFooter>
            </DialogContent>
          </Dialog>
        }
      />

      {terminals.length === 0 ? (
        <EmptyState icon={Monitor} title="Терминалов нет" description="Создайте терминал, чтобы принимать оплату по QR и KPay." />
      ) : (
        <div className="grid gap-3 sm:grid-cols-2">
          {terminals.map((t) => (
            <div key={t.id} className="rounded-[calc(var(--radius)+4px)] border border-border bg-card p-4">
              <div className="flex items-start justify-between gap-2">
                <div>
                  <p className="text-[13.5px] font-bold">{t.name}</p>
                  <p className="text-[11px] text-muted-foreground">
                    {t.code} · {t.store_name}
                  </p>
                </div>
                <StatusBadge status={t.status} />
              </div>
              <p className="mt-2 text-[11.5px] text-muted-foreground">{t.address}</p>
              <div className="mt-3 flex gap-3 text-[11.5px]">
                <span>
                  Платежей: <b>{t.payments_count || 0}</b>
                </span>
                <span>
                  Оборот: <b>{money(t.turnover || 0)}</b>
                </span>
              </div>
              <div className="mt-3 flex flex-wrap gap-2">
                <Link to="/terminal/$terminalId" params={{ terminalId: t.id }}>
                  <Button size="sm">Открыть терминал</Button>
                </Link>
                {t.status !== "blocked" && (
                  <Button
                    size="sm"
                    variant="secondary"
                    onClick={() => changeStatus(t, t.status === "active" ? "inactive" : "active")}
                    disabled={busy}
                  >
                    {t.status === "active" ? "Отключить" : "Включить"}
                  </Button>
                )}
                {t.status === "blocked" && (
                  <span className="text-[11px] text-red-600">Заблокирован банком — обратитесь в поддержку</span>
                )}
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}