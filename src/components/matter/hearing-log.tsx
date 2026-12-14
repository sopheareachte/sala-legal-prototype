"use client";

import React, { useMemo, useState } from "react";
import { format } from "date-fns";
import { CalendarPlus, Gavel, Pencil } from "lucide-react";
import { toast } from "sonner";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Checkbox } from "@/components/ui/checkbox";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Textarea } from "@/components/ui/textarea";
import { EmptyState, Field, Optional } from "@/components/common";
import { HOLIDAYS_SKIPPED, isWeekend, lastDay, relLabel, ruleLength, rulesFor } from "@/lib/deadlines";
import { fmtDate, fmtTime, uid } from "@/lib/format";
import { useLang, useT } from "@/lib/i18n";
import { useDB } from "@/lib/store";
import type { CalEvent, CaseStatus, HearingOutcome, HearingResult } from "@/lib/types";
import { cn } from "@/lib/utils";

type T = ReturnType<typeof useT>;

export const HEARING_RESULTS: HearingResult[] = ["Adjourned", "Heard", "Decision given", "Settled", "Withdrawn", "Did not take place"];

const RESULT_VARIANT: Record<HearingResult, React.ComponentProps<typeof Badge>["variant"]> = {
  Adjourned: "warning",
  Heard: "secondary",
  "Decision given": "info",
  Settled: "success",
  Withdrawn: "outline",
  "Did not take place": "outline",
};

const FAVOUR_LABEL: Record<NonNullable<HearingOutcome["inFavour"]>, string> = {
  Yes: "In our client's favour",
  No: "Not in our client's favour",
  Partly: "Partly in our client's favour",
};
const FAVOUR_VARIANT: Record<NonNullable<HearingOutcome["inFavour"]>, React.ComponentProps<typeof Badge>["variant"]> = {
  Yes: "success",
  No: "destructive",
  Partly: "warning",
};

export function HearingResultBadge({ outcome }: { outcome: HearingOutcome }) {
  const t = useT();
  return (
    <span className="inline-flex flex-wrap items-center gap-1">
      <Badge variant={RESULT_VARIANT[outcome.result]}>{t(outcome.result)}</Badge>
      {outcome.result === "Decision given" && outcome.inFavour && (
        <Badge variant={FAVOUR_VARIANT[outcome.inFavour]}>{t(FAVOUR_LABEL[outcome.inFavour])}</Badge>
      )}
    </span>
  );
}

/** Has the hearing's date and time gone by? */
export function isPastHearing(e: Pick<CalEvent, "date" | "time">) {
  return `${e.date} ${e.time || "23:59"}` < format(new Date(), "yyyy-MM-dd HH:mm");
}

const byDate = (a: CalEvent, b: CalEvent) => (a.date + (a.time ?? "")).localeCompare(b.date + (b.time ?? ""));

