import type { AccessLevel, Staff, StaffRole } from "./types";

/** Everything the app checks before letting someone see or do something. */
export const PERMISSIONS = [
  { key: "matters.view", group: "Cases and contracts", label: "Open cases, contracts and their documents" },
  { key: "matters.all", group: "Cases and contracts", label: "See every case and contract, not only their own" },
  { key: "matters.create", group: "Cases and contracts", label: "Open new cases and contracts" },
  { key: "matters.edit", group: "Cases and contracts", label: "Edit details, tasks, hearings and drafts" },
  { key: "matters.delete", group: "Cases and contracts", label: "Delete cases, contracts and documents" },
  { key: "clients.view", group: "Clients", label: "See clients and their contact details" },
  { key: "clients.edit", group: "Clients", label: "Add and edit clients" },
  { key: "clients.delete", group: "Clients", label: "Delete clients" },
  { key: "billing.view", group: "Billing", label: "See invoices, receipts and amounts" },
  { key: "billing.all", group: "Billing", label: "See every invoice in the firm, not only their own" },
  { key: "billing.create", group: "Billing", label: "Create and edit draft invoices" },
  { key: "billing.send", group: "Billing", label: "Download, send and track approved invoices, record payments" },
  { key: "billing.approve", group: "Billing", label: "Approve invoices drafted by assistants and staff" },
  { key: "billing.delete", group: "Billing", label: "Delete invoices" },
  { key: "calendar.edit", group: "Calendar", label: "Add and change calendar events" },
  { key: "templates.manage", group: "Templates", label: "Save firm templates" },
  { key: "team.view", group: "Team", label: "See lawyers and staff" },
  { key: "team.manage", group: "Team", label: "Invite people, change access, disable accounts" },
  { key: "reports.view", group: "Firm", label: "See reports on money owed, revenue and VAT" },
  { key: "library.view", group: "Firm", label: "Read the law library" },
  { key: "library.edit", group: "Firm", label: "Add and edit laws and articles in the law library" },
  { key: "settings.manage", group: "Firm", label: "Change firm details, language and security settings" },
  { key: "audit.view", group: "Firm", label: "Read the audit trail and export it" },
] as const;

export type Permission = (typeof PERMISSIONS)[number]["key"];

export const ACCESS_LEVELS: { value: AccessLevel; label: string; kh: string; description: string }[] = [
  { value: "Partner", label: "Partner", kh: "ដៃគូ", description: "Full access, including team, billing, firm settings and the audit trail." },
  { value: "Attorney", label: "Attorney", kh: "មេធាវី", description: "Sees only the cases, contracts and invoices they work on or created. Bills their own clients and approves invoices on their matters." },
  { value: "Assistant", label: "Attorney assistant", kh: "ជំនួយការមេធាវី", description: "Works on the cases and contracts they are assigned to. Drafts invoices, which stay preview-only until an attorney or partner approves them." },
  { value: "Staff", label: "Staff", kh: "បុគ្គលិក", description: "Front desk and accounts: client details, calendar events and invoices. Sends invoices only once an attorney or partner approves them." },
];

const MATRIX: Record<AccessLevel, Permission[]> = {
  Partner: PERMISSIONS.map((p) => p.key),
  Attorney: [
    "matters.view",
    "matters.create",
    "matters.edit",
    "clients.view",
    "clients.edit",
    "billing.view",
    "billing.create",
    "billing.send",
    "billing.approve",
    "calendar.edit",
    "templates.manage",
    "team.view",
    "reports.view",
    "library.view",
    "library.edit",
  ],
  Assistant: ["matters.view", "matters.create", "matters.edit", "clients.view", "clients.edit", "billing.view", "billing.create", "billing.send", "calendar.edit", "team.view", "library.view"],
  Staff: ["clients.view", "clients.edit", "billing.view", "billing.all", "billing.create", "billing.send", "calendar.edit", "team.view", "reports.view", "library.view"],
};

/** Invoices drafted at these levels wait for an attorney or partner before they can be downloaded or sent. */
export function needsApproval(level: AccessLevel | undefined) {
  return level === "Assistant" || level === "Staff";
}

export function can(level: AccessLevel | undefined, p: Permission) {
  return !!level && MATRIX[level].includes(p);
}

export function accessLabel(level: AccessLevel) {
  return ACCESS_LEVELS.find((a) => a.value === level)?.label ?? level;
}

/** Default access level for a job title. */
export function accessForRole(role: StaffRole): AccessLevel {
  if (role === "Managing partner" || role === "Partner") return "Partner";
  if (role === "Senior lawyer" || role === "Lawyer" || role === "Trainee lawyer") return "Attorney";
  if (role === "Paralegal" || role === "Legal assistant") return "Assistant";
  return "Staff";
}

export const ACCESS_TONE: Record<AccessLevel, string> = {
  // The label carries the meaning, so every level uses the same quiet outline.
  Partner: "border-border bg-transparent text-foreground/80",
  Attorney: "border-border bg-transparent text-foreground/80",
  Assistant: "border-border bg-transparent text-foreground/80",
  Staff: "border-border bg-transparent text-foreground/80",
};

export function canSignIn(s: Staff) {
  return s.account !== "Disabled" && s.status !== "Inactive";
}
