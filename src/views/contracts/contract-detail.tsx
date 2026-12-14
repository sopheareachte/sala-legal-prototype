"use client";

import { useMemo, useState } from "react";
import { format, parseISO } from "date-fns";
import {
  ArrowLeft,
  CalendarDays,
  ClipboardList,
  FileText,
  Hourglass,
  Pencil,
  Phone,
  Plus,
  ScrollText,
  Trash2,
  MapPin,
  IdCard,
  Cake,
} from "lucide-react";
import { toast } from "sonner";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardAction,
  CardContent,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Progress } from "@/components/ui/progress";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { EmptyState, KV, PersonAvatar, StaffPicker } from "@/components/common";
import { BillingPanel } from "@/components/matter/billing";
import { DocumentsPanel } from "@/components/matter/documents-panel";
import { EventCalendar, EVENT_TONE } from "@/components/matter/event-calendar";
import { KanbanBoard } from "@/components/matter/kanban-board";
import { TaskList } from "@/components/matter/task-list";
import { CONTRACT_STATUSES } from "@/lib/constants";
import {
  age,
  fileSize,
  fmtDate,
  fmtTime,
  money,
  relDays,
  todayISO,
} from "@/lib/format";
import { useDB, contractTypeMeta } from "@/lib/store";
import type { ContractStatus, Party } from "@/lib/types";
import { cn } from "@/lib/utils";
import { ContractEditor } from "./contract-editor";
import { expiringInDays } from "./contracts-list";
import { PartyDialog, newParty } from "./shared";

const STATUS_TONE: Record<ContractStatus, string> = {
  Draft: "bg-muted-foreground/40",
  "Under review": "bg-primary",
  "Awaiting signature": "bg-warning",
  Signed: "bg-success",
  Expired: "bg-muted-foreground/30",
};