/** "Hearings" tab on a case: every hearing, its outcome, and what follows from it. */
export function HearingLog({ caseId }: { caseId: string }) {
  const t = useT();
  const { db, can } = useDB();
  const canRecord = can("calendar.edit");
  const [recording, setRecording] = useState<{ event: CalEvent; stage?: Stage } | null>(null);

  const hearings = useMemo(
    () => db.events.filter((e) => e.kind === "Hearing" && e.parentType === "case" && e.parentId === caseId).sort(byDate),
    [db.events, caseId]
  );
  const past = hearings.filter(isPastHearing);
  const upcoming = hearings.filter((e) => !isPastHearing(e));
  const last = past[past.length - 1];
  const next = upcoming[0];
  const missing = past.filter((e) => !e.outcome).length;

  if (hearings.length === 0) {
    return <EmptyState icon={Gavel} title={t("No hearings yet")} description={t("Add hearings in the Calendar tab. Their outcomes are recorded here.")} />;
  }

  return (
    <div className="grid gap-4">
      <div className="grid gap-3 sm:grid-cols-2">
        <Card className="gap-1 py-3">
          <CardContent className="px-4">
            <p className="text-xs text-muted-foreground">{t("Last hearing")}</p>
            {last ? (
              <>
                <p className="mt-0.5 font-medium">
                  <span className="tabular-nums">{fmtDate(last.date)}</span> <span className="text-sm font-normal text-muted-foreground">· {relLabel(last.date, t)}</span>
                </p>
                <p className="truncate text-sm text-muted-foreground">{last.title}</p>
                <div className="mt-1.5">
                  {last.outcome ? <HearingResultBadge outcome={last.outcome} /> : <Badge variant="warning">{t("Outcome not recorded")}</Badge>}
                </div>
              </>
            ) : (
              <p className="mt-0.5 text-sm text-muted-foreground">{t("None yet")}</p>
            )}
          </CardContent>
        </Card>
        <Card className="gap-1 py-3">
          <CardContent className="px-4">
            <p className="text-xs text-muted-foreground">{t("Next hearing")}</p>
            {next ? (
              <>
                <p className="mt-0.5 font-medium">
                  <span className="tabular-nums">{fmtDate(next.date)}</span>
                  {next.time && <span className="tabular-nums"> · {fmtTime(next.time)}</span>}{" "}
                  <span className="text-sm font-normal text-muted-foreground">· {relLabel(next.date, t)}</span>
                </p>
                <p className="truncate text-sm text-muted-foreground">{next.title}</p>
                {next.location && <p className="truncate text-sm text-muted-foreground">{next.location}</p>}
              </>
            ) : (
              <p className="mt-0.5 text-sm text-muted-foreground">{t("None scheduled")}</p>
            )}
          </CardContent>
        </Card>
      </div>

      {missing > 0 && (
        <p className="rounded-md bg-warning/15 px-3 py-2 text-sm text-warning-foreground">
          {missing === 1 ? t("1 past hearing has no outcome recorded.") : t("{n} past hearings have no outcome recorded.", { n: missing })}
        </p>
      )}

      <Card className="gap-0 py-0">
        <ul className="divide-y">
          {hearings.map((e) => (
            <HearingRow key={e.id} e={e} canRecord={canRecord} onRecord={(stage) => setRecording({ event: e, stage })} />
          ))}
        </ul>
      </Card>

      <OutcomeDialog event={recording?.event ?? null} initialStage={recording?.stage} onClose={() => setRecording(null)} />
    </div>
  );
}

function HearingRow({ e, canRecord, onRecord }: { e: CalEvent; canRecord: boolean; onRecord: (stage?: Stage) => void }) {
  const t = useT();
  const { db, legalCase } = useDB();
  const past = isPastHearing(e);
  const overdue = past && !e.outcome;
  const nextEv = e.outcome?.nextEventId ? db.events.find((x) => x.id === e.outcome?.nextEventId) : undefined;
  const deadlines = db.events.filter((x) => x.kind === "Deadline" && x.fromEventId === e.id).sort(byDate);
  const rules = rulesFor(legalCase(e.parentId)?.type, db.firm);
  const canAddDeadlines = canRecord && e.outcome?.result === "Decision given" && rules.length > 0 && deadlines.length < rules.length;

  return (
    <li className={cn("flex flex-col gap-3 px-4 py-3 sm:flex-row sm:items-start", overdue && "bg-warning/10")}>
      <div className="flex shrink-0 gap-2 text-sm sm:w-32 sm:flex-col sm:gap-0">
        <span className="font-semibold tabular-nums">{fmtDate(e.date)}</span>
        <span className="text-muted-foreground tabular-nums">{e.time ? fmtTime(e.time) : t("All day")}</span>
        <span className="text-xs text-muted-foreground">{relLabel(e.date, t)}</span>
      </div>
      <div className="min-w-0 flex-1">
        <p className="text-sm font-medium">{e.title}</p>
        {e.location && (
          <p className="mt-0.5 inline-flex items-center gap-1 text-xs text-muted-foreground">
            <Gavel className="size-3.5" /> {e.location}
          </p>
        )}
        {e.outcome ? (
          <div className="mt-2 grid gap-1">
            <HearingResultBadge outcome={e.outcome} />
            {e.outcome.note && <p className="text-sm text-muted-foreground">{e.outcome.note}</p>}
            {e.outcome.result === "Decision given" && e.outcome.decisionDate && (
              <p className="text-xs text-muted-foreground">{t("Decision dated {date}", { date: fmtDate(e.outcome.decisionDate) })}</p>
            )}
            {nextEv && (
              <p className="text-xs text-muted-foreground">
                {t("Next hearing")}: <span className="font-medium text-foreground tabular-nums">{fmtDate(nextEv.date)}</span>
                {nextEv.time && <span className="tabular-nums"> · {fmtTime(nextEv.time)}</span>}
              </p>
            )}
            {deadlines.length > 0 && (
              <ul className="grid gap-0.5 text-xs text-muted-foreground">
                {deadlines.map((d) => (
                  <li key={d.id}>
                    {d.title} · <span className="font-medium text-foreground tabular-nums">{fmtDate(d.date)}</span> · {relLabel(d.date, t)}
                  </li>
                ))}
              </ul>
            )}
          </div>
        ) : past ? (
          <p className="mt-1 text-sm text-warning-foreground">{t("The outcome has not been recorded.")}</p>
        ) : (
          <div className="mt-2">
            <Badge variant="outline">{t("Upcoming")}</Badge>
          </div>
        )}
      </div>
      {canRecord && (past || e.outcome) && (
        <div className="flex shrink-0 flex-wrap gap-1">
          {canAddDeadlines && (
            <Button size="sm" variant="ghost" onClick={() => onRecord("deadlines")}>
              <CalendarPlus /> {t("Add court deadlines")}
            </Button>
          )}
          {e.outcome ? (
            <Button size="sm" variant="ghost" onClick={() => onRecord()}>
              <Pencil /> {t("Edit outcome")}
            </Button>
          ) : (
            <Button size="sm" onClick={() => onRecord()}>
              {t("Record outcome")}
            </Button>
          )}
        </div>
      )}
    </li>
  );
}

