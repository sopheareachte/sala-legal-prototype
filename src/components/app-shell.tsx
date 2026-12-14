"use client";

import React, { useMemo, useState } from "react";
import {
  Bell,
  Briefcase,
  CalendarDays,
  ChevronDown,
  FileSignature,
  FileText,
  LayoutDashboard,
  Menu,
  Moon,
  Plus,
  Receipt,
  Search,
  Settings,
  Sun,
  UserPlus,
  Users,
  UsersRound,
  Scale,
  ShieldCheck,
  History,
  LogOut,
  Repeat2,
  Eye,
  X,
  UserCog,
} from "lucide-react";
import { toast } from "sonner";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { ACCESS_LEVELS, ACCESS_TONE, accessLabel, canSignIn, type Permission } from "@/lib/permissions";
import { AccessBadge } from "@/views/auth";
import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { Input } from "@/components/ui/input";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { Sheet, SheetContent, SheetTitle } from "@/components/ui/sheet";
import { PersonAvatar } from "@/components/common";
import { EVENT_TONE } from "@/components/matter/event-calendar";
import { fmtDate, fmtTime, relDays, todayISO } from "@/lib/format";
import { navigate, type View } from "@/lib/router";
import { useDB } from "@/lib/store";
import { useUI } from "@/lib/ui-state";
import { cn } from "@/lib/utils";
import { addDays, format } from "date-fns";

const NAV: { group: string; items: { view: View; label: string; kh: string; icon: React.ComponentType<{ className?: string }>; perm?: Permission }[] }[] = [
  {
    group: "Overview",
    items: [
      { view: "dashboard", label: "Dashboard", kh: "ផ្ទាំងគ្រប់គ្រង", icon: LayoutDashboard },
      { view: "calendar", label: "Calendar", kh: "ប្រតិទិន", icon: CalendarDays },
    ],
  },
  {
    group: "Practice",
    items: [
      { view: "cases", label: "Cases", kh: "សំណុំរឿង", icon: Briefcase, perm: "matters.view" },
      { view: "contracts", label: "Contracts", kh: "កិច្ចសន្យា", icon: FileSignature, perm: "matters.view" },
      { view: "clients", label: "Clients", kh: "អតិថិជន", icon: Users, perm: "clients.view" },
    ],
  },
  {
    group: "Firm",
    items: [
      { view: "billing", label: "Billing", kh: "វិក្កយបត្រ", icon: Receipt, perm: "billing.view" },
      { view: "templates", label: "Templates", kh: "គំរូឯកសារ", icon: FileText, perm: "matters.view" },
      { view: "team", label: "Lawyers & staff", kh: "មេធាវី និងបុគ្គលិក", icon: UsersRound, perm: "team.view" },
      { view: "audit", label: "Audit trail", kh: "កំណត់ត្រាសកម្មភាព", icon: History, perm: "audit.view" },
      { view: "settings", label: "Firm settings", kh: "ការកំណត់", icon: Settings, perm: "settings.manage" },
    ],
  },
];

const SECTION_OF: Partial<Record<View, View>> = { case: "cases", contract: "contracts", client: "clients" };

function FirmMark({ compact = false }: { compact?: boolean }) {
  const { db } = useDB();
  const f = db.firm;
  return (
    <a href="#dashboard" className="flex min-w-0 items-center gap-3">
      {f.logo ? (
        // eslint-disable-next-line @next/next/no-img-element
        <img src={f.logo} alt="" className="size-9 shrink-0 rounded-lg bg-white object-contain p-0.5" />
      ) : (
        <div className="flex size-9 shrink-0 items-center justify-center rounded-lg bg-sidebar-primary text-sidebar-primary-foreground">
          <Scale className="size-5" />
        </div>
      )}
      {!compact && (
        <div className="min-w-0">
          <p className="truncate text-sm leading-tight font-semibold">{f.name || "Your law firm"}</p>
          <p className="truncate text-[11px] text-sidebar-foreground/60">Sala · case management</p>
        </div>
      )}
    </a>
  );
}

