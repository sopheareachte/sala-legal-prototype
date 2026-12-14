"use client";

import { useMemo, useState } from "react";
import { Briefcase, FileSignature, ListTodo, Mail, Pencil, Phone, Plane, Scale, UserCheck, UserPlus, UserX, Users } from "lucide-react";
import { toast } from "sonner";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Progress } from "@/components/ui/progress";
import { Sheet, SheetContent, SheetDescription, SheetHeader, SheetTitle } from "@/components/ui/sheet";
import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { CaseStatusBadge, ContractStatusBadge, EmptyState, KV, PageHeader, PersonAvatar, PriorityDot } from "@/components/common";
import { BlurFade } from "@/components/magicui/blur-fade";
import { MagicCard } from "@/components/magicui/magic-card";
import { NumberTicker } from "@/components/magicui/number-ticker";
import { fmtDate, relDays, isOverdue } from "@/lib/format";
import { useDB } from "@/lib/store";
import { useUI } from "@/lib/ui-state";
import { LAWYER_ROLES, type DB, type Staff } from "@/lib/types";
import { cn } from "@/lib/utils";
import { StaffDialog } from "./team-dialog";

const STATUS_VARIANT = { Active: "success", "On leave": "warning", Inactive: "outline" } as const;
const CAPACITY = 14; // items that count as a full workload in this prototype

function workload(db: DB, s: Staff) {
  const cases = db.cases.filter((c) => c.status !== "Closed" && c.lawyerIds.includes(s.id));
  const contracts = db.contracts.filter((c) => c.status !== "Signed" && c.status !== "Expired" && c.lawyerIds.includes(s.id));
  const tasks = db.tasks.filter((t) => t.status !== "done" && t.assigneeId === s.id);
  const total = cases.length + contracts.length + tasks.length;
  return { cases, contracts, tasks, total, pct: Math.min(100, Math.round((total / CAPACITY) * 100)) };
}

