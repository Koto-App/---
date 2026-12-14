import { Link } from "@tanstack/react-router";
import { LifeBuoy, LogOut, ShieldAlert } from "lucide-react";
import { LogoMark, BANK_NAME, APP_NAME } from "@/components/Brand";
import { Button } from "@/components/ui/button";

export default function BlockedScreen({ onLogout }) {
  return (
    <div className="kb-fade-in fixed inset-0 z-[55] flex items-center justify-center bg-background px-5">
      <div className="pointer-events-none absolute -top-32 left-1/2 h-80 w-80 -translate-x-1/2 rounded-full bg-destructive/15 blur-3xl" />
      <div className="relative w-full max-w-md rounded-[calc(var(--radius)+12px)] border border-border bg-card p-7 text-center shadow-xl">
        <div className="mx-auto flex items-center gap-2">
          <LogoMark size={40} />
          <div className="text-left">
            <p className="font-heading text-[14px] font-extrabold leading-none">{BANK_NAME}</p>
            <p className="mt-1 text-[9px] font-semibold uppercase tracking-[0.18em] text-muted-foreground">
              {APP_NAME}
            </p>
          </div>
        </div>

        <div className="mx-auto mt-7 flex h-16 w-16 items-center justify-center rounded-full bg-destructive/10">
          <ShieldAlert className="h-8 w-8 text-destructive" />
        </div>
        <h1 className="mt-4 font-heading text-[22px] font-extrabold leading-tight">Ваш аккаунт заблокирован</h1>
        <p className="mt-2 text-[13px] leading-relaxed text-muted-foreground">
          Обратитесь в поддержку — сотрудник проверит данные и восстановит доступ. Счета, карты и ИП
          приостановлены до разблокировки.
        </p>

        <div className="mt-6 space-y-2">
          <Button asChild className="w-full gap-2">
            <Link to="/support">
              <LifeBuoy className="h-4 w-4" /> Написать в поддержку
            </Link>
          </Button>
          <Button variant="ghost" className="w-full gap-2" onClick={onLogout}>
            <LogOut className="h-4 w-4" /> Выйти из аккаунта
          </Button>
        </div>
      </div>
    </div>
  );
}