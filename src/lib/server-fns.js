import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { requireUser } from "@/lib/auth-middleware";
import {
  creditAccount,
  debitAccount,
  ensureClient,
  findAccountByNumber,
  findUserByContact,
  getPrimaryAccount,
  makeAccountNumber,
  makeReference,
  notify,
  r2,
  resolveCard,
  businessForUser,
} from "@/lib/banking.server";

const RATES = { RUB: 1, USD: 90, EUR: 100 };
const convert = (amount, from, to) => r2((Number(amount) * (RATES[from] || 1)) / (RATES[to] || 1));

const userTx = (userId) => ({
  $or: [{ from_user_id: userId }, { to_user_id: userId }],
});

export const getOverview = createServerFn({ method: "POST" })
  .middleware([requireUser])
  .handler(async ({ context }) => {
    const sr = context.getBase44().asServiceRole;
    const user = await ensureClient(sr, context.user);
    const [accounts, cards, txPage, notifPage, news, business, credits] = await Promise.all([
      sr.entities.Account.filter({ user_id: user.id }, { sort: "-created_date", limit: 20 }),
      sr.entities.Card.filter({ user_id: user.id }, { sort: "-created_date", limit: 20 }),
      sr.entities.Transaction.filter(userTx(user.id), { sort: "-created_date", limit: 6 }),
      sr.entities.Notification.filter({ user_id: user.id }, { sort: "-created_date", limit: 30 }),
      sr.entities.News.filter({ published: true }, { sort: "-created_date", limit: 4 }),
      businessForUser(sr, user.id),
      sr.entities.Credit.filter({ user_id: user.id, status: "active" }),
    ]);
    const unread = (notifPage.items || []).filter((n) => !n.read).length;
    return {
      user: {
        id: user.id,
        full_name: user.full_name,
        email: user.email,
        client_id: user.client_id,
        role: user.role,
        service_level: user.service_level,
        account_status: user.account_status,
        created_date: user.created_date,
      },
      accounts: accounts.items || [],
      cards: cards.items || [],
      transactions: txPage.items || [],
      notifications: (notifPage.items || []).slice(0, 4),
      unread,
      news: news.items || [],
      business,
      activeCredits: credits.length,
    };
  });

export const listAccounts = createServerFn({ method: "POST" })
  .middleware([requireUser])
  .handler(async ({ context }) => {
    const sr = context.getBase44().asServiceRole;
    await ensureClient(sr, context.user);
    const page = await sr.entities.Account.filter({ user_id: context.user.id }, { sort: "-created_date", limit: 50 });
    return page.items || [];
  });

export const openAccount = createServerFn({ method: "POST" })
  .middleware([requireUser])
  .validator(z.object({ type: z.enum(["current", "savings", "currency", "kids", "business", "extra"]), name: z.string().min(1).max(60) }))
  .handler(async ({ data, context }) => {
    const sr = context.getBase44().asServiceRole;
    await ensureClient(sr, context.user);
    const account = await sr.entities.Account.create({
      user_id: context.user.id,
      user_email: context.user.email,
      number: makeAccountNumber(),
      name: data.name,
      type: data.type,
      currency: data.type === "currency" ? "USD" : "RUB",
      balance: 0,
      status: "active",
      is_primary: false,
    });
    await notify(sr, {
      userId: context.user.id,
      title: "Открыт новый счёт",
      body: `${data.name} · ${account.number}`,
      type: "system",
      link: "/accounts",
    });
    return account;
  });

export const renameAccount = createServerFn({ method: "POST" })
  .middleware([requireUser])
  .validator(z.object({ id: z.string(), name: z.string().min(1).max(60) }))
  .handler(async ({ data, context }) => {
    const sr = context.getBase44().asServiceRole;
    const account = await sr.entities.Account.get(data.id);
    if (!account || account.user_id !== context.user.id) throw new Error("Счёт не найден");
    return await sr.entities.Account.update(data.id, { name: data.name });
  });

