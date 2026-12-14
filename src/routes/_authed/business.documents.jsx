import { createFileRoute, Link } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { FileText, Printer } from "lucide-react";
import { PageHeader } from "@/components/PageParts";
import { Button } from "@/components/ui/button";
import { getBusinessData } from "@/lib/business-fns";
import { DEMO_DOC_NOTICE, fmtDate, money } from "@/lib/format";

export const Route = createFileRoute("/_authed/business/documents")({
  component: DocumentsPage,
});

function DocumentsPage() {
  const fetchBusiness = useServerFn(getBusinessData);
  const { data, isLoading } = useQuery({ queryKey: ["business"], queryFn: () => fetchBusiness() });

  if (isLoading) return <div className="h-64 animate-pulse rounded-2xl bg-secondary/60" />;
  const b = data?.business;
  if (!b) {
    return (
      <div className="mx-auto max-w-md py-16 text-center">
        <FileText className="mx-auto h-8 w-8 text-muted-foreground" />
        <h1 className="mt-3 font-heading text-xl font-extrabold">Документы появятся после одобрения ИП</h1>
        <p className="mt-2 text-[12.5px] text-muted-foreground">
          Подайте заявку на открытие виртуального ИП — после одобрения здесь появятся свидетельство, договор
          эквайринга и справки.
        </p>
        <Button asChild className="mt-5">
          <Link to="/business">К заявке на ИП</Link>
        </Button>
      </div>
    );
  }

  const docs = [
    {
      title: "Свидетельство о регистрации ИП",
      rows: [
        ["ID ИП", b.business_code || "—"],
        ["Наименование", b.name],
        ["Владелец", b.owner_name],
        ["Сфера деятельности", b.category],
        ["Адрес", b.address],
        ["Дата регистрации", b.approved_at ? fmtDate(b.approved_at) : "—"],
      ],
    },
    {
      title: "Договор эквайринга",
      rows: [
        ["Предприятие", b.name],
        ["ID ИП", b.business_code || "—"],
        ["Терминалов", String((data.terminals || []).length)],
        ["Комиссия", b.commission_rate ? `${b.commission_rate}% (индивидуальная)` : "по тарифной сетке"],
        ["Бизнес-счёт", (data.terminals || [])[0]?.store_name ? "открыт" : "—"],
      ],
    },
    {
      title: "Реквизиты бизнес-счёта",
      rows: [
        ["Наименование", `ИП «${b.name}»`],
        ["Номер счёта", data?.business?.account_id ? String(data.business.account_id).slice(-8).toUpperCase() : "—"],
        ["Доступный баланс", money(data?.balance)],
        ["Банк", "КотоБанк"],
      ],
    },
    {
      title: "Справка о доходах",
      rows: [
        ["Доход за сегодня", money(data?.stats?.todayIncome)],
        ["Доход за месяц", money(data?.stats?.monthIncome)],
        ["Общий доход", money(data?.stats?.totalIncome)],
        ["Удержано комиссий", money(data?.stats?.commissions)],
      ],
    },
  ];

  return (
    <div>
      <PageHeader
        title="Документы"
        subtitle="Демонстрационные документы предприятия"
        action={
          <Button size="sm" variant="secondary" className="gap-1.5" onClick={() => window.print()}>
            <Printer className="h-4 w-4" /> Печать
          </Button>
        }
      />

      <div className="grid gap-4 sm:grid-cols-2">
        {docs.map((doc) => (
          <article key={doc.title} className="rounded-[calc(var(--radius)+6px)] border border-border bg-card p-5">
            <div className="flex items-center gap-2">
              <FileText className="h-4 w-4 text-brand" />
              <h2 className="text-[13.5px] font-bold">{doc.title}</h2>
            </div>
            <dl className="mt-3 space-y-1.5">
              {doc.rows.map(([k, v]) => (
                <div key={k} className="flex items-start justify-between gap-3 border-b border-border/60 pb-1.5 last:border-0">
                  <dt className="text-[11.5px] text-muted-foreground">{k}</dt>
                  <dd className="text-right text-[11.5px] font-semibold">{v}</dd>
                </div>
              ))}
            </dl>
            <p className="mt-3 rounded-lg bg-secondary/60 px-2.5 py-1.5 text-[9.5px] font-semibold uppercase leading-tight tracking-[0.06em] text-muted-foreground">
              {DEMO_DOC_NOTICE}
            </p>
          </article>
        ))}
      </div>
    </div>
  );
}