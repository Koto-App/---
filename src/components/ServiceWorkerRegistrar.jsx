import { useEffect } from "react";

/**
 * Registers the offline service worker on the published app only.
 * Skipped in the dev preview so hot reload and fresh code are never served from cache.
 */
export default function ServiceWorkerRegistrar() {
  useEffect(() => {
    if (!import.meta.env.PROD) return;
    if (typeof navigator === "undefined" || !("serviceWorker" in navigator)) return;

    const register = () => {
      navigator.serviceWorker.register("/api/public-routes/sw", { scope: "/" }).catch(() => {});
    };

    if (document.readyState === "complete") register();
    else window.addEventListener("load", register, { once: true });
  }, []);

  return null;
}