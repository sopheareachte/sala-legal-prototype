import type { Client, Contract, Firm, LegalCase, Staff } from "./types";
import { fmtDate, money } from "./format";

// SAMPLE TEMPLATES — placeholder text for the prototype only. Not legal advice;
// a Cambodian lawyer must write the real templates.

export interface LegalTemplate {
  id: string;
  name: string;
  kh?: string;
  scope: "case" | "contract";
  contractType?: string;
  description: string;
  html: string;
}

const KINGDOM = `<p style="text-align: center"><strong>KINGDOM OF CAMBODIA</strong><br>Nation Religion King</p><hr>`;

export const TEMPLATES: LegalTemplate[] = [
  // ——— Case documents ———
  {
    id: "poa-litigation",
    name: "Power of attorney for litigation",
    kh: "លិខិតប្រគល់សិទ្ធិតំណាងក្ដី",
    scope: "case",
    description: "Client authorises the firm's lawyer to act in this case.",
    html: `${KINGDOM}<h1>POWER OF ATTORNEY FOR LITIGATION</h1>
<p>I, the undersigned, <strong>{{client.name}}</strong>, holder of {{client.idType}} No. <strong>{{client.idNumber}}</strong>, born on {{client.dob}}, residing at {{client.address}}, telephone {{client.phone}},</p>
<p>hereby appoint <strong>{{lawyer.name}}</strong>, lawyer registered with the Bar Association of the Kingdom of Cambodia under No. {{lawyer.barNo}}, of {{firm.name}}, {{firm.address}},</p>
<p>to represent me in case <strong>{{case.title}}</strong> (our ref. {{case.ref}}) before the <strong>{{case.court}}</strong>, including to file pleadings, attend hearings, submit evidence, negotiate settlement and lodge appeals.</p>
<p>This power of attorney is valid until the case is finally decided, unless I revoke it in writing.</p>
<p>Made in Phnom Penh on {{today}}.</p>
<p><br>Principal: ______________________ &nbsp;&nbsp;&nbsp; Lawyer: ______________________<br>{{client.name}} &nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp; {{lawyer.name}}</p>`,
  },
  {
    id: "complaint",
    name: "Civil complaint",
    kh: "ពាក្យបណ្ដឹងរដ្ឋប្បវេណី",
    scope: "case",
    description: "Statement of claim to open a civil case at a court of first instance.",
    html: `${KINGDOM}<h1>COMPLAINT</h1>
<p>To: The President of the <strong>{{case.court}}</strong></p>
<h2>1. Plaintiff</h2>
<p>{{client.name}}, {{client.idType}} No. {{client.idNumber}}, born {{client.dob}}, residing at {{client.address}}. Represented by {{lawyer.name}} (BAKC No. {{lawyer.barNo}}), {{firm.name}}.</p>
<h2>2. Defendant</h2>
<p>{{case.opposingParty}}</p>
<h2>3. Facts</h2>
<p>{{case.summary}}</p>
<h2>4. Claims</h2>
<ol><li>Order the defendant to pay the plaintiff the amount of <mark>[amount]</mark>.</li><li>Order the defendant to pay damages of <mark>[amount]</mark>.</li><li>Order the defendant to bear the court costs.</li></ol>
<h2>5. Evidence attached</h2>
<ul><li><mark>[List evidence from the Documents tab]</mark></li></ul>
<p>Phnom Penh, {{today}}</p><p>On behalf of the plaintiff,<br><br>{{lawyer.name}}</p>`,
  },
  {
    id: "demand-letter",
    name: "Letter of demand",
    kh: "លិខិតទាមទារ",
    scope: "case",
    description: "Formal demand before filing, with a deadline to respond.",
    html: `<p><strong>{{firm.name}}</strong><br>{{firm.address}}<br>Tel: {{firm.phone}} · {{firm.email}}</p>
<p>Phnom Penh, {{today}}<br>Our ref: {{case.ref}}</p>
<p>To: <strong>{{case.opposingParty}}</strong></p>
<p><strong>Subject: Demand on behalf of {{client.name}}</strong></p>
<p>We act for {{client.name}} in relation to the following matter: {{case.summary}}</p>
<p>On our client's instructions, we demand that you <mark>[what is demanded]</mark> within <strong>15 days</strong> of receiving this letter. If you do not, our client will file a claim before the competent court without further notice.</p>
<p>Yours faithfully,<br><br>{{lawyer.name}}<br>Lawyer, BAKC No. {{lawyer.barNo}}</p>`,
  },
  {
    id: "postponement",
    name: "Request to postpone a hearing",
    kh: "សំណើសុំពន្យារពេលសវនាការ",
    scope: "case",
    description: "Ask the court to move a hearing date, with reasons.",
    html: `${KINGDOM}<p>To: The presiding judge, {{case.court}}</p>
<p><strong>Subject: Request to postpone the hearing in case No. {{case.courtCaseNo}}</strong></p>
<p>I, {{lawyer.name}}, lawyer for {{client.name}} in the case {{case.title}}, respectfully request that the hearing scheduled for <mark>[date]</mark> be postponed for the following reason: <mark>[reason]</mark>.</p>
<p>We propose a new date on or after <mark>[date]</mark>. The other party has been informed.</p>
<p>Phnom Penh, {{today}}<br><br>{{lawyer.name}}</p>`,
  },
  {
    id: "engagement",
    name: "Engagement letter and fee agreement",
    kh: "លិខិតព្រមព្រៀងសេវា",
    scope: "case",
    description: "Scope of work and fees agreed with the client.",
    html: `<p><strong>{{firm.name}}</strong><br>{{firm.address}}</p><h1>ENGAGEMENT LETTER</h1>
<p>Client: <strong>{{client.name}}</strong> ({{client.idType}} {{client.idNumber}})<br>Matter: {{case.title}} ({{case.ref}})</p>
<h2>Scope of work</h2><p>We will represent you before the {{case.court}} until a first-instance decision, including <mark>[scope]</mark>.</p>
<h2>Fees</h2><p>Fixed fee of <mark>[amount]</mark>, payable 50% on signing and 50% before the first hearing. Court fees and other costs are paid by the client. Amounts in USD may be paid in riel at the rate on the invoice.</p>
<h2>Responsible lawyer</h2><p>{{lawyer.name}}, BAKC No. {{lawyer.barNo}}</p>
<p>Signed on {{today}}</p><p>Client: ____________________ &nbsp;&nbsp; For the firm: ____________________</p>`,
  },
  // ——— Contracts ———
  {
    id: "lease",
    name: "Lease contract",
    kh: "កិច្ចសន្យាជួល",
    scope: "contract",
    contractType: "Lease",
    description: "Rent of a house, shophouse, condo or land.",
    html: `${KINGDOM}<h1>LEASE CONTRACT</h1><p style="text-align: center">Ref. {{contract.ref}}</p>
<p>This contract is made between:</p>
<p><strong>The Lessor:</strong> {{party1.name}}, {{party1.idType}} No. {{party1.idNumber}}, born {{party1.dob}}, residing at {{party1.address}}, tel. {{party1.phone}};</p>
<p><strong>The Lessee:</strong> {{party2.name}}, {{party2.idType}} No. {{party2.idNumber}}, born {{party2.dob}}, residing at {{party2.address}}, tel. {{party2.phone}}.</p>
<h2>Article 1. Property</h2><p>{{contract.subject}}</p>
<h2>Article 2. Term</h2><p>The lease starts on {{contract.startDate}} and ends on {{contract.endDate}}.</p>
<h2>Article 3. Rent and deposit</h2><p>The monthly rent is <strong>{{contract.value}}</strong>, payable on or before the 5th of each month. The lessee pays a deposit of <mark>[amount]</mark>, returned at the end of the lease less any unpaid rent or damage.</p>
<h2>Article 4. Use and repairs</h2><p>The lessee uses the property only for <mark>[purpose]</mark> and keeps it in good condition. Major structural repairs are paid by the lessor.</p>
<h2>Article 5. Termination</h2><p>Either party may end this contract with <mark>[60]</mark> days' written notice for a serious breach by the other party.</p>
<h2>Article 6. Disputes</h2><p>The parties will first try to settle disputes amicably, failing which the competent court in Phnom Penh has jurisdiction.</p>
<p>Made in two originals in Khmer and English. If they differ, the Khmer version prevails.</p>
<p>Lessor: ____________________ &nbsp;&nbsp; Lessee: ____________________<br>Witness: ____________________ &nbsp;&nbsp; Witness: ____________________</p>`,
  },
  {
    id: "sale",
    name: "Sale contract",
    kh: "កិច្ចសន្យាលក់",
    scope: "contract",
    contractType: "Sale",
    description: "Sale of land, a house, a vehicle or goods.",
    html: `${KINGDOM}<h1>SALE AND PURCHASE CONTRACT</h1><p style="text-align: center">Ref. {{contract.ref}}</p>
<p><strong>Seller:</strong> {{party1.name}}, {{party1.idType}} No. {{party1.idNumber}}, born {{party1.dob}}, of {{party1.address}}, tel. {{party1.phone}}.</p>
<p><strong>Buyer:</strong> {{party2.name}}, {{party2.idType}} No. {{party2.idNumber}}, born {{party2.dob}}, of {{party2.address}}, tel. {{party2.phone}}.</p>
<h2>Article 1. Object of sale</h2><p>{{contract.subject}}</p>
<h2>Article 2. Price and payment</h2><p>The total price is <strong>{{contract.value}}</strong>, paid as follows: <mark>[deposit and instalments]</mark>.</p>
<h2>Article 3. Transfer</h2><p>The seller hands over the title documents and the property on full payment, on or before {{contract.startDate}}. Transfer tax is paid by <mark>[party]</mark>.</p>
<h2>Article 4. Seller's guarantees</h2><p>The seller guarantees the property is free of mortgage, lease or dispute, except as listed here: <mark>[none]</mark>.</p>
<h2>Article 5. Breach</h2><p>If the buyer withdraws, the deposit is forfeited. If the seller withdraws, the seller returns twice the deposit.</p>
<p>Seller: ____________________ &nbsp;&nbsp; Buyer: ____________________</p>`,
  },
  {
    id: "gift",
    name: "Gift contract",
    kh: "កិច្ចសន្យាអំណោយ",
    scope: "contract",
    contractType: "Gift",
    description: "Transfer of property without payment.",
    html: `${KINGDOM}<h1>GIFT CONTRACT</h1><p style="text-align: center">Ref. {{contract.ref}}</p>
<p><strong>Donor:</strong> {{party1.name}}, {{party1.idType}} No. {{party1.idNumber}}, born {{party1.dob}}, residing at {{party1.address}}.</p>
<p><strong>Donee:</strong> {{party2.name}}, {{party2.idType}} No. {{party2.idNumber}}, born {{party2.dob}}, residing at {{party2.address}}.</p>
<h2>Article 1. Property given</h2><p>{{contract.subject}}</p>
<h2>Article 2. Acceptance</h2><p>The donee accepts the gift. The transfer takes effect on {{contract.startDate}}.</p>
<h2>Article 3. Conditions</h2><p><mark>[Any condition, for example that the donor may keep living in the house for life]</mark></p>
<p>Donor: ____________________ &nbsp;&nbsp; Donee: ____________________<br>Certified by the Sangkat chief: ____________________</p>`,
  },
  {
    id: "loan",
    name: "Loan contract",
    kh: "កិច្ចសន្យាខ្ចីប្រាក់",
    scope: "contract",
    contractType: "Loan",
    description: "Lending money or an item, with repayment terms.",
    html: `${KINGDOM}<h1>LOAN CONTRACT</h1><p style="text-align: center">Ref. {{contract.ref}}</p>
<p><strong>Lender:</strong> {{party1.name}}, {{party1.idType}} No. {{party1.idNumber}}, of {{party1.address}}, tel. {{party1.phone}}.</p>
<p><strong>Borrower:</strong> {{party2.name}}, {{party2.idType}} No. {{party2.idNumber}}, of {{party2.address}}, tel. {{party2.phone}}.</p>
<h2>Article 1. Amount</h2><p>The lender lends the borrower <strong>{{contract.value}}</strong>. {{contract.subject}}</p>
<h2>Article 2. Interest and repayment</h2><p>Interest of <mark>[rate]</mark> per year. Repayment in <mark>[number]</mark> monthly instalments from {{contract.startDate}} until {{contract.endDate}}.</p>
<h2>Article 3. Security</h2><p><mark>[Collateral, if any]</mark></p>
<h2>Article 4. Late payment</h2><p>Any instalment more than 30 days late makes the whole balance due at once.</p>
<p>Lender: ____________________ &nbsp;&nbsp; Borrower: ____________________</p>`,
  },
  {
    id: "service",
    name: "Service contract",
    kh: "កិច្ចសន្យាសេវាកម្ម",
    scope: "contract",
    contractType: "Service",
    description: "Hiring a company or person to do work.",
    html: `${KINGDOM}<h1>SERVICE CONTRACT</h1><p style="text-align: center">Ref. {{contract.ref}}</p>
<p><strong>Service provider:</strong> {{party1.name}}, {{party1.address}}, tel. {{party1.phone}}.</p>
<p><strong>Customer:</strong> {{party2.name}}, {{party2.address}}, tel. {{party2.phone}}.</p>
<h2>Article 1. Services</h2><p>{{contract.subject}}</p>
<h2>Article 2. Fee</h2><p><strong>{{contract.value}}</strong>, invoiced monthly, payable within 15 days. Prices exclude 10% VAT.</p>
<h2>Article 3. Term</h2><p>From {{contract.startDate}} to {{contract.endDate}}, renewable by written agreement.</p>
<h2>Article 4. Confidentiality</h2><p>Each party keeps the other's information confidential during and after the contract.</p>
<p>Provider: ____________________ &nbsp;&nbsp; Customer: ____________________</p>`,
  },
  {
    id: "employment",
    name: "Employment contract",
    kh: "កិច្ចសន្យាការងារ",
    scope: "contract",
    contractType: "Employment",
    description: "Fixed duration or undetermined duration job.",
    html: `${KINGDOM}<h1>EMPLOYMENT CONTRACT</h1><p style="text-align: center">Ref. {{contract.ref}}</p>
<p><strong>Employer:</strong> {{party1.name}}, {{party1.address}}.</p>
<p><strong>Employee:</strong> {{party2.name}}, {{party2.idType}} No. {{party2.idNumber}}, born {{party2.dob}}, of {{party2.address}}.</p>
<h2>Article 1. Position</h2><p>{{contract.subject}}</p>
<h2>Article 2. Duration</h2><p>From {{contract.startDate}} <mark>[until {{contract.endDate}} / for an undetermined duration]</mark>, with a probation period of <mark>[number]</mark> months.</p>
<h2>Article 3. Wages</h2><p>Monthly wage of <strong>{{contract.value}}</strong>, paid twice a month, plus benefits under the Labour Law.</p>
<h2>Article 4. Working hours and leave</h2><p>8 hours per day, 48 hours per week. Annual leave and public holidays as provided by law.</p>
<p>Employer: ____________________ &nbsp;&nbsp; Employee: ____________________</p>`,
  },
  {
    id: "poa-general",
    name: "General power of attorney",
    kh: "លិខិតប្រគល់សិទ្ធិ",
    scope: "contract",
    contractType: "Power of attorney",
    description: "Let someone act on the principal's behalf.",
    html: `${KINGDOM}<h1>POWER OF ATTORNEY</h1><p style="text-align: center">Ref. {{contract.ref}}</p>
<p>I, <strong>{{party1.name}}</strong>, {{party1.idType}} No. {{party1.idNumber}}, born {{party1.dob}}, residing at {{party1.address}},</p>
<p>appoint <strong>{{party2.name}}</strong>, {{party2.idType}} No. {{party2.idNumber}}, residing at {{party2.address}},</p>
<p>to act on my behalf for the following: {{contract.subject}}</p>
<p>Valid from {{contract.startDate}} until {{contract.endDate}} or until revoked in writing.</p>
<p>Principal: ____________________ &nbsp;&nbsp; Attorney-in-fact: ____________________</p>`,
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
    "client.dob": client?.dob ? fmtDate(client.dob) : undefined,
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
    "contract.startDate": contract?.startDate ? fmtDate(contract.startDate) : undefined,
    "contract.endDate": contract?.endDate ? fmtDate(contract.endDate) : undefined,
    today: fmtDate(new Date().toISOString()),
  };
  for (const [i, p] of [p1, p2].entries()) {
    if (!p) continue;
    const k = `party${i + 1}`;
    map[`${k}.name`] = p.name;
    map[`${k}.idType`] = p.idType;
    map[`${k}.idNumber`] = p.idNumber;
    map[`${k}.dob`] = p.dob ? fmtDate(p.dob) : undefined;
    map[`${k}.address`] = p.address;
    map[`${k}.phone`] = p.phone;
  }
  return html.replace(/\{\{([\w.]+)\}\}/g, (_, key: string) => {
    const v = map[key];
    return v ? escapeHtml(v) : `<mark>[${key}]</mark>`;
  });
}

function escapeHtml(s: string) {
  return s.replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]!);
}
