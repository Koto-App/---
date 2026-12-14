import { money } from "@/lib/format";
import { cn } from "@/lib/utils";

const TYPE_LABEL = {
  current: "Текущий",
  savings: "Накопительный",
  currency: "Валютный",
  kids: "Детский",
  business: "Бизнес",
  extra: "Дополнительный",
};

export const ACCOUNT_TYPES = [
  { value: "current", label: "Текущий" },
  { value: "savings", label: "Накопительный" },
  { value: "currency", label: "Валютный" },
  { value: "kids", label: "Детский" },
  { value: "business", label: "Бизнес" },
  { value: "extra", label: "Дополнительный" },
];

export function AccountSelect({ accounts = [], value, onChange, className, includeAll = false }) {
  return (
    <select
      value={value || ""}
      onChange={(e) => onChange(e.target.value)}
      className={cn(
        "w-full appearance-none rounded-xl border border-input bg-background px-3.5 py-2.5 text-[13px] font-medium outline-none transition-colors focus:border-brand",
        className,
      )}
    >
      {includeAll && <option value="">Все счета</option>}
      {!includeAll && !value && <option value="">Выберите счёт</option>}
      {accounts.map((a) => (
        <option key={a.id} value={a.id}>
          {a.name} · {money(a.balance, a.currency)} · {TYPE_LABEL[a.type] || a.type}
        </option>
      ))}
    </select>
  );
}

export default function AccountRow({ account, onClick }) {
  const Comp = onClick ? "button" : "div";
  return (
    <Comp
      type={onClick ? "button" : undefined}
      onClick={onClick}
      className={cn(
        "flex w-full items-center gap-3 rounded-[calc(var(--radius)+4px)] border border-border bg-card px-4 py-3.5 text-left transition-colors",
        onClick && "hover:border-brand/40",
      )}
    >
      <div className="min-w-0 flex-1">
        <p className="truncate text-[13.5px] font-semibold">{account.name}</p>
        <p className="truncate text-[11px] text-muted-foreground">
          {TYPE_LABEL[account.type] || account.type} · {account.number}
        </p>
      </div>
      <div className="text-right">
        <p className="kb-num text-[13.5px] font-bold">{money(account.balance, account.currency)}</p>
        {account.status !== "active" && (
          <p className="text-[10.5px] font-semibold text-muted-foreground">
            {account.status === "closed" ? "Закрыт" : "Заморожен"}
          </p>
        )}
      </div>
    </Comp>
  );
}