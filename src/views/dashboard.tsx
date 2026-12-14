"use client";

import { useMemo, useState } from "react";
import { addDays, differenceInCalendarDays, format, parseISO } from "date-fns";
import {
  AlertTriangle,
  ArrowRight,
  Briefcase,
  ChevronRight,
  Clock,
  Clock3,
  FileSignature,
  FileText,
  ListTodo,
  MapPin,
  Receipt,
  UserPlus,
  Users,
} from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardAction,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Checkbox } from "@/components/ui/checkbox";
import { PersonAvatar, PriorityDot } from "@/components/common";
import { EVENT_TONE } from "@/components/matter/event-calendar";
import { CASE_STATUSES, CASE_TYPES, CONTRACT_STATUSES } from "@/lib/constants";
import {
  d as parseDate,
  fmtDate,
  fmtTime,
  isOverdue,
  money,
  todayISO,
} from "@/lib/format";
import { useLang, useT } from "@/lib/i18n";
import { balance, balanceUSD, isOpen, paidAmount, receivedInMonth, statusFor, totalUSD } from "@/lib/payments";
import { useDB } from "@/lib/store";
import type { Permission } from "@/lib/permissions";
import { useUI } from "@/lib/ui-state";
import type { Activity, Task } from "@/lib/types";
import { cn } from "@/lib/utils";

// One hue at different strengths, so the charts read as one system.
const STATUS_BAR: Record<string, string> = {
  Intake: "bg-primary/35",
  Active: "bg-primary",
  "Hearing scheduled": "bg-primary/70",
  "On hold": "bg-muted-foreground/40",
  Closed: "bg-muted-foreground/25",
  Draft: "bg-primary/35",
  "Under review": "bg-primary/70",
  "Awaiting signature": "bg-primary",
  Signed: "bg-muted-foreground/40",
  Expired: "bg-muted-foreground/25",
};

const ACTIVITY_ICON: Record<
  Activity["kind"],
  React.ComponentType<{ className?: string }>
> = {
  case: Briefcase,
  contract: FileSignature,
  billing: Receipt,
  task: ListTodo,
  client: Users,
  team: Users,
  document: FileText,
};

function greeting(t: ReturnType<typeof useT>) {
  const h = new Date().getHours();
  return h < 12 ? t("Good morning") : h < 17 ? t("Good afternoon") : t("Good evening");
}

/** "Today", "In 3 days", "2 days ago", in the interface language. */
function relDaysT(t: ReturnType<typeof useT>, iso?: string) {
  const dt = parseDate(iso);
  if (!dt) return "";
  const n = differenceInCalendarDays(dt, new Date());
  if (n === 0) return t("Today");
  if (n === 1) return t("Tomorrow");
  if (n === -1) return t("Yesterday");
  return n > 0 ? t("In {n} days", { n }) : t("{n} days ago", { n: -n });
}

