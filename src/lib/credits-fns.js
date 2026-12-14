import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { requireUser } from "@/lib/auth-middleware";
import {
  annuity,
  creditAccount,
  debitAccount,
  ensureClient,
  getSettings,
  makeReference,
  notify,
  r2,
} from "@/lib/banking.server";

const CREDIT_LABEL = {
  consumer: "Потребительский кредит",
  installment: "Рассрочка",
  auto: "Автокредит",
  mortgage: "Ипотека RP",
  business: "Бизнес-кредит",
};

const round2 = (n) => Math.round(Number(n || 0) * 100) / 100;
const remainingOf = (c) =>
  round2(Math.max(0, Number(c.approved_amount || c.amount || 0) - Number(c.paid_amount || 0)));

export const getCreditsData = createServerFn({ method: "POST" })
  .middleware([requireUser])
  .handler(async ({ context }) => {
    const sr = context.getBase44().asServiceRole;
    await ensureClient(sr, context.user);
    const [creditsPage, depositsPage, accountsPage, settings] = await Promise.all([
      sr.entities.Credit.filter({ user_id: context.user.id }, { sort: "-created_date", limit: 30 }),
      sr.entities.Deposit.filter({ user_id: context.user.id }, { sort: "-created_date", limit: 30 }),
      sr.entities.Account.filter({ user_id: context.user.id, status: "active" }, { limit: 20 }),
      getSettings(sr),
    ]);
    return {
      credits: (creditsPage.items || []).map((c) => ({ ...c, remaining: remainingOf(c) })),
      deposits: depositsPage.items || [],
      accounts: accountsPage.items || [],
      baseRate: settings.credit_base_rate || 18,
      depositRate: settings.deposit_base_rate || 8,
    };
  });

export const applyCredit = createServerFn({ method: "POST" })
  .middleware([requireUser])
  .validator(
    z.object({
      type: z.enum(["consumer", "installment", "auto", "mortgage", "business"]),
      amount: z.number().min(1000).max(5000000),
      term_months: z.number().min(1).max(120),
      purpose: z.string().max(400).optional(),
    }),
  )
  .handler(async ({ data, context }) => {
    const sr = context.getBase44().asServiceRole;
    const settings = await getSettings(sr);
    const credit = await sr.entities.Credit.create({
      user_id: context.user.id,
      user_name: context.user.full_name || context.user.email,
      type: data.type,
      amount: r2(data.amount),
      term_months: data.term_months,
      rate: settings.credit_base_rate || 18,
      purpose: data.purpose || CREDIT_LABEL[data.type],
      status: "submitted",
      paid_amount: 0,
    });
    await notify(sr, {
      userId: context.user.id,
      title: "Заявка на кредит отправлена",
      body: `${CREDIT_LABEL[data.type]} · ${r2(data.amount)} ₽`,
      type: "credit",
      link: "/credits",
    });
    return credit;
  });

export const payCredit = createServerFn({ method: "POST" })
  .middleware([requireUser])
  .validator(z.object({ creditId: z.string(), accountId: z.string(), amount: z.number().positive().optional() }))
  .handler(async ({ data, context }) => {
    const sr = context.getBase44().asServiceRole;
    const credit = await sr.entities.Credit.get(data.creditId);
    if (!credit || credit.user_id !== context.user.id) throw new Error("Кредит не найден");
    if (credit.status !== "active") throw new Error("Кредит не активен");
    const remaining = remainingOf(credit);
    const amount = r2(Math.min(data.amount || credit.monthly_payment || remaining, remaining));
    await debitAccount(sr, data.accountId, amount);
    const paid = r2(Number(credit.paid_amount || 0) + amount);
    const closed = paid >= Number(credit.approved_amount || credit.amount);
    await sr.entities.Credit.update(credit.id, {
      paid_amount: paid,
      status: closed ? "closed" : "active",
      next_payment_date: closed ? null : new Date(Date.now() + 30 * 86400000).toISOString(),
    });
    await sr.entities.Transaction.create({
      reference: makeReference("CR"),
      type: "credit",
      status: "success",
      amount,
      currency: "RUB",
      description: `Платёж по кредиту №${String(credit.id).slice(-6).toUpperCase()}`,
      from_user_id: context.user.id,
      from_user_name: context.user.full_name,
      from_account_id: data.accountId,
      credit_id: credit.id,
      channel: "credit",
    });
    await notify(sr, {
      userId: context.user.id,
      title: closed ? "Кредит закрыт" : "Платёж по кредиту",
      body: `${amount} ₽ · остаток ${r2(Number(credit.approved_amount || credit.amount) - paid)} ₽`,
      type: "credit",
      link: "/credits",
    });
    return { closed, paid, remaining: r2(Number(credit.approved_amount || credit.amount) - paid) };
  });

export const closeCreditEarly = createServerFn({ method: "POST" })
  .middleware([requireUser])
  .validator(z.object({ creditId: z.string(), accountId: z.string() }))
  .handler(async ({ data, context }) => {
    const sr = context.getBase44().asServiceRole;
    const credit = await sr.entities.Credit.get(data.creditId);
    if (!credit || credit.user_id !== context.user.id) throw new Error("Кредит не найден");
    if (credit.status !== "active") throw new Error("Кредит не активен");
    const remaining = remainingOf(credit);
    if (remaining <= 0) throw new Error("Задолженность уже погашена");
    await debitAccount(sr, data.accountId, remaining);
    await sr.entities.Credit.update(credit.id, {
      paid_amount: r2(Number(credit.paid_amount || 0) + remaining),
      status: "closed",
      next_payment_date: null,
    });
    await sr.entities.Transaction.create({
      reference: makeReference("CR"),
      type: "credit",
      status: "success",
      amount: remaining,
      currency: "RUB",
      description: `Досрочное погашение кредита №${String(credit.id).slice(-6).toUpperCase()}`,
      from_user_id: context.user.id,
      from_user_name: context.user.full_name,
      from_account_id: data.accountId,
      credit_id: credit.id,
      channel: "credit",
    });
    await notify(sr, {
      userId: context.user.id,
      title: "Кредит закрыт досрочно",
      body: `Погашено ${remaining} ₽`,
      type: "credit",
      link: "/credits",
    });
    return { ok: true };
  });

