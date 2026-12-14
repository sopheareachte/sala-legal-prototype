// Documents a matter usually needs, per case type and contract type, and the helpers the
// "Documents needed" checklist uses. Names are bilingual data (English and Khmer), not interface
// text, so they are not in the dictionaries. Sample lists for the prototype: the firm should check
// them against its own practice and the current rules of each ministry and court.
import { differenceInCalendarDays, format, parseISO } from "date-fns";
import type { CaseType, Client, ContractType, DocRequest, Firm, Staff } from "./types";
import { fmtDateEn } from "./format";

export type DocFrom = NonNullable<DocRequest["from"]>;
export type DocForm = NonNullable<DocRequest["form"]>;

export const DOC_FROM: DocFrom[] = ["Client", "Other side", "Authority", "Firm"];
export const DOC_FORMS: DocForm[] = ["Original", "Certified copy", "Copy"];

/** Interface text for who provides a document (t() key). "Copy" alone is a verb elsewhere in the app. */
export const FROM_LABEL: Record<DocFrom, string> = {
  Client: "From the client",
  "Other side": "From the other side",
  Authority: "From an authority",
  Firm: "Prepared by the firm",
};
export const FORM_LABEL: Record<DocForm, string> = {
  Original: "Original",
  "Certified copy": "Certified copy",
  Copy: "Photocopy",
};

/** How the form reads inside the message to the client. */
const FORM_MSG: Record<DocForm, { km: string; en: string }> = {
  Original: { km: "ច្បាប់ដើម", en: "original" },
  "Certified copy": { km: "ច្បាប់ចម្លងមានបញ្ជាក់", en: "certified copy" },
  Copy: { km: "ច្បាប់ថតចម្លង", en: "photocopy" },
};

export interface PresetItem {
  key: string;
  label: string;
  labelKh: string;
  from: DocFrom;
  form: DocForm;
  required: boolean;
}

type Base = Omit<PresetItem, "from" | "form" | "required">;
const item = (b: Base, from: DocFrom, form: DocForm, required = true): PresetItem => ({ ...b, from, form, required });