export const closeAccount = createServerFn({ method: "POST" })
  .middleware([requireUser])
  .validator(z.object({ id: z.string() }))
  .handler(async ({ data, context }) => {
    const sr = context.getBase44().asServiceRole;
    const account = await sr.entities.Account.get(data.id);
    if (!account || account.user_id !== context.user.id) throw new Error("Счёт не найден");
    if (account.is_primary) throw new Error("Основной счёт нельзя закрыть");
    if (r2(account.balance) > 0) throw new Error("Сначала переведите остаток на другой счёт");
    return await sr.entities.Account.update(data.id, { status: "closed" });
  });

export const transferOwn = createServerFn({ method: "POST" })
  .middleware([requireUser])
  .validator(z.object({ fromId: z.string(), toId: z.string(), amount: z.number().positive() }))
  .handler(async ({ data, context }) => {
    const sr = context.getBase44().asServiceRole;
    const [from, to] = await Promise.all([sr.entities.Account.get(data.fromId), sr.entities.Account.get(data.toId)]);
    if (!from || !to || from.user_id !== context.user.id || to.user_id !== context.user.id) {
      throw new Error("Счёт не найден");
    }
    if (from.id === to.id) throw new Error("Выберите разные счета");
    if (from.status !== "active" || to.status !== "active") throw new Error("Счёт недоступен");
    const credited = convert(data.amount, from.currency || "RUB", to.currency || "RUB");
    await debitAccount(sr, from.id, data.amount);
    await creditAccount(sr, to.id, credited);
    const tx = await sr.entities.Transaction.create({
      reference: makeReference("TR"),
      type: "transfer",
      status: "success",
      amount: r2(data.amount),
      currency: from.currency || "RUB",
      description: `Перевод между своими счетами: ${from.name} → ${to.name}`,
      from_user_id: context.user.id,
      from_user_name: context.user.full_name,
      from_account_id: from.id,
      to_user_id: context.user.id,
      to_user_name: context.user.full_name,
      to_account_id: to.id,
      channel: "internal",
    });
    await notify(sr, {
      userId: context.user.id,
      title: "Перевод между счетами",
      body: `${from.name} → ${to.name} · ${r2(data.amount)} ${from.currency || "RUB"}`,
      type: "money_out",
      link: "/history",
    });
    return tx;
  });

export const listCards = createServerFn({ method: "POST" })
  .middleware([requireUser])
  .handler(async ({ context }) => {
    const sr = context.getBase44().asServiceRole;
    await ensureClient(sr, context.user);
    const [cards, accounts] = await Promise.all([
      sr.entities.Card.filter({ user_id: context.user.id }, { sort: "-created_date", limit: 20 }),
      sr.entities.Account.filter({ user_id: context.user.id }, { limit: 50 }),
    ]);
    const balances = {};
    (accounts.items || []).forEach((a) => {
      balances[a.id] = a.balance;
    });
    return (cards.items || []).map((c) => ({ ...c, balance: balances[c.account_id] ?? 0 }));
  });

export const issueCard = createServerFn({ method: "POST" })
  .middleware([requireUser])
  .validator(z.object({ type: z.enum(["virtual", "debit", "premium", "kids", "business"]), accountId: z.string() }))
  .handler(async ({ data, context }) => {
    const sr = context.getBase44().asServiceRole;
    const account = await sr.entities.Account.get(data.accountId);
    if (!account || account.user_id !== context.user.id) throw new Error("Счёт не найден");
    const names = {
      virtual: "КотоБанк Виртуальная",
      debit: "КотоБанк Дебетовая",
      premium: "КотоБанк Premium",
      kids: "КотоБанк Детская",
      business: "КотоБанк Бизнес",
    };
    const card = await sr.entities.Card.create({
      user_id: context.user.id,
      user_email: context.user.email,
      account_id: account.id,
      type: data.type,
      name: names[data.type],
      last4: String(Math.floor(1000 + Math.random() * 9000)),
      expiry: "12/29",
      holder: (context.user.full_name || "Клиент КотоБанка").toUpperCase(),
      status: "active",
      daily_limit: 100000,
      monthly_limit: 500000,
      contactless: true,
      online_payments: true,
    });
    await notify(sr, { userId: context.user.id, title: "Карта выпущена", body: names[data.type], type: "card", link: "/cards" });
    return card;
  });