export function ContractDetailView({ id }: { id: string }) {
  const { db, contract: get, patch, log, client, staff, can } = useDB();
  const c = get(id);
  const [tab, setTab] = useState("overview");
  const [editParty, setEditParty] = useState<{
    party: Party;
    isNew: boolean;
  } | null>(null);
  const [editLawyers, setEditLawyers] = useState(false);

  const tasks = useMemo(
    () =>
      db.tasks.filter((t) => t.parentType === "contract" && t.parentId === id),
    [db.tasks, id],
  );
  const events = useMemo(
    () =>
      db.events
        .filter(
          (e) =>
            e.parentType === "contract" &&
            e.parentId === id &&
            e.date >= todayISO(),
        )
        .sort((a, b) =>
          (a.date + (a.time ?? "")).localeCompare(b.date + (b.time ?? "")),
        ),
    [db.events, id],
  );
  const docs = useMemo(
    () =>
      db.docs.filter((d) => d.parentType === "contract" && d.parentId === id),
    [db.docs, id],
  );
  const invoices = db.invoices.filter(
    (i) => i.parentType === "contract" && i.parentId === id,
  );

  if (!c) {
    return (
      <EmptyState
        icon={ScrollText}
        title="Contract not found"
        description="It may have been deleted, or the link is wrong."
        action={
          <Button asChild variant="outline">
            <a href="#contracts">
              <ArrowLeft /> Back to contracts
            </a>
          </Button>
        }
      />
    );
  }

  const meta = contractTypeMeta(c.type);
  const cl = client(c.clientId);
  const done = tasks.filter((t) => t.status === "done").length;
  const exp = expiringInDays(c);
  const billTo =
    cl?.name ??
    c.parties.find((p) => p.role === meta.roles[1])?.name ??
    c.parties[0]?.name ??
    "Client";

  const setStatus = (s: ContractStatus) => {
    patch("contracts", c.id, { status: s });
    log(`${c.ref} moved to ${s}`, "contract", `contract-${c.id}`);
    if (s === "Signed") {
      toast.success(`${c.ref} is signed`, {
        description: "Upload the signed copy on the Documents tab.",
      });
    } else toast(`Status changed to ${s}`);
  };

  const saveParty = (p: Party) => {
    const exists = c.parties.some((x) => x.id === p.id);
    patch("contracts", c.id, {
      parties: exists
        ? c.parties.map((x) => (x.id === p.id ? p : x))
        : [...c.parties, p],
    });
    log(
      `${exists ? "Updated" : "Added"} ${p.role.toLowerCase()} ${p.name} on ${c.ref}`,
      "contract",
      `contract-${c.id}`,
    );
    toast.success(exists ? "Party updated" : "Party added", {
      description:
        "Use Refill from parties on the Contract tab to update the text.",
    });
    setEditParty(null);
  };

  const removeParty = (p: Party) => {
    if (c.parties.length <= 2)
      return toast.error("A contract needs at least two parties");
    patch("contracts", c.id, {
      parties: c.parties.filter((x) => x.id !== p.id),
    });
    toast(`${p.name} removed`);
  };

  return (
    <div>
      <div>
        <a
          href="#contracts"
          className="mb-3 inline-flex items-center gap-1 text-sm text-muted-foreground hover:text-foreground"
        >
          <ArrowLeft className="size-4" /> Contracts
        </a>
        <div className="relative mb-6 overflow-hidden rounded-lg border bg-card p-5 sm:p-6">
          <div className="flex flex-col gap-5 lg:flex-row lg:items-start lg:justify-between">
            <div className="flex min-w-0 gap-4">
              <div className="min-w-0">
                <div className="flex flex-wrap items-center gap-2 text-sm text-muted-foreground">
                  <span className="font-mono">{c.ref}</span>
                  <span>·</span>
                  <span>
                    {c.type} contract{" "}
                    <span className="font-khmer">{meta.kh}</span>
                  </span>
                </div>
                <h1 className="text-2xl font-semibold tracking-tight">
                  {c.title}
                </h1>
                <div className="mt-2 flex flex-wrap items-center gap-2 text-sm">
                  {c.value ? (
                    <Badge variant="secondary">
                      {money(c.value, c.currency)}
                      {c.type === "Lease" ? " / month" : ""}
                    </Badge>
                  ) : null}
                  <Badge variant="outline">
                    <CalendarDays /> {fmtDate(c.startDate)}
                    {c.endDate ? ` → ${fmtDate(c.endDate)}` : ""}
                  </Badge>
                  {exp !== null && (
                    <Badge variant="warning">
                      <Hourglass /> Ends in {exp} days
                    </Badge>
                  )}
                  {cl && (
                    <a
                      href={`#client-${cl.id}`}
                      className="text-primary hover:underline"
                    >
                      Client: {cl.name}
                    </a>
                  )}
                </div>
              </div>
            </div>
            <div className="flex flex-wrap items-center gap-3">
              <div className="flex items-center gap-2">
                {c.lawyerIds.map((sid) => {
                  const s = staff(sid);
                  return s ? (
                    <PersonAvatar
                      key={sid}
                      name={s.name}
                      photo={s.photo}
                      className="size-8 ring-2 ring-card"
                    />
                  ) : null;
                })}
                <Button
                  variant="ghost"
                  size="sm"
                  onClick={() => setEditLawyers(!editLawyers)}
                >
                  <Pencil /> Lawyers
                </Button>
              </div>
              <Select
                value={c.status}
                onValueChange={(v) => setStatus(v as ContractStatus)}
              >
                <SelectTrigger className="w-48" aria-label="Contract status">
                  <span className="flex items-center gap-2">
                    <span
                      className={cn(
                        "size-2 rounded-full",
                        STATUS_TONE[c.status],
                      )}
                    />
                    <SelectValue />
                  </span>
                </SelectTrigger>
                <SelectContent>
                  {CONTRACT_STATUSES.map((s) => (
                    <SelectItem key={s} value={s}>
                      {s}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
          </div>
          {editLawyers && (
            <div className="mt-4 max-w-xl">
              <StaffPicker
                value={c.lawyerIds}
                lawyersOnly
                onChange={(ids) => {
                  patch("contracts", c.id, { lawyerIds: ids });
                }}
              />
            </div>
          )}
          <StatusTrack status={c.status} />
        </div>
      </div>

      <Tabs value={tab} onValueChange={setTab}>
        <TabsList className="w-full sm:w-fit">
          <TabsTrigger value="overview">
            Overview
          </TabsTrigger>
          <TabsTrigger value="parties">
            Parties{" "}
            <span className="text-xs text-muted-foreground">
              {c.parties.length}
            </span>
          </TabsTrigger>
          <TabsTrigger value="contract">
            Contract
          </TabsTrigger>
          <TabsTrigger value="documents">
            Documents{" "}
            <span className="text-xs text-muted-foreground">{docs.length}</span>
          </TabsTrigger>
          <TabsTrigger value="tasks">
            To-do
          </TabsTrigger>
          <TabsTrigger value="board">
            Board
          </TabsTrigger>
          {can("billing.view") && (
            <TabsTrigger value="billing">
              Billing
            </TabsTrigger>
          )}
          <TabsTrigger value="calendar">
            Calendar
          </TabsTrigger>
        </TabsList>

        <TabsContent value="overview">
          <div className="grid gap-4 lg:grid-cols-3">
            <Card className="lg:col-span-2">
              <CardHeader>
                <CardTitle>What this contract covers</CardTitle>
              </CardHeader>
              <CardContent className="grid gap-5">
                <p className="text-sm leading-relaxed">{c.subject}</p>
                <dl className="grid gap-4 sm:grid-cols-3">
                  <KV label="Type">
                    {c.type}{" "}
                    <span className="font-khmer text-xs font-normal text-muted-foreground">
                      {meta.kh}
                    </span>
                  </KV>
                  <KV
                    label={
                      c.type === "Lease"
                        ? "Monthly rent"
                        : c.type === "Employment"
                          ? "Monthly wage"
                          : "Value"
                    }
                  >
                    {c.value ? money(c.value, c.currency) : "—"}
                  </KV>
                  <KV label="Created">{fmtDate(c.createdAt)}</KV>
                  <KV label="Start or signing">{fmtDate(c.startDate)}</KV>
                  <KV label="End">
                    {c.endDate
                      ? `${fmtDate(c.endDate)} (${relDays(c.endDate)})`
                      : "No end date"}
                  </KV>
                  <KV label="Lawyers">
                    {c.lawyerIds
                      .map((s) => staff(s)?.name)
                      .filter(Boolean)
                      .join(", ")}
                  </KV>
                </dl>
                <div>
                  <p className="mb-2 text-xs text-muted-foreground">Parties</p>
                  <div className="grid gap-2 sm:grid-cols-2">
                    {c.parties.map((p) => (
                      <button
                        type="button"
                        key={p.id}
                        onClick={() => setTab("parties")}
                        className="flex cursor-pointer items-center gap-3 rounded-lg border p-3 text-left transition-colors hover:bg-accent/50"
                      >
                        <PersonAvatar name={p.name} className="size-9" />
                        <span className="min-w-0">
                          <span className="block text-xs text-muted-foreground">
                            {p.role}
                          </span>
                          <span className="block truncate text-sm font-medium">
                            {p.name}
                          </span>
                        </span>
                      </button>
                    ))}
                  </div>
                </div>
              </CardContent>
            </Card>

            <div className="grid content-start gap-4">
              <Card className="gap-3">
                <CardHeader>
                  <CardTitle className="text-base">Progress</CardTitle>
                  <CardAction>
                    <Button
                      variant="ghost"
                      size="sm"
                      onClick={() => setTab("board")}
                    >
                      Board
                    </Button>
                  </CardAction>
                </CardHeader>
                <CardContent className="grid gap-2">
                  <div className="flex justify-between text-sm">
                    <span className="text-muted-foreground">Tasks done</span>
                    <span className="font-medium tabular-nums">
                      {done} / {tasks.length}
                    </span>
                  </div>
                  <Progress
                    value={tasks.length ? (done / tasks.length) * 100 : 0}
                  />
                  <ul className="mt-2 grid gap-1.5">
                    {tasks
                      .filter((t) => t.status !== "done")
                      .slice(0, 4)
                      .map((t) => (
                        <li
                          key={t.id}
                          className="flex items-center gap-2 text-sm"
                        >
                          <ClipboardList className="size-3.5 shrink-0 text-muted-foreground" />
                          <span className="flex-1 truncate">{t.title}</span>
                          <span className="text-xs text-muted-foreground">
                            {t.due ? fmtDate(t.due, "d MMM") : ""}
                          </span>
                        </li>
                      ))}
                  </ul>
                </CardContent>
              </Card>

              <Card className="gap-3">
                <CardHeader>
                  <CardTitle className="text-base">Coming up</CardTitle>
                  <CardAction>
                    <Button
                      variant="ghost"
                      size="sm"
                      onClick={() => setTab("calendar")}
                    >
                      <Plus /> Add
                    </Button>
                  </CardAction>
                </CardHeader>
                <CardContent className="grid gap-2">
                  {events.length === 0 && (
                    <p className="text-sm text-muted-foreground">
                      No signing or reminders scheduled.
                    </p>
                  )}
                  {events.slice(0, 3).map((e) => (
                    <div key={e.id} className="flex gap-3">
                      <div className="flex w-10 shrink-0 flex-col items-center rounded-md bg-muted py-1">
                        <span className="text-[10px] text-muted-foreground uppercase">
                          {format(parseISO(e.date), "MMM")}
                        </span>
                        <span className="leading-none font-semibold">
                          {format(parseISO(e.date), "d")}
                        </span>
                      </div>
                      <div className="min-w-0">
                        <p className="truncate text-sm font-medium">
                          {e.title}
                        </p>
                        <p className="text-xs text-muted-foreground">
                          <span
                            className={cn(
                              "mr-1 rounded border px-1 text-[10px]",
                              EVENT_TONE[e.kind],
                            )}
                          >
                            {e.kind}
                          </span>
                          {relDays(e.date)} {e.time && `· ${fmtTime(e.time)}`}
                        </p>
                      </div>
                    </div>
                  ))}
                </CardContent>
              </Card>

              <Card className="gap-3">
                <CardHeader>
                  <CardTitle className="text-base">Recent documents</CardTitle>
                  <CardAction>
                    <Button
                      variant="ghost"
                      size="sm"
                      onClick={() => setTab("documents")}
                    >
                      All
                    </Button>
                  </CardAction>
                </CardHeader>
                <CardContent className="grid gap-1.5">
                  {docs.length === 0 && (
                    <p className="text-sm text-muted-foreground">
                      No documents uploaded.
                    </p>
                  )}
                  {docs.slice(0, 4).map((d) => (
                    <div key={d.id} className="flex items-center gap-2 text-sm">
                      <FileText className="size-4 shrink-0 text-primary" />
                      <span className="flex-1 truncate">{d.name}</span>
                      <span className="text-xs text-muted-foreground">
                        {fileSize(d.size)}
                      </span>
                    </div>
                  ))}
                  {invoices.length > 0 && (
                    <p className="mt-2 border-t pt-2 text-xs text-muted-foreground">
                      {invoices.length} invoice{invoices.length > 1 ? "s" : ""}{" "}
                      · {invoices.filter((i) => i.status === "Paid").length}{" "}
                      paid
                    </p>
                  )}
                </CardContent>
              </Card>
            </div>
          </div>
        </TabsContent>

        <TabsContent value="parties">
          <div className="mb-3 flex items-center justify-between gap-2">
            <p className="text-sm text-muted-foreground">
              Everyone named in the contract, with their identity documents.
            </p>
            <Button
              onClick={() =>
                setEditParty({ party: newParty("Witness"), isNew: true })
              }
            >
              <Plus /> Add party
            </Button>
          </div>
          <div className="grid gap-4 md:grid-cols-2">
            {c.parties.map((p) => (
              <div key={p.id}>
                <Card className="h-full gap-4">
                  <CardHeader>
                    <div className="flex items-center gap-3">
                      <PersonAvatar name={p.name} className="size-11" />
                      <div className="min-w-0">
                        <Badge variant="info" className="mb-1">
                          {p.role}
                        </Badge>
                        <CardTitle className="truncate">{p.name}</CardTitle>
                      </div>
                    </div>
                    <CardAction className="flex gap-1">
                      <Button
                        variant="ghost"
                        size="icon-sm"
                        onClick={() => setEditParty({ party: p, isNew: false })}
                        aria-label={`Edit ${p.name}`}
                      >
                        <Pencil />
                      </Button>
                      <Button
                        variant="ghost"
                        size="icon-sm"
                        onClick={() => removeParty(p)}
                        aria-label={`Remove ${p.name}`}
                      >
                        <Trash2 />
                      </Button>
                    </CardAction>
                  </CardHeader>
                  <CardContent>
                    <dl className="grid gap-3 sm:grid-cols-2">
                      <Item
                        icon={IdCard}
                        label={
                          p.idType === "Passport" ? "Passport" : "National ID"
                        }
                        value={p.idNumber}
                        mono
                      />
                      <Item
                        icon={Cake}
                        label="Date of birth"
                        value={
                          p.dob
                            ? `${fmtDate(p.dob)}${age(p.dob) !== null && (age(p.dob) ?? 0) < 120 ? ` (age ${age(p.dob)})` : ""}`
                            : ""
                        }
                      />
                      <Item icon={Phone} label="Phone" value={p.phone} />
                      <Item
                        icon={MapPin}
                        label="Address"
                        value={p.address}
                        className="sm:col-span-2"
                      />
                    </dl>
                  </CardContent>
                </Card>
              </div>
            ))}
          </div>
        </TabsContent>

        <TabsContent value="contract">
          <ContractEditor key={c.id} contract={c} />
        </TabsContent>

        <TabsContent value="documents">
          <DocumentsPanel
            parentType="contract"
            parentId={c.id}
            defaultCategory="Contract draft"
          />
        </TabsContent>

        <TabsContent value="tasks">
          <TaskList
            parentType="contract"
            parentId={c.id}
            defaultAssignee={c.lawyerIds[0]}
          />
        </TabsContent>

        <TabsContent value="board">
          <KanbanBoard parentType="contract" parentId={c.id} />
        </TabsContent>

        {can("billing.view") && (
          <TabsContent value="billing">
            <BillingPanel
              parentType="contract"
              parentId={c.id}
              clientId={c.clientId}
              billTo={billTo}
              defaultItems={[
                {
                  description: `${c.type} contract drafting and review (${c.ref})`,
                  qty: 1,
                  rate: 0,
                },
              ]}
            />
          </TabsContent>
        )}

        <TabsContent value="calendar">
          <EventCalendar parentType="contract" parentId={c.id} showTasks />
        </TabsContent>
      </Tabs>

      <PartyDialog
        party={editParty?.party ?? null}
        isNew={!!editParty?.isNew}
        type={c.type}
        onClose={() => setEditParty(null)}
        onSave={saveParty}
      />
    </div>
  );
}

function Item({
  icon: Icon,
  label,
  value,
  mono,
  className,
}: {
  icon: React.ComponentType<{ className?: string }>;
  label: string;
  value?: string;
  mono?: boolean;
  className?: string;
}) {
  return (
    <div className={cn("flex gap-2", className)}>
      <Icon className="mt-0.5 size-4 shrink-0 text-muted-foreground" />
      <div className="min-w-0">
        <dt className="text-xs text-muted-foreground">{label}</dt>
        <dd className={cn("text-sm break-words", mono && "font-mono")}>
          {value || "—"}
        </dd>
      </div>
    </div>
  );
}

function StatusTrack({ status }: { status: ContractStatus }) {
  const steps: ContractStatus[] = [
    "Draft",
    "Under review",
    "Awaiting signature",
    "Signed",
  ];
  const idx = status === "Expired" ? steps.length : steps.indexOf(status);
  return (
    <ol className="mt-5 grid grid-cols-4 gap-2">
      {steps.map((s, i) => (
        <li key={s} className="grid gap-1.5">
          <span
            className={cn(
              "h-1.5 rounded-full",
              i <= idx
                ? status === "Expired"
                  ? "bg-muted-foreground/40"
                  : "bg-primary"
                : "bg-muted",
            )}
          />
          <span
            className={cn(
              "text-[11px] sm:text-xs",
              i === idx
                ? "font-medium text-foreground"
                : "text-muted-foreground",
            )}
          >
            {s}
          </span>
        </li>
      ))}
    </ol>
  );
}