/* ---------- Catalogue ---------- */
const D = {
  id: { key: "id", label: "National ID card", labelKh: "អត្តសញ្ញាណប័ណ្ណសញ្ជាតិខ្មែរ" },
  passport: { key: "passport", label: "Passport", labelKh: "លិខិតឆ្លងដែន" },
  visa: { key: "visa", label: "Visa", labelKh: "ទិដ្ឋាការ" },
  workPermit: { key: "work-permit", label: "Work permit", labelKh: "ប័ណ្ណការងារ" },
  familyBook: { key: "family-book", label: "Family book", labelKh: "សៀវភៅគ្រួសារ" },
  residenceBook: { key: "residence-book", label: "Residence book", labelKh: "សៀវភៅស្នាក់នៅ" },
  birthCert: { key: "birth-cert", label: "Birth certificate", labelKh: "សំបុត្របញ្ជាក់កំណើត" },
  childBirthCert: { key: "child-birth-cert", label: "Children's birth certificates", labelKh: "សំបុត្របញ្ជាក់កំណើតកូន" },
  marriageCert: { key: "marriage-cert", label: "Marriage certificate", labelKh: "សំបុត្រអាពាហ៍ពិពាហ៍" },
  spouseConsent: { key: "spouse-consent", label: "Spouse's letter of consent", labelKh: "លិខិតយល់ព្រមពីសហព័ទ្ធ" },
  hardTitle: { key: "hard-title", label: "Land title (hard title)", labelKh: "ប្លង់កម្មសិទ្ធិ (ប្លង់រឹង)" },
  softTitle: { key: "soft-title", label: "Land title (soft title)", labelKh: "ប្លង់កម្មសិទ្ធិ (ប្លង់ទន់)" },
  landTitle: { key: "land-title", label: "Land title (hard or soft title)", labelKh: "ប្លង់កម្មសិទ្ធិ (ប្លង់រឹង ឬប្លង់ទន់)" },
  cadastralMap: { key: "cadastral-map", label: "Cadastral map of the plot", labelKh: "ផែនទីសុរិយោដីនៃក្បាលដី" },
  communeLetter: { key: "commune-letter", label: "Commune/sangkat letter", labelKh: "លិខិតបញ្ជាក់ពីឃុំ/សង្កាត់" },
  propertyTax: { key: "property-tax", label: "Property tax receipt", labelKh: "បង្កាន់ដៃបង់ពន្ធលើអចលនទ្រព្យ" },
  transferTax: { key: "transfer-tax", label: "Transfer tax receipt", labelKh: "បង្កាន់ដៃបង់ពន្ធប្រថាប់ត្រា" },
  saleContract: { key: "sale-contract", label: "Sale contract", labelKh: "កិច្ចសន្យាលក់ទិញ" },
  landPhotos: { key: "land-photos", label: "Photos of the land and boundary markers", labelKh: "រូបថតដី និងបង្គោលព្រំដី" },
  companyReg: { key: "company-reg", label: "Company registration certificate", labelKh: "វិញ្ញាបនបត្រចុះបញ្ជីពាណិជ្ជកម្ម" },
  articles: { key: "articles", label: "Articles of incorporation", labelKh: "លក្ខន្តិកៈក្រុមហ៊ុន" },
  boardResolution: { key: "board-resolution", label: "Board resolution", labelKh: "សេចក្ដីសម្រេចរបស់ក្រុមប្រឹក្សាភិបាល" },
  patentTax: { key: "patent-tax", label: "Patent tax certificate", labelKh: "វិញ្ញាបនបត្រពន្ធប៉ាតង់" },
  vatCert: { key: "vat-cert", label: "VAT registration certificate", labelKh: "វិញ្ញាបនបត្រចុះបញ្ជីអាករលើតម្លៃបន្ថែម" },
  directorId: { key: "director-id", label: "Director's ID card or passport", labelKh: "អត្តសញ្ញាណប័ណ្ណ ឬលិខិតឆ្លងដែនរបស់នាយកក្រុមហ៊ុន" },
  poa: { key: "poa", label: "Power of attorney", labelKh: "លិខិតប្រគល់សិទ្ធិ" },
  disputedContract: { key: "disputed-contract", label: "The contract in dispute", labelKh: "កិច្ចសន្យាដែលមានវិវាទ" },
  invoices: { key: "invoices", label: "Invoices and delivery notes", labelKh: "វិក្កយបត្រ និងប័ណ្ណប្រគល់ទំនិញ" },
  paymentProof: { key: "payment-proof", label: "Proof of payment (receipts, bank transfers)", labelKh: "ភស្តុតាងនៃការទូទាត់ (បង្កាន់ដៃ ការផ្ទេរប្រាក់តាមធនាគារ)" },
  correspondence: { key: "correspondence", label: "Letters and messages with the other side", labelKh: "លិខិត និងសារឆ្លើយឆ្លងជាមួយភាគីម្ខាងទៀត" },
  demandLetter: { key: "demand-letter", label: "Demand letter", labelKh: "លិខិតទាមទារ" },
  witnesses: { key: "witnesses", label: "Names and phone numbers of witnesses", labelKh: "ឈ្មោះ និងលេខទូរស័ព្ទសាក្សី" },
  summons: { key: "summons", label: "Court summons or warrant", labelKh: "ដីកាកោះ ឬដីកាបង្គាប់របស់តុលាការ" },
  policeReport: { key: "police-report", label: "Police report", labelKh: "កំណត់ហេតុរបស់សមត្ថកិច្ចនគរបាល" },
  criminalRecord: { key: "criminal-record", label: "Criminal record certificate", labelKh: "ព្រឹត្តិបត្រថ្កោលទោស" },
  medicalCert: { key: "medical-cert", label: "Medical certificate", labelKh: "វិញ្ញាបនបត្រពេទ្យ" },
  employmentContract: { key: "employment-contract", label: "Employment contract", labelKh: "កិច្ចសន្យាការងារ" },
  payslips: { key: "payslips", label: "Payslips", labelKh: "ប័ណ្ណបើកប្រាក់ខែ" },
  terminationLetter: { key: "termination-letter", label: "Termination letter", labelKh: "លិខិតបញ្ឈប់ការងារ" },
  workRules: { key: "work-rules", label: "Internal work rules", labelKh: "បទបញ្ជាផ្ទៃក្នុង" },
  nssfCard: { key: "nssf-card", label: "NSSF card", labelKh: "ប័ណ្ណ ប.ស.ស." },
  attendance: { key: "attendance", label: "Attendance records", labelKh: "បញ្ជីវត្តមាន" },
  conciliation: { key: "conciliation", label: "Conciliation report from the labour department", labelKh: "កំណត់ហេតុផ្សះផ្សាពីមន្ទីរការងារ" },
  incomeProof: { key: "income-proof", label: "Proof of income", labelKh: "ភស្តុតាងនៃប្រាក់ចំណូល" },
  decision: { key: "decision", label: "The administrative decision being challenged", labelKh: "សេចក្ដីសម្រេចរដ្ឋបាលដែលត្រូវតវ៉ា" },
  complaintLetter: { key: "complaint-letter", label: "Complaint letter already filed", labelKh: "លិខិតតវ៉ាដែលបានដាក់រួច" },
  licence: { key: "licence", label: "Licence or permit", labelKh: "អាជ្ញាប័ណ្ណ ឬលិខិតអនុញ្ញាត" },
  vehicleCard: { key: "vehicle-card", label: "Vehicle registration card", labelKh: "ប័ណ្ណសម្គាល់យានយន្ត" },
  collateral: { key: "collateral", label: "Collateral documents (title or vehicle card)", labelKh: "ឯកសារទ្រព្យធានា (ប្លង់ ឬប័ណ្ណសម្គាល់យានយន្ត)" },
  repaymentPlan: { key: "repayment-plan", label: "Repayment schedule", labelKh: "តារាងសងប្រាក់" },
  scopeOfWork: { key: "scope-of-work", label: "Scope of work and price quote", labelKh: "ទំហំការងារ និងសម្រង់តម្លៃ" },
  cv: { key: "cv", label: "CV", labelKh: "ប្រវត្តិរូបសង្ខេប" },
  photos4x6: { key: "photos", label: "Photos (4×6)", labelKh: "រូបថត (4×6)" },
  agentId: { key: "agent-id", label: "ID card of the person receiving the power", labelKh: "អត្តសញ្ញាណប័ណ្ណរបស់អ្នកទទួលសិទ្ធិ" },
  matterDocs: { key: "matter-docs", label: "Documents for the matter the power covers", labelKh: "ឯកសារពាក់ព័ន្ធនឹងកិច្ចការដែលប្រគល់សិទ្ធិ" },
} satisfies Record<string, Base>;