function SideNav({ current, onNavigate }: { current: View; onNavigate?: () => void }) {
  const { db, can } = useDB();
  const active = SECTION_OF[current] ?? current;
  const counts: Partial<Record<View, number>> = {
    cases: db.cases.filter((c) => c.status !== "Closed").length,
    contracts: db.contracts.filter((c) => c.status !== "Signed" && c.status !== "Expired").length,
    billing: db.invoices.filter((i) => i.status === "Overdue").length || undefined,
  };
  return (
    <div className="flex h-full flex-col gap-4 bg-sidebar p-3 text-sidebar-foreground">
      <div className="px-2 pt-1">
        <FirmMark />
      </div>
      <nav className="flex-1 space-y-5 overflow-y-auto">
        {NAV.map((g) => ({ ...g, items: g.items.filter((i) => !i.perm || can(i.perm)) })).filter((g) => g.items.length).map((g) => (
          <div key={g.group}>
            <p className="px-3 pb-1.5 text-[11px] font-medium text-sidebar-foreground/50">{g.group}</p>
            <ul className="space-y-0.5">
              {g.items.map(({ view, label, kh, icon: Icon }) => (
                <li key={view}>
                  <a
                    href={`#${view}`}
                    onClick={onNavigate}
                    className={cn(
                      "group flex items-center gap-3 rounded-lg px-3 py-2 text-sm transition-colors hover:bg-sidebar-accent hover:text-sidebar-accent-foreground",
                      active === view && "bg-sidebar-accent font-medium text-sidebar-accent-foreground"
                    )}
                  >
                    <Icon className={cn("size-4 shrink-0 opacity-70", active === view && "opacity-100")} />
                    <span className="flex-1 truncate">
                      {label}
                      <span className="block truncate font-khmer text-[10px] leading-tight opacity-50">{kh}</span>
                    </span>
                    {counts[view] ? (
                      <span
                        className={cn(
                          "rounded-full px-1.5 text-[11px] tabular-nums",
                          view === "billing" ? "bg-destructive text-white" : "bg-sidebar-foreground/10"
                        )}
                      >
                        {counts[view]}
                      </span>
                    ) : null}
                  </a>
                </li>
              ))}
            </ul>
          </div>
        ))}
      </nav>
      <UserMenu side="sidebar" />
    </div>
  );
}

function GlobalSearch() {
  const { db, can } = useDB();
  const [q, setQ] = useState("");
  const [open, setOpen] = useState(false);
  const results = useMemo(() => {
    const s = q.trim().toLowerCase();
    if (!s) return [];
    const hit = (...xs: (string | undefined)[]) => xs.some((x) => x?.toLowerCase().includes(s));
    const matters = can("matters.view");
    const clients = can("clients.view");
    return [
      ...(matters ? db.cases : []).filter((c) => hit(c.ref, c.title, c.court)).map((c) => ({ to: `case-${c.id}`, kind: "Case", title: c.title, sub: c.ref })),
      ...(matters ? db.contracts : []).filter((c) => hit(c.ref, c.title, ...c.parties.map((p) => p.name))).map((c) => ({ to: `contract-${c.id}`, kind: "Contract", title: c.title, sub: c.ref })),
      ...(clients ? db.clients : []).filter((c) => hit(c.name, c.nameKh, c.phone, c.idNumber)).map((c) => ({ to: `client-${c.id}`, kind: "Client", title: c.name, sub: c.phone })),
    ].slice(0, 8);
  }, [q, db, can]);
  return (
    <Popover open={open && results.length > 0} onOpenChange={setOpen}>
      <PopoverTrigger asChild>
        <div className="relative w-full max-w-md">
          <Search className="absolute top-2.5 left-3 size-4 text-muted-foreground" />
          <Input
            value={q}
            onChange={(e) => {
              setQ(e.target.value);
              setOpen(true);
            }}
            onFocus={() => setOpen(true)}
            placeholder={can("matters.view") ? "Search cases, contracts, clients, ID numbers" : "Search clients by name, phone or ID"}
            aria-label="Search"
            className="h-9 bg-muted/60 pl-9 shadow-none"
          />
        </div>
      </PopoverTrigger>
      <PopoverContent align="start" className="w-(--radix-popover-trigger-width) p-1" onOpenAutoFocus={(e) => e.preventDefault()}>
        {results.map((r) => (
          <button
            type="button"
            key={r.to}
            onClick={() => {
              navigate(r.to);
              setOpen(false);
              setQ("");
            }}
            className="flex w-full cursor-pointer items-center gap-3 rounded-md px-2 py-1.5 text-left text-sm hover:bg-accent"
          >
            <span className="w-16 shrink-0 text-xs text-muted-foreground">{r.kind}</span>
            <span className="min-w-0 flex-1 truncate">{r.title}</span>
            <span className="shrink-0 font-mono text-xs text-muted-foreground">{r.sub}</span>
          </button>
        ))}
      </PopoverContent>
    </Popover>
  );
}

