import { useEffect, useRef, useState } from "react";
import { Camera, X } from "lucide-react";
import { Button } from "@/components/ui/button";

// Сканирование QR прямо из приложения через камеру (BarcodeDetector API).
export default function QrScanner({ onResult }) {
  const [open, setOpen] = useState(false);
  const [error, setError] = useState("");
  const videoRef = useRef(null);
  const streamRef = useRef(null);

  const stop = () => {
    streamRef.current?.getTracks().forEach((t) => t.stop());
    streamRef.current = null;
  };

  useEffect(() => {
    if (!open) return;
    let cancelled = false;
    let raf = 0;

    const start = async () => {
      try {
        // Сначала просим доступ к камере — браузер покажет своё разрешение.
        const stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: "environment" } });
        if (cancelled) {
          stream.getTracks().forEach((t) => t.stop());
          return;
        }
        streamRef.current = stream;
        if (videoRef.current) {
          videoRef.current.srcObject = stream;
          await videoRef.current.play();
        }
        if (!("BarcodeDetector" in window)) {
          setError("Камера включена, но этот браузер не распознаёт QR сам — введите код из QR-кода вручную.");
          return;
        }
        const detector = new window.BarcodeDetector({ formats: ["qr_code"] });
        const tick = async () => {
          if (cancelled || !videoRef.current) return;
          try {
            const codes = await detector.detect(videoRef.current);
            const raw = codes?.[0]?.rawValue || "";
            if (raw) {
              const match = raw.match(/[?&]token=([A-Za-z0-9]+)/);
              onResult(match ? match[1] : raw.trim());
              setOpen(false);
              return;
            }
          } catch {
            /* кадр не распознан — пробуем следующий */
          }
          raf = requestAnimationFrame(() => setTimeout(tick, 350));
        };
        tick();
      } catch (err) {
        setError(
          err && (err.name === "NotAllowedError" || err.name === "SecurityError")
            ? "Вы запретили доступ к камере. Разрешите камеру для этого сайта в настройках браузера и попробуйте снова."
            : "Не удалось открыть камеру. Проверьте, что она не занята другим приложением.",
        );
      }
    };

    start();
    return () => {
      cancelled = true;
      cancelAnimationFrame(raf);
      stop();
    };
  }, [open]);

  return (
    <>
      <Button variant="secondary" className="w-full gap-2" onClick={() => { setError(""); setOpen(true); }}>
        <Camera className="h-4 w-4" /> Сканировать камерой
      </Button>

      {open && (
        <div className="fixed inset-0 z-[70] flex flex-col bg-black/95 p-4">
          <div className="flex items-center justify-between text-white">
            <p className="text-[13px] font-semibold">Наведите камеру на QR-код терминала</p>
            <button type="button" onClick={() => setOpen(false)} className="rounded-lg p-2 hover:bg-white/10" aria-label="Закрыть">
              <X className="h-5 w-5" />
            </button>
          </div>

          <div className="relative mx-auto mt-6 aspect-square w-full max-w-sm overflow-hidden rounded-3xl border border-white/20">
            <video ref={videoRef} playsInline muted className="h-full w-full object-cover" />
            <span className="pointer-events-none absolute inset-x-8 h-0.5 rounded-full bg-brand kb-scanline" />
            <div className="pointer-events-none absolute inset-6 rounded-2xl border-2 border-white/40" />
          </div>

          {error && <p className="mx-auto mt-4 max-w-sm text-center text-[12px] text-white/80">{error}</p>}
          <p className="mt-auto pb-2 text-center text-[11px] text-white/50">
            Камера используется только для распознавания QR-кода платежа
          </p>
        </div>
      )}
    </>
  );
}