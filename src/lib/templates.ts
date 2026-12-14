import type { Client, Contract, Firm, LegalCase, Staff } from "./types";
import { buddhistEra, fmtDateEn, khmerDate, khNum, money } from "./format";

// SAMPLE TEMPLATES — placeholder text for the prototype only. Not legal advice;
// a Cambodian lawyer must write the real templates.
//
// Layout follows common Cambodian practice:
// - National header centred at the top (Kingdom of Cambodia / Nation Religion King and the ornament),
//   set in Moul; body text in Siemreap.
// - Khmer first, English underneath.
// - Contracts: each party introduced with name, sex, date of birth, nationality, ID and address,
//   "hereinafter Party A / Party B"; articles numbered ប្រការ១៖ with clauses ១.១, ១.២ in Khmer numerals;
//   a final article on copies and language; place and date (lunar and solar) on the right;
//   right thumbprints of both parties and witnesses; then the lawyer's certification
//   ("Seen and certified") with the lawyer's signature and seal.
// - Letters to a court or another party: "Respectfully to", "Subject", "Reference",
//   then the date and the signature at the bottom right.

export interface LegalTemplate {
  id: string;
  name: string;
  kh?: string;
  scope: "case" | "contract";
  contractType?: string;
  description: string;
  html: string;
}

/** National header. h4 is styled with the Moul typeface (see .doc-prose h4). */
export const NATIONAL_HEADER = `<h4 style="text-align: center">ព្រះរាជាណាចក្រកម្ពុជា<br>ជាតិ សាសនា ព្រះមហាក្សត្រ</h4>
<p style="text-align: center"><strong>KINGDOM OF CAMBODIA</strong><br><strong>NATION RELIGION KING</strong><br>✵✵✵</p>`;

/** Firm block on the left under the header, with the document number. */
const firmBlock = (refKey: string) => `<p>{{firm.names}}<br>លេខ / No.: {{${refKey}}}</p>`;

const title = (kh: string, en: string) => `<h1>${kh}<br>${en}</h1>`;

/** Place and date at the bottom right: lunar line, then the solar date in Khmer and English. */
const dateBlock = (made = false) =>
  `<p style="text-align: right">{{lunarKh}}<br>${made ? "ធ្វើនៅ" : ""}រាជធានីភ្នំពេញ, {{todayKh}}<br>${made ? "Made in " : ""}Phnom Penh, {{today}}</p>`;

/** One signature cell: role, thumbprint or signature label, space, then the name. */
const signCell = (kh: string, en: string, name: string, thumb = true) =>
  `<td><p style="text-align: center"><strong>${thumb ? "ស្នាមមេដៃស្ដាំ " : "ហត្ថលេខា "}${kh}</strong><br>${thumb ? "Right thumbprint, " : "Signature, "}${en}<br><br><br><br>${name}</p></td>`;

const witnessRow = `<tr><td><p style="text-align: center"><strong>ស្នាមមេដៃស្ដាំសាក្សី</strong><br>Witness's right thumbprint<br><br><br><br>ឈ្មោះ / Name: ...................</p></td><td><p style="text-align: center"><strong>ស្នាមមេដៃស្ដាំសាក្សី</strong><br>Witness's right thumbprint<br><br><br><br>ឈ្មោះ / Name: ...................</p></td></tr>`;

/** Signature table. Party B is on the left and Party A on the right, as on most Khmer contracts. */
const signatures = (
  b: { kh: string; en: string; name: string },
  a: { kh: string; en: string; name: string },
  opts: { thumb?: boolean; witnesses?: boolean } = {}
) => {
  const thumb = opts.thumb ?? true;
  return `<table><tbody><tr>${signCell(b.kh, b.en, b.name, thumb)}${signCell(a.kh, a.en, a.name, thumb)}</tr>${opts.witnesses ? witnessRow : ""}</tbody></table>`;
};

/** The lawyer's certification after the parties' thumbprints, with signature and seal. */
const LAWYER_CERT = `<p style="text-align: center"><strong>បានឃើញ និងបញ្ជាក់</strong><br><strong>SEEN AND CERTIFIED</strong></p>
<p>ខ្ញុំបាទ/នាងខ្ញុំ មេធាវី {{lawyer.name}} សមាជិកគណៈមេធាវីនៃព្រះរាជាណាចក្រកម្ពុជា អាជ្ញាប័ណ្ណលេខ {{lawyer.barNo}} នៃ {{firm.name}} សូមបញ្ជាក់ថា ភាគីទាំងពីរខាងលើ បានអាន និងយល់ច្បាស់នូវខ្លឹមសារនៃកិច្ចសន្យានេះ ហើយបានផ្ដិតស្នាមមេដៃស្ដាំ និងចុះហត្ថលេខាដោយស្ម័គ្រចិត្ត នៅចំពោះមុខខ្ញុំពិតប្រាកដមែន។<br>I, {{lawyer.name}}, a member of the Bar Association of the Kingdom of Cambodia, licence No. {{lawyer.barNo}}, of {{firm.name}}, certify that both parties above read and understood this contract and willingly placed their right thumbprints and signatures in my presence.</p>
<p style="text-align: right">រាជធានីភ្នំពេញ, {{todayKh}}<br>Phnom Penh, {{today}}</p>
<p style="text-align: right"><strong>មេធាវី</strong><br>Lawyer<br>(ហត្ថលេខា និងត្រា / Signature and seal)<br><br><br><br>{{lawyer.name}}<br>អាជ្ញាប័ណ្ណលេខ / Licence No. {{lawyer.barNo}}</p>`;

