// Data model for the prototype. Everything lives in the browser (mock data + localStorage).

export type ID = string;

export type IdType = "National ID" | "Passport";

export interface Firm {
  name: string;
  nameKh?: string;
  logo?: string; // data URL
  address: string;
  email: string;
  phone: string;
  vatTin?: string; // tax ID shown on invoices
  khrRate: number; // KHR per 1 USD, used on invoices
  setupDone: boolean;
  /** Language of printed invoices and receipts. */
  invoiceLang: InvoiceLang;
  /** Language of legal documents and contracts made from templates. */
  docLang: DocLang;
  /** Sample security settings (not enforced in the prototype). */
  security: { require2fa: boolean; sessionHours: number };
}

export type InvoiceLang = "km" | "en";
export type DocLang = "km" | "km-en";

/** Access levels that decide what each person can see and do. */
export type AccessLevel = "Partner" | "Attorney" | "Assistant" | "Staff";

export type StaffRole =
  | "Managing partner"
  | "Partner"
  | "Senior lawyer"
  | "Lawyer"
  | "Trainee lawyer"
  | "Paralegal"
  | "Legal assistant"
  | "Accountant"
  | "Office admin";

export const LAWYER_ROLES: StaffRole[] = ["Managing partner", "Partner", "Senior lawyer", "Lawyer", "Trainee lawyer"];

export interface Staff {
  id: ID;
  name: string;
  nameKh?: string;
  role: StaffRole;
  staffId: string; // internal staff ID, e.g. SL-004
  barNo?: string; // Bar Association of the Kingdom of Cambodia membership no. (lawyers)
  photo?: string; // data URL
  phone: string;
  email: string;
  status: "Active" | "On leave" | "Inactive";
  joinedAt: string; // ISO date
  languages?: string[];
  /** What this person can see and do in the app. */
  access: AccessLevel;
  /** Account state: invited people have not set a password yet; disabled people cannot sign in. */
  account: "Active" | "Invited" | "Disabled";
  lastSignIn?: string; // ISO datetime
  invitedAt?: string;
  invitedBy?: ID;
}

export interface PersonId {
  idType: IdType;
  idNumber: string;
}

export interface Client extends PersonId {
  id: ID;
  kind: "Individual" | "Company";
  name: string;
  nameKh?: string;
  gender?: "Male" | "Female" | "";
  dob: string; // ISO date ("" when unknown); for companies: registration date
  address: string;
  phone: string;
  email?: string;
  nationality?: string;
  createdAt: string;
  tags?: string[];
  notes?: string;
}

export type CaseType =
  | "Civil"
  | "Criminal"
  | "Commercial"
  | "Labor"
  | "Family"
  | "Land & property"
  | "Administrative";

export type CaseStatus = "Intake" | "Active" | "Hearing scheduled" | "On hold" | "Closed";
export type Priority = "Low" | "Medium" | "High" | "Urgent";

export interface LegalCase {
  id: ID;
  ref: string; // CV-2026-014
  title: string;
  type: CaseType;
  status: CaseStatus;
  priority: Priority;
  court: string;
  courtCaseNo?: string;
  judge?: string;
  clientId: ID;
  clientRole: "Plaintiff" | "Defendant" | "Accused" | "Victim" | "Applicant" | "Respondent";
  opposingParty?: string;
  opposingCounsel?: string;
  lawyerIds: ID[];
  /** Who opened it in Sala. */
  createdBy?: ID;
  summary: string;
  claimValue?: number;
  claimCurrency?: Currency;
  openedAt: string;
}

export type ContractType =
  | "Lease"
  | "Sale"
  | "Gift"
  | "Loan"
  | "Service"
  | "Employment"
  | "Power of attorney";

export type ContractStatus = "Draft" | "Under review" | "Awaiting signature" | "Signed" | "Expired";

export interface Party extends PersonId {
  id: ID;
  role: string; // Lessor, Lessee, Seller, Buyer, Donor, Donee, Lender, Borrower…
  name: string;
  phone: string;
  address: string;
  dob: string;
}

export interface Contract {
  id: ID;
  ref: string; // CT-2026-008
  title: string;
  type: ContractType;
  status: ContractStatus;
  clientId?: ID; // the firm's client on this contract
  parties: Party[];
  lawyerIds: ID[];
  /** Who opened it in Sala. */
  createdBy?: ID;
  value?: number;
  currency: Currency;
  subject: string; // what the contract is about (property, item, amount…)
  startDate: string;
  endDate?: string;
  body?: string; // HTML of the contract text (editor)
  templateId?: string;
  createdAt: string;
  /** Language the text was made in. */
  lang?: DocLang;
}

