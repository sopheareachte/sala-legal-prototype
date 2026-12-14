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
  /** Days allowed to appeal or object after a decision. The firm sets these to match the procedure codes. */
  deadlineRules?: DeadlineRule[];
  /** Telegram reminders to lawyers and clients (simulated in the prototype: no messages leave the browser). */
  telegram?: TelegramSettings;
  /** Default hourly rate for time entries, in USD. */
  defaultHourlyRate?: number;
}

/** Interface language of the app for one person. */
export type UiLang = "en" | "km";

export interface DeadlineRule {
  id: ID;
  /** What the deadline is for, e.g. "Appeal (civil)". */
  label: string;
  labelKh?: string;
  /** Which matters it applies to. */
  caseTypes: CaseType[];
  /** Number of days, counted from the decision date. */
  days: number;
  /** Count calendar days or working days (Monday to Friday). */
  count: "calendar" | "working";
}

export interface TelegramSettings {
  enabled: boolean;
  /** The firm's Telegram bot, e.g. @MekongLawBot. */
  botName: string;
  remindLawyers: boolean;
  remindClients: boolean;
  /** Send a payment reminder this many days after an invoice is overdue (0 = on the due date). */
  overdueAfterDays: number;
  /** Repeat the payment reminder every this many days while unpaid (0 = once). */
  overdueRepeatDays: number;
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
  /** Telegram username or phone that reminders go to. */
  telegram?: string;
  /** Interface language this person chose. */
  uiLang?: UiLang;
  /** Hourly rate for this person's time entries, in USD. */
  hourlyRate?: number;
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
  /** Telegram username or phone that reminders go to. */
  telegram?: string;
  /** Set when this client came from a consultation. */
  consultationId?: ID;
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
  /** Result of the conflict check made when the case was opened. */
  conflictCheck?: ConflictCheck;
  /** Laws and articles the case relies on. */
  lawRefs?: LawRef[];
}

export interface ConflictCheck {
  at: string;
  by?: ID;
  /** clear: no match; cleared: matches were found and a partner or attorney decided they are not a conflict. */
  result: "clear" | "cleared" | "flagged";
  matches: number;
  note?: string;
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
  /** Saved rounds of the contract text, oldest first. */
  versions?: ContractVersion[];
  conflictCheck?: ConflictCheck;
  /** Laws and articles the contract relies on. */
  lawRefs?: LawRef[];
}

export interface ContractVersion {
  id: ID;
  /** 1, 2, 3… */
  n: number;
  at: string;
  by?: ID;
  /** HTML of the contract text at that point. */
  html: string;
  /** What this round was, e.g. "Sent to lessee's lawyer", "Their comments". */
  note?: string;
  /** Who the draft came from. */
  source?: "Our draft" | "Other side" | "Client";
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
  /** What happened at a hearing, recorded afterwards. */
  outcome?: HearingOutcome;
  /** Set on a deadline the app worked out from a decision. */
  fromRuleId?: ID;
  /** Set on a hearing or deadline that comes from an earlier hearing's outcome. */
  fromEventId?: ID;
}

export type HearingResult = "Adjourned" | "Heard" | "Decision given" | "Settled" | "Withdrawn" | "Did not take place";