export function DashboardView() {
  const t = useT();
  const { lang } = useLang();
  const { db, me, patch, staff, legalCase, contract, can, canApprove } = useDB();
  const toApprove = db.invoices.filter((i) => i.approval?.state === "pending" && canApprove(i));
  const ui = useUI();
  const today = todayISO();
  const tomorrow = format(addDays(new Date(), 1), "yyyy-MM-dd");
  const weekEnd = format(addDays(new Date(), 7), "yyyy-MM-dd");
  const rate = db.firm.khrRate;
  const [mine, setMine] = useState(() => !can("matters.view"));

  const s = useMemo(() => {
    const openCases = db.cases.filter((c) => c.status !== "Closed");
    const activeContracts = db.contracts.filter((c) => c.status !== "Expired");
    const openTasks = db.tasks.filter((x) => x.status !== "done");
    const dueToday = openTasks.filter((x) => x.due === today);
    const overdueTasks = openTasks.filter((x) => isOverdue(x.due));
    // Issued invoices with money still owed, counting partial payments.
    const unpaid = db.invoices.filter(isOpen);
    const outstanding = unpaid.reduce((sum, i) => sum + balanceUSD(i, rate), 0);
    const overdueInv = unpaid.filter((i) => statusFor(i) === "Overdue");
    const month = today.slice(0, 7);
    const billedMonth = db.invoices
      .filter((i) => i.status !== "Draft" && i.issueDate.startsWith(month))
      .reduce((sum, i) => sum + totalUSD(i, rate), 0);
    const paidMonth = receivedInMonth(db.invoices, month, rate);
    const hearingsWeek = db.events.filter(
      (e) => e.kind === "Hearing" && e.date >= today && e.date <= weekEnd,
    );
    const awaitingSig = db.contracts.filter(
      (c) => c.status === "Awaiting signature",
    );
    const expiring = db.contracts
      .filter(
        (c) =>
          c.status === "Signed" &&
          c.endDate &&
          differenceInCalendarDays(parseISO(c.endDate), new Date()) <= 60 &&
          c.endDate >= today,
      )
      .sort((a, b) => (a.endDate ?? "").localeCompare(b.endDate ?? ""));
    return {
      openCases,
      activeContracts,
      openTasks,
      dueToday,
      overdueTasks,
      unpaid,
      outstanding,
      overdueInv,
      billedMonth,
      paidMonth,
      hearingsWeek,
      awaitingSig,
      expiring,
    };
  }, [db, today, weekEnd, rate]);

  // Documents asked of clients that have not come in yet (checklists on the matters this person can see).
  const waitingDocs = db.docRequests.filter((r) => r.status === "Requested" && (!r.from || r.from === "Client"));
  const oldestDoc = [...waitingDocs].sort((a, b) => (a.requestedAt ?? "9999").localeCompare(b.requestedAt ?? "9999"))[0];

  const agenda = db.events
    .filter((e) => e.date === today || e.date === tomorrow)
    .sort((a, b) =>
      (a.date + (a.time ?? "00:00")).localeCompare(
        b.date + (b.time ?? "00:00"),
      ),
    );
  const hearings = db.events
    .filter((e) => e.kind === "Hearing" && e.date >= today)
    .sort((a, b) => a.date.localeCompare(b.date))
    .slice(0, 5);
  const taskList = s.openTasks
    .filter((x) => !mine || x.assigneeId === me.id)
    .filter((x) => x.due && x.due <= weekEnd)
    .sort((a, b) => (a.due ?? "").localeCompare(b.due ?? ""))
    .slice(0, 8);

  const parentOf = (x: { parentType?: string; parentId?: string }) =>
    x.parentType === "case"
      ? { to: `case-${x.parentId}`, ref: legalCase(x.parentId)?.ref }
      : x.parentType === "contract"
        ? { to: `contract-${x.parentId}`, ref: contract(x.parentId)?.ref }
        : null;

  const kpis = [
    {
      label: t("Open cases"),
      value: s.openCases.length,
      sub: s.hearingsWeek.length === 1 ? t("1 hearing this week") : t("{n} hearings this week", { n: s.hearingsWeek.length }),
      to: "cases",
      perm: "matters.view",
    },
    {
      label: t("Active contracts"),
      value: s.activeContracts.length,
      sub: t("{n} awaiting signature", { n: s.awaitingSig.length }),
      to: "contracts",
      perm: "matters.view",
    },
    {
      label: t("Tasks due today"),
      value: s.dueToday.length,
      sub: t("{n} overdue", { n: s.overdueTasks.length }),
      to: "dashboard",
      urgent: s.overdueTasks.length > 0,
    },
    {
      label: t("Outstanding (USD)"),
      value: Math.round(s.outstanding),
      prefix: "$",
      sub: s.overdueInv.length === 1 ? t("1 invoice overdue") : t("{n} invoices overdue", { n: s.overdueInv.length }),
      to: "billing",
      urgent: s.overdueInv.length > 0 && s.overdueTasks.length === 0,
      perm: "billing.view",
    },
  ].filter((k) => !k.perm || can(k.perm as Permission));
  const panels = [
    can("matters.view"),
    can("matters.view"),
    can("billing.view"),
  ].filter(Boolean).length;

  const maxStage = Math.max(
    1,
    ...CASE_STATUSES.map(
      (st) => db.cases.filter((c) => c.status === st).length,
    ),
  );

  return (
    <div className="grid gap-6">
      <div className="flex flex-col gap-4 lg:flex-row lg:items-end lg:justify-between">
        <div>
          <p className="text-sm text-muted-foreground">
            {format(new Date(), "EEEE, d MMMM yyyy")} ·{" "}
            <span className="font-khmer">{lang === "km" ? "" : "ថ្ងៃនេះ"}</span>
          </p>
          <h1 className="text-2xl font-semibold tracking-tight sm:text-[28px]">
            {greeting(t)}, {me.name.split(" ").slice(-1)[0]}
          </h1>
          <p className="mt-1 text-sm text-muted-foreground">
            {t(can("matters.all") ? "{events} events today, {due} tasks due and {overdue} overdue across the firm." : "{events} events today, {due} tasks due and {overdue} overdue on your matters.", {
              events: agenda.filter((e) => e.date === today).length,
              due: s.dueToday.length,
              overdue: s.overdueTasks.length,
            })}
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          {can("matters.create") && (
            <Button onClick={() => ui.setNewCase(true)}>
              <Briefcase /> {t("New case")}
            </Button>
          )}
          {can("matters.create") && (
            <Button variant="outline" onClick={() => ui.setNewContract(true)}>
              <FileSignature /> {t("New contract")}
            </Button>
          )}
          {can("clients.edit") && (
            <Button
              variant={can("matters.create") ? "outline" : "default"}
              onClick={() => ui.setNewClient(true)}
            >
              <UserPlus /> {t("New client")}
            </Button>
          )}
        </div>
      </div>

      {toApprove.length > 0 && (
        <div>
          <a
            href="#billing"
            className="flex items-center gap-3 rounded-lg border border-warning/40 bg-warning/10 p-4 text-sm transition-colors hover:bg-warning/15"
          >
            <Clock3 className="size-5 shrink-0 text-warning-foreground" />
            <span className="flex-1">
              <span className="font-medium">
                {toApprove.length === 1
                  ? t("1 invoice is waiting for your approval")
                  : t("{n} invoices are waiting for your approval", { n: toApprove.length })}
              </span>
              <span className="block text-muted-foreground">
                {toApprove.map((i) => i.number).join(", ")}
              </span>
            </span>
            <ChevronRight className="size-4 text-muted-foreground" />
          </a>
        </div>
      )}

      {can("matters.view") && waitingDocs.length > 0 && oldestDoc && (
        <div>
          <a
            href={`#${oldestDoc.parentType}-${oldestDoc.parentId}`}
            onClick={() =>
              // Open the matter on its Documents tab, where the checklist is.
              window.setTimeout(() => window.dispatchEvent(new CustomEvent("sala:tab", { detail: { tab: "documents" } })), 150)
            }
            className="flex items-center gap-3 rounded-lg border bg-card p-4 text-sm transition-colors hover:bg-accent/40"
          >
            <FileText className="size-5 shrink-0 text-muted-foreground" />
            <span className="min-w-0 flex-1">
              <span className="font-medium">
                {waitingDocs.length === 1
                  ? t("1 document waiting from clients")
                  : t("{n} documents waiting from clients", { n: waitingDocs.length })}
              </span>
              <span className="block break-words text-muted-foreground">
                {t("Oldest: {name} for {ref}, first asked {when}", {
                  name: lang === "km" ? oldestDoc.labelKh || oldestDoc.label : oldestDoc.label,
                  ref: (oldestDoc.parentType === "case" ? legalCase(oldestDoc.parentId)?.ref : contract(oldestDoc.parentId)?.ref) ?? "",
                  when: relDaysT(t, oldestDoc.requestedAt).toLowerCase(),
                })}
              </span>
            </span>
            <ChevronRight className="size-4 shrink-0 text-muted-foreground" />
          </a>
        </div>
      )}

      {/* KPIs */}
      <div
        className={cn(
          "grid grid-cols-2 gap-3",
          kpis.length >= 4
            ? "xl:grid-cols-4"
            : kpis.length === 3
              ? "xl:grid-cols-3"
              : "",
        )}
      >
        {kpis.map((k) => (
          <div key={k.label}>
            <a href={`#${k.to}`} className="block h-full rounded-lg">
              <div className="h-full rounded-lg border bg-card transition-colors hover:border-foreground/25">
                <div className="flex h-full flex-col gap-2 p-4 sm:p-5">
                  <p className="text-sm text-muted-foreground">{k.label}</p>
                  <p className="text-2xl font-semibold tracking-tight tabular-nums sm:text-[28px]">
                    {k.prefix}
                    {(k.value).toLocaleString("en-US")}
                  </p>
                  <p
                    className={cn(
                      "text-xs",
                      k.urgent
                        ? "font-medium text-destructive"
                        : "text-muted-foreground",
                    )}
                  >
                    {k.sub}
                  </p>
                </div>
              </div>
            </a>
          </div>
        ))}
      </div>

      {/* Agenda + tasks */}
      <div className="grid gap-6 lg:grid-cols-[minmax(0,5fr)_minmax(0,7fr)]">
        <div>
          <Card className="h-full">
            <CardHeader>
              <CardTitle>{t("Today and tomorrow")}</CardTitle>
              <CardDescription>
                {t("Hearings, meetings, deadlines and reminders")}
              </CardDescription>
              <CardAction>
                <Button variant="ghost" size="sm" asChild>
                  <a href="#calendar">
                    {t("Calendar")} <ArrowRight />
                  </a>
                </Button>
              </CardAction>
            </CardHeader>
            <CardContent className="grid gap-4">
              {[today, tomorrow].map((day) => {
                const items = agenda.filter((e) => e.date === day);
                return (
                  <div key={day}>
                    <p className="mb-2 text-xs font-medium text-muted-foreground">
                      {day === today ? t("Today") : t("Tomorrow")} ·{" "}
                      {fmtDate(day, "EEE d MMM")}
                    </p>
                    {items.length === 0 ? (
                      <p className="text-sm text-muted-foreground">
                        {t("Nothing scheduled")}
                      </p>
                    ) : (
                      <ul className="grid gap-1">
                        {items.map((e) => {
                          const p = parentOf(e);
                          return (
                            <li key={e.id}>
                              <a
                                href={`#${p?.to ?? "calendar"}`}
                                className="-mx-2 block rounded-md px-2 py-1.5 hover:bg-accent/60"
                              >
                                <div className="flex items-center gap-2 text-xs text-muted-foreground">
                                  <span className="w-16 font-medium text-foreground tabular-nums">
                                    {e.time ? fmtTime(e.time) : t("All day")}
                                  </span>
                                  <span
                                    className={cn(
                                      "rounded border px-1 text-[10px]",
                                      EVENT_TONE[e.kind],
                                    )}
                                  >
                                    {t(e.kind)}
                                  </span>
                                  {p?.ref && (
                                    <span className="font-mono">{p.ref}</span>
                                  )}
                                </div>
                                <p className="mt-0.5 text-sm font-medium">
                                  {e.title}
                                </p>
                                {e.location && (
                                  <p className="inline-flex items-center gap-1 text-xs text-muted-foreground">
                                    <MapPin className="size-3.5" /> {e.location}
                                  </p>
                                )}
                              </a>
                            </li>
                          );
                        })}
                      </ul>
                    )}
                  </div>
                );
              })}
            </CardContent>
          </Card>
        </div>

        <div>
          <Card className="h-full">
            <CardHeader>
              <CardTitle>{t("Tasks due this week")}</CardTitle>
              <CardDescription>{t("Tick a task to mark it done")}</CardDescription>
              <CardAction>
                <div className="flex rounded-lg bg-muted p-0.5 text-xs">
                  {[
                    { v: false, l: t("All") },
                    { v: true, l: t("Mine") },
                  ].map((o) => (
                    <button
                      key={String(o.v)}
                      type="button"
                      aria-pressed={mine === o.v}
                      onClick={() => setMine(o.v)}
                      className={cn(
                        "cursor-pointer rounded-md px-2.5 py-1",
                        mine === o.v && "bg-background font-medium shadow-sm",
                      )}
                    >
                      {o.l}
                    </button>
                  ))}
                </div>
              </CardAction>
            </CardHeader>
            <CardContent>
              {taskList.length === 0 ? (
                <p className="py-8 text-center text-sm text-muted-foreground">
                  {t("No open tasks due this week.")}
                </p>
              ) : (
                <ul className="divide-y">
                  {taskList.map((task: Task) => {
                    const who = staff(task.assigneeId);
                    const p = parentOf(task);
                    const late = isOverdue(task.due);
                    return (
                      <li key={task.id} className="flex items-center gap-3 py-2.5">
                        <Checkbox
                          checked={false}
                          onCheckedChange={() =>
                            patch("tasks", task.id, { status: "done" })
                          }
                          aria-label={t("Mark {title} done", { title: task.title })}
                        />
                        <div className="min-w-0 flex-1">
                          <p className="truncate text-sm">{task.title}</p>
                          <div className="flex flex-wrap items-center gap-x-3 text-xs text-muted-foreground">
                            <PriorityDot priority={task.priority} withLabel />
                            <span
                              className={cn(
                                "inline-flex items-center gap-1",
                                late && "font-medium text-destructive",
                              )}
                            >
                              {late && <AlertTriangle className="size-3.5" />}
                              {relDaysT(t, task.due)}
                            </span>
                            {p?.ref ? (
                              <a
                                href={`#${p.to}`}
                                className="font-mono hover:text-primary hover:underline"
                              >
                                {p.ref}
                              </a>
                            ) : (
                              <span>{t("Firm")}</span>
                            )}
                          </div>
                        </div>
                        {who && (
                          <PersonAvatar
                            name={who.name}
                            photo={who.photo}
                            className="size-7"
                          />
                        )}
                      </li>
                    );
                  })}
                </ul>
              )}
            </CardContent>
          </Card>
        </div>
      </div>

      {/* Cases / contracts / billing */}
      {panels > 0 && (
        <div
          className={cn(
            "grid gap-6",
            panels === 3
              ? "lg:grid-cols-3"
              : panels === 2
                ? "lg:grid-cols-2"
                : "",
          )}
        >
          {can("matters.view") && (
            <div>
              <Card className="h-full">
                <CardHeader>
                  <CardTitle>{t("Cases by stage")}</CardTitle>
                  <CardDescription>
                    {t("{n} cases in total", { n: db.cases.length })}
                  </CardDescription>
                  <CardAction>
                    <Button variant="ghost" size="sm" asChild>
                      <a href="#cases">
                        {t("All")} <ArrowRight />
                      </a>
                    </Button>
                  </CardAction>
                </CardHeader>
                <CardContent className="grid gap-5">
                  <Bars
                    rows={CASE_STATUSES.map((st) => ({
                      key: st,
                      label: t(st),
                      n: db.cases.filter((c) => c.status === st).length,
                      tone: STATUS_BAR[st],
                    }))}
                    max={maxStage}
                  />
                  <div>
                    <p className="mb-2 text-xs font-medium text-muted-foreground">
                      {t("By type")}
                    </p>
                    <div className="flex flex-wrap gap-1.5">
                      {CASE_TYPES.map((ct) => {
                        const n = db.cases.filter(
                          (c) => c.type === ct.value,
                        ).length;
                        if (!n) return null;
                        return (
                          <Badge
                            key={ct.value}
                            variant="secondary"
                            className="gap-1.5"
                          >
                            {lang === "km" ? ct.kh : ct.value}{" "}
                            {lang === "en" && (
                              <span className="font-khmer text-[10px] text-muted-foreground">
                                {ct.kh}
                              </span>
                            )}
                            <span className="tabular-nums">{n}</span>
                          </Badge>
                        );
                      })}
                    </div>
                  </div>
                </CardContent>
              </Card>
            </div>
          )}

          {can("matters.view") && (
            <div>
              <Card className="h-full">
                <CardHeader>
                  <CardTitle>{t("Contracts")}</CardTitle>
                  <CardDescription>{t("From draft to signature")}</CardDescription>
                  <CardAction>
                    <Button variant="ghost" size="sm" asChild>
                      <a href="#contracts">
                        {t("All")} <ArrowRight />
                      </a>
                    </Button>
                  </CardAction>
                </CardHeader>
                <CardContent className="grid gap-5">
                  <div className="grid grid-cols-5 gap-1.5">
                    {CONTRACT_STATUSES.map((st) => {
                      const n = db.contracts.filter(
                        (c) => c.status === st,
                      ).length;
                      return (
                        <div
                          key={st}
                          className="flex flex-col items-center gap-1 text-center"
                        >
                          <div className="flex h-16 w-full items-end overflow-hidden rounded-md bg-muted">
                            <div
                              className={cn(
                                "w-full rounded-sm",
                                STATUS_BAR[st],
                              )}
                              style={{
                                height: `${Math.max(8, (n / Math.max(1, db.contracts.length)) * 100)}%`,
                              }}
                            />
                          </div>
                          <span className="text-sm font-semibold tabular-nums">
                            {n}
                          </span>
                          <span className="text-[10px] leading-tight text-muted-foreground">
                            {t(st)}
                          </span>
                        </div>
                      );
                    })}
                  </div>
                  <div>
                    <p className="mb-2 text-xs font-medium text-muted-foreground">
                      {t("Awaiting signature or ending within 60 days")}
                    </p>
                    <ul className="grid gap-1.5">
                      {[...s.awaitingSig, ...s.expiring]
                        .slice(0, 4)
                        .map((c) => (
                          <li key={c.id}>
                            <a
                              href={`#contract-${c.id}`}
                              className="flex items-center gap-2 rounded-md px-2 py-1.5 text-sm hover:bg-accent/60"
                            >
                              <FileSignature className="size-3.5 shrink-0 text-muted-foreground" />
                              <span className="min-w-0 flex-1 truncate">
                                {c.title}
                              </span>
                              <span className="shrink-0 text-xs text-muted-foreground">
                                {c.status === "Awaiting signature"
                                  ? t("To sign")
                                  : t("Ends {date}", { date: fmtDate(c.endDate, "d MMM") })}
                              </span>
                            </a>
                          </li>
                        ))}
                      {s.awaitingSig.length + s.expiring.length === 0 && (
                        <li className="text-sm text-muted-foreground">
                          {t("Nothing waiting")}
                        </li>
                      )}
                    </ul>
                  </div>
                </CardContent>
              </Card>
            </div>
          )}

          {can("billing.view") && (
            <div>
              <Card className="h-full">
                <CardHeader>
                  <CardTitle>{t("Billing")}</CardTitle>
                  <CardDescription>
                    {t("{month}, in USD", { month: format(new Date(), "MMMM") })}
                  </CardDescription>
                  <CardAction>
                    <Button variant="ghost" size="sm" asChild>
                      <a href="#billing">
                        {t("All")} <ArrowRight />
                      </a>
                    </Button>
                  </CardAction>
                </CardHeader>
                <CardContent className="grid gap-5">
                  <div className="grid grid-cols-2 gap-3">
                    <div className="rounded-lg bg-muted/60 p-3">
                      <p className="text-xs text-muted-foreground">
                        {t("Billed this month")}
                      </p>
                      <p className="text-xl font-semibold tabular-nums">
                        ${(Math.round(s.billedMonth)).toLocaleString("en-US")}
                      </p>
                    </div>
                    <div className="rounded-lg bg-muted/50 p-3">
                      <p className="text-xs text-muted-foreground">
                        {t("Paid this month")}
                      </p>
                      <p className="text-xl font-semibold tabular-nums">
                        ${(Math.round(s.paidMonth)).toLocaleString("en-US")}
                      </p>
                    </div>
                  </div>
                  <div>
                    <p className="mb-2 text-xs font-medium text-muted-foreground">
                      {t("Waiting for payment")}
                    </p>
                    <ul className="grid gap-1.5">
                      {s.unpaid
                        .sort((a, b) => a.dueDate.localeCompare(b.dueDate))
                        .slice(0, 4)
                        .map((i) => {
                          const late = statusFor(i) === "Overdue";
                          const part = paidAmount(i) > 0;
                          return (
                          <li key={i.id}>
                            <a
                              href={`#${i.parentType}-${i.parentId}`}
                              className="flex items-center gap-2 rounded-md px-2 py-1.5 text-sm hover:bg-accent/60"
                            >
                              <span className="min-w-0 flex-1">
                                <span className="block truncate">
                                  {i.billTo}
                                </span>
                                <span
                                  className={cn(
                                    "text-xs",
                                    late
                                      ? "font-medium text-destructive"
                                      : "text-muted-foreground",
                                  )}
                                >
                                  {i.number} ·{" "}
                                  {late
                                    ? t("was due {date}", { date: fmtDate(i.dueDate, "d MMM") })
                                    : t("due {when}", { when: relDaysT(t, i.dueDate).toLowerCase() })}
                                  {part && ` · ${t("partly paid")}`}
                                </span>
                              </span>
                              <span className="shrink-0 text-sm font-medium tabular-nums">
                                {money(balance(i), i.currency)}
                              </span>
                            </a>
                          </li>
                          );
                        })}
                      {s.unpaid.length === 0 && (
                        <li className="text-sm text-muted-foreground">
                          {t("All invoices paid")}
                        </li>
                      )}
                    </ul>
                  </div>
                </CardContent>
              </Card>
            </div>
          )}
        </div>
      )}

      {/* Hearings + activity */}
      <div
        className={cn("grid gap-6", can("matters.view") && "lg:grid-cols-2")}
      >
        {can("matters.view") && (
          <div>
            <Card className="h-full">
              <CardHeader>
                <CardTitle>{t("Upcoming hearings")}</CardTitle>
                <CardDescription>{t("Courts and arbitration bodies")}</CardDescription>
              </CardHeader>
              <CardContent>
                {hearings.length === 0 ? (
                  <p className="text-sm text-muted-foreground">
                    {t("No hearings scheduled.")}
                  </p>
                ) : (
                  <ul className="divide-y">
                    {hearings.map((e) => {
                      const c =
                        e.parentType === "case"
                          ? legalCase(e.parentId)
                          : undefined;
                      return (
                        <li key={e.id}>
                          <a
                            href={c ? `#case-${c.id}` : "#calendar"}
                            className="-mx-2 flex gap-3 rounded-md px-2 py-3 transition-colors hover:bg-accent/60"
                          >
                            <div className="flex w-11 shrink-0 flex-col items-center justify-center rounded-md border py-1">
                              <span className="text-[10px] text-muted-foreground uppercase">
                                {format(parseISO(e.date), "MMM")}
                              </span>
                              <span className="text-lg leading-none font-semibold">
                                {format(parseISO(e.date), "d")}
                              </span>
                            </div>
                            <div className="min-w-0 flex-1">
                              <p className="truncate text-sm font-medium">
                                {e.title}
                              </p>
                              <p className="truncate text-xs text-muted-foreground">
                                {c?.court ?? e.location}
                              </p>
                              <p className="mt-1 flex items-center gap-2 text-xs text-muted-foreground">
                                <Clock className="size-3.5" />
                                {e.time ? fmtTime(e.time) : t("Time to confirm")} ·{" "}
                                {relDaysT(t, e.date)}
                                {c && (
                                  <span className="font-mono">{c.ref}</span>
                                )}
                              </p>
                            </div>
                          </a>
                        </li>
                      );
                    })}
                  </ul>
                )}
              </CardContent>
            </Card>
          </div>
        )}

        <div>
          <Card className="h-full overflow-hidden">
            <CardHeader>
              <CardTitle>{t("Recent activity")}</CardTitle>
              <CardDescription>{t("What the team did lately")}</CardDescription>
              {can("audit.view") && (
                <CardAction>
                  <Button variant="ghost" size="sm" asChild>
                    <a href="#audit">{t("Full log")}</a>
                  </Button>
                </CardAction>
              )}
            </CardHeader>
            <CardContent>
              <div className="flex flex-col divide-y">
                {[...db.activity.filter((a) => can("matters.view") || a.kind === "billing" || !/^(case|contract)-/.test(a.link ?? "")).slice(0, 6)].reverse().map((a) => {
                  const Icon = ACTIVITY_ICON[a.kind] ?? FileText;
                  const who = a.actorId ? staff(a.actorId) : undefined;
                  return (
                    <a
                      key={a.id}
                      href={`#${a.link ?? "dashboard"}`}
                      className="-mx-2 flex items-start gap-3 rounded-md px-2 py-3 transition-colors hover:bg-accent/60"
                    >
                      <Icon className="mt-0.5 size-4 shrink-0 text-muted-foreground" />
                      <span className="min-w-0 flex-1">
                        <span className="block text-sm leading-snug">
                          {a.text}
                        </span>
                        <span className="text-xs text-muted-foreground">
                          {who ? `${who.name} · ` : ""}
                          {relDaysT(t, a.at.slice(0, 10))} ·{" "}
                          {format(new Date(a.at), "h:mm a")}
                        </span>
                      </span>
                    </a>
                  );
                })}
              </div>
            </CardContent>
          </Card>
        </div>
      </div>
    </div>
  );
}

function Bars({
  rows,
  max,
}: {
  rows: { key: string; label: string; n: number; tone: string }[];
  max: number;
}) {
  return (
    <ul className="grid gap-2">
      {rows.map((r) => (
        <li
          key={r.key}
          className="grid grid-cols-[120px_1fr_24px] items-center gap-2 text-sm"
        >
          <span className="truncate text-muted-foreground">{r.label}</span>
          <span className="h-2.5 overflow-hidden rounded-full bg-muted">
            <span
              className={cn(
                "block h-full rounded-full",
                r.tone,
              )}
              style={{ width: `${(r.n / max) * 100}%` }}
            />
          </span>
          <span className="text-right font-medium tabular-nums">{r.n}</span>
        </li>
      ))}
    </ul>
  );
}
