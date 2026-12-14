export const FAKE_BANK_NOTICE =
  "КОТОБАНК — ФЕЙКОВЫЙ БАНК. ВЫМЫШЛЕННЫЙ ПРОЕКТ ДЛЯ ROLEPLAY И РАЗВЛЕЧЕНИЯ";

export const DEMO_DOC_NOTICE =
  "ДЕМОНСТРАЦИОННЫЙ ДОКУМЕНТ — НЕ ИМЕЕТ ЮРИДИЧЕСКОЙ И ФИНАНСОВОЙ СИЛЫ";

export const money = (value, currency = "₽") => {
  const n = Number(value || 0);
  return `${new Intl.NumberFormat("ru-RU", {
    minimumFractionDigits: Number.isInteger(n) ? 0 : 2,
    maximumFractionDigits: 2,
  }).format(n)} ${currency}`;
};

export const num = (value) => new Intl.NumberFormat("ru-RU").format(Number(value || 0));

export const fmtDate = (value) => {
  if (!value) return "—";
  return new Date(value).toLocaleDateString("ru-RU", {
    day: "2-digit",
    month: "short",
    year: "numeric",
    timeZone: "Europe/Moscow",
  });
};

export const fmtDateTime = (value) => {
  if (!value) return "—";
  return new Date(value).toLocaleString("ru-RU", {
    day: "2-digit",
    month: "short",
    hour: "2-digit",
    minute: "2-digit",
    timeZone: "Europe/Moscow",
  });
};

export const fmtTime = (value) => {
  if (!value) return "—";
  return new Date(value).toLocaleTimeString("ru-RU", {
    hour: "2-digit",
    minute: "2-digit",
    timeZone: "Europe/Moscow",
  });
};

export const maskAccount = (number) => {
  const s = String(number || "");
  return s.length > 4 ? `•• ${s.slice(-4)}` : s;
};

export const cardNumber = (last4) => `4400 •••• •••• ${last4 || "0000"}`;

export const initials = (name) =>
  String(name || "")
    .split(" ")
    .filter(Boolean)
    .slice(0, 2)
    .map((p) => p[0])
    .join("")
    .toUpperCase() || "КБ";

export const shortId = (id) => String(id || "").slice(-8).toUpperCase();

export const plural = (n, one, few, many) => {
  const abs = Math.abs(n) % 100;
  const last = abs % 10;
  if (abs > 10 && abs < 20) return many;
  if (last > 1 && last < 5) return few;
  if (last === 1) return one;
  return many;
};