export const setCardStatus = createServerFn({ method: "POST" })
  .middleware([requireUser])
  .validator(z.object({ cardId: z.string(), action: z.enum(["block", "unblock"]) }))
  .handler(async ({ data, context }) => {
    const sr = context.getBase44().asServiceRole;
    const card = await sr.entities.Card.get(data.cardId);
    if (!card || card.user_id !== context.user.id) throw new Error("Карта не найдена");
    const blocked = data.action === "block";
    if (!blocked) {
      throw new Error("Разблокировать карту может только поддержка — создайте обращение в разделе «Поддержка»");
    }
    await sr.entities.Card.update(card.id, {
      status: "blocked",
      block_reason: "Заблокирована клиентом. Разблокировка — через поддержку",
    });
    await notify(sr, {
      userId: context.user.id,
      title: blocked ? "Карта заблокирована" : "Карта разблокирована",
      body: `${card.name} •••• ${card.last4}`,
      type: "card",
      link: "/cards",
    });
    return { status: blocked ? "blocked" : "active" };
  });

export const updateCard = createServerFn({ method: "POST" })
  .middleware([requireUser])
  .validator(
    z.object({
      cardId: z.string(),
      daily_limit: z.number().nonnegative(),
      monthly_limit: z.number().nonnegative(),
      contactless: z.boolean(),
      online_payments: z.boolean(),
    }),
  )
  .handler(async ({ data, context }) => {
    const sr = context.getBase44().asServiceRole;
    const card = await sr.entities.Card.get(data.cardId);
    if (!card || card.user_id !== context.user.id) throw new Error("Карта не найдена");
    return await sr.entities.Card.update(card.id, {
      daily_limit: data.daily_limit,
      monthly_limit: data.monthly_limit,
      contactless: data.contactless,
      online_payments: data.online_payments,
    });
  });

export const reissueCard = createServerFn({ method: "POST" })
  .middleware([requireUser])
  .validator(z.object({ cardId: z.string() }))
  .handler(async ({ data, context }) => {
    const sr = context.getBase44().asServiceRole;
    const card = await sr.entities.Card.get(data.cardId);
    if (!card || card.user_id !== context.user.id) throw new Error("Карта не найдена");
    const updated = await sr.entities.Card.update(card.id, {
      last4: String(Math.floor(1000 + Math.random() * 9000)),
      expiry: "12/29",
      ...(card.status === "blocked" ? {} : { status: "active", block_reason: "" }),
    });
    await notify(sr, {
      userId: context.user.id,
      title: "Карта перевыпущена",
      body: `${card.name} · новые реквизиты •••• ${updated.last4}`,
      type: "card",
      link: "/cards",
    });
    return updated;
  });