/** Party introduction: a person's identity details, or a company and its representative. */
const party = (letter: "ក" | "ខ", en: "A" | "B", roleKh: string, roleEn: string, n: 1 | 2, company = false) =>
  company
    ? `<p><strong>ភាគី ${letter}៖</strong> {{party${n}.name}} ចុះបញ្ជីពាណិជ្ជកម្មលេខ <mark>[...]</mark> មានអាសយដ្ឋាន {{party${n}.address}} ទូរស័ព្ទ {{party${n}.phone}} តំណាងដោយ <mark>[ឈ្មោះ និងមុខតំណែង]</mark> ជា${roleKh} ដែលតទៅនេះហៅកាត់ថា «ភាគី ${letter}»។<br><strong>Party ${en}:</strong> {{party${n}.name}}, company registration No. <mark>[...]</mark>, address {{party${n}.address}}, tel. {{party${n}.phone}}, represented by <mark>[name and title]</mark>, the ${roleEn}, hereinafter "Party ${en}".</p>`
    : `<p><strong>ភាគី ${letter}៖</strong> ឈ្មោះ {{party${n}.name}} ភេទ <mark>[...]</mark> ថ្ងៃខែឆ្នាំកំណើត {{party${n}.dob}} សញ្ជាតិ <mark>ខ្មែរ</mark> កាន់{{party${n}.idType}}លេខ {{party${n}.idNumber}} មានអាសយដ្ឋាន {{party${n}.address}} ទូរស័ព្ទ {{party${n}.phone}} ជា${roleKh} ដែលតទៅនេះហៅកាត់ថា «ភាគី ${letter}»។<br><strong>Party ${en}:</strong> Name {{party${n}.name}}, sex <mark>[...]</mark>, born {{party${n}.dob}}, nationality <mark>Khmer</mark>, {{party${n}.idType}} No. {{party${n}.idNumber}}, address {{party${n}.address}}, tel. {{party${n}.phone}}, the ${roleEn}, hereinafter "Party ${en}".</p>`;

/** Article heading, numbered in Khmer numerals: ប្រការ១៖ … / Article 1: … */
const article = (n: number, kh: string, en: string) => `<h2>ប្រការ${khNum(n)}៖ ${kh}<br>Article ${n}: ${en}</h2>`;

/** Numbered clause inside an article: ១.១ … / 1.1 … */
const clause = (a: number, b: number, kh: string, en: string) =>
  `<p>${khNum(a)}.${khNum(b)}&nbsp; ${kh}<br>${a}.${b}&nbsp; ${en}</p>`;

const AGREE = `<p>ភាគីទាំងពីរបានព្រមព្រៀងគ្នាដោយសេរី និងដោយស្ម័គ្រចិត្ត ដូចតទៅ៖<br>Both parties freely and willingly agree as follows:</p>`;

const disputes = (n: number) =>
  `${article(n, "ការដោះស្រាយវិវាទ", "Disputes")}${clause(n, 1, "ក្នុងករណីមានវិវាទ ភាគីទាំងពីរព្រមដោះស្រាយដោយការចរចាដោយសន្តិវិធីជាមុនសិន។", "The parties will first try to settle any dispute by friendly negotiation.")}${clause(n, 2, "បើការចរចាមិនបានសម្រេច វិវាទនឹងត្រូវដាក់ជូនតុលាការមានសមត្ថកិច្ចនៅរាជធានីភ្នំពេញ។", "If negotiation fails, the dispute goes to the competent court in Phnom Penh.")}`;

const effect = (n: number) =>
  `${article(n, "អានុភាព", "Effect")}${clause(n, 1, "កិច្ចសន្យានេះធ្វើឡើងជា ០២ (ពីរ) ច្បាប់ដើម ជាភាសាខ្មែរ និងភាសាអង់គ្លេស ដែលមានតម្លៃគតិយុត្តស្មើគ្នា ហើយភាគីនីមួយៗរក្សាទុកមួយច្បាប់។", "This contract is made in two (2) originals in Khmer and English with equal legal force; each party keeps one.")}${clause(n, 2, "ក្នុងករណីមានការបកស្រាយខុសគ្នា អត្ថបទជាភាសាខ្មែរជាគោល។", "If the two texts differ, the Khmer text prevails.")}${clause(n, 3, "កិច្ចសន្យានេះមានអានុភាពចាប់ពីថ្ងៃចុះហត្ថលេខា និងផ្ដិតស្នាមមេដៃតទៅ។", "This contract takes effect on the day the parties sign and thumbprint it.")}`;

const contractTop = (kh: string, en: string) =>
  `${NATIONAL_HEADER}${title(kh, en)}<p style="text-align: center">លេខយោង / Ref.: {{contract.ref}}</p><p>យើងខ្ញុំដែលមានឈ្មោះខាងក្រោម៖<br>We, the undersigned:</p>`;

const contractEnd = (
  n: number,
  b: { kh: string; en: string },
  a: { kh: string; en: string },
  opts: { thumb?: boolean } = {}
) =>
  `${disputes(n)}${effect(n + 1)}${dateBlock(true)}${signatures(
    { ...b, name: "{{party2.name}}" },
    { ...a, name: "{{party1.name}}" },
    { thumb: opts.thumb, witnesses: true }
  )}${LAWYER_CERT}`;

