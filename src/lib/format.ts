import { differenceInCalendarDays, format, isValid, parseISO } from "date-fns";
import type { Currency, Invoice } from "./types";
import { VAT_RATE } from "./constants";

export function money(amount: number, currency: Currency = "USD") {
  if (currency === "KHR") {
    return `${Math.round(amount).toLocaleString("en-US")} ៛`;
  }
  return amount.toLocaleString("en-US", { style: "currency", currency: "USD", minimumFractionDigits: 2 });
}

export function toUSD(amount: number, currency: Currency, khrRate: number) {
  return currency === "USD" ? amount : amount / khrRate;
}

export function invoiceTotals(inv: Pick<Invoice, "items" | "vat">) {
  const subtotal = inv.items.reduce((s, i) => s + i.qty * i.rate, 0);
  const vat = inv.vat ? subtotal * VAT_RATE : 0;
  return { subtotal, vat, total: subtotal + vat };
}

export function d(iso?: string) {
  if (!iso) return null;
  const dt = parseISO(iso);
  return isValid(dt) ? dt : null;
}

export function fmtDate(iso?: string, pattern = "d MMM yyyy") {
  const dt = d(iso);
  return dt ? format(dt, pattern) : "—";
}

export function fmtTime(t?: string) {
  if (!t) return "";
  const [h, m] = t.split(":").map(Number);
  const ampm = h >= 12 ? "PM" : "AM";
  const hh = h % 12 === 0 ? 12 : h % 12;
  return `${hh}:${String(m).padStart(2, "0")} ${ampm}`;
}

export function relDays(iso?: string) {
  const dt = d(iso);
  if (!dt) return "";
  const n = differenceInCalendarDays(dt, new Date());
  if (n === 0) return "Today";
  if (n === 1) return "Tomorrow";
  if (n === -1) return "Yesterday";
  return n > 0 ? `In ${n} days` : `${-n} days ago`;
}

export function isOverdue(iso?: string) {
  const dt = d(iso);
  return !!dt && differenceInCalendarDays(dt, new Date()) < 0;
}

export function age(iso?: string) {
  const dt = d(iso);
  if (!dt) return null;
  const now = new Date();
  let a = now.getFullYear() - dt.getFullYear();
  if (now.getMonth() < dt.getMonth() || (now.getMonth() === dt.getMonth() && now.getDate() < dt.getDate())) a--;
  return a;
}

export function initials(name: string) {
  return name
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((p) => p[0]?.toUpperCase())
    .join("");
}

export function fileSize(bytes: number) {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(0)} KB`;
  return `${(bytes / 1024 / 1024).toFixed(1)} MB`;
}

/** Cambodian phone numbers: shows 012 345 678 / 096 123 4567 style. */
export function phone(p?: string) {
  if (!p) return "—";
  return p;
}

export function todayISO() {
  return format(new Date(), "yyyy-MM-dd");
}

export function uid(prefix = "") {
  return prefix + Math.random().toString(36).slice(2, 9);
}

const KH_NUM = "០១២៣៤៥៦៧៨៩";
const KH_MONTHS = ["មករា", "កុម្ភៈ", "មីនា", "មេសា", "ឧសភា", "មិថុនា", "កក្កដា", "សីហា", "កញ្ញា", "តុលា", "វិច្ឆិកា", "ធ្នូ"];
export function khNum(n: number | string) {
  return String(n).replace(/\d/g, (x) => KH_NUM[Number(x)]);
}
/** Solar date in Khmer, e.g. ថ្ងៃទី១៤ ខែធ្នូ ឆ្នាំ២០២៦ */
export function khmerDate(date = new Date()) {
  return `ថ្ងៃទី${khNum(date.getDate())} ខែ${KH_MONTHS[date.getMonth()]} ឆ្នាំ${khNum(date.getFullYear())}`;
}
/** Buddhist Era year. The BE year changes at Visak Bochea (around May); approximated as 1 May. */
export function buddhistEra(date = new Date()) {
  return date.getFullYear() + (date.getMonth() >= 4 ? 544 : 543);
}
