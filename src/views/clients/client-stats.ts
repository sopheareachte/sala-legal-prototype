import { balanceUSD } from "@/lib/payments";
import type { Client, DB } from "@/lib/types";

/** Cases, contracts and money owed for one client. */
export function clientStats(db: DB, c: Client) {
  const cases = db.cases.filter((k) => k.clientId === c.id);
  const contracts = db.contracts.filter(
    (k) => k.clientId === c.id || (!!c.idNumber && k.parties.some((p) => p.idNumber === c.idNumber))
  );
  const invoices = db.invoices.filter((i) => i.clientId === c.id);
  // What is still owed on issued invoices, counting partial payments.
  const outstanding = invoices
    .filter((i) => i.status !== "Draft")
    .reduce((s, i) => s + balanceUSD(i, db.firm.khrRate), 0);
  const openCases = cases.filter((k) => k.status !== "Closed");
  const openContracts = contracts.filter((k) => k.status !== "Signed" && k.status !== "Expired");
  const lastActivity = db.activity.find((a) => a.text.includes(c.name))?.at;
  return { cases, contracts, invoices, outstanding, openCases, openContracts, lastActivity };
}
