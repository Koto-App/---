import {
  ArrowDownLeft,
  ArrowLeftRight,
  ArrowUpRight,
  CreditCard,
  Landmark,
  Nfc,
  Percent,
  PiggyBank,
  QrCode,
  Receipt,
  Settings2,
} from "lucide-react";
import { useAuth } from "@/lib/AuthContext";
import { fmtDateTime, money } from "@/lib/format";
import { cn } from "@/lib/utils";
import StatusBadge from "@/components/StatusBadge";

const ICONS = {
  transfer: ArrowLeftRight,
  payment: Receipt,
  kpay: Nfc,
  qr: QrCode,
  credit: Landmark,
  deposit: PiggyBank,
  withdrawal: ArrowUpRight,
  commission: Percent,
  income: ArrowDownLeft,
  adjustment: Settings2,
};

export function txSign(tx, userId) {
  if (!userId) return "out";
  if (tx.to_user_id === userId && tx.from_user_id !== userId) return "in";
  if (tx.from_user_id === userId) return "out";
  return tx.type === "income" || tx.type === "deposit" ? "in" : "out";
}

export default function TxList({ items = [], empty = "Операций пока нет", showStatus = false }) {
  const { user } = useAuth();

  if (!items.length) {
    return (
      <div className="rounded-[calc(var(--radius)+6px)] border border-dashed border-border px-4 py-10 text-center text-[12.5px] text-muted-foreground">
        {empty}
      </div>
    );
  }

  return (
    <div className="divide-y divide-border overflow-hidden rounded-[calc(var(--radius)+6px)] border border-border bg-card">
      {items.map((tx) => {
        const Icon = ICONS[tx.type] || CreditCard;
        const direction = txSign(tx, user?.id);
        const positive = direction === "in";
        return (
          <div key={tx.id} className="flex items-center gap-3 px-3.5 py-3">
            <span
              className={cn(
                "flex h-9 w-9 shrink-0 items-center justify-center rounded-full",
                positive ? "bg-emerald-500/10 text-emerald-600 dark:text-emerald-400" : "bg-secondary text-foreground",
              )}
            >
              <Icon className="h-4 w-4" />
            </span>
            <div className="min-w-0 flex-1">
              <p className="truncate text-[13px] font-semibold">{tx.description || tx.provider || "Операция"}</p>
              <p className="truncate text-[11px] text-muted-foreground">
                {fmtDateTime(tx.created_date)}
                {tx.reference ? ` · ${tx.reference}` : ""}
              </p>
            </div>
            <div className="shrink-0 text-right">
              <p
                className={cn(
                  "kb-num text-[13px] font-bold",
                  positive ? "text-emerald-600 dark:text-emerald-400" : "text-foreground",
                )}
              >
                {positive ? "+" : "−"}
                {money(tx.amount)}
              </p>
              {showStatus && tx.status !== "success" ? (
                <StatusBadge status={tx.status} className="mt-0.5" />
              ) : (
                <p className="text-[10.5px] text-muted-foreground">{tx.commission ? `комиссия ${money(tx.commission)}` : " "}</p>
              )}
            </div>
          </div>
        );
      })}
    </div>
  );
}