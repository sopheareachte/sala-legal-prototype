"use client";

import { useMemo, useState } from "react";
import { addDays, differenceInCalendarDays, format, parseISO } from "date-fns";
import {
  AlertTriangle,
  ArrowRight,
  Briefcase,
  CalendarDays,
  Clock,
  FileSignature,
  FileText,
  Gavel,
  ListTodo,
  MapPin,
  Receipt,
  UserPlus,
  Users,
} from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardAction, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Checkbox } from "@/components/ui/checkbox";
import { PersonAvatar, PriorityDot } from "@/components/common";
import { AnimatedList } from "@/components/magicui/animated-list";
import { BlurFade } from "@/components/magicui/blur-fade";
import { BorderBeam } from "@/components/magicui/border-beam";
import { MagicCard } from "@/components/magicui/magic-card";
import { NumberTicker } from "@/components/magicui/number-ticker";
import { EVENT_TONE } from "@/components/matter/event-calendar";
import { CASE_STATUSES, CASE_TYPES, CONTRACT_STATUSES } from "@/lib/constants";
import { fmtDate, fmtTime, invoiceTotals, isOverdue, money, relDays, todayISO, toUSD } from "@/lib/format";
import { useDB } from "@/lib/store";
import { useUI } from "@/lib/ui-state";
import type { Activity, Task } from "@/lib/types";
import { cn } from "@/lib/utils";

const STATUS_BAR: Record<string, string> = {
  Intake: "bg-muted-foreground/40",
  Active: "bg-primary",
  "Hearing scheduled": "bg-warning",
  "On hold": "bg-chart-5",
  Closed: "bg-success",
  Draft: "bg-muted-foreground/40",
  "Under review": "bg-primary",
  "Awaiting signature": "bg-warning",
  Signed: "bg-success",
  Expired: "bg-chart-5",
};

const ACTIVITY_ICON: Record<Activity["kind"], React.ComponentType<{ className?: string }>> = {
  case: Briefcase,
  contract: FileSignature,
  billing: Receipt,
  task: ListTodo,
  client: Users,
  team: Users,
  document: FileText,
};

function greeting() {
  const h = new Date().getHours();
  return h < 12 ? "Good morning" : h < 17 ? "Good afternoon" : "Good evening";
}

