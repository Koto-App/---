import { createFileRoute, Link } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { Building2, ChevronRight, LogOut, ShieldCheck, Store } from "lucide-react";
import { PageHeader, Section } from "@/components/PageParts";
import PersonalForm from "@/components/profile/PersonalForm";
import PinChangeCard from "@/components/profile/PinChangeCard";
import StatusBadge from "@/components/StatusBadge";
import ThemeToggle from "@/components/ThemeToggle";
import { Button } from "@/components/ui/button";
import { useAuth } from "@/lib/AuthContext";
import { getProfile } from "@/lib/server-fns";
import { fmtDate, initials, money } from "@/lib/format";

export const Route = createFileRoute("/_authed/profile")({
  component: ProfilePage,
});

function ProfilePage() {
  const { user, logout } = useAuth();
  const fetchProfile = useServerFn(getProfile);
  const { data } = useQuery({ queryKey: ["profile"], queryFn: () => fetchProfile() });

  const profile = data?.user || user;

  const accounts = data?.accounts || [];
  const total = accounts.filter((a) => a.status === "active").reduce((s, a) => s + Number(a.balance || 0), 0);
  const business = data?.business;

  return (
    <div>
      <PageHeader title="Профиль" subtitle="Данные клиента и настройки аккаунта" />

      <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_360px]">
        <div className="space-y-6">
          <div className="rounded-[calc(var(--radius)+8px)] border border-border bg-card p-5">
            <div className="flex items-center gap-4">
              <span className="flex h-16 w-16 items-center justify-center overflow-hidden rounded-2xl bg-brand-soft text-lg font-bold text-brand">
                {profile?.avatar_url ? (
                  <img src={profile.avatar_url} alt="" className="h-full w-full object-cover" />
                ) : (
                  initials(profile?.full_name)
                )}
              </span>
              <div className="min-w-0">
                <p className="font-heading text-xl font-extrabold">{profile?.full_name || "Клиент КотоБанка"}</p>
                <p className="text-[12px] text-muted-foreground">{profile?.email}</p>
                <div className="mt-1.5 flex flex-wrap items-center gap-2">
                  <StatusBadge status={profile?.account_status || "active"} />
                  <span className="text-[10.5px] uppercase tracking-[0.12em] text-muted-foreground">
                    Клиент {profile?.client_id || "—"}
                  </span>
                </div>
              </div>
            </div>

            <dl className="mt-5 grid grid-cols-2 gap-3 text-[12px] sm:grid-cols-4">
              <div>
                <dt className="text-muted-foreground">Дата регистрации</dt>
                <dd className="font-semibold">{profile?.created_date ? fmtDate(profile.created_date) : "—"}</dd>
              </div>
              <div>
                <dt className="text-muted-foreground">Уровень</dt>
                <dd className="font-semibold">{profile?.service_level || "basic"}</dd>
              </div>
              <div>
                <dt className="text-muted-foreground">Счетов</dt>
                <dd className="font-semibold">{accounts.length}</dd>
              </div>
              <div>
                <dt className="text-muted-foreground">Общий баланс</dt>
                <dd className="kb-num font-semibold">{money(total)}</dd>
              </div>
            </dl>
          </div>

          <Section title="Личные данные">
            <PersonalForm profile={profile} />
          </Section>

          <Section title="Безопасность входа">
            <PinChangeCard pinSet={!!profile?.pin_set} />
          </Section>

          <Section title="Мои продукты">
            <div className="grid gap-2 sm:grid-cols-2">
              <Link to="/accounts" className="flex items-center justify-between rounded-xl border border-border bg-card px-4 py-3 hover:border-brand/40">
                <span className="text-[12.5px] font-semibold">Счета</span>
                <ChevronRight className="h-4 w-4 text-muted-foreground" />
              </Link>
              <Link to="/cards" className="flex items-center justify-between rounded-xl border border-border bg-card px-4 py-3 hover:border-brand/40">
                <span className="text-[12.5px] font-semibold">Карты</span>
                <ChevronRight className="h-4 w-4 text-muted-foreground" />
              </Link>
              <Link to="/credits" className="flex items-center justify-between rounded-xl border border-border bg-card px-4 py-3 hover:border-brand/40">
                <span className="text-[12.5px] font-semibold">Кредиты</span>
                <ChevronRight className="h-4 w-4 text-muted-foreground" />
              </Link>
              <Link to="/deposits" className="flex items-center justify-between rounded-xl border border-border bg-card px-4 py-3 hover:border-brand/40">
                <span className="text-[12.5px] font-semibold">Вклады</span>
                <ChevronRight className="h-4 w-4 text-muted-foreground" />
              </Link>
            </div>
          </Section>
        </div>

        <div className="space-y-6">
          <Section title="Бизнес">
            <div className="rounded-[calc(var(--radius)+4px)] border border-border bg-card p-4">
              {business ? (
                <>
                  <div className="flex items-center gap-2">
                    <Store className="h-4 w-4 text-brand" />
                    <p className="text-[13px] font-bold">{business.name}</p>
                  </div>
                  <p className="mt-1 text-[11.5px] text-muted-foreground">
                    {business.business_code || "заявка"} · <StatusBadge status={business.status} className="ml-1" />
                  </p>
                  <Link to="/business" className="mt-3 inline-block text-[12px] font-semibold text-brand hover:underline">
                    Открыть кабинет ИП
                  </Link>
                </>
              ) : (
                <>
                  <div className="flex items-center gap-2">
                    <Building2 className="h-4 w-4 text-brand" />
                    <p className="text-[13px] font-bold">Стать предпринимателем</p>
                  </div>
                  <p className="mt-1 text-[11.5px] text-muted-foreground">
                    Подайте заявку на виртуальное ИП и получите терминалы.
                  </p>
                  <Link to="/business" className="mt-3 inline-block text-[12px] font-semibold text-brand hover:underline">
                    Подать заявку
                  </Link>
                </>
              )}
            </div>
          </Section>

          <Section title="Поддержка">
            <div className="rounded-[calc(var(--radius)+4px)] border border-border bg-card p-4">
              <p className="text-[12px] leading-relaxed text-muted-foreground">
                Возникли вопросы по карте, платежу или ИП? Напишите в службу поддержки — обращение получит номер
                и статус.
              </p>
              <Link to="/support" className="mt-3 inline-block text-[12px] font-semibold text-brand hover:underline">
                Открыть обращения
              </Link>
            </div>
          </Section>

          <Section title="Аккаунт">
            <div className="space-y-2 rounded-[calc(var(--radius)+4px)] border border-border bg-card p-4">
              <div className="flex items-center justify-between">
                <div>
                  <p className="text-[12.5px] font-semibold">Тема оформления</p>
                  <p className="text-[11px] text-muted-foreground">Светлая и тёмная</p>
                </div>
                <ThemeToggle className="border border-border" />
              </div>
              {user?.role === "admin" && (
                <Link
                  to="/admin"
                  className="flex items-center gap-2 rounded-lg bg-secondary px-3 py-2 text-[12px] font-semibold"
                >
                  <ShieldCheck className="h-4 w-4 text-brand" /> Административная панель
                </Link>
              )}
              <Button variant="outline" className="w-full gap-1.5" onClick={() => logout()}>
                <LogOut className="h-4 w-4" /> Выйти из аккаунта
              </Button>
            </div>
          </Section>
        </div>
      </div>
    </div>
  );
}