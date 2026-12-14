"use client";

import { useId, useMemo, useState } from "react";
import { CircleCheck, TriangleAlert } from "lucide-react";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Badge } from "@/components/ui/badge";
import { Checkbox } from "@/components/ui/checkbox";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { type ConflictMatch, type ConflictQuery } from "@/lib/conflicts";
import { fmtDate } from "@/lib/format";
import { useT } from "@/lib/i18n";
import { useDB } from "@/lib/store";
import type { AccessLevel, ConflictCheck, ID } from "@/lib/types";
import { cn } from "@/lib/utils";

/** Only partners and attorneys may decide that a possible conflict is not a conflict. */
export function canClearConflicts(access?: AccessLevel) {
  return access === "Partner" || access === "Attorney";
}

/** The record saved on a case, contract or consultation. */
export function conflictCheckRecord(matches: ConflictMatch[], cleared: boolean, by?: ID, note?: string): ConflictCheck {
  const serious = matches.some((m) => m.serious);
  return {
    at: new Date().toISOString(),
    by,
    result: !serious ? "clear" : cleared ? "cleared" : "flagged",
    matches: matches.length,
    note: note?.trim() || undefined,
  };
}

export interface ConflictState {
  matches: ConflictMatch[];
  serious: ConflictMatch[];
  /** True once something has been typed to check. */
  checked: boolean;
  /** A partner or attorney ticked "no conflict" for the serious matches shown now. */
  cleared: boolean;
  note: string;
  setCleared: (v: boolean) => void;
  setNote: (v: string) => void;
  /** Serious matches that nobody has cleared yet: saving should wait. */
  blocked: boolean;
  mayClear: boolean;
  /** The ConflictCheck to store with the record. */
  record: () => ConflictCheck;
}

/**
 * Runs the conflict check live as the form changes. The "no conflict" tick belongs to the
 * serious matches it was given for: when they change, it has to be ticked again.
 */
export function useConflictCheck(query: ConflictQuery, opts?: { initiallyCleared?: boolean; initialNote?: string }): ConflictState {
  const { db, me, access, checkConflicts } = useDB();
  const key = JSON.stringify(query);
  const matches = useMemo(
    () => checkConflicts(JSON.parse(key) as ConflictQuery),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [db, key]
  );
  const serious = matches.filter((m) => m.serious);
  const seriousKey = serious.map((m) => `${m.query}|${m.detail}`).join("\n");
  const [ack, setAck] = useState(() => ({ key: opts?.initiallyCleared ? seriousKey : "", cleared: !!opts?.initiallyCleared }));
  const [note, setNote] = useState(opts?.initialNote ?? "");
  const cleared = serious.length > 0 && ack.cleared && ack.key === seriousKey;
  const checked = [...query.forNames, ...query.againstNames, ...(query.idNumbers ?? [])].some((x) => x && x.trim().length >= 3);
  const mayClear = canClearConflicts(access);
  return {
    matches,
    serious,
    checked,
    cleared,
    note,
    setCleared: (v) => setAck({ key: seriousKey, cleared: v && mayClear }),
    setNote,
    blocked: serious.length > 0 && !cleared,
    mayClear,
    record: () => conflictCheckRecord(matches, cleared, me.id, note),
  };
}

function MatchLine({ m }: { m: ConflictMatch }) {
  const t = useT();
  const vars = m.vars ? { ...m.vars, ...(m.vars.role ? { role: t(m.vars.role) } : {}), ...(m.vars.date ? { date: fmtDate(m.vars.date) } : {}) } : undefined;
  const text = m.template ? t(m.template, vars) : m.detail;
  return (
    <li className="grid gap-0.5 py-2 first:pt-0 last:pb-0">
      <div className="flex flex-wrap items-center gap-1.5">
        <Badge variant={m.serious ? "warning" : "outline"}>{m.serious ? t("Possible conflict") : t("Related record")}</Badge>
        {m.link ? (
          <a href={`#${m.link}`} target="_blank" rel="noreferrer" className="font-medium text-foreground underline-offset-2 hover:underline">
            {text}
            <span className="sr-only"> ({t("opens in a new tab")})</span>
          </a>
        ) : (
          <span className="font-medium text-foreground">{text}</span>
        )}
      </div>
      <p className="text-xs text-muted-foreground">
        {m.on === "ID number" ? t("Matched on ID number {value}", { value: m.query }) : t("Matched on the name {value}", { value: m.query })}
      </p>
    </li>
  );
}

/**
 * Shows the result of a live conflict check: a quiet line when nothing matches, otherwise the
 * matches with a "no conflict" tick that only partners and attorneys can give.
 */
export function ConflictAlert({
  check,
  className,
  waitText,
}: {
  check: ConflictState;
  className?: string;
  /** What someone who can't clear it is told. */
  waitText?: string;
}) {
  const t = useT();
  const id = useId();
  if (!check.checked) return null;
  if (check.matches.length === 0)
    return (
      <p className={cn("flex items-center gap-1.5 text-xs text-muted-foreground", className)}>
        <CircleCheck className="size-3.5 shrink-0" />
        {t("No conflicts found with clients, opposing parties, contract parties or consultations")}
      </p>
    );
  const n = check.serious.length;
  return (
    <Alert variant={n ? "warning" : "default"} className={className}>
      <TriangleAlert />
      <AlertTitle className="line-clamp-none">
        {n
          ? n === 1
            ? t("1 possible conflict of interest")
            : t("{n} possible conflicts of interest", { n })
          : check.matches.length === 1
            ? t("1 related record")
            : t("{n} related records", { n: check.matches.length })}
      </AlertTitle>
      <AlertDescription className="text-foreground/90">
        <ul className="w-full divide-y">
          {check.matches.map((m, i) => (
            <MatchLine key={`${m.query}-${m.detail}-${i}`} m={m} />
          ))}
        </ul>
        {n > 0 && (
          <div className="mt-2 grid w-full gap-2 border-t pt-3">
            <div className="flex items-start gap-2">
              <Checkbox
                id={`${id}-ack`}
                checked={check.cleared}
                disabled={!check.mayClear}
                onCheckedChange={(v) => check.setCleared(v === true)}
                className="mt-0.5 bg-background"
              />
              <Label htmlFor={`${id}-ack`} className={cn("text-sm leading-snug font-normal", !check.mayClear && "text-muted-foreground")}>
                {t("I checked these and there is no conflict of interest")}
              </Label>
            </div>
            {!check.mayClear && <p className="text-xs">{waitText ?? t("A partner or attorney needs to clear this before it can be saved.")}</p>}
            <div className="grid gap-1">
              <Label htmlFor={`${id}-note`} className="text-xs font-normal text-muted-foreground">
                {t("Note on the check (optional)")}
              </Label>
              <Input
                id={`${id}-note`}
                value={check.note}
                onChange={(e) => check.setNote(e.target.value)}
                className="h-8 bg-background"
                placeholder={t("e.g. Different person with the same name")}
              />
            </div>
          </div>
        )}
      </AlertDescription>
    </Alert>
  );
}