export interface HearingOutcome {
  result: HearingResult;
  /** What the court decided or why it was adjourned. */
  note?: string;
  /** For a decision: was it in our client's favour? */
  inFavour?: "Yes" | "No" | "Partly";
  /** Date of the decision, when given (the date deadlines are counted from). */
  decisionDate?: string;
  /** Next hearing created from this outcome. */
  nextEventId?: ID;
  recordedBy?: ID;
  recordedAt: string;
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

export type InvoiceStatus = "Draft" | "Sent" | "Partly paid" | "Paid" | "Overdue";

export type PaymentMethod = "Cash" | "Bank transfer" | "ABA Pay" | "KHQR" | "Cheque";

/** One payment toward an invoice. Each payment gets its own receipt. */
export interface Payment {
  id: ID;
  /** In the invoice's currency. */
  amount: number;
  date: string; // ISO date
  method: PaymentMethod;
  receiptNumber: string;
  by?: ID;
  note?: string;
  /** Deposit taken before work starts, e.g. 50% on signing. */
  deposit?: boolean;
}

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
  paymentMethod?: PaymentMethod;
  /** Payments received, oldest first. paidAt and receiptNumber mirror the last payment. */
  payments?: Payment[];
  /** Payment schedule shown on the invoice, e.g. 50% on signing and 50% before the first hearing. */
  schedule?: { label: string; percent: number }[];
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

/** Time worked or money spent on a case or contract, billed later on an invoice. */
export interface TimeEntry {
  id: ID;
  parentType: "case" | "contract";
  parentId: ID;
  kind: "Time" | "Expense";
  staffId: ID;
  date: string; // ISO date
  description: string;
  /** Time: hours worked (0.25 steps). */
  hours?: number;
  /** Time: rate per hour. Expense: the amount. */
  rate: number;
  currency: Currency;
  /** Expense type, e.g. Court fee, Translation, Travel. */
  category?: string;
  billable: boolean;
  /** Set once it has been put on an invoice. */
  invoiceId?: ID;
  createdAt: string;
}

export type ConsultationStatus = "New" | "Booked" | "Consulted" | "Retained" | "Declined";
export type ConsultationChannel = "Walk-in" | "Phone" | "Telegram" | "Facebook" | "Referral" | "Website";

/** A first consultation with someone who may become a client. */
export interface Consultation {
  id: ID;
  name: string;
  nameKh?: string;
  phone: string;
  telegram?: string;
  channel: ConsultationChannel;
  /** Kind of matter, a case type or "Contract". */
  matter: CaseType | "Contract";
  summary: string;
  /** Other side, for the conflict check. */
  opposingParty?: string;
  date: string; // ISO date of the consultation
  time?: string;
  lawyerId?: ID;
  fee?: number;
  feeCurrency: Currency;
  feePaid?: boolean;
  status: ConsultationStatus;
  /** Reason when declined. */
  declinedReason?: string;
  /** Set once they become a client, and the case or contract opened for them. */
  clientId?: ID;
  matterLink?: string;
  conflictCheck?: ConflictCheck;
  createdAt: string;
  createdBy?: ID;
}

/** A Telegram reminder the app sends (simulated in the prototype). */
export interface Reminder {
  id: ID;
  kind: "Hearing" | "Deadline" | "Meeting" | "Signing" | "Payment";
  /** Who it goes to. */
  toKind: "staff" | "client";
  toId: ID;
  toName: string;
  /** Telegram username or phone. */
  handle?: string;
  text: string;
  /** When it should go out. */
  sendAt: string; // ISO datetime
  status: "Scheduled" | "Sent" | "Not sent" | "Cancelled";
  sentAt?: string;
  /** Why it could not go, e.g. "No Telegram handle". */
  problem?: string;
  /** The event or invoice it is about. */
  sourceId: ID;
  link?: string;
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

/* ---------- law library ---------- */

export type LawKind = "Constitution" | "Code" | "Law" | "Royal decree" | "Sub-decree" | "Prakas" | "Circular" | "Decision";

export interface LawArticle {
  id: ID;
  /** "1", "336", "336 bis" */
  number: string;
  /** Chapter or section it sits in, e.g. "Book 4, Chapter 2: Lease". */
  part?: string;
  partKh?: string;
  heading?: string;
  headingKh?: string;
  textKh?: string;
  textEn?: string;
}

export interface LawText {
  id: ID;
  kind: LawKind;
  title: string;
  titleKh: string;
  /** Short name used in citations, e.g. "Civil Code". */
  shortName?: string;
  shortNameKh?: string;
  /** Official number, e.g. "NS/RKM/1207/030". */
  number?: string;
  /** Date it was promulgated or signed. */
  date?: string;
  /** Who issued it, e.g. "National Assembly", "Ministry of Justice". */
  issuer?: string;
  /** Matter types it is mostly used for. */
  areas: string[];
  /** Where the text came from, e.g. "Royal Gazette". */
  source?: string;
  note?: string;
  status?: "In force" | "Amended" | "Repealed";
  articles: LawArticle[];
  /** True for entries that came with the sample data and still need checking against the official text. */
  sample?: boolean;
  createdAt: string;
  createdBy?: ID;
  updatedAt?: string;
}

export interface LawRef {
  id: ID;
  lawId: ID;
  articleId?: ID;
  note?: string;
  by?: ID;
  at: string;
}

/* ---------- documents needed from the client ---------- */

export type DocRequestStatus = "Needed" | "Requested" | "Received" | "Not needed";

export interface DocRequest {
  id: ID;
  parentType: "case" | "contract";
  parentId: ID;
  label: string;
  labelKh?: string;
  /** Who should provide it: the client, the other side, an authority… */
  from?: "Client" | "Other side" | "Authority" | "Firm";
  /** Original, certified copy or copy. */
  form?: "Original" | "Certified copy" | "Copy";
  required: boolean;
  status: DocRequestStatus;
  requestedAt?: string;
  /** When the client was last asked (first request or a reminder). */
  lastAskedAt?: string;
  dueDate?: string;
  receivedAt?: string;
  /** Uploaded document that fulfils it. */
  docId?: ID;
  note?: string;
  createdAt: string;
  createdBy?: ID;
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
  time: TimeEntry[];
  consultations: Consultation[];
  reminders: Reminder[];
  laws: LawText[];
  docRequests: DocRequest[];
}
