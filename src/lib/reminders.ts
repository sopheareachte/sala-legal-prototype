// Telegram reminders. The prototype has no server, so sending is simulated: reminders are planned
// from calendar events and unpaid invoices, and marked "Sent" in the browser when their time comes.
// In the live product the firm's Telegram bot would send them.

import { addDays, addHours, differenceInCalendarDays, format, parseISO } from "date-fns";
import type { CalEvent, Client, Contract, DB, Invoice, LegalCase, Reminder, Staff, TelegramSettings } from "./types";
import { money } from "./format";

export const DEFAULT_TELEGRAM: TelegramSettings = {
  enabled: false,
  botName: "",
  remindLawyers: true,
  remindClients: true,
  overdueAfterDays: 3,
  overdueRepeatDays: 7,
};

/** Stored in English; translated where it is shown. */
export const NO_HANDLE = "No Telegram username or phone";

/** Source id of the test message sent from Firm settings. */
export const TEST_SOURCE = "test";

const EVENT_KINDS = ["Hearing", "Deadline", "Meeting", "Signing"] as const;
type RemindKind = (typeof EVENT_KINDS)[number];

const WEEKDAY_KH = ["ថ្ងៃអាទិត្យ", "ថ្ងៃច័ន្ទ", "ថ្ងៃអង្គារ", "ថ្ងៃពុធ", "ថ្ងៃព្រហស្បតិ៍", "ថ្ងៃសុក្រ", "ថ្ងៃសៅរ៍"];
const MONTH_KH = ["មករា", "កុម្ភៈ", "មីនា", "មេសា", "ឧសភា", "មិថុនា", "កក្កដា", "សីហា", "កញ្ញា", "តុលា", "វិច្ឆិកា", "ធ្នូ"];
const KIND_KH: Record<RemindKind, string> = { Hearing: "សវនាការ", Deadline: "ថ្ងៃផុតកំណត់", Meeting: "កិច្ចប្រជុំ", Signing: "ការចុះហត្ថលេខា" };

function dateEn(dt: Date) {
  return format(dt, "EEE d MMM yyyy");
}
/** e.g. ថ្ងៃអង្គារ ទី17 ខែធ្នូ ឆ្នាំ2026 */
function dateKh(dt: Date) {
  return `${WEEKDAY_KH[dt.getDay()]} ទី${dt.getDate()} ខែ${MONTH_KH[dt.getMonth()]} ឆ្នាំ${dt.getFullYear()}`;
}

function localDate(iso: string, hhmm: string) {
  const [y, m, d] = iso.split("-").map(Number);
  const [h, mi] = hhmm.split(":").map(Number);
  return new Date(y, (m || 1) - 1, d || 1, h || 0, mi || 0, 0, 0);
}

function stamp(dt: Date) {
  return format(dt, "yyyyMMddHHmm");
}

function reminderId(sourceId: string, toKind: Reminder["toKind"], toId: string, sendAt: Date) {
  return `rem-${sourceId}-${toKind}-${toId}-${stamp(sendAt)}`;
}

/** When a reminder for this event goes out. Date-only events count from 08:00 local. */
export function eventSendAt(e: CalEvent): Date | null {
  if (e.remind === "None") return null;
  const start = localDate(e.date, e.time ?? "08:00");
  if (!e.time) {
    const days = e.remind === "1 day before" ? 1 : e.remind === "3 days before" ? 3 : e.remind === "1 week before" ? 7 : 0;
    return addDays(start, -days);
  }
  switch (e.remind) {
    case "1 hour before":
      return addHours(start, -1);
    case "1 day before":
      return addDays(start, -1);
    case "3 days before":
      return addDays(start, -3);
    case "1 week before":
      return addDays(start, -7);
  }
}

/** Total minus what has been paid, in the invoice's currency. */
export function invoiceBalance(inv: Invoice) {
  const subtotal = inv.items.reduce((s, i) => s + i.qty * i.rate, 0);
  const total = inv.vat ? subtotal * 1.1 : subtotal;
  const paid = (inv.payments ?? []).reduce((s, p) => s + p.amount, 0);
  return Math.round((total - paid) * 100) / 100;
}

