"use client";

import React, { useMemo, useState } from "react";
import {
  Bell,
  ChartColumn,
  MessagesSquare,
  Send,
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
  Languages,
  Check,
  Landmark,
} from "lucide-react";
import { DropdownMenu as DropdownMenuPrimitive } from "radix-ui";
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
import { ReminderSync } from "@/components/reminder-sync";
import { EVENT_TONE } from "@/components/matter/event-calendar";
import { fmtDate, fmtTime, relDays, todayISO } from "@/lib/format";
import { navigate, type View } from "@/lib/router";
import { useDB } from "@/lib/store";
import { useUI } from "@/lib/ui-state";
import { interpolate, translate, useLang, useT } from "@/lib/i18n";
import type { UiLang } from "@/lib/types";
import { cn } from "@/lib/utils";
import { addDays, format } from "date-fns";

const NAV: { group: string; items: { view: View; label: string; icon: React.ComponentType<{ className?: string }>; perm?: Permission }[] }[] = [
  {
    group: "Overview",
    items: [
      { view: "dashboard", label: "Dashboard", icon: LayoutDashboard },
      { view: "calendar", label: "Calendar", icon: CalendarDays },
    ],
  },
  {
    group: "Practice",
    items: [
      { view: "cases", label: "Cases", icon: Briefcase, perm: "matters.view" },
      { view: "contracts", label: "Contracts", icon: FileSignature, perm: "matters.view" },
      { view: "clients", label: "Clients", icon: Users, perm: "clients.view" },
      { view: "intake", label: "Consultations", icon: MessagesSquare, perm: "clients.view" },
      { view: "library", label: "Law library", icon: Landmark, perm: "library.view" },
    ],
  },
  {
    group: "Firm",
    items: [
      { view: "billing", label: "Billing", icon: Receipt, perm: "billing.view" },
      { view: "reports", label: "Reports", icon: ChartColumn, perm: "reports.view" },
      { view: "reminders", label: "Telegram reminders", icon: Send, perm: "calendar.edit" },
      { view: "templates", label: "Templates", icon: FileText, perm: "matters.view" },
      { view: "team", label: "Lawyers & staff", icon: UsersRound, perm: "team.view" },
      { view: "audit", label: "Audit trail", icon: History, perm: "audit.view" },
      { view: "settings", label: "Firm settings", icon: Settings, perm: "settings.manage" },
    ],
  },
];

const SECTION_OF: Partial<Record<View, View>> = { case: "cases", contract: "contracts", client: "clients", law: "library" };

function FirmMark({ compact = false }: { compact?: boolean }) {
  const { db } = useDB();
  const t = useT();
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
          <p className="truncate text-sm leading-tight font-semibold">{f.name || t("Your law firm")}</p>
          <p className="truncate text-[11px] text-sidebar-foreground/60">{t("Sala · case management")}</p>
        </div>
      )}
    </a>
  );
}