function Notifications() {
  const { db, legalCase, contract, can } = useDB();
  const until = format(addDays(new Date(), 3), "yyyy-MM-dd");
  const soon = db.events
    .filter((e) => e.date >= todayISO() && e.date <= until && e.remind !== "None")
    .sort((a, b) => (a.date + (a.time ?? "")).localeCompare(b.date + (b.time ?? "")));
  const overdue = can("billing.view") ? db.invoices.filter((i) => i.status === "Overdue") : [];
  const n = soon.length + overdue.length;
  return (
    <Popover>
      <PopoverTrigger asChild>
        <Button variant="ghost" size="icon" className="relative" aria-label="Reminders">
          <Bell />
          {n > 0 && (
            <span className="absolute top-1 right-1 flex size-4 items-center justify-center rounded-full bg-destructive text-[10px] font-semibold text-white">
              {n}
            </span>
          )}
        </Button>
      </PopoverTrigger>
      <PopoverContent align="end" className="w-80 p-0">
        <div className="border-b px-4 py-3">
          <p className="text-sm font-semibold">Reminders</p>
          <p className="text-xs text-muted-foreground">Next 3 days and overdue invoices</p>
        </div>
        <div className="max-h-80 overflow-y-auto p-1">
          {soon.map((e) => {
            const ref = e.parentType === "case" ? legalCase(e.parentId)?.ref : e.parentType === "contract" ? contract(e.parentId)?.ref : undefined;
            return (
              <a key={e.id} href={e.parentId ? `#${e.parentType}-${e.parentId}` : "#calendar"} className="flex gap-3 rounded-md px-3 py-2 hover:bg-accent">
                <span className={cn("mt-0.5 h-fit rounded border px-1 text-[10px]", EVENT_TONE[e.kind])}>{e.kind}</span>
                <span className="min-w-0 flex-1">
                  <span className="block truncate text-sm">{e.title}</span>
                  <span className="text-xs text-muted-foreground">
                    {relDays(e.date)} {e.time && `· ${fmtTime(e.time)}`} {ref && `· ${ref}`}
                  </span>
                </span>
              </a>
            );
          })}
          {overdue.map((i) => (
            <a key={i.id} href="#billing" className="flex gap-3 rounded-md px-3 py-2 hover:bg-accent">
              <span className="mt-0.5 h-fit rounded border border-destructive/30 bg-destructive/10 px-1 text-[10px] text-destructive">Overdue</span>
              <span className="min-w-0 flex-1">
                <span className="block truncate text-sm">
                  {i.number} · {i.billTo}
                </span>
                <span className="text-xs text-muted-foreground">Was due {fmtDate(i.dueDate)}</span>
              </span>
            </a>
          ))}
          {n === 0 && <p className="px-3 py-6 text-center text-sm text-muted-foreground">Nothing due soon</p>}
        </div>
      </PopoverContent>
    </Popover>
  );
}