function activeStaff(s?: Staff): s is Staff {
  return !!s && s.status !== "Inactive" && s.account !== "Disabled";
}

interface Matter {
  ref: string;
  clientId?: string;
  lawyerIds: string[];
  link: string;
  closed: boolean;
}

function matterOf(db: DB, parentType?: string, parentId?: string): Matter | null {
  if (!parentId) return null;
  if (parentType === "case") {
    const c: LegalCase | undefined = db.cases.find((x) => x.id === parentId);
    return c ? { ref: c.ref, clientId: c.clientId, lawyerIds: c.lawyerIds, link: `case-${c.id}`, closed: c.status === "Closed" } : null;
  }
  if (parentType === "contract") {
    const k: Contract | undefined = db.contracts.find((x) => x.id === parentId);
    return k ? { ref: k.ref, clientId: k.clientId, lawyerIds: k.lawyerIds, link: `contract-${k.id}`, closed: k.status === "Expired" } : null;
  }
  return null;
}

function lawyerText(e: CalEvent, m: Matter, khmer: boolean, start: Date) {
  const kind = e.kind as RemindKind;
  if (khmer) {
    const when = e.time ? `${dateKh(start)} ម៉ោង ${e.time}` : dateKh(start);
    return `រំលឹក (${m.ref})៖ ${e.title}។ ${KIND_KH[kind]} ${when}${e.location ? ` នៅ ${e.location}` : ""}។`;
  }
  if (kind === "Deadline") return `Deadline (${m.ref}): ${e.title}. Due ${dateEn(start)}.`;
  const when = e.time ? `${dateEn(start)} at ${e.time}` : dateEn(start);
  return `Reminder (${m.ref}): ${e.title}. ${when}${e.location ? `, ${e.location}` : ""}.`;
}

function clientText(db: DB, e: CalEvent, m: Matter, start: Date) {
  const firm = db.firm.name || "Your law firm";
  const firmKh = db.firm.nameKh || firm;
  const whenKh = `${dateKh(start)}${e.time ? ` ម៉ោង ${e.time}` : ""}${e.location ? ` នៅ ${e.location}` : ""}`;
  const whenEn = `${dateEn(start)}${e.time ? ` at ${e.time}` : ""}${e.location ? `, ${e.location}` : ""}`;
  if (e.kind === "Signing") {
    return [
      `${firmKh}៖ សូមជម្រាបថា ការចុះហត្ថលេខាលើកិច្ចសន្យា ${m.ref} នឹងធ្វើឡើងនៅ${whenKh}។ សូមយកអត្តសញ្ញាណប័ណ្ណ ឬលិខិតឆ្លងដែនមកជាមួយ។`,
      `${firm}: the signing of contract ${m.ref} is on ${whenEn}. Please bring your ID card or passport.`,
    ].join("\n");
  }
  return [
    `${firmKh}៖ សូមជម្រាបថា សវនាការរបស់លោកអ្នក (${m.ref}) នឹងប្រព្រឹត្តទៅនៅ${whenKh}។ សូមយកអត្តសញ្ញាណប័ណ្ណមកជាមួយ។`,
    `${firm}: your hearing (${m.ref}) is on ${whenEn}. Please bring your ID card.`,
  ].join("\n");
}

function paymentText(db: DB, inv: Invoice, balance: number) {
  const firm = db.firm.name || "Your law firm";
  const firmKh = db.firm.nameKh || firm;
  const due = parseISO(inv.dueDate);
  const amount = money(balance, inv.currency);
  return [
    `${firmKh}៖ វិក្កយបត្រលេខ ${inv.number} នៅសល់ប្រាក់ត្រូវបង់ ${amount}។ ថ្ងៃកំណត់បង់គឺ${dateKh(due)}។ សូមអរគុណ។`,
    `${firm}: invoice ${inv.number} has ${amount} left to pay. It was due on ${dateEn(due)}. Thank you.`,
  ].join("\n");
}