// Short-hands for "the lessor's…", "the buyer's…" items.
const of = (b: Base, key: string, en: string, kh: string): Base => ({ key: `${b.key}-${key}`, label: `${en}'s ${b.label.charAt(0).toLowerCase()}${b.label.slice(1)}`, labelKh: `${b.labelKh}${kh}` });

export const CASE_PRESETS: Record<CaseType, PresetItem[]> = {
  Civil: [
    item(D.id, "Client", "Copy"),
    item(D.familyBook, "Client", "Copy", false),
    item(D.disputedContract, "Client", "Original"),
    item(D.paymentProof, "Client", "Copy"),
    item(D.correspondence, "Client", "Copy"),
    item(D.demandLetter, "Firm", "Original", false),
    item(D.witnesses, "Client", "Copy", false),
    item(D.poa, "Firm", "Original"),
  ],
  Criminal: [
    item(D.id, "Client", "Copy"),
    item(D.familyBook, "Client", "Copy"),
    item(D.summons, "Client", "Original"),
    item(D.policeReport, "Authority", "Certified copy", false),
    item(D.witnesses, "Client", "Copy", false),
    item(D.medicalCert, "Client", "Original", false),
    item(D.criminalRecord, "Authority", "Original", false),
    item(D.poa, "Firm", "Original"),
  ],
  Commercial: [
    item(D.companyReg, "Client", "Copy"),
    item(D.articles, "Client", "Copy"),
    item(D.directorId, "Client", "Copy"),
    item(D.boardResolution, "Client", "Original", false),
    item(D.disputedContract, "Client", "Original"),
    item(D.invoices, "Client", "Copy"),
    item(D.paymentProof, "Client", "Copy"),
    item(D.correspondence, "Client", "Copy"),
    item(D.poa, "Firm", "Original"),
  ],
  Labor: [
    item(D.employmentContract, "Client", "Copy"),
    item(D.payslips, "Client", "Copy"),
    item(D.terminationLetter, "Client", "Copy"),
    item(D.workRules, "Client", "Copy", false),
    item(D.attendance, "Client", "Copy", false),
    item(D.nssfCard, "Client", "Copy", false),
    item(D.conciliation, "Authority", "Certified copy"),
    item(D.companyReg, "Client", "Copy", false),
    item(D.poa, "Firm", "Original"),
  ],
  Family: [
    item(D.id, "Client", "Copy"),
    item(D.familyBook, "Client", "Copy"),
    item(D.residenceBook, "Client", "Copy", false),
    item(D.marriageCert, "Client", "Original"),
    item(D.childBirthCert, "Client", "Copy"),
    item(D.landTitle, "Client", "Copy", false),
    item(D.incomeProof, "Client", "Copy", false),
    item(D.poa, "Firm", "Original", false),
  ],
  "Land & property": [
    item(D.id, "Client", "Copy"),
    item(D.familyBook, "Client", "Copy"),
    item(D.hardTitle, "Client", "Original"),
    item(D.saleContract, "Client", "Original"),
    item(D.communeLetter, "Authority", "Original"),
    item(D.cadastralMap, "Authority", "Certified copy", false),
    item(D.propertyTax, "Client", "Copy", false),
    item(D.landPhotos, "Client", "Copy", false),
    item(D.poa, "Firm", "Original"),
  ],
  Administrative: [
    item(D.id, "Client", "Copy"),
    item(D.decision, "Client", "Original"),
    item(D.complaintLetter, "Client", "Copy", false),
    item(D.licence, "Client", "Copy", false),
    item(D.correspondence, "Client", "Copy", false),
    item(D.poa, "Firm", "Original"),
  ],
};

