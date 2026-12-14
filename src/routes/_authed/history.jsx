import { createFileRoute } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { useState } from "react";
import { PageHeader } from "@/components/PageParts";
import TxList from "@/components/TxList";
import { Button } from "@/components/ui/button";
import { listTransactions } from "@/lib/server-fns";
import { cn } from "@/lib/utils";

export const Route = createFileRoute("/_authed/history")({
  component: HistoryPage,
});

const FILTERS = [
  { value: "all", label: "Все" },
  { value: "transfer", label: "Переводы" },
  { value: "payment", label: "Платежи" },
  { value: "kpay", label: "KPay" },
  { value: "qr", label: "QR" },
  { value: "credit", label: "Кредиты" },
  { value: "deposit", label: "Вклады" },
  { value: "withdrawal", label: "Выводы" },
];

function HistoryPage() {
  const fetchTx = useServerFn(listTransactions);
  const [type, setType] = useState("all");
  const [pages, setPages] = useState([]);
  const { data, isLoading, refetch } = useQuery({
    queryKey: ["history", type],
    queryFn: () => fetchTx({ data: { limit: 40, type } }),
  });

  const items = [...(data?.items || []), ...pages];

  const loadMore = async () => {
    if (!data?.next_cursor) return;
    const next = await fetchTx({ data: { limit: 40, type, cursor: data.next_cursor } });
    setPages((prev) => [...prev, ...(next.items || [])]);
  };

  return (
    <div>
      <PageHeader title="История операций" subtitle="Все движения средств по вашим продуктам" />

      <div className="mb-4 flex flex-wrap gap-1.5">
        {FILTERS.map((f) => (
          <button
            key={f.value}
            type="button"
            onClick={() => {
              setPages([]);
              setType(f.value);
              refetch();
            }}
            className={cn(
              "rounded-full px-3 py-1.5 text-[12px] font-semibold transition-colors",
              type === f.value ? "bg-primary text-primary-foreground" : "bg-secondary text-muted-foreground hover:text-foreground",
            )}
          >
            {f.label}
          </button>
        ))}
      </div>

      {isLoading ? (
        <div className="h-64 animate-pulse rounded-2xl bg-secondary/60" />
      ) : (
        <TxList items={items} empty="Операций с таким фильтром нет" showStatus />
      )}

      {data?.has_more && (
        <div className="mt-4 text-center">
          <Button variant="secondary" size="sm" onClick={loadMore}>
            Показать ещё
          </Button>
        </div>
      )}
    </div>
  );
}