function base(
  kind: Reminder["kind"],
  toKind: Reminder["toKind"],
  to: Staff | Client,
  text: string,
  sendAt: Date,
  sourceId: string,
  link?: string
): Reminder {
  const handle = to.telegram?.trim() || undefined;
  return {
    id: reminderId(sourceId, toKind, to.id, sendAt),
    kind,
    toKind,
    toId: to.id,
    toName: to.name,
    handle,
    text,
    sendAt: sendAt.toISOString(),
    status: "Scheduled",
    problem: handle ? undefined : NO_HANDLE,
    sourceId,
    link,
  };
}

/** When the next payment reminder for this invoice goes out, or null when none is due. */
function nextPaymentAt(inv: Invoice, tg: TelegramSettings, existing: Reminder[], clientId: string, now: Date): Date | null {
  const after = Math.max(0, Math.round(tg.overdueAfterDays || 0));
  const every = Math.max(0, Math.round(tg.overdueRepeatDays || 0));
  const first = addDays(localDate(inv.dueDate, "09:00"), after);
  const occ = (k: number) => addDays(first, k * every);
  const done = existing
    .filter((r) => r.sourceId === inv.id && r.kind === "Payment" && r.toId === clientId && r.status !== "Scheduled")
    .map((r) => Date.parse(r.sendAt))
    .filter((n) => !Number.isNaN(n));
  const lastDone = done.length ? Math.max(...done) : -Infinity;
  if (every === 0) return first.getTime() > lastDone ? first : null;
  // First occurrence not yet sent or cancelled.
  let kMin = 0;
  if (lastDone > -Infinity) {
    kMin = Math.max(0, Math.floor(differenceInCalendarDays(new Date(lastDone), first) / every) - 1);
    while (occ(kMin).getTime() <= lastDone) kMin++;
  }
  // Latest occurrence that is already due.
  let kNow = now >= first ? Math.floor(differenceInCalendarDays(now, first) / every) : -1;
  if (kNow >= 0 && occ(kNow) > now) kNow--;
  // Catch up with the latest one that is due, otherwise wait for the next one.
  const k = kNow >= kMin ? kNow : kMin;
  return occ(k);
}

/** Every reminder that should exist right now, all with status "Scheduled". */
export function planReminders(db: DB, now: Date): Reminder[] {
  const tg = { ...DEFAULT_TELEGRAM, ...db.firm.telegram };
  const out: Reminder[] = [];
  const staffById = new Map(db.staff.map((s) => [s.id, s]));
  const clientById = new Map(db.clients.map((c) => [c.id, c]));

  for (const e of db.events) {
    if (!(EVENT_KINDS as readonly string[]).includes(e.kind) || e.remind === "None") continue;
    const start = localDate(e.date, e.time ?? "08:00");
    const ends = e.time ? start : localDate(e.date, "23:59");
    if (ends <= now) continue;
    const sendAt = eventSendAt(e);
    const m = matterOf(db, e.parentType, e.parentId);
    // Events without a case or contract have no one to remind.
    if (!sendAt || !m || m.closed) continue;
    if (tg.remindLawyers) {
      for (const id of new Set(m.lawyerIds)) {
        const s = staffById.get(id);
        if (!activeStaff(s)) continue;
        out.push(base(e.kind as RemindKind, "staff", s, lawyerText(e, m, s.uiLang === "km", start), sendAt, e.id, m.link));
      }
    }
    if (tg.remindClients && (e.kind === "Hearing" || e.kind === "Signing") && m.clientId) {
      const c = clientById.get(m.clientId);
      if (c) out.push(base(e.kind, "client", c, clientText(db, e, m, start), sendAt, e.id, m.link));
    }
  }

  // Payment reminders go to clients too, so they follow the same setting.
  for (const inv of tg.remindClients ? db.invoices : []) {
    if (inv.status !== "Sent" && inv.status !== "Partly paid" && inv.status !== "Overdue") continue;
    if (inv.approval && inv.approval.state !== "approved") continue;
    if (!inv.clientId || !inv.dueDate) continue;
    const c = clientById.get(inv.clientId);
    if (!c) continue;
    const balance = invoiceBalance(inv);
    if (balance <= (inv.currency === "KHR" ? 0.5 : 0.005)) continue;
    const at = nextPaymentAt(inv, tg, db.reminders, c.id, now);
    if (!at) continue;
    out.push(base("Payment", "client", c, paymentText(db, inv, balance), at, inv.id, "billing"));
  }
  return out;
}

