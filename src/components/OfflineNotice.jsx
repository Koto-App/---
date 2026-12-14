import { useEffect, useState } from "react";
import { WifiOff } from "lucide-react";

export default function OfflineNotice() {
  const [offline, setOffline] = useState(false);

  useEffect(() => {
    const sync = () => setOffline(!navigator.onLine);
    sync();
    window.addEventListener("online", sync);
    window.addEventListener("offline", sync);
    return () => {
      window.removeEventListener("online", sync);
      window.removeEventListener("offline", sync);
    };
  }, []);

  if (!offline) return null;

  return (
    <div className="mb-4 flex items-start gap-2.5 rounded-2xl border border-border bg-secondary px-3.5 py-2.5 text-[12.5px] leading-snug text-muted-foreground">
      <WifiOff className="mt-0.5 h-4 w-4 shrink-0" />
      <span>
        Нет интернета. Открыта сохранённая копия — балансы и операции обновятся, когда связь вернётся.
      </span>
    </div>
  );
}