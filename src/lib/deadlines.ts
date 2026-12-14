// Court deadlines counted from a decision date, using the firm's own rules (Firm settings).
// Working days skip Saturdays and Sundays only. Cambodian public holidays are set each year by
// sub-decree and several follow the lunar calendar, so they are not built in: the UI says so.

import { addDays as addCalendarDays, differenceInCalendarDays, format, getDay, isValid, parseISO } from "date-fns";
import type { CaseType, DeadlineRule, Firm } from "./types";

type T = (en: string, vars?: Record<string, string | number>) => string;

/** True while public holidays are not part of the working-day count. */
export const HOLIDAYS_SKIPPED = false;

const iso = (dt: Date) => format(dt, "yyyy-MM-dd");

export function isWeekend(date: string) {
  const dt = parseISO(date);
  const wd = getDay(dt);
  return wd === 0 || wd === 6;
}

/**
 * Adds days to an ISO date. "calendar" counts every day; "working" counts Monday to Friday only,
 * starting the day after `from`.
 */
export function addDays(from: string, days: number, count: DeadlineRule["count"]): string {
  const start = parseISO(from);
  if (!isValid(start)) return from;
  if (count === "calendar") return iso(addCalendarDays(start, days));
  let dt = start;
  let left = days;
  while (left > 0) {
    dt = addCalendarDays(dt, 1);
    const wd = getDay(dt);
    if (wd !== 0 && wd !== 6) left--;
  }
  return iso(dt);
}

/** The firm's deadline rules that apply to a type of case. */
export function rulesFor(caseType: CaseType | undefined, firm: Pick<Firm, "deadlineRules">): DeadlineRule[] {
  if (!caseType) return [];
  return (firm.deadlineRules ?? []).filter((r) => r.caseTypes.includes(caseType));
}

/** Last day for a rule, counted from the decision date. */
export function lastDay(rule: DeadlineRule, decisionDate: string) {
  return addDays(decisionDate, rule.days, rule.count);
}

/** "Today", "In 3 days", "2 days ago", through the translator. */
export function relLabel(date: string | undefined, t: T) {
  if (!date) return "";
  const dt = parseISO(date);
  if (!isValid(dt)) return "";
  const n = differenceInCalendarDays(dt, new Date());
  if (n === 0) return t("Today");
  if (n === 1) return t("Tomorrow");
  if (n === -1) return t("Yesterday");
  return n > 0 ? t("In {n} days", { n }) : t("{n} days ago", { n: -n });
}

/** "30 calendar days" / "8 working days". */
export function ruleLength(rule: Pick<DeadlineRule, "days" | "count">, t: T) {
  return rule.count === "working" ? t("{n} working days", { n: rule.days }) : t("{n} calendar days", { n: rule.days });
}