export const CONTRACT_PRESETS: Record<ContractType, PresetItem[]> = {
  Lease: [
    item(of(D.id, "lessor", "Lessor", "របស់ភតិបតី"), "Other side", "Copy"),
    item(of(D.familyBook, "lessor", "Lessor", "របស់ភតិបតី"), "Other side", "Copy", false),
    item(D.landTitle, "Other side", "Certified copy"),
    item(of(D.spouseConsent, "lessor", "Lessor", "របស់ភតិបតី"), "Other side", "Original", false),
    item(of(D.passport, "lessee", "Lessee", "របស់ភតិកៈ"), "Client", "Copy"),
    item(of(D.visa, "lessee", "Lessee", "របស់ភតិកៈ"), "Client", "Copy"),
    item(of(D.companyReg, "lessee", "Lessee", "របស់ភតិកៈ"), "Client", "Copy", false),
  ],
  Sale: [
    item(of(D.id, "seller", "Seller", "របស់អ្នកលក់"), "Client", "Copy"),
    item(of(D.familyBook, "seller", "Seller", "របស់អ្នកលក់"), "Client", "Copy"),
    item(of(D.marriageCert, "seller", "Seller", "របស់អ្នកលក់"), "Client", "Copy", false),
    item(of(D.spouseConsent, "seller", "Seller", "របស់អ្នកលក់"), "Client", "Original", false),
    item(D.hardTitle, "Client", "Original"),
    item(D.communeLetter, "Authority", "Original"),
    item(D.propertyTax, "Client", "Copy", false),
    item(of(D.id, "buyer", "Buyer", "របស់អ្នកទិញ"), "Other side", "Copy"),
    item(of(D.familyBook, "buyer", "Buyer", "របស់អ្នកទិញ"), "Other side", "Copy", false),
    item(D.transferTax, "Other side", "Original", false),
  ],
  Gift: [
    item(of(D.id, "donor", "Donor", "របស់អ្នកឲ្យ"), "Client", "Copy"),
    item(of(D.id, "donee", "Donee", "របស់អ្នកទទួល"), "Other side", "Copy"),
    item(D.familyBook, "Client", "Copy"),
    item(of(D.birthCert, "donee", "Donee", "របស់អ្នកទទួល"), "Other side", "Copy", false),
    item(D.landTitle, "Client", "Original"),
    item(of(D.spouseConsent, "donor", "Donor", "របស់អ្នកឲ្យ"), "Client", "Original", false),
    item(D.communeLetter, "Authority", "Original", false),
  ],
  Loan: [
    item(of(D.id, "lender", "Lender", "របស់អ្នកឲ្យខ្ចី"), "Client", "Copy"),
    item(of(D.id, "borrower", "Borrower", "របស់អ្នកខ្ចី"), "Other side", "Copy"),
    item(D.companyReg, "Other side", "Copy", false),
    item(D.boardResolution, "Other side", "Original", false),
    item(D.collateral, "Other side", "Original"),
    item(D.repaymentPlan, "Firm", "Original", false),
  ],
  Service: [
    item(D.companyReg, "Client", "Copy"),
    item(D.patentTax, "Client", "Copy"),
    item(D.vatCert, "Client", "Copy", false),
    item(D.directorId, "Client", "Copy"),
    item(D.boardResolution, "Client", "Original", false),
    item(D.scopeOfWork, "Client", "Copy", false),
  ],
  Employment: [
    item(of(D.id, "employee", "Employee", "របស់និយោជិត"), "Other side", "Copy"),
    item(of(D.passport, "employee", "Employee", "របស់និយោជិត"), "Other side", "Copy", false),
    item(D.workPermit, "Other side", "Copy", false),
    item(D.cv, "Other side", "Copy", false),
    item(D.photos4x6, "Other side", "Original", false),
    item(D.medicalCert, "Other side", "Original", false),
    item(of(D.companyReg, "employer", "Employer", "របស់និយោជក"), "Client", "Copy"),
    item(D.workRules, "Client", "Copy", false),
  ],
  "Power of attorney": [
    item(of(D.id, "principal", "Principal", "របស់អ្នកប្រគល់សិទ្ធិ"), "Client", "Copy"),
    item(D.familyBook, "Client", "Copy", false),
    item(D.agentId, "Client", "Copy"),
    item(D.matterDocs, "Client", "Copy"),
    item(D.communeLetter, "Authority", "Original", false),
  ],
};