export const openDeposit = createServerFn({ method: "POST" })
  .middleware([requireUser])
  .validator(z.object({ accountId: z.string(), amount: z.number().min(1000), term_months: z.number().min(1).max(36) }))
  .handler(async ({ data, context }) => {
    const sr = context.getBase44().asServiceRole;
    const settings = await getSettings(sr);
    const base = Number(settings.deposit_base_rate || 8);
    const bonus = data.term_months >= 12 ? 1.5 : data.term_months >= 6 ? 1 : data.term_months >= 3 ? 0.5 : 0;
    const rate = r2(base + bonus);
    await debitAccount(sr, data.accountId, data.amount);
    const deposit = await sr.entities.Deposit.create({
      user_id: context.user.id,
      account_id: data.accountId,
      name: `Вклад «Котёнок» на ${data.term_months} мес.`,
      amount: r2(data.amount),
      term_months: data.term_months,
      rate,
      accrued: 0,
      status: "active",
      opened_at: new Date().toISOString(),
      closes_at: new Date(Date.now() + data.term_months * 30 * 86400000).toISOString(),
      last_accrual_at: new Date().toISOString(),
    });
    await sr.entities.Transaction.create({
      reference: makeReference("DP"),
      type: "deposit",
      status: "success",
      amount: r2(data.amount),
      currency: "RUB",
      description: `Открытие вклада · ${rate}% годовых`,
      from_user_id: context.user.id,
      from_user_name: context.user.full_name,
      from_account_id: data.accountId,
      deposit_id: deposit.id,
      channel: "deposit",
    });
    await notify(sr, {
      userId: context.user.id,
      title: "Вклад открыт",
      body: `${r2(data.amount)} ₽ под ${rate}% годовых`,
      type: "money_out",
      link: "/deposits",
    });
    return deposit;
  });

export const accrueDeposits = createServerFn({ method: "POST" })
  .middleware([requireUser])
  .handler(async ({ context }) => {
    const sr = context.getBase44().asServiceRole;
    const page = await sr.entities.Deposit.filter({ user_id: context.user.id, status: "active" }, { limit: 30 });
    let total = 0;
    for (const deposit of page.items || []) {
      const from = new Date(deposit.last_accrual_at || deposit.opened_at || Date.now());
      const months = Math.floor((Date.now() - from.getTime()) / (30 * 86400000));
      if (months < 1) continue;
      const interest = r2((Number(deposit.amount) * Number(deposit.rate) * months) / 100 / 12);
      if (interest <= 0) continue;
      await creditAccount(sr, deposit.account_id, interest);
      await sr.entities.Deposit.update(deposit.id, {
        accrued: r2(Number(deposit.accrued || 0) + interest),
        last_accrual_at: new Date(from.getTime() + months * 30 * 86400000).toISOString(),
      });
      await sr.entities.Transaction.create({
        reference: makeReference("IN"),
        type: "deposit",
        status: "success",
        amount: interest,
        currency: "RUB",
        description: `Начисление процентов по вкладу · ${deposit.rate}%`,
        to_user_id: context.user.id,
        to_user_name: context.user.full_name,
        to_account_id: deposit.account_id,
        deposit_id: deposit.id,
        channel: "deposit",
      });
      total = r2(total + interest);
    }
    return { total };
  });

export const closeDeposit = createServerFn({ method: "POST" })
  .middleware([requireUser])
  .validator(z.object({ depositId: z.string() }))
  .handler(async ({ data, context }) => {
    const sr = context.getBase44().asServiceRole;
    const deposit = await sr.entities.Deposit.get(data.depositId);
    if (!deposit || deposit.user_id !== context.user.id) throw new Error("Вклад не найден");
    if (deposit.status !== "active") throw new Error("Вклад уже закрыт");
    await creditAccount(sr, deposit.account_id, r2(Number(deposit.amount) + Number(deposit.accrued || 0)));
    await sr.entities.Deposit.update(deposit.id, { status: "closed" });
    await sr.entities.Transaction.create({
      reference: makeReference("IN"),
      type: "deposit",
      status: "success",
      amount: r2(Number(deposit.amount) + Number(deposit.accrued || 0)),
      currency: "RUB",
      description: "Закрытие вклада и возврат средств",
      to_user_id: context.user.id,
      to_user_name: context.user.full_name,
      to_account_id: deposit.account_id,
      deposit_id: deposit.id,
      channel: "deposit",
    });
    await notify(sr, {
      userId: context.user.id,
      title: "Вклад закрыт",
      body: `Возвращено ${r2(Number(deposit.amount) + Number(deposit.accrued || 0))} ₽`,
      type: "money_in",
      link: "/deposits",
    });
    return { ok: true };
  });

export const calcCreditPreview = createServerFn({ method: "POST" })
  .middleware([requireUser])
  .validator(z.object({ amount: z.number().min(0), term_months: z.number().min(1), rate: z.number().min(0) }))
  .handler(async ({ data }) => {
    const monthly = annuity(data.amount, data.term_months, data.rate);
    return { monthly, total: r2(monthly * data.term_months), overpay: r2(monthly * data.term_months - data.amount) };
  });