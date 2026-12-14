import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { requireUser } from "@/lib/auth-middleware";
import { audit, creditAccount, debitAccount, notify, r2 } from "@/lib/banking.server";

function assertAdmin(user) {
  if (user.role !== "admin") {
    const error = new Error("Недостаточно прав");
    error.status = 403;
    throw error;
  }
}

// Блокировка аккаунта клиента: замораживаем счета и приостанавливаем ИП.
export const adminSetClientStatus = createServerFn({ method: "POST" })
  .middleware([requireUser])
  .validator(z.object({ userId: z.string(), status: z.enum(["active", "blocked"]), note: z.string().max(300).optional() }))
  .handler(async ({ data, context }) => {
    assertAdmin(context.user);
    const sr = context.getBase44().asServiceRole;
    const blocked = data.status === "blocked";

    await sr.entities.User.update(data.userId, { account_status: data.status });
    await sr.entities.Account.updateMany({ user_id: data.userId }, { $set: { status: blocked ? "frozen" : "active" } });
    await sr.entities.Business.updateMany(
      { user_id: data.userId, status: blocked ? "approved" : "suspended" },
      { $set: { status: blocked ? "suspended" : "approved" } },
    );
    await sr.entities.Card.updateMany({ user_id: data.userId }, { $set: { status: blocked ? "blocked" : "active" } });

    await notify(sr, {
      userId: data.userId,
      title: blocked ? "Аккаунт заблокирован" : "Аккаунт разблокирован",
      body: blocked
        ? data.note || "Счета, карты и ИП приостановлены. Напишите в поддержку для восстановления доступа."
        : data.note || "Доступ и все продукты восстановлены.",
      type: "system",
      link: "/support",
    });
    await audit(sr, {
      actor: context.user,
      action: blocked ? "Блокировка аккаунта" : "Разблокировка аккаунта",
      targetType: "user",
      targetId: data.userId,
      targetLabel: data.note,
    });
    return { ok: true };
  });

export const adminUnblockCard = createServerFn({ method: "POST" })
  .middleware([requireUser])
  .validator(z.object({ cardId: z.string() }))
  .handler(async ({ data, context }) => {
    assertAdmin(context.user);
    const sr = context.getBase44().asServiceRole;
    const card = await sr.entities.Card.get(data.cardId);
    if (!card) throw new Error("Карта не найдена");
    await sr.entities.Card.update(card.id, { status: "active", block_reason: "" });
    await notify(sr, {
      userId: card.user_id,
      title: "Карта разблокирована",
      body: `Поддержка КотоБанка разблокировала ${card.name} •••• ${card.last4}`,
      type: "card",
      link: "/cards",
    });
    await audit(sr, {
      actor: context.user,
      action: "Разблокировка карты",
      targetType: "card",
      targetId: card.id,
      targetLabel: `${card.name} •••• ${card.last4}`,
    });
    return { ok: true };
  });

// Переводы от 1 000 ₽ ждут одобрения сотрудника банка.
export const adminReviewTransfer = createServerFn({ method: "POST" })
  .middleware([requireUser])
  .validator(z.object({ txId: z.string(), decision: z.enum(["approve", "reject"]), note: z.string().max(300).optional() }))
  .handler(async ({ data, context }) => {
    assertAdmin(context.user);
    const sr = context.getBase44().asServiceRole;
    const tx = await sr.entities.Transaction.get(data.txId);
    if (!tx) throw new Error("Операция не найдена");
    if (tx.status !== "review") throw new Error("Операция уже обработана");

    if (data.decision === "reject") {
      await sr.entities.Transaction.update(tx.id, {
        status: "rejected",
        comment: data.note || tx.comment || "Отклонено сотрудником банка",
      });
      await notify(sr, {
        userId: tx.from_user_id,
        title: "Перевод отклонён",
        body: `${r2(tx.amount)} ₽ · ${tx.to_user_name || "получатель"}. ${data.note || "Обратитесь в поддержку"}`,
        type: "money_out",
        link: "/history",
      });
      await audit(sr, {
        actor: context.user,
        action: "Отклонение перевода",
        targetType: "transaction",
        targetId: tx.id,
        targetLabel: tx.reference,
      });
      return { ok: true, status: "rejected" };
    }

    const [from, to] = await Promise.all([
      sr.entities.Account.get(tx.from_account_id),
      sr.entities.Account.get(tx.to_account_id),
    ]);
    if (!from || !to) throw new Error("Счёт операции недоступен");
    await debitAccount(sr, from.id, tx.amount);
    await creditAccount(sr, to.id, tx.amount);
    await sr.entities.Transaction.update(tx.id, { status: "success" });

    await notify(sr, {
      userId: tx.from_user_id,
      title: "Перевод одобрен",
      body: `${r2(tx.amount)} ₽ · ${tx.to_user_name || "получатель"}`,
      type: "money_out",
      link: "/history",
    });
    if (tx.to_user_id && tx.to_user_id !== tx.from_user_id) {
      await notify(sr, {
        userId: tx.to_user_id,
        title: "Поступление средств",
        body: `${tx.from_user_name || "Клиент"} · ${r2(tx.amount)} ₽`,
        type: "money_in",
        link: "/history",
      });
    }
    await audit(sr, {
      actor: context.user,
      action: "Одобрение перевода",
      targetType: "transaction",
      targetId: tx.id,
      targetLabel: tx.reference,
    });
    return { ok: true, status: "success" };
  });