export function presetFor(parentType: "case" | "contract", type?: string): PresetItem[] {
  if (!type) return [];
  return parentType === "case" ? (CASE_PRESETS[type as CaseType] ?? []) : (CONTRACT_PRESETS[type as ContractType] ?? []);
}

const norm = (s: string) => s.trim().toLowerCase();
/** True when the checklist already has an item with this name. */
export function hasItem(list: DocRequest[], p: Pick<PresetItem, "label" | "labelKh">) {
  return list.some((r) => norm(r.label) === norm(p.label) || (!!r.labelKh && norm(r.labelKh) === norm(p.labelKh)));
}

/** Category for a file uploaded straight from a checklist row (DOC_CATEGORIES). */
export function docCategoryFor(label: string, parentType: "case" | "contract") {
  const l = label.toLowerCase();
  if (/\b(id|passport|visa|family book|residence book|birth|marriage|work permit)\b/.test(l)) return "ID copy";
  if (/title|cadastral|map/.test(l)) return "Land title";
  if (/photo/.test(l)) return "Photo";
  return parentType === "case" ? "Evidence" : "Other";
}

/** Days since the client was last asked, or undefined if never. */
export function daysSinceAsked(r: DocRequest) {
  const at = r.lastAskedAt ?? r.requestedAt;
  return at ? differenceInCalendarDays(new Date(), parseISO(at)) : undefined;
}

/** A request is late when its due date has passed, or (with no due date) a week after it was last asked. */
export const REMIND_AFTER_DAYS = 7;
export function isLate(r: DocRequest) {
  if (r.status !== "Requested") return false;
  if (r.dueDate) return differenceInCalendarDays(parseISO(r.dueDate), new Date()) < 0;
  const n = daysSinceAsked(r);
  return n !== undefined && n >= REMIND_AFTER_DAYS;
}

export const isOpen = (r: DocRequest) => r.status === "Needed" || r.status === "Requested";

/* ---------- Message to the client ---------- */

const kmDate = (iso?: string) => (iso ? format(parseISO(iso), "dd/MM/yyyy") : "");

/**
 * Short, polite bilingual message (Khmer first, then English) listing the documents still needed.
 * This is content sent to the client, so it does not follow the interface language.
 */
