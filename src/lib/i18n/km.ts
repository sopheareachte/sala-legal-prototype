// Khmer interface text, keyed by the exact English text passed to t().
// Each area of the app keeps its own file so the dictionaries stay readable.
// KM_COMMON comes last: it holds the shared words (Save, Cancel, Client…), so the same
// English word reads the same everywhere.
import { KM_COMMON } from "./km-common";
import { KM_BILLING } from "./km-billing";
import { KM_MATTERS } from "./km-matters";
import { KM_INTAKE } from "./km-intake";
import { KM_TELEGRAM } from "./km-telegram";
import { KM_CASES } from "./km-cases";
import { KM_CONTRACTS } from "./km-contracts";
import { KM_FIRM } from "./km-firm";
import { KM_LIBRARY } from "./km-library";
import { KM_CHECKLIST } from "./km-checklist";

export const KM: Record<string, string> = {
  ...KM_BILLING,
  ...KM_MATTERS,
  ...KM_INTAKE,
  ...KM_TELEGRAM,
  ...KM_CASES,
  ...KM_CONTRACTS,
  ...KM_FIRM,
  ...KM_LIBRARY,
  ...KM_CHECKLIST,
  ...KM_COMMON,
};
