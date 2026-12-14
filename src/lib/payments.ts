// Payments on invoices: what has been paid, what is left, and the status that follows.
// Every screen that counts money owed or received goes through these helpers, so an invoice
// paid in parts counts the same way everywhere.

import { differenceInCalendarDays, parseISO } from "date-fns";
import { invoiceTotals, todayISO, toUSD } from "./format";
import type { Currency, Invoice, InvoiceStatus, Payment, PaymentMethod } from "./types";

export const PAYMENT_METHODS: PaymentMethod[] = ["ABA Pay", "KHQR", "Bank transfer", "Cash", "Cheque"];

/** Rounds to what the currency can hold: cents for USD, whole riel for KHR. */
export function roundMoney(n: number, currency: Currency) {
  return currency === "KHR" ? Math.round(n) : Math.round(n * 100) / 100;
}

/** Below this, an amount left is treated as nothing (rounding in conversions and percentages). */
function epsilon(currency: Currency) {
  return currency === "KHR" ? 1 : 0.005;
}

export function invoiceTotal(inv: Pick<Invoice, "items" | "vat" | "currency">) {
  return roundMoney(invoiceTotals(inv).total, inv.currency);
}

/** Payments received, oldest first. Older records that only kept paidAt and receiptNumber count as one payment. */
export function paymentsOf(inv: Invoice): Payment[] {
  if (inv.payments?.length) return [...inv.payments].sort((a, b) => a.date.localeCompare(b.date));
  if (inv.status === "Paid" && inv.receiptNumber) {
    return [
      {
        id: `legacy-${inv.id}`,
        amount: invoiceTotal(inv),
        date: inv.paidAt ?? inv.issueDate,
        method: inv.paymentMethod ?? "Cash",
        receiptNumber: inv.receiptNumber,
      },
    ];
  }
  return [];
}

export function paidAmount(inv: Invoice) {
  return roundMoney(paymentsOf(inv).reduce((s, p) => s + p.amount, 0), inv.currency);
}

export function balance(inv: Invoice) {
  const left = invoiceTotal(inv) - paidAmount(inv);
  return left < epsilon(inv.currency) ? 0 : roundMoney(left, inv.currency);
}

/** Days past the due date (0 or less when not yet due). */
export function daysOverdue(inv: Pick<Invoice, "dueDate">, today = todayISO()) {
  if (!inv.dueDate) return 0;
  return differenceInCalendarDays(parseISO(today), parseISO(inv.dueDate));
}

/**
 * The status that follows from the payments and the due date. Drafts stay drafts; a fully paid invoice is Paid;
 * an unpaid balance past the due date is Overdue; otherwise Partly paid when something came in, or Sent.
 */
export function statusFor(inv: Invoice, today = todayISO()): InvoiceStatus {
  if (inv.status === "Draft" && !paymentsOf(inv).length) return "Draft";
  const paid = paidAmount(inv);
  if (balance(inv) === 0 && paid > 0) return "Paid";
  if (daysOverdue(inv, today) > 0) return "Overdue";
  return paid > 0 ? "Partly paid" : "Sent";
}

/** True when the invoice has been issued and still has money owed. */
export function isOpen(inv: Invoice) {
  return inv.status !== "Draft" && balance(inv) > 0;
}

/** Each part of the payment schedule with its amount and how much of it the payments so far cover. */
export function scheduleParts(inv: Invoice) {
  const total = invoiceTotal(inv);
  const paid = paidAmount(inv);
  let before = 0;
  return (inv.schedule ?? []).map((p, i, all) => {
    // The last part takes the rounding remainder so the parts add up to the total.
    const amount = i === all.length - 1 && all.reduce((s, x) => s + x.percent, 0) === 100
      ? roundMoney(total - before, inv.currency)
      : roundMoney((total * p.percent) / 100, inv.currency);
    const covered = Math.max(0, Math.min(amount, paid - before));
    const part = { ...p, amount, covered: roundMoney(covered, inv.currency), done: amount - covered < epsilon(inv.currency) };
    before += amount;
    return part;
  });
}

/** What to ask for next: the rest of the first schedule part not yet covered, or the whole balance. */
export function nextDue(inv: Invoice): { amount: number; label?: string; first: boolean } {
  const left = balance(inv);
  const part = scheduleParts(inv).find((p) => !p.done);
  const first = paidAmount(inv) === 0;
  if (part) return { amount: Math.min(left, roundMoney(part.amount - part.covered, inv.currency)), label: part.label, first };
  return { amount: left, first };
}

/** For one payment: what has been paid in total up to and including it, and the balance left after it. */
export function receiptFigures(inv: Invoice, paymentId?: string) {
  const list = paymentsOf(inv);
  const idx = paymentId ? list.findIndex((p) => p.id === paymentId) : list.length - 1;
  const payment = list[idx];
  const paidToDate = roundMoney(list.slice(0, idx + 1).reduce((s, p) => s + p.amount, 0), inv.currency);
  const left = Math.max(0, roundMoney(invoiceTotal(inv) - paidToDate, inv.currency));
  return { payment, paidToDate, balanceAfter: left < epsilon(inv.currency) ? 0 : left, total: invoiceTotal(inv) };
}

/** The invoice with these payments, its status worked out again and paidAt/receiptNumber/paymentMethod mirroring the last payment. */
export function withPayments(inv: Invoice, list: Payment[], today = todayISO()): Invoice {
  const sorted = [...list].sort((a, b) => a.date.localeCompare(b.date));
  const last = sorted.at(-1);
  const next: Invoice = {
    ...inv,
    payments: sorted,
    paidAt: last?.date,
    receiptNumber: last?.receiptNumber,
    paymentMethod: last?.method,
  };
  const status = statusFor({ ...next, status: inv.status === "Draft" && sorted.length ? "Sent" : inv.status }, today);
  return { ...next, status };
}

/** Amounts in USD, converting riel at the firm's rate. */
export function usd(amount: number, currency: Currency, khrRate: number) {
  return toUSD(amount, currency, khrRate);
}

export const balanceUSD = (inv: Invoice, khrRate: number) => toUSD(balance(inv), inv.currency, khrRate);
export const totalUSD = (inv: Invoice, khrRate: number) => toUSD(invoiceTotal(inv), inv.currency, khrRate);

/** Every payment in the firm with its invoice, newest first. */
export function allPayments(invoices: Invoice[]) {
  return invoices
    .flatMap((inv) => paymentsOf(inv).map((p) => ({ inv, p })))
    .sort((a, b) => b.p.date.localeCompare(a.p.date) || b.p.receiptNumber.localeCompare(a.p.receiptNumber));
}

/** Sum in USD of the payments received in a month (yyyy-MM). */
export function receivedInMonth(invoices: Invoice[], month: string, khrRate: number) {
  return invoices.reduce(
    (s, inv) => s + paymentsOf(inv).filter((p) => p.date.startsWith(month)).reduce((a, p) => a + toUSD(p.amount, inv.currency, khrRate), 0),
    0,
  );
}

/** Rows to CSV text, quoting where needed. */
export function toCSV(rows: (string | number | undefined)[][]) {
  return rows
    .map((r) =>
      r
        .map((v) => {
          const s = v === undefined ? "" : String(v);
          return /[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
        })
        .join(","),
    )
    .join("\n");
}

/** Downloads rows as a CSV file (with a byte order mark so Excel reads Khmer text). */
export function downloadCSV(filename: string, rows: (string | number | undefined)[][]) {
  const blob = new Blob(["﻿" + toCSV(rows)], { type: "text/csv;charset=utf-8" });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