export function TeamView() {
  const { db } = useDB();
  const ui = useUI();
  const [tab, setTab] = useState("all");
  const [q, setQ] = useState("");
  const [openId, setOpenId] = useState<string | null>(null);

  const isLawyer = (s: Staff) => LAWYER_ROLES.includes(s.role);
  const list = useMemo(
    () =>
      db.staff
        .filter((s) => (tab === "all" ? true : tab === "lawyers" ? isLawyer(s) : !isLawyer(s)))
        .filter((s) => [s.name, s.nameKh, s.role, s.staffId, s.barNo].some((x) => x?.toLowerCase().includes(q.toLowerCase()))),
    [db.staff, tab, q]
  );
  const stats = [
    { label: "Team members", value: db.staff.filter((s) => s.status !== "Inactive").length, icon: Users },
    { label: "Lawyers", value: db.staff.filter((s) => isLawyer(s) && s.status !== "Inactive").length, icon: Scale },
    { label: "On leave", value: db.staff.filter((s) => s.status === "On leave").length, icon: Plane },
    { label: "Open tasks", value: db.tasks.filter((t) => t.status !== "done").length, icon: ListTodo },
  ];

  return (
    <div>
      <PageHeader
        title="Lawyers & staff"
        kh="មេធាវី និងបុគ្គលិក"
        description="Who is on the team, their Bar Association numbers and how much each person is carrying."
        actions={
          <Button onClick={() => ui.setNewStaff(true)}>
            <UserPlus /> Add lawyer or staff
          </Button>
        }
      />
      <div className="mb-6 grid grid-cols-2 gap-3 lg:grid-cols-4">
        {stats.map((s, i) => (
          <BlurFade key={s.label} delay={0.04 * i}>
            <Card className="gap-1 py-4">
              <CardContent className="px-4">
                <p className="flex items-center gap-1.5 text-xs text-muted-foreground">
                  <s.icon className="size-3.5" />
                  {s.label}
                </p>
                <p className="text-2xl font-semibold">
                  <NumberTicker value={s.value} />
                </p>
              </CardContent>
            </Card>
          </BlurFade>
        ))}
      </div>

      <div className="mb-4 flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
        <Tabs value={tab} onValueChange={setTab}>
          <TabsList>
            <TabsTrigger value="all">All ({db.staff.length})</TabsTrigger>
            <TabsTrigger value="lawyers">Lawyers ({db.staff.filter(isLawyer).length})</TabsTrigger>
            <TabsTrigger value="staff">Staff ({db.staff.filter((s) => !isLawyer(s)).length})</TabsTrigger>
          </TabsList>
        </Tabs>
        <Input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search name, role, staff ID or Bar no." className="sm:w-72" />
      </div>

      {list.length === 0 ? (
        <EmptyState icon={Users} title="Nobody matches" />
      ) : (
        <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
          {list.map((s, i) => {
            const w = workload(db, s);
            return (
              <BlurFade key={s.id} delay={0.03 * i}>
                <MagicCard className={cn("h-full cursor-pointer rounded-xl", s.status === "Inactive" && "opacity-60")} onClick={() => setOpenId(s.id)}>
                  <div className="flex h-full flex-col gap-4 p-5">
                    <div className="flex items-start gap-3">
                      <PersonAvatar name={s.name} photo={s.photo} className="size-14 text-base" />
                      <div className="min-w-0 flex-1">
                        <p className="truncate font-semibold">{s.name}</p>
                        {s.nameKh && <p className="truncate font-khmer text-sm text-muted-foreground">{s.nameKh}</p>}
                        <p className="text-sm text-muted-foreground">{s.role}</p>
                      </div>
                      <Badge variant={STATUS_VARIANT[s.status]}>{s.status}</Badge>
                    </div>
                    <div className="grid grid-cols-2 gap-2 text-xs">
                      <div className="rounded-md bg-muted/60 px-2 py-1.5">
                        <p className="text-muted-foreground">Staff ID</p>
                        <p className="font-mono font-medium">{s.staffId}</p>
                      </div>
                      <div className="rounded-md bg-muted/60 px-2 py-1.5">
                        <p className="text-muted-foreground">Bar Association no.</p>
                        <p className="font-mono font-medium">{s.barNo ?? "—"}</p>
                      </div>
                    </div>
                    <div className="grid gap-1 text-sm text-muted-foreground">
                      <span className="inline-flex items-center gap-2">
                        <Phone className="size-3.5" /> {s.phone}
                      </span>
                      <span className="inline-flex min-w-0 items-center gap-2">
                        <Mail className="size-3.5 shrink-0" /> <span className="truncate">{s.email}</span>
                      </span>
                    </div>
                    <div className="mt-auto grid gap-1.5">
                      <div className="flex justify-between text-xs">
                        <span className="text-muted-foreground">
                          {w.cases.length} cases · {w.contracts.length} contracts · {w.tasks.length} tasks
                        </span>
                        <span className="font-medium">{w.pct}%</span>
                      </div>
                      <Progress
                        value={w.pct}
                        indicatorClassName={cn(w.pct >= 85 ? "bg-brand-red" : w.pct >= 60 ? "bg-warning" : "bg-primary")}
                      />
                      {s.languages?.length ? (
                        <div className="mt-1 flex flex-wrap gap-1">
                          {s.languages.map((l) => (
                            <Badge key={l} variant="outline" className="text-[11px]">
                              {l}
                            </Badge>
                          ))}
                        </div>
                      ) : null}
                    </div>
                  </div>
                </MagicCard>
              </BlurFade>
            );
          })}
        </div>
      )}

      <ProfileSheet id={openId} onClose={() => setOpenId(null)} />
    </div>
  );
}