export function buildRequestMessage(opts: {
  items: DocRequest[];
  firm: Firm;
  sender?: Staff;
  client?: Client;
  matterRef: string;
  matterTitle: string;
  reminder?: boolean;
  /** Case or contract, for the Khmer wording. */
  kind?: "case" | "contract";
}) {
  const { items, firm, sender, client, matterRef, matterTitle, reminder, kind = "case" } = opts;
  const matterKm = kind === "contract" ? "កិច្ចសន្យា" : "សំណុំរឿង";
  const nameKm = client ? client.nameKh || client.name : "";
  const nameEn = client?.name ?? "";
  const firmKm = firm.nameKh || firm.name;
  const senderKm = sender ? sender.nameKh || sender.name : "";
  const senderEn = sender?.name ?? "";

  const linesKm = items.map((r, i) => {
    const bits = [r.form ? FORM_MSG[r.form].km : "", r.dueDate ? `សូមផ្ដល់ឲ្យត្រឹមថ្ងៃទី ${kmDate(r.dueDate)}` : ""].filter(Boolean);
    return `${i + 1}. ${r.labelKh || r.label}${bits.length ? ` (${bits.join(" ")})` : ""}`;
  });
  const linesEn = items.map((r, i) => {
    const bits = [r.form ? FORM_MSG[r.form].en : "", r.dueDate ? `by ${fmtDateEn(r.dueDate)}` : ""].filter(Boolean);
    return `${i + 1}. ${r.label}${bits.length ? ` (${bits.join(", ")})` : ""}`;
  });
  const hasOriginal = items.some((r) => r.form === "Original" || r.form === "Certified copy");

  const km = [
    `ជម្រាបសួរ ${nameKm}`.trim(),
    "",
    reminder
      ? `${firmKm} សូមរំលឹកដោយគោរពថា សម្រាប់${matterKm} ${matterRef} (${matterTitle}) យើងខ្ញុំនៅរង់ចាំឯកសារខាងក្រោម៖`
      : `ដើម្បីបន្តការងារលើ${matterKm} ${matterRef} (${matterTitle}) សូមលោកអ្នកមេត្តាផ្ដល់ឯកសារខាងក្រោមជូន ${firmKm}៖`,
    ...linesKm,
    "",
    hasOriginal
      ? "ច្បាប់ដើម សូមយកមកការិយាល័យ ដើម្បីឲ្យយើងខ្ញុំពិនិត្យ និងប្រគល់ជូនវិញ។ ច្បាប់ចម្លង អាចផ្ញើរូបថតច្បាស់ៗតាម Telegram ឬអ៊ីមែលបាន។"
      : "លោកអ្នកអាចផ្ញើរូបថតច្បាស់ៗតាម Telegram ឬអ៊ីមែល ឬយកមកការិយាល័យបាន។",
    `បើមានចម្ងល់ សូមទាក់ទង ${firm.phone}។`,
    "",
    "សូមអរគុណ",
    ...(senderKm ? [senderKm] : []),
    firmKm,
  ];
  const en = [
    `Dear ${nameEn},`.replace(" ,", ","),
    "",
    reminder
      ? `A kind reminder that for ${matterRef} (${matterTitle}) we are still waiting for these documents:`
      : `To move ahead with ${matterRef} (${matterTitle}), could you please send us these documents:`,
    ...linesEn,
    "",
    hasOriginal
      ? "Please bring originals to our office; we will check them and hand them back. For copies, a clear photo by Telegram or email is fine."
      : "A clear photo by Telegram or email is fine, or you can bring them to our office.",
    `If you have any questions, please call ${firm.phone}.`,
    "",
    "Thank you,",
    ...(senderEn ? [senderEn] : []),
    firm.name,
  ];
  return [...km, "", "———", "", ...en].filter((l, i, a) => !(l === "" && a[i - 1] === "")).join("\n").trim();
}

/** Subject line for the email (Khmer, then English). */
export function requestSubject(matterRef: string, reminder?: boolean) {
  return reminder
    ? `រំលឹក៖ ឯកសារដែលត្រូវការ ${matterRef} / Reminder: documents needed for ${matterRef}`
    : `ឯកសារដែលត្រូវការ ${matterRef} / Documents needed for ${matterRef}`;
}
