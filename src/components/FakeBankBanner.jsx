import { AlertTriangle } from "lucide-react";
import { cn } from "@/lib/utils";

export const FAKE_BANK_LABEL =
  "КОТОБАНК — ФЕЙКОВЫЙ БАНК. ВЫМЫШЛЕННЫЙ ПРОЕКТ ДЛЯ ROLEPLAY И РАЗВЛЕЧЕНИЯ";

export default function FakeBankBanner({ className }) {
  return (
    <div
      className={cn(
        "flex items-center gap-2 rounded-xl border border-destructive/25 bg-destructive/[0.07] px-3 py-2",
        className,
      )}
    >
      <AlertTriangle className="h-3.5 w-3.5 shrink-0 text-destructive" />
      <p className="text-[10px] font-bold uppercase leading-tight tracking-[0.08em] text-destructive">
        {FAKE_BANK_LABEL}
      </p>
    </div>
  );
}