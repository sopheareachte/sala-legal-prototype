"use client";

import { useEffect, useMemo, useState, useSyncExternalStore } from "react";
import { format } from "date-fns";
import { Clock, Lock, Pencil, Play, Plus, Receipt, Square, Trash2 } from "lucide-react";
import { toast } from "sonner";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Switch } from "@/components/ui/switch";
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip";
import { EmptyState, Field, PersonAvatar } from "@/components/common";
import { fmtDate, money, todayISO, toUSD, uid } from "@/lib/format";
import { useT } from "@/lib/i18n";
import { RouteLink } from "@/lib/router";
import { useDB } from "@/lib/store";
import type { Currency, TimeEntry } from "@/lib/types";
import { cn } from "@/lib/utils";

type T = ReturnType<typeof useT>;
type ParentType = "case" | "contract";

export const EXPENSE_CATEGORIES = ["Court fee", "Translation", "Travel", "Expert report", "Notary", "Copies and printing", "Other"];

/* ---------- running timer, kept in localStorage so it survives reloads ---------- */

const TIMER_KEY = "sala-timer";
const TIMER_EVENT = "sala-timer";

interface RunningTimer {
  parentType: ParentType;
  parentId: string;
  staffId: string;
  /** Milliseconds since 1970. */
  startedAt: number;
}

function subscribeTimer(cb: () => void) {
  window.addEventListener("storage", cb);
  window.addEventListener(TIMER_EVENT, cb);
  return () => {
    window.removeEventListener("storage", cb);
    window.removeEventListener(TIMER_EVENT, cb);
  };
}

function readRaw() {
  try {
    return window.localStorage.getItem(TIMER_KEY);
  } catch {
    return null;
  }
}

function writeTimer(t: RunningTimer | null) {
  try {
    if (t) window.localStorage.setItem(TIMER_KEY, JSON.stringify(t));
    else window.localStorage.removeItem(TIMER_KEY);
  } catch {
    /* ignore */
  }
  window.dispatchEvent(new Event(TIMER_EVENT));
}

function parseTimer(raw: string | null): RunningTimer | null {
  if (!raw) return null;
  try {
    const t = JSON.parse(raw) as RunningTimer;
    return t && t.parentId && typeof t.startedAt === "number" ? t : null;
  } catch {
    return null;
  }
}

function useRunningTimer() {
  const raw = useSyncExternalStore(subscribeTimer, readRaw, () => null);
  return useMemo(() => parseTimer(raw), [raw]);
}

function elapsed(ms: number) {
  const s = Math.max(0, Math.floor(ms / 1000));
  const h = Math.floor(s / 3600);
  const m = Math.floor((s % 3600) / 60);
  return `${h}:${String(m).padStart(2, "0")}:${String(s % 60).padStart(2, "0")}`;
}

/** Hours rounded up to the next quarter hour, at least 0.25. */
function roundUpQuarter(ms: number) {
  return Math.max(0.25, Math.ceil(ms / 900000) / 4);
}

/* ---------- amounts ---------- */

export function entryAmount(e: TimeEntry) {
  return e.kind === "Time" ? (e.hours ?? 0) * e.rate : e.rate;
}

function hoursLabel(h: number, t: T) {
  return t("{n} h", { n: Number.isInteger(h) ? h : h.toFixed(2).replace(/0$/, "") });
}

type Filter = "all" | "unbilled" | "billed";

