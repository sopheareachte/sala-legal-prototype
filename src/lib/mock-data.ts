import { addDays, format, subDays } from "date-fns";
import { sampleLaws } from "./laws-seed";
import type { AuditEntry, DB, Staff } from "./types";
import { accessForRole } from "./permissions";

// Sample data only. Names, IDs, phone numbers and addresses are made up.
// Dates are relative to "today" so the dashboard always looks alive.
const day = (n: number) => format(n >= 0 ? addDays(new Date(), n) : subDays(new Date(), -n), "yyyy-MM-dd");
const at = (n: number, hh = 9, mm = 0) => {
  const dt = n >= 0 ? addDays(new Date(), n) : subDays(new Date(), -n);
  dt.setHours(hh, mm, 0, 0);
  return dt.toISOString();
};

export const DB_VERSION = 8;

export function buildSeed(): DB {
  return {
    version: DB_VERSION,
    firm: {
      name: "Mekong Law Group",
      nameKh: "ក្រុមហ៊ុនមេធាវី មេគង្គ",
      address: "No. 45, Street 240, Sangkat Chey Chumneah, Khan Daun Penh, Phnom Penh",
      email: "office@mekonglaw.com.kh",
      phone: "023 218 456",
      vatTin: "K009-901234567",
      khrRate: 4100,
      setupDone: true,
      invoiceLang: "km",
      docLang: "km-en",
      security: { require2fa: false, sessionHours: 12 },
      defaultHourlyRate: 120,
      // Sample numbers of days. The firm checks them against the procedure codes in Settings.
      deadlineRules: [
        { id: "dr1", label: "Appeal to the Court of Appeal (civil)", labelKh: "ប្ដឹងឧទ្ធរណ៍ (រដ្ឋប្បវេណី)", caseTypes: ["Civil", "Commercial", "Family", "Land & property"], days: 30, count: "calendar" },
        { id: "dr2", label: "Appeal to the Court of Appeal (criminal)", labelKh: "ប្ដឹងឧទ្ធរណ៍ (ព្រហ្មទណ្ឌ)", caseTypes: ["Criminal"], days: 30, count: "calendar" },
        { id: "dr3", label: "Cassation to the Supreme Court", labelKh: "ប្ដឹងសាទុក្ខទៅតុលាការកំពូល", caseTypes: ["Civil", "Commercial", "Criminal", "Family", "Land & property"], days: 30, count: "calendar" },
        { id: "dr4", label: "Objection to an Arbitration Council award", labelKh: "ជំទាស់នឹងសេចក្ដីសម្រេចក្រុមប្រឹក្សាអាជ្ញាកណ្ដាល", caseTypes: ["Labor"], days: 8, count: "calendar" },
      ],
      telegram: { enabled: true, botName: "@MekongLawBot", remindLawyers: true, remindClients: true, overdueAfterDays: 3, overdueRepeatDays: 7 },
    },
    staff: withAccess([
      { id: "s1", name: "Sok Dara", nameKh: "សុខ ដារ៉ា", role: "Managing partner", staffId: "MLG-001", barNo: "BAKC-0732", phone: "012 345 678", email: "dara.sok@mekonglaw.com.kh", status: "Active", joinedAt: "2012-03-01", telegram: "@dara_sok", hourlyRate: 250, languages: ["Khmer", "English", "French"] },
      { id: "s2", name: "Chan Sophea", nameKh: "ចាន់ សុភា", role: "Partner", staffId: "MLG-002", barNo: "BAKC-1145", phone: "017 222 901", email: "sophea.chan@mekonglaw.com.kh", status: "Active", joinedAt: "2014-08-15", telegram: "@sophea_chan", hourlyRate: 200, languages: ["Khmer", "English"] },
      { id: "s3", name: "Keo Ratanak", nameKh: "កែវ រតនៈ", role: "Senior lawyer", staffId: "MLG-005", barNo: "BAKC-1890", phone: "096 410 2233", email: "ratanak.keo@mekonglaw.com.kh", status: "Active", joinedAt: "2017-01-09", telegram: "@ratanak_keo", hourlyRate: 150, languages: ["Khmer", "English", "Chinese"] },
      { id: "s4", name: "Heng Sreymom", nameKh: "ហេង ស្រីមុំ", role: "Lawyer", staffId: "MLG-008", barNo: "BAKC-2416", phone: "010 778 120", email: "sreymom.heng@mekonglaw.com.kh", status: "Active", joinedAt: "2020-06-01", telegram: "@sreymom_h", hourlyRate: 120, languages: ["Khmer", "English"] },
      { id: "s5", name: "Lim Vuthy", nameKh: "លឹម វុទ្ធី", role: "Lawyer", staffId: "MLG-011", barNo: "BAKC-2788", phone: "015 903 554", email: "vuthy.lim@mekonglaw.com.kh", status: "On leave", joinedAt: "2021-11-22", telegram: "@vuthy_lim", hourlyRate: 120, languages: ["Khmer", "English"] },
      { id: "s6", name: "Meas Bopha", nameKh: "មាស បុប្ផា", role: "Trainee lawyer", staffId: "MLG-014", phone: "088 650 4412", email: "bopha.meas@mekonglaw.com.kh", status: "Active", joinedAt: "2025-02-03", telegram: "@bopha_meas", hourlyRate: 60, languages: ["Khmer", "English"] },
      { id: "s7", name: "Pich Sovann", nameKh: "ពេជ្រ សុវណ្ណ", role: "Paralegal", staffId: "MLG-016", phone: "069 214 877", email: "sovann.pich@mekonglaw.com.kh", status: "Active", joinedAt: "2023-04-10", telegram: "@sovann_pich", hourlyRate: 40, languages: ["Khmer"] },
      { id: "s8", name: "Nhem Sokha", nameKh: "ញឹម សុខា", role: "Accountant", staffId: "MLG-018", phone: "092 556 310", email: "accounts@mekonglaw.com.kh", status: "Active", joinedAt: "2019-09-01", telegram: "@sokha_accounts", languages: ["Khmer", "English"] },
      { id: "s9", name: "Ouk Chanthy", nameKh: "អ៊ុក ចន្ធី", role: "Office admin", staffId: "MLG-020", phone: "070 331 908", email: "admin@mekonglaw.com.kh", status: "Active", joinedAt: "2022-01-17", telegram: "@chanthy_mlg", languages: ["Khmer", "English"] },
      { id: "s10", name: "Tan Malis", nameKh: "តាន់ ម៉ាលីស", role: "Legal assistant", staffId: "MLG-022", phone: "081 402 336", email: "malis.tan@mekonglaw.com.kh", status: "Active", joinedAt: day(-2), telegram: "@malis_tan", hourlyRate: 40, languages: ["Khmer", "English"] },
    ]),
    clients: [
      { id: "cl1", kind: "Individual", name: "Seng Pisey", nameKh: "សេង ពិសី", gender: "Female", idType: "National ID", idNumber: "010245781", dob: "1988-04-12", address: "No. 12B, Street 155, Sangkat Toul Tum Poung II, Khan Chamkar Mon, Phnom Penh", phone: "012 889 341", email: "pisey.seng@gmail.com", nationality: "Cambodian", telegram: "@pisey_seng", createdAt: day(-210), tags: ["Repeat client"] },
      { id: "cl2", kind: "Company", name: "Angkor Rice Export Co., Ltd.", idType: "National ID", idNumber: "00012345 (MOC reg.)", dob: "2011-07-01", address: "Phum Prek Leap, Sangkat Prek Leap, Khan Chroy Changvar, Phnom Penh", phone: "023 990 120", email: "legal@angkorrice.com.kh", nationality: "Cambodian", telegram: "012 990 120", createdAt: day(-400), tags: ["Corporate", "Retainer"] },
      { id: "cl3", kind: "Individual", name: "Tep Vannak", nameKh: "ទេព វណ្ណៈ", gender: "Male", idType: "National ID", idNumber: "020118563", dob: "1979-11-30", address: "Phum Wat Bo, Sangkat Sala Kamreuk, Siem Reap City, Siem Reap", phone: "097 455 8120", nationality: "Cambodian", telegram: "097 455 8120", createdAt: day(-95) },
      { id: "cl4", kind: "Individual", name: "Daniel Whitmore", gender: "Male", idType: "Passport", idNumber: "GB 547819203", dob: "1984-02-18", address: "Unit 1203, The Bay Tower, Sangkat Tonle Bassac, Khan Chamkar Mon, Phnom Penh", phone: "077 612 004", email: "d.whitmore@outlook.com", nationality: "British", telegram: "@dwhitmore", createdAt: day(-60), tags: ["Expat"] },
      { id: "cl5", kind: "Individual", name: "Ly Kimheng", nameKh: "លី គីមហេង", gender: "Male", idType: "National ID", idNumber: "010987224", dob: "1992-06-05", address: "No. 88, Street 2004, Sangkat Tuek Thla, Khan Sen Sok, Phnom Penh", phone: "016 230 778", telegram: "016 230 778", createdAt: day(-34), nationality: "Cambodian" },
      { id: "cl6", kind: "Company", name: "Mekong Logistics Co., Ltd.", idType: "National ID", idNumber: "00045981 (MOC reg.)", dob: "2016-03-14", address: "National Road 4, Sangkat Chaom Chau, Khan Pou Senchey, Phnom Penh", phone: "023 881 455", email: "hr@mekonglogistics.com.kh", nationality: "Cambodian", telegram: "@mekonglogistics_hr", createdAt: day(-180), tags: ["Corporate"] },
      { id: "cl7", kind: "Individual", name: "Chea Sreyneang", nameKh: "ជា ស្រីនាង", gender: "Female", idType: "National ID", idNumber: "030556120", dob: "1995-09-21", address: "Phum Kampong Seima, Sangkat Svay Por, Battambang City, Battambang", phone: "089 776 312", createdAt: day(-20), nationality: "Cambodian" },
      { id: "cl8", kind: "Individual", name: "Nguyen Thi Lan", gender: "Female", idType: "Passport", idNumber: "VN C4821930", dob: "1990-01-08", address: "No. 23, Street 63, Sangkat Boeung Keng Kang I, Khan Boeung Keng Kang, Phnom Penh", phone: "078 900 145", email: "lan.nguyen@gmail.com", nationality: "Vietnamese", telegram: "@lan_nguyen", createdAt: day(-12) },
      { id: "cl9", kind: "Individual", name: "Hun Rithy", nameKh: "ហ៊ុន រិទ្ធី", gender: "Male", idType: "National ID", idNumber: "011334509", dob: "1968-12-02", address: "Phum Prek Ho, Sangkat Prek Ho, Ta Khmau City, Kandal", phone: "012 450 096", telegram: "012 450 096", createdAt: day(-7), nationality: "Cambodian" },
      { id: "cl10", kind: "Individual", name: "Sim Bunthoeun", nameKh: "ស៊ឹម ប៊ុនធឿន", gender: "Male", idType: "National ID", idNumber: "040221876", dob: "1975-05-27", address: "Phum 3, Sangkat 4, Preah Sihanouk City, Preah Sihanouk", phone: "011 670 214", telegram: "011 670 214", createdAt: day(-3), nationality: "Cambodian" },
    ],
    cases: [
      { id: "c1", ref: "CV-2026-014", title: "Seng Pisey v. Golden Phoenix Construction", type: "Civil", status: "Hearing scheduled", priority: "High", court: "Phnom Penh Capital Court of First Instance", courtCaseNo: "PPC 1832/2026", judge: "H.E. Judge Ros Piseth", clientId: "cl1", clientRole: "Plaintiff", opposingParty: "Golden Phoenix Construction Co., Ltd.", opposingCounsel: "Bun & Partners", lawyerIds: ["s2", "s4"], summary: "Claim for breach of a house construction contract. The contractor stopped work at 60% completion after receiving 85% of the price, and the house has cracks in the foundation. The client seeks return of USD 38,000 and damages for delay.", claimValue: 52000, claimCurrency: "USD", openedAt: day(-120), conflictCheck: { at: day(-120), by: "s2", result: "clear", matches: 0 } },
      { id: "c2", ref: "CM-2026-006", title: "Angkor Rice Export: unpaid shipment claim", type: "Commercial", status: "Active", priority: "Medium", court: "National Commercial Arbitration Centre (NCAC)", courtCaseNo: "NCAC/ARB/26/011", clientId: "cl2", clientRole: "Applicant", opposingParty: "Delta Grain Trading Pte. Ltd. (Singapore)", lawyerIds: ["s1", "s3"], summary: "Arbitration over 1,200 tonnes of jasmine rice shipped in March and not paid. The buyer says the rice was below grade. The sales contract has an NCAC arbitration clause.", claimValue: 684000, claimCurrency: "USD", openedAt: day(-75), conflictCheck: { at: day(-75), by: "s1", result: "clear", matches: 0 } },
      { id: "c3", ref: "CR-2026-021", title: "Defence of Tep Vannak (breach of trust)", type: "Criminal", status: "Active", priority: "Urgent", court: "Siem Reap Provincial Court of First Instance", courtCaseNo: "SRC-CR 410/2026", judge: "Investigating judge Mao Sokunthea", clientId: "cl3", clientRole: "Accused", opposingParty: "Prosecutor; complainant Angkor Gate Hotel", lawyerIds: ["s3", "s6", "s7"], summary: "Client is charged with breach of trust over hotel cash deposits. Client says the shortfall comes from a booking system error. Collecting system logs and witness statements before the investigating judge's next questioning.", openedAt: day(-41), conflictCheck: { at: day(-41), by: "s3", result: "clear", matches: 0 } },
      { id: "c4", ref: "LB-2026-009", title: "Mekong Logistics: dismissal dispute (12 drivers)", type: "Labor", status: "Active", priority: "Medium", court: "Arbitration Council (labor disputes)", courtCaseNo: "AC 245/26", clientId: "cl6", clientRole: "Respondent", opposingParty: "Drivers' union representatives", lawyerIds: ["s2", "s5"], summary: "Collective dispute after 12 drivers on fixed-duration contracts were not renewed. The union claims the contracts had turned into undetermined-duration contracts. Reviewing contract history and severance.", lawRefs: [{ id: "lr1", lawId: "lw-labour", articleId: "lw-labour-67", note: "Were the renewals past the fixed-duration limit?", by: "s2", at: day(-27) }, { id: "lr2", lawId: "lw-labour", articleId: "lw-labour-severance", note: "Severance owed if the contracts count as undetermined duration", by: "s5", at: day(-20) }], openedAt: day(-28), conflictCheck: { at: day(-28), by: "s2", result: "clear", matches: 0 } },
      { id: "c5", ref: "FM-2026-004", title: "Ly Kimheng: divorce and child custody", type: "Family", status: "Intake", priority: "Medium", court: "Phnom Penh Capital Court of First Instance", clientId: "cl5", clientRole: "Plaintiff", opposingParty: "Spouse", lawyerIds: ["s4"], summary: "Client seeks divorce by mutual consent if possible, joint custody of one child (age 5), and division of a condo in Sen Sok. First meeting held; collecting marriage certificate and title documents.", openedAt: day(-9), conflictCheck: { at: day(-9), by: "s4", result: "clear", matches: 0 } },
      { id: "c6", ref: "LP-2026-012", title: "Hun Rithy: boundary dispute over Kandal rice land", type: "Land & property", status: "Active", priority: "High", court: "Cadastral Commission (land disputes)", clientId: "cl9", clientRole: "Applicant", opposingParty: "Neighbouring landholder (Mr. Prak Sambath)", lawyerIds: ["s1", "s7"], summary: "Neighbour has moved the boundary markers about 4 metres onto the client's titled land. Requesting conciliation at the District Cadastral Commission with the hard title and cadastral map.", lawRefs: [{ id: "lr3", lawId: "lw-land", articleId: "lw-land-disputes", note: "Unregistered parts go to the Cadastral Commission first", by: "s1", at: day(-5) }], claimValue: 120000000, claimCurrency: "KHR", openedAt: day(-6), conflictCheck: { at: day(-6), by: "s1", result: "clear", matches: 0 } },
      { id: "c7", ref: "CV-2026-019", title: "Daniel Whitmore: deposit refund from landlord", type: "Civil", status: "On hold", priority: "Low", court: "Phnom Penh Capital Court of First Instance", clientId: "cl4", clientRole: "Plaintiff", opposingParty: "Landlord (Mrs. Kong Sotheary)", lawyerIds: ["s4"], summary: "Landlord kept a USD 3,600 deposit at the end of a 2-year condo lease. Demand letter sent; waiting 15 days for a reply before filing.", claimValue: 3600, claimCurrency: "USD", openedAt: day(-18), conflictCheck: { at: day(-18), by: "s4", result: "clear", matches: 0 } },
      { id: "c8", ref: "CR-2025-033", title: "Chea Sreyneang: victim of online fraud", type: "Criminal", status: "Closed", priority: "Medium", court: "Battambang Provincial Court of First Instance", courtCaseNo: "BTB-CR 119/2025", clientId: "cl7", clientRole: "Victim", opposingParty: "Prosecutor v. two accused", lawyerIds: ["s3"], summary: "Represented the client as civil party. Both accused convicted; court ordered return of KHR 18,400,000.", claimValue: 18400000, claimCurrency: "KHR", openedAt: day(-300), conflictCheck: { at: day(-300), by: "s3", result: "clear", matches: 0 } },
    ],
    contracts: [
      {
        id: "k1", ref: "CT-2026-031", title: "Shophouse lease, Street 271", type: "Lease", status: "Awaiting signature", clientId: "cl8", lawyerIds: ["s4"], value: 1800, currency: "USD",
        subject: "Two-storey shophouse at No. 17, Street 271, Sangkat Tuek L'ak III, Khan Toul Kork, Phnom Penh. Rent USD 1,800 per month, 3 months' deposit.",
        startDate: day(14), endDate: day(14 + 365 * 3), createdAt: day(-10), templateId: "lease",
        lawRefs: [
          { id: "lr4", lawId: "lw-civil", articleId: "lw-civil-lease-duties", note: "Repairs clause: who pays for the roof and walls", by: "s4", at: day(-6) },
          { id: "lr5", lawId: "lw-civil", articleId: "lw-civil-lease-end", by: "s4", at: day(-2) },
        ],
        versions: [
          { id: "kv1", n: 1, at: at(-10, 10, 5), by: "s4", source: "Our draft", note: "First draft from the lessee's instructions", html: `<h2>ប្រការ ១. ថ្លៃឈ្នួល<br>Article 1. Rent</h2><p>ភតិកៈត្រូវបង់ថ្លៃឈ្នួលចំនួន ២ ០០០ ដុល្លារអាមេរិក ក្នុងមួយខែ នៅថ្ងៃទី ៥ នៃខែនីមួយៗ។<br>The lessee pays rent of USD 2,000 per month by the 5th day of each month.</p><h2>ប្រការ ២. ប្រាក់កក់<br>Article 2. Deposit</h2><p>ភតិកៈត្រូវបង់ប្រាក់កក់ស្មើនឹងថ្លៃឈ្នួល ៦ ខែ។<br>The lessee pays a deposit equal to 6 months' rent.</p><h2>ប្រការ ៣. រយៈពេល<br>Article 3. Term</h2><p>រយៈពេលជួល ៣ ឆ្នាំ។<br>The lease runs for 3 years.</p><h2>ប្រការ ៤. ការជួសជុល<br>Article 4. Repairs</h2><p>ភតិកៈទទួលខុសត្រូវលើការជួសជុលទាំងអស់។<br>The lessee is responsible for all repairs.</p>` },
          { id: "kv2", n: 2, at: at(-6, 16, 40), by: "s4", source: "Other side", note: "Lessor's lawyer lowered rent and deposit, split repairs", html: `<h2>ប្រការ ១. ថ្លៃឈ្នួល<br>Article 1. Rent</h2><p>ភតិកៈត្រូវបង់ថ្លៃឈ្នួលចំនួន ១ ៨០០ ដុល្លារអាមេរិក ក្នុងមួយខែ នៅថ្ងៃទី ៥ នៃខែនីមួយៗ។<br>The lessee pays rent of USD 1,800 per month by the 5th day of each month.</p><h2>ប្រការ ២. ប្រាក់កក់<br>Article 2. Deposit</h2><p>ភតិកៈត្រូវបង់ប្រាក់កក់ស្មើនឹងថ្លៃឈ្នួល ៣ ខែ។<br>The lessee pays a deposit equal to 3 months' rent.</p><h2>ប្រការ ៣. រយៈពេល<br>Article 3. Term</h2><p>រយៈពេលជួល ៣ ឆ្នាំ។<br>The lease runs for 3 years.</p><h2>ប្រការ ៤. ការជួសជុល<br>Article 4. Repairs</h2><p>ភតិកៈទទួលខុសត្រូវលើការជួសជុលតូចៗ។ ភតិបតីទទួលខុសត្រូវលើដំបូល ជញ្ជាំង និងប្រព័ន្ធទឹក។<br>The lessee is responsible for minor repairs. The lessor is responsible for the roof, walls and water system.</p>` },
          { id: "kv3", n: 3, at: at(-2, 9, 15), by: "s6", source: "Our draft", note: "Added a renewal option for the client", html: `<h2>ប្រការ ១. ថ្លៃឈ្នួល<br>Article 1. Rent</h2><p>ភតិកៈត្រូវបង់ថ្លៃឈ្នួលចំនួន ១ ៨០០ ដុល្លារអាមេរិក ក្នុងមួយខែ នៅថ្ងៃទី ៥ នៃខែនីមួយៗ។<br>The lessee pays rent of USD 1,800 per month by the 5th day of each month.</p><h2>ប្រការ ២. ប្រាក់កក់<br>Article 2. Deposit</h2><p>ភតិកៈត្រូវបង់ប្រាក់កក់ស្មើនឹងថ្លៃឈ្នួល ៣ ខែ។<br>The lessee pays a deposit equal to 3 months' rent.</p><h2>ប្រការ ៣. រយៈពេល<br>Article 3. Term</h2><p>រយៈពេលជួល ៣ ឆ្នាំ ហើយអាចបន្តបានម្ដងទៀតរយៈពេល ២ ឆ្នាំ។<br>The lease runs for 3 years and may be renewed once for 2 more years.</p><h2>ប្រការ ៤. ការជួសជុល<br>Article 4. Repairs</h2><p>ភតិកៈទទួលខុសត្រូវលើការជួសជុលតូចៗ។ ភតិបតីទទួលខុសត្រូវលើដំបូល ជញ្ជាំង និងប្រព័ន្ធទឹក។<br>The lessee is responsible for minor repairs. The lessor is responsible for the roof, walls and water system.</p>` },
        ],
        parties: [
          { id: "p1", role: "Lessor", name: "Kong Sotheary", phone: "012 778 344", address: "No. 9, Street 289, Sangkat Boeung Kak II, Khan Toul Kork, Phnom Penh", dob: "1970-03-03", idType: "National ID", idNumber: "010334812" },
          { id: "p2", role: "Lessee", name: "Nguyen Thi Lan", phone: "078 900 145", address: "No. 23, Street 63, Sangkat Boeung Keng Kang I, Khan Boeung Keng Kang, Phnom Penh", dob: "1990-01-08", idType: "Passport", idNumber: "VN C4821930" },
        ],
      },
      {
        id: "k2", ref: "CT-2026-028", title: "Sale of residential land, Sen Sok", type: "Sale", status: "Under review", clientId: "cl5", lawyerIds: ["s2", "s6"], value: 96000, currency: "USD",
        subject: "Plot of 8m × 20m with hard title No. 12020304-0112, Sangkat Tuek Thla, Khan Sen Sok, Phnom Penh.",
        startDate: day(5), createdAt: day(-16), templateId: "sale",
        parties: [
          { id: "p3", role: "Seller", name: "Ly Kimheng", phone: "016 230 778", address: "No. 88, Street 2004, Sangkat Tuek Thla, Khan Sen Sok, Phnom Penh", dob: "1992-06-05", idType: "National ID", idNumber: "010987224" },
          { id: "p4", role: "Buyer", name: "Phan Sokunthea", phone: "093 441 205", address: "Phum Trapeang Chhuk, Sangkat Tuek Thla, Khan Sen Sok, Phnom Penh", dob: "1986-10-14", idType: "National ID", idNumber: "010556901" },
        ],
      },
      {
        id: "k3", ref: "CT-2026-024", title: "Gift of family house to daughter", type: "Gift", status: "Draft", clientId: "cl9", lawyerIds: ["s1"], currency: "USD", value: 0,
        subject: "House and land at Phum Prek Ho, Sangkat Prek Ho, Ta Khmau City, Kandal (soft title).",
        startDate: day(21), createdAt: day(-4), templateId: "gift",
        parties: [
          { id: "p5", role: "Donor", name: "Hun Rithy", phone: "012 450 096", address: "Phum Prek Ho, Sangkat Prek Ho, Ta Khmau City, Kandal", dob: "1968-12-02", idType: "National ID", idNumber: "011334509" },
          { id: "p6", role: "Donee", name: "Hun Sreypich", phone: "081 220 567", address: "Phum Prek Ho, Sangkat Prek Ho, Ta Khmau City, Kandal", dob: "1997-07-19", idType: "National ID", idNumber: "011890245" },
        ],
      },
      {
        id: "k4", ref: "CT-2026-019", title: "Working capital loan to Mekong Logistics", type: "Loan", status: "Signed", clientId: "cl6", lawyerIds: ["s3"], value: 150000, currency: "USD",
        subject: "Loan of USD 150,000 at 9% per year, 24 monthly instalments, secured by two trucks.",
        startDate: day(-45), endDate: day(-45 + 730), createdAt: day(-60), templateId: "loan",
        parties: [
          { id: "p7", role: "Lender", name: "Sim Bunthoeun", phone: "011 670 214", address: "Phum 3, Sangkat 4, Preah Sihanouk City, Preah Sihanouk", dob: "1975-05-27", idType: "National ID", idNumber: "040221876" },
          { id: "p8", role: "Borrower", name: "Mekong Logistics Co., Ltd. (by its director Mr. Chhun Leang)", phone: "023 881 455", address: "National Road 4, Sangkat Chaom Chau, Khan Pou Senchey, Phnom Penh", dob: "2016-03-14", idType: "National ID", idNumber: "00045981 (MOC reg.)" },
        ],
      },
      {
        id: "k5", ref: "CT-2026-033", title: "Annual legal services retainer", type: "Service", status: "Signed", clientId: "cl2", lawyerIds: ["s1"], value: 2500, currency: "USD",
        subject: "Monthly retainer of USD 2,500 for corporate and export compliance advice, up to 20 hours per month.",
        startDate: day(-15), endDate: day(350), createdAt: day(-22), templateId: "service",
        parties: [
          { id: "p9", role: "Service provider", name: "Mekong Law Group", phone: "023 218 456", address: "No. 45, Street 240, Sangkat Chey Chumneah, Khan Daun Penh, Phnom Penh", dob: "2012-03-01", idType: "National ID", idNumber: "BAKC firm reg. 0145" },
          { id: "p10", role: "Customer", name: "Angkor Rice Export Co., Ltd.", phone: "023 990 120", address: "Phum Prek Leap, Sangkat Prek Leap, Khan Chroy Changvar, Phnom Penh", dob: "2011-07-01", idType: "National ID", idNumber: "00012345 (MOC reg.)" },
        ],
      },
      {
        id: "k6", ref: "CT-2025-090", title: "Condo lease, The Bay Tower", type: "Lease", status: "Expired", clientId: "cl4", lawyerIds: ["s4"], value: 1200, currency: "USD",
        subject: "Unit 1203, The Bay Tower, Phnom Penh. Rent USD 1,200 per month, deposit USD 3,600.",
        startDate: day(-760), endDate: day(-30), createdAt: day(-770), templateId: "lease",
        parties: [
          { id: "p11", role: "Lessor", name: "Kong Sotheary", phone: "012 778 344", address: "No. 9, Street 289, Sangkat Boeung Kak II, Khan Toul Kork, Phnom Penh", dob: "1970-03-03", idType: "National ID", idNumber: "010334812" },
          { id: "p12", role: "Lessee", name: "Daniel Whitmore", phone: "077 612 004", address: "Unit 1203, The Bay Tower, Phnom Penh", dob: "1984-02-18", idType: "Passport", idNumber: "GB 547819203" },
        ],
      },
    ],
    tasks: [
      // Case c1
      { id: "t1", parentType: "case", parentId: "c1", title: "Prepare witness list for hearing", status: "in_progress", due: day(2), assigneeId: "s4", priority: "High", createdAt: day(-10) },
      { id: "t2", parentType: "case", parentId: "c1", title: "Get engineer's report on foundation cracks", status: "review", due: day(0), assigneeId: "s7", priority: "High", createdAt: day(-20) },
      { id: "t3", parentType: "case", parentId: "c1", title: "Translate construction contract into English for partner review", status: "done", due: day(-8), assigneeId: "s6", priority: "Medium", createdAt: day(-30) },
      { id: "t4", parentType: "case", parentId: "c1", title: "Draft closing statement", status: "todo", due: day(6), assigneeId: "s2", priority: "Medium", createdAt: day(-2) },
      { id: "t5", parentType: "case", parentId: "c1", title: "Pay court fee receipt to file", status: "done", due: day(-40), assigneeId: "s9", priority: "Low", createdAt: day(-45) },
      // Case c2
      { id: "t6", parentType: "case", parentId: "c2", title: "File statement of claim with NCAC", status: "done", due: day(-30), assigneeId: "s3", priority: "High", createdAt: day(-60) },
      { id: "t7", parentType: "case", parentId: "c2", title: "Collect lab grading certificates from exporter", status: "in_progress", due: day(1), assigneeId: "s3", priority: "High", createdAt: day(-15) },
      { id: "t8", parentType: "case", parentId: "c2", title: "Nominate arbitrator", status: "todo", due: day(4), assigneeId: "s1", priority: "Urgent", createdAt: day(-5) },
      // Case c3
      { id: "t9", parentType: "case", parentId: "c3", title: "Request hotel booking system logs", status: "in_progress", due: day(0), assigneeId: "s6", priority: "Urgent", createdAt: day(-12) },
      { id: "t10", parentType: "case", parentId: "c3", title: "Prepare client for questioning by investigating judge", status: "todo", due: day(3), assigneeId: "s3", priority: "High", createdAt: day(-3) },
      { id: "t11", parentType: "case", parentId: "c3", title: "Apply for release under judicial supervision", status: "review", due: day(-1), assigneeId: "s3", priority: "Urgent", createdAt: day(-9) },
      // Case c4
      { id: "t12", parentType: "case", parentId: "c4", title: "Compile 12 drivers' contract history", status: "in_progress", due: day(2), assigneeId: "s7", priority: "Medium", createdAt: day(-14) },
      { id: "t13", parentType: "case", parentId: "c4", title: "Calculate severance under the Labour Law", status: "todo", due: day(5), assigneeId: "s8", priority: "Medium", createdAt: day(-6) },
      // Case c5
      { id: "t14", parentType: "case", parentId: "c5", title: "Collect marriage certificate and family book", status: "todo", due: day(1), assigneeId: "s4", priority: "Medium", createdAt: day(-8) },
      { id: "t15", parentType: "case", parentId: "c5", title: "Send engagement letter and fee quote", status: "done", due: day(-5), assigneeId: "s4", priority: "Low", createdAt: day(-9) },
      // Case c6
      { id: "t16", parentType: "case", parentId: "c6", title: "Get certified copy of cadastral map", status: "in_progress", due: day(0), assigneeId: "s7", priority: "High", createdAt: day(-5) },
      { id: "t17", parentType: "case", parentId: "c6", title: "Photograph boundary markers with village chief", status: "todo", due: day(2), assigneeId: "s7", priority: "Medium", createdAt: day(-4) },
      // Case c7
      { id: "t18", parentType: "case", parentId: "c7", title: "Follow up on demand letter (15-day deadline)", status: "todo", due: day(-2), assigneeId: "s4", priority: "Medium", createdAt: day(-17) },
      // Contracts
      { id: "t19", parentType: "contract", parentId: "k1", title: "Check landlord's title certificate", status: "done", due: day(-3), assigneeId: "s6", priority: "High", createdAt: day(-9) },
      { id: "t20", parentType: "contract", parentId: "k1", title: "Book signing at notary office", status: "in_progress", due: day(3), assigneeId: "s9", priority: "Medium", createdAt: day(-2) },
      { id: "t21", parentType: "contract", parentId: "k1", title: "Add clause on repairs and fit-out", status: "review", due: day(1), assigneeId: "s4", priority: "Medium", createdAt: day(-5) },
      { id: "t22", parentType: "contract", parentId: "k2", title: "Verify hard title at Khan land office", status: "in_progress", due: day(2), assigneeId: "s7", priority: "High", createdAt: day(-12) },
      { id: "t23", parentType: "contract", parentId: "k2", title: "Calculate 4% transfer tax", status: "todo", due: day(4), assigneeId: "s8", priority: "Medium", createdAt: day(-6) },
      { id: "t24", parentType: "contract", parentId: "k2", title: "Confirm buyer's payment schedule", status: "todo", due: day(0), assigneeId: "s2", priority: "High", createdAt: day(-3) },
      { id: "t25", parentType: "contract", parentId: "k3", title: "Get consent letters from other children", status: "todo", due: day(10), assigneeId: "s1", priority: "Medium", createdAt: day(-3) },
      { id: "t26", parentType: "contract", parentId: "k4", title: "Register truck pledge", status: "done", due: day(-40), assigneeId: "s3", priority: "High", createdAt: day(-55) },
      { id: "t27", parentType: "contract", parentId: "k5", title: "Send monthly time report", status: "todo", due: day(5), assigneeId: "s8", priority: "Low", createdAt: day(-1) },
      // Firm-level
      { id: "t28", title: "Renew Bar Association membership fees", status: "todo", due: day(12), assigneeId: "s9", priority: "Medium", createdAt: day(-2) },
      { id: "t29", title: "Monthly tax return (GDT)", status: "in_progress", due: day(7), assigneeId: "s8", priority: "High", createdAt: day(-4) },
    ],
    events: [
      { id: "e1", parentType: "case", parentId: "c1", title: "Trial hearing: Seng Pisey v. Golden Phoenix", kind: "Hearing", date: day(3), time: "08:30", location: "Phnom Penh Capital Court, Room 2", remind: "1 day before", fromEventId: "e15" },
      { id: "e15", parentType: "case", parentId: "c1", title: "Preparatory hearing: Seng Pisey v. Golden Phoenix", kind: "Hearing", date: day(-25), time: "08:30", location: "Phnom Penh Capital Court, Room 2", remind: "1 day before", outcome: { result: "Adjourned", note: "Defendant asked for time to file an engineer's report. The judge set the trial hearing.", nextEventId: "e1", recordedBy: "s4", recordedAt: at(-25, 11, 30) } },
      { id: "e16", parentType: "case", parentId: "c3", title: "First questioning by investigating judge", kind: "Hearing", date: day(-14), time: "09:00", location: "Siem Reap Provincial Court", remind: "1 day before", outcome: { result: "Heard", note: "Client answered questions on the deposit records. Judge asked for the booking system logs.", nextEventId: "e5", recordedBy: "s3", recordedAt: at(-14, 12, 10) } },
      { id: "e17", parentType: "case", parentId: "c8", title: "Judgment hearing", kind: "Hearing", date: day(-200), time: "08:00", location: "Battambang Provincial Court", remind: "None", outcome: { result: "Decision given", inFavour: "Yes", decisionDate: day(-200), note: "Both accused convicted. Court ordered USD 14,500 compensation to our client.", recordedBy: "s3", recordedAt: at(-200, 13, 0) } },
      { id: "e2", parentType: "case", parentId: "c1", title: "Prep meeting with client", kind: "Meeting", date: day(1), time: "14:00", location: "Office, meeting room A", remind: "1 hour before" },
      { id: "e3", parentType: "case", parentId: "c2", title: "Arbitrator nomination deadline", kind: "Deadline", date: day(4), remind: "3 days before" },
      { id: "e4", parentType: "case", parentId: "c2", title: "Call with Delta Grain's counsel", kind: "Meeting", date: day(0), time: "16:00", location: "Zoom", remind: "1 hour before" },
      { id: "e5", parentType: "case", parentId: "c3", title: "Questioning by investigating judge", kind: "Hearing", date: day(5), time: "09:00", location: "Siem Reap Provincial Court", remind: "1 week before", fromEventId: "e16" },
      { id: "e6", parentType: "case", parentId: "c4", title: "Arbitration Council hearing", kind: "Hearing", date: day(9), time: "08:00", location: "Arbitration Council, Phnom Penh", remind: "3 days before" },
      { id: "e7", parentType: "case", parentId: "c5", title: "Second meeting with client", kind: "Meeting", date: day(0), time: "10:30", location: "Office", remind: "1 hour before" },
      { id: "e8", parentType: "case", parentId: "c6", title: "Conciliation at District Cadastral Commission", kind: "Hearing", date: day(12), time: "09:00", location: "Ta Khmau", remind: "1 day before" },
      { id: "e9", parentType: "case", parentId: "c7", title: "Demand letter deadline", kind: "Deadline", date: day(-2), remind: "1 day before" },
      { id: "e10", parentType: "contract", parentId: "k1", title: "Lease signing at notary", kind: "Signing", date: day(6), time: "15:00", location: "Notary office, Street 51", remind: "1 day before" },
      { id: "e11", parentType: "contract", parentId: "k2", title: "Land office title check", kind: "Meeting", date: day(2), time: "08:00", location: "Khan Sen Sok land office", remind: "1 hour before" },
      { id: "e12", parentType: "contract", parentId: "k4", title: "Loan instalment due", kind: "Reminder", date: day(8), remind: "3 days before" },
      { id: "e13", title: "Partners' weekly meeting", kind: "Meeting", date: day(1), time: "08:00", location: "Office", remind: "None" },
      { id: "e14", parentType: "contract", parentId: "k5", title: "Retainer invoice reminder", kind: "Reminder", date: day(-1), remind: "None" },
    ],
    docs: [
      { id: "d1", parentType: "case", parentId: "c1", name: "Construction contract (signed).pdf", size: 1820400, mime: "application/pdf", category: "Evidence", uploadedAt: day(-118), uploadedBy: "s4" },
      { id: "d2", parentType: "case", parentId: "c1", name: "Foundation crack photos.zip", size: 24800300, mime: "application/zip", category: "Photo", uploadedAt: day(-100), uploadedBy: "s7" },
      { id: "d3", parentType: "case", parentId: "c1", name: "Complaint filed 2026.pdf", size: 640220, mime: "application/pdf", category: "Court filing", uploadedAt: day(-90), uploadedBy: "s2" },
      { id: "d4", parentType: "case", parentId: "c1", name: "Payment receipts to contractor.pdf", size: 912000, mime: "application/pdf", category: "Evidence", uploadedAt: day(-110), uploadedBy: "s4" },
      { id: "d5", parentType: "case", parentId: "c2", name: "Rice sales contract (NCAC clause).pdf", size: 1204000, mime: "application/pdf", category: "Evidence", uploadedAt: day(-70), uploadedBy: "s3" },
      { id: "d6", parentType: "case", parentId: "c2", name: "Bill of lading BL-PNH-2203.pdf", size: 302000, mime: "application/pdf", category: "Evidence", uploadedAt: day(-70), uploadedBy: "s3" },
      { id: "d7", parentType: "case", parentId: "c3", name: "Charge sheet.pdf", size: 210000, mime: "application/pdf", category: "Court filing", uploadedAt: day(-40), uploadedBy: "s3" },
      { id: "d8", parentType: "case", parentId: "c6", name: "Hard title certificate.jpg", size: 2210000, mime: "image/jpeg", category: "Land title", uploadedAt: day(-6), uploadedBy: "s7" },
      { id: "d9", parentType: "contract", parentId: "k1", name: "Lessor national ID copy.jpg", size: 480000, mime: "image/jpeg", category: "ID copy", uploadedAt: day(-9), uploadedBy: "s6" },
      { id: "d10", parentType: "contract", parentId: "k1", name: "Lessee passport copy.jpg", size: 530000, mime: "image/jpeg", category: "ID copy", uploadedAt: day(-9), uploadedBy: "s6" },
      { id: "d11", parentType: "contract", parentId: "k1", name: "Shophouse title (soft title).pdf", size: 1120000, mime: "application/pdf", category: "Land title", uploadedAt: day(-8), uploadedBy: "s6" },
      { id: "d12", parentType: "contract", parentId: "k2", name: "Hard title No. 12020304-0112.pdf", size: 1560000, mime: "application/pdf", category: "Land title", uploadedAt: day(-15), uploadedBy: "s7" },
      { id: "d13", parentType: "contract", parentId: "k4", name: "Loan agreement (signed).pdf", size: 980000, mime: "application/pdf", category: "Signed contract", uploadedAt: day(-44), uploadedBy: "s3" },
      { id: "d14", parentType: "contract", parentId: "k4", name: "Truck registration cards.pdf", size: 740000, mime: "application/pdf", category: "Evidence", uploadedAt: day(-50), uploadedBy: "s3" },
      { id: "d15", parentType: "client", parentId: "cl1", name: "Seng Pisey national ID.jpg", size: 390000, mime: "image/jpeg", category: "ID copy", uploadedAt: day(-210), uploadedBy: "s9" },
      { id: "d16", parentType: "client", parentId: "cl4", name: "Daniel Whitmore passport.jpg", size: 520000, mime: "image/jpeg", category: "ID copy", uploadedAt: day(-60), uploadedBy: "s9" },
    ],
    invoices: [
      { id: "i1", createdBy: "s4", payments: [{ id: "pay1", amount: 3036, date: day(-100), method: "ABA Pay", receiptNumber: "RC-2026-0091", by: "s8" }], number: "INV-2026-0118", parentType: "case", parentId: "c1", clientId: "cl1", billTo: "Seng Pisey", currency: "USD", vat: true, issueDate: day(-110), dueDate: day(-95), status: "Paid", paidAt: day(-100), receiptNumber: "RC-2026-0091", paymentMethod: "ABA Pay", items: [{ id: "li1", description: "Retainer for civil claim (first instance)", qty: 1, rate: 2500 }, { id: "li2", description: "Court filing fee (disbursement)", qty: 1, rate: 260 }] },
      { id: "i2", createdBy: "s4", shares: [{ via: "Email", at: at(-12, 15, 20), by: "s4", to: "Seng Pisey" }], schedule: [{ label: "On sending", percent: 50 }, { label: "After the trial hearing", percent: 50 }], payments: [{ id: "pay2", amount: 1171.5, date: day(-4), method: "ABA Pay", receiptNumber: "RC-2026-0112", by: "s8", deposit: true }], number: "INV-2026-0164", parentType: "case", parentId: "c1", clientId: "cl1", billTo: "Seng Pisey", currency: "USD", vat: true, issueDate: day(-12), dueDate: day(3), status: "Partly paid", items: [{ id: "li3", description: "Hearing preparation (hours)", qty: 14, rate: 120 }, { id: "li4", description: "Engineer's report (disbursement)", qty: 1, rate: 450 }] },
      { id: "i3", createdBy: "s3", schedule: [{ label: "On filing", percent: 50 }, { label: "Before the first hearing", percent: 50 }], payments: [{ id: "pay3", amount: 4235, date: day(-38), method: "Bank transfer", receiptNumber: "RC-2026-0095", by: "s8", deposit: true, note: "50% deposit" }], number: "INV-2026-0151", parentType: "case", parentId: "c2", clientId: "cl2", billTo: "Angkor Rice Export Co., Ltd.", currency: "USD", vat: true, issueDate: day(-40), dueDate: day(-10), status: "Overdue", items: [{ id: "li5", description: "Statement of claim and NCAC filing", qty: 1, rate: 6500 }, { id: "li6", description: "NCAC registration fee (disbursement)", qty: 1, rate: 1200 }] },
      { id: "i4", createdBy: "s3", payments: [{ id: "pay4", amount: 8200000, date: day(-20), method: "KHQR", receiptNumber: "RC-2026-0102", by: "s8" }], number: "INV-2026-0157", parentType: "case", parentId: "c3", clientId: "cl3", billTo: "Tep Vannak", currency: "KHR", vat: false, issueDate: day(-30), dueDate: day(-16), status: "Paid", paidAt: day(-20), receiptNumber: "RC-2026-0102", paymentMethod: "KHQR", items: [{ id: "li7", description: "Criminal defence retainer (investigation stage)", qty: 1, rate: 8200000 }] },
      { id: "i5", createdBy: "s8", approval: { state: "approved", requestedBy: "s8", requestedAt: at(-5, 9, 10), by: "s2", at: at(-5, 11, 40) }, shares: [{ via: "Telegram", at: at(-5, 12, 5), by: "s8", to: "Mekong Logistics Co., Ltd." }], number: "INV-2026-0166", parentType: "case", parentId: "c4", clientId: "cl6", billTo: "Mekong Logistics Co., Ltd.", currency: "USD", vat: true, issueDate: day(-5), dueDate: day(10), status: "Sent", items: [{ id: "li8", description: "Arbitration Council representation (fixed fee)", qty: 1, rate: 4800 }] },
      { id: "i6", createdBy: "s8", approval: { state: "pending", requestedBy: "s8", requestedAt: at(0, 8, 41) }, number: "INV-2026-0167", parentType: "case", parentId: "c6", clientId: "cl9", billTo: "Hun Rithy", currency: "KHR", vat: false, issueDate: day(0), dueDate: day(14), status: "Draft", items: [{ id: "li9", description: "Land dispute conciliation (fixed fee)", qty: 1, rate: 6150000 }, { id: "li10", description: "Certified map copies (disbursement)", qty: 3, rate: 80000 }] },
      { id: "i7", createdBy: "s6", number: "INV-2026-0160", parentType: "contract", parentId: "k1", clientId: "cl8", billTo: "Nguyen Thi Lan", currency: "USD", vat: true, issueDate: day(-8), dueDate: day(7), status: "Sent", items: [{ id: "li11", description: "Lease drafting and title check", qty: 1, rate: 650 }] },
      { id: "i8", createdBy: "s3", payments: [{ id: "pay5", amount: 1980, date: day(-46), method: "Bank transfer", receiptNumber: "RC-2026-0088", by: "s8" }], number: "INV-2026-0149", parentType: "contract", parentId: "k4", clientId: "cl6", billTo: "Mekong Logistics Co., Ltd.", currency: "USD", vat: true, issueDate: day(-58), dueDate: day(-44), status: "Paid", paidAt: day(-46), receiptNumber: "RC-2026-0088", paymentMethod: "Bank transfer", items: [{ id: "li12", description: "Loan agreement and pledge registration", qty: 1, rate: 1800 }] },
      { id: "i9", createdBy: "s1", payments: [{ id: "pay6", amount: 2750, date: day(-6), method: "Bank transfer", receiptNumber: "RC-2026-0110", by: "s8" }], number: "INV-2026-0162", parentType: "contract", parentId: "k5", clientId: "cl2", billTo: "Angkor Rice Export Co., Ltd.", currency: "USD", vat: true, issueDate: day(-14), dueDate: day(1), status: "Paid", paidAt: day(-6), receiptNumber: "RC-2026-0110", paymentMethod: "Bank transfer", items: [{ id: "li13", description: "Monthly legal retainer", qty: 1, rate: 2500 }] },
      { id: "i10", createdBy: "s6", number: "INV-2026-0165", parentType: "contract", parentId: "k2", clientId: "cl5", billTo: "Ly Kimheng", currency: "USD", vat: true, issueDate: day(-3), dueDate: day(11), status: "Draft", items: [{ id: "li14", description: "Land sale contract and transfer (fixed fee)", qty: 1, rate: 1200 }] },
      { id: "i11", createdBy: "s7", approval: { state: "pending", requestedBy: "s7", requestedAt: at(0, 9, 25) }, number: "INV-2026-0168", parentType: "case", parentId: "c3", clientId: "cl3", billTo: "Tep Vannak", currency: "KHR", vat: false, issueDate: day(0), dueDate: day(14), status: "Draft", items: [{ id: "li15", description: "Attendance at questioning by investigating judge", qty: 1, rate: 2400000 }, { id: "li16", description: "Travel to Siem Reap (disbursement)", qty: 1, rate: 320000 }] },
    ],
    drafts: [],
    time: [
      { id: "te1", parentType: "case", parentId: "c1", kind: "Time", staffId: "s4", date: day(-14), description: "Hearing preparation: witness interviews", hours: 6, rate: 120, currency: "USD", billable: true, invoiceId: "i2", createdAt: day(-14) },
      { id: "te2", parentType: "case", parentId: "c1", kind: "Time", staffId: "s4", date: day(-13), description: "Hearing preparation: evidence bundle", hours: 8, rate: 120, currency: "USD", billable: true, invoiceId: "i2", createdAt: day(-13) },
      { id: "te3", parentType: "case", parentId: "c1", kind: "Expense", staffId: "s7", date: day(-15), description: "Engineer's report on foundation cracks", rate: 450, currency: "USD", category: "Expert report", billable: true, invoiceId: "i2", createdAt: day(-15) },
      { id: "te4", parentType: "case", parentId: "c1", kind: "Time", staffId: "s2", date: day(-3), description: "Review of witness list and trial strategy", hours: 2.5, rate: 200, currency: "USD", billable: true, createdAt: day(-3) },
      { id: "te5", parentType: "case", parentId: "c1", kind: "Time", staffId: "s4", date: day(-1), description: "Drafting closing statement", hours: 3, rate: 120, currency: "USD", billable: true, createdAt: day(-1) },
      { id: "te6", parentType: "case", parentId: "c1", kind: "Expense", staffId: "s9", date: day(-2), description: "Certified copies of court file", rate: 35, currency: "USD", category: "Court fee", billable: true, createdAt: day(-2) },
      { id: "te7", parentType: "case", parentId: "c2", kind: "Time", staffId: "s3", date: day(-9), description: "Expert witness on rice grading: briefing call", hours: 1.5, rate: 150, currency: "USD", billable: true, createdAt: day(-9) },
      { id: "te8", parentType: "case", parentId: "c2", kind: "Expense", staffId: "s3", date: day(-8), description: "Translation of grading certificates (Khmer to English)", rate: 180, currency: "USD", category: "Translation", billable: true, createdAt: day(-8) },
      { id: "te9", parentType: "case", parentId: "c3", kind: "Expense", staffId: "s6", date: day(-6), description: "Taxi and guesthouse, Siem Reap", rate: 210000, currency: "KHR", category: "Travel", billable: true, createdAt: day(-6) },
      { id: "te10", parentType: "case", parentId: "c3", kind: "Time", staffId: "s6", date: day(-6), description: "Collecting booking system logs from the hotel", hours: 4, rate: 60, currency: "USD", billable: true, createdAt: day(-6) },
      { id: "te11", parentType: "case", parentId: "c3", kind: "Time", staffId: "s7", date: day(-5), description: "Typing up witness statements", hours: 3, rate: 40, currency: "USD", billable: false, createdAt: day(-5) },
      { id: "te12", parentType: "contract", parentId: "k1", kind: "Time", staffId: "s4", date: day(-6), description: "Reviewing lessor's changes to the lease", hours: 1.5, rate: 120, currency: "USD", billable: true, createdAt: day(-6) },
      { id: "te13", parentType: "contract", parentId: "k5", kind: "Time", staffId: "s1", date: day(-4), description: "Export licence advice", hours: 3, rate: 250, currency: "USD", billable: false, createdAt: day(-4) },
      { id: "te14", parentType: "contract", parentId: "k5", kind: "Time", staffId: "s1", date: day(-2), description: "Review of new customs rules", hours: 2, rate: 250, currency: "USD", billable: false, createdAt: day(-2) },
    ],
    consultations: [
      { id: "q1", name: "Golden Phoenix Construction Co., Ltd.", phone: "023 456 781", channel: "Phone", matter: "Commercial", summary: "Wants advice on a supplier who delivered faulty steel for a housing project.", date: day(1), time: "10:00", lawyerId: "s4", fee: 50, feeCurrency: "USD", status: "Booked", createdAt: day(-1), createdBy: "s9" },
      { id: "q2", name: "Prak Sambath", nameKh: "ប្រាក់ សម្បត្តិ", phone: "012 771 905", channel: "Walk-in", matter: "Land & property", summary: "Asks about registering a boundary for his rice land in Kandal.", opposingParty: "Hun Rithy", date: day(0), time: "14:30", fee: 50, feeCurrency: "USD", status: "New", createdAt: day(0), createdBy: "s9" },
      { id: "q3", name: "Sok Chenda", nameKh: "សុខ ចិន្តា", phone: "015 330 447", telegram: "@chenda_sok", channel: "Telegram", matter: "Labor", summary: "Garment factory supervisor dismissed without severance after 6 years.", opposingParty: "Sunrise Garment Factory", date: day(-2), time: "09:00", lawyerId: "s2", fee: 200000, feeCurrency: "KHR", feePaid: true, status: "Consulted", createdAt: day(-4), createdBy: "s9" },
      { id: "q4", name: "Sim Bunthoeun", nameKh: "ស៊ឹម ប៊ុនធឿន", phone: "011 670 214", channel: "Referral", matter: "Contract", summary: "Wants a loan agreement reviewed and a pledge registered.", date: day(-4), time: "15:00", lawyerId: "s3", fee: 50, feeCurrency: "USD", feePaid: true, status: "Retained", clientId: "cl10", createdAt: day(-6), createdBy: "s9" },
      { id: "q5", name: "Chhim Raksmey", nameKh: "ឈឹម រស្មី", phone: "098 115 230", channel: "Facebook", matter: "Family", summary: "Asked about inheritance of a house without a will.", date: day(-9), time: "11:00", lawyerId: "s4", fee: 50, feeCurrency: "USD", feePaid: true, status: "Declined", declinedReason: "Client chose to settle within the family.", createdAt: day(-10), createdBy: "s9" },
    ],
    laws: sampleLaws(at(-30, 9, 0)),
    docRequests: [
      // LP-2026-012: land boundary dispute (Hun Rithy)
      { id: "dr1", parentType: "case", parentId: "c6", label: "Land title (hard title)", labelKh: "ប្លង់កម្មសិទ្ធិ (ប្លង់រឹង)", from: "Client", form: "Original", required: true, status: "Received", requestedAt: day(-6), lastAskedAt: day(-6), receivedAt: day(-6), docId: "d8", note: "Original checked and handed back; scan kept.", createdAt: day(-6), createdBy: "s7" },
      { id: "dr2", parentType: "case", parentId: "c6", label: "National ID card", labelKh: "អត្តសញ្ញាណប័ណ្ណសញ្ជាតិខ្មែរ", from: "Client", form: "Copy", required: true, status: "Received", requestedAt: day(-6), lastAskedAt: day(-6), receivedAt: day(-5), createdAt: day(-6), createdBy: "s7" },
      { id: "dr3", parentType: "case", parentId: "c6", label: "Family book", labelKh: "សៀវភៅគ្រួសារ", from: "Client", form: "Copy", required: true, status: "Requested", requestedAt: day(-6), lastAskedAt: day(-6), dueDate: day(-1), createdAt: day(-6), createdBy: "s7" },
      { id: "dr4", parentType: "case", parentId: "c6", label: "Sale contract", labelKh: "កិច្ចសន្យាលក់ទិញ", from: "Client", form: "Original", required: true, status: "Requested", requestedAt: day(-6), lastAskedAt: day(-3), dueDate: day(4), note: "The 2009 contract from when the client bought the land.", createdAt: day(-6), createdBy: "s7" },
      { id: "dr5", parentType: "case", parentId: "c6", label: "Commune/sangkat letter", labelKh: "លិខិតបញ្ជាក់ពីឃុំ/សង្កាត់", from: "Authority", form: "Original", required: true, status: "Needed", note: "Prek Ho sangkat confirms the client has held the land without dispute.", createdAt: day(-6), createdBy: "s7" },
      { id: "dr6", parentType: "case", parentId: "c6", label: "Cadastral map of the plot", labelKh: "ផែនទីសុរិយោដីនៃក្បាលដី", from: "Authority", form: "Certified copy", required: false, status: "Needed", createdAt: day(-6), createdBy: "s7" },
      { id: "dr7", parentType: "case", parentId: "c6", label: "Photos of the land and boundary markers", labelKh: "រូបថតដី និងបង្គោលព្រំដី", from: "Client", form: "Copy", required: false, status: "Requested", requestedAt: day(-6), lastAskedAt: day(-6), createdAt: day(-6), createdBy: "s7" },
      // CT-2026-031: shophouse lease (client is the lessee)
      { id: "dr8", parentType: "contract", parentId: "k1", label: "Lessor's national ID card", labelKh: "អត្តសញ្ញាណប័ណ្ណសញ្ជាតិខ្មែររបស់ភតិបតី", from: "Other side", form: "Copy", required: true, status: "Received", requestedAt: day(-10), lastAskedAt: day(-10), receivedAt: day(-9), docId: "d9", createdAt: day(-10), createdBy: "s6" },
      { id: "dr9", parentType: "contract", parentId: "k1", label: "Land title (hard or soft title)", labelKh: "ប្លង់កម្មសិទ្ធិ (ប្លង់រឹង ឬប្លង់ទន់)", from: "Other side", form: "Certified copy", required: true, status: "Received", requestedAt: day(-10), lastAskedAt: day(-10), receivedAt: day(-8), docId: "d11", note: "Soft title, certified by the sangkat.", createdAt: day(-10), createdBy: "s6" },
      { id: "dr10", parentType: "contract", parentId: "k1", label: "Lessor's spouse's letter of consent", labelKh: "លិខិតយល់ព្រមពីសហព័ទ្ធរបស់ភតិបតី", from: "Other side", form: "Original", required: true, status: "Needed", note: "The shophouse is joint property of the lessor and spouse.", createdAt: day(-10), createdBy: "s6" },
      { id: "dr11", parentType: "contract", parentId: "k1", label: "Lessee's passport", labelKh: "លិខិតឆ្លងដែនរបស់ភតិកៈ", from: "Client", form: "Copy", required: true, status: "Received", requestedAt: day(-10), lastAskedAt: day(-10), receivedAt: day(-9), docId: "d10", createdAt: day(-10), createdBy: "s6" },
      { id: "dr12", parentType: "contract", parentId: "k1", label: "Lessee's visa", labelKh: "ទិដ្ឋាការរបស់ភតិកៈ", from: "Client", form: "Copy", required: true, status: "Requested", requestedAt: day(-10), lastAskedAt: day(-4), dueDate: day(-2), note: "Business visa (E class) valid for at least 6 more months.", createdAt: day(-10), createdBy: "s6" },
      { id: "dr13", parentType: "contract", parentId: "k1", label: "Lessee's company registration certificate", labelKh: "វិញ្ញាបនបត្រចុះបញ្ជីពាណិជ្ជកម្មរបស់ភតិកៈ", from: "Client", form: "Copy", required: false, status: "Not needed", note: "The client signs in their own name, not through a company.", createdAt: day(-10), createdBy: "s6" },
      // LB-2026-009: dismissal dispute (client is the employer)
      { id: "dr14", parentType: "case", parentId: "c4", label: "Employment contract", labelKh: "កិច្ចសន្យាការងារ", from: "Client", form: "Copy", required: true, status: "Received", requestedAt: day(-27), lastAskedAt: day(-27), receivedAt: day(-25), note: "All 12 fixed-duration contracts and their renewals.", createdAt: day(-27), createdBy: "s5" },
      { id: "dr15", parentType: "case", parentId: "c4", label: "Payslips", labelKh: "ប័ណ្ណបើកប្រាក់ខែ", from: "Client", form: "Copy", required: true, status: "Requested", requestedAt: day(-20), lastAskedAt: day(-10), note: "Last 12 months for each of the 12 drivers.", createdAt: day(-27), createdBy: "s5" },
      { id: "dr16", parentType: "case", parentId: "c4", label: "Termination letter", labelKh: "លិខិតបញ្ឈប់ការងារ", from: "Client", form: "Copy", required: true, status: "Requested", requestedAt: day(-20), lastAskedAt: day(-20), dueDate: day(3), note: "The letters telling the drivers their contracts would not be renewed.", createdAt: day(-27), createdBy: "s5" },
      { id: "dr17", parentType: "case", parentId: "c4", label: "Internal work rules", labelKh: "បទបញ្ជាផ្ទៃក្នុង", from: "Client", form: "Copy", required: false, status: "Needed", createdAt: day(-27), createdBy: "s5" },
      { id: "dr18", parentType: "case", parentId: "c4", label: "Conciliation report from the labour department", labelKh: "កំណត់ហេតុផ្សះផ្សាពីមន្ទីរការងារ", from: "Authority", form: "Certified copy", required: true, status: "Received", receivedAt: day(-26), createdAt: day(-27), createdBy: "s5" },
      { id: "dr19", parentType: "case", parentId: "c4", label: "Power of attorney", labelKh: "លិខិតប្រគល់សិទ្ធិ", from: "Firm", form: "Original", required: true, status: "Needed", note: "We prepare it; the director signs and stamps it.", createdAt: day(-27), createdBy: "s5" },
      // FM-2026-004: divorce and custody (Ly Kimheng)
      { id: "dr20", parentType: "case", parentId: "c5", label: "National ID card", labelKh: "អត្តសញ្ញាណប័ណ្ណសញ្ជាតិខ្មែរ", from: "Client", form: "Copy", required: true, status: "Received", requestedAt: day(-9), lastAskedAt: day(-9), receivedAt: day(-9), createdAt: day(-9), createdBy: "s4" },
      { id: "dr21", parentType: "case", parentId: "c5", label: "Marriage certificate", labelKh: "សំបុត្រអាពាហ៍ពិពាហ៍", from: "Client", form: "Original", required: true, status: "Requested", requestedAt: day(-9), lastAskedAt: day(-9), dueDate: day(-2), createdAt: day(-9), createdBy: "s4" },
      { id: "dr22", parentType: "case", parentId: "c5", label: "Family book", labelKh: "សៀវភៅគ្រួសារ", from: "Client", form: "Copy", required: true, status: "Requested", requestedAt: day(-9), lastAskedAt: day(-9), dueDate: day(-2), createdAt: day(-9), createdBy: "s4" },
      { id: "dr23", parentType: "case", parentId: "c5", label: "Children's birth certificates", labelKh: "សំបុត្របញ្ជាក់កំណើតកូន", from: "Client", form: "Copy", required: true, status: "Needed", createdAt: day(-9), createdBy: "s4" },
      { id: "dr24", parentType: "case", parentId: "c5", label: "Land title (hard or soft title)", labelKh: "ប្លង់កម្មសិទ្ធិ (ប្លង់រឹង ឬប្លង់ទន់)", from: "Client", form: "Copy", required: false, status: "Needed", note: "Title of the condo in Sen Sok.", createdAt: day(-9), createdBy: "s4" },
    ],
    reminders: [
      { id: "r1", kind: "Payment", toKind: "client", toId: "cl2", toName: "Angkor Rice Export Co., Ltd.", handle: "012 990 120", text: "Mekong Law Group: invoice INV-2026-0151 has USD 4,235.00 left to pay. It was due 7 days ago.", sendAt: at(-3, 9, 0), status: "Sent", sentAt: at(-3, 9, 0), sourceId: "i3", link: "billing" },
      { id: "r2", kind: "Hearing", toKind: "staff", toId: "s3", toName: "Keo Ratanak", handle: "@ratanak_keo", text: "Reminder: questioning by investigating judge, Siem Reap Provincial Court, in 1 week at 09:00 (CR-2026-021).", sendAt: at(-2, 9, 0), status: "Sent", sentAt: at(-2, 9, 0), sourceId: "e5", link: "case-c3" },
      { id: "r3", kind: "Hearing", toKind: "client", toId: "cl3", toName: "Tep Vannak", handle: "097 455 8120", text: "Mekong Law Group: your questioning at Siem Reap Provincial Court is in 1 week at 09:00. Please bring your ID card.", sendAt: at(-2, 9, 0), status: "Sent", sentAt: at(-2, 9, 1), sourceId: "e5", link: "case-c3" },
    ],
    audit: seedAudit(),
    activity: [
      { id: "a1", actorId: "s2", at: at(0, 8, 12), text: "Chan Sophea updated the witness list for CV-2026-014", kind: "task", link: "case-c1" },
      { id: "a2", actorId: "s8", at: at(0, 8, 40), text: "Invoice INV-2026-0167 drafted for Hun Rithy", kind: "billing", link: "case-c6" },
      { id: "a3", actorId: "s7", at: at(-1, 17, 5), text: "Pich Sovann uploaded Hard title certificate.jpg", kind: "document", link: "case-c6" },
      { id: "a4", actorId: "s4", at: at(-1, 15, 30), text: "Lease CT-2026-031 moved to Awaiting signature", kind: "contract", link: "contract-k1" },
      { id: "a5", actorId: "s9", at: at(-2, 11, 0), text: "New client Sim Bunthoeun added", kind: "client", link: "clients" },
      { id: "a6", actorId: "s8", at: at(-3, 9, 20), text: "Receipt RC-2026-0110 issued to Angkor Rice Export", kind: "billing", link: "billing" },
      { id: "a7", actorId: "s1", at: at(-4, 16, 45), text: "Case LP-2026-012 opened for Hun Rithy", kind: "case", link: "case-c6" },
    ],
  };
}