function keyOf(r: Pick<Reminder, "sourceId" | "toKind" | "toId" | "kind" | "sendAt">) {
  return `${r.sourceId}|${r.toKind}|${r.toId}|${r.kind}|${Date.parse(r.sendAt)}`;
}

function deliver(r: Reminder, now: Date): Reminder {
  return r.handle
    ? { ...r, status: "Sent", sentAt: now.toISOString(), problem: undefined }
    : { ...r, status: "Not sent", problem: r.problem ?? NO_HANDLE };
}

export interface SyncResult {
  reminders: Reminder[];
  changed: boolean;
  /** New or changed reminders. */
  upserts: Reminder[];
  /** Ids of reminders that were dropped. */
  removedIds: string[];
}

/**
 * Merges the planned reminders into db.reminders. Sent and cancelled reminders are never touched.
 * Scheduled ones whose event or invoice was deleted, moved or paid are dropped. Scheduled ones that
 * are due are marked Sent, or Not sent when there is no handle to send to. A Not sent reminder whose
 * person now has a handle goes out, as long as its event or invoice still needs it.
 */
export function syncReminders(db: DB, now: Date): SyncResult {
  // Sending a payment reminder makes room for the next one, so settle in one go.
  const before = db.reminders ?? [];
  let list = before;
  for (let i = 0; i < 4; i++) {
    const step = syncOnce({ ...db, reminders: list }, now);
    if (!step.changed) break;
    list = step.reminders;
  }
  if (list === before) return { reminders: before, changed: false, upserts: [], removedIds: [] };
  const old = new Map(before.map((r) => [r.id, r]));
  const kept = new Set(list.map((r) => r.id));
  const upserts = list.filter((r) => !old.has(r.id) || JSON.stringify(r) !== JSON.stringify(old.get(r.id)));
  const removedIds = before.filter((r) => !kept.has(r.id)).map((r) => r.id);
  return { reminders: list, changed: upserts.length > 0 || removedIds.length > 0, upserts, removedIds };
}

function syncOnce(db: DB, now: Date): SyncResult {
  const plan = planReminders(db, now);
  const existing = db.reminders ?? [];
  const byId = new Map(existing.map((r) => [r.id, r]));
  const byKey = new Map(existing.map((r) => [keyOf(r), r]));
  const due = (r: Reminder) => Date.parse(r.sendAt) <= now.getTime();
  const result = new Map<string, Reminder>();
  const seen = new Set<string>();

  for (const p of plan) {
    const ex = byId.get(p.id) ?? byKey.get(keyOf(p));
    if (!ex) {
      if (!result.has(p.id)) result.set(p.id, due(p) ? deliver(p, now) : p);
      continue;
    }
    seen.add(ex.id);
    if (ex.status === "Sent" || ex.status === "Cancelled") continue;
    const fresh: Reminder = { ...ex, text: p.text, toName: p.toName, handle: p.handle, problem: p.problem, link: p.link };
    if (ex.status === "Scheduled") result.set(ex.id, due(fresh) ? deliver(fresh, now) : fresh);
    else if (ex.status === "Not sent" && p.handle) result.set(ex.id, deliver(fresh, now));
  }

  const next: Reminder[] = [];
  const removedIds: string[] = [];
  for (const r of existing) {
    if (result.has(r.id)) {
      next.push(result.get(r.id)!);
      result.delete(r.id);
    } else if (r.status === "Scheduled" && !seen.has(r.id)) {
      removedIds.push(r.id);
    } else {
      next.push(r);
    }
  }
  const added = [...result.values()];
  const reminders = [...added, ...next];

  const upserts = [...added, ...next.filter((r) => JSON.stringify(r) !== JSON.stringify(byId.get(r.id)))];
  return { reminders, changed: upserts.length > 0 || removedIds.length > 0, upserts, removedIds };
}