/* ---------- record outcome ---------- */

type Stage = "form" | "deadlines" | "status";

/** Record or edit what happened at a hearing. Used on the Hearings tab and from the calendar. */
export function OutcomeDialog({ event, initialStage, onClose }: { event: CalEvent | null; initialStage?: Stage; onClose: () => void }) {
  return (
    <Dialog open={!!event} onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="sm:max-w-lg">{event && <OutcomeFlow key={event.id} event={event} initialStage={initialStage ?? "form"} onClose={onClose} />}</DialogContent>
    </Dialog>
  );
}

const NEXT_FOR: HearingResult[] = ["Adjourned", "Heard"];

function OutcomeFlow({ event, initialStage, onClose }: { event: CalEvent; initialStage: Stage; onClose: () => void }) {
  const t = useT();
  const { lang } = useLang();
  const { db, me, can, patch, upsert, log, legalCase } = useDB();
  const lc = event.parentType === "case" ? legalCase(event.parentId) : undefined;
  const prev = event.outcome;
  const prevNext = prev?.nextEventId ? db.events.find((x) => x.id === prev.nextEventId) : undefined;

  const [stage, setStage] = useState<Stage>(initialStage);
  const [result, setResult] = useState<HearingResult | "">(prev?.result ?? "");
  const [note, setNote] = useState(prev?.note ?? "");
  const [nextDate, setNextDate] = useState(prevNext?.date ?? "");
  const [nextTime, setNextTime] = useState(prevNext?.time ?? event.time ?? "");
  const [nextLoc, setNextLoc] = useState(prevNext?.location ?? event.location ?? "");
  const [nextTitle, setNextTitle] = useState(prevNext?.title ?? event.title);
  const [decisionDate, setDecisionDate] = useState(prev?.decisionDate ?? event.date);
  const [inFavour, setInFavour] = useState<HearingOutcome["inFavour"]>(prev?.inFavour);
  const [suggest, setSuggest] = useState<CaseStatus | null>(null);

  const rules = rulesFor(lc?.type, db.firm);
  const existing = (ruleId: string) => db.events.some((x) => x.fromRuleId === ruleId && x.fromEventId === event.id);
  const [picked, setPicked] = useState<Record<string, boolean>>(() =>
    Object.fromEntries(rules.map((r) => [r.id, !existing(r.id) && prev?.inFavour !== "Yes"]))
  );

  const canSave = can("calendar.edit");
  const showNext = result !== "" && NEXT_FOR.includes(result);

  const statusSuggestion = (res: HearingResult, nextSet: boolean): CaseStatus | null => {
    if (!lc || !can("matters.edit")) return null;
    const to: CaseStatus | null = res === "Settled" || res === "Withdrawn" ? "Closed" : nextSet ? "Hearing scheduled" : null;
    return to && to !== lc.status ? to : null;
  };

  const save = () => {
    if (!result) return toast.error(t("Choose what happened"));
    if (result === "Decision given") {
      if (!decisionDate) return toast.error(t("Enter the date of the decision"));
      if (!inFavour) return toast.error(t("Say whether the decision was in our client's favour"));
    }
    let nextEventId: string | undefined;
    if (showNext && nextDate) {
      if (nextDate <= event.date) return toast.error(t("The next hearing must be after this one"));
      if (!nextTitle.trim()) return toast.error(t("Give the next hearing a title"));
      if (prevNext) {
        if (!patch("events", prevNext.id, { date: nextDate, time: nextTime || undefined, location: nextLoc, title: nextTitle.trim() })) return;
        nextEventId = prevNext.id;
      } else {
        const ne: CalEvent = {
          id: uid("e"),
          parentType: event.parentType,
          parentId: event.parentId,
          title: nextTitle.trim(),
          kind: "Hearing",
          date: nextDate,
          time: nextTime || undefined,
          location: nextLoc,
          remind: event.remind,
          fromEventId: event.id,
        };
        if (!upsert("events", ne)) return;
        nextEventId = ne.id;
      }
    } else if (showNext && prevNext) {
      // Keep the link to a next hearing made earlier; it is changed or deleted in the calendar.
      nextEventId = prevNext.id;
    }
    const outcome: HearingOutcome = {
      result,
      note: note.trim() || undefined,
      inFavour: result === "Decision given" ? inFavour : undefined,
      decisionDate: result === "Decision given" ? decisionDate : undefined,
      nextEventId,
      recordedBy: me.id,
      recordedAt: new Date().toISOString(),
    };
    if (!patch("events", event.id, { outcome })) return;
    const where = event.parentType && event.parentId ? `${event.parentType}-${event.parentId}` : "calendar";
    log(`Hearing outcome recorded: ${result} (${event.title})`, "case", where);
    toast.success(nextEventId && !prevNext ? t("Outcome saved. Next hearing added to the calendar.") : t("Outcome saved"));

    if (result === "Decision given" && rules.length > 0) {
      setPicked(Object.fromEntries(rules.map((r) => [r.id, !existing(r.id) && inFavour !== "Yes"])));
      setStage("deadlines");
      return;
    }
    const s = statusSuggestion(result, !!nextEventId);
    if (s) {
      setSuggest(s);
      setStage("status");
      return;
    }
    onClose();
  };

  if (stage === "deadlines") {
    const from = decisionDate || event.date;
    return (
      <DeadlineStep
        t={t}
        rules={rules}
        from={from}
        existing={existing}
        picked={picked}
        onPick={(id, v) => setPicked((p) => ({ ...p, [id]: v }))}
        caseType={lc?.type}
        canAdd={canSave}
        onSkip={onClose}
        onAdd={() => {
          const chosen = rules.filter((r) => picked[r.id] && !existing(r.id));
          if (!chosen.length) return onClose();
          let n = 0;
          for (const r of chosen) {
            const label = lang === "km" && r.labelKh ? r.labelKh : r.label;
            const ev: CalEvent = {
              id: uid("e"),
              parentType: event.parentType,
              parentId: event.parentId,
              title: t("Last day: {label}", { label }),
              kind: "Deadline",
              date: lastDay(r, from),
              remind: "3 days before",
              notes: t("Counted {length} from the decision of {date}. Check against the procedure code and the date the judgment was served.", {
                length: ruleLength(r, t),
                date: fmtDate(from),
              }),
              fromRuleId: r.id,
              fromEventId: event.id,
            };
            if (upsert("events", ev)) n++;
          }
          if (n) {
            log(`${n} court deadline${n === 1 ? "" : "s"} added from the decision in ${event.title}`, "case", event.parentId ? `${event.parentType}-${event.parentId}` : "calendar");
            toast.success(n === 1 ? t("1 deadline added to the calendar") : t("{n} deadlines added to the calendar", { n }));
          }
          onClose();
        }}
      />
    );
  }

  if (stage === "status" && suggest && lc) {
    return (
      <>
        <DialogHeader>
          <DialogTitle>{t("Change the case status?")}</DialogTitle>
          <DialogDescription>
            {t("{ref} is {from}. Based on this outcome it could be {to}.", { ref: lc.ref, from: t(lc.status), to: t(suggest) })}
          </DialogDescription>
        </DialogHeader>
        <DialogFooter>
          <Button variant="outline" onClick={onClose}>
            {t("Keep as {status}", { status: t(lc.status) })}
          </Button>
          <Button
            onClick={() => {
              if (patch("cases", lc.id, { status: suggest })) {
                log(`${lc.ref} status changed to ${suggest}`, "case", `case-${lc.id}`);
                toast.success(t("Case status changed to {status}", { status: t(suggest) }));
              }
              onClose();
            }}
          >
            {t("Change to {status}", { status: t(suggest) })}
          </Button>
        </DialogFooter>
      </>
    );
  }

  return (
    <>
      <DialogHeader>
        <DialogTitle>{prev ? t("Edit outcome") : t("Record outcome")}</DialogTitle>
        <DialogDescription>
          {event.title} · <span className="tabular-nums">{fmtDate(event.date)}</span>
        </DialogDescription>
      </DialogHeader>
      <form
        className="grid gap-4"
        onSubmit={(ev) => {
          ev.preventDefault();
          save();
        }}
      >
        <Field label={t("What happened")}>
          <Select value={result} onValueChange={(v) => setResult(v as HearingResult)}>
            <SelectTrigger aria-label={t("What happened")}>
              <SelectValue placeholder={t("Choose")} />
            </SelectTrigger>
            <SelectContent>
              {HEARING_RESULTS.map((r) => (
                <SelectItem key={r} value={r}>
                  {t(r)}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </Field>

        {result === "Decision given" && (
          <div className="grid gap-4 sm:grid-cols-2">
            <Field label={t("Date of the decision")} htmlFor="oc-ddate" hint={t("Deadlines are counted from this date.")}>
              <Input id="oc-ddate" type="date" value={decisionDate} onChange={(x) => setDecisionDate(x.target.value)} />
            </Field>
            <Field label={t("In our client's favour")}>
              <div className="flex gap-1" role="radiogroup" aria-label={t("In our client's favour")}>
                {(["Yes", "No", "Partly"] as const).map((v) => (
                  <Button
                    key={v}
                    type="button"
                    role="radio"
                    aria-checked={inFavour === v}
                    size="sm"
                    variant={inFavour === v ? "secondary" : "outline"}
                    className="flex-1"
                    onClick={() => setInFavour(v)}
                  >
                    {t(v)}
                  </Button>
                ))}
              </div>
            </Field>
          </div>
        )}

        <Field label={<>{t("Note")} <Optional /></>} htmlFor="oc-note">
          <Textarea
            id="oc-note"
            rows={3}
            value={note}
            onChange={(x) => setNote(x.target.value)}
            placeholder={result === "Adjourned" ? t("Why it was adjourned, what the court asked for") : t("What the court decided or asked for")}
          />
        </Field>

        {showNext && (
          <fieldset className="grid gap-3 rounded-lg border p-3">
            <legend className="px-1 text-sm font-medium">{t("Next hearing")}</legend>
            <p className="-mt-1 text-xs text-muted-foreground">
              {prevNext ? t("Changes the next hearing already in the calendar.") : t("Leave the date empty if the court has not set one yet.")}
            </p>
            <div className="grid grid-cols-2 gap-3">
              <Field label={t("Date")} htmlFor="oc-ndate">
                <Input id="oc-ndate" type="date" min={event.date} value={nextDate} onChange={(x) => setNextDate(x.target.value)} />
              </Field>
              <Field label={t("Time")} htmlFor="oc-ntime">
                <Input id="oc-ntime" type="time" value={nextTime} onChange={(x) => setNextTime(x.target.value)} />
              </Field>
            </div>
            {nextDate && (
              <>
                <Field label={t("Title")} htmlFor="oc-ntitle">
                  <Input id="oc-ntitle" value={nextTitle} onChange={(x) => setNextTitle(x.target.value)} />
                </Field>
                <Field label={t("Location")} htmlFor="oc-nloc">
                  <Input id="oc-nloc" value={nextLoc} onChange={(x) => setNextLoc(x.target.value)} placeholder={t("Court and room")} />
                </Field>
              </>
            )}
          </fieldset>
        )}

        {!canSave && <p className="text-sm text-muted-foreground">{t("You can't change calendar events with your access level.")}</p>}
        <DialogFooter>
          <Button type="button" variant="outline" onClick={onClose}>
            {t("Cancel")}
          </Button>
          <Button type="submit" disabled={!canSave}>
            {t("Save outcome")}
          </Button>
        </DialogFooter>
      </form>
    </>
  );
}

function DeadlineStep({
  t,
  rules,
  from,
  existing,
  picked,
  onPick,
  caseType,
  canAdd,
  onSkip,
  onAdd,
}: {
  t: T;
  rules: ReturnType<typeof rulesFor>;
  from: string;
  existing: (ruleId: string) => boolean;
  picked: Record<string, boolean>;
  onPick: (id: string, v: boolean) => void;
  caseType?: string;
  canAdd: boolean;
  onSkip: () => void;
  onAdd: () => void;
}) {
  const { lang } = useLang();
  const count = rules.filter((r) => picked[r.id] && !existing(r.id)).length;
  return (
    <>
      <DialogHeader>
        <DialogTitle>{t("Court deadlines")}</DialogTitle>
        <DialogDescription>
          {t("Counted from the decision of {date}.", { date: fmtDate(from) })} {caseType && t("Rules for {type} cases.", { type: t(caseType) })}
        </DialogDescription>
      </DialogHeader>
      <ul className="divide-y rounded-lg border">
        {rules.map((r) => {
          const day = lastDay(r, from);
          const done = existing(r.id);
          const id = `dl-${r.id}`;
          return (
            <li key={r.id} className="flex items-start gap-3 p-3">
              <Checkbox id={id} className="mt-0.5" checked={done || !!picked[r.id]} disabled={done} onCheckedChange={(v) => onPick(r.id, !!v)} />
              <label htmlFor={id} className="min-w-0 flex-1 cursor-pointer text-sm">
                <span className="block font-medium">{lang === "km" && r.labelKh ? r.labelKh : r.label}</span>
                <span className="block text-muted-foreground">
                  {ruleLength(r, t)} · {t("last day")} <span className="font-medium text-foreground tabular-nums">{fmtDate(day, "EEE d MMM yyyy")}</span> · {relLabel(day, t)}
                </span>
                {isWeekend(day) && <span className="block text-xs text-warning-foreground">{t("Falls on a weekend. Check whether it moves to the next working day.")}</span>}
                {done && <span className="block text-xs text-muted-foreground">{t("Already in the calendar")}</span>}
              </label>
            </li>
          );
        })}
      </ul>
      <p className="text-xs text-muted-foreground">
        {t("Days are the firm's settings. Check them against the procedure code and the date the judgment was served.")}
        {!HOLIDAYS_SKIPPED && rules.some((r) => r.count === "working") && <> {t("Working days skip Saturdays and Sundays only, not public holidays.")}</>}
      </p>
      <DialogFooter>
        <Button variant="outline" onClick={onSkip}>
          {t("Skip")}
        </Button>
        <Button onClick={onAdd} disabled={!canAdd || count === 0}>
          <CalendarPlus /> {count > 1 ? t("Add {n} to calendar", { n: count }) : t("Add to calendar")}
        </Button>
      </DialogFooter>
    </>
  );
}