export const createTransfer = createServerFn({ method: "POST" })
  .middleware([requireUser])
  .validator(
    z.object({
      fromAccountId: z.string().min(1),
      cardId: z.string().optional(),
      amount: z.number().positive(),
      toAccountId: z.string().optional(),
      toAccountNumber: z.string().optional(),
      toEmail: z.string().optional(),
      toPhone: z.string().optional(),
      toBusinessId: z.string().optional(),
      toBusinessCode: z.string().optional(),
      comment: z.string().max(140).optional(),
    }),
  )
  .handler(async ({ data, context }) => {
    const sr = context.getBase44().asServiceRole;
    if (context.user.account_status === "blocked") throw new Error("Аккаунт заблокирован КотоБанком — обратитесь в поддержку");
    const from = await sr.entities.Account.get(data.fromAccountId);
    if (!from || from.user_id !== context.user.id) throw new Error("Счёт списания не найден");
    if (data.cardId) await resolveCard(sr, context.user.id, data.cardId);

    let targetAccount = null;
    let targetUserId = null;
    let targetName = "";
    let business = null;

    if (data.toBusinessId || data.toBusinessCode) {
      if (data.toBusinessId) {
        business = await sr.entities.Business.get(data.toBusinessId).catch(() => null);
      } else {
        const rows = await sr.entities.Business.filter({ business_code: data.toBusinessCode.trim() });
        business = rows[0] || null;
      }
      if (!business) throw new Error("Предприятие не найдено");
      if (business.status !== "approved") throw new Error("Предприятие не принимает платежи");
      targetAccount = await sr.entities.Account.get(business.account_id).catch(() => null);
      if (!targetAccount) throw new Error("У предприятия нет расчётного счёта");
      targetUserId = business.user_id;
      targetName = business.name;
    } else if (data.toAccountId) {
      targetAccount = await sr.entities.Account.get(data.toAccountId).catch(() => null);
      if (!targetAccount) throw new Error("Счёт получателя не найден");
      targetUserId = targetAccount.user_id;
    } else if (data.toAccountNumber) {
      targetAccount = await findAccountByNumber(sr, data.toAccountNumber);
      if (!targetAccount) throw new Error("Счёт с таким номером не найден");
      targetUserId = targetAccount.user_id;
    } else {
      const found = await findUserByContact(sr, { email: data.toEmail, phone: data.toPhone });
      if (!found) throw new Error("Получатель не найден в КотоБанке. Проверьте email или телефон");
      if (found.id === context.user.id) throw new Error("Нельзя перевести самому себе — выберите свой другой счёт");
      targetAccount = await getPrimaryAccount(sr, found.id);
      if (!targetAccount) throw new Error("У получателя нет открытого счёта");
      targetUserId = found.id;
      targetName = found.full_name || found.email;
    }

    if (targetAccount.status !== "active") throw new Error("Счёт получателя закрыт или заморожен");
    if (targetAccount.id === from.id) throw new Error("Выберите другой счёт получателя");

    if (!targetName) {
      if (targetUserId === context.user.id) {
        targetName = context.user.full_name || context.user.email;
      } else {
        const targetUser = await sr.entities.User.get(targetUserId).catch(() => null);
        targetName = targetUser?.full_name || targetUser?.email || "получатель";
      }
    }

    const credited = convert(data.amount, from.currency || "RUB", targetAccount.currency || "RUB");
    const isOwnAccount = targetUserId === context.user.id;
    // Переводы от 1 000 ₽ другому клиенту или бизнесу проводит сотрудник банка.
    const requiresApproval = !isOwnAccount && r2(data.amount) >= 1000;
    if (!requiresApproval) {
      await debitAccount(sr, from.id, data.amount);
      await creditAccount(sr, targetAccount.id, credited);
    }

    const tx = await sr.entities.Transaction.create({
      reference: makeReference("TR"),
      type: "transfer",
      status: requiresApproval ? "review" : "success",
      amount: r2(data.amount),
      currency: from.currency || "RUB",
      description:
        business
          ? `Перевод бизнесу «${business.name}»`
          : targetUserId === context.user.id
            ? `Перевод между своими счетами: ${from.name} → ${targetAccount.name}`
            : `Перевод клиенту ${targetName}`,
      comment: data.comment || "",
      from_user_id: context.user.id,
      from_user_name: context.user.full_name,
      from_account_id: from.id,
      to_user_id: targetUserId,
      to_user_name: targetName,
      to_account_id: targetAccount.id,
      business_id: business?.id,
      card_id: data.cardId,
      channel: "transfer",
    });

    await notify(sr, {
      userId: context.user.id,
      title: requiresApproval ? "Перевод на проверке" : "Перевод выполнен",
      body: requiresApproval
        ? `${targetName} · ${r2(data.amount)} ${from.currency || "RUB"} — ждёт одобрения сотрудника банка`
        : `${targetName} · ${r2(data.amount)} ${from.currency || "RUB"}`,
      type: "money_out",
      link: "/history",
    });
    if (!requiresApproval && targetUserId && targetUserId !== context.user.id) {
      await notify(sr, {
        userId: targetUserId,
        title: "Поступление средств",
        body: `${context.user.full_name || "Клиент"} · ${r2(credited)} ${targetAccount.currency || "RUB"}`,
        type: "money_in",
        link: "/history",
      });
    }
    return { ...tx, requiresApproval };
  });

