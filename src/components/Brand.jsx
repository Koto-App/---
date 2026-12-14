const db = globalThis.__B44_DB__ || { auth:{ isAuthenticated: async()=>false, me: async()=>null }, entities:new Proxy({}, { get:()=>({ filter:async()=>[], get:async()=>null, create:async()=>({}), update:async()=>({}), delete:async()=>({}) }) }), integrations:{ Core:{ UploadFile:async()=>({ file_url:'' }) } } };

import { cn } from "@/lib/utils";

export const LOGO_URL =
  "https://db.app/api/apps/6b1d8fd2947a03957e615f39/files/mp/public/6b1d8fd2947a03957e615f39/2c19f041b400e50826a17471c617f7d4_kotobank-logo.jpg";

export const BANK_NAME = "КотоБанк";
export const APP_NAME = "Лапки Онлайн";

export function LogoMark({ className, size = 36 }) {
  return (
    <img
      src={LOGO_URL}
      alt="КотоБанк"
      width={size}
      height={size}
      className={cn("rounded-[26%] object-cover shadow-sm", className)}
      style={{ width: size, height: size }}
    />
  );
}

export default function Brand({ compact = false, className }) {
  return (
    <span className={cn("flex items-center gap-2.5", className)}>
      <LogoMark size={compact ? 32 : 38} />
      <span className="min-w-0">
        <span className="block font-heading text-[15px] font-extrabold leading-none tracking-tight">
          {BANK_NAME}
        </span>
        <span className="mt-1 block text-[9.5px] font-semibold uppercase tracking-[0.18em] text-muted-foreground">
          {APP_NAME}
        </span>
      </span>
    </span>
  );
}