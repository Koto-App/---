import { createFileRoute, Link } from "@tanstack/react-router";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { Pencil, Plus, Trash2 } from "lucide-react";
import { useState } from "react";
import { toast } from "sonner";
import { PageHeader, Section } from "@/components/PageParts";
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
import { adminDeleteEmployee, adminSaveEmployee, adminStaff } from "@/lib/admin-fns";
import { fmtDateTime } from "@/lib/format";

export const Route = createFileRoute("/_authed/admin/staff")({
  component: AdminStaffPage,
});

const ROLES = [
  { value: "owner", label: "Владелец", scope: "Полный доступ" },
  { value: "chief_admin", label: "Главный администратор", scope: "Управление банком" },
  { value: "finance", label: "Финансовый администратор", scope: "Счета и операции" },
  { value: "credit_manager", label: "Кредитный менеджер", scope: "Кредитные заявки" },
  { value: "business_manager", label: "Бизнес-менеджер", scope: "Заявки ИП и терминалы" },
  { value: "support", label: "Служба поддержки", scope: "Обращения клиентов" },
  { value: "auditor", label: "Аудитор", scope: "Просмотр журналов" },
  { value: "operator", label: "Оператор", scope: "Ограниченное обслуживание" },
];

const EMPTY = { email: "", name: "", role: "operator", status: "active", permissions: "" };