// Справочник получателей для страницы переводов: клиенты с открытым счётом и предприятия.
export const listTransferTargets = createServerFn({ method: "POST" })
  .middleware([requireUser])
  .handler(async ({ context }) => {
    const sr = context.getBase44().asServiceRole;
    const [users, accountsPage, businessesPage] = await Promise.all([
      sr.entities.User.list(),
      sr.entities.Account.filter({ status: "active" }, { limit: 300 }),
      sr.entities.Business.filter({ status: "approved" }, { limit: 100 }),
    ]);
    const accounts = accountsPage.items || [];
    const accountById = new Map(accounts.map((a) => [a.id, a]));
    const accountByUser = new Map();
    for (const account of accounts) {
      if (!account.user_id) continue;
      const current = accountByUser.get(account.user_id);
      if (!current || account.is_primary) accountByUser.set(account.user_id, account);
    }

    const clients = users
      .filter((user) => user.id !== context.user.id && accountByUser.has(user.id))
      .map((user) => {
        const account = accountByUser.get(user.id);
        return {
          id: user.id,
          name: user.full_name || user.email,
          email: user.email,
          account_id: account.id,
          account_number: account.number,
          currency: account.currency || "RUB",
        };
      })
      .sort((a, b) => a.name.localeCompare(b.name, "ru"));

    const businesses = (businessesPage.items || [])
      .filter((business) => business.account_id && accountById.has(business.account_id))
      .map((business) => ({
        id: business.id,
        name: business.name,
        code: business.business_code,
        category: business.category,
        account_id: business.account_id,
        account_number: accountById.get(business.account_id).number,
      }));

    return { clients, businesses };
  });

export const payService = createServerFn({ method: "POST" })
  .middleware([requireUser])
  .validator(
    z.object({
      accountId: z.string(),
      cardId: z.string().optional(),
      category: z.string(),
      provider: z.string(),
      requisite: z.string().max(60).optional(),
      amount: z.number().positive(),
      saveTemplate: z.boolean().optional(),
    }),
  )
  .handler(async ({ data, context }) => {
    const sr = context.getBase44().asServiceRole;
    const account = await sr.entities.Account.get(data.accountId);
    if (!account || account.user_id !== context.user.id) throw new Error("Счёт не найден");
    if (data.cardId) await resolveCard(sr, context.user.id, data.cardId);
    await debitAccount(sr, account.id, data.amount);

    const tx = await sr.entities.Transaction.create({
      reference: makeReference("PM"),
      type: "payment",
      status: "success",
      amount: r2(data.amount),
      currency: account.currency || "RUB",
      description: `Оплата: ${data.provider}`,
      category: data.category,
      provider: data.provider,
      requisite: data.requisite || "",
      from_user_id: context.user.id,
      from_user_name: context.user.full_name,
      from_account_id: account.id,
      card_id: data.cardId,
      channel: "payment",
    });

    if (data.saveTemplate) {
      await sr.entities.PaymentTemplate.create({
        user_id: context.user.id,
        label: data.provider,
        category: data.category,
        provider: data.provider,
        requisite: data.requisite || "",
        amount: r2(data.amount),
        favorite: true,
      });
    }
    await notify(sr, {
      userId: context.user.id,
      title: "Платёж выполнен",
      body: `${data.provider} · ${r2(data.amount)} ${account.currency || "RUB"}`,
      type: "money_out",
      link: "/payments",
    });
    return tx;
  });

