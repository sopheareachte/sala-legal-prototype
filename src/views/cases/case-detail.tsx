"use client";

import { useMemo, useState } from "react";
import {
  ArrowLeft,
  Briefcase,
  CalendarDays,
  FileText,
  Gavel,
  Pencil,
  Phone,
  Scale,
} from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Progress } from "@/components/ui/progress";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { EmptyState, KV, PersonAvatar, PriorityDot } from "@/components/common";
import { BillingPanel } from "@/components/matter/billing";
import { DocumentsPanel } from "@/components/matter/documents-panel";
import { EVENT_TONE, EventCalendar } from "@/components/matter/event-calendar";
import { KanbanBoard } from "@/components/matter/kanban-board";
import { TaskList } from "@/components/matter/task-list";
import { CASE_STATUSES, CASE_TYPES, COURTS } from "@/lib/constants";
import {
  fileSize,
  fmtDate,
  fmtTime,
  money,
  relDays,
  todayISO,
} from "@/lib/format";
import { RouteLink } from "@/lib/router";
import { useDB } from "@/lib/store";
import type { CaseStatus, LegalCase } from "@/lib/types";
import { cn } from "@/lib/utils";
import { EditCaseDialog } from "./edit-case-dialog";
import { LegalDocuments } from "./legal-documents";

const TABS = [
  { value: "overview", label: "Overview" },
  { value: "calendar", label: "Calendar" },
  { value: "todo", label: "To-do" },
  { value: "board", label: "Board" },
  { value: "documents", label: "Documents" },
  { value: "billing", label: "Billing" },
  { value: "legal", label: "Legal documents" },
];

