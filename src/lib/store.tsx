"use client";

import React, { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from "react";
import { toast } from "sonner";
import type {
  AccessLevel,
  Activity,
  AuditChange,
  AuditEntry,
  Client,
  Contract,
  DB,
  Firm,
  Invoice,
  ShareChannel,
  LegalCase,
  Reminder,
  Staff,
  StaffRole,
} from "./types";
import { findConflicts, type ConflictMatch, type ConflictQuery } from "./conflicts";
import { buildSeed, DB_VERSION } from "./mock-data";
import { CASE_TYPES, CONTRACT_TYPES } from "./constants";
import { uid } from "./format";
import { accessForRole, accessLabel, can as levelCan, canSignIn, needsApproval, type Permission } from "./permissions";

const KEY = "sala-legal-prototype-db";

type Collection = Exclude<keyof DB, "version" | "firm" | "sessionUserId" | "previewAccess" | "audit">;
type Item<C extends Collection> = DB[C][number];

export interface SignUpInput {
  firmName: string;
  name: string;
  email: string;
  phone?: string;
  role: StaffRole;
  sample: boolean;
}

export interface InviteInput {
  name: string;
  email: string;
  role: StaffRole;
  access: AccessLevel;
  phone?: string;
  /** Other profile fields from the team form. */
  profile?: Partial<Staff>;
}

interface Store {
  db: DB;
  /** The person signed in on this browser. */
  me: Staff;
  /** Access level used for checks, which is the preview level while a partner previews. */
  access: AccessLevel;
  /** True while a partner is previewing another access level. */
  previewing: boolean;
  setPreviewAccess: (level?: AccessLevel) => void;
  /** Changes the signed-in person's own interface language or Telegram handle. */
  updateMe: (p: Partial<Pick<Staff, "uiLang" | "telegram">>) => void;
  /** Replaces the Telegram reminder outbox in one write (no audit entry per reminder). */
  replaceReminders: (list: Reminder[]) => boolean;
  /** Runs a conflict check against every record in the firm, not only those the signed-in person can see. */
  checkConflicts: (q: ConflictQuery) => ConflictMatch[];
  can: (p: Permission) => boolean;
  /** Checks a permission and, when it is missing, explains why and records the attempt. */
  guard: (p: Permission, what: string) => boolean;
  updateFirm: (patch: Partial<Firm>, summary?: string) => boolean;
  upsert: <C extends Collection>(collection: C, item: Item<C>) => boolean;
  patch: <C extends Collection>(collection: C, id: string, patch: Partial<Item<C>>) => boolean;
  remove: <C extends Collection>(collection: C, id: string) => boolean;
  /** Attorney or partner signs off an invoice drafted by an assistant or staff member. */
  approveInvoice: (id: string) => boolean;
  /** Sends a drafted invoice back with a note on what to fix. */
  returnInvoice: (id: string, note: string) => boolean;
  /** Records that an approved invoice (or its receipt) was sent to the client, and marks a draft as sent. */
  shareInvoice: (id: string, share: { via: ShareChannel; to?: string; receipt?: boolean; markSent?: boolean }) => boolean;
  /** Can the signed-in person approve this invoice? Partners can approve any; attorneys those on their own matters. */
  canApprove: (inv: Invoice) => boolean;
  log: (text: string, kind: Activity["kind"], link?: string) => void;
  audit: (entry: Omit<AuditEntry, "id" | "at" | "actorId"> & { actorId?: string }) => void;
  reset: () => void;
  // accounts
  signIn: (staffId: string) => void;
  signOut: () => void;
  signUp: (input: SignUpInput) => void;
  invite: (input: InviteInput) => Staff | undefined;
  acceptInvite: (staffId: string) => void;
  // lookups
  staff: (id?: string) => Staff | undefined;
  client: (id?: string) => Client | undefined;
  legalCase: (id?: string) => LegalCase | undefined;
  contract: (id?: string) => Contract | undefined;
  // numbering
  nextCaseRef: (type: LegalCase["type"]) => string;
  nextContractRef: () => string;
  nextInvoiceNumber: () => string;
  nextReceiptNumber: () => string;
}

const Ctx = createContext<Store | null>(null);
const SignedOutCtx = createContext<boolean>(false);

/* ---------- audit helpers ---------- */

const ENTITY: Record<Collection, string> = {
  staff: "Staff",
  clients: "Client",
  cases: "Case",
  contracts: "Contract",
  tasks: "Task",
  events: "Hearing or event",
  docs: "Document",
  invoices: "Invoice",
  drafts: "Legal document",
  activity: "Activity",
  time: "Time or expense",
  laws: "Law",
  docRequests: "Document request",
  consultations: "Consultation",
  reminders: "Reminder",
};

function labelOf(c: Collection, x: Record<string, unknown>): string {
  if (c === "reminders") return `${x.kind} reminder to ${x.toName}`;
  if (c === "laws") return String(x.shortName ?? x.title ?? x.id);
  if (c === "docRequests") return String(x.label ?? x.id);
  if (c === "time") return `${x.kind === "Expense" ? "Expense" : "Time"}: ${x.description ?? ""}`;
  const v = x.ref ?? x.number ?? x.title ?? x.name ?? x.id;
  return String(v ?? "");
}

function linkOf(c: Collection, x: Record<string, unknown>): string | undefined {
  const id = x.id as string;
  if (c === "cases") return `case-${id}`;
  if (c === "contracts") return `contract-${id}`;
  if (c === "clients") return `client-${id}`;
  if (c === "staff") return "team";
  if (c === "invoices") return "billing";
  const pt = x.parentType as string | undefined;
  const pid = x.parentId as string | undefined;
  if (pt && pid && (pt === "case" || pt === "contract" || pt === "client")) return `${pt}-${pid}`;
  if (c === "events") return "calendar";
  if (c === "consultations") return "intake";
  if (c === "reminders") return "reminders";
  if (c === "laws") return `law-${id}`;
  return undefined;
}

const SKIP_FIELDS = new Set(["html", "body", "photo", "logo", "url", "data", "updatedAt", "createdAt", "id", "notes"]);
const FIELD_NAMES: Record<string, string> = {
  status: "Status",
  priority: "Priority",
  title: "Title",
  name: "Name",
  nameKh: "Khmer name",
  lawyerIds: "Lawyers",
  assigneeId: "Assigned to",
  due: "Due date",
  start: "Start",
  court: "Court",
  courtCaseNo: "Court case no.",
  judge: "Judge",
  phone: "Phone",
  email: "Email",
  address: "Address",
  role: "Job title",
  access: "Access level",
  account: "Account",
  parties: "Parties",
  items: "Line items",
  paidAt: "Paid on",
  receiptNumber: "Receipt no.",
  invoiceLang: "Invoice language",
  docLang: "Document language",
};

function human(key: string) {
  return FIELD_NAMES[key] ?? key.replace(/([A-Z])/g, " $1").replace(/^./, (m) => m.toUpperCase());
}

function show(v: unknown): string | undefined {
  if (v === undefined || v === null || v === "") return undefined;
  if (Array.isArray(v)) return `${v.length} ${v.length === 1 ? "item" : "items"}`;
  if (typeof v === "object") return "changed";
  const s = String(v);
  return s.length > 60 ? `${s.slice(0, 57)}…` : s;
}

function diff(before: Record<string, unknown>, after: Record<string, unknown>, keys?: string[]): AuditChange[] {
  const out: AuditChange[] = [];
  for (const k of keys ?? Object.keys(after)) {
    if (SKIP_FIELDS.has(k)) continue;
    const a = before[k];
    const b = after[k];
    if (JSON.stringify(a) === JSON.stringify(b)) continue;
    out.push({ field: human(k), from: show(a), to: show(b) });
  }
  return out;
}

const LANG_NAME: Record<string, string> = { km: "Khmer only", en: "English only", "km-en": "Khmer and English" };

/** Adds an entry, merging quick repeated edits of the same item by the same person into one. */
function pushAudit(list: AuditEntry[], e: AuditEntry): AuditEntry[] {
  const last = list[0];
  if (
    last &&
    e.action === "update" &&
    last.action === "update" &&
    last.entityId === e.entityId &&
    last.entity === e.entity &&
    last.actorId === e.actorId &&
    Date.parse(e.at) - Date.parse(last.at) < 5 * 60_000
  ) {
    const merged = new Map((last.changes ?? []).map((c) => [c.field, c]));
    for (const c of e.changes ?? []) {
      const prev = merged.get(c.field);
      merged.set(c.field, { field: c.field, from: prev ? prev.from : c.from, to: c.to });
    }
    return [{ ...last, at: e.at, summary: e.summary, changes: [...merged.values()] }, ...list.slice(1)];
  }
  return [e, ...list].slice(0, 500);
}

/* ---------- permissions for writes ---------- */

function needs(c: Collection, op: "create" | "update" | "delete"): Permission | null {
  switch (c) {
    case "cases":
    case "contracts":
      return op === "create" ? "matters.create" : op === "delete" ? "matters.delete" : "matters.edit";
    case "docs":
    case "drafts":
      return op === "delete" ? "matters.delete" : "matters.edit";
    case "tasks":
      return op === "update" ? null : "matters.edit";
    case "clients":
      return op === "delete" ? "clients.delete" : "clients.edit";
    case "invoices":
      return op === "delete" ? "billing.delete" : "billing.create";
    case "events":
      return "calendar.edit";
    case "staff":
      return "team.manage";
    case "time":
      return "matters.edit";
    case "consultations":
      return op === "delete" ? "clients.delete" : "clients.edit";
    case "reminders":
      return "calendar.edit";
    case "laws":
      return "library.edit";
    case "docRequests":
      return "matters.edit";
    default:
      return null;
  }
}

const VERB = { create: "add", update: "change", delete: "delete" } as const;

/** True while an invoice drafted by an assistant or staff member still waits for an attorney or partner. */
export function awaitingApproval(inv: Invoice) {
  return !!inv.approval && inv.approval.state !== "approved";
}

/**
 * What a person may see. Attorneys see only the cases and contracts they work on or opened, and the invoices on
 * them or that they drafted. Attorney assistants see only invoices they drafted. Partners and staff see every invoice.
 */
export function scopeDB(db: DB, me: Staff, access: AccessLevel): DB {
  const allMatters = levelCan(access, "matters.all") || !levelCan(access, "matters.view");
  const allBilling = levelCan(access, "billing.all");
  if (allMatters && allBilling) return db;
  const mine = (x: { lawyerIds: string[]; createdBy?: string }) => x.lawyerIds.includes(me.id) || x.createdBy === me.id;
  const cases = allMatters ? db.cases : db.cases.filter(mine);
  const contracts = allMatters ? db.contracts : db.contracts.filter(mine);
  const vis = new Set([...cases.map((c) => c.id), ...contracts.map((c) => c.id)]);
  const onVisible = (x: { parentType?: string; parentId?: string }) => !x.parentId || x.parentType === "client" || vis.has(x.parentId);
  const invoices = allBilling
    ? db.invoices
    : db.invoices.filter((i) => i.createdBy === me.id || vis.has(i.parentId));
  if (allMatters) return { ...db, invoices };
  return {
    ...db,
    cases,
    contracts,
    invoices,
    tasks: db.tasks.filter((t) => onVisible(t) || t.assigneeId === me.id),
    events: db.events.filter(onVisible),
    docs: db.docs.filter(onVisible),
    drafts: db.drafts.filter(onVisible),
    time: db.time.filter((t) => vis.has(t.parentId)),
    docRequests: db.docRequests.filter((d) => vis.has(d.parentId)),
    reminders: db.reminders.filter((r) => r.toId === me.id || (r.link ? !/^(case|contract)-/.test(r.link) || vis.has(r.link.replace(/^(case|contract)-/, "")) : true)),
    activity: db.activity.filter((a) => a.actorId === me.id || !a.link || !/^(case|contract)-/.test(a.link) || vis.has(a.link.replace(/^(case|contract)-/, ""))),
  };
}

/* ---------- load and migrate ---------- */

function migrate(parsed: DB): DB {
  // v3 had no accounts, access levels, audit trail or language settings.
  const seed = buildSeed();
  return {
    ...parsed,
    version: DB_VERSION,
    firm: {
      ...parsed.firm,
      invoiceLang: parsed.firm.invoiceLang ?? "km",
      docLang: parsed.firm.docLang ?? "km-en",
      security: parsed.firm.security ?? seed.firm.security,
    },
    staff: parsed.staff.map((s) => ({
      ...s,
      access: s.access ?? accessForRole(s.role),
      account: s.account ?? (s.status === "Inactive" ? "Disabled" : "Active"),
    })),
    audit: parsed.audit ?? seed.audit,
    sessionUserId: undefined,
  };
}

function migrateV4(parsed: DB): DB {
  // v4 had no invoice authors or approvals. Bring in the sample approval data
  // and keep everything the visitor has changed.
  const seed = buildSeed();
  const byId = new Map(seed.invoices.map((i) => [i.id, i]));
  const invoices = parsed.invoices.map((inv) => {
    const s = byId.get(inv.id);
    if (!s || inv.createdBy) return inv;
    return { ...inv, createdBy: s.createdBy, approval: inv.status === s.status ? s.approval : undefined };
  });
  for (const s of seed.invoices) if (!invoices.some((i) => i.id === s.id || i.number === s.number)) invoices.push(s);
  const seen = new Set(parsed.audit.map((a) => a.id));
  const audit = [...parsed.audit, ...seed.audit.filter((a) => !seen.has(a.id))].sort((a, b) => b.at.localeCompare(a.at));
  return { ...parsed, version: DB_VERSION, invoices, audit };
}

function migrateV5(parsed: DB): DB {
  // v5 let attorney assistants see every matter and had no invoice sharing.
  const seed = buildSeed();
  const cases = parsed.cases.map((c) => (c.id === "c3" && !c.lawyerIds.includes("s7") ? { ...c, lawyerIds: [...c.lawyerIds, "s7"] } : c));
  const shares = new Map(seed.invoices.filter((i) => i.shares).map((i) => [i.id, i.shares]));
  const invoices = parsed.invoices.map((i) => (!i.shares && shares.has(i.id) ? { ...i, shares: shares.get(i.id) } : i));
  const seen = new Set(parsed.audit.map((a) => a.id));
  const audit = [...parsed.audit, ...seed.audit.filter((a) => a.action === "share" && !seen.has(a.id))].sort((a, b) => b.at.localeCompare(a.at));
  return { ...parsed, version: DB_VERSION, cases, invoices, audit };
}

function migrateV6(parsed: DB): DB {
  // v6 had no payments, time entries, hearing outcomes, consultations, reminders, contract versions or interface language.
  const seed = buildSeed();
  const seedInv = new Map(seed.invoices.map((i) => [i.id, i]));
  const invoices = parsed.invoices.map((inv) => {
    if (inv.payments) return inv;
    const s = seedInv.get(inv.id);
    if (s?.payments && s.status === inv.status) return { ...inv, payments: s.payments, schedule: s.schedule };
    if (inv.status === "Paid" && inv.receiptNumber) {
      const total = inv.items.reduce((a, li) => a + li.qty * li.rate, 0) * (inv.vat ? 1.1 : 1);
      return { ...inv, payments: [{ id: uid("pay"), amount: Math.round(total * 100) / 100, date: inv.paidAt ?? inv.issueDate, method: inv.paymentMethod ?? "Cash", receiptNumber: inv.receiptNumber }] };
    }
    return inv;
  });
  for (const s of seed.invoices) if (!invoices.some((i) => i.id === s.id || i.number === s.number)) invoices.push(s);
  const seedEvents = new Map(seed.events.map((e) => [e.id, e]));
  const events = parsed.events.map((e) => (!e.outcome && seedEvents.get(e.id)?.outcome ? { ...e, outcome: seedEvents.get(e.id)!.outcome } : e));
  for (const e of seed.events) if (!events.some((x) => x.id === e.id)) events.push(e);
  const seedStaff = new Map(seed.staff.map((x) => [x.id, x]));
  const seedClients = new Map(seed.clients.map((x) => [x.id, x]));
  const seedContracts = new Map(seed.contracts.map((x) => [x.id, x]));
  const seedCases = new Map(seed.cases.map((x) => [x.id, x]));
  return {
    ...parsed,
    version: DB_VERSION,
    firm: {
      ...parsed.firm,
      deadlineRules: parsed.firm.deadlineRules ?? seed.firm.deadlineRules,
      telegram: parsed.firm.telegram ?? seed.firm.telegram,
      defaultHourlyRate: parsed.firm.defaultHourlyRate ?? seed.firm.defaultHourlyRate,
    },
    staff: parsed.staff.map((x) => ({ ...x, telegram: x.telegram ?? seedStaff.get(x.id)?.telegram, hourlyRate: x.hourlyRate ?? seedStaff.get(x.id)?.hourlyRate })),
    clients: parsed.clients.map((x) => ({ ...x, telegram: x.telegram ?? seedClients.get(x.id)?.telegram })),
    cases: parsed.cases.map((x) => ({ ...x, conflictCheck: x.conflictCheck ?? seedCases.get(x.id)?.conflictCheck })),
    contracts: parsed.contracts.map((x) => ({ ...x, versions: x.versions ?? seedContracts.get(x.id)?.versions })),
    invoices,
    events,
    time: parsed.time ?? seed.time,
    consultations: parsed.consultations ?? seed.consultations,
    reminders: parsed.reminders ?? seed.reminders,
  };
}

function migrateV7(parsed: DB): DB {
  // v7 had no law library or document checklists.
  const seed = buildSeed();
  const seedCases = new Map(seed.cases.map((x) => [x.id, x]));
  const seedContracts = new Map(seed.contracts.map((x) => [x.id, x]));
  return {
    ...parsed,
    version: DB_VERSION,
    laws: parsed.laws ?? seed.laws,
    docRequests: parsed.docRequests ?? seed.docRequests,
    cases: parsed.cases.map((x) => ({ ...x, lawRefs: x.lawRefs ?? seedCases.get(x.id)?.lawRefs })),
    contracts: parsed.contracts.map((x) => ({ ...x, lawRefs: x.lawRefs ?? seedContracts.get(x.id)?.lawRefs })),
  };
}

function load(): DB {
  try {
    const raw = window.localStorage.getItem(KEY);
    if (raw) {
      let parsed = JSON.parse(raw) as DB;
      if (parsed.version === 3) parsed = { ...migrate(parsed), version: 4 };
      if (parsed.version === 4) parsed = { ...migrateV4(parsed), version: 5 };
      if (parsed.version === 5) parsed = { ...migrateV5(parsed), version: 6 };
      if (parsed.version === 6) parsed = { ...migrateV6(parsed), version: 7 };
      if (parsed.version === 7) parsed = migrateV7(parsed);
      if (parsed.version === DB_VERSION) {
        // blob: URLs from an earlier visit no longer work
        parsed.docs = parsed.docs.map((d) => (d.url?.startsWith("blob:") ? { ...d, url: undefined } : d));
        return parsed;
      }
    }
  } catch {
    /* storage unavailable: fall back to sample data */
  }
  return buildSeed();
}

export function DBProvider({ children }: { children: React.ReactNode }) {
  const [db, setDb] = useState<DB | null>(null);
  const first = useRef(true);
  // Current actor and access, read inside state updaters.
  const actor = useRef<{ id?: string; access?: AccessLevel }>({});
  const latest = useRef<DB | null>(null);
  useEffect(() => {
    latest.current = db;
  }, [db]);

  // Read localStorage only after mount so the static HTML and the first client render match.
  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setDb(load());
  }, []);

  useEffect(() => {
    if (!db) return;
    if (first.current) {
      first.current = false;
      return;
    }
    const t = setTimeout(() => {
      try {
        window.localStorage.setItem(KEY, JSON.stringify(db));
      } catch {
        /* ignore quota or privacy errors */
      }
    }, 250);
    return () => clearTimeout(t);
  }, [db]);

  const session = db?.sessionUserId ? db.staff.find((s) => s.id === db.sessionUserId) : undefined;
  const realAccess = session?.access;
  const access: AccessLevel | undefined = realAccess === "Partner" && db?.previewAccess ? db.previewAccess : realAccess;
  useEffect(() => {
    actor.current = { id: session?.id, access };
  }, [session?.id, access]);

  const entry = (e: Omit<AuditEntry, "id" | "at" | "actorId"> & { actorId?: string }): AuditEntry => ({
    id: uid("au"),
    at: new Date().toISOString(),
    actorId: e.actorId ?? actor.current.id,
    ...e,
  });

  const audit = useCallback((e: Omit<AuditEntry, "id" | "at" | "actorId"> & { actorId?: string }) => {
    setDb((s) => (s ? { ...s, audit: pushAudit(s.audit, entry(e)) } : s));
     
  }, []);

  const deny = useCallback(
    (what: string, entity = "Access", label = what) => {
      const level = actor.current.access;
      toast.error("You don't have access to do that", {
        description: `${level ? accessLabel(level) : "Your"} access can't ${what}. Ask a partner if you need it.`,
      });
      audit({ action: "denied", entity, label, summary: `Tried to ${what}` });
    },
    [audit]
  );

  const allowed = useCallback((p: Permission | null) => !p || levelCan(actor.current.access, p), []);

  const guard = useCallback(
    (p: Permission, what: string) => {
      if (allowed(p)) return true;
      deny(what);
      return false;
    },
    [allowed, deny]
  );

  const updateFirm = useCallback(
    (p: Partial<Firm>, summary?: string) => {
      // The setup wizard runs before anyone else joins, so it only needs a signed-in owner.
      if (!allowed("settings.manage")) {
        deny("change firm settings", "Firm", "Firm settings");
        return false;
      }
      setDb((s) => {
        if (!s) return s;
        const changes = diff(s.firm as unknown as Record<string, unknown>, p as Record<string, unknown>).map((c) =>
          c.field === "Invoice language" || c.field === "Document language"
            ? { ...c, from: c.from && LANG_NAME[c.from], to: c.to && LANG_NAME[c.to] }
            : c
        );
        const next = { ...s, firm: { ...s.firm, ...p } };
        if (!changes.length) return next;
        return {
          ...next,
          audit: pushAudit(
            s.audit,
            entry({ action: "settings", entity: "Firm", entityId: "firm", label: "Firm settings", summary: summary ?? `Changed ${changes.map((c) => c.field.toLowerCase()).join(", ")}`, changes, link: "settings" })
          ),
        };
      });
      return true;
    },
    [allowed, deny]
  );

  const upsert = useCallback(
    <C extends Collection>(c: C, item: Item<C>) => {
      const id = (item as { id: string }).id;
      // Decide create or update from the latest state we have rendered.
      const cur = latest.current;
      const exists = !!cur && (cur[c] as Item<C>[]).some((x) => (x as { id: string }).id === id);
      const op = exists ? "update" : "create";
      const p = needs(c, op);
      if (!allowed(p)) {
        deny(`${VERB[op]} ${ENTITY[c].toLowerCase()}s`, ENTITY[c], labelOf(c, item as unknown as Record<string, unknown>));
        return false;
      }
      if (!exists && (c === "cases" || c === "contracts" || c === "invoices") && !(item as { createdBy?: string }).createdBy) {
        item = { ...item, createdBy: actor.current.id } as Item<C>;
      }
      let submitted = false;
      if (c === "invoices") {
        const inv = item as unknown as Invoice;
        const before = cur?.invoices.find((x) => x.id === id);
        const sending = inv.status !== "Draft" && (!before || before.status === "Draft" || before.status !== inv.status);
        if (sending && inv.status !== "Overdue") {
          if (!allowed("billing.send")) {
            deny("send invoices or record payments", "Invoice", inv.number);
            return false;
          }
          if (before && awaitingApproval(before)) {
            toast.error(`${inv.number} is waiting for approval`, { description: "An attorney or partner has to approve it first." });
            audit({ action: "denied", entity: "Invoice", entityId: id, label: inv.number, summary: "Tried to send an invoice before it was approved" });
            return false;
          }
        }
        if (inv.status === "Draft" && needsApproval(actor.current.access)) {
          item = { ...inv, approval: { state: "pending", requestedBy: actor.current.id, requestedAt: new Date().toISOString() } } as unknown as Item<C>;
          submitted = true;
        }
      }
      const finalItem = item;
      setDb((s) => {
        if (!s) return s;
        const list = s[c] as Item<C>[];
        const old = list.find((x) => (x as { id: string }).id === id);
        const next = old ? list.map((x) => ((x as { id: string }).id === id ? finalItem : x)) : [finalItem, ...list];
        let auditList = s.audit;
        if (c !== "activity") {
          const rec = finalItem as unknown as Record<string, unknown>;
          const changes = old ? diff(old as unknown as Record<string, unknown>, rec) : undefined;
          if (!old || changes?.length || c === "drafts") {
            auditList = pushAudit(
              s.audit,
              entry({
                action: old ? "update" : "create",
                entity: ENTITY[c],
                entityId: id,
                label: labelOf(c, rec),
                summary: old ? `Edited ${ENTITY[c].toLowerCase()} ${labelOf(c, rec)}` : `Added ${ENTITY[c].toLowerCase()} ${labelOf(c, rec)}`,
                changes: changes?.length ? changes : undefined,
                link: linkOf(c, rec),
              })
            );
          }
        }
        if (submitted) {
          const inv = finalItem as unknown as Invoice;
          auditList = pushAudit(
            auditList,
            entry({ action: "submit", entity: "Invoice", entityId: id, label: inv.number, summary: `Sent ${inv.number} to an attorney or partner for approval`, link: "billing" })
          );
        }
        return { ...s, [c]: next, audit: auditList };
      });
      return true;
    },
    [allowed, deny, audit]
  );

  const patch = useCallback(
    <C extends Collection>(c: C, id: string, p: Partial<Item<C>>) => {
      const onlyBilling = c === "time" && Object.keys(p).every((k) => k === "invoiceId");
      const perm = onlyBilling ? "billing.create" : needs(c, "update");
      if (!allowed(perm)) {
        deny(`change ${ENTITY[c].toLowerCase()}s`, ENTITY[c], id);
        return false;
      }
      if (c === "invoices") {
        const before = latest.current?.invoices.find((x) => x.id === id);
        const next = (p as Partial<Invoice>).status;
        if (before && next && next !== before.status && next !== "Draft" && next !== "Overdue") {
          if (!allowed("billing.send")) {
            deny("send invoices or record payments", "Invoice", before.number);
            return false;
          }
          if (awaitingApproval(before)) {
            toast.error(`${before.number} is waiting for approval`, { description: "An attorney or partner has to approve it first." });
            audit({ action: "denied", entity: "Invoice", entityId: id, label: before.number, summary: "Tried to send an invoice before it was approved" });
            return false;
          }
        }
      }
      setDb((s) => {
        if (!s) return s;
        const list = s[c] as Item<C>[];
        const old = list.find((x) => (x as { id: string }).id === id) as unknown as Record<string, unknown> | undefined;
        if (!old) return s;
        const next = { ...old, ...p } as Record<string, unknown>;
        const changes = diff(old, next, Object.keys(p));
        const touchedBody = Object.keys(p).some((k) => k === "body" || k === "html");
        let auditList = s.audit;
        if (c !== "activity" && (changes.length || touchedBody)) {
          const accessKeys = c === "staff" && Object.keys(p).some((k) => k === "access" || k === "account");
          auditList = pushAudit(
            s.audit,
            entry({
              action: accessKeys ? "access_change" : "update",
              entity: ENTITY[c],
              entityId: id,
              label: labelOf(c, next),
              summary: touchedBody && !changes.length ? `Edited the text of ${labelOf(c, next)}` : `Edited ${ENTITY[c].toLowerCase()} ${labelOf(c, next)}`,
              changes: changes.length ? changes : undefined,
              link: linkOf(c, next),
            })
          );
        }
        return { ...s, [c]: list.map((x) => ((x as { id: string }).id === id ? next : x)), audit: auditList };
      });
      return true;
    },
    [allowed, deny, audit]
  );

  const remove = useCallback(
    <C extends Collection>(c: C, id: string) => {
      const perm = needs(c, "delete");
      if (!allowed(perm)) {
        deny(`delete ${ENTITY[c].toLowerCase()}s`, ENTITY[c], id);
        return false;
      }
      setDb((s) => {
        if (!s) return s;
        const list = s[c] as Item<C>[];
        const old = list.find((x) => (x as { id: string }).id === id) as unknown as Record<string, unknown> | undefined;
        const auditList =
          old && c !== "activity"
            ? pushAudit(
                s.audit,
                entry({ action: "delete", entity: ENTITY[c], entityId: id, label: labelOf(c, old), summary: `Deleted ${ENTITY[c].toLowerCase()} ${labelOf(c, old)}` })
              )
            : s.audit;
        return { ...s, [c]: list.filter((x) => (x as { id: string }).id !== id), audit: auditList };
      });
      return true;
    },
    [allowed, deny]
  );

  const log = useCallback((text: string, kind: Activity["kind"], link?: string) => {
    setDb((s) =>
      s
        ? { ...s, activity: [{ id: uid("a"), actorId: actor.current.id, at: new Date().toISOString(), text, kind, link }, ...s.activity].slice(0, 80) }
        : s
    );
  }, []);

  const reset = useCallback(() => {
    try {
      window.localStorage.removeItem(KEY);
    } catch {}
    setDb(buildSeed());
  }, []);

  const setPreviewAccess = useCallback((level?: AccessLevel) => {
    setDb((s) => {
      if (!s) return s;
      const meNow = s.staff.find((x) => x.id === s.sessionUserId);
      if (meNow?.access !== "Partner") return s;
      return {
        ...s,
        previewAccess: level,
        audit: pushAudit(
          s.audit,
          entry({
            action: "access_change",
            entity: "Session",
            label: meNow.name,
            summary: level ? `Started previewing the app as ${accessLabel(level)}` : "Stopped previewing and went back to Partner access",
          })
        ),
      };
    });
  }, []);

  const signIn = useCallback((staffId: string) => {
    setDb((s) => {
      if (!s) return s;
      const who = s.staff.find((x) => x.id === staffId);
      if (!who || !canSignIn(who)) return s;
      let auditList = s.audit;
      const prev = s.staff.find((x) => x.id === s.sessionUserId);
      if (prev && prev.id !== staffId)
        auditList = pushAudit(auditList, entry({ action: "sign_out", entity: "Session", label: prev.name, summary: "Signed out", actorId: prev.id }));
      const now = new Date().toISOString();
      auditList = pushAudit(auditList, entry({ action: "sign_in", entity: "Session", label: who.name, summary: "Signed in", actorId: who.id }));
      return {
        ...s,
        sessionUserId: who.id,
        previewAccess: undefined,
        staff: s.staff.map((x) => (x.id === who.id ? { ...x, lastSignIn: now } : x)),
        audit: auditList,
      };
    });
  }, []);

  /** Each person may change their own interface language, Telegram handle and hourly rate shown on their profile. */
  const updateMe = useCallback((p: Partial<Pick<Staff, "uiLang" | "telegram">>) => {
    setDb((s) => {
      if (!s || !s.sessionUserId) return s;
      return { ...s, staff: s.staff.map((x) => (x.id === s.sessionUserId ? { ...x, ...p } : x)) };
    });
  }, []);

  const replaceReminders = useCallback(
    (list: Reminder[]) => {
      if (!allowed("calendar.edit")) return false;
      setDb((s) => (s ? { ...s, reminders: list } : s));
      return true;
    },
    [allowed]
  );

  const signOut = useCallback(() => {
    setDb((s) => {
      if (!s) return s;
      const who = s.staff.find((x) => x.id === s.sessionUserId);
      return {
        ...s,
        sessionUserId: undefined,
        previewAccess: undefined,
        audit: who ? pushAudit(s.audit, entry({ action: "sign_out", entity: "Session", label: who.name, summary: "Signed out", actorId: who.id })) : s.audit,
      };
    });
  }, []);

  const signUp = useCallback((input: SignUpInput) => {
    const seed = buildSeed();
    const now = new Date().toISOString();
    const owner: Staff = {
      id: uid("s"),
      name: input.name.trim(),
      role: input.role,
      staffId: "STAFF-001",
      phone: input.phone?.trim() ?? "",
      email: input.email.trim(),
      status: "Active",
      joinedAt: now.slice(0, 10),
      languages: ["Khmer", "English"],
      access: "Partner",
      account: "Active",
      lastSignIn: now,
    };
    const created: AuditEntry[] = [
      { id: uid("au"), at: now, actorId: owner.id, action: "sign_in", entity: "Session", label: owner.name, summary: "Signed in" },
      { id: uid("au"), at: now, actorId: owner.id, action: "sign_up", entity: "Firm", label: input.firmName.trim(), summary: `Created the firm account for ${input.firmName.trim()}` },
    ];
    const firm: Firm = input.sample
      ? { ...seed.firm, name: input.firmName.trim(), nameKh: undefined, email: input.email.trim(), setupDone: false }
      : {
          name: input.firmName.trim(),
          address: "",
          email: input.email.trim(),
          phone: input.phone?.trim() ?? "",
          khrRate: 4100,
          setupDone: false,
          invoiceLang: "km",
          docLang: "km-en",
          security: { require2fa: false, sessionHours: 12 },
          defaultHourlyRate: 100,
          deadlineRules: seed.firm.deadlineRules,
          telegram: { ...seed.firm.telegram!, enabled: false, botName: "" },
        };
    const next: DB = input.sample
      ? { ...seed, firm, staff: [owner, ...seed.staff], sessionUserId: owner.id, audit: [...created, ...seed.audit] }
      : {
          version: DB_VERSION,
          firm,
          staff: [owner],
          clients: [],
          cases: [],
          contracts: [],
          tasks: [],
          events: [],
          docs: [],
          invoices: [],
          drafts: [],
          activity: [],
          time: [],
          consultations: [],
          reminders: [],
          laws: seed.laws,
          docRequests: [],
          audit: created,
          sessionUserId: owner.id,
        };
    setDb(next);
  }, []);

  const invite = useCallback(
    (input: InviteInput) => {
      if (!allowed("team.manage")) {
        deny("invite people", "Staff", input.email);
        return undefined;
      }
      const person: Staff = {
        ...input.profile,
        id: uid("s"),
        name: input.name.trim(),
        role: input.role,
        staffId: input.profile?.staffId ?? "",
        phone: input.phone?.trim() ?? "",
        email: input.email.trim(),
        status: "Active",
        joinedAt: input.profile?.joinedAt ?? new Date().toISOString().slice(0, 10),
        access: input.access,
        account: "Invited",
        invitedAt: new Date().toISOString(),
        invitedBy: actor.current.id,
      };
      setDb((s) => {
        if (!s) return s;
        if (!person.staffId) {
          const n = s.staff.reduce((m, x) => Math.max(m, Number(x.staffId.match(/(\d+)$/)?.[1] ?? 0)), 0) + 1;
          const prefix = s.staff.find((x) => x.staffId)?.staffId.replace(/-?\d+$/, "") || "STAFF";
          person.staffId = `${prefix}-${String(n).padStart(3, "0")}`;
        }
        return {
          ...s,
          staff: [...s.staff, person],
          audit: pushAudit(
            s.audit,
            entry({ action: "invite", entity: "Staff", entityId: person.id, label: person.name, summary: `Invited ${person.email} as ${accessLabel(person.access)}`, link: "team" })
          ),
        };
      });
      return person;
    },
    [allowed, deny]
  );

  const acceptInvite = useCallback((staffId: string) => {
    setDb((s) => {
      if (!s) return s;
      const who = s.staff.find((x) => x.id === staffId);
      if (!who) return s;
      const now = new Date().toISOString();
      let auditList = pushAudit(s.audit, entry({ action: "sign_up", entity: "Staff", entityId: who.id, label: who.name, summary: "Accepted the invitation and set a password", actorId: who.id }));
      auditList = pushAudit(auditList, entry({ action: "sign_in", entity: "Session", label: who.name, summary: "Signed in", actorId: who.id }));
      return {
        ...s,
        sessionUserId: who.id,
        previewAccess: undefined,
        staff: s.staff.map((x) => (x.id === who.id ? { ...x, account: "Active", lastSignIn: now } : x)),
        audit: auditList,
      };
    });
  }, []);

  const approverFor = useCallback((inv: Invoice, s: DB | null) => {
    const a = actor.current;
    if (!s || !a.id || !levelCan(a.access, "billing.approve")) return false;
    if (levelCan(a.access, "billing.all")) return true;
    const m = inv.parentType === "case" ? s.cases.find((c) => c.id === inv.parentId) : s.contracts.find((c) => c.id === inv.parentId);
    return !!m && (m.lawyerIds.includes(a.id) || m.createdBy === a.id);
  }, []);

  const decide = useCallback(
    (id: string, state: "approved" | "returned", note?: string) => {
      const inv = latest.current?.invoices.find((x) => x.id === id);
      if (!inv) return false;
      if (!approverFor(inv, latest.current)) {
        deny("approve this invoice", "Invoice", inv.number);
        return false;
      }
      const now = new Date().toISOString();
      setDb((s) => {
        if (!s) return s;
        return {
          ...s,
          invoices: s.invoices.map((x) => (x.id === id ? { ...x, approval: { ...(x.approval ?? {}), state, by: actor.current.id, at: now, note: state === "returned" ? note : undefined } } : x)),
          audit: pushAudit(
            s.audit,
            entry({
              action: state === "approved" ? "approve" : "return",
              entity: "Invoice",
              entityId: id,
              label: inv.number,
              summary: state === "approved" ? `Approved ${inv.number} for ${inv.billTo}` : `Returned ${inv.number} for changes${note ? `: ${note}` : ""}`,
              link: "billing",
            })
          ),
        };
      });
      return true;
    },
    [approverFor, deny]
  );
  const approveInvoice = useCallback((id: string) => decide(id, "approved"), [decide]);
  const returnInvoice = useCallback((id: string, note: string) => decide(id, "returned", note), [decide]);

  const shareInvoice = useCallback(
    (id: string, share: { via: ShareChannel; to?: string; receipt?: boolean; markSent?: boolean }) => {
      const inv = latest.current?.invoices.find((x) => x.id === id);
      if (!inv) return false;
      if (!levelCan(actor.current.access, "billing.send")) {
        deny("share an invoice", "Invoice", inv.number);
        return false;
      }
      if (awaitingApproval(inv)) {
        toast.error(`${inv.number} can be shared once an attorney or partner approves it`);
        deny("share an invoice that is waiting for approval", "Invoice", inv.number);
        return false;
      }
      const now = new Date().toISOString();
      const sent = !share.receipt && share.markSent && inv.status === "Draft";
      const what = share.receipt ? `receipt ${inv.receiptNumber}` : inv.number;
      const to = share.to || inv.billTo;
      setDb((s) => {
        if (!s) return s;
        return {
          ...s,
          invoices: s.invoices.map((x) =>
            x.id === id
              ? { ...x, status: sent ? "Sent" : x.status, shares: [...(x.shares ?? []), { via: share.via, at: now, by: actor.current.id ?? "", to: share.to, receipt: share.receipt }] }
              : x
          ),
          audit: pushAudit(
            s.audit,
            entry({
              action: "share",
              entity: "Invoice",
              entityId: id,
              label: share.receipt ? inv.receiptNumber ?? inv.number : inv.number,
              summary:
                share.via === "Copied"
                  ? `Copied the message for ${what} to send to ${inv.billTo}`
                  : share.via === "Other"
                    ? `Shared ${what} with ${inv.billTo} from another app`
                    : `Sent ${what} to ${to} by ${share.via}`,
              link: "billing",
              changes: sent ? [{ field: "Status", from: "Draft", to: "Sent" }] : undefined,
            })
          ),
        };
      });
      return true;
    },
    [deny]
  );

  const value = useMemo<Store | null>(() => {
    if (!db || !session || !access) return null;
    const all = db;
    const view = scopeDB(db, session, access);
    const year = new Date().getFullYear();
    const byId = <T extends { id: string }>(list: T[]) => {
      const m = new Map(list.map((x) => [x.id, x]));
      return (id?: string) => (id ? m.get(id) : undefined);
    };
    const maxSeq = (values: string[], re: RegExp) =>
      values.reduce((m, v) => {
        const r = v.match(re);
        return r ? Math.max(m, Number(r[1])) : m;
      }, 0);
    return {
      db: view,
      me: session,
      access,
      previewing: access !== realAccess,
      setPreviewAccess,
      updateMe,
      replaceReminders,
      checkConflicts: (q) => findConflicts(all, q),
      can: (p) => levelCan(access, p),
      guard,
      updateFirm,
      upsert,
      patch,
      remove,
      approveInvoice,
      returnInvoice,
      shareInvoice,
      canApprove: (inv) => {
        if (!levelCan(access, "billing.approve")) return false;
        if (levelCan(access, "billing.all")) return true;
        const m = inv.parentType === "case" ? all.cases.find((c) => c.id === inv.parentId) : all.contracts.find((c) => c.id === inv.parentId);
        return !!m && (m.lawyerIds.includes(session.id) || m.createdBy === session.id);
      },
      log,
      audit,
      reset,
      signIn,
      signOut,
      signUp,
      invite,
      acceptInvite,
      staff: byId(db.staff),
      client: byId(db.clients),
      legalCase: byId(view.cases),
      contract: byId(view.contracts),
      nextCaseRef: (type) => {
        const prefix = CASE_TYPES.find((t) => t.value === type)?.prefix ?? "CS";
        const n = maxSeq(all.cases.map((c) => c.ref), new RegExp(`^[A-Z]{2}-${year}-(\\d+)$`)) + 1;
        return `${prefix}-${year}-${String(n).padStart(3, "0")}`;
      },
      nextContractRef: () => {
        const n = maxSeq(all.contracts.map((c) => c.ref), new RegExp(`^CT-${year}-(\\d+)$`)) + 1;
        return `CT-${year}-${String(n).padStart(3, "0")}`;
      },
      nextInvoiceNumber: () => {
        const n = maxSeq(all.invoices.map((i) => i.number), new RegExp(`^INV-${year}-(\\d+)$`)) + 1;
        return `INV-${year}-${String(n).padStart(4, "0")}`;
      },
      nextReceiptNumber: () => {
        const nums = all.invoices.flatMap((i) => [i.receiptNumber ?? "", ...(i.payments ?? []).map((p) => p.receiptNumber)]);
        const n = maxSeq(nums, new RegExp(`^RC-${year}-(\\d+)$`)) + 1;
        return `RC-${year}-${String(n).padStart(4, "0")}`;
      },
    };
  }, [db, session, access, realAccess, setPreviewAccess, updateMe, replaceReminders, guard, updateFirm, upsert, patch, remove, approveInvoice, returnInvoice, shareInvoice, log, audit, reset, signIn, signOut, signUp, invite, acceptInvite]);

  if (!db) {
    return <div className="flex min-h-dvh items-center justify-center text-sm text-muted-foreground">Loading workspace…</div>;
  }
  // eslint-disable-next-line react-hooks/refs -- refs are only read inside callbacks, not while rendering
  if (!value) {
    return (
      <AuthCtx.Provider value={{ db, signIn, signUp, acceptInvite }}>
        <SignedOutCtx.Provider value={true}>{children}</SignedOutCtx.Provider>
      </AuthCtx.Provider>
    );
  }
  return (
    <AuthCtx.Provider value={{ db, signIn, signUp, acceptInvite }}>
      <Ctx.Provider value={value}>{children}</Ctx.Provider>
    </AuthCtx.Provider>
  );
}

interface AuthStore {
  db: DB;
  signIn: (staffId: string) => void;
  signUp: (input: SignUpInput) => void;
  acceptInvite: (staffId: string) => void;
}
const AuthCtx = createContext<AuthStore | null>(null);

/** For the sign-in and sign-up screens, which run before anyone is signed in. */
export function useAuth() {
  const v = useContext(AuthCtx);
  if (!v) throw new Error("useAuth must be used inside DBProvider");
  return v;
}

export function useSignedOut() {
  return useContext(SignedOutCtx);
}

export function useDB() {
  const v = useContext(Ctx);
  if (!v) throw new Error("useDB must be used inside DBProvider");
  return v;
}

export function contractTypeMeta(type: Contract["type"]) {
  return CONTRACT_TYPES.find((t) => t.value === type)!;
}