type SeedStaff = Omit<Staff, "access" | "account" | "lastSignIn">;

function withAccess(list: SeedStaff[]): Staff[] {
  return list.map((s, i) => ({
    ...s,
    access: accessForRole(s.role),
    account: s.id === "s10" ? "Invited" : s.status === "Inactive" ? "Disabled" : "Active",
    lastSignIn: s.id === "s10" ? undefined : at(-(i % 3), 8 + i, 5 * i),
    ...(s.id === "s10" ? { invitedAt: at(-2, 10, 15), invitedBy: "s1" } : {}),
  }));
}

/** A few days of sample audit history so the audit trail is not empty. */
function seedAudit(): AuditEntry[] {
  const e = (n: number, hh: number, mm: number, actorId: string, action: AuditEntry["action"], entity: string, label: string, summary: string, extra: Partial<AuditEntry> = {}): AuditEntry => ({
    id: `au-${n}-${hh}-${mm}-${actorId}`,
    at: at(n, hh, mm),
    actorId,
    action,
    entity,
    label,
    summary,
    ...extra,
  });
  return [
    e(0, 9, 25, "s7", "submit", "Invoice", "INV-2026-0168", "Sent invoice for Tep Vannak to Keo Ratanak for approval", { link: "case-c3" }),
    e(0, 9, 24, "s7", "create", "Invoice", "INV-2026-0168", "Drafted invoice for Tep Vannak", { link: "case-c3" }),
    e(0, 8, 41, "s8", "submit", "Invoice", "INV-2026-0167", "Sent invoice for Hun Rithy to the partners for approval", { link: "case-c6" }),
    e(0, 8, 40, "s8", "create", "Invoice", "INV-2026-0167", "Drafted invoice for Hun Rithy", { link: "case-c6" }),
    e(0, 8, 12, "s2", "update", "Task", "Witness list", "Updated a task on CV-2026-014", { link: "case-c1", changes: [{ field: "Status", from: "To do", to: "In progress" }] }),
    e(0, 8, 2, "s2", "sign_in", "Session", "Chan Sophea", "Signed in"),
    e(0, 7, 55, "s8", "sign_in", "Session", "Nhem Sokha", "Signed in"),
    e(-1, 17, 5, "s7", "create", "Document", "Hard title certificate.jpg", "Uploaded a document to LP-2026-012", { link: "case-c6" }),
    e(-1, 15, 30, "s4", "update", "Contract", "CT-2026-031", "Changed contract status", { link: "contract-k1", changes: [{ field: "Status", from: "Under review", to: "Awaiting signature" }] }),
    e(-1, 11, 10, "s9", "denied", "Invoice", "INV-2026-0151", "Tried to delete an invoice without permission"),
    e(-2, 11, 0, "s9", "create", "Client", "Sim Bunthoeun", "Added a client", { link: "clients" }),
    e(-2, 10, 15, "s1", "invite", "Staff", "Tan Malis", "Invited malis.tan@mekonglaw.com.kh as Attorney assistant", { link: "team" }),
    e(-3, 9, 20, "s8", "update", "Invoice", "INV-2026-0149", "Recorded payment and issued receipt RC-2026-0110", { link: "billing", changes: [{ field: "Status", from: "Sent", to: "Paid" }] }),
    e(-4, 16, 45, "s1", "create", "Case", "LP-2026-012", "Opened case for Hun Rithy", { link: "case-c6" }),
    e(-5, 12, 5, "s8", "share", "Invoice", "INV-2026-0166", "Sent INV-2026-0166 to Mekong Logistics Co., Ltd. by Telegram", { link: "billing", changes: [{ field: "Status", from: "Draft", to: "Sent" }] }),
    e(-5, 11, 40, "s2", "approve", "Invoice", "INV-2026-0166", "Approved invoice drafted by Nhem Sokha", { link: "case-c4" }),
    e(-5, 9, 10, "s8", "submit", "Invoice", "INV-2026-0166", "Sent invoice for Mekong Logistics to Chan Sophea for approval", { link: "case-c4" }),
    e(-5, 9, 0, "s1", "settings", "Firm", "Firm settings", "Changed invoice language", { changes: [{ field: "Invoice language", from: "English", to: "Khmer" }] }),
  ];
}
