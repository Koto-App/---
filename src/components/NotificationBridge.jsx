const db = globalThis.__B44_DB__ || { auth:{ isAuthenticated: async()=>false, me: async()=>null }, entities:new Proxy({}, { get:()=>({ filter:async()=>[], get:async()=>null, create:async()=>({}), update:async()=>({}), delete:async()=>({}) }) }), integrations:{ Core:{ UploadFile:async()=>({ file_url:'' }) } } };

import { useEffect } from "react";
import { useServerFn } from "@tanstack/react-start";

import { LOGO_URL } from "@/components/Brand";
import { getPushKey, savePushSubscription } from "@/lib/push-fns";

function urlBase64ToUint8Array(base64String) {
  const padding = "=".repeat((4 - (base64String.length % 4)) % 4);
  const base64 = (base64String + padding).replace(/-/g, "+").replace(/_/g, "/");
  const raw = atob(base64);
  const out = new Uint8Array(raw.length);
  for (let i = 0; i < raw.length; i += 1) out[i] = raw.charCodeAt(i);
  return out;
}

// Push-уведомления PWA: подписка на сервере + локальные уведомления, пока вкладка открыта.
export default function NotificationBridge({ userId }) {
  const keyFn = useServerFn(getPushKey);
  const saveFn = useServerFn(savePushSubscription);

  useEffect(() => {
    if (!userId || typeof window === "undefined") return;
    if (!("Notification" in window)) return;
    if (!import.meta.env.PROD) return;
    if (!("serviceWorker" in navigator) || !("PushManager" in window)) return;

    let cancelled = false;

    const setup = async () => {
      let permission = Notification.permission;
      if (permission === "default") {
        permission = await Notification.requestPermission().catch(() => "default");
      }
      if (permission !== "granted" || cancelled) return;

      const { key } = await keyFn();
      if (!key || cancelled) return;

      const registration = await navigator.serviceWorker.register("/api/public-routes/sw", { scope: "/" }).catch(() => null);
      const ready = registration || (await navigator.serviceWorker.ready);

      let subscription = await ready.pushManager.getSubscription();
      if (!subscription) {
        subscription = await ready.pushManager
          .subscribe({ userVisibleOnly: true, applicationServerKey: urlBase64ToUint8Array(key) })
          .catch(() => null);
      }
      if (!subscription || cancelled) return;

      const raw = subscription.toJSON();
      await saveFn({
        data: {
          endpoint: subscription.endpoint,
          p256dh: raw.keys?.p256dh || "",
          auth: raw.keys?.auth || "",
          user_agent: (navigator.userAgent || "").slice(0, 300),
        },
      }).catch(() => null);
    };

    const timer = setTimeout(() => setup().catch(() => null), 2500);
    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
  }, [userId]);

  useEffect(() => {
    if (!userId || typeof window === "undefined") return;
    const unsubscribe = db.entities.Notification.subscribe((event) => {
      if (event.type !== "create") return;
      const record = event.data;
      if (!record || record.user_id !== userId) return;
      if (!("Notification" in window) || Notification.permission !== "granted") return;
      if (document.visibilityState === "visible") return;
      try {
        new Notification(record.title || "КотоБанк", {
          body: record.body || "",
          icon: LOGO_URL,
          tag: record.id,
        });
      } catch {
        /* уведомления могут быть запрещены системой */
      }
    });
    return unsubscribe;
  }, [userId]);

  return null;
}