function AdminStaffPage() {
  const queryClient = useQueryClient();
  const fetchStaff = useServerFn(adminStaff);
  const saveFn = useServerFn(adminSaveEmployee);
  const deleteFn = useServerFn(adminDeleteEmployee);
  const { data, isLoading } = useQuery({ queryKey: ["admin-staff"], queryFn: () => fetchStaff() });

  const [open, setOpen] = useState(false);
  const [form, setForm] = useState(EMPTY);
  const [busy, setBusy] = useState(false);

  const employees = data?.employees || [];
  const audit = data?.audit || [];

  const edit = (employee) => {
    setForm({
      id: employee.id,
      email: employee.email,
      name: employee.name || "",
      role: employee.role,
      status: employee.status,
      permissions: employee.permissions || "",
    });
    setOpen(true);
  };

  const save = async () => {
    setBusy(true);
    try {
      await saveFn({ data: form });
      toast.success("Сотрудник сохранён");
      setOpen(false);
      setForm(EMPTY);
      await queryClient.invalidateQueries();
    } catch (e) {
      toast.error(e.message || "Ошибка");
    } finally {
      setBusy(false);
    }
  };

  const remove = async (employee) => {
    setBusy(true);
    try {
      await deleteFn({ data: { id: employee.id } });
      toast.success("Сотрудник удалён");
      await queryClient.invalidateQueries();
    } catch (e) {
      toast.error(e.message || "Ошибка");
    } finally {
      setBusy(false);
    }
  };

  return (
    <div>
      <PageHeader
        title="Сотрудники"
        subtitle="Роли и доступы административной панели"
        action={
          <Button
            size="sm"
            className="gap-1.5"
            onClick={() => {
              setForm(EMPTY);
              setOpen(true);
            }}
          >
            <Plus className="h-4 w-4" /> Добавить сотрудника
          </Button>
        }
      />

      <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_320px]">
        <div className="space-y-6">
          <Section title="Состав">
            {isLoading ? (
              <div className="h-40 animate-pulse rounded-2xl bg-secondary/60" />
            ) : employees.length === 0 ? (
              <p className="rounded-2xl border border-dashed border-border px-4 py-8 text-center text-[12px] text-muted-foreground">
                Сотрудники не добавлены. Администраторы платформы по-прежнему имеют полный доступ.
              </p>
            ) : (
              <div className="divide-y divide-border overflow-hidden rounded-[calc(var(--radius)+6px)] border border-border bg-card">
                {employees.map((e) => (
                  <div key={e.id} className="flex items-center gap-3 px-4 py-3">
                    <div className="min-w-0 flex-1">
                      <p className="truncate text-[12.5px] font-semibold">{e.name || e.email}</p>
                      <p className="truncate text-[10.5px] text-muted-foreground">
                        {e.email} · {ROLES.find((r) => r.value === e.role)?.label || e.role}
                      </p>
                    </div>
                    <StatusBadge status={e.status} />
                    <button type="button" onClick={() => edit(e)} className="rounded-lg p-1.5 text-muted-foreground hover:bg-secondary">
                      <Pencil className="h-3.5 w-3.5" />
                    </button>
                    <button type="button" onClick={() => remove(e)} className="rounded-lg p-1.5 text-muted-foreground hover:bg-secondary">
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  </div>
                ))}
              </div>
            )}
          </Section>

          <Section
            title="Последние действия"
            action={
              <Link to="/admin/audit" className="text-[12px] font-semibold text-brand hover:underline">
                Весь журнал
              </Link>
            }
          >
            <div className="divide-y divide-border overflow-hidden rounded-[calc(var(--radius)+6px)] border border-border bg-card">
              {audit.slice(0, 6).map((a) => (
                <div key={a.id} className="flex items-center justify-between gap-3 px-4 py-2.5">
                  <div className="min-w-0">
                    <p className="truncate text-[12px] font-medium">{a.action}</p>
                    <p className="truncate text-[10px] text-muted-foreground">
                      {a.actor_name} · {fmtDateTime(a.created_date)}
                    </p>
                  </div>
                  <StatusBadge status={a.result} label={a.result === "success" ? "Успешно" : a.result} />
                </div>
              ))}
              {audit.length === 0 && <p className="px-4 py-6 text-center text-[12px] text-muted-foreground">Записей нет</p>}
            </div>
          </Section>
        </div>

        <Section title="Роли">
          <div className="divide-y divide-border overflow-hidden rounded-[calc(var(--radius)+6px)] border border-border bg-card">
            {ROLES.map((r) => (
              <div key={r.value} className="px-3.5 py-2">
                <p className="text-[12px] font-semibold">{r.label}</p>
                <p className="text-[10.5px] text-muted-foreground">{r.scope}</p>
              </div>
            ))}
          </div>
          <p className="mt-3 text-[11px] leading-relaxed text-muted-foreground">
            Роли в этом списке — справочник для внутреннего учёта. Полный доступ к данным банка имеют
            пользователи с ролью «администратор» в аккаунте платформы.
          </p>
        </Section>
      </div>

      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>{form.id ? "Изменить сотрудника" : "Новый сотрудник"}</DialogTitle>
          </DialogHeader>
          <div className="space-y-3">
            <div className="space-y-1.5">
              <Label>Имя</Label>
              <Input value={form.name} onChange={(e) => setForm((f) => ({ ...f, name: e.target.value }))} />
            </div>
            <div className="space-y-1.5">
              <Label>Email</Label>
              <Input value={form.email} onChange={(e) => setForm((f) => ({ ...f, email: e.target.value }))} />
            </div>
            <div className="space-y-1.5">
              <Label>Роль</Label>
              <select
                value={form.role}
                onChange={(e) => setForm((f) => ({ ...f, role: e.target.value }))}
                className="w-full rounded-xl border border-input bg-background px-3.5 py-2.5 text-[13px] outline-none focus:border-brand"
              >
                {ROLES.map((r) => (
                  <option key={r.value} value={r.value}>
                    {r.label}
                  </option>
                ))}
              </select>
            </div>
            <div className="space-y-1.5">
              <Label>Статус</Label>
              <select
                value={form.status}
                onChange={(e) => setForm((f) => ({ ...f, status: e.target.value }))}
                className="w-full rounded-xl border border-input bg-background px-3.5 py-2.5 text-[13px] outline-none focus:border-brand"
              >
                <option value="active">Активен</option>
                <option value="disabled">Отключён</option>
              </select>
            </div>
            <div className="space-y-1.5">
              <Label>Индивидуальные разрешения</Label>
              <Input
                value={form.permissions}
                onChange={(e) => setForm((f) => ({ ...f, permissions: e.target.value }))}
                placeholder="Например: только просмотр"
              />
            </div>
          </div>
          <DialogFooter>
            <Button onClick={save} disabled={busy || !form.email || !form.name}>
              Сохранить
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}