export const TEMPLATES: LegalTemplate[] = [
  // ——— Case documents ———
  {
    id: "poa-litigation",
    name: "Power of attorney for litigation",
    kh: "លិខិតប្រគល់សិទ្ធិតំណាងក្ដី",
    scope: "case",
    description: "Client authorises the firm's lawyer to act in this case.",
    html: `${NATIONAL_HEADER}${title("លិខិតប្រគល់សិទ្ធិតំណាងក្ដី", "POWER OF ATTORNEY FOR LITIGATION")}
<p style="text-align: center">លេខយោង / Ref.: {{case.ref}}</p>
<p><strong>អ្នកប្រគល់សិទ្ធិ / Principal:</strong> ខ្ញុំបាទ/នាងខ្ញុំ / I, the undersigned, <strong>{{client.name}}</strong>, {{client.idType}} លេខ / No. <strong>{{client.idNumber}}</strong>, ថ្ងៃខែឆ្នាំកំណើត / born {{client.dob}}, អាសយដ្ឋាន / residing at {{client.address}}, ទូរស័ព្ទ / tel. {{client.phone}},</p>
<p><strong>សូមប្រគល់សិទ្ធិជូន / hereby appoint:</strong> មេធាវី / lawyer <strong>{{lawyer.name}}</strong>, ចុះបញ្ជីនៅគណៈមេធាវីនៃព្រះរាជាណាចក្រកម្ពុជា លេខ / registered with the Bar Association of the Kingdom of Cambodia under No. {{lawyer.barNo}}, នៃ / of {{firm.name}}, {{firm.address}},</p>
<p><strong>ដើម្បី / to:</strong> តំណាងខ្ញុំក្នុងរឿងក្ដី / represent me in case <strong>{{case.title}}</strong> នៅ / before the <strong>{{case.court}}</strong>, រួមទាំងការដាក់ពាក្យ ចូលរួមសវនាការ ដាក់ភស្តុតាង ចរចាផ្សះផ្សា និងប្ដឹងឧទ្ធរណ៍។ / including to file pleadings, attend hearings, submit evidence, negotiate settlement and lodge appeals.</p>
<p>លិខិតប្រគល់សិទ្ធិនេះមានសុពលភាពរហូតដល់រឿងក្ដីត្រូវបានសម្រេចជាស្ថាពរ លើកលែងតែខ្ញុំដកហូតវិញជាលាយលក្ខណ៍អក្សរ។<br>This power of attorney is valid until the case is finally decided, unless I revoke it in writing.</p>
${dateBlock(true)}
${signatures({ kh: "អ្នកទទួលសិទ្ធិ", en: "Lawyer", name: "{{lawyer.name}}" }, { kh: "អ្នកប្រគល់សិទ្ធិ", en: "Principal", name: "{{client.name}}" }, { thumb: true })}`,
  },
  {
    id: "complaint",
    name: "Civil complaint",
    kh: "ពាក្យបណ្ដឹងរដ្ឋប្បវេណី",
    scope: "case",
    description: "Statement of claim to open a civil case at a court of first instance.",
    html: `${NATIONAL_HEADER}${title("ពាក្យបណ្ដឹងរដ្ឋប្បវេណី", "CIVIL COMPLAINT")}
<p style="text-align: center"><strong>សូមគោរពជូន</strong><br>Respectfully to<br><strong>ឯកឧត្តម/លោកជំទាវ ប្រធាន{{case.court}}</strong><br>The President of the {{case.court}}</p>
<p><strong>កម្មវត្ថុ៖</strong> ពាក្យបណ្ដឹងទាមទារ <mark>[ការទាមទារ]</mark>។<br><strong>Subject:</strong> Complaint claiming <mark>[claim]</mark>.</p>
<h2>១. ដើមចោទ<br>1. Plaintiff</h2>
<p>{{client.name}}, {{client.idType}} លេខ / No. {{client.idNumber}}, ថ្ងៃខែឆ្នាំកំណើត / born {{client.dob}}, អាសយដ្ឋាន / residing at {{client.address}}។ តំណាងដោយមេធាវី / Represented by lawyer {{lawyer.name}} (អាជ្ញាប័ណ្ណលេខ / Licence No. {{lawyer.barNo}}), {{firm.name}}។</p>
<h2>២. ចុងចោទ<br>2. Defendant</h2>
<p>{{case.opposingParty}}</p>
<h2>៣. អង្គហេតុ<br>3. Facts</h2>
<p>{{case.summary}}</p>
<h2>៤. ការទាមទារ<br>4. Claims</h2>
<ol><li>សូមតុលាការសម្រេចឱ្យចុងចោទសងប្រាក់ចំនួន <mark>[ចំនួន]</mark> ជូនដើមចោទ។<br>Order the defendant to pay the plaintiff <mark>[amount]</mark>.</li><li>សូមសម្រេចឱ្យចុងចោទសងសំណងចំនួន <mark>[ចំនួន]</mark>។<br>Order the defendant to pay damages of <mark>[amount]</mark>.</li><li>សូមសម្រេចឱ្យចុងចោទទទួលបន្ទុកសោហ៊ុយក្ដី។<br>Order the defendant to bear the court costs.</li></ol>
<h2>៥. ឯកសារភស្តុតាងភ្ជាប់<br>5. Evidence attached</h2>
<ul><li><mark>[បញ្ជីភស្តុតាង / List evidence from the Documents tab]</mark></li></ul>
<p>សេចក្ដីដូចបានជម្រាបជូនខាងលើ សូមឯកឧត្តម/លោកជំទាវប្រធាន មេត្តាពិនិត្យ និងសម្រេចតាមការគួរ។ សូមឯកឧត្តម/លោកជំទាវប្រធាន ទទួលនូវការគោរពដ៏ខ្ពង់ខ្ពស់អំពីយើងខ្ញុំ។<br>We respectfully ask the President to examine this complaint and decide as appropriate.</p>
${dateBlock()}
<p style="text-align: right"><strong>ជំនួសមុខដើមចោទ / On behalf of the plaintiff</strong><br>មេធាវី / Lawyer<br><br><br><br>{{lawyer.name}}</p>`,
  },
  {
    id: "demand-letter",
    name: "Letter of demand",
    kh: "លិខិតទាមទារ",
    scope: "case",
    description: "Formal demand before filing, with a deadline to respond.",
    html: `${NATIONAL_HEADER}${firmBlock("case.ref")}
${title("លិខិតទាមទារ", "LETTER OF DEMAND")}
<p style="text-align: center"><strong>សូមគោរពជូន</strong><br>Respectfully to<br><strong>{{case.opposingParty}}</strong></p>
<p><strong>កម្មវត្ថុ / Subject:</strong> ការទាមទារជំនួសមុខ / Demand on behalf of {{client.name}}។</p>
<p>យើងខ្ញុំជាមេធាវីតំណាងឱ្យ {{client.name}} ទាក់ទងនឹងរឿងខាងក្រោម៖<br>We act for {{client.name}} in the following matter:</p>
<p>{{case.summary}}</p>
<p>តាមការណែនាំរបស់កូនក្ដីយើងខ្ញុំ សូមលោក/លោកស្រី <mark>[អ្វីដែលទាមទារ]</mark> ក្នុងរយៈពេល <strong>១៥ ថ្ងៃ</strong> គិតពីថ្ងៃទទួលលិខិតនេះ។ បើពុំដូច្នោះទេ កូនក្ដីយើងខ្ញុំនឹងប្ដឹងទៅតុលាការមានសមត្ថកិច្ចដោយគ្មានការជូនដំណឹងបន្ថែម។<br>On our client's instructions, we demand that you <mark>[what is demanded]</mark> within <strong>15 days</strong> of receiving this letter. If you do not, our client will file a claim before the competent court without further notice.</p>
<p>សូមទទួលនូវការគោរពរាប់អានពីយើងខ្ញុំ។ / Yours faithfully,</p>
${dateBlock()}
<p style="text-align: right"><strong>មេធាវី / Lawyer</strong><br><br><br><br>{{lawyer.name}}<br>អាជ្ញាប័ណ្ណលេខ / Licence No. {{lawyer.barNo}}</p>`,
  },
  {
    id: "postponement",
    name: "Request to postpone a hearing",
    kh: "សំណើសុំពន្យារពេលសវនាការ",
    scope: "case",
    description: "Ask the court to move a hearing date, with reasons.",
    html: `${NATIONAL_HEADER}${firmBlock("case.ref")}
<p style="text-align: center"><strong>សូមគោរពជូន</strong><br>Respectfully to<br><strong>ចៅក្រមជំនុំជម្រះ {{case.court}}</strong><br>The presiding judge, {{case.court}}</p>
<p><strong>កម្មវត្ថុ / Subject:</strong> សំណើសុំពន្យារពេលសវនាការ / Request to postpone the hearing.<br><strong>យោង / Reference:</strong> សំណុំរឿងលេខ / Case No. {{case.courtCaseNo}}។</p>
<p>ខ្ញុំបាទ/នាងខ្ញុំ មេធាវី {{lawyer.name}} តំណាងឱ្យ {{client.name}} ក្នុងរឿងក្ដី {{case.title}} សូមស្នើសុំពន្យារពេលសវនាការដែលកំណត់នៅថ្ងៃ <mark>[កាលបរិច្ឆេទ]</mark> ដោយមូលហេតុ <mark>[មូលហេតុ]</mark>។<br>I, {{lawyer.name}}, lawyer for {{client.name}} in the case {{case.title}}, respectfully request that the hearing set for <mark>[date]</mark> be postponed for this reason: <mark>[reason]</mark>.</p>
<p>យើងខ្ញុំសូមស្នើកាលបរិច្ឆេទថ្មីនៅ ឬក្រោយថ្ងៃ <mark>[កាលបរិច្ឆេទ]</mark>។ ភាគីម្ខាងទៀតត្រូវបានជូនដំណឹងរួចហើយ។<br>We propose a new date on or after <mark>[date]</mark>. The other party has been informed.</p>
<p>សូមចៅក្រមទទួលនូវការគោរពដ៏ខ្ពង់ខ្ពស់អំពីខ្ញុំ។ / With the highest respect,</p>
${dateBlock()}
<p style="text-align: right"><strong>មេធាវី / Lawyer</strong><br><br><br><br>{{lawyer.name}}</p>`,
  },
  {
    id: "engagement",
    name: "Engagement letter and fee agreement",
    kh: "លិខិតព្រមព្រៀងសេវា",
    scope: "case",
    description: "Scope of work and fees agreed with the client.",
    html: `${NATIONAL_HEADER}${firmBlock("case.ref")}
${title("លិខិតព្រមព្រៀងសេវា និងកម្រៃមេធាវី", "ENGAGEMENT LETTER AND FEE AGREEMENT")}
<p><strong>អតិថិជន / Client:</strong> {{client.name}} ({{client.idType}} {{client.idNumber}})<br><strong>រឿង / Matter:</strong> {{case.title}} ({{case.ref}})</p>
<h2>១. វិសាលភាពការងារ<br>1. Scope of work</h2><p>យើងខ្ញុំនឹងតំណាងលោក/លោកស្រីនៅ {{case.court}} រហូតដល់មានសាលក្រមសាលាដំបូង រួមទាំង <mark>[វិសាលភាព]</mark>។<br>We will represent you before the {{case.court}} until a first-instance decision, including <mark>[scope]</mark>.</p>
<h2>២. កម្រៃមេធាវី<br>2. Fees</h2><p>កម្រៃថេរចំនួន <mark>[ចំនួន]</mark> ទូទាត់ ៥០% នៅពេលចុះហត្ថលេខា និង ៥០% មុនសវនាការលើកទីមួយ។ ពន្ធតុលាការ និងចំណាយផ្សេងៗជាបន្ទុករបស់អតិថិជន។ ប្រាក់ដុល្លារអាចទូទាត់ជាប្រាក់រៀលតាមអត្រាប្ដូរប្រាក់លើវិក្កយបត្រ។<br>Fixed fee of <mark>[amount]</mark>, payable 50% on signing and 50% before the first hearing. Court fees and other costs are paid by the client. Amounts in USD may be paid in riel at the rate on the invoice.</p>
<h2>៣. មេធាវីទទួលបន្ទុក<br>3. Responsible lawyer</h2><p>{{lawyer.name}}, អាជ្ញាប័ណ្ណលេខ / Licence No. {{lawyer.barNo}}</p>
${dateBlock(true)}
${signatures({ kh: "អតិថិជន", en: "Client", name: "{{client.name}}" }, { kh: "តំណាងក្រុមហ៊ុន", en: "For the firm", name: "{{lawyer.name}}" }, { thumb: false })}`,
  },
  // ——— Contracts ———
  {
    id: "lease",
    name: "Lease contract",
    kh: "កិច្ចសន្យាជួល",
    scope: "contract",
    contractType: "Lease",
    description: "Rent of a house, shophouse, condo or land.",
    html: `${contractTop("កិច្ចសន្យាជួលទ្រព្យ", "LEASE CONTRACT")}
${party("ក", "A", "ភតិបតី (អ្នកឱ្យជួល)", "Lessor", 1)}
${party("ខ", "B", "ភតិកៈ (អ្នកជួល)", "Lessee", 2)}
${AGREE}
${article(1, "កម្មវត្ថុនៃការជួល", "Object of the lease")}
${clause(1, 1, "ភាគី ក យល់ព្រមឱ្យភាគី ខ ជួល ហើយភាគី ខ យល់ព្រមជួលទ្រព្យដូចខាងក្រោម៖ {{contract.subject}}", "Party A lets and Party B rents the following property: {{contract.subject}}")}
${clause(1, 2, "ភាគី ក ធានាថា ទ្រព្យនេះជាកម្មសិទ្ធិស្របច្បាប់របស់ខ្លួន ហើយគ្មានវិវាទ។", "Party A guarantees the property is lawfully theirs and free of dispute.")}
${article(2, "រយៈពេលជួល", "Term")}
${clause(2, 1, "ការជួលមានរយៈពេលចាប់ពីថ្ងៃ {{contract.startDate}} ដល់ថ្ងៃ {{contract.endDate}}។", "The lease runs from {{contract.startDate}} to {{contract.endDate}}.")}
${clause(2, 2, "ការបន្តការជួលត្រូវធ្វើជាលាយលក្ខណ៍អក្សរ យ៉ាងតិច ៣០ ថ្ងៃមុនថ្ងៃផុតកំណត់។", "Any renewal must be agreed in writing at least 30 days before the end date.")}
${article(3, "ថ្លៃឈ្នួល និងប្រាក់កក់", "Rent and deposit")}
${clause(3, 1, "ថ្លៃឈ្នួលប្រចាំខែគឺ <strong>{{contract.value}}</strong> ដែលភាគី ខ ត្រូវបង់នៅ ឬមុនថ្ងៃទី៥ នៃខែនីមួយៗ។", "The monthly rent is <strong>{{contract.value}}</strong>, payable by Party B on or before the 5th of each month.")}
${clause(3, 2, "ភាគី ខ បង់ប្រាក់កក់ចំនួន <mark>[ចំនួន]</mark> ដែលនឹងប្រគល់ជូនវិញនៅពេលបញ្ចប់ការជួល ដោយកាត់ថ្លៃឈ្នួលមិនទាន់បង់ ឬការខូចខាត។", "Party B pays a deposit of <mark>[amount]</mark>, returned at the end of the lease less any unpaid rent or damage.")}
${article(4, "កាតព្វកិច្ចរបស់ភាគី", "Obligations of the parties")}
${clause(4, 1, "ភាគី ខ ប្រើប្រាស់ទ្រព្យសម្រាប់តែ <mark>[គោលបំណង]</mark> ថែរក្សាឱ្យបានល្អ និងមិនត្រូវជួលបន្តដោយគ្មានការយល់ព្រមជាលាយលក្ខណ៍អក្សរពីភាគី ក។", "Party B uses the property only for <mark>[purpose]</mark>, keeps it in good condition and may not sublet it without Party A's written consent.")}
${clause(4, 2, "ភាគី ខ ទទួលបន្ទុកថ្លៃទឹក ភ្លើង និងសេវាផ្សេងៗ ក្នុងអំឡុងពេលជួល។", "Party B pays water, electricity and other services during the lease.")}
${clause(4, 3, "ភាគី ក ទទួលបន្ទុកការជួសជុលធំៗលើរចនាសម្ព័ន្ធនៃទ្រព្យ។", "Party A pays for major structural repairs.")}
${article(5, "ការបញ្ចប់កិច្ចសន្យា", "Termination")}
${clause(5, 1, "ភាគីណាមួយអាចបញ្ចប់កិច្ចសន្យានេះមុនកាលកំណត់ ដោយជូនដំណឹងជាលាយលក្ខណ៍អក្សរ <mark>[៦០]</mark> ថ្ងៃមុន ចំពោះការរំលោភធ្ងន់ធ្ងររបស់ភាគីម្ខាងទៀត។", "Either party may end this contract early with <mark>[60]</mark> days' written notice for a serious breach by the other party.")}
${clause(5, 2, "ប្រសិនបើភាគី ខ បញ្ចប់កិច្ចសន្យាមុនកាលកំណត់ដោយគ្មានមូលហេតុ ប្រាក់កក់មិនត្រូវប្រគល់ជូនវិញទេ។", "If Party B ends the contract early without cause, the deposit is not returned.")}
${contractEnd(6, { kh: "ភាគី ខ", en: "Party B" }, { kh: "ភាគី ក", en: "Party A" })}`,
  },
  {
    id: "sale",
    name: "Sale contract",
    kh: "កិច្ចសន្យាលក់",
    scope: "contract",
    contractType: "Sale",
    description: "Sale of land, a house, a vehicle or goods.",
    html: `${contractTop("កិច្ចសន្យាលក់ និងទិញ", "SALE AND PURCHASE CONTRACT")}
${party("ក", "A", "អ្នកលក់", "Seller", 1)}
${party("ខ", "B", "អ្នកទិញ", "Buyer", 2)}
${AGREE}
${article(1, "កម្មវត្ថុនៃការលក់", "Object of sale")}
${clause(1, 1, "ភាគី ក យល់ព្រមលក់ ហើយភាគី ខ យល់ព្រមទិញ៖ {{contract.subject}}", "Party A sells and Party B buys: {{contract.subject}}")}
${clause(1, 2, "ភាគី ក ធានាថា ទ្រព្យនេះគ្មានការដាក់បញ្ចាំ ការជួល ឬវិវាទ លើកលែងតែ <mark>[គ្មាន]</mark>។", "Party A guarantees the property is free of mortgage, lease or dispute, except <mark>[none]</mark>.")}
${article(2, "តម្លៃ និងការទូទាត់", "Price and payment")}
${clause(2, 1, "តម្លៃលក់សរុបគឺ <strong>{{contract.value}}</strong>។", "The total price is <strong>{{contract.value}}</strong>.")}
${clause(2, 2, "ភាគី ខ បង់ប្រាក់កក់ចំនួន <mark>[ចំនួន]</mark> នៅថ្ងៃចុះកិច្ចសន្យា ហើយបង់ប្រាក់នៅសល់ <mark>[កាលបរិច្ឆេទ]</mark>។", "Party B pays a deposit of <mark>[amount]</mark> on signing and the balance on <mark>[date]</mark>.")}
${article(3, "ការផ្ទេរកម្មសិទ្ធិ", "Transfer of ownership")}
${clause(3, 1, "ភាគី ក ប្រគល់ប័ណ្ណកម្មសិទ្ធិ និងទ្រព្យជូនភាគី ខ នៅពេលទទួលប្រាក់គ្រប់ចំនួន នៅ ឬមុនថ្ងៃ {{contract.startDate}}។", "Party A hands over the title and the property on full payment, on or before {{contract.startDate}}.")}
${clause(3, 2, "ពន្ធប្រថាប់ត្រា និងថ្លៃសេវាផ្ទេរកម្មសិទ្ធិ ជាបន្ទុករបស់ <mark>[ភាគី]</mark>។", "Transfer tax and transfer fees are paid by <mark>[party]</mark>.")}
${article(4, "ការរំលោភកិច្ចសន្យា", "Breach")}
${clause(4, 1, "បើភាគី ខ បោះបង់ការទិញ ប្រាក់កក់ត្រូវទុកជាសម្បត្តិរបស់ភាគី ក។", "If Party B withdraws, Party A keeps the deposit.")}
${clause(4, 2, "បើភាគី ក បោះបង់ការលក់ ភាគី ក ត្រូវសងប្រាក់កក់ទ្វេដងជូនភាគី ខ។", "If Party A withdraws, Party A pays Party B twice the deposit.")}
${contractEnd(5, { kh: "ភាគី ខ", en: "Party B" }, { kh: "ភាគី ក", en: "Party A" })}`,
  },
  {
    id: "gift",
    name: "Gift contract",
    kh: "កិច្ចសន្យាអំណោយ",
    scope: "contract",
    contractType: "Gift",
    description: "Transfer of property without payment.",
    html: `${contractTop("កិច្ចសន្យាផ្ដល់អំណោយ", "GIFT CONTRACT")}
${party("ក", "A", "អ្នកផ្ដល់អំណោយ", "Donor", 1)}
${party("ខ", "B", "អ្នកទទួលអំណោយ", "Donee", 2)}
${AGREE}
${article(1, "ទ្រព្យដែលផ្ដល់ជូន", "Property given")}
${clause(1, 1, "ភាគី ក ផ្ដល់ជូនភាគី ខ ដោយឥតគិតថ្លៃនូវ៖ {{contract.subject}}", "Party A gives Party B, free of charge: {{contract.subject}}")}
${article(2, "ការទទួលយក និងការផ្ទេរ", "Acceptance and transfer")}
${clause(2, 1, "ភាគី ខ យល់ព្រមទទួលអំណោយនេះ។", "Party B accepts the gift.")}
${clause(2, 2, "ការផ្ទេរមានអានុភាពចាប់ពីថ្ងៃ {{contract.startDate}}។", "The transfer takes effect on {{contract.startDate}}.")}
${article(3, "លក្ខខណ្ឌ", "Conditions")}
${clause(3, 1, "<mark>[លក្ខខណ្ឌ ឧ. ភាគី ក អាចរស់នៅក្នុងផ្ទះនេះពេញមួយជីវិត]</mark>", "<mark>[Any condition, for example that Party A may keep living in the house for life]</mark>")}
${contractEnd(4, { kh: "ភាគី ខ", en: "Party B" }, { kh: "ភាគី ក", en: "Party A" })}`,
  },
  {
    id: "loan",
    name: "Loan contract",
    kh: "កិច្ចសន្យាខ្ចីប្រាក់",
    scope: "contract",
    contractType: "Loan",
    description: "Lending money or an item, with repayment terms.",
    html: `${contractTop("កិច្ចសន្យាខ្ចីប្រាក់", "LOAN CONTRACT")}
${party("ក", "A", "អ្នកឱ្យខ្ចី", "Lender", 1)}
${party("ខ", "B", "អ្នកខ្ចី", "Borrower", 2)}
${AGREE}
${article(1, "ចំនួនប្រាក់កម្ចី", "Loan amount")}
${clause(1, 1, "ភាគី ក ឱ្យភាគី ខ ខ្ចីប្រាក់ចំនួន <strong>{{contract.value}}</strong>។ {{contract.subject}}", "Party A lends Party B <strong>{{contract.value}}</strong>.")}
${clause(1, 2, "ភាគី ខ បានទទួលប្រាក់គ្រប់ចំនួននៅថ្ងៃចុះកិច្ចសន្យានេះ។", "Party B has received the full amount on signing this contract.")}
${article(2, "ការប្រាក់ និងការសង", "Interest and repayment")}
${clause(2, 1, "អត្រាការប្រាក់ <mark>[អត្រា]</mark> ក្នុងមួយឆ្នាំ។", "Interest is <mark>[rate]</mark> per year.")}
${clause(2, 2, "ភាគី ខ សងជា <mark>[ចំនួន]</mark> លើកប្រចាំខែ ចាប់ពីថ្ងៃ {{contract.startDate}} ដល់ថ្ងៃ {{contract.endDate}}។", "Party B repays in <mark>[number]</mark> monthly instalments from {{contract.startDate}} until {{contract.endDate}}.")}
${article(3, "ទ្រព្យធានា", "Security")}
${clause(3, 1, "<mark>[ទ្រព្យធានា បើមាន]</mark>", "<mark>[Collateral, if any]</mark>")}
${article(4, "ការយឺតយ៉ាវក្នុងការសង", "Late payment")}
${clause(4, 1, "ការបង់យឺតលើសពី ៣០ ថ្ងៃ ធ្វើឱ្យប្រាក់នៅសល់ទាំងអស់ត្រូវសងភ្លាម។", "Any instalment more than 30 days late makes the whole balance due at once.")}
${contractEnd(5, { kh: "ភាគី ខ", en: "Party B" }, { kh: "ភាគី ក", en: "Party A" })}`,
  },
  {
    id: "service",
    name: "Service contract",
    kh: "កិច្ចសន្យាសេវាកម្ម",
    scope: "contract",
    contractType: "Service",
    description: "Hiring a company or person to do work.",
    html: `${contractTop("កិច្ចសន្យាផ្ដល់សេវាកម្ម", "SERVICE CONTRACT")}
${party("ក", "A", "អ្នកផ្ដល់សេវា", "Service provider", 1, true)}
${party("ខ", "B", "អតិថិជន", "Customer", 2, true)}
${AGREE}
${article(1, "សេវាកម្ម", "Services")}
${clause(1, 1, "ភាគី ក ផ្ដល់សេវាដូចខាងក្រោមជូនភាគី ខ៖ {{contract.subject}}", "Party A provides Party B with the following services: {{contract.subject}}")}
${article(2, "ថ្លៃសេវា", "Fees")}
${clause(2, 1, "ថ្លៃសេវាគឺ <strong>{{contract.value}}</strong> មិនទាន់រួមអាករលើតម្លៃបន្ថែម ១០%។", "The fee is <strong>{{contract.value}}</strong>, excluding 10% VAT.")}
${clause(2, 2, "ភាគី ក ចេញវិក្កយបត្រអាករប្រចាំខែ ហើយភាគី ខ ទូទាត់ក្នុងរយៈពេល ១៥ ថ្ងៃ។", "Party A issues a monthly tax invoice and Party B pays within 15 days.")}
${article(3, "រយៈពេល", "Term")}
${clause(3, 1, "ចាប់ពីថ្ងៃ {{contract.startDate}} ដល់ថ្ងៃ {{contract.endDate}} ហើយអាចបន្តតាមការព្រមព្រៀងជាលាយលក្ខណ៍អក្សរ។", "From {{contract.startDate}} to {{contract.endDate}}, renewable by written agreement.")}
${article(4, "ការរក្សាការសម្ងាត់", "Confidentiality")}
${clause(4, 1, "ភាគីនីមួយៗរក្សាការសម្ងាត់ព័ត៌មានរបស់ភាគីម្ខាងទៀត ក្នុងអំឡុង និងក្រោយកិច្ចសន្យា។", "Each party keeps the other's information confidential during and after the contract.")}
${contractEnd(5, { kh: "ភាគី ខ", en: "Party B" }, { kh: "ភាគី ក", en: "Party A" }, { thumb: false })}`,
  },
  {
    id: "employment",
    name: "Employment contract",
    kh: "កិច្ចសន្យាការងារ",
    scope: "contract",
    contractType: "Employment",
    description: "Fixed duration or undetermined duration job.",
    html: `${contractTop("កិច្ចសន្យាការងារ", "EMPLOYMENT CONTRACT")}
${party("ក", "A", "និយោជក", "Employer", 1, true)}
${party("ខ", "B", "និយោជិត", "Employee", 2)}
${AGREE}
${article(1, "មុខតំណែង", "Position")}
${clause(1, 1, "ភាគី ក ជួលភាគី ខ ក្នុងមុខតំណែង៖ {{contract.subject}}", "Party A employs Party B as: {{contract.subject}}")}
${article(2, "រយៈពេល", "Duration")}
${clause(2, 1, "ចាប់ពីថ្ងៃ {{contract.startDate}} <mark>[ដល់ថ្ងៃ {{contract.endDate}} / មិនកំណត់រយៈពេល]</mark>។", "From {{contract.startDate}} <mark>[until {{contract.endDate}} / for an undetermined duration]</mark>.")}
${clause(2, 2, "រយៈពេលសាកល្បងគឺ <mark>[ចំនួន]</mark> ខែ។", "The probation period is <mark>[number]</mark> months.")}
${article(3, "ប្រាក់ឈ្នួល", "Wages")}
${clause(3, 1, "ប្រាក់ឈ្នួលប្រចាំខែ <strong>{{contract.value}}</strong> បើកពីរដងក្នុងមួយខែ។", "Monthly wage of <strong>{{contract.value}}</strong>, paid twice a month.")}
${clause(3, 2, "ភាគី ខ ទទួលបានអត្ថប្រយោជន៍ផ្សេងៗតាមច្បាប់ស្ដីពីការងារ។", "Party B receives the other benefits provided by the Labour Law.")}
${article(4, "ម៉ោងធ្វើការ និងការឈប់សម្រាក", "Working hours and leave")}
${clause(4, 1, "៨ ម៉ោងក្នុងមួយថ្ងៃ និង ៤៨ ម៉ោងក្នុងមួយសប្ដាហ៍។", "8 hours per day and 48 hours per week.")}
${clause(4, 2, "ការឈប់សម្រាកប្រចាំឆ្នាំ និងថ្ងៃបុណ្យ តាមច្បាប់កំណត់។", "Annual leave and public holidays as provided by law.")}
${contractEnd(5, { kh: "និយោជិត", en: "Employee" }, { kh: "និយោជក", en: "Employer" }, { thumb: false })}`,
  },
  {
    id: "poa-general",
    name: "General power of attorney",
    kh: "លិខិតប្រគល់សិទ្ធិ",
    scope: "contract",
    contractType: "Power of attorney",
    description: "Let someone act on the principal's behalf.",
    html: `${NATIONAL_HEADER}${title("លិខិតប្រគល់សិទ្ធិ", "POWER OF ATTORNEY")}
<p style="text-align: center">លេខយោង / Ref.: {{contract.ref}}</p>
${party("ក", "A", "អ្នកប្រគល់សិទ្ធិ", "Principal", 1)}
${party("ខ", "B", "អ្នកទទួលសិទ្ធិ", "Attorney-in-fact", 2)}
${article(1, "សិទ្ធិដែលប្រគល់", "Powers given")}
${clause(1, 1, "ភាគី ក ប្រគល់សិទ្ធិឱ្យភាគី ខ ធ្វើសកម្មភាពជំនួសខ្លួនក្នុងកិច្ចការ៖ {{contract.subject}}", "Party A authorises Party B to act on Party A's behalf for: {{contract.subject}}")}
${article(2, "សុពលភាព", "Validity")}
${clause(2, 1, "លិខិតនេះមានសុពលភាពចាប់ពីថ្ងៃ {{contract.startDate}} ដល់ថ្ងៃ {{contract.endDate}} ឬរហូតដល់ត្រូវបានដកហូតជាលាយលក្ខណ៍អក្សរ។", "Valid from {{contract.startDate}} until {{contract.endDate}} or until revoked in writing.")}
${dateBlock(true)}
${signatures({ kh: "អ្នកទទួលសិទ្ធិ", en: "Attorney-in-fact", name: "{{party2.name}}" }, { kh: "អ្នកប្រគល់សិទ្ធិ", en: "Principal", name: "{{party1.name}}" }, { witnesses: true })}
${LAWYER_CERT}`,
  },
];