/** "Time & expenses" tab on a case or contract. */
export function TimePanel({ parentType, parentId }: { parentType: ParentType; parentId: string }) {
  const t = useT();
  const { db, me, can, staff, upsert, remove, legalCase, contract } = useDB();
  const canEdit = can("matters.edit");
  const canBilling = can("billing.view");
  const timer = useRunningTimer();
  const [filter, setFilter] = useState<Filter>("all");
  const [person, setPerson] = useState("all");
  const [editing, setEditing] = useState<{ entry: TimeEntry; isNew: boolean } | null>(null);
  const [now, setNow] = useState(0);

  useEffect(() => {
    if (!timer) return;
    const tick = () => setNow(Date.now());
    const id = window.setInterval(tick, 1000);
    const first = window.setTimeout(tick, 0);
    return () => {
      window.clearInterval(id);
      window.clearTimeout(first);
    };
  }, [timer]);

  const refOf = (pt: ParentType, id: string) => (pt === "case" ? legalCase(id)?.ref : contract(id)?.ref) ?? "";
  const rate = db.firm.khrRate || 4100;
  const usd = (e: TimeEntry) => toUSD(entryAmount(e), e.currency, rate);

  const entries = useMemo(
    () =>
      db.time
        .filter((e) => e.parentType === parentType && e.parentId === parentId)
        .sort((a, b) => b.date.localeCompare(a.date) || b.createdAt.localeCompare(a.createdAt)),
    [db.time, parentType, parentId]
  );

  const month = format(new Date(), "yyyy-MM");
  const summary = useMemo(() => {
    let hours = 0;
    let unbilledTime = 0;
    let unbilledExp = 0;
    let billed = 0;
    for (const e of entries) {
      const v = toUSD(entryAmount(e), e.currency, rate);
      if (e.kind === "Time" && e.date.startsWith(month)) hours += e.hours ?? 0;
      if (e.invoiceId) billed += v;
      else if (e.billable) {
        if (e.kind === "Time") unbilledTime += v;
        else unbilledExp += v;
      }
    }
    return { hours, unbilledTime, unbilledExp, billed };
  }, [entries, month, rate]);

  const people = useMemo(() => [...new Set(entries.map((e) => e.staffId))].map((id) => staff(id)).filter((s) => !!s), [entries, staff]);
  const shown = entries.filter(
    (e) =>
      (person === "all" || e.staffId === person) &&
      (filter === "all" || (filter === "billed" ? !!e.invoiceId : !e.invoiceId && e.billable))
  );

  if (!can("matters.view")) {
    return <p className="text-sm text-muted-foreground">{t("You don't have access to time and expenses on cases and contracts.")}</p>;
  }

  const defaultRate = (staffId: string) => staff(staffId)?.hourlyRate ?? db.firm.defaultHourlyRate ?? 0;

  const blank = (kind: TimeEntry["kind"], hours?: number, staffId = me.id): TimeEntry => ({
    id: uid("te"),
    parentType,
    parentId,
    kind,
    staffId,
    date: todayISO(),
    description: "",
    hours: kind === "Time" ? (hours ?? 1) : undefined,
    rate: kind === "Time" ? defaultRate(staffId) : 0,
    currency: "USD",
    category: kind === "Expense" ? "Court fee" : undefined,
    billable: true,
    createdAt: new Date().toISOString(),
  });

  const timerHere = !!timer && timer.parentType === parentType && timer.parentId === parentId;

  const startTimer = () => {
    if (!canEdit) return;
    writeTimer({ parentType, parentId, staffId: me.id, startedAt: Date.now() });
    toast(t("Timer started on {ref}", { ref: refOf(parentType, parentId) }));
  };
  const stopTimer = () => {
    if (!timer) return;
    const hours = roundUpQuarter(Date.now() - timer.startedAt);
    writeTimer(null);
    setEditing({ entry: blank("Time", hours, timer.staffId), isNew: true });
  };
  const discardTimer = () => {
    writeTimer(null);
    toast(t("Timer discarded"));
  };

  const save = (e: TimeEntry, isNew: boolean) => {
    if (!upsert("time", e)) return;
    toast.success(
      e.kind === "Time"
        ? isNew
          ? t("{hours} logged", { hours: hoursLabel(e.hours ?? 0, t) })
          : t("Time entry saved")
        : isNew
          ? t("Expense of {amount} added", { amount: money(e.rate, e.currency) })
          : t("Expense saved")
    );
    setEditing(null);
  };

  const del = (e: TimeEntry) => {
    if (!remove("time", e.id)) return;
    toast(e.kind === "Time" ? t("Time entry deleted") : t("Expense deleted"), {
      action: { label: t("Undo"), onClick: () => upsert("time", e) },
    });
  };

  const invoiceNo = (id?: string) => (id ? db.invoices.find((i) => i.id === id)?.number : undefined);

  return (
    <div className="grid gap-4">
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <Stat label={t("Hours this month")} value={hoursLabel(summary.hours, t)} />
        <Stat label={t("Unbilled time")} value={money(summary.unbilledTime)} />
        <Stat label={t("Unbilled expenses")} value={money(summary.unbilledExp)} />
        <Stat label={t("Billed")} value={money(summary.billed)} />
      </div>

      <div className="flex flex-col gap-3 rounded-lg border bg-muted/40 p-3 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex min-w-0 flex-wrap items-center gap-2 text-sm">
          {timer ? (
            <>
              <Clock className="size-4 text-primary" />
              <span className="font-mono font-medium tabular-nums" aria-live="off">
                {elapsed((now || timer.startedAt) - timer.startedAt)}
              </span>
              {timerHere ? (
                <span className="text-muted-foreground">
                  {t("Timer running for {name}", { name: staff(timer.staffId)?.name ?? "" })}
                </span>
              ) : (
                <span className="text-muted-foreground">
                  {t("Timer running on")}{" "}
                  <RouteLink to={`${timer.parentType}-${timer.parentId}`} className="font-mono text-primary underline-offset-2 hover:underline">
                    {refOf(timer.parentType, timer.parentId) || t("another matter")}
                  </RouteLink>
                </span>
              )}
            </>
          ) : (
            <span className="text-muted-foreground">{t("Log time as you go, or start the timer while you work.")}</span>
          )}
        </div>
        {canEdit && (
          <div className="flex flex-wrap gap-2">
            {timerHere ? (
              <>
                <Button size="sm" variant="ghost" onClick={discardTimer}>
                  {t("Discard")}
                </Button>
                <Button size="sm" onClick={stopTimer}>
                  <Square /> {t("Stop")}
                </Button>
              </>
            ) : (
              <Button size="sm" variant="outline" onClick={startTimer} disabled={!!timer} title={timer ? t("Stop the other timer first") : undefined}>
                <Play /> {t("Start timer")}
              </Button>
            )}
            <Button size="sm" variant="outline" onClick={() => setEditing({ entry: blank("Expense"), isNew: true })}>
              <Receipt /> {t("Add expense")}
            </Button>
            <Button size="sm" onClick={() => setEditing({ entry: blank("Time"), isNew: true })}>
              <Plus /> {t("Log time")}
            </Button>
          </div>
        )}
      </div>

      {canBilling && summary.unbilledTime + summary.unbilledExp > 0 && (
        <p className="text-sm text-muted-foreground">{t("To bill these, open the Billing tab and choose Add unbilled time and expenses.")}</p>
      )}

      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex flex-wrap gap-1" role="group" aria-label={t("Show")}>
          {(["all", "unbilled", "billed"] as const).map((f) => (
            <Button key={f} size="sm" variant={filter === f ? "secondary" : "ghost"} aria-pressed={filter === f} onClick={() => setFilter(f)}>
              {f === "all" ? t("All") : f === "unbilled" ? t("Unbilled") : t("Billed")}
            </Button>
          ))}
        </div>
        {people.length > 1 && (
          <Select value={person} onValueChange={setPerson}>
            <SelectTrigger size="sm" className="w-48" aria-label={t("Person")}>
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="all">{t("Everyone")}</SelectItem>
              {people.map((p) => (
                <SelectItem key={p.id} value={p.id}>
                  {p.name}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        )}
      </div>

      {shown.length === 0 ? (
        <EmptyState
          icon={Clock}
          title={entries.length ? t("Nothing matches these filters") : t("No time or expenses yet")}
          description={entries.length ? undefined : t("Log hours worked and money spent here, then add them to an invoice.")}
        />
      ) : (
        <Card className="gap-0 py-0">
          <ul className="divide-y">
            {shown.map((e) => {
              const who = staff(e.staffId);
              const inv = invoiceNo(e.invoiceId);
              const locked = !!e.invoiceId;
              return (
                <li key={e.id} className="flex items-start gap-3 px-4 py-3">
                  <PersonAvatar name={who?.name ?? "?"} photo={who?.photo} className="mt-0.5 size-7" />
                  <div className="min-w-0 flex-1">
                    <p className="text-sm leading-snug">{e.description || <span className="text-muted-foreground">{t("No description")}</span>}</p>
                    <p className="mt-1 flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-muted-foreground">
                      <span className="tabular-nums">{fmtDate(e.date)}</span>
                      <span>·</span>
                      <span>{who?.name ?? t("Former staff")}</span>
                      <span>·</span>
                      {e.kind === "Time" ? (
                        <span className="tabular-nums">
                          {hoursLabel(e.hours ?? 0, t)} × {money(e.rate)}
                        </span>
                      ) : (
                        <span>{t(e.category ?? "Other")}</span>
                      )}
                      {e.invoiceId ? (
                        canBilling ? (
                          <Badge variant="success" asChild>
                            <RouteLink to="billing" title={t("Open billing")}>
                              {inv ? t("Billed {number}", { number: inv }) : t("Billed")}
                            </RouteLink>
                          </Badge>
                        ) : (
                          <Badge variant="success">{inv ? t("Billed {number}", { number: inv }) : t("Billed")}</Badge>
                        )
                      ) : e.billable ? (
                        <Badge variant="warning">{t("Unbilled")}</Badge>
                      ) : (
                        <Badge variant="outline">{t("Not billable")}</Badge>
                      )}
                    </p>
                  </div>
                  <div className="flex shrink-0 items-center gap-1">
                    <span className="text-right text-sm font-medium tabular-nums">
                      {money(entryAmount(e), e.currency)}
                      {e.currency === "KHR" && <span className="block text-xs font-normal text-muted-foreground">≈ {money(usd(e))}</span>}
                    </span>
                    {canEdit &&
                      (locked ? (
                        <Tooltip>
                          <TooltipTrigger asChild>
                            <span
                              tabIndex={0}
                              className="flex size-8 items-center justify-center rounded-md text-muted-foreground outline-none focus-visible:ring-[3px] focus-visible:ring-ring/50"
                              aria-label={t("Locked: on invoice {number}. Take it off the invoice to change it.", { number: inv ?? "" })}
                            >
                              <Lock className="size-3.5" />
                            </span>
                          </TooltipTrigger>
                          <TooltipContent>{t("Locked: on invoice {number}. Take it off the invoice to change it.", { number: inv ?? "" })}</TooltipContent>
                        </Tooltip>
                      ) : (
                        <>
                          <Button variant="ghost" size="icon-sm" onClick={() => setEditing({ entry: e, isNew: false })} aria-label={t("Edit")}>
                            <Pencil className="size-3.5" />
                          </Button>
                          <Button variant="ghost" size="icon-sm" onClick={() => del(e)} aria-label={t("Delete")}>
                            <Trash2 className="size-3.5" />
                          </Button>
                        </>
                      ))}
                  </div>
                </li>
              );
            })}
          </ul>
        </Card>
      )}

      <Dialog open={!!editing} onOpenChange={(o) => !o && setEditing(null)}>
        <DialogContent>
          {editing && (
            <EntryForm
              key={editing.entry.id}
              entry={editing.entry}
              isNew={editing.isNew}
              defaultRate={defaultRate}
              onCancel={() => setEditing(null)}
              onSave={save}
            />
          )}
        </DialogContent>
      </Dialog>
    </div>
  );
}

function Stat({ label, value }: { label: string; value: string }) {
  return (
    <Card className="gap-1 py-3">
      <CardContent className="px-4">
        <p className="text-xs text-muted-foreground">{label}</p>
        <p className="mt-0.5 text-lg font-semibold tabular-nums">{value}</p>
      </CardContent>
    </Card>
  );
}

function EntryForm({
  entry,
  isNew,
  defaultRate,
  onCancel,
  onSave,
}: {
  entry: TimeEntry;
  isNew: boolean;
  defaultRate: (staffId: string) => number;
  onCancel: () => void;
  onSave: (e: TimeEntry, isNew: boolean) => void;
}) {
  const t = useT();
  const { db } = useDB();
  const [e, setE] = useState<TimeEntry>(entry);
  const [hours, setHours] = useState(String(entry.hours ?? 1));
  const [amount, setAmount] = useState(entry.kind === "Time" ? String(entry.rate) : entry.rate ? String(entry.rate) : "");
  const set = <K extends keyof TimeEntry>(k: K, v: TimeEntry[K]) => setE((x) => ({ ...x, [k]: v }));
  const isTime = e.kind === "Time";
  const people = db.staff.filter((s) => s.status !== "Inactive" || s.id === e.staffId);

  const switchKind = (kind: TimeEntry["kind"]) => {
    if (kind === e.kind) return;
    if (kind === "Time") {
      const r = defaultRate(e.staffId);
      setE((x) => ({ ...x, kind, currency: "USD", category: undefined, hours: Number(hours) || 1, rate: r }));
      setAmount(String(r));
    } else {
      setE((x) => ({ ...x, kind, hours: undefined, category: x.category ?? "Court fee" }));
      setAmount("");
    }
  };

  const submit = () => {
    const n = Number(amount);
    if (!e.description.trim()) return toast.error(isTime ? t("Say what the time was spent on") : t("Say what the expense was for"));
    if (isTime) {
      const h = Math.round(Number(hours) * 4) / 4;
      if (!(h > 0)) return toast.error(t("Enter the hours, in steps of 0.25"));
      if (!(n >= 0) || amount === "") return toast.error(t("Enter an hourly rate"));
      onSave({ ...e, description: e.description.trim(), hours: h, rate: n, currency: "USD" }, isNew);
    } else {
      if (!(n > 0)) return toast.error(t("Enter the amount"));
      onSave({ ...e, description: e.description.trim(), hours: undefined, rate: n }, isNew);
    }
  };

  const total = isTime ? (Number(hours) || 0) * (Number(amount) || 0) : Number(amount) || 0;

  return (
    <>
      <DialogHeader>
        <DialogTitle>
          {isNew ? (isTime ? t("Log time") : t("Add expense")) : isTime ? t("Edit time entry") : t("Edit expense")}
        </DialogTitle>
        <DialogDescription>{t("Billable entries can be added to an invoice from the Billing tab.")}</DialogDescription>
      </DialogHeader>
      <form
        className="grid gap-4"
        onSubmit={(ev) => {
          ev.preventDefault();
          submit();
        }}
      >
        {isNew && (
          <div className="flex gap-1 rounded-lg bg-muted p-1" role="group" aria-label={t("Type")}>
            {(["Time", "Expense"] as const).map((k) => (
              <button
                key={k}
                type="button"
                aria-pressed={e.kind === k}
                onClick={() => switchKind(k)}
                className={cn(
                  "flex-1 cursor-pointer rounded-md px-3 py-1.5 text-sm font-medium transition-colors outline-none focus-visible:ring-[3px] focus-visible:ring-ring/50",
                  e.kind === k ? "bg-background shadow-xs" : "text-muted-foreground hover:text-foreground"
                )}
              >
                {k === "Time" ? t("Time") : t("Expense")}
              </button>
            ))}
          </div>
        )}
        <div className="grid grid-cols-2 gap-4">
          <Field label={t("Date")} htmlFor="te-date">
            <Input id="te-date" type="date" value={e.date} onChange={(x) => set("date", x.target.value)} />
          </Field>
          <Field label={t("Who")}>
            <Select
              value={e.staffId}
              onValueChange={(v) => {
                set("staffId", v);
                if (isTime && isNew) setAmount(String(defaultRate(v)));
              }}
            >
              <SelectTrigger aria-label={t("Who")}>
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {people.map((s) => (
                  <SelectItem key={s.id} value={s.id}>
                    {s.name}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </Field>
          {isTime ? (
            <>
              <Field label={t("Hours")} htmlFor="te-hours" hint={t("In steps of 0.25 (15 minutes)")}>
                <Input id="te-hours" type="number" inputMode="decimal" min={0.25} step={0.25} value={hours} onChange={(x) => setHours(x.target.value)} />
                <div className="flex gap-1">
                  {[0.5, 1, 2].map((h) => (
                    <Button key={h} type="button" size="sm" variant={Number(hours) === h ? "secondary" : "outline"} className="h-7 px-2 text-xs" onClick={() => setHours(String(h))}>
                      {hoursLabel(h, t)}
                    </Button>
                  ))}
                </div>
              </Field>
              <Field label={t("Rate per hour (USD)")} htmlFor="te-rate">
                <Input id="te-rate" type="number" inputMode="decimal" min={0} step="any" value={amount} onChange={(x) => setAmount(x.target.value)} />
              </Field>
            </>
          ) : (
            <>
              <Field label={t("Category")} className="col-span-2 sm:col-span-1">
                <Select value={e.category ?? "Other"} onValueChange={(v) => set("category", v)}>
                  <SelectTrigger aria-label={t("Category")}>
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    {EXPENSE_CATEGORIES.map((c) => (
                      <SelectItem key={c} value={c}>
                        {t(c)}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </Field>
              <Field label={t("Amount")} htmlFor="te-amount" className="col-span-2 sm:col-span-1">
                <div className="flex gap-2">
                  <Input id="te-amount" type="number" inputMode="decimal" min={0} step="any" value={amount} onChange={(x) => setAmount(x.target.value)} />
                  <Select value={e.currency} onValueChange={(v) => set("currency", v as Currency)}>
                    <SelectTrigger className="w-24" aria-label={t("Currency")}>
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="USD">USD</SelectItem>
                      <SelectItem value="KHR">KHR</SelectItem>
                    </SelectContent>
                  </Select>
                </div>
              </Field>
            </>
          )}
        </div>
        <Field label={t("Description")} htmlFor="te-desc">
          <Input
            id="te-desc"
            autoFocus
            value={e.description}
            onChange={(x) => set("description", x.target.value)}
            placeholder={isTime ? t("e.g. Drafting the statement of claim") : t("e.g. Certified copies of the court file")}
          />
        </Field>
        <label className="flex cursor-pointer items-center justify-between gap-3 rounded-lg border p-3">
          <span className="text-sm">
            <span className="font-medium">{t("Billable")}</span>
            <span className="block text-muted-foreground">{t("Turn off for work the client is not charged for.")}</span>
          </span>
          <Switch checked={e.billable} onCheckedChange={(v) => set("billable", v)} />
        </label>
        <p className="text-sm text-muted-foreground">
          {t("Total")}: <span className="font-medium text-foreground tabular-nums">{money(total, isTime ? "USD" : e.currency)}</span>
        </p>
        <DialogFooter>
          <Button type="button" variant="outline" onClick={onCancel}>
            {t("Cancel")}
          </Button>
          <Button type="submit">{isNew ? (isTime ? t("Log time") : t("Add expense")) : t("Save changes")}</Button>
        </DialogFooter>
      </form>
    </>
  );
}