export function AppShell({ current, children }: { current: View; children: React.ReactNode }) {
  const [mobile, setMobile] = useState(false);
  const [dark, setDark] = useState(false);
  const ui = useUI();
  const { can } = useDB();
  const creates = [can("matters.create"), can("clients.edit"), can("team.manage")];
  return (
    <div className="min-h-dvh lg:grid lg:grid-cols-[256px_1fr]">
      <aside className="sticky top-0 hidden h-dvh lg:block">
        <SideNav current={current} />
      </aside>
      <Sheet open={mobile} onOpenChange={setMobile}>
        <SheetContent side="left" className="w-72 border-0 p-0">
          <SheetTitle className="sr-only">Navigation</SheetTitle>
          <SideNav current={current} onNavigate={() => setMobile(false)} />
        </SheetContent>
      </Sheet>
      <div className="flex min-w-0 flex-col">
        <PreviewBanner />
        <header className="sticky top-0 z-30 flex h-14 items-center gap-2 border-b bg-background/85 px-3 backdrop-blur sm:px-6">
          <Button variant="ghost" size="icon" className="lg:hidden" onClick={() => setMobile(true)} aria-label="Open menu">
            <Menu />
          </Button>
          <GlobalSearch />
          <div className="ml-auto flex items-center gap-1">
            {creates.some(Boolean) && (
            <DropdownMenu>
              <DropdownMenuTrigger asChild>
                <Button size="sm" className="gap-1">
                  <Plus /> <span className="hidden sm:inline">New</span> <ChevronDown className="opacity-70" />
                </Button>
              </DropdownMenuTrigger>
              <DropdownMenuContent align="end" className="w-52">
                <DropdownMenuLabel>Create</DropdownMenuLabel>
                {creates[0] && (
                  <>
                    <DropdownMenuItem onSelect={() => ui.setNewCase(true)}>
                      <Briefcase /> New case
                    </DropdownMenuItem>
                    <DropdownMenuItem onSelect={() => ui.setNewContract(true)}>
                      <FileSignature /> New contract
                    </DropdownMenuItem>
                  </>
                )}
                {creates[1] && (
                  <DropdownMenuItem onSelect={() => ui.setNewClient(true)}>
                    <UserPlus /> New client
                  </DropdownMenuItem>
                )}
                {creates[2] && (
                  <>
                    <DropdownMenuSeparator />
                    <DropdownMenuItem onSelect={() => ui.setNewStaff(true)}>
                      <UsersRound /> Invite a team member
                    </DropdownMenuItem>
                  </>
                )}
              </DropdownMenuContent>
            </DropdownMenu>
            )}
            <Notifications />
            <Button
              variant="ghost"
              size="icon"
              aria-label="Toggle dark mode"
              onClick={() => {
                const next = !dark;
                setDark(next);
                document.documentElement.classList.toggle("dark", next);
              }}
            >
              {dark ? <Sun /> : <Moon />}
            </Button>
            <UserMenu side="header" />
          </div>
        </header>
        <main className="mx-auto w-full max-w-[1400px] flex-1 px-3 py-6 sm:px-6 lg:px-8">{children}</main>
        <footer className="px-6 pb-6 text-center text-xs text-muted-foreground">
          Prototype with sample data. Nothing is sent or stored outside this browser.
        </footer>
      </div>
    </div>
  );
}

/** Shown while a partner previews the app at another access level. */
function PreviewBanner() {
  const { previewing, access, setPreviewAccess } = useDB();
  if (!previewing) return null;
  return (
    <div className="sticky top-0 z-40 flex flex-wrap items-center justify-center gap-x-3 gap-y-1 bg-warning px-3 py-1.5 text-center text-sm text-[oklch(0.25_0.05_70)]">
      <Eye className="size-4" />
      <span>
        Previewing Sala with <strong>{accessLabel(access)}</strong> access. Menus and buttons match what that person sees.
      </span>
      <button
        type="button"
        onClick={() => setPreviewAccess(undefined)}
        className="inline-flex cursor-pointer items-center gap-1 rounded-md bg-black/10 px-2 py-0.5 font-medium hover:bg-black/15"
      >
        <X className="size-3.5" /> Exit preview
      </button>
    </div>
  );
}

