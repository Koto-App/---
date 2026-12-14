import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { requireUser } from "@/lib/auth-middleware";
import { ensureClient } from "@/lib/banking.server";

const PIN_RE = /^\d{5}$/;

async function hashPin(pin, userId) {
  const data = new TextEncoder().encode(`kotobank:${userId}:${pin}`);
  const digest = await crypto.subtle.digest("SHA-256", data);
  return Array.from(new Uint8Array(digest))
    .map((b) => b.toString(16).padStart(2, "0"))
    .join("");
}

const publicUser = (user) => ({
  id: user.id,
  email: user.email,
  full_name: user.full_name,
  first_name: user.first_name || "",
  last_name: user.last_name || "",
  phone: user.phone || "",
  role: user.role,
  client_id: user.client_id,
  account_status: user.account_status || "active",
  pin_set: !!user.pin_set,
  avatar_url: user.avatar_url || "",
});

export const getSessionProfile = createServerFn({ method: "POST" })
  .middleware([requireUser])
  .handler(async ({ context }) => {
    const sr = context.getBase44().asServiceRole;
    const user = await ensureClient(sr, context.user);
    return publicUser(user);
  });

export const completeOnboarding = createServerFn({ method: "POST" })
  .middleware([requireUser])
  .validator(
    z.object({
      first_name: z.string().min(1).max(40),
      last_name: z.string().min(1).max(40),
      phone: z.string().min(5).max(24),
      pin: z.string().regex(PIN_RE),
    }),
  )
  .handler(async ({ data, context }) => {
    const sr = context.getBase44().asServiceRole;
    const pin_hash = await hashPin(data.pin, context.user.id);
    const full_name = `${data.first_name.trim()} ${data.last_name.trim()}`.trim();
    await sr.entities.User.update(context.user.id, {
      first_name: data.first_name.trim(),
      last_name: data.last_name.trim(),
      phone: data.phone.trim(),
      pin_hash,
      pin_set: true,
    });
    return { ok: true, full_name };
  });

export const verifyPin = createServerFn({ method: "POST" })
  .middleware([requireUser])
  .validator(z.object({ pin: z.string().regex(PIN_RE) }))
  .handler(async ({ data, context }) => {
    const sr = context.getBase44().asServiceRole;
    const user = await sr.entities.User.get(context.user.id);
    if (!user?.pin_hash) return { ok: true, pin_set: false };
    const hash = await hashPin(data.pin, context.user.id);
    return { ok: hash === user.pin_hash, pin_set: true };
  });

export const changePin = createServerFn({ method: "POST" })
  .middleware([requireUser])
  .validator(z.object({ currentPin: z.string().optional(), newPin: z.string().regex(PIN_RE) }))
  .handler(async ({ data, context }) => {
    const sr = context.getBase44().asServiceRole;
    const user = await sr.entities.User.get(context.user.id);
    if (user?.pin_hash) {
      if (!data.currentPin || !PIN_RE.test(data.currentPin)) throw new Error("Введите текущий PIN-код");
      const current = await hashPin(data.currentPin, context.user.id);
      if (current !== user.pin_hash) throw new Error("Текущий PIN-код неверен");
    }
    await sr.entities.User.update(context.user.id, {
      pin_hash: await hashPin(data.newPin, context.user.id),
      pin_set: true,
    });
    return { ok: true };
  });

export const updatePersonal = createServerFn({ method: "POST" })
  .middleware([requireUser])
  .validator(
    z.object({
      first_name: z.string().min(1).max(40),
      last_name: z.string().min(1).max(40),
      phone: z.string().min(5).max(24),
      avatar_url: z.string().max(500).optional(),
    }),
  )
  .handler(async ({ data, context }) => {
    const sr = context.getBase44().asServiceRole;
    const patch = {
      first_name: data.first_name.trim(),
      last_name: data.last_name.trim(),
      phone: data.phone.trim(),
    };
    if (data.avatar_url !== undefined) patch.avatar_url = data.avatar_url;
    await sr.entities.User.update(context.user.id, patch);
    return { ok: true };
  });

export const saveTimezone = createServerFn({ method: "POST" })
  .middleware([requireUser])
  .validator(z.object({ tz_offset: z.number().min(-840).max(840) }))
  .handler(async ({ data, context }) => {
    const sr = context.getBase44().asServiceRole;
    await sr.entities.User.update(context.user.id, { tz_offset: Math.round(data.tz_offset) });
    return { ok: true };
  });