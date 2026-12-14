import { useEffect, useState } from "react";
import { Link, useNavigate, useRouterState } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { motion } from "framer-motion";
import {
  ArrowLeftRight,
  Bell,
  Briefcase,
  ClipboardList,
  CreditCard,
  FileClock,
  House,
  Landmark,
  LifeBuoy,
  LogOut,
  Monitor,
  Nfc,
  Percent,
  PiggyBank,
  QrCode,
  Receipt,
  ScrollText,
  ShieldCheck,
  Store,
  UserCog,
  UserRound,
  Users,
  Wallet,
} from "lucide-react";
import Brand from "@/components/Brand";
import NotificationBridge from "@/components/NotificationBridge";
import FakeBankBanner from "@/components/FakeBankBanner";
import OfflineNotice from "@/components/OfflineNotice";
import ThemeToggle from "@/components/ThemeToggle";
import BlockedScreen from "@/components/shell/BlockedScreen";
import PinLock from "@/components/shell/PinLock";
import { useAuth } from "@/lib/AuthContext";
import { getSessionProfile } from "@/lib/profile-fns";
import { initials } from "@/lib/format";
import { cn } from "@/lib/utils";

const CLIENT_NAV = [
  { to: "/", label: "Главная", icon: House },
  { to: "/accounts", label: "Счета", icon: Wallet },
  { to: "/cards", label: "Карты", icon: CreditCard },
  { to: "/transfers", label: "Переводы", icon: ArrowLeftRight },
  { to: "/payments", label: "Платежи", icon: Receipt },
  { to: "/kpay", label: "KPay", icon: Nfc },
  { to: "/qr", label: "Оплата по QR", icon: QrCode },
  { to: "/credits", label: "Кредиты", icon: Landmark },
  { to: "/deposits", label: "Вклады", icon: PiggyBank },
];

const SERVICE_NAV = [
  { to: "/business", label: "Мой бизнес", icon: Store },
  { to: "/support", label: "Поддержка", icon: LifeBuoy },
  { to: "/profile", label: "Профиль", icon: UserRound },
];

const ADMIN_NAV = [
  { to: "/admin", label: "Дашборд", icon: ShieldCheck },
  { to: "/admin/users", label: "Пользователи", icon: Users },
  { to: "/admin/support", label: "Обращения", icon: LifeBuoy },
  { to: "/admin/transactions", label: "Операции", icon: ScrollText },
  { to: "/admin/credits", label: "Кредиты", icon: ClipboardList },
  { to: "/admin/business", label: "Заявки ИП", icon: Briefcase },
  { to: "/admin/terminals", label: "Терминалы", icon: Monitor },
  { to: "/admin/commissions", label: "Комиссии", icon: Percent },
  { to: "/admin/staff", label: "Сотрудники", icon: UserCog },
  { to: "/admin/audit", label: "Журнал", icon: FileClock },
];

const MOBILE_NAV = [
  { to: "/", label: "Главная", icon: House },
  { to: "/accounts", label: "Счета", icon: Wallet },
  { to: "/kpay", label: "KPay", icon: Nfc, center: true },
  { to: "/payments", label: "Платежи", icon: Receipt },
  { to: "/profile", label: "Профиль", icon: UserRound },
];

const BLOCKED_ALLOWED = ["/support", "/notifications", "/onboarding"];

function isActive(pathname, to) {
  if (to === "/") return pathname === "/";
  if (to === "/admin") return pathname === "/admin";
  return pathname === to || pathname.startsWith(`${to}/`);
}

function NavLink({ item, pathname, compact = false }) {
  const active = isActive(pathname, item.to);
  const Icon = item.icon;
  return (
    <Link
      to={item.to}
      className={cn(
        "group relative flex items-center gap-2.5 rounded-xl px-3 py-2 text-[13px] font-semibold transition-all duration-200",
        compact && "px-2.5 py-2 text-[12.5px]",
        active
          ? "bg-primary text-primary-foreground shadow-sm"
          : "text-muted-foreground hover:bg-secondary hover:text-foreground",
      )}
    >
      <Icon className={cn("h-4 w-4 shrink-0", active ? "opacity-100" : "opacity-70")} />
      <span className="truncate">{item.label}</span>
    </Link>
  );
}