function ProfileSheet({ id, onClose }: { id: string | null; onClose: () => void }) {
  const { db, staff, patch, log, legalCase, contract } = useDB();
  const [editOpen, setEditOpen] = useState(false);
  const s = staff(id ?? undefined);
  const w = s ? workload(db, s) : null;
  const setStatus = (status: Staff["status"]) => {
    if (!s) return;
    patch("staff", s.id, { status });
    log(`${s.name} is now ${status.toLowerCase()}`, "team", "team");
    toast.success(`${s.name} set to ${status}`);
  };
  return (
    <>
      <Sheet open={!!s} onOpenChange={(o) => !o && onClose()}>
        <SheetContent className="overflow-y-auto">
          {s && w && (
            <>
              <SheetHeader className="items-center pt-8 text-center">
                <PersonAvatar name={s.name} photo={s.photo} className="size-20 text-xl" />
                <SheetTitle className="text-lg">{s.name}</SheetTitle>
                {s.nameKh && <p className="font-khmer text-sm text-muted-foreground">{s.nameKh}</p>}
                <SheetDescription>
                  {s.role} · <Badge variant={STATUS_VARIANT[s.status]}>{s.status}</Badge>
                </SheetDescription>
                <div className="mt-2 flex flex-wrap justify-center gap-2">
                  <Button size="sm" variant="outline" onClick={() => setEditOpen(true)}>
                    <Pencil /> Edit
                  </Button>
                  {s.status === "Active" ? (
                    <Button size="sm" variant="outline" onClick={() => setStatus("On leave")}>
                      <Plane /> Set on leave
                    </Button>
                  ) : (
                    <Button size="sm" variant="outline" onClick={() => setStatus("Active")}>
                      <UserCheck /> Set active
                    </Button>
                  )}
                  {s.status !== "Inactive" && (
                    <Button size="sm" variant="ghost" className="text-destructive" onClick={() => setStatus("Inactive")}>
                      <UserX /> Deactivate
                    </Button>
                  )}
                </div>
              </SheetHeader>
              <div className="grid gap-6 px-4 pb-8">
                <dl className="grid grid-cols-2 gap-4 rounded-xl border p-4">
                  <KV label="Staff ID">
                    <span className="font-mono">{s.staffId}</span>
                  </KV>
                  <KV label="Bar Association no.">
                    <span className="font-mono">{s.barNo}</span>
                  </KV>
                  <KV label="Phone">{s.phone}</KV>
                  <KV label="Joined">{fmtDate(s.joinedAt)}</KV>
                  <KV label="Email" className="col-span-2">
                    {s.email}
                  </KV>
                  <KV label="Languages" className="col-span-2">
                    {s.languages?.join(", ")}
                  </KV>
                </dl>
                <section>
                  <h3 className="mb-2 flex items-center gap-2 text-sm font-medium">
                    <Briefcase className="size-4" /> Open cases ({w.cases.length})
                  </h3>
                  <div className="grid gap-1.5">
                    {w.cases.length === 0 && <p className="text-sm text-muted-foreground">None assigned</p>}
                    {w.cases.map((c) => (
                      <a key={c.id} href={`#case-${c.id}`} onClick={onClose} className="flex items-center gap-2 rounded-lg border px-3 py-2 text-sm hover:bg-accent">
                        <span className="font-mono text-xs text-muted-foreground">{c.ref}</span>
                        <span className="flex-1 truncate">{c.title}</span>
                        <CaseStatusBadge status={c.status} />
                      </a>
                    ))}
                  </div>
                </section>
                <section>
                  <h3 className="mb-2 flex items-center gap-2 text-sm font-medium">
                    <FileSignature className="size-4" /> Contracts in progress ({w.contracts.length})
                  </h3>
                  <div className="grid gap-1.5">
                    {w.contracts.length === 0 && <p className="text-sm text-muted-foreground">None assigned</p>}
                    {w.contracts.map((c) => (
                      <a key={c.id} href={`#contract-${c.id}`} onClick={onClose} className="flex items-center gap-2 rounded-lg border px-3 py-2 text-sm hover:bg-accent">
                        <span className="font-mono text-xs text-muted-foreground">{c.ref}</span>
                        <span className="flex-1 truncate">{c.title}</span>
                        <ContractStatusBadge status={c.status} />
                      </a>
                    ))}
                  </div>
                </section>
                <section>
                  <h3 className="mb-2 flex items-center gap-2 text-sm font-medium">
                    <ListTodo className="size-4" /> Open tasks ({w.tasks.length})
                  </h3>
                  <div className="grid gap-1.5">
                    {w.tasks.length === 0 && <p className="text-sm text-muted-foreground">No open tasks</p>}
                    {w.tasks.map((t) => {
                      const ref = t.parentType === "case" ? legalCase(t.parentId)?.ref : t.parentType === "contract" ? contract(t.parentId)?.ref : "Firm";
                      return (
                        <div key={t.id} className="rounded-lg border px-3 py-2 text-sm">
                          <p>{t.title}</p>
                          <p className="mt-0.5 flex items-center gap-2 text-xs text-muted-foreground">
                            <PriorityDot priority={t.priority} withLabel />
                            <span className={cn(isOverdue(t.due) && "text-destructive")}>{relDays(t.due)}</span>
                            <span className="font-mono">{ref}</span>
                          </p>
                        </div>
                      );
                    })}
                  </div>
                </section>
              </div>
            </>
          )}
        </SheetContent>
      </Sheet>
      <StaffDialog open={editOpen} onOpenChange={setEditOpen} staff={s} />
    </>
  );
}
