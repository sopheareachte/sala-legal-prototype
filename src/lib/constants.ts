import type { CaseStatus, CaseType, ContractStatus, ContractType, EventKind, Priority, StaffRole, TaskStatus } from "./types";

// Khmer labels are shown as secondary text; they should be checked by a native speaker before real use.
export const CASE_TYPES: { value: CaseType; kh: string; prefix: string }[] = [
  { value: "Civil", kh: "រដ្ឋប្បវេណី", prefix: "CV" },
  { value: "Criminal", kh: "ព្រហ្មទណ្ឌ", prefix: "CR" },
  { value: "Commercial", kh: "ពាណិជ្ជកម្ម", prefix: "CM" },
  { value: "Labor", kh: "ការងារ", prefix: "LB" },
  { value: "Family", kh: "គ្រួសារ", prefix: "FM" },
  { value: "Land & property", kh: "ដីធ្លី", prefix: "LP" },
  { value: "Administrative", kh: "រដ្ឋបាល", prefix: "AD" },
];

export const CASE_STATUSES: CaseStatus[] = ["Intake", "Active", "Hearing scheduled", "On hold", "Closed"];

export const COURTS: { name: string; kh: string; city: string }[] = [
  { name: "Phnom Penh Capital Court of First Instance", kh: "សាលាដំបូងរាជធានីភ្នំពេញ", city: "Phnom Penh" },
  { name: "Kandal Provincial Court of First Instance", kh: "សាលាដំបូងខេត្តកណ្ដាល", city: "Ta Khmau" },
  { name: "Siem Reap Provincial Court of First Instance", kh: "សាលាដំបូងខេត្តសៀមរាប", city: "Siem Reap" },
  { name: "Battambang Provincial Court of First Instance", kh: "សាលាដំបូងខេត្តបាត់ដំបង", city: "Battambang" },
  { name: "Preah Sihanouk Provincial Court of First Instance", kh: "សាលាដំបូងខេត្តព្រះសីហនុ", city: "Sihanoukville" },
  { name: "Kampong Cham Provincial Court of First Instance", kh: "សាលាដំបូងខេត្តកំពង់ចាម", city: "Kampong Cham" },
  { name: "Court of Appeal", kh: "សាលាឧទ្ធរណ៍", city: "Phnom Penh" },
  { name: "Supreme Court", kh: "តុលាការកំពូល", city: "Phnom Penh" },
  { name: "Arbitration Council (labor disputes)", kh: "ក្រុមប្រឹក្សាអាជ្ញាកណ្ដាល", city: "Phnom Penh" },
  { name: "National Commercial Arbitration Centre (NCAC)", kh: "មជ្ឈមណ្ឌលអាជ្ញាកណ្ដាលពាណិជ្ជកម្មជាតិ", city: "Phnom Penh" },
  { name: "Cadastral Commission (land disputes)", kh: "គណៈកម្មការសុរិយោដី", city: "Phnom Penh" },
];

export const CONTRACT_TYPES: { value: ContractType; kh: string; prefix: string; roles: [string, string]; blurb: string }[] = [
  { value: "Lease", kh: "កិច្ចសន្យាជួល", prefix: "LS", roles: ["Lessor", "Lessee"], blurb: "Rent a house, shophouse, condo or land" },
  { value: "Sale", kh: "កិច្ចសន្យាលក់", prefix: "SL", roles: ["Seller", "Buyer"], blurb: "Sell property, a vehicle or goods" },
  { value: "Gift", kh: "កិច្ចសន្យាអំណោយ", prefix: "GF", roles: ["Donor", "Donee"], blurb: "Give property to family or others" },
  { value: "Loan", kh: "កិច្ចសន្យាខ្ចី", prefix: "LN", roles: ["Lender", "Borrower"], blurb: "Lend or borrow money or an item" },
  { value: "Service", kh: "កិច្ចសន្យាសេវាកម្ម", prefix: "SV", roles: ["Service provider", "Customer"], blurb: "Hire a company or person for work" },
  { value: "Employment", kh: "កិច្ចសន្យាការងារ", prefix: "EM", roles: ["Employer", "Employee"], blurb: "Fixed or undetermined duration job" },
  { value: "Power of attorney", kh: "លិខិតប្រគល់សិទ្ធិ", prefix: "PA", roles: ["Principal", "Attorney-in-fact"], blurb: "Let someone act on another's behalf" },
];

export const CONTRACT_STATUSES: ContractStatus[] = ["Draft", "Under review", "Awaiting signature", "Signed", "Expired"];

export const STAFF_ROLES: StaffRole[] = [
  "Managing partner",
  "Partner",
  "Senior lawyer",
  "Lawyer",
  "Trainee lawyer",
  "Paralegal",
  "Legal assistant",
  "Accountant",
  "Office admin",
];

export const TASK_COLUMNS: { id: TaskStatus; title: string }[] = [
  { id: "todo", title: "To do" },
  { id: "in_progress", title: "In progress" },
  { id: "review", title: "Review" },
  { id: "done", title: "Done" },
];

export const PRIORITIES: Priority[] = ["Low", "Medium", "High", "Urgent"];
export const EVENT_KINDS: EventKind[] = ["Hearing", "Meeting", "Deadline", "Reminder", "Signing"];

export const DOC_CATEGORIES = [
  "ID copy",
  "Evidence",
  "Court filing",
  "Court decision",
  "Correspondence",
  "Contract draft",
  "Signed contract",
  "Land title",
  "Photo",
  "Other",
];

export const VAT_RATE = 0.1; // Cambodia VAT 10%