export default function AppShell({ children }) {
  const { user, logout } = useAuth();
  const navigate = useNavigate();
  const pathname = useRouterState({ select: (s) => s.location.pathname });
  const fetchProfile = useServerFn(getSessionProfile);
  const { data: profile } = useQuery({ queryKey: ["session-profile"], queryFn: () => fetchProfile() });

  const [unlocked, setUnlocked] = useState(false);

  useEffect(() => {
    if (typeof window !== "undefined") setUnlocked(sessionStorage.getItem("kb_unlocked") === "1");
  }, []);

  const pinSet = !!profile?.pin_set;

  useEffect(() => {
    if (profile && !pinSet && pathname !== "/onboarding") navigate({ to: "/onboarding" });
  }, [profile?.id, pinSet, pathname]);

  const isAdmin = (profile?.role || user?.role) === "admin";
  const displayName =
    profile?.first_name || profile?.full_name || user?.full_name || "Клиент";
  const firstName = String(displayName).split(" ")[0];

  const blocked = profile?.account_status === "blocked";
  const blockedAllowed = BLOCKED_ALLOWED.some((p) => pathname === p || pathname.startsWith(`${p}/`));
  const showBlocked = blocked && !blockedAllowed;

  const unlock = () => {
    if (typeof window !== "undefined") sessionStorage.setItem("kb_unlocked", "1");
    setUnlocked(true);
  };

  const signOut = () => {
    if (typeof window !== "undefined") sessionStorage.removeItem("kb_unlocked");
    logout();
  };

  return (
    <div className="min-h-screen bg-background">
      <aside className="fixed inset-y-0 left-0 z-30 hidden w-[252px] flex-col border-r border-border bg-sidebar px-3 py-5 lg:flex">
        <Link to="/" className="mb-6 px-2">
          <Brand />
        </Link>

        <div className="kb-scroll flex-1 overflow-y-auto pr-1">
          <p className="kb-label mb-2 px-3">Клиент</p>
          <nav className="space-y-0.5">
            {CLIENT_NAV.map((item) => (
              <NavLink key={item.to} item={item} pathname={pathname} />
            ))}
          </nav>

          <p className="kb-label mb-2 mt-5 px-3">Сервисы</p>
          <nav className="space-y-0.5">
            {SERVICE_NAV.map((item) => (
              <NavLink key={item.to} item={item} pathname={pathname} />
            ))}
          </nav>

          {isAdmin && (
            <>
              <p className="kb-label mb-2 mt-5 px-3">Администрирование</p>
              <nav className="space-y-0.5">
                {ADMIN_NAV.map((item) => (
                  <NavLink key={item.to} item={item} pathname={pathname} compact />
                ))}
              </nav>
            </>
          )}
        </div>

        <div className="mt-4 rounded-2xl border border-border bg-card p-3">
          <div className="flex items-center gap-2.5">
            <span className="flex h-8 w-8 items-center justify-center rounded-full bg-brand-soft text-[11px] font-bold text-brand">
              {initials(displayName)}
            </span>
            <div className="min-w-0 flex-1">
              <p className="truncate text-[12.5px] font-semibold">{displayName}</p>
              <p className="truncate text-[10.5px] text-muted-foreground">
                {isAdmin ? "Администратор" : "Клиент"}
              </p>
            </div>
            <button
              type="button"
              onClick={signOut}
              aria-label="Выйти"
              className="rounded-lg p-1.5 text-muted-foreground transition-colors hover:bg-secondary hover:text-foreground"
            >
              <LogOut className="h-4 w-4" />
            </button>
          </div>
        </div>
      </aside>

      <div className="lg:pl-[252px]">
        <header className="sticky top-0 z-20 border-b border-border bg-background/85 backdrop-blur-xl lg:hidden">
          <div className="flex items-center justify-between px-4 py-2.5">
            <Link to="/">
              <Brand compact />
            </Link>
            <div className="flex items-center gap-0.5">
              <ThemeToggle />
              <Link
                to="/notifications"
                className="relative rounded-lg p-2 text-muted-foreground hover:bg-secondary"
                aria-label="Уведомления"
              >
                <Bell className="h-[18px] w-[18px]" />
              </Link>
              <Link
                to="/profile"
                className="ml-1 flex h-8 w-8 items-center justify-center rounded-full bg-brand-soft text-[11px] font-bold text-brand"
              >
                {initials(displayName)}
              </Link>
            </div>
          </div>
        </header>

        <main className="mx-auto w-full max-w-6xl px-4 pb-28 pt-4 sm:px-6 lg:pb-14 lg:pt-7">
          <div className="mb-4 hidden items-center justify-between lg:flex">
            <FakeBankBanner className="max-w-2xl flex-1" />
            <div className="ml-3 flex items-center gap-1">
              <ThemeToggle />
              <Link
                to="/notifications"
                className="relative rounded-lg p-2 text-muted-foreground hover:bg-secondary"
                aria-label="Уведомления"
              >
                <Bell className="h-[18px] w-[18px]" />
              </Link>
            </div>
          </div>
          <div className="mb-4 lg:hidden">
            <FakeBankBanner />
          </div>
          <OfflineNotice />
          <motion.div
            key={pathname}
            initial={{ opacity: 0, y: 10 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.36, ease: [0.22, 1, 0.36, 1] }}
          >
            {children}
          </motion.div>
        </main>
      </div>

      <nav className="fixed inset-x-0 bottom-0 z-30 border-t border-border bg-background/90 pb-[env(safe-area-inset-bottom)] backdrop-blur-xl lg:hidden">
        <div className="grid grid-cols-5">
          {MOBILE_NAV.map((item) => {
            const active = isActive(pathname, item.to);
            const Icon = item.icon;
            if (item.center) {
              return (
                <Link
                  key={item.to}
                  to={item.to}
                  className="relative flex flex-col items-center justify-end pb-2.5 text-[10px] font-semibold text-muted-foreground"
                >
                  <span
                    className={cn(
                      "kb-tap -mt-5 mb-1 flex h-12 w-12 items-center justify-center rounded-2xl text-white shadow-lg transition-transform",
                      active ? "scale-105" : "",
                    )}
                    style={{
                      background: "linear-gradient(145deg, hsl(var(--brand)), hsl(var(--brand-deep)))",
                      boxShadow: "0 14px 30px -14px hsl(var(--brand) / 0.9)",
                    }}
                  >
                    <Icon className="h-5 w-5" />
                  </span>
                  {item.label}
                </Link>
              );
            }
            return (
              <Link
                key={item.to}
                to={item.to}
                className={cn(
                  "kb-tap flex flex-col items-center gap-1 py-2.5 text-[10px] font-semibold transition-colors",
                  active ? "text-brand" : "text-muted-foreground",
                )}
              >
                <Icon className="h-[19px] w-[19px]" />
                {item.label}
              </Link>
            );
          })}
        </div>
      </nav>

      <NotificationBridge userId={profile?.id} />
      {showBlocked && <BlockedScreen onLogout={signOut} />}
      {!showBlocked && pinSet && !unlocked && pathname !== "/onboarding" && (
        <PinLock name={firstName} onUnlock={unlock} />
      )}
    </div>
  );
}