export function templatesFor(scope: "case" | "contract", contractType?: string) {
  return TEMPLATES.filter((t) => t.scope === scope && (!contractType || !t.contractType || t.contractType === contractType));
}

export function fillTemplate(
  html: string,
  ctx: {
    firm: Firm;
    client?: Client;
    legalCase?: LegalCase;
    lawyer?: Staff;
    contract?: Contract;
  }
) {
  const { firm, client, legalCase, lawyer, contract } = ctx;
  const p1 = contract?.parties[0];
  const p2 = contract?.parties[1];
  const map: Record<string, string | undefined> = {
    "firm.name": firm.name,
    "firm.address": firm.address,
    "firm.phone": firm.phone,
    "firm.email": firm.email,
    "client.name": client?.name,
    "client.idType": client?.idType,
    "client.idNumber": client?.idNumber,
    "client.dob": client?.dob ? fmtDateEn(client.dob) : undefined,
    "client.address": client?.address,
    "client.phone": client?.phone,
    "case.ref": legalCase?.ref,
    "case.title": legalCase?.title,
    "case.court": legalCase?.court,
    "case.courtCaseNo": legalCase?.courtCaseNo,
    "case.opposingParty": legalCase?.opposingParty,
    "case.summary": legalCase?.summary,
    "lawyer.name": lawyer?.name,
    "lawyer.barNo": lawyer?.barNo,
    "contract.ref": contract?.ref,
    "contract.subject": contract?.subject,
    "contract.value": contract?.value ? money(contract.value, contract.currency) : undefined,
    "contract.startDate": contract?.startDate ? fmtDateEn(contract.startDate) : undefined,
    "contract.endDate": contract?.endDate ? fmtDateEn(contract.endDate) : undefined,
    today: fmtDateEn(new Date().toISOString()),
    todayKh: khmerDate(),
  };
  // Raw HTML values (not escaped).
  const raw: Record<string, string> = {
    // Lunar day and month are left blank for the lawyer to fill; the BE year is computed.
    lunarKh: `ថ្ងៃ<mark>.......</mark> ខែ<mark>.......</mark> ឆ្នាំ<mark>.......</mark> ព.ស. ${khNum(buddhistEra())}`,
    "firm.names": [firm.nameKh, firm.name].filter(Boolean).map((v) => `<strong>${escapeHtml(v!)}</strong>`).join("<br>") || "<mark>[firm.name]</mark>",
  };
  for (const [i, p] of [p1, p2].entries()) {
    if (!p) continue;
    const k = `party${i + 1}`;
    map[`${k}.name`] = p.name;
    map[`${k}.idType`] = p.idType;
    map[`${k}.idNumber`] = p.idNumber;
    map[`${k}.dob`] = p.dob ? fmtDateEn(p.dob) : undefined;
    map[`${k}.address`] = p.address;
    map[`${k}.phone`] = p.phone;
  }
  return html.replace(/\{\{([\w.]+)\}\}/g, (_, key: string) => {
    if (key in raw) return raw[key];
    const v = map[key];
    return v ? escapeHtml(v) : `<mark>[${key}]</mark>`;
  });
}

