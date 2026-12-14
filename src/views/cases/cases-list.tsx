"use client";

import { useMemo, useState } from "react";
import { Briefcase, CalendarClock, Gavel, LayoutGrid, ListTodo, Plus, Rows3, Search } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { CaseStatusBadge, EmptyState, PageHeader, PriorityDot, StaffStack } from "@/components/common";
import { BlurFade } from "@/components/magicui/blur-fade";
import { MagicCard } from "@/components/magicui/magic-card";
import { NumberTicker } from "@/components/magicui/number-ticker";
import { CASE_STATUSES, CASE_TYPES } from "@/lib/constants";
import { fmtDate, relDays, todayISO } from "@/lib/format";
import { navigate } from "@/lib/router";
import { useDB } from "@/lib/store";
import { useUI } from "@/lib/ui-state";
import type { CalEvent, LegalCase } from "@/lib/types";
import { cn } from "@/lib/utils";
import { isNarrowScreen } from "@/lib/viewport";

export function CasesView() {
  const { db, client } = useDB();
  const { setNewCase } = useUI();
  const [q, setQ] = useState("");
  const [type, setType] = useState("all");
  const [status, setStatus] = useState("open");
  const [lawyer, setLawyer] = useState("all");
  const [layout, setLayout] = useState<"table" | "grid">(() => (isNarrowScreen() ? "grid" : "table"));

  const today = todayISO();
  const nextHearing = useMemo(() => {
    const m = new Map<string, CalEvent>();
    db.events
      .filter((e) => e.parentType === "case" && e.date >= today && e.kind === "Hearing")
      .sort((a, b) => a.date.localeCompare(b.date))
      .forEach((e) => !m.has(e.parentId!) && m.set(e.parentId!, e));
    return m;
  }, [db.events, today]);
  const openTasks = useMemo(() => {
    const m = new Map<string, number>();
    db.tasks.filter((t) => t.parentType === "case" && t.status !== "done").forEach((t) => m.set(t.parentId!, (m.get(t.parentId!) ?? 0) + 1));
    return m;
  }, [db.tasks]);

  const cases = useMemo(() => {
    const s = q.trim().toLowerCase();
    return db.cases
      .filter((c) => type === "all" || c.type === type)
      .filter((c) => (status === "all" ? true : status === "open" ? c.status !== "Closed" : c.status === status))
      .filter((c) => lawyer === "all" || c.lawyerIds.includes(lawyer))
      .filter((c) => !s || [c.ref, c.title, c.court, c.courtCaseNo, client(c.clientId)?.name, c.opposingParty].some((x) => x?.toLowerCase().includes(s)))
      .sort((a, b) => b.openedAt.localeCompare(a.openedAt));
  }, [db.cases, q, type, status, lawyer, client]);

  const active = db.cases.filter((c) => c.status !== "Closed");
  const hearings7 = db.events.filter((e) => e.parentType === "case" && e.kind === "Hearing" && e.date >= today && relDaysNum(e.date) <= 7).length;
  const stats = [
    { label: "Open cases", value: active.length, icon: Briefcase },
    { label: "Hearings in 7 days", value: hearings7, icon: Gavel },
    { label: "Open tasks", value: db.tasks.filter((t) => t.parentType === "case" && t.status !== "done").length, icon: ListTodo },
    { label: "Urgent or high priority", value: active.filter((c) => c.priority === "Urgent" || c.priority === "High").length, icon: CalendarClock },
  ];
  const lawyers = db.staff.filter((s) => s.barNo || s.role === "Trainee lawyer");

  return (
    <div>
      <PageHeader
        title="Cases"
        kh="សំណុំរឿង"
        description="Every matter the firm is handling, from intake to judgment."
        actions={
          <Button onClick={() => setNewCase(true)}>
            <Plus /> New case
          </Button>
        }
      />

      <div className="mb-6 grid grid-cols-2 gap-3 lg:grid-cols-4">
        {stats.map((s, i) => (
          <BlurFade key={s.label} delay={0.05 * i}>
            <Card className="gap-1 py-4">
              <CardContent className="flex items-center gap-3 px-4">
                <div className="flex size-9 items-center justify-center rounded-lg bg-primary/10 text-primary">
                  <s.icon className="size-4" />
                </div>
                <div>
                  <p className="text-2xl leading-none font-semibold">
                    <NumberTicker value={s.value} />
                  </p>
                  <p className="mt-1 text-xs text-muted-foreground">{s.label}</p>
                </div>
              </CardContent>
            </Card>
          </BlurFade>
        ))}
      </div>

      <div className="mb-4 flex flex-col gap-2 xl:flex-row xl:items-center">
        <div className="relative flex-1">
          <Search className="absolute top-2.5 left-2.5 size-4 text-muted-foreground" />
          <Input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search by ref, title, client, court or court case no." className="pl-8" />
        </div>
        <div className="grid grid-cols-2 gap-2 sm:flex">
          <Select value={type} onValueChange={setType}>
            <SelectTrigger className="sm:w-40" aria-label="Case type">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="all">All types</SelectItem>
              {CASE_TYPES.map((t) => (
                <SelectItem key={t.value} value={t.value}>
                  {t.value}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
          <Select value={status} onValueChange={setStatus}>
            <SelectTrigger className="sm:w-40" aria-label="Status">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="open">Open cases</SelectItem>
              <SelectItem value="all">All statuses</SelectItem>
              {CASE_STATUSES.map((s) => (
                <SelectItem key={s} value={s}>
                  {s}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
          <Select value={lawyer} onValueChange={setLawyer}>
            <SelectTrigger className="sm:w-40" aria-label="Lawyer">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="all">All lawyers</SelectItem>
              {lawyers.map((s) => (
                <SelectItem key={s.id} value={s.id}>
                  {s.name}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
          <div className="flex rounded-md border p-0.5">
            <Button size="icon-sm" variant={layout === "table" ? "secondary" : "ghost"} onClick={() => setLayout("table")} aria-label="Table view">
              <Rows3 />
            </Button>
            <Button size="icon-sm" variant={layout === "grid" ? "secondary" : "ghost"} onClick={() => setLayout("grid")} aria-label="Card view">
              <LayoutGrid />
            </Button>
          </div>
        </div>
      </div>

      {cases.length === 0 ? (
        <EmptyState
          icon={Briefcase}
          title="No cases match"
          description="Change the filters or open a new case."
          action={
            <Button onClick={() => setNewCase(true)}>
              <Plus /> New case
            </Button>
          }
        />
      ) : layout === "table" ? (
        <BlurFade>
          <div className="rounded-xl border bg-card">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Case</TableHead>
                  <TableHead className="hidden @3xl:table-cell">Type</TableHead>
                  <TableHead className="hidden @6xl:table-cell">Court</TableHead>
                  <TableHead className="hidden @5xl:table-cell">Client</TableHead>
                  <TableHead className="hidden @xl:table-cell">Lawyers</TableHead>
                  <TableHead className="hidden @2xl:table-cell">Next hearing</TableHead>
                  <TableHead className="hidden @5xl:table-cell text-center">Tasks</TableHead>
                  <TableHead>Status</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {cases.map((c) => {
                  const h = nextHearing.get(c.id);
                  const meta = CASE_TYPES.find((t) => t.value === c.type);
                  return (
                    <TableRow key={c.id} className="cursor-pointer" onClick={() => navigate(`case-${c.id}`)}>
                      <TableCell className="max-w-[300px]">
                        <a href={`#case-${c.id}`} className="block" onClick={(e) => e.stopPropagation()}>
                          <span className="flex items-center gap-2">
                            <PriorityDot priority={c.priority} />
                            <span className="font-mono text-xs text-muted-foreground">{c.ref}</span>
                          </span>
                          <span className="block truncate font-medium hover:underline">{c.title}</span>
                        </a>
                      </TableCell>
                      <TableCell className="hidden @3xl:table-cell">
                        <span className="block text-sm">{c.type}</span>
                        <span className="block font-khmer text-xs text-muted-foreground">{meta?.kh}</span>
                      </TableCell>
                      <TableCell className="hidden max-w-[220px] truncate text-muted-foreground @6xl:table-cell">{c.court}</TableCell>
                      <TableCell className="hidden max-w-[180px] truncate @5xl:table-cell">{client(c.clientId)?.name}</TableCell>
                      <TableCell className="hidden @xl:table-cell">
                        <StaffStack ids={c.lawyerIds} />
                      </TableCell>
                      <TableCell className="hidden @2xl:table-cell">
                        {h ? (
                          <span className="text-sm">
                            {fmtDate(h.date, "d MMM")} <span className="text-xs text-muted-foreground">· {relDays(h.date)}</span>
                          </span>
                        ) : (
                          <span className="text-muted-foreground">—</span>
                        )}
                      </TableCell>
                      <TableCell className="hidden text-center tabular-nums @5xl:table-cell">{openTasks.get(c.id) ?? 0}</TableCell>
                      <TableCell>
                        <CaseStatusBadge status={c.status} />
                      </TableCell>
                    </TableRow>
                  );
                })}
              </TableBody>
            </Table>
          </div>
        </BlurFade>
      ) : (
        <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
          {cases.map((c, i) => (
            <BlurFade key={c.id} delay={0.04 * i}>
              <CaseCard c={c} hearing={nextHearing.get(c.id)} tasks={openTasks.get(c.id) ?? 0} />
            </BlurFade>
          ))}
        </div>
      )}
    </div>
  );
}

function relDaysNum(iso: string) {
  return Math.round((new Date(iso + "T00:00:00").getTime() - new Date(todayISO() + "T00:00:00").getTime()) / 86400000);
}

function CaseCard({ c, hearing, tasks }: { c: LegalCase; hearing?: CalEvent; tasks: number }) {
  const { client } = useDB();
  const meta = CASE_TYPES.find((t) => t.value === c.type);
  return (
    <a href={`#case-${c.id}`} className="block h-full rounded-xl">
      <MagicCard className="h-full rounded-xl shadow-xs">
        <div className="flex h-full flex-col gap-3 p-4">
          <div className="flex items-start justify-between gap-2">
            <span className="flex items-center gap-2">
              <PriorityDot priority={c.priority} />
              <span className="font-mono text-xs text-muted-foreground">{c.ref}</span>
            </span>
            <CaseStatusBadge status={c.status} />
          </div>
          <div>
            <p className="line-clamp-2 font-semibold leading-snug">{c.title}</p>
            <p className="mt-1 line-clamp-2 text-sm text-muted-foreground">{c.summary}</p>
          </div>
          <div className="flex flex-wrap gap-1.5">
            <Badge variant="info">
              {c.type} <span className="font-khmer">{meta?.kh}</span>
            </Badge>
            <Badge variant="outline" className="max-w-full truncate">
              {c.court}
            </Badge>
          </div>
          <div className="mt-auto flex items-center justify-between gap-2 border-t pt-3 text-xs text-muted-foreground">
            <span className="min-w-0 truncate">
              {client(c.clientId)?.name}
              <span className="block">
                {hearing ? `Hearing ${fmtDate(hearing.date, "d MMM")}` : "No hearing set"} · {tasks} open task{tasks === 1 ? "" : "s"}
              </span>
            </span>
            <span className={cn("shrink-0")}>
              <StaffStack ids={c.lawyerIds} />
            </span>
          </div>
        </div>
      </MagicCard>
    </a>
  );
}