export type ParentType = "case" | "contract" | "client";

export interface Parent {
  parentType: ParentType;
  parentId: ID;
}

export type TaskStatus = "todo" | "in_progress" | "review" | "done";

export interface Task {
  id: ID;
  parentType?: "case" | "contract";
  parentId?: ID;
  title: string;
  status: TaskStatus;
  due?: string; // ISO date
  assigneeId?: ID;
  priority: Priority;
  createdAt: string;
}

export type EventKind = "Hearing" | "Meeting" | "Deadline" | "Reminder" | "Signing";

export interface CalEvent {
  id: ID;
  parentType?: "case" | "contract";
  parentId?: ID;
  title: string;
  kind: EventKind;
  date: string; // ISO date yyyy-MM-dd
  time?: string; // HH:mm
  location?: string;
  remind: "None" | "1 hour before" | "1 day before" | "3 days before" | "1 week before";
  notes?: string;
}

export interface DocFile extends Parent {
  id: ID;
  name: string;
  size: number; // bytes
  mime: string;
  url?: string; // blob: URL for files uploaded this session
  category: string; // Evidence, ID copy, Court filing, Contract draft…
  uploadedAt: string;
  uploadedBy?: ID;
}

export type Currency = "USD" | "KHR";

export interface LineItem {
  id: ID;
  description: string;
  qty: number;
  rate: number;
}

export type InvoiceStatus = "Draft" | "Sent" | "Paid" | "Overdue";

export interface Invoice {
  id: ID;
  number: string; // INV-2026-0042
  parentType: "case" | "contract";
  parentId: ID;
  clientId?: ID;
  billTo: string;
  items: LineItem[];
  currency: Currency;
  vat: boolean; // 10% VAT
  issueDate: string;
  dueDate: string;
  status: InvoiceStatus;
  notes?: string;
  paidAt?: string;
  receiptNumber?: string; // RC-2026-0031
  paymentMethod?: "Cash" | "Bank transfer" | "ABA Pay" | "KHQR" | "Cheque";
  /** Who drafted it. */
  createdBy?: ID;
  /** Set when an attorney assistant or staff member drafts it: it needs an attorney or partner to approve it. */
  approval?: InvoiceApproval;
  /** Each time it was shared with the client (Telegram, email…). */
  shares?: InvoiceShare[];
}

export type ShareChannel = "Telegram" | "Email" | "WhatsApp" | "Copied" | "Other";

export interface InvoiceShare {
  via: ShareChannel;
  at: string;
  by: ID;
  to?: string;
  receipt?: boolean;
}

export interface InvoiceApproval {
  state: "pending" | "approved" | "returned";
  requestedBy?: ID;
  requestedAt?: string;
  by?: ID; // who approved or returned it
  at?: string;
  note?: string; // reason when returned
}

export interface Draft extends Parent {
  id: ID;
  title: string;
  templateId?: string;
  html: string;
  updatedAt: string;
}

export interface Activity {
  id: ID;
  at: string; // ISO datetime
  actorId?: ID;
  text: string;
  kind: "case" | "contract" | "billing" | "task" | "client" | "team" | "document";
  link?: string; // hash route, e.g. "case-c1"
}

export type AuditAction =
  | "create"
  | "update"
  | "delete"
  | "sign_in"
  | "sign_out"
  | "sign_up"
  | "invite"
  | "access_change"
  | "settings"
  | "export"
  | "submit"
  | "approve"
  | "return"
  | "share"
  | "denied";

export interface AuditChange {
  field: string;
  from?: string;
  to?: string;
}

/** One line of the audit trail: who did what, to which record, and when. */
export interface AuditEntry {
  id: ID;
  at: string; // ISO datetime
  actorId?: ID;
  action: AuditAction;
  entity: string; // Case, Contract, Client, Invoice, Staff, Firm, Session…
  entityId?: ID;
  label: string; // human name of the record, e.g. "CV-2026-014"
  summary: string;
  changes?: AuditChange[];
  link?: string;
}

export interface DB {
  version: number;
  /** Who is signed in on this browser (prototype only). */
  sessionUserId?: ID;
  /** A partner can preview the app with another access level. */
  previewAccess?: AccessLevel;
  audit: AuditEntry[];
  firm: Firm;
  staff: Staff[];
  clients: Client[];
  cases: LegalCase[];
  contracts: Contract[];
  tasks: Task[];
  events: CalEvent[];
  docs: DocFile[];
  invoices: Invoice[];
  drafts: Draft[];
  activity: Activity[];
}
