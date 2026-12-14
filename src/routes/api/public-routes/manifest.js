const db = globalThis.__B44_DB__ || { auth:{ isAuthenticated: async()=>false, me: async()=>null }, entities:new Proxy({}, { get:()=>({ filter:async()=>[], get:async()=>null, create:async()=>({}), update:async()=>({}), delete:async()=>({}) }) }), integrations:{ Core:{ UploadFile:async()=>({ file_url:'' }) } } };

import { createFileRoute } from "@tanstack/react-router";

const ICON =
  "https://db.app/api/apps/6b1d8fd2947a03957e615f39/files/mp/public/6b1d8fd2947a03957e615f39/2c19f041b400e50826a17471c617f7d4_kotobank-logo.jpg";

const MANIFEST = {
  name: "Лапки Онлайн — КотоБанк",
  short_name: "Лапки Онлайн",
  description:
    "Лапки Онлайн — приложение цифрового банка КотоБанк для roleplay: счета, карты, переводы, KPay и кабинет ИП.",
  lang: "ru",
  dir: "ltr",
  id: "/",
  start_url: "/",
  scope: "/",
  display: "standalone",
  orientation: "portrait",
  background_color: "#f7f3f0",
  theme_color: "#a2252a",
  categories: ["finance", "entertainment"],
  icons: [
    { src: ICON, sizes: "192x192", type: "image/webp", purpose: "any" },
    { src: ICON, sizes: "512x512", type: "image/webp", purpose: "any" },
    { src: ICON, sizes: "512x512", type: "image/webp", purpose: "maskable" },
  ],
};

export const Route = createFileRoute("/api/public-routes/manifest")({
  server: {
    handlers: {
      GET: async () =>
        new Response(JSON.stringify(MANIFEST), {
          headers: {
            "content-type": "application/manifest+json; charset=utf-8",
            "cache-control": "public, max-age=3600",
          },
        }),
    },
  },
});