export function DashboardView() {
  const { db, me, patch, staff, legalCase, contract } = useDB();
  const ui = useUI();
  const today = todayISO();
  const tomorrow = format(addDays(new Date(), 1), "yyyy-MM-dd");
  const weekEnd = format(addDays(new Date(), 7), "yyyy-MM-dd");
  const rate = db.firm.khrRate;
  const [mine, setMine] = useState(false);

  const s = useMemo(() => {
    const openCases = db.cases.filter((c) => c.status !== "Closed");
    const activeContracts = db.contracts.filter((c) => c.status !== "Expired");
    const openTasks = db.tasks.filter((t) => t.status !== "done");
    const dueToday = openTasks.filter((t) => t.due === today);
    const overdueTasks = openTasks.filter((t) => isOverdue(t.due));
    const unpaid = db.invoices.filter((i) => i.status === "Sent" || i.status === "Overdue");
    const outstanding = unpaid.reduce((sum, i) => sum + toUSD(invoiceTotals(i).total, i.currency, rate), 0);
    const overdueInv = db.invoices.filter((i) => i.status === "Overdue");
    const month = today.slice(0, 7);
    const billedMonth = db.invoices
      .filter((i) => i.status !== "Draft" && i.issueDate.startsWith(month))
      .reduce((sum, i) => sum + toUSD(invoiceTotals(i).total, i.currency, rate), 0);
    const paidMonth = db.invoices
      .filter((i) => i.status === "Paid" && i.paidAt?.startsWith(month))
      .reduce((sum, i) => sum + toUSD(invoiceTotals(i).total, i.currency, rate), 0);
    const hearingsWeek = db.events.filter((e) => e.kind === "Hearing" && e.date >= today && e.date <= weekEnd);
    const awaitingSig = db.contracts.filter((c) => c.status === "Awaiting signature");
    const expiring = db.contracts
      .filter((c) => c.status === "Signed" && c.endDate && differenceInCalendarDays(parseISO(c.endDate), new Date()) <= 60 && c.endDate >= today)
      .sort((a, b) => (a.endDate ?? "").localeCompare(b.endDate ?? ""));
    return { openCases, activeContracts, openTasks, dueToday, overdueTasks, unpaid, outstanding, overdueInv, billedMonth, paidMonth, hearingsWeek, awaitingSig, expiring };
  }, [db, today, weekEnd, rate]);

  const agenda = db.events
    .filter((e) => e.date === today || e.date === tomorrow)
    .sort((a, b) => (a.date + (a.time ?? "00:00")).localeCompare(b.date + (b.time ?? "00:00")));
  const hearings = db.events
    .filter((e) => e.kind === "Hearing" && e.date >= today)
    .sort((a, b) => a.date.localeCompare(b.date))
    .slice(0, 5);
  const taskList = s.openTasks
    .filter((t) => !mine || t.assigneeId === me.id)
    .filter((t) => t.due && t.due <= weekEnd)
    .sort((a, b) => (a.due ?? "").localeCompare(b.due ?? ""))
    .slice(0, 8);

  const parentOf = (t: { parentType?: string; parentId?: string }) =>
    t.parentType === "case"
      ? { to: `case-${t.parentId}`, ref: legalCase(t.parentId)?.ref }
      : t.parentType === "contract"
        ? { to: `contract-${t.parentId}`, ref: contract(t.parentId)?.ref }
        : null;

  const kpis = [
    {
      label: "Open cases",
      value: s.openCases.length,
      sub: `${s.hearingsWeek.length} hearing${s.hearingsWeek.length === 1 ? "" : "s"} this week`,
      icon: Briefcase,
      to: "cases",
    },
    {
      label: "Active contracts",
      value: s.activeContracts.length,
      sub: `${s.awaitingSig.length} awaiting signature`,
      icon: FileSignature,
      to: "contracts",
    },
    {
      label: "Tasks due today",
      value: s.dueToday.length,
      sub: `${s.overdueTasks.length} overdue`,
      icon: ListTodo,
      to: "dashboard",
      urgent: s.overdueTasks.length > 0,
    },
    {
      label: "Outstanding (USD)",
      value: Math.round(s.outstanding),
      prefix: "$",
      sub: `${s.overdueInv.length} invoice${s.overdueInv.length === 1 ? "" : "s"} overdue`,
      icon: Receipt,
      to: "billing",
      urgent: s.overdueInv.length > 0 && s.overdueTasks.length === 0,
    },
  ];

  const maxStage = Math.max(1, ...CASE_STATUSES.map((st) => db.cases.filter((c) => c.status === st).length));
  const maxType = Math.max(1, ...CASE_TYPES.map((t) => db.cases.filter((c) => c.type === t.value).length));

  return (
    <div className="grid gap-6">
      <BlurFade className="flex flex-col gap-4 lg:flex-row lg:items-end lg:justify-between">
        <div>
          <p className="text-sm text-muted-foreground">
            {format(new Date(), "EEEE, d MMMM yyyy")} · <span className="font-khmer">ថ្ងៃនេះ</span>
          </p>
          <h1 className="text-2xl font-semibold tracking-tight sm:text-[28px]">
            {greeting()}, {me.name.split(" ").slice(-1)[0]}
          </h1>
          <p className="mt-1 text-sm text-muted-foreground">
            {agenda.filter((e) => e.date === today).length} events today, {s.dueToday.length} tasks due and {s.overdueTasks.length} overdue across the firm.
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <Button onClick={() => ui.setNewCase(true)}>
            <Briefcase /> New case
          </Button>
          <Button variant="outline" onClick={() => ui.setNewContract(true)}>
            <FileSignature /> New contract
          </Button>
          <Button variant="outline" onClick={() => ui.setNewClient(true)}>
            <UserPlus /> New client
          </Button>
        </div>
      </BlurFade>

      {/* KPIs */}
      <div className="grid grid-cols-2 gap-3 xl:grid-cols-4">
        {kpis.map((k, i) => (
          <BlurFade key={k.label} delay={0.05 * i}>
            <a href={`#${k.to}`} className="block h-full rounded-xl">
              <MagicCard className="relative h-full overflow-hidden rounded-xl shadow-xs">
                <div className="flex h-full flex-col gap-2 p-4 sm:p-5">
                  <div className="flex items-center justify-between">
                    <p className="text-xs font-medium text-muted-foreground sm:text-sm">{k.label}</p>
                    <span className={cn("flex size-8 items-center justify-center rounded-lg", k.urgent ? "bg-brand-red/10 text-brand-red" : "bg-primary/10 text-primary")}>
                      <k.icon className="size-4" />
                    </span>
                  </div>
                  <p className="text-2xl font-semibold sm:text-3xl">
                    {k.prefix}
                    <NumberTicker value={k.value} />
                  </p>
                  <p className={cn("text-xs", k.urgent ? "font-medium text-brand-red" : "text-muted-foreground")}>{k.sub}</p>
                </div>
                {k.urgent && <BorderBeam size={70} duration={6} />}
              </MagicCard>
            </a>
          </BlurFade>
        ))}
      </div>

      {/* Agenda + tasks */}
      <div className="grid gap-6 lg:grid-cols-[minmax(0,5fr)_minmax(0,7fr)]">
        <BlurFade delay={0.1}>
          <Card className="h-full">
            <CardHeader>
              <CardTitle className="flex items-center gap-2">
                <CalendarDays className="size-4 text-primary" /> Today and tomorrow
              </CardTitle>
              <CardDescription>Hearings, meetings, deadlines and reminders</CardDescription>
              <CardAction>
                <Button variant="ghost" size="sm" asChild>
                  <a href="#calendar">
                    Calendar <ArrowRight />
                  </a>
                </Button>
              </CardAction>
            </CardHeader>
            <CardContent className="grid gap-4">
              {[today, tomorrow].map((d) => {
                const items = agenda.filter((e) => e.date === d);
                return (
                  <div key={d}>
                    <p className="mb-2 text-xs font-medium text-muted-foreground">{d === today ? "Today" : "Tomorrow"} · {fmtDate(d, "EEE d MMM")}</p>
                    {items.length === 0 ? (
                      <p className="rounded-lg border border-dashed px-3 py-3 text-sm text-muted-foreground">Nothing scheduled</p>
                    ) : (
                      <ul className="relative grid gap-2 border-l pl-4">
                        {items.map((e) => {
                          const p = parentOf(e);
                          return (
                            <li key={e.id} className="relative">
                              <span className="absolute top-2 -left-[21px] size-2.5 rounded-full border-2 border-background bg-primary" />
                              <a href={`#${p?.to ?? "calendar"}`} className="block rounded-lg px-2 py-1.5 hover:bg-accent/60">
                                <div className="flex items-center gap-2 text-xs text-muted-foreground">
                                  <span className="w-16 font-medium text-foreground tabular-nums">{e.time ? fmtTime(e.time) : "All day"}</span>
                                  <span className={cn("rounded border px-1 text-[10px]", EVENT_TONE[e.kind])}>{e.kind}</span>
                                  {p?.ref && <span className="font-mono">{p.ref}</span>}
                                </div>
                                <p className="mt-0.5 text-sm font-medium">{e.title}</p>
                                {e.location && (
                                  <p className="inline-flex items-center gap-1 text-xs text-muted-foreground">
                                    <MapPin className="size-3" /> {e.location}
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
        </BlurFade>

        <BlurFade delay={0.15}>
          <Card className="h-full">
            <CardHeader>
              <CardTitle className="flex items-center gap-2">
                <ListTodo className="size-4 text-primary" /> Tasks due this week
              </CardTitle>
              <CardDescription>Tick a task to mark it done</CardDescription>
              <CardAction>
                <div className="flex rounded-lg bg-muted p-0.5 text-xs">
                  {[
                    { v: false, l: "All" },
                    { v: true, l: "Mine" },
                  ].map((o) => (
                    <button
                      key={o.l}
                      type="button"
                      onClick={() => setMine(o.v)}
                      className={cn("cursor-pointer rounded-md px-2.5 py-1", mine === o.v && "bg-background font-medium shadow-sm")}
                    >
                      {o.l}
                    </button>
                  ))}
                </div>
              </CardAction>
            </CardHeader>
            <CardContent>
              {taskList.length === 0 ? (
                <p className="py-8 text-center text-sm text-muted-foreground">No open tasks due this week.</p>
              ) : (
                <ul className="divide-y">
                  {taskList.map((t: Task) => {
                    const who = staff(t.assigneeId);
                    const p = parentOf(t);
                    const late = isOverdue(t.due);
                    return (
                      <li key={t.id} className="flex items-center gap-3 py-2.5">
                        <Checkbox checked={false} onCheckedChange={() => patch("tasks", t.id, { status: "done" })} aria-label={`Mark ${t.title} done`} />
                        <div className="min-w-0 flex-1">
                          <p className="truncate text-sm">{t.title}</p>
                          <div className="flex flex-wrap items-center gap-x-3 text-xs text-muted-foreground">
                            <PriorityDot priority={t.priority} withLabel />
                            <span className={cn("inline-flex items-center gap-1", late && "font-medium text-destructive")}>
                              {late && <AlertTriangle className="size-3" />}
                              {relDays(t.due)}
                            </span>
                            {p?.ref ? (
                              <a href={`#${p.to}`} className="font-mono hover:text-primary hover:underline">
                                {p.ref}
                              </a>
                            ) : (
                              <span>Firm</span>
                            )}
                          </div>
                        </div>
                        {who && <PersonAvatar name={who.name} photo={who.photo} className="size-7" />}
                      </li>
                    );
                  })}
                </ul>
              )}
            </CardContent>
          </Card>
        </BlurFade>
      </div>

      {/* Cases / contracts / billing */}
      <div className="grid gap-6 lg:grid-cols-3">
        <BlurFade delay={0.2}>
          <Card className="h-full">
            <CardHeader>
              <CardTitle>Cases by stage</CardTitle>
              <CardDescription>{db.cases.length} cases in total</CardDescription>
              <CardAction>
                <Button variant="ghost" size="sm" asChild>
                  <a href="#cases">
                    All <ArrowRight />
                  </a>
                </Button>
              </CardAction>
            </CardHeader>
            <CardContent className="grid gap-5">
              <Bars rows={CASE_STATUSES.map((st) => ({ label: st, n: db.cases.filter((c) => c.status === st).length, tone: STATUS_BAR[st] }))} max={maxStage} />
              <div>
                <p className="mb-2 text-xs font-medium text-muted-foreground">By type</p>
                <div className="flex flex-wrap gap-1.5">
                  {CASE_TYPES.map((t) => {
                    const n = db.cases.filter((c) => c.type === t.value).length;
                    if (!n) return null;
                    return (
                      <Badge key={t.value} variant="secondary" className="gap-1.5" style={{ opacity: 0.55 + (0.45 * n) / maxType }}>
                        {t.value} <span className="font-khmer text-[10px] text-muted-foreground">{t.kh}</span>
                        <span className="tabular-nums">{n}</span>
                      </Badge>
                    );
                  })}
                </div>
              </div>
            </CardContent>
          </Card>
        </BlurFade>

        <BlurFade delay={0.25}>
          <Card className="h-full">
            <CardHeader>
              <CardTitle>Contracts</CardTitle>
              <CardDescription>From draft to signature</CardDescription>
              <CardAction>
                <Button variant="ghost" size="sm" asChild>
                  <a href="#contracts">
                    All <ArrowRight />
                  </a>
                </Button>
              </CardAction>
            </CardHeader>
            <CardContent className="grid gap-5">
              <div className="grid grid-cols-5 gap-1.5">
                {CONTRACT_STATUSES.map((st) => {
                  const n = db.contracts.filter((c) => c.status === st).length;
                  return (
                    <div key={st} className="flex flex-col items-center gap-1 text-center">
                      <div className="flex h-16 w-full items-end overflow-hidden rounded-md bg-muted">
                        <div className={cn("w-full rounded-md transition-all", STATUS_BAR[st])} style={{ height: `${Math.max(8, (n / Math.max(1, db.contracts.length)) * 100)}%` }} />
                      </div>
                      <span className="text-sm font-semibold tabular-nums">{n}</span>
                      <span className="text-[10px] leading-tight text-muted-foreground">{st}</span>
                    </div>
                  );
                })}
              </div>
              <div>
                <p className="mb-2 text-xs font-medium text-muted-foreground">Awaiting signature or ending within 60 days</p>
                <ul className="grid gap-1.5">
                  {[...s.awaitingSig, ...s.expiring].slice(0, 4).map((c) => (
                    <li key={c.id}>
                      <a href={`#contract-${c.id}`} className="flex items-center gap-2 rounded-md px-2 py-1.5 text-sm hover:bg-accent/60">
                        <FileSignature className="size-3.5 shrink-0 text-muted-foreground" />
                        <span className="min-w-0 flex-1 truncate">{c.title}</span>
                        <span className="shrink-0 text-xs text-muted-foreground">
                          {c.status === "Awaiting signature" ? "To sign" : `Ends ${fmtDate(c.endDate, "d MMM")}`}
                        </span>
                      </a>
                    </li>
                  ))}
                  {s.awaitingSig.length + s.expiring.length === 0 && <li className="text-sm text-muted-foreground">Nothing waiting</li>}
                </ul>
              </div>
            </CardContent>
          </Card>
        </BlurFade>

        <BlurFade delay={0.3}>
          <Card className="h-full">
            <CardHeader>
              <CardTitle>Billing</CardTitle>
              <CardDescription>{format(new Date(), "MMMM")}, in USD</CardDescription>
              <CardAction>
                <Button variant="ghost" size="sm" asChild>
                  <a href="#billing">
                    All <ArrowRight />
                  </a>
                </Button>
              </CardAction>
            </CardHeader>
            <CardContent className="grid gap-5">
              <div className="grid grid-cols-2 gap-3">
                <div className="rounded-lg bg-muted/60 p-3">
                  <p className="text-xs text-muted-foreground">Billed this month</p>
                  <p className="text-xl font-semibold">
                    $<NumberTicker value={Math.round(s.billedMonth)} />
                  </p>
                </div>
                <div className="rounded-lg bg-success/10 p-3">
                  <p className="text-xs text-muted-foreground">Paid this month</p>
                  <p className="text-xl font-semibold text-success">
                    $<NumberTicker value={Math.round(s.paidMonth)} />
                  </p>
                </div>
              </div>
              <div>
                <p className="mb-2 text-xs font-medium text-muted-foreground">Waiting for payment</p>
                <ul className="grid gap-1.5">
                  {s.unpaid
                    .sort((a, b) => a.dueDate.localeCompare(b.dueDate))
                    .slice(0, 4)
                    .map((i) => (
                      <li key={i.id}>
                        <a href={`#${i.parentType}-${i.parentId}`} className="flex items-center gap-2 rounded-md px-2 py-1.5 text-sm hover:bg-accent/60">
                          <span className="min-w-0 flex-1">
                            <span className="block truncate">{i.billTo}</span>
                            <span className={cn("text-xs", i.status === "Overdue" ? "font-medium text-destructive" : "text-muted-foreground")}>
                              {i.number} · {i.status === "Overdue" ? `was due ${fmtDate(i.dueDate, "d MMM")}` : `due ${relDays(i.dueDate).toLowerCase()}`}
                            </span>
                          </span>
                          <span className="shrink-0 text-sm font-medium tabular-nums">{money(invoiceTotals(i).total, i.currency)}</span>
                        </a>
                      </li>
                    ))}
                  {s.unpaid.length === 0 && <li className="text-sm text-muted-foreground">All invoices paid</li>}
                </ul>
              </div>
            </CardContent>
          </Card>
        </BlurFade>
      </div>

      {/* Hearings + activity */}
      <div className="grid gap-6 lg:grid-cols-2">
        <BlurFade delay={0.35}>
          <Card className="h-full">
            <CardHeader>
              <CardTitle className="flex items-center gap-2">
                <Gavel className="size-4 text-brand-red" /> Upcoming hearings
              </CardTitle>
              <CardDescription>Courts and arbitration bodies</CardDescription>
            </CardHeader>
            <CardContent>
              {hearings.length === 0 ? (
                <p className="text-sm text-muted-foreground">No hearings scheduled.</p>
              ) : (
                <ul className="grid gap-2">
                  {hearings.map((e) => {
                    const c = e.parentType === "case" ? legalCase(e.parentId) : undefined;
                    return (
                      <li key={e.id}>
                        <a href={c ? `#case-${c.id}` : "#calendar"} className="flex gap-3 rounded-lg border p-3 transition-colors hover:bg-accent/50">
                          <div className="flex w-12 shrink-0 flex-col items-center justify-center rounded-md bg-brand-red/10 py-1 text-brand-red">
                            <span className="text-[10px] uppercase">{format(parseISO(e.date), "MMM")}</span>
                            <span className="text-lg leading-none font-semibold">{format(parseISO(e.date), "d")}</span>
                          </div>
                          <div className="min-w-0 flex-1">
                            <p className="truncate text-sm font-medium">{e.title}</p>
                            <p className="truncate text-xs text-muted-foreground">{c?.court ?? e.location}</p>
                            <p className="mt-1 flex items-center gap-2 text-xs text-muted-foreground">
                              <Clock className="size-3" /> {e.time ? fmtTime(e.time) : "Time to confirm"} · {relDays(e.date)}
                              {c && <span className="font-mono">{c.ref}</span>}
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
        </BlurFade>

        <BlurFade delay={0.4}>
          <Card className="h-full overflow-hidden">
            <CardHeader>
              <CardTitle>Recent activity</CardTitle>
              <CardDescription>What the team did lately</CardDescription>
            </CardHeader>
            <CardContent className="relative max-h-[420px] overflow-hidden">
              <AnimatedList delay={450} className="items-stretch">
                {[...db.activity.slice(0, 7)].reverse().map((a) => {
                  const Icon = ACTIVITY_ICON[a.kind] ?? FileText;
                  return (
                    <a key={a.id} href={`#${a.link ?? "dashboard"}`} className="flex items-start gap-3 rounded-lg border bg-card p-3 shadow-xs transition-colors hover:bg-accent/50">
                      <span className="flex size-8 shrink-0 items-center justify-center rounded-full bg-primary/10 text-primary">
                        <Icon className="size-4" />
                      </span>
                      <span className="min-w-0 flex-1">
                        <span className="block text-sm leading-snug">{a.text}</span>
                        <span className="text-xs text-muted-foreground">
                          {relDays(a.at.slice(0, 10))} · {format(new Date(a.at), "h:mm a")}
                        </span>
                      </span>
                    </a>
                  );
                })}
              </AnimatedList>
              <div className="pointer-events-none absolute inset-x-0 bottom-0 h-12 bg-gradient-to-t from-card" />
            </CardContent>
          </Card>
        </BlurFade>
      </div>
    </div>
  );
}

function Bars({ rows, max }: { rows: { label: string; n: number; tone: string }[]; max: number }) {
  return (
    <ul className="grid gap-2">
      {rows.map((r) => (
        <li key={r.label} className="grid grid-cols-[120px_1fr_24px] items-center gap-2 text-sm">
          <span className="truncate text-muted-foreground">{r.label}</span>
          <span className="h-2.5 overflow-hidden rounded-full bg-muted">
            <span className={cn("block h-full rounded-full transition-all duration-700", r.tone)} style={{ width: `${(r.n / max) * 100}%` }} />
          </span>
          <span className="text-right font-medium tabular-nums">{r.n}</span>
        </li>
      ))}
    </ul>
  );
}
