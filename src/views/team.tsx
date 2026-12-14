"use client";

import { Fragment, useMemo, useState } from "react";
import { Briefcase, Check, Clock, FileSignature, KeyRound, ListTodo, Lock, Mail, MailPlus, Minus, Pencil, Phone, Plane, ShieldCheck, UserCheck, UserPlus, UserX, Users } from "lucide-react";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { ACCESS_LEVELS, can as levelCan, PERMISSIONS } from "@/lib/permissions";
import { AccessBadge } from "@/views/auth";
import type { AccessLevel } from "@/lib/types";
import { toast } from "sonner";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Progress } from "@/components/ui/progress";
import { Sheet, SheetContent, SheetDescription, SheetHeader, SheetTitle } from "@/components/ui/sheet";
import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { CaseStatusBadge, ContractStatusBadge, EmptyState, KV, PageHeader, PersonAvatar, PriorityDot } from "@/components/common";
import { differenceInCalendarDays } from "date-fns";
import { d as parseDate, fmtDate, isOverdue } from "@/lib/format";
import { useLang, useT } from "@/lib/i18n";
import { useDB } from "@/lib/store";
import { useUI } from "@/lib/ui-state";
import { LAWYER_ROLES, type DB, type Staff } from "@/lib/types";
import { cn } from "@/lib/utils";
import { StaffDialog } from "./team-dialog";

const STATUS_VARIANT = { Active: "success", "On leave": "warning", Inactive: "outline" } as const;
const CAPACITY = 14; // items that count as a full workload in this prototype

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

function workload(db: DB, s: Staff) {
  const cases = db.cases.filter((c) => c.status !== "Closed" && c.lawyerIds.includes(s.id));
  const contracts = db.contracts.filter((c) => c.status !== "Signed" && c.status !== "Expired" && c.lawyerIds.includes(s.id));
  const tasks = db.tasks.filter((t) => t.status !== "done" && t.assigneeId === s.id);
  const total = cases.length + contracts.length + tasks.length;
  return { cases, contracts, tasks, total, pct: Math.min(100, Math.round((total / CAPACITY) * 100)) };
}