export function CaseDetailView({ id }: { id: string }) {
  const { legalCase, client, patch, log, can } = useDB();
  const c = legalCase(id);
  const [tab, setTab] = useState("overview");
  const [editing, setEditing] = useState(false);

  if (!c) {
    return (
      <EmptyState
        icon={Briefcase}
        title="Case not found"
        description="It may have been removed, or the link is out of date."
        action={
          <Button variant="outline" asChild>
            <RouteLink to="cases">
              <ArrowLeft /> Back to cases
            </RouteLink>
          </Button>
        }
        className="mt-10"
      />
    );
  }

  const cl = client(c.clientId);
  const type = CASE_TYPES.find((t) => t.value === c.type);

  const setStatus = (status: CaseStatus) => {
    if (status === c.status) return;
    patch("cases", c.id, { status });
    log(`${c.ref} moved to ${status}`, "case", `case-${c.id}`);
  };

  return (
    <div className="grid gap-5">
      <div>
        <RouteLink
          to="cases"
          className="inline-flex w-fit items-center gap-1 text-sm text-muted-foreground hover:text-foreground"
        >
          <ArrowLeft className="size-4" /> Cases
        </RouteLink>
      </div>

      <div>
        <Card className="relative overflow-hidden">
          <CardContent className="grid gap-5 xl:grid-cols-[1fr_auto]">
            <div className="grid min-w-0 gap-3">
              <div className="flex flex-wrap items-center gap-2 text-sm">
                <span className="font-mono text-muted-foreground">{c.ref}</span>
                <Badge variant="secondary">
                  {c.type}
                  {type && (
                    <span className="font-khmer font-normal text-muted-foreground">
                      {type.kh}
                    </span>
                  )}
                </Badge>
                <PriorityDot priority={c.priority} withLabel />
              </div>
              <h1 className="text-2xl font-semibold tracking-tight text-balance sm:text-3xl">
                {c.title}
              </h1>
              <div className="flex flex-wrap items-center gap-x-5 gap-y-2 text-sm text-muted-foreground">
                <span className="inline-flex items-center gap-1.5">
                  <Gavel className="size-4" /> {c.court}
                </span>
                {c.courtCaseNo && (
                  <span className="inline-flex items-center gap-1.5">
                    <Scale className="size-4" /> {c.courtCaseNo}
                  </span>
                )}
                <span className="inline-flex items-center gap-1.5">
                  <CalendarDays className="size-4" /> Opened{" "}
                  {fmtDate(c.openedAt)}
                </span>
              </div>
              <div className="flex flex-wrap items-center gap-2 pt-1">
                <Select
                  value={c.status}
                  onValueChange={(v) => setStatus(v as CaseStatus)}
                >
                  <SelectTrigger className="w-[190px]" aria-label="Case status">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    {CASE_STATUSES.map((s) => (
                      <SelectItem key={s} value={s}>
                        {s}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
                <Button variant="outline" onClick={() => setEditing(true)}>
                  <Pencil /> Edit details
                </Button>
              </div>
            </div>

            <div className="grid gap-3 sm:grid-cols-2 xl:w-[420px]">
              <PeopleCard title="Client">
                {cl ? (
                  <RouteLink
                    to={`client-${cl.id}`}
                    className="group flex items-center gap-3"
                  >
                    <PersonAvatar name={cl.name} className="size-10" />
                    <span className="min-w-0">
                      <span className="block truncate font-medium group-hover:underline">
                        {cl.name}
                      </span>
                      {cl.nameKh && (
                        <span className="block truncate font-khmer text-xs text-muted-foreground">
                          {cl.nameKh}
                        </span>
                      )}
                      <span className="block text-xs text-muted-foreground">
                        {c.clientRole}
                      </span>
                    </span>
                  </RouteLink>
                ) : (
                  <p className="text-sm text-muted-foreground">
                    No client linked
                  </p>
                )}
                {cl?.phone && (
                  <p className="mt-2 inline-flex items-center gap-1.5 text-xs text-muted-foreground">
                    <Phone className="size-3.5" /> {cl.phone}
                  </p>
                )}
              </PeopleCard>
              <PeopleCard
                title={c.lawyerIds.length === 1 ? "Lawyer" : "Lawyers"}
              >
                <LawyerList ids={c.lawyerIds} />
              </PeopleCard>
            </div>
          </CardContent>
        </Card>
      </div>

      <div>
        <Tabs value={tab} onValueChange={setTab} className="gap-4">
          <div className="-mx-1 overflow-x-auto px-1 pb-1">
            <TabsList className="w-max">
              {TABS.filter(
                (t) => t.value !== "billing" || can("billing.view"),
              ).map((t) => (
                <TabsTrigger key={t.value} value={t.value}>
                  {t.label}
                </TabsTrigger>
              ))}
            </TabsList>
          </div>
          <TabsContent value="overview">
            <Overview c={c} onTab={setTab} onEdit={() => setEditing(true)} />
          </TabsContent>
          <TabsContent value="calendar">
            <EventCalendar parentType="case" parentId={c.id} showTasks />
          </TabsContent>
          <TabsContent value="todo">
            <TaskList
              parentType="case"
              parentId={c.id}
              defaultAssignee={c.lawyerIds[0]}
            />
          </TabsContent>
          <TabsContent value="board">
            <KanbanBoard parentType="case" parentId={c.id} />
          </TabsContent>
          <TabsContent value="documents">
            <DocumentsPanel parentType="case" parentId={c.id} />
          </TabsContent>
          {can("billing.view") && (
            <TabsContent value="billing">
              <BillingPanel
                parentType="case"
                parentId={c.id}
                clientId={c.clientId}
                billTo={cl?.name ?? ""}
              />
            </TabsContent>
          )}
          <TabsContent value="legal">
            <LegalDocuments legalCase={c} />
          </TabsContent>
        </Tabs>
      </div>

      <EditCaseDialog legalCase={c} open={editing} onOpenChange={setEditing} />
    </div>
  );
}

function PeopleCard({
  title,
  children,
}: {
  title: string;
  children: React.ReactNode;
}) {
  return (
    <div className="border-t pt-4 sm:border-t-0 sm:border-l sm:pt-0 sm:pl-5">
      <p className="mb-2 text-xs font-medium text-muted-foreground">
        {title}
      </p>
      {children}
    </div>
  );
}

function LawyerList({ ids }: { ids: string[] }) {
  const { staff } = useDB();
  const people = ids
    .map((i) => staff(i))
    .filter((s): s is NonNullable<typeof s> => !!s);
  if (!people.length)
    return <p className="text-sm text-muted-foreground">No lawyer assigned</p>;
  return (
    <ul className="grid gap-2">
      {people.slice(0, 3).map((s) => (
        <li key={s.id}>
          <RouteLink to="team" className="group flex items-center gap-2">
            <PersonAvatar name={s.name} photo={s.photo} className="size-8" />
            <span className="min-w-0">
              <span className="block truncate text-sm font-medium group-hover:underline">
                {s.name}
              </span>
              <span className="block truncate text-xs text-muted-foreground">
                {s.role}
              </span>
            </span>
          </RouteLink>
        </li>
      ))}
      {people.length > 3 && (
        <li className="text-xs text-muted-foreground">
          +{people.length - 3} more
        </li>
      )}
    </ul>
  );
}

function Overview({
  c,
  onTab,
  onEdit,
}: {
  c: LegalCase;
  onTab: (t: string) => void;
  onEdit: () => void;
}) {
  const { db } = useDB();
  const court = COURTS.find((x) => x.name === c.court);
  const tasks = db.tasks.filter(
    (t) => t.parentType === "case" && t.parentId === c.id,
  );
  const done = tasks.filter((t) => t.status === "done").length;
  const today = todayISO();
  const events = useMemo(
    () =>
      db.events
        .filter(
          (e) =>
            e.parentType === "case" && e.parentId === c.id && e.date >= today,
        )
        .sort((a, b) =>
          (a.date + (a.time ?? "")).localeCompare(b.date + (b.time ?? "")),
        )
        .slice(0, 4),
    [db.events, c.id, today],
  );
  const docs = db.docs
    .filter((d) => d.parentType === "case" && d.parentId === c.id)
    .sort((a, b) => b.uploadedAt.localeCompare(a.uploadedAt))
    .slice(0, 4);

  return (
    <div className="grid gap-4 lg:grid-cols-3">
      <Card className="lg:col-span-2">
        <CardHeader className="flex flex-row items-center justify-between">
          <CardTitle>What the case is about</CardTitle>
          <Button variant="ghost" size="sm" onClick={onEdit}>
            <Pencil /> Edit details
          </Button>
        </CardHeader>
        <CardContent className="grid gap-6">
          <p className="text-sm leading-relaxed whitespace-pre-line">
            {c.summary || "No summary yet."}
          </p>
          <dl className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
            <KV label="Court or forum">
              {c.court}
              {court && (
                <span className="block font-khmer text-xs font-normal text-muted-foreground">
                  {court.kh}
                </span>
              )}
            </KV>
            <KV label="Court case number">{c.courtCaseNo}</KV>
            <KV label="Judge">{c.judge}</KV>
            <KV label="Opposing party">{c.opposingParty}</KV>
            <KV label="Opposing counsel">{c.opposingCounsel}</KV>
            <KV label="Claim value">
              {c.claimValue
                ? money(c.claimValue, c.claimCurrency ?? "USD")
                : ""}
            </KV>
            <KV label="Client's role">{c.clientRole}</KV>
            <KV label="Opened">{fmtDate(c.openedAt)}</KV>
            <KV label="Status">{c.status}</KV>
          </dl>
        </CardContent>
      </Card>

      <div className="grid content-start gap-4">
        <Card>
          <CardHeader>
            <CardTitle className="flex items-center justify-between">
              Tasks
              <span className="text-sm font-normal text-muted-foreground">
                {done} of {tasks.length} done
              </span>
            </CardTitle>
          </CardHeader>
          <CardContent className="grid gap-3">
            <Progress value={tasks.length ? (done / tasks.length) * 100 : 0} />
            <Button
              variant="outline"
              size="sm"
              className="w-fit"
              onClick={() => onTab("board")}
            >
              Open the board
            </Button>
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle>Coming up</CardTitle>
          </CardHeader>
          <CardContent>
            {events.length === 0 ? (
              <p className="text-sm text-muted-foreground">
                Nothing scheduled.
              </p>
            ) : (
              <ul className="grid gap-3">
                {events.map((e) => (
                  <li key={e.id} className="flex items-start gap-3">
                    <div className="flex w-11 shrink-0 flex-col items-center rounded-md border py-1 leading-none">
                      <span className="text-[10px] text-muted-foreground uppercase">
                        {fmtDate(e.date, "MMM")}
                      </span>
                      <span className="text-lg font-semibold">
                        {fmtDate(e.date, "d")}
                      </span>
                    </div>
                    <div className="min-w-0">
                      <p className="truncate text-sm font-medium">{e.title}</p>
                      <p className="flex flex-wrap items-center gap-1.5 text-xs text-muted-foreground">
                        <span
                          className={cn(
                            "rounded border px-1 text-[10px]",
                            EVENT_TONE[e.kind],
                          )}
                        >
                          {e.kind}
                        </span>
                        {e.time && fmtTime(e.time)} · {relDays(e.date)}
                      </p>
                    </div>
                  </li>
                ))}
              </ul>
            )}
            <Button
              variant="link"
              size="sm"
              className="mt-2 px-0"
              onClick={() => onTab("calendar")}
            >
              Open the calendar
            </Button>
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle>Recent documents</CardTitle>
          </CardHeader>
          <CardContent>
            {docs.length === 0 ? (
              <p className="text-sm text-muted-foreground">
                No files uploaded yet.
              </p>
            ) : (
              <ul className="grid gap-2">
                {docs.map((d) => (
                  <li key={d.id} className="flex items-center gap-2 text-sm">
                    <FileText className="size-4 shrink-0 text-muted-foreground" />
                    <span className="min-w-0 flex-1 truncate">{d.name}</span>
                    <span className="shrink-0 text-xs text-muted-foreground">
                      {fileSize(d.size)}
                    </span>
                  </li>
                ))}
              </ul>
            )}
            <Button
              variant="link"
              size="sm"
              className="mt-2 px-0"
              onClick={() => onTab("documents")}
            >
              All documents
            </Button>
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