function UserMenu({ side }: { side: "sidebar" | "header" }) {
  const { me, access, previewing, signOut, db } = useDB();
  const [switching, setSwitching] = useState(false);
  const trigger =
    side === "sidebar" ? (
      <button type="button" className="flex w-full cursor-pointer items-center gap-3 rounded-lg bg-sidebar-accent/60 p-2.5 text-left hover:bg-sidebar-accent">
        <PersonAvatar name={me.name} photo={me.photo} className="size-8" />
        <span className="min-w-0 flex-1">
          <span className="block truncate text-sm font-medium">{me.name}</span>
          <span className="block truncate text-[11px] text-sidebar-foreground/60">
            {me.role} · {accessLabel(access)}
            {previewing ? " (preview)" : ""}
          </span>
        </span>
        <ChevronDown className="size-4 opacity-60" />
      </button>
    ) : (
      <Button variant="ghost" size="icon" className="rounded-full lg:hidden" aria-label="Your account">
        <PersonAvatar name={me.name} photo={me.photo} className="size-7" />
      </Button>
    );
  return (
    <>
      <DropdownMenu>
        <DropdownMenuTrigger asChild>{trigger}</DropdownMenuTrigger>
        <DropdownMenuContent align={side === "sidebar" ? "start" : "end"} side={side === "sidebar" ? "top" : "bottom"} className="w-64">
          <div className="px-2 py-1.5">
            <p className="truncate text-sm font-medium">{me.name}</p>
            <p className="truncate text-xs text-muted-foreground">{me.email || me.role}</p>
            <div className="mt-1.5 flex items-center gap-1.5">
              <AccessBadge level={me.access} />
              {previewing && <span className="text-xs text-warning-foreground">previewing {accessLabel(access)}</span>}
            </div>
          </div>
          <DropdownMenuSeparator />
          <DropdownMenuItem onSelect={() => setSwitching(true)}>
            <Repeat2 /> {me.access === "Partner" ? "Preview access or switch user" : "Switch user"}
          </DropdownMenuItem>
          {db.sessionUserId && (
            <DropdownMenuItem
              onSelect={() => {
                signOut();
                toast("Signed out");
              }}
            >
              <LogOut /> Sign out
            </DropdownMenuItem>
          )}
        </DropdownMenuContent>
      </DropdownMenu>
      <SwitchDialog open={switching} onOpenChange={setSwitching} />
    </>
  );
}

/** Prototype helper: preview an access level (partners) or sign in as another sample person. */
function SwitchDialog({ open, onOpenChange }: { open: boolean; onOpenChange: (v: boolean) => void }) {
  const { db, me, access, previewing, setPreviewAccess, signIn } = useDB();
  const people = db.staff.filter((s) => canSignIn(s) && s.account === "Active");
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-lg">
        <DialogHeader>
          <DialogTitle>Preview access or switch user</DialogTitle>
          <DialogDescription>For trying the prototype. In the real app people sign in with their own password.</DialogDescription>
        </DialogHeader>
        {me.access === "Partner" && (
          <section className="grid gap-2">
            <p className="flex items-center gap-1.5 text-sm font-medium">
              <ShieldCheck className="size-4" /> See the app as an access level
            </p>
            <div className="grid gap-2 sm:grid-cols-2">
              {ACCESS_LEVELS.map((a) => {
                const on = previewing ? access === a.value : a.value === "Partner";
                return (
                  <button
                    key={a.value}
                    type="button"
                    onClick={() => {
                      setPreviewAccess(a.value === "Partner" ? undefined : a.value);
                      onOpenChange(false);
                      toast(a.value === "Partner" ? "Back to your own access" : `Previewing as ${a.label}`);
                    }}
                    className={cn(
                      "cursor-pointer rounded-lg border p-2.5 text-left transition-colors hover:border-primary/60",
                      on && "border-primary bg-primary/5 ring-1 ring-primary"
                    )}
                  >
                    <span className={cn("inline-block rounded border px-1.5 text-xs font-medium", ACCESS_TONE[a.value])}>{a.label}</span>
                    <span className="mt-1 block text-xs text-muted-foreground">{a.description}</span>
                  </button>
                );
              })}
            </div>
          </section>
        )}
        <section className="grid gap-2">
          <p className="flex items-center gap-1.5 text-sm font-medium">
            <UserCog className="size-4" /> Sign in as someone else
          </p>
          <div className="max-h-64 overflow-y-auto rounded-lg border">
            {people.map((p) => (
              <button
                key={p.id}
                type="button"
                disabled={p.id === me.id}
                onClick={() => {
                  signIn(p.id);
                  onOpenChange(false);
                  toast.success(`Signed in as ${p.name}`, { description: `${accessLabel(p.access)} access` });
                }}
                className="flex w-full cursor-pointer items-center gap-3 border-b px-3 py-2 text-left last:border-b-0 hover:bg-accent disabled:cursor-default disabled:bg-muted/50"
              >
                <PersonAvatar name={p.name} photo={p.photo} className="size-7" />
                <span className="min-w-0 flex-1">
                  <span className="block truncate text-sm">{p.name}</span>
                  <span className="block truncate text-xs text-muted-foreground">{p.role}</span>
                </span>
                {p.id === me.id ? <span className="text-xs text-muted-foreground">You</span> : <AccessBadge level={p.access} />}
              </button>
            ))}
          </div>
        </section>
      </DialogContent>
    </Dialog>
  );
}
