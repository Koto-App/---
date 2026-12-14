import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { requireUser } from "@/lib/auth-middleware";
import {
  audit,
  businessForUser,
  creditAccount,
  debitAccount,
  getBusinessBalance,
  getTiers,
  makeReference,
  makeTerminalCode,
  monthStartISO,
  notify,
  r2,
} from "@/lib/banking.server";

async function requireBusiness(sr, user) {
  const business = await businessForUser(sr, user.id);
  if (!business) throw new Error("У вас нет зарегистрированного ИП");
  if (business.status !== "approved" && business.status !== "suspended") {
    throw new Error("Заявка на ИП ещё не одобрена");
  }
  return business;
}

export const getBusinessData = createServerFn({ method: "POST" })
  .middleware([requireUser])
  .handler(async ({ context }) => {
    const sr = context.getBase44().asServiceRole;
    const business = await businessForUser(sr, context.user.id);
    if (!business) return { business: null };

    const [terminalsPage, paymentsPage, txPage, accountsPage, tiers] = await Promise.all([
      sr.entities.Terminal.filter({ business_id: business.id }, { sort: "-created_date", limit: 30 }),
      sr.entities.TerminalPayment.filter({ business_id: business.id }, { sort: "-created_date", limit: 40 }),
      sr.entities.Transaction.filter({ business_id: business.id, status: "success" }, { sort: "-created_date", limit: 500 }),
      sr.entities.Account.filter({ user_id: context.user.id }, { limit: 30 }),
      getTiers(sr),
    ]);

    const tx = txPage.items || [];
    const todayStart = new Date();
    todayStart.setUTCHours(0, 0, 0, 0);
    const monthStart = monthStartISO();
    const income = (rows) => r2(rows.reduce((s, t) => s + Number(t.net_amount ?? t.amount ?? 0), 0));

    const todayRows = tx.filter((t) => new Date(t.created_date) >= todayStart);
    const monthRows = tx.filter((t) => new Date(t.created_date) >= new Date(monthStart));
    const commissions = r2(tx.reduce((s, t) => s + Number(t.commission || 0), 0));

    const balance = await getBusinessBalance(sr, business);
    return {
      business,
      balance,
      terminals: terminalsPage.items || [],
      payments: paymentsPage.items || [],
      transactions: tx.slice(0, 25),
      accounts: (accountsPage.items || []).filter((a) => a.status === "active" && a.type !== "business"),
      tiers,
      stats: {
        totalIncome: income(tx),
        todayIncome: income(todayRows),
        monthIncome: income(monthRows),
        paymentsCount: tx.length,
        commissions,
        monthTurnover: r2(monthRows.reduce((s, t) => s + Number(t.amount || 0), 0)),
      },
    };
  });

export const submitBusiness = createServerFn({ method: "POST" })
  .middleware([requireUser])
  .validator(
    z.object({
      owner_name: z.string().min(3).max(80),
      name: z.string().min(2).max(60),
      store_name: z.string().min(2).max(60),
      category: z.string().min(2).max(60),
      description: z.string().min(10).max(600),
      address: z.string().min(3).max(120),
      phone: z.string().min(5).max(30),
      email: z.string().email(),
      monthly_income: z.number().nonnegative(),
    }),
  )
  .handler(async ({ data, context }) => {
    const sr = context.getBase44().asServiceRole;
    const existing = await businessForUser(sr, context.user.id);
    const payload = {
      user_id: context.user.id,
      owner_email: context.user.email,
      ...data,
      monthly_income: r2(data.monthly_income),
      status: "submitted",
    };
    if (existing) {
      if (existing.status === "approved") throw new Error("ИП уже действует — измените данные в настройках");
      const updated = await sr.entities.Business.update(existing.id, { ...payload, admin_comment: "" });
      await audit(sr, {
        actor: context.user,
        action: "Повторная подача заявки на ИП",
        targetType: "business",
        targetId: updated.id,
        targetLabel: data.name,
      });
      return updated;
    }
    const created = await sr.entities.Business.create(payload);
    await audit(sr, {
      actor: context.user,
      action: "Подана заявка на ИП",
      targetType: "business",
      targetId: created.id,
      targetLabel: data.name,
    });
    return created;
  });