export function TeamView() {
  const { db, can } = useDB();
  const manage = can("team.manage");
  const ui = useUI();
  const [tab, setTab] = useState("all");
  const [q, setQ] = useState("");
  const [openId, setOpenId] = useState<string | null>(null);
  const t = useT();
  const { lang } = useLang();

  const isLawyer = (s: Staff) => LAWYER_ROLES.includes(s.role);
  const list = useMemo(
    () =>
      db.staff
        .filter((s) => (tab === "all" ? true : tab === "invited" ? s.account === "Invited" : tab === "lawyers" ? isLawyer(s) : !isLawyer(s)))
        .filter((s) => [s.name, s.nameKh, s.role, s.staffId, s.barNo].some((x) => x?.toLowerCase().includes(q.toLowerCase()))),
    [db.staff, tab, q]
  );
  const stats = [
    { label: t("Team members"), value: db.staff.filter((s) => s.status !== "Inactive").length },
    { label: t("Lawyers"), value: db.staff.filter((s) => isLawyer(s) && s.status !== "Inactive").length },
    { label: t("On leave"), value: db.staff.filter((s) => s.status === "On leave").length },
    { label: t("Open tasks"), value: db.tasks.filter((t) => t.status !== "done").length },
  ];

  return (
    <div>
      <PageHeader
        title={t("Lawyers & staff")}
        kh={lang === "en" ? "មេធាវី និងបុគ្គលិក" : undefined}
        description={t("Who is on the team, what each person can see and do, and how much each person is carrying.")}
        actions={
          manage && (
            <Button onClick={() => ui.setNewStaff(true)}>
              <UserPlus /> {t("Invite a team member")}
            </Button>
          )
        }
      />
      <div className="mb-6 grid grid-cols-2 gap-3 lg:grid-cols-4">
        {stats.map((s) => (
          <div key={s.label}>
            <Card className="gap-1 py-4">
              <CardContent className="px-4">
                <p className="text-sm text-muted-foreground">{s.label}</p>
                <p className="text-2xl font-semibold tracking-tight tabular-nums">
                  {(s.value).toLocaleString("en-US")}
                </p>
              </CardContent>
            </Card>
          </div>
        ))}
      </div>

      <div className="mb-4 flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
        <Tabs value={tab} onValueChange={setTab}>
          <TabsList>
            <TabsTrigger value="all">{t("All ({n})", { n: db.staff.length })}</TabsTrigger>
            <TabsTrigger value="lawyers">{t("Lawyers ({n})", { n: db.staff.filter(isLawyer).length })}</TabsTrigger>
            <TabsTrigger value="staff">{t("Staff ({n})", { n: db.staff.filter((s) => !isLawyer(s)).length })}</TabsTrigger>
            {db.staff.some((s) => s.account === "Invited") && <TabsTrigger value="invited">{t("Invited ({n})", { n: db.staff.filter((s) => s.account === "Invited").length })}</TabsTrigger>}
            <TabsTrigger value="access">
              <ShieldCheck className="size-3.5" /> {t("Access levels")}
            </TabsTrigger>
          </TabsList>
        </Tabs>
        {tab !== "access" && <Input value={q} onChange={(e) => setQ(e.target.value)} placeholder={t("Search name, role, staff ID or Bar no.")} className="sm:w-72" aria-label={t("Search the team")} />}
      </div>

      {tab === "access" ? (
        <AccessMatrix />
      ) : list.length === 0 ? (
        <EmptyState icon={Users} title={t("Nobody matches")} />
      ) : (
        <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
          {list.map((s) => {
            const w = workload(db, s);
            return (
              <div key={s.id}>
                <div className={cn("border bg-card transition-colors hover:border-foreground/25", "h-full cursor-pointer rounded-lg", s.status === "Inactive" && "opacity-60")} onClick={() => setOpenId(s.id)}>
                  <div className="flex h-full flex-col gap-4 p-5">
                    <div className="flex items-start gap-3">
                      <PersonAvatar name={s.name} photo={s.photo} className="size-14 text-base" />
                      <div className="min-w-0 flex-1">
                        <p className="truncate font-semibold">{s.name}</p>
                        {s.nameKh && <p className="truncate font-khmer text-sm text-muted-foreground">{s.nameKh}</p>}
                        <p className="text-sm text-muted-foreground">{t(s.role)}</p>
                      </div>
                      <Badge variant={STATUS_VARIANT[s.status]}>{t(s.status)}</Badge>
                    </div>
                    <div className="flex flex-wrap items-center gap-1.5 text-xs">
                      <AccessBadge level={s.access} />
                      <AccountState s={s} />
                    </div>
                    <div className="grid grid-cols-2 gap-2 text-xs">
                      <div className="rounded-md bg-muted/60 px-2 py-1.5">
                        <p className="text-muted-foreground">{t("Staff ID")}</p>
                        <p className="font-mono font-medium">{s.staffId}</p>
                      </div>
                      <div className="rounded-md bg-muted/60 px-2 py-1.5">
                        <p className="text-muted-foreground">{t("Bar Association no.")}</p>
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
                          {t("{cases} cases · {contracts} contracts · {tasks} tasks", { cases: w.cases.length, contracts: w.contracts.length, tasks: w.tasks.length })}
                        </span>
                        <span className="font-medium">{w.pct}%</span>
                      </div>
                      <Progress
                        value={w.pct}
                        indicatorClassName={cn(w.pct >= 85 ? "bg-destructive" : w.pct >= 60 ? "bg-warning" : "bg-primary")}
                      />
                      {s.languages?.length ? (
                        <div className="mt-1 flex flex-wrap gap-1">
                          {s.languages.map((l) => (
                            <Badge key={l} variant="outline" className="text-[11px]">
                              {t(l)}
                            </Badge>
                          ))}
                        </div>
                      ) : null}
                    </div>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      )}

      <ProfileSheet id={openId} onClose={() => setOpenId(null)} />
    </div>
  );
}

function AccountState({ s }: { s: Staff }) {
  const t = useT();
  if (s.account === "Invited")
    return (
      <span className="inline-flex items-center gap-1 text-warning-foreground">
        <MailPlus className="size-3.5" /> {s.invitedAt ? t("Invitation sent {date}", { date: fmtDate(s.invitedAt) }) : t("Invitation sent")}
      </span>
    );
  if (s.account === "Disabled")
    return (
      <span className="inline-flex items-center gap-1 text-muted-foreground">
        <Lock className="size-3.5" /> {t("No sign-in")}
      </span>
    );
  return (
    <span className="inline-flex items-center gap-1 text-muted-foreground">
      <Clock className="size-3.5" /> {s.lastSignIn ? t("Last signed in {when}", { when: relDaysT(t, s.lastSignIn.slice(0, 10)).toLowerCase() }) : t("Never signed in")}
    </span>
  );
}

/** What each access level can do. */
function AccessMatrix() {
  const { db } = useDB();
  const t = useT();
  const { lang } = useLang();
  const groups = Array.from(new Set(PERMISSIONS.map((p) => p.group)));
  return (
    <div className="grid gap-4">
      <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
        {ACCESS_LEVELS.map((a) => {
          const people = db.staff.filter((s) => s.access === a.value && s.account !== "Disabled");
          return (
            <Card key={a.value} className="gap-2 py-4">
              <CardContent className="grid gap-2 px-4">
                <div className="flex items-center justify-between">
                  <AccessBadge level={a.value} />
                  {lang === "en" && <span className="font-khmer text-xs text-muted-foreground">{a.kh}</span>}
                </div>
                <p className="text-sm text-muted-foreground">{t(a.description)}</p>
                <div className="flex flex-wrap gap-1">
                  {people.slice(0, 6).map((p) => (
                    <PersonAvatar key={p.id} name={p.name} photo={p.photo} className="size-7 text-[10px]" />
                  ))}
                  {people.length === 0 && <span className="text-xs text-muted-foreground">{t("Nobody yet")}</span>}
                </div>
              </CardContent>
            </Card>
          );
        })}
      </div>
      <div className="overflow-x-auto rounded-lg border bg-card">
        <table className="w-full min-w-[640px] text-sm">
          <thead>
            <tr className="border-b bg-muted/50 text-left">
              <th className="px-4 py-2.5 font-medium">{t("What they can do")}</th>
              {ACCESS_LEVELS.map((a) => (
                <th key={a.value} className="w-28 px-2 py-2.5 text-center font-medium">
                  {t(a.label)}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {groups.map((g) => (
              <Fragment key={g}>
                <tr className="border-b bg-muted/20">
                  <td colSpan={5} className="px-4 py-1.5 text-xs font-medium text-muted-foreground">
                    {t(g)}
                  </td>
                </tr>
                {PERMISSIONS.filter((p) => p.group === g).map((p) => (
                  <tr key={p.key} className="border-b last:border-b-0">
                    <td className="px-4 py-2">{t(p.label)}</td>
                    {ACCESS_LEVELS.map((a) => (
                      <td key={a.value} className="px-2 py-2 text-center">
                        {levelCan(a.value, p.key) ? (
                          <Check className="mx-auto size-4 text-success" aria-label={t("Allowed")} />
                        ) : (
                          <Minus className="mx-auto size-4 text-muted-foreground/40" aria-label={t("Not allowed")} />
                        )}
                      </td>
                    ))}
                  </tr>
                ))}
              </Fragment>
            ))}
          </tbody>
        </table>
      </div>
      <ul className="grid gap-1.5 text-xs text-muted-foreground">
        <li>
          <span className="font-medium text-foreground">{t("Attorneys and attorney assistants")}</span>{" "}
          {t("see only the cases and contracts they are assigned to or opened, and only the invoices on those matters or that they created.")}
        </li>
        <li>
          <span className="font-medium text-foreground">{t("Invoice approval.")}</span>{" "}
          {t("An invoice drafted by an attorney assistant or staff member goes to the lawyers on that matter and to the partners. Until one of them approves it, it can be previewed but not downloaded, sent or paid. They can also send it back with a note. Once approved, it can be sent to the client by Telegram, email, WhatsApp or another app from under the invoice.")}
        </li>
        <li>
          {t("Everyone can use the dashboard and calendar. Every change, approval and blocked attempt is kept in the audit trail. In this prototype the levels are fixed; a partner could adjust them in the real app.")}
        </li>
      </ul>
    </div>
  );
}

function ProfileSheet({ id, onClose }: { id: string | null; onClose: () => void }) {
  const { db, staff, patch, log, legalCase, contract, can, me, audit } = useDB();
  const manage = can("team.manage");
  const [editOpen, setEditOpen] = useState(false);
  const t = useT();
  const s = staff(id ?? undefined);
  const w = s ? workload(db, s) : null;
  const setStatus = (status: Staff["status"]) => {
    if (!s) return;
    if (status === "Inactive" && s.id === me.id) return toast.error(t("You can't deactivate yourself."));
    if (!patch("staff", s.id, status === "Inactive" ? { status, account: "Disabled" } : { status })) return;
    log(`${s.name} is now ${status.toLowerCase()}`, "team", "team");
    toast.success(t("{name} set to {status}", { name: s.name, status: t(status) }));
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
                  {t(s.role)} · <Badge variant={STATUS_VARIANT[s.status]}>{t(s.status)}</Badge>
                </SheetDescription>
                <div className="mt-1 flex flex-wrap items-center justify-center gap-2 text-xs">
                  <AccessBadge level={s.access} />
                  <AccountState s={s} />
                </div>
                {manage && (
                <div className="mt-2 flex flex-wrap justify-center gap-2">
                  <Button size="sm" variant="outline" onClick={() => setEditOpen(true)}>
                    <Pencil /> {t("Edit")}
                  </Button>
                  {s.status === "Active" ? (
                    <Button size="sm" variant="outline" onClick={() => setStatus("On leave")}>
                      <Plane /> {t("Set on leave")}
                    </Button>
                  ) : (
                    <Button size="sm" variant="outline" onClick={() => setStatus("Active")}>
                      <UserCheck /> {t("Set active")}
                    </Button>
                  )}
                  {s.status !== "Inactive" && (
                    <Button size="sm" variant="ghost" className="text-destructive" onClick={() => setStatus("Inactive")}>
                      <UserX /> {t("Deactivate")}
                    </Button>
                  )}
                </div>
                )}
              </SheetHeader>
              <div className="grid gap-6 px-4 pb-8">
                {manage && <AccountPanel s={s} me={me.id} onAccess={(level) => {
                  const partners = db.staff.filter((x) => x.access === "Partner" && x.account !== "Disabled");
                  if (s.id === me.id) return toast.error(t("You can't change your own access level. Ask another partner."));
                  if (s.access === "Partner" && level !== "Partner" && partners.length <= 1) return toast.error(t("The firm needs at least one partner with full access."));
                  patch("staff", s.id, { access: level });
                  toast.success(t("{name} now has {level} access", { name: s.name, level: t(ACCESS_LEVELS.find((a) => a.value === level)?.label ?? level) }));
                }} onAccount={(account) => {
                  if (s.id === me.id) return toast.error(t("You can't turn off your own sign-in."));
                  if (account === "Disabled" && s.access === "Partner" && db.staff.filter((x) => x.access === "Partner" && x.account !== "Disabled").length <= 1)
                    return toast.error(t("The firm needs at least one partner who can sign in."));
                  patch("staff", s.id, { account });
                  toast.success(account === "Disabled" ? t("{name} can no longer sign in", { name: s.name }) : t("{name} can sign in again", { name: s.name }));
                }} onResend={() => {
                  audit({ action: "invite", entity: "Staff", entityId: s.id, label: s.name, summary: `Sent the invitation to ${s.email} again`, link: "team" });
                  patch("staff", s.id, { invitedAt: new Date().toISOString() });
                  toast.success(t("Invitation sent again to {email}", { email: s.email }), { description: t("Sample only. No email is sent.") });
                }} />}
                <dl className="grid grid-cols-2 gap-4 rounded-lg border p-4">
                  <KV label={t("Staff ID")}>
                    <span className="font-mono">{s.staffId}</span>
                  </KV>
                  <KV label={t("Bar Association no.")}>
                    <span className="font-mono">{s.barNo}</span>
                  </KV>
                  <KV label={t("Phone")}>{s.phone}</KV>
                  <KV label={t("Joined")}>{fmtDate(s.joinedAt)}</KV>
                  <KV label={t("Email")} className="col-span-2">
                    {s.email}
                  </KV>
                  <KV label={t("Languages")} className="col-span-2">
                    {s.languages?.map((l) => t(l)).join(", ")}
                  </KV>
                </dl>
                <section>
                  <h3 className="mb-2 flex items-center gap-2 text-sm font-medium">
                    <Briefcase className="size-4" /> {t("Open cases ({n})", { n: w.cases.length })}
                  </h3>
                  <div className="grid gap-1.5">
                    {w.cases.length === 0 && <p className="text-sm text-muted-foreground">{t("None assigned")}</p>}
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
                    <FileSignature className="size-4" /> {t("Contracts in progress ({n})", { n: w.contracts.length })}
                  </h3>
                  <div className="grid gap-1.5">
                    {w.contracts.length === 0 && <p className="text-sm text-muted-foreground">{t("None assigned")}</p>}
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
                    <ListTodo className="size-4" /> {t("Open tasks ({n})", { n: w.tasks.length })}
                  </h3>
                  <div className="grid gap-1.5">
                    {w.tasks.length === 0 && <p className="text-sm text-muted-foreground">{t("No open tasks")}</p>}
                    {w.tasks.map((task) => {
                      const ref = task.parentType === "case" ? legalCase(task.parentId)?.ref : task.parentType === "contract" ? contract(task.parentId)?.ref : t("Firm");
                      return (
                        <div key={task.id} className="rounded-lg border px-3 py-2 text-sm">
                          <p>{task.title}</p>
                          <p className="mt-0.5 flex items-center gap-2 text-xs text-muted-foreground">
                            <PriorityDot priority={task.priority} withLabel />
                            <span className={cn(isOverdue(task.due) && "text-destructive")}>{relDaysT(t, task.due)}</span>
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

function AccountPanel({
  s,
  me,
  onAccess,
  onAccount,
  onResend,
}: {
  s: Staff;
  me: string;
  onAccess: (l: AccessLevel) => void;
  onAccount: (a: Staff["account"]) => void;
  onResend: () => void;
}) {
  const self = s.id === me;
  const t = useT();
  return (
    <section className="grid gap-3 rounded-lg border p-4">
      <h3 className="flex items-center gap-2 text-sm font-medium">
        <KeyRound className="size-4" /> {t("Sign-in and access")}
      </h3>
      <div className="grid gap-1.5">
        <span className="text-xs text-muted-foreground">{t("Access level")}</span>
        <Select value={s.access} onValueChange={(v) => onAccess(v as AccessLevel)} disabled={self}>
          <SelectTrigger aria-label={t("Access level")}>
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            {ACCESS_LEVELS.map((a) => (
              <SelectItem key={a.value} value={a.value}>
                {t(a.label)}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
        <p className="text-xs text-muted-foreground">{self ? t("You can't change your own access.") : t(ACCESS_LEVELS.find((a) => a.value === s.access)?.description ?? "")}</p>
      </div>
      <div className="flex flex-wrap gap-2">
        {s.account === "Invited" && (
          <Button size="sm" variant="outline" onClick={onResend}>
            <MailPlus /> {t("Send invitation again")}
          </Button>
        )}
        {s.account === "Disabled" ? (
          <Button size="sm" variant="outline" onClick={() => onAccount(s.invitedAt && !s.lastSignIn ? "Invited" : "Active")}>
            <UserCheck /> {t("Allow sign-in")}
          </Button>
        ) : (
          !self && (
            <Button size="sm" variant="ghost" className="text-destructive" onClick={() => onAccount("Disabled")}>
              <Lock /> {t("Turn off sign-in")}
            </Button>
          )
        )}
      </div>
    </section>
  );
}
