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
}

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
  value?: number;
  currency: Currency;
  subject: string; // what the contract is about (property, item, amount…)
  startDate: string;
  endDate?: string;
  body?: string; // HTML of the contract text (editor)
  templateId?: string;
  createdAt: string;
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
  text: string;
  kind: "case" | "contract" | "billing" | "task" | "client" | "team" | "document";
  link?: string; // hash route, e.g. "case-c1"
}

export interface DB {
  version: number;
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
