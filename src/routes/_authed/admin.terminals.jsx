import { createFileRoute } from "@tanstack/react-router";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { useState } from "react";
import { toast } from "sonner";
import { PageHeader } from "@/components/PageParts";
import StatusBadge from "@/components/StatusBadge";
import { adminSetTerminalStatus, adminTerminals } from "@/lib/admin-fns";
import { money } from "@/lib/format";

export const Route = createFileRoute("/_authed/admin/terminals")({
  component: AdminTerminalsPage,
});

const STATUSES = ["active", "inactive", "maintenance", "blocked"];

function AdminTerminalsPage() {
  const queryClient = useQueryClient();
  const fetchTerminals = useServerFn(adminTerminals);
  const statusFn = useServerFn(adminSetTerminalStatus);
  const { data: rows = [], isLoading } = useQuery({ queryKey: ["admin-terminals"], queryFn: () => fetchTerminals() });
  const [busy, setBusy] = useState(false);

  const change = async (terminal, status) => {
    setBusy(true);
    try {
      await statusFn({ data: { terminalId: terminal.id, status } });
      toast.success("Статус терминала обновлён");
      await queryClient.invalidateQueries();
    } catch (e) {
      toast.error(e.message || "Ошибка");
    } finally {
      setBusy(false);
    }
  };

  return (
    <div>
      <PageHeader title="Терминалы" subtitle="Все терминалы предпринимателей" />

      {isLoading ? (
        <div className="h-64 animate-pulse rounded-2xl bg-secondary/60" />
      ) : (
        <div className="overflow-x-auto rounded-[calc(var(--radius)+6px)] border border-border bg-card">
          <table className="w-full min-w-[860px] text-left text-[12px]">
            <thead className="border-b border-border bg-secondary/50 text-[10.5px] uppercase tracking-[0.08em] text-muted-foreground">
              <tr>
                <th className="px-3 py-2.5 font-semibold">Терминал</th>
                <th className="px-3 py-2.5 font-semibold">ИП</th>
                <th className="px-3 py-2.5 font-semibold">Адрес</th>
                <th className="px-3 py-2.5 text-center font-semibold">Операций</th>
                <th className="px-3 py-2.5 text-right font-semibold">Оборот</th>
                <th className="px-3 py-2.5 font-semibold">Статус</th>
                <th className="px-3 py-2.5 font-semibold">Действие</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-border">
              {rows.map((t) => (
                <tr key={t.id} className="hover:bg-secondary/30">
                  <td className="px-3 py-2.5">
                    <p className="font-semibold">{t.name}</p>
                    <p className="text-[10px] text-muted-foreground">{t.code} · {t.store_name}</p>
                  </td>
                  <td className="px-3 py-2.5 text-muted-foreground">
                    {t.business_name}
                    <span className="block text-[10px]">{t.business_code}</span>
                  </td>
                  <td className="px-3 py-2.5 text-muted-foreground">{t.address}</td>
                  <td className="px-3 py-2.5 text-center">{t.payments_count || 0}</td>
                  <td className="kb-num px-3 py-2.5 text-right font-semibold">{money(t.turnover || 0)}</td>
                  <td className="px-3 py-2.5">
                    <StatusBadge status={t.status} />
                  </td>
                  <td className="px-3 py-2.5">
                    <select
                      value={t.status}
                      onChange={(e) => change(t, e.target.value)}
                      disabled={busy}
                      className="rounded-lg border border-input bg-background px-2 py-1 text-[11px] outline-none"
                    >
                      {STATUSES.map((s) => (
                        <option key={s} value={s}>
                          {s}
                        </option>
                      ))}
                    </select>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}