function SideNav({ current, onNavigate }: { current: View; onNavigate?: () => void }) {
  const { db, can } = useDB();
  const t = useT();
  const { lang } = useLang();
  const active = SECTION_OF[current] ?? current;
  const counts: Partial<Record<View, number>> = {
    cases: db.cases.filter((c) => c.status !== "Closed").length,
    contracts: db.contracts.filter((c) => c.status !== "Signed" && c.status !== "Expired").length,
    billing: db.invoices.filter((i) => i.status === "Overdue").length || undefined,
    // Telegram reminders that could not be sent.
    reminders: db.reminders.filter((r) => r.status === "Not sent").length || undefined,
  };
  return (
    <div className="flex h-full flex-col gap-4 bg-sidebar p-3 text-sidebar-foreground">
      <div className="px-2 pt-1">
        <FirmMark />
      </div>
      <nav className="flex-1 space-y-5 overflow-y-auto">
        {NAV.map((g) => ({ ...g, items: g.items.filter((i) => !i.perm || can(i.perm)) })).filter((g) => g.items.length).map((g) => (
          <div key={g.group}>
            <p className="px-3 pb-1.5 text-[11px] font-medium text-sidebar-foreground/50">{t(g.group)}</p>
            <ul className="space-y-0.5">
              {g.items.map(({ view, label, icon: Icon }) => (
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
                    {lang === "km" ? (
                      <span className="min-w-0 flex-1 leading-snug" title={t(label)}>
                        {t(label)}
                      </span>
                    ) : (
                      <span className="flex-1 truncate">
                        {label}
                        <span className="block truncate font-khmer text-[10px] leading-tight opacity-50">{translate("km", label)}</span>
                      </span>
                    )}
                    {counts[view] ? (
                      <span
                        className={cn(
                          "rounded-full px-1.5 text-[11px] tabular-nums",
                          view === "billing" ? "bg-destructive text-white" : "bg-sidebar-foreground/10"
                        )}
                      >
                        {counts[view]}
                        <span className="sr-only">
                          {view === "billing" ? t("overdue") : view === "reminders" ? t("not sent") : t("open")}
                        </span>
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
  const t = useT();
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
            placeholder={can("matters.view") ? t("Search cases, contracts, clients, ID numbers") : t("Search clients by name, phone or ID")}
            aria-label={t("Search")}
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
            <span className="w-20 shrink-0 text-xs text-muted-foreground">{t(r.kind)}</span>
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
  const t = useT();
  const until = format(addDays(new Date(), 3), "yyyy-MM-dd");
  const soon = db.events
    .filter((e) => e.date >= todayISO() && e.date <= until && e.remind !== "None")
    .sort((a, b) => (a.date + (a.time ?? "")).localeCompare(b.date + (b.time ?? "")));
  const overdue = can("billing.view") ? db.invoices.filter((i) => i.status === "Overdue") : [];
  const n = soon.length + overdue.length;
  return (
    <Popover>
      <PopoverTrigger asChild>
        <Button variant="ghost" size="icon" className="relative" aria-label={n > 0 ? t("Reminders, {n} due", { n }) : t("Reminders")}>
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
          <p className="text-sm font-semibold">{t("Reminders")}</p>
          <p className="text-xs text-muted-foreground">{can("billing.view") ? t("Next 3 days and overdue invoices") : t("Next 3 days")}</p>
        </div>
        <div className="max-h-80 overflow-y-auto p-1">
          {soon.map((e) => {
            const ref = e.parentType === "case" ? legalCase(e.parentId)?.ref : e.parentType === "contract" ? contract(e.parentId)?.ref : undefined;
            return (
              <a key={e.id} href={e.parentId ? `#${e.parentType}-${e.parentId}` : "#calendar"} className="flex gap-3 rounded-md px-3 py-2 hover:bg-accent">
                <span className={cn("mt-0.5 h-fit rounded border px-1 text-[10px]", EVENT_TONE[e.kind])}>{t(e.kind)}</span>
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
              <span className="mt-0.5 h-fit rounded border border-destructive/30 bg-destructive/10 px-1 text-[10px] text-destructive">{t("Overdue")}</span>
              <span className="min-w-0 flex-1">
                <span className="block truncate text-sm">
                  {i.number} · {i.billTo}
                </span>
                <span className="text-xs text-muted-foreground">{t("Was due {date}", { date: fmtDate(i.dueDate) })}</span>
              </span>
            </a>
          ))}
          {n === 0 && <p className="px-3 py-6 text-center text-sm text-muted-foreground">{t("Nothing due soon")}</p>}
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
  const t = useT();
  const creates = [can("matters.create"), can("clients.edit"), can("team.manage")];
  return (
    <div className="min-h-dvh lg:grid lg:grid-cols-[256px_1fr]">
      <ReminderSync />
      <aside className="sticky top-0 hidden h-dvh lg:block">
        <SideNav current={current} />
      </aside>
      <Sheet open={mobile} onOpenChange={setMobile}>
        <SheetContent side="left" className="w-72 border-0 p-0">
          <SheetTitle className="sr-only">{t("Navigation")}</SheetTitle>
          <SideNav current={current} onNavigate={() => setMobile(false)} />
        </SheetContent>
      </Sheet>
      <div className="flex min-w-0 flex-col">
        <PreviewBanner />
        <header className="sticky top-0 z-30 flex h-14 items-center gap-2 border-b bg-background/85 px-3 backdrop-blur sm:px-6">
          <Button variant="ghost" size="icon" className="lg:hidden" onClick={() => setMobile(true)} aria-label={t("Open menu")}>
            <Menu />
          </Button>
          <GlobalSearch />
          <div className="ml-auto flex items-center gap-1">
            {creates.some(Boolean) && (
            <DropdownMenu>
              <DropdownMenuTrigger asChild>
                <Button size="sm" className="gap-1">
                  <Plus /> <span className="hidden sm:inline">{t("New")}</span>
                  <span className="sr-only sm:hidden">{t("New")}</span> <ChevronDown className="opacity-70" />
                </Button>
              </DropdownMenuTrigger>
              <DropdownMenuContent align="end" className="w-52">
                <DropdownMenuLabel>{t("Create")}</DropdownMenuLabel>
                {creates[0] && (
                  <>
                    <DropdownMenuItem onSelect={() => ui.setNewCase(true)}>
                      <Briefcase /> {t("New case")}
                    </DropdownMenuItem>
                    <DropdownMenuItem onSelect={() => ui.setNewContract(true)}>
                      <FileSignature /> {t("New contract")}
                    </DropdownMenuItem>
                  </>
                )}
                {creates[1] && (
                  <DropdownMenuItem onSelect={() => ui.setNewClient(true)}>
                    <UserPlus /> {t("New client")}
                  </DropdownMenuItem>
                )}
                {creates[2] && (
                  <>
                    <DropdownMenuSeparator />
                    <DropdownMenuItem onSelect={() => ui.setNewStaff(true)}>
                      <UsersRound /> {t("Invite a team member")}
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
              aria-label={dark ? t("Use light mode") : t("Use dark mode")}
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
          {t("Prototype with sample data. Nothing is sent or stored outside this browser.")}
        </footer>
      </div>
    </div>
  );
}

/** Shown while a partner previews the app at another access level. */
function PreviewBanner() {
  const { previewing, access, setPreviewAccess } = useDB();
  const t = useT();
  if (!previewing) return null;
  return (
    <div className="sticky top-0 z-40 flex flex-wrap items-center justify-center gap-x-3 gap-y-1 bg-warning px-3 py-1.5 text-center text-sm text-[oklch(0.25_0.05_70)]">
      <Eye className="size-4" />
      <span>
        {interpolate(t("Previewing Sala with {level} access. Menus and buttons match what that person sees."), {
          level: <strong>{t(accessLabel(access))}</strong>,
        })}
      </span>
      <button
        type="button"
        onClick={() => setPreviewAccess(undefined)}
        className="inline-flex cursor-pointer items-center gap-1 rounded-md bg-black/10 px-2 py-0.5 font-medium hover:bg-black/15"
      >
        <X className="size-3.5" /> {t("Exit preview")}
      </button>
    </div>
  );
}

function UserMenu({ side }: { side: "sidebar" | "header" }) {
  const { me, access, previewing, signOut, db } = useDB();
  const t = useT();
  const { lang, setLang } = useLang();
  const [switching, setSwitching] = useState(false);
  const trigger =
    side === "sidebar" ? (
      <button type="button" className="flex w-full cursor-pointer items-center gap-3 rounded-lg bg-sidebar-accent/60 p-2.5 text-left hover:bg-sidebar-accent">
        <PersonAvatar name={me.name} photo={me.photo} className="size-8" />
        <span className="min-w-0 flex-1">
          <span className="block truncate text-sm font-medium">{me.name}</span>
          <span className="block truncate text-[11px] text-sidebar-foreground/60">
            {t(me.role)} · {t(accessLabel(access))}
            {previewing ? ` ${t("(preview)")}` : ""}
          </span>
        </span>
        <ChevronDown className="size-4 opacity-60" />
      </button>
    ) : (
      <Button variant="ghost" size="icon" className="rounded-full lg:hidden" aria-label={t("Your account")}>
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
            <p className="truncate text-xs text-muted-foreground">{me.email || t(me.role)}</p>
            <div className="mt-1.5 flex items-center gap-1.5">
              <AccessBadge level={me.access} />
              {previewing && <span className="text-xs text-warning-foreground">{t("previewing {level}", { level: t(accessLabel(access)) })}</span>}
            </div>
          </div>
          <DropdownMenuSeparator />
          <LanguageItems lang={lang} onChange={setLang} label={t("Language")} />
          <DropdownMenuSeparator />
          <DropdownMenuItem onSelect={() => setSwitching(true)}>
            <Repeat2 /> {me.access === "Partner" ? t("Preview access or switch user") : t("Switch user")}
          </DropdownMenuItem>
          {db.sessionUserId && (
            <DropdownMenuItem
              onSelect={() => {
                signOut();
                toast(t("Signed out"));
              }}
            >
              <LogOut /> {t("Sign out")}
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
  const t = useT();
  const people = db.staff.filter((s) => canSignIn(s) && s.account === "Active");
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-lg">
        <DialogHeader>
          <DialogTitle>{me.access === "Partner" ? t("Preview access or switch user") : t("Switch user")}</DialogTitle>
          <DialogDescription>{t("For trying the prototype. In the real app people sign in with their own password.")}</DialogDescription>
        </DialogHeader>
        {me.access === "Partner" && (
          <section className="grid gap-2">
            <p className="flex items-center gap-1.5 text-sm font-medium">
              <ShieldCheck className="size-4" /> {t("See the app as an access level")}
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
                      toast(a.value === "Partner" ? t("Back to your own access") : t("Previewing as {level}", { level: t(a.label) }));
                    }}
                    className={cn(
                      "cursor-pointer rounded-lg border p-2.5 text-left transition-colors hover:border-primary/60",
                      on && "border-primary bg-primary/5 ring-1 ring-primary"
                    )}
                  >
                    <span className={cn("inline-block rounded border px-1.5 text-xs font-medium", ACCESS_TONE[a.value])}>{t(a.label)}</span>
                    <span className="mt-1 block text-xs text-muted-foreground">{t(a.description)}</span>
                  </button>
                );
              })}
            </div>
          </section>
        )}
        <section className="grid gap-2">
          <p className="flex items-center gap-1.5 text-sm font-medium">
            <UserCog className="size-4" /> {t("Sign in as someone else")}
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
                  toast.success(t("Signed in as {name}", { name: p.name }), { description: t("{level} access", { level: t(accessLabel(p.access)) }) });
                }}
                className="flex w-full cursor-pointer items-center gap-3 border-b px-3 py-2 text-left last:border-b-0 hover:bg-accent disabled:cursor-default disabled:bg-muted/50"
              >
                <PersonAvatar name={p.name} photo={p.photo} className="size-7" />
                <span className="min-w-0 flex-1">
                  <span className="block truncate text-sm">{p.name}</span>
                  <span className="block truncate text-xs text-muted-foreground">{t(p.role)}</span>
                </span>
                {p.id === me.id ? <span className="text-xs text-muted-foreground">{t("You")}</span> : <AccessBadge level={p.access} />}
              </button>
            ))}
          </div>
        </section>
      </DialogContent>
    </Dialog>
  );
}

const LANG_OPTIONS: { value: UiLang; label: string }[] = [
  { value: "en", label: "English" },
  { value: "km", label: "ខ្មែរ" },
];

/** Interface language, as radio items in the account menu. Each option is named in its own language. */
function LanguageItems({ lang, onChange, label }: { lang: UiLang; onChange: (l: UiLang) => void; label: string }) {
  return (
    <DropdownMenuPrimitive.Group>
      <DropdownMenuLabel className="flex items-center gap-2 text-xs font-normal text-muted-foreground">
        <Languages className="size-3.5" /> {label}
      </DropdownMenuLabel>
      <DropdownMenuPrimitive.RadioGroup value={lang} onValueChange={(v) => onChange(v as UiLang)}>
        {LANG_OPTIONS.map((o) => (
          <DropdownMenuPrimitive.RadioItem
            key={o.value}
            value={o.value}
            lang={o.value}
            onSelect={(e) => e.preventDefault()}
            className={cn(
              "relative flex cursor-pointer items-center gap-2 rounded-sm py-1.5 pr-2 pl-8 text-sm outline-hidden select-none focus:bg-accent focus:text-accent-foreground",
              o.value === "km" && "font-khmer"
            )}
          >
            <span className="pointer-events-none absolute left-2 flex size-3.5 items-center justify-center">
              <DropdownMenuPrimitive.ItemIndicator>
                <Check className="size-4" />
              </DropdownMenuPrimitive.ItemIndicator>
            </span>
            {o.label}
          </DropdownMenuPrimitive.RadioItem>
        ))}
      </DropdownMenuPrimitive.RadioGroup>
    </DropdownMenuPrimitive.Group>
  );
}