export const listTransactions = createServerFn({ method: "POST" })
  .middleware([requireUser])
  .validator(z.object({ limit: z.number().min(1).max(100).optional(), type: z.string().optional(), cursor: z.string().optional() }).optional())
  .handler(async ({ data, context }) => {
    const sr = context.getBase44().asServiceRole;
    const query = userTx(context.user.id);
    if (data?.type && data.type !== "all") query.type = data.type;
    const page = await sr.entities.Transaction.filter(query, {
      sort: "-created_date",
      limit: data?.limit || 40,
      ...(data?.cursor ? { cursor: data.cursor } : {}),
    });
    return page;
  });

export const listPaymentsData = createServerFn({ method: "POST" })
  .middleware([requireUser])
  .handler(async ({ context }) => {
    const sr = context.getBase44().asServiceRole;
    const [txPage, templates, accounts] = await Promise.all([
      sr.entities.Transaction.filter({ from_user_id: context.user.id, type: "payment" }, { sort: "-created_date", limit: 20 }),
      sr.entities.PaymentTemplate.filter({ user_id: context.user.id }, { sort: "-created_date", limit: 20 }),
      sr.entities.Account.filter({ user_id: context.user.id, status: "active" }, { limit: 20 }),
    ]);
    return { payments: txPage.items || [], templates: templates.items || [], accounts: accounts.items || [] };
  });

export const deleteTemplate = createServerFn({ method: "POST" })
  .middleware([requireUser])
  .validator(z.object({ id: z.string() }))
  .handler(async ({ data, context }) => {
    const sr = context.getBase44().asServiceRole;
    const tpl = await sr.entities.PaymentTemplate.get(data.id);
    if (!tpl || tpl.user_id !== context.user.id) throw new Error("Шаблон не найден");
    await sr.entities.PaymentTemplate.delete(data.id);
    return { ok: true };
  });

export const listNotifications = createServerFn({ method: "POST" })
  .middleware([requireUser])
  .handler(async ({ context }) => {
    const sr = context.getBase44().asServiceRole;
    const page = await sr.entities.Notification.filter({ user_id: context.user.id }, { sort: "-created_date", limit: 60 });
    return page.items || [];
  });

export const markNotificationsRead = createServerFn({ method: "POST" })
  .middleware([requireUser])
  .validator(z.object({ id: z.string().optional() }))
  .handler(async ({ data, context }) => {
    const sr = context.getBase44().asServiceRole;
    if (data.id) {
      const n = await sr.entities.Notification.get(data.id);
      if (n?.user_id === context.user.id) await sr.entities.Notification.update(data.id, { read: true });
    } else {
      await sr.entities.Notification.updateMany({ user_id: context.user.id, read: false }, { $set: { read: true } });
    }
    return { ok: true };
  });

export const updateProfile = createServerFn({ method: "POST" })
  .middleware([requireUser])
  .validator(z.object({ phone: z.string().max(30).optional(), avatar_url: z.string().max(500).optional() }))
  .handler(async ({ data, context }) => {
    const sr = context.getBase44().asServiceRole;
    const patch = {};
    if (data.phone !== undefined) patch.phone = data.phone;
    if (data.avatar_url !== undefined) patch.avatar_url = data.avatar_url;
    await sr.entities.User.update(context.user.id, patch);
    return { ok: true };
  });

export const getProfile = createServerFn({ method: "POST" })
  .middleware([requireUser])
  .handler(async ({ context }) => {
    const sr = context.getBase44().asServiceRole;
    const user = await ensureClient(sr, context.user);
    const [accounts, cards, credits, deposits, business] = await Promise.all([
      sr.entities.Account.filter({ user_id: user.id }, { limit: 50 }),
      sr.entities.Card.filter({ user_id: user.id }, { limit: 20 }),
      sr.entities.Credit.filter({ user_id: user.id }, { limit: 50 }),
      sr.entities.Deposit.filter({ user_id: user.id }, { limit: 50 }),
      businessForUser(sr, user.id),
    ]);
    return {
      user,
      accounts: accounts.items || [],
      cards: cards.items || [],
      credits: credits.items || [],
      deposits: deposits.items || [],
      business,
    };
  });