export const createTerminal = createServerFn({ method: "POST" })
  .middleware([requireUser])
  .validator(
    z.object({
      name: z.string().min(2).max(60),
      store_name: z.string().min(2).max(60),
      address: z.string().min(3).max(120),
      type: z.enum(["counter", "portable", "selfservice", "online"]),
      description: z.string().max(300).optional(),
    }),
  )
  .handler(async ({ data, context }) => {
    const sr = context.getBase44().asServiceRole;
    const business = await requireBusiness(sr, context.user);
    if (business.status !== "approved") throw new Error("Приостановленное ИП не может создавать терминалы");
    const terminal = await sr.entities.Terminal.create({
      business_id: business.id,
      user_id: context.user.id,
      code: makeTerminalCode(),
      name: data.name,
      store_name: data.store_name,
      address: data.address,
      type: data.type,
      description: data.description || "",
      status: "active",
      payments_count: 0,
      turnover: 0,
    });
    await audit(sr, {
      actor: context.user,
      action: "Создан терминал",
      targetType: "terminal",
      targetId: terminal.id,
      targetLabel: `${terminal.name} · ${terminal.code}`,
    });
    return terminal;
  });

export const setTerminalStatus = createServerFn({ method: "POST" })
  .middleware([requireUser])
  .validator(z.object({ terminalId: z.string(), status: z.enum(["active", "inactive", "maintenance"]) }))
  .handler(async ({ data, context }) => {
    const sr = context.getBase44().asServiceRole;
    const terminal = await sr.entities.Terminal.get(data.terminalId);
    if (!terminal) throw new Error("Терминал не найден");
    if (terminal.user_id !== context.user.id) throw new Error("Нет доступа к терминалу");
    if (terminal.status === "blocked") throw new Error("Терминал заблокирован банком — обратитесь в поддержку");
    return await sr.entities.Terminal.update(terminal.id, { status: data.status });
  });

export const withdrawBusiness = createServerFn({ method: "POST" })
  .middleware([requireUser])
  .validator(z.object({ toAccountId: z.string(), amount: z.number().positive() }))
  .handler(async ({ data, context }) => {
    const sr = context.getBase44().asServiceRole;
    const business = await requireBusiness(sr, context.user);
    if (business.status !== "approved") throw new Error("Вывод средств недоступен для приостановленного ИП");
    const to = await sr.entities.Account.get(data.toAccountId);
    if (!to || to.user_id !== context.user.id) throw new Error("Личный счёт не найден");
    const balance = await getBusinessBalance(sr, business);
    if (data.amount > balance) throw new Error("Недостаточно средств на бизнес-счёте");

    await debitAccount(sr, business.account_id, data.amount);
    await creditAccount(sr, to.id, data.amount);
    const tx = await sr.entities.Transaction.create({
      reference: makeReference("WD"),
      type: "withdrawal",
      status: "success",
      amount: r2(data.amount),
      currency: "RUB",
      description: `Вывод средств ИП «${business.name}» на личный счёт`,
      from_user_id: context.user.id,
      from_user_name: business.name,
      from_account_id: business.account_id,
      to_user_id: context.user.id,
      to_user_name: context.user.full_name,
      to_account_id: to.id,
      business_id: business.id,
      channel: "withdrawal",
    });
    await notify(sr, {
      userId: context.user.id,
      title: "Вывод средств выполнен",
      body: `${r2(data.amount)} ₽ → ${to.name}`,
      type: "business",
      link: "/business/withdraw",
    });
    await audit(sr, {
      actor: context.user,
      action: "Вывод средств ИП",
      targetType: "transaction",
      targetId: tx.id,
      targetLabel: `${business.name} · ${r2(data.amount)} ₽`,
    });
    return tx;
  });

export const updateBusinessSettings = createServerFn({ method: "POST" })
  .middleware([requireUser])
  .validator(
    z.object({
      name: z.string().min(2).max(60),
      store_name: z.string().min(2).max(60),
      category: z.string().min(2).max(60),
      description: z.string().max(600),
      address: z.string().min(3).max(120),
      phone: z.string().min(5).max(30),
      email: z.string().email(),
    }),
  )
  .handler(async ({ data, context }) => {
    const sr = context.getBase44().asServiceRole;
    const business = await requireBusiness(sr, context.user);
    return await sr.entities.Business.update(business.id, data);
  });