function escapeHtml(s: string) {
  return s.replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]!);
}

/* ---------- language ---------- */

const KH = /[ក-៿]/;

/** True when a piece of template text is an English line (Latin words, no Khmer), ignoring tags and placeholders. */
function isEnglishLine(seg: string) {
  const text = seg.replace(/\{\{[^}]+\}\}/g, "").replace(/<[^>]+>/g, "").replace(/&nbsp;/g, " ");
  return !KH.test(text) && /[A-Za-z]{2,}/.test(text);
}

function hasKhmer(seg: string) {
  return KH.test(seg.replace(/<[^>]+>/g, ""));
}

/**
 * Turns a bilingual template (Khmer first, English under it or after a slash) into Khmer only.
 * Leaves placeholders, names and numbers alone.
 */
export function khmerOnly(html: string) {
  let out = html
    // The English lines of the national header.
    .replace(/<p style="text-align: center"><strong>KINGDOM OF CAMBODIA<\/strong><br><strong>NATION RELIGION KING<\/strong><br>✵✵✵<\/p>/g, '<p style="text-align: center">✵✵✵</p>')
    // A Khmer-only contract has one language, so the clause on which text prevails changes.
    .replace("ជាភាសាខ្មែរ និងភាសាអង់គ្លេស ដែលមានតម្លៃគតិយុត្តស្មើគ្នា", "ជាភាសាខ្មែរ ដែលមានតម្លៃគតិយុត្តស្មើគ្នា")
    .replace("ក្នុងករណីមានការបកស្រាយខុសគ្នា អត្ថបទជាភាសាខ្មែរជាគោល។", "ភាគីទាំងពីរបានអាន និងយល់ច្បាស់នូវខ្លឹមសារទាំងអស់នៃកិច្ចសន្យានេះ។");
  // Lines inside one element: drop an English line that follows a Khmer line.
  out = out.replace(/<(p|h1|h2|h3|h4|li)([^>]*)>([\s\S]*?)<\/\1>/g, (_m, tag: string, attrs: string, inner: string) => {
    const segs = inner.split(/<br\s*\/?>/);
    const kept: string[] = [];
    let prevKhmer = false;
    for (const seg of segs) {
      if (prevKhmer && isEnglishLine(seg)) continue;
      kept.push(seg);
      if (seg.trim()) prevKhmer = hasKhmer(seg);
    }
    return `<${tag}${attrs}>${kept.join("<br>")}</${tag}>`;
  });
  // Inline pairs written as "ខ្មែរ / English": drop the slash and the English words.
  out = out.replace(/([ក-៿]|<\/(?:strong|mark)>)\s+\/\s+(?=[A-Za-z(])[^<{:)\]ក-៿]*?(?=\s*(?:<|\{\{|:|\)|\]|$|[ក-៿]))/g, "$1");
  // Khmer uses ៖ where English uses a colon.
  out = out.replace(/([ក-៿]|<\/strong>)\s*:/g, (m, a: string) => (a === "</strong>" ? m : `${a}៖`)).replace(/([ក-៿])៖<\/strong>/g, "$1៖</strong>");
  return out;
}

/** The template's HTML in the language chosen for documents and contracts. */
export function templateHtml(t: Pick<LegalTemplate, "html">, lang: "km" | "km-en") {
  return lang === "km" ? khmerOnly(t.html) : t.html;
}
