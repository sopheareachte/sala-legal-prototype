import type { DB } from "./types";

/** One record that shares a name or ID number with the people being checked. */
export interface ConflictMatch {
  /** Who in the new matter matched, as typed. */
  query: string;
  /** How the match relates to the firm's work. "adverse" means the firm acts against this person. */
  relation: "client" | "adverse" | "party" | "consultation";
  /** Plain sentence, e.g. "Opposing party on CV-2026-014 (Seng Pisey v. Golden Phoenix Construction)". */
  detail: string;
  /** Matched on name or on ID number. */
  on: "name" | "ID number";
  /** Hash route to open the record. */
  link?: string;
  /** True when this is a likely conflict (acting against an existing client, or for someone the firm acts against). */
  serious: boolean;
  /** The detail as an English template with {placeholders} and its values, so the interface can translate it. */
  template?: string;
  vars?: Record<string, string>;
}

/** detail, template and vars for one match. */
function said(template: string, vars: Record<string, string>) {
  return { detail: template.replace(/\{(\w+)\}/g, (m, k: string) => vars[k] ?? m), template, vars };
}

export interface ConflictQuery {
  /** The people the firm would act for (new client, contract party on our side…). */
  forNames: string[];
  /** The other side. */
  againstNames: string[];
  /** ID or registration numbers of anyone involved. */
  idNumbers?: string[];
  /** Records to leave out, e.g. the client being edited. */
  skipClientId?: string;
  skipCaseId?: string;
  skipContractId?: string;
  skipConsultationId?: string;
}

const STOP = new Set(["co", "ltd", "llc", "plc", "inc", "company", "the", "mr", "mrs", "ms", "dr", "h.e", "he", "and", "of", "by", "its", "director", "representatives"]);

/** Lower case, no punctuation, no company suffixes or titles; Khmer text kept as is (without spaces). */
export function normName(s: string): string {
  return s
    .normalize("NFC")
    .toLowerCase()
    .replace(/\(.*?\)/g, " ")
    .replace(/[.,;:'"’`!?&/\\-]+/g, " ")
    .split(/\s+/)
    .filter((w) => w && !STOP.has(w))
    .join(" ")
    .trim();
}

function normId(s: string) {
  return s.toLowerCase().replace(/\(.*?\)/g, "").replace(/[^a-z0-9]/g, "");
}

/**
 * The text itself plus the names it holds in brackets or after a semicolon, so that
 * "Neighbouring landholder (Mr. Prak Sambath)" also matches "Prak Sambath".
 */
function nameVariants(s: string): string[] {
  const inner = [...s.matchAll(/\(([^)]*)\)/g)].map((m) => m[1]);
  return [s, ...s.split(";"), ...inner].map((x) => x.trim()).filter(Boolean);
}

/** True when one of the names in a free-text party field is the person typed. */
function mentions(field: string, n: string): boolean {
  const q = normName(n);
  return nameVariants(field).some((v) => sameName(v, n) || (q.split(" ").length >= 2 && normName(v).includes(q)));
}

/** True when two names are the same person or company, allowing word order to differ ("Sok Dara" = "Dara Sok"). */
export function sameName(a: string, b: string): boolean {
  const x = normName(a);
  const y = normName(b);
  if (!x || !y || x.length < 3 || y.length < 3) return false;
  if (x === y) return true;
  const wx = x.split(" ");
  const wy = y.split(" ");
  // Every word of the shorter name appears in the longer one, and the shorter has at least two words.
  const [short, long] = wx.length <= wy.length ? [wx, wy] : [wy, wx];
  if (short.length >= 2 && short.every((w) => long.includes(w))) return true;
  return false;
}

/** Looks for clients, opposing parties, contract parties and consultations that match the people in a new matter. */
export function findConflicts(db: DB, q: ConflictQuery): ConflictMatch[] {
  const out: ConflictMatch[] = [];
  const forN = q.forNames.map((n) => n.trim()).filter(Boolean);
  const againstN = q.againstNames.map((n) => n.trim()).filter(Boolean);
  const ids = (q.idNumbers ?? []).map(normId).filter((x) => x.length >= 5);
  const caseLabel = (c: DB["cases"][number]) => `${c.ref} (${c.title})`;

  const add = (m: ConflictMatch) => {
    // One line per record and relation: the same client matched on both of their names is shown once.
    if (!out.some((o) => o.detail === m.detail)) out.push(m);
  };

  for (const cl of db.clients) {
    if (cl.id === q.skipClientId) continue;
    const names = [cl.name, cl.nameKh].filter(Boolean) as string[];
    const idHit = ids.length && cl.idNumber && ids.includes(normId(cl.idNumber));
    for (const n of againstN)
      if (names.some((x) => sameName(x, n)))
        add({ query: n, relation: "client", ...said("Existing client {name}", { name: cl.name }), on: "name", link: `client-${cl.id}`, serious: true });
    for (const n of forN)
      if (names.some((x) => sameName(x, n)))
        add({ query: n, relation: "client", ...said("Already a client: {name}", { name: cl.name }), on: "name", link: `client-${cl.id}`, serious: false });
    if (idHit) add({ query: cl.idNumber, relation: "client", ...said("ID number belongs to client {name}", { name: cl.name }), on: "ID number", link: `client-${cl.id}`, serious: false });
  }

  for (const c of db.cases) {
    if (c.id === q.skipCaseId || !c.opposingParty) continue;
    for (const n of forN)
      if (mentions(c.opposingParty, n))
        add({ query: n, relation: "adverse", ...said("Opposing party on {matter}", { matter: caseLabel(c) }), on: "name", link: `case-${c.id}`, serious: true });
    // Acting against someone the firm already acts for on another case.
    const client = db.clients.find((cl) => cl.id === c.clientId);
    if (client)
      for (const n of againstN)
        if (sameName(client.name, n) || (client.nameKh && sameName(client.nameKh, n)))
          add({ query: n, relation: "client", ...said("Our client on {matter}", { matter: caseLabel(c) }), on: "name", link: `case-${c.id}`, serious: true });
  }

  for (const k of db.contracts) {
    if (k.id === q.skipContractId) continue;
    for (const p of k.parties) {
      const hitName = [...forN, ...againstN].find((n) => sameName(p.name, n));
      const hitId = ids.length && p.idNumber && ids.includes(normId(p.idNumber));
      if (hitName || hitId)
        add({
          query: hitName ?? p.idNumber,
          relation: "party",
          ...said("{role} on {matter}", { role: p.role, matter: `${k.ref} (${k.title})` }),
          on: hitName ? "name" : "ID number",
          link: `contract-${k.id}`,
          serious: false,
        });
    }
  }

  for (const c of db.consultations) {
    if (c.id === q.skipConsultationId || c.status === "Retained") continue;
    for (const n of againstN)
      if (sameName(c.name, n))
        add({ query: n, relation: "consultation", ...said("Had a consultation with the firm ({date})", { date: c.date }), on: "name", link: "intake", serious: true });
    if (c.opposingParty)
      for (const n of forN)
        if (mentions(c.opposingParty, n))
          add({ query: n, relation: "consultation", ...said("Other side in {name}'s consultation ({date})", { name: c.name, date: c.date }), on: "name", link: "intake", serious: true });
  }

  return out.sort((a, b) => Number(b.serious) - Number(a.serious));
}
