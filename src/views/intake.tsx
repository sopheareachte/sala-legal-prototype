"use client";

import { useMemo, useState } from "react";
import { differenceInCalendarDays, format } from "date-fns";
import { Ban, Banknote, Briefcase, Building2, CalendarCheck, CheckCheck, MessagesSquare, MoreHorizontal, Pencil, Plus, Search, User } from "lucide-react";
import { toast } from "sonner";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Checkbox } from "@/components/ui/checkbox";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuSeparator, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Textarea } from "@/components/ui/textarea";
import { EmptyState, Field, Optional, PageHeader, StaffPicker } from "@/components/common";
import { ConflictAlert, useConflictCheck } from "@/components/conflict-alert";
import { sameName } from "@/lib/conflicts";
import { CASE_TYPES, CONTRACT_TYPES, COURTS } from "@/lib/constants";
import { d, fmtDate, fmtTime, money, todayISO, toUSD, uid } from "@/lib/format";
import { useLang, useT } from "@/lib/i18n";
import { navigate } from "@/lib/router";
import { useDB } from "@/lib/store";
import { fillTemplate, templateHtml, templatesFor } from "@/lib/templates";
import type {
  CaseType,
  Client,
  Consultation,
  ConsultationChannel,
  ConsultationStatus,
  Contract,
  ContractType,
  Currency,
  IdType,
  LegalCase,
  Party,
} from "@/lib/types";
import { cn } from "@/lib/utils";
import { newParty, partyFromClient } from "@/views/contracts/shared";

type T = ReturnType<typeof useT>;

const STATUSES: ConsultationStatus[] = ["New", "Booked", "Consulted", "Retained", "Declined"];
const CHANNELS: ConsultationChannel[] = ["Walk-in", "Phone", "Telegram", "Facebook", "Referral", "Website"];
const MATTERS: Consultation["matter"][] = [...CASE_TYPES.map((c) => c.value), "Contract"];
const ROLES: LegalCase["clientRole"][] = ["Plaintiff", "Defendant", "Accused", "Victim", "Applicant", "Respondent"];
const STATUS_VARIANT: Record<ConsultationStatus, "secondary" | "info" | "warning" | "success" | "outline"> = {
  New: "secondary",
  Booked: "info",
  Consulted: "warning",
  Retained: "success",
  Declined: "outline",
};
const OPEN: ConsultationStatus[] = ["New", "Booked", "Consulted"];

/** "Today", "In 3 days", "2 days ago", translated. */
function relLabel(t: T, iso: string) {
  const dt = d(iso);
  if (!dt) return "";
  const n = differenceInCalendarDays(dt, new Date());
  if (n === 0) return t("Today");
  if (n === 1) return t("Tomorrow");
  if (n === -1) return t("Yesterday");
  return n > 0 ? t("In {n} days", { n }) : t("{n} days ago", { n: -n });
}

/** True when the consultation has a possible conflict nobody has cleared. Older records without a stored check are checked now. */
function useFlagged() {
  const { checkConflicts } = useDB();
  return (c: Consultation) => {
    if (!OPEN.includes(c.status)) return false;
    if (c.conflictCheck) return c.conflictCheck.result === "flagged";
    return checkConflicts({ forNames: [c.name, c.nameKh ?? ""], againstNames: [c.opposingParty ?? ""], skipConsultationId: c.id }).some((m) => m.serious);
  };
}

export function IntakeView() {
  const { db, can, staff, patch, log } = useDB();
  const t = useT();
  const { lang } = useLang();
  const flagged = useFlagged();
  const [status, setStatus] = useState<"all" | ConsultationStatus>("all");
  const [q, setQ] = useState("");
  const [editing, setEditing] = useState<Consultation | "new" | null>(null);
  const [declining, setDeclining] = useState<Consultation | null>(null);
  const [retaining, setRetaining] = useState<Consultation | null>(null);
  const canEdit = can("clients.edit");
  const canOpen = canEdit && can("matters.create");

  const monthKey = format(new Date(), "yyyy-MM");
  const stats = useMemo(() => {
    const month = db.consultations.filter((c) => c.date.startsWith(monthKey));
    const retained = month.filter((c) => c.status === "Retained").length;
    const fees = month.filter((c) => c.feePaid && c.fee).reduce((s, c) => s + toUSD(c.fee ?? 0, c.feeCurrency, db.firm.khrRate), 0);
    return { total: month.length, retained, rate: month.length ? Math.round((retained / month.length) * 100) : 0, fees };
  }, [db.consultations, db.firm.khrRate, monthKey]);

  const counts = Object.fromEntries(STATUSES.map((s) => [s, db.consultations.filter((c) => c.status === s).length])) as Record<ConsultationStatus, number>;

  const shown = useMemo(() => {
    const s = q.trim().toLowerCase();
    const rank = (c: Consultation) => (c.status === "New" || c.status === "Booked" ? 0 : 1);
    return db.consultations
      .filter((c) => status === "all" || c.status === status)
      .filter((c) => !s || [c.name, c.nameKh, c.phone, c.telegram, c.summary, c.opposingParty].some((x) => x?.toLowerCase().includes(s)))
      .sort((a, b) => {
        const r = rank(a) - rank(b);
        if (r) return r;
        const ka = `${a.date} ${a.time ?? ""}`;
        const kb = `${b.date} ${b.time ?? ""}`;
        // Upcoming ones soonest first, the rest newest first.
        return rank(a) === 0 ? ka.localeCompare(kb) : kb.localeCompare(ka);
      });
  }, [db.consultations, q, status]);

  const setStatusOf = (c: Consultation, next: ConsultationStatus, extra?: Partial<Consultation>) => {
    if (!patch("consultations", c.id, { status: next, ...extra })) return false;
    log(`Consultation with ${c.name} marked ${next.toLowerCase()}`, "client", "intake");
    return true;
  };

  return (
    <div>
      <PageHeader
        title={t("Consultations")}
        kh={lang === "en" ? "ការពិគ្រោះយោបល់" : undefined}
        description={t("First meetings with people who may become clients. Check for conflicts before the meeting, then open a case or contract for those who retain the firm.")}
        actions={
          canEdit && (
            <Button onClick={() => setEditing("new")}>
              <Plus /> {t("New consultation")}
            </Button>
          )
        }
      />

      <Card className="mb-6 py-4">
        <CardContent className="grid grid-cols-3 gap-3 px-4">
          <div>
            <p className="text-xs text-muted-foreground sm:text-sm">{t("This month")}</p>
            <p className="text-xl font-semibold tracking-tight tabular-nums sm:text-2xl">{stats.total}</p>
          </div>
          <div>
            <p className="text-xs text-muted-foreground sm:text-sm">{t("Became clients")}</p>
            <p className="text-xl font-semibold tracking-tight tabular-nums sm:text-2xl">
              {stats.retained} <span className="text-sm font-normal text-muted-foreground">({stats.rate}%)</span>
            </p>
          </div>
          <div>
            <p className="text-xs text-muted-foreground sm:text-sm">{t("Fees collected")}</p>
            <p className="text-xl font-semibold tracking-tight tabular-nums sm:text-2xl">{money(stats.fees)}</p>
          </div>
        </CardContent>
      </Card>

      <div className="mb-4 flex flex-col gap-2 lg:flex-row lg:items-center lg:justify-between">
        <Tabs value={status} onValueChange={(v) => setStatus(v as typeof status)} className="min-w-0">
          <TabsList aria-label={t("Filter by status")}>
            <TabsTrigger value="all">
              {t("All")} <span className="text-xs text-muted-foreground tabular-nums">{db.consultations.length}</span>
            </TabsTrigger>
            {STATUSES.map((s) => (
              <TabsTrigger key={s} value={s}>
                {t(s)} <span className="text-xs text-muted-foreground tabular-nums">{counts[s]}</span>
              </TabsTrigger>
            ))}
          </TabsList>
        </Tabs>
        <div className="relative lg:w-72">
          <Search className="absolute top-2.5 left-2.5 size-4 text-muted-foreground" />
          <Input value={q} onChange={(e) => setQ(e.target.value)} placeholder={t("Search name, phone or what it's about")} aria-label={t("Search consultations")} className="pl-8" />
        </div>
      </div>

      {db.consultations.length === 0 ? (
        <EmptyState
          icon={MessagesSquare}
          title={t("No consultations yet")}
          description={t("Add walk-ins, calls and Telegram enquiries here to check for conflicts and book a lawyer.")}
          action={
            canEdit && (
              <Button onClick={() => setEditing("new")}>
                <Plus /> {t("New consultation")}
              </Button>
            )
          }
        />
      ) : shown.length === 0 ? (
        <EmptyState icon={Search} title={t("No consultations match")} description={t("Try another search or status.")} />
      ) : (
        <Card className="@container gap-0 py-0">
          <ul className="divide-y">
            {shown.map((c) => (
              <ConsultationRow
                key={c.id}
                c={c}
                t={t}
                lawyer={staff(c.lawyerId)?.name}
                flagged={flagged(c)}
                canEdit={canEdit}
                canOpen={canOpen}
                onEdit={() => setEditing(c)}
                onConsulted={() => setStatusOf(c, "Consulted") && toast.success(t("{name} marked as consulted", { name: c.name }))}
                onPaid={() => {
                  if (!patch("consultations", c.id, { feePaid: true })) return;
                  log(`Consultation fee from ${c.name} received`, "client", "intake");
                  toast.success(t("Fee from {name} marked as paid", { name: c.name }));
                }}
                onDecline={() => setDeclining(c)}
                onRetain={() => setRetaining(c)}
              />
            ))}
          </ul>
        </Card>
      )}

      <ConsultationDialog value={editing} onClose={() => setEditing(null)} />
      <DeclineDialog
        c={declining}
        onClose={() => setDeclining(null)}
        onDecline={(c, reason) => {
          if (setStatusOf(c, "Declined", { declinedReason: reason })) {
            toast.success(t("Consultation with {name} declined", { name: c.name }));
            setDeclining(null);
          }
        }}
      />
      <RetainDialog c={retaining} onClose={() => setRetaining(null)} />
    </div>
  );
}

function ConsultationRow({
  c,
  t,
  lawyer,
  flagged,
  canEdit,
  canOpen,
  onEdit,
  onConsulted,
  onPaid,
  onDecline,
  onRetain,
}: {
  c: Consultation;
  t: T;
  lawyer?: string;
  flagged: boolean;
  canEdit: boolean;
  canOpen: boolean;
  onEdit: () => void;
  onConsulted: () => void;
  onPaid: () => void;
  onDecline: () => void;
  onRetain: () => void;
}) {
  const open = OPEN.includes(c.status);
  const when = relLabel(t, c.date);
  const unpaid = !!c.fee && !c.feePaid;
  return (
    <li className="flex flex-col gap-3 px-4 py-3 @3xl:flex-row @3xl:items-center @3xl:gap-4">
      <div className="min-w-0 @3xl:w-[32%]">
        <div className="flex items-start justify-between gap-2">
          <div className="min-w-0">
            <p className="truncate font-medium">{c.name}</p>
            {c.nameKh && <p className="truncate font-khmer text-sm text-muted-foreground">{c.nameKh}</p>}
          </div>
          <Badge variant={STATUS_VARIANT[c.status]} className="@3xl:hidden">
            {t(c.status)}
          </Badge>
        </div>
        <p className="mt-0.5 line-clamp-2 text-xs text-muted-foreground @3xl:line-clamp-1">{c.summary}</p>
        {c.status === "Declined" && c.declinedReason && <p className="mt-0.5 text-xs text-muted-foreground">{t("Declined: {reason}", { reason: c.declinedReason })}</p>}
      </div>

      <dl className="grid flex-1 grid-cols-2 gap-x-4 gap-y-2 text-sm @3xl:grid-cols-3">
        <div className="min-w-0">
          <dt className="text-xs text-muted-foreground">{t(c.matter)}</dt>
          <dd className="truncate">{t(c.channel)}</dd>
        </div>
        <div className="min-w-0">
          <dt className="text-xs text-muted-foreground tabular-nums">
            {fmtDate(c.date)}
            {c.time ? `, ${fmtTime(c.time)}` : ""}
            {open && when ? ` · ${when}` : ""}
          </dt>
          <dd className="truncate">{lawyer ?? <span className="text-muted-foreground">{t("No lawyer yet")}</span>}</dd>
        </div>
        <div className="min-w-0">
          <dt className="text-xs text-muted-foreground">{t("Fee")}</dt>
          <dd className="flex flex-wrap items-center gap-1.5 tabular-nums">
            {c.fee ? money(c.fee, c.feeCurrency) : t("Free")}
            {!!c.fee && (c.feePaid ? <Badge variant="success">{t("Paid")}</Badge> : <Badge variant="outline">{t("Unpaid")}</Badge>)}
          </dd>
        </div>
      </dl>

      <div className="flex flex-wrap items-center gap-2 @3xl:w-auto @3xl:shrink-0 @3xl:justify-end">
        <Badge variant={STATUS_VARIANT[c.status]} className="hidden @3xl:inline-flex">
          {t(c.status)}
        </Badge>
        {flagged && <Badge variant="warning">{t("Possible conflict")}</Badge>}
        {c.status === "Retained" && c.matterLink && (
          <Button size="sm" variant="outline" onClick={() => navigate(c.matterLink!)}>
            <Briefcase /> {t("Open matter")}
          </Button>
        )}
        {c.status === "Retained" && !c.matterLink && c.clientId && (
          <Button size="sm" variant="outline" onClick={() => navigate(`client-${c.clientId}`)}>
            <User /> {t("Open client")}
          </Button>
        )}
        {canEdit && (c.status === "New" || c.status === "Booked") && (
          <Button size="sm" variant="outline" onClick={onConsulted}>
            <CheckCheck /> {t("Mark consulted")}
          </Button>
        )}
        {canOpen && c.status === "Consulted" && (
          <Button size="sm" variant="outline" onClick={onRetain}>
            <Briefcase /> {t("Open a matter")}
          </Button>
        )}
        {canEdit && c.status !== "Retained" && (
          <DropdownMenu modal={false}>
            <DropdownMenuTrigger asChild>
              <Button size="icon-sm" variant="ghost" aria-label={t("More actions for {name}", { name: c.name })}>
                <MoreHorizontal />
              </Button>
            </DropdownMenuTrigger>
            <DropdownMenuContent align="end">
              {c.status !== "Declined" && (
                <DropdownMenuItem onSelect={onEdit}>
                  {c.status === "New" ? <CalendarCheck /> : <Pencil />} {c.status === "New" ? t("Book a lawyer") : t("Edit")}
                </DropdownMenuItem>
              )}
              {(c.status === "New" || c.status === "Booked") && (
                <DropdownMenuItem onSelect={onConsulted}>
                  <CheckCheck /> {t("Mark consulted")}
                </DropdownMenuItem>
              )}
              {unpaid && (
                <DropdownMenuItem onSelect={onPaid}>
                  <Banknote /> {t("Mark fee paid")}
                </DropdownMenuItem>
              )}
              {canOpen && open && (
                <DropdownMenuItem onSelect={onRetain}>
                  <Briefcase /> {t("Open a matter")}
                </DropdownMenuItem>
              )}
              {open && (
                <>
                  <DropdownMenuSeparator />
                  <DropdownMenuItem onSelect={onDecline}>
                    <Ban /> {t("Decline")}
                  </DropdownMenuItem>
                </>
              )}
              {c.status === "Declined" && (
                <DropdownMenuItem onSelect={onEdit}>
                  <Pencil /> {t("Edit")}
                </DropdownMenuItem>
              )}
            </DropdownMenuContent>
          </DropdownMenu>
        )}
      </div>
    </li>
  );
}

/* ---------- new or edit consultation ---------- */

const blankConsultation = (): Consultation => ({
  id: uid("q"),
  name: "",
  nameKh: "",
  phone: "",
  telegram: "",
  channel: "Walk-in",
  matter: "Civil",
  summary: "",
  opposingParty: "",
  date: todayISO(),
  time: "",
  fee: 50,
  feeCurrency: "USD",
  feePaid: false,
  status: "New",
  createdAt: todayISO(),
});

function ConsultationDialog({ value, onClose }: { value: Consultation | "new" | null; onClose: () => void }) {
  const existing = value && value !== "new" ? value : undefined;
  return (
    <Dialog open={!!value} onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="max-h-[92vh] overflow-y-auto sm:max-w-2xl">
        {value && <ConsultationForm key={existing?.id ?? "new"} existing={existing} onDone={onClose} />}
      </DialogContent>
    </Dialog>
  );
}

function ConsultationForm({ existing, onDone }: { existing?: Consultation; onDone: () => void }) {
  const { upsert, log, me } = useDB();
  const t = useT();
  const [c, setC] = useState<Consultation>(() => existing ?? blankConsultation());
  const [fee, setFee] = useState(existing ? String(existing.fee ?? "") : "50");
  const set = <K extends keyof Consultation>(k: K, v: Consultation[K]) => setC((s) => ({ ...s, [k]: v }));
  const check = useConflictCheck(
    { forNames: [c.name, c.nameKh ?? ""], againstNames: [c.opposingParty ?? ""], skipConsultationId: existing?.id },
    { initiallyCleared: existing?.conflictCheck?.result === "cleared", initialNote: existing?.conflictCheck?.note }
  );

  const save = () => {
    if (!c.name.trim()) return toast.error(t("Enter the person's name"));
    if (!c.date) return toast.error(t("Pick the date of the consultation"));
    const rec = check.record();
    const prev = existing?.conflictCheck;
    // Keep who cleared it when nothing about the check changed.
    const conflictCheck = prev && prev.result === rec.result && prev.matches === rec.matches && (prev.note ?? "") === (rec.note ?? "") ? prev : rec;
    const status: ConsultationStatus = c.status === "New" || c.status === "Booked" ? (c.lawyerId && c.date ? "Booked" : "New") : c.status;
    const saved: Consultation = {
      ...c,
      name: c.name.trim(),
      nameKh: c.nameKh?.trim() || undefined,
      telegram: c.telegram?.trim() || undefined,
      opposingParty: c.opposingParty?.trim() || undefined,
      time: c.time || undefined,
      fee: fee === "" ? undefined : Number(fee),
      summary: c.summary.trim(),
      status,
      conflictCheck,
      createdBy: c.createdBy ?? me.id,
    };
    if (!upsert("consultations", saved)) return;
    log(existing ? `Consultation with ${saved.name} updated` : `Consultation with ${saved.name} added`, "client", "intake");
    toast.success(existing ? t("Consultation saved") : t("Consultation with {name} added", { name: saved.name }), {
      description: conflictCheck.result === "flagged" ? t("It has a possible conflict. A partner or attorney needs to clear it before a matter is opened.") : undefined,
    });
    onDone();
  };

  return (
    <form
      className="grid gap-5"
      onSubmit={(e) => {
        e.preventDefault();
        save();
      }}
    >
      <DialogHeader>
        <DialogTitle>{existing ? t("Consultation with {name}", { name: existing.name }) : t("New consultation")}</DialogTitle>
        <DialogDescription>{t("Who they are, what it's about and who is on the other side, so the firm can check for conflicts first.")}</DialogDescription>
      </DialogHeader>

      <div className="grid gap-4 sm:grid-cols-2">
        <Field label={t("Name")} htmlFor="q-name">
          <Input id="q-name" autoFocus value={c.name} onChange={(e) => set("name", e.target.value)} placeholder={t("Person or company")} />
        </Field>
        <Field label={<>{t("Name in Khmer")} <Optional /></>} htmlFor="q-kh">
          <Input id="q-kh" className="font-khmer" value={c.nameKh ?? ""} onChange={(e) => set("nameKh", e.target.value)} />
        </Field>
        <Field label={t("Phone number")} htmlFor="q-phone">
          <Input id="q-phone" type="tel" value={c.phone} onChange={(e) => set("phone", e.target.value)} placeholder="012 345 678" />
        </Field>
        <Field label={<>{t("Telegram")} <Optional /></>} htmlFor="q-tg" hint={t("Username or phone for reminders")}>
          <Input id="q-tg" value={c.telegram ?? ""} onChange={(e) => set("telegram", e.target.value)} placeholder={t("@username or 012 345 678")} />
        </Field>
        <Field label={t("How they came to us")}>
          <Select value={c.channel} onValueChange={(v) => set("channel", v as ConsultationChannel)}>
            <SelectTrigger>
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              {CHANNELS.map((ch) => (
                <SelectItem key={ch} value={ch}>
                  {t(ch)}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </Field>
        <Field label={t("Kind of matter")}>
          <Select value={c.matter} onValueChange={(v) => set("matter", v as Consultation["matter"])}>
            <SelectTrigger>
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              {MATTERS.map((m) => (
                <SelectItem key={m} value={m}>
                  {t(m)}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </Field>
        <Field label={t("What it's about")} htmlFor="q-sum" className="sm:col-span-2">
          <Textarea id="q-sum" rows={3} value={c.summary} onChange={(e) => set("summary", e.target.value)} placeholder={t("A few lines on what happened and what they want")} />
        </Field>
        <Field label={<>{t("Other side")} <Optional /></>} htmlFor="q-opp" className="sm:col-span-2" hint={t("The person or company they have the problem with. Used for the conflict check.")}>
          <Input id="q-opp" value={c.opposingParty ?? ""} onChange={(e) => set("opposingParty", e.target.value)} />
        </Field>
      </div>

      <ConflictAlert check={check} waitText={t("A partner or attorney needs to clear this before a matter is opened. You can still save the consultation.")} />

      <div className="grid gap-4 sm:grid-cols-2">
        <Field label={t("Date")} htmlFor="q-date">
          <Input id="q-date" type="date" value={c.date} onChange={(e) => set("date", e.target.value)} />
        </Field>
        <Field label={<>{t("Time")} <Optional /></>} htmlFor="q-time">
          <Input id="q-time" type="time" value={c.time ?? ""} onChange={(e) => set("time", e.target.value)} />
        </Field>
        <Field label={<>{t("Lawyer")} <Optional /></>} className="sm:col-span-2" hint={t("Booked once a lawyer and a date are set.")}>
          <StaffPicker
            value={c.lawyerId ? [c.lawyerId] : []}
            onChange={(ids) => set("lawyerId", ids.filter((id) => id !== c.lawyerId)[0] ?? (ids.includes(c.lawyerId ?? "") ? c.lawyerId : undefined))}
            lawyersOnly
            placeholder={t("Pick a lawyer")}
          />
        </Field>
        <Field label={t("Consultation fee")} htmlFor="q-fee">
          <div className="flex gap-2">
            <Input id="q-fee" type="number" min={0} value={fee} onChange={(e) => setFee(e.target.value)} className="tabular-nums" />
            <Select value={c.feeCurrency} onValueChange={(v) => set("feeCurrency", v as Currency)}>
              <SelectTrigger className="w-28" aria-label={t("Currency")}>
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="USD">USD $</SelectItem>
                <SelectItem value="KHR">KHR ៛</SelectItem>
              </SelectContent>
            </Select>
          </div>
        </Field>
        <div className="flex items-center gap-2 sm:mt-6">
          <Checkbox id="q-paid" checked={!!c.feePaid} onCheckedChange={(v) => set("feePaid", v === true)} />
          <Label htmlFor="q-paid" className="font-normal">
            {t("Fee paid")}
          </Label>
        </div>
      </div>

      <DialogFooter>
        <Button type="button" variant="outline" onClick={onDone}>
          {t("Cancel")}
        </Button>
        <Button type="submit">{existing ? t("Save changes") : t("Add consultation")}</Button>
      </DialogFooter>
    </form>
  );
}

/* ---------- decline ---------- */

function DeclineDialog({ c, onClose, onDecline }: { c: Consultation | null; onClose: () => void; onDecline: (c: Consultation, reason: string) => void }) {
  const t = useT();
  const [reason, setReason] = useState("");
  return (
    <Dialog
      open={!!c}
      onOpenChange={(o) => {
        if (!o) {
          onClose();
          setReason("");
        }
      }}
    >
      <DialogContent className="sm:max-w-md">
        {c && (
          <form
            className="grid gap-4"
            onSubmit={(e) => {
              e.preventDefault();
              if (!reason.trim()) return toast.error(t("Give a short reason"));
              onDecline(c, reason.trim());
              setReason("");
            }}
          >
            <DialogHeader>
              <DialogTitle>{t("Decline {name}?", { name: c.name })}</DialogTitle>
              <DialogDescription>{t("The consultation stays on the list as declined, with your reason.")}</DialogDescription>
            </DialogHeader>
            <Field label={t("Reason")} htmlFor="q-reason">
              <Textarea id="q-reason" rows={3} autoFocus value={reason} onChange={(e) => setReason(e.target.value)} placeholder={t("e.g. Conflict of interest, or they chose another firm")} />
            </Field>
            <DialogFooter>
              <Button type="button" variant="outline" onClick={onClose}>
                {t("Cancel")}
              </Button>
              <Button type="submit" variant="destructive">
                <Ban /> {t("Decline")}
              </Button>
            </DialogFooter>
          </form>
        )}
      </DialogContent>
    </Dialog>
  );
}

/* ---------- open a matter (retain) ---------- */

function RetainDialog({ c, onClose }: { c: Consultation | null; onClose: () => void }) {
  return (
    <Dialog open={!!c} onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="max-h-[92vh] overflow-y-auto sm:max-w-2xl">{c && <RetainForm key={c.id} c={c} onDone={onClose} />}</DialogContent>
    </Dialog>
  );
}

interface NewClientForm {
  kind: Client["kind"];
  name: string;
  nameKh: string;
  phone: string;
  telegram: string;
  email: string;
  idType: IdType;
  idNumber: string;
  dob: string;
  address: string;
}

const digits = (s?: string) => (s ?? "").replace(/\D/g, "");

function courtFor(type: CaseType) {
  if (type === "Labor") return "Arbitration Council (labor disputes)";
  if (type === "Land & property") return "Cadastral Commission (land disputes)";
  return COURTS[0].name;
}

function RetainForm({ c, onDone }: { c: Consultation; onDone: () => void }) {
  const { db, upsert, patch, log, nextCaseRef, nextContractRef } = useDB();
  const t = useT();

  // An existing client with the same name or phone number.
  const match = db.clients.find(
    (cl) => sameName(cl.name, c.name) || (!!c.nameKh && !!cl.nameKh && sameName(cl.nameKh, c.nameKh)) || (digits(c.phone).length >= 8 && digits(cl.phone) === digits(c.phone))
  );
  const [useExisting, setUseExisting] = useState(!!match);
  const [nc, setNc] = useState<NewClientForm>({
    kind: /\b(co\.?|ltd|company|plc|llc)\b/i.test(c.name) ? "Company" : "Individual",
    name: c.name,
    nameKh: c.nameKh ?? "",
    phone: c.phone,
    telegram: c.telegram ?? "",
    email: "",
    idType: "National ID",
    idNumber: "",
    dob: "",
    address: "",
  });
  const setN = <K extends keyof NewClientForm>(k: K, v: NewClientForm[K]) => setNc((s) => ({ ...s, [k]: v }));
  const existing = useExisting ? match : undefined;
  const company = nc.kind === "Company";

  const [kind, setKind] = useState<"case" | "contract">(c.matter === "Contract" ? "contract" : "case");
  const caseType: CaseType = c.matter === "Contract" ? "Civil" : c.matter;
  const [cs, setCs] = useState({
    title: `${c.name}: ${caseType.toLowerCase()} matter`,
    type: caseType,
    clientRole: (caseType === "Criminal" ? "Accused" : caseType === "Land & property" || caseType === "Commercial" ? "Applicant" : "Plaintiff") as LegalCase["clientRole"],
    court: courtFor(caseType),
    opposingParty: c.opposingParty ?? "",
    summary: c.summary,
  });
  const [ks, setKs] = useState({ title: "", type: "Service" as ContractType, ourRole: "", otherParty: c.opposingParty ?? "", subject: c.summary });
  const [lawyerIds, setLawyerIds] = useState<string[]>(c.lawyerId ? [c.lawyerId] : []);
  const kMeta = CONTRACT_TYPES.find((x) => x.value === ks.type)!;
  const ourRole = kMeta.roles.includes(ks.ourRole) ? ks.ourRole : kMeta.roles[0];
  const otherRole = kMeta.roles.find((r) => r !== ourRole) ?? kMeta.roles[1];
  // Stored data stays in English, like contracts made in the New contract dialog.
  const contractTitle = ks.title.trim() || `${ks.type} contract`;

  const clientName = existing?.name ?? nc.name.trim();
  const against = kind === "case" ? cs.opposingParty : ks.otherParty;
  const check = useConflictCheck(
    {
      forNames: [clientName, existing?.nameKh ?? nc.nameKh],
      againstNames: [against],
      idNumbers: [existing ? "" : nc.idNumber],
      skipConsultationId: c.id,
      skipClientId: existing?.id,
    },
    { initiallyCleared: c.conflictCheck?.result === "cleared", initialNote: c.conflictCheck?.note }
  );

  const ref = kind === "case" ? nextCaseRef(cs.type) : nextContractRef();
  const missing: string[] = [];
  if (!existing) {
    if (!nc.name.trim()) missing.push(t("name"));
    if (!nc.phone.trim()) missing.push(t("phone number"));
    if (!nc.idNumber.trim()) missing.push(company ? t("registration number") : t("ID number"));
    if (!nc.address.trim()) missing.push(t("address"));
  }
  if (kind === "case" && !cs.title.trim()) missing.push(t("case title"));
  if (kind === "contract" && !ks.subject.trim()) missing.push(t("what the contract covers"));
  if (!lawyerIds.length) missing.push(t("a lawyer"));

  const create = () => {
    if (missing.length) return toast.error(t("Still needed: {list}", { list: missing.join(", ") }));
    if (check.blocked) return toast.error(t("A partner or attorney needs to clear the possible conflict first"));
    const today = todayISO();
    let client: Client;
    if (existing) {
      client = existing;
      if (!existing.consultationId) patch("clients", existing.id, { consultationId: c.id });
    } else {
      client = {
        id: uid("cl"),
        kind: nc.kind,
        name: nc.name.trim(),
        nameKh: nc.nameKh.trim() || undefined,
        gender: "",
        idType: company ? "National ID" : nc.idType,
        idNumber: nc.idNumber.trim(),
        dob: nc.dob,
        address: nc.address.trim(),
        phone: nc.phone.trim(),
        email: nc.email.trim() || undefined,
        nationality: "Cambodian",
        telegram: nc.telegram.trim() || undefined,
        createdAt: today,
        tags: [],
        consultationId: c.id,
      };
      if (!upsert("clients", client)) return;
      log(`New client ${client.name} added from a consultation`, "client", `client-${client.id}`);
    }
    const conflictCheck = check.record();
    let link: string;
    if (kind === "case") {
      const lc: LegalCase = {
        id: uid("c"),
        ref,
        title: cs.title.trim(),
        type: cs.type,
        status: "Intake",
        priority: "Medium",
        court: cs.court,
        clientId: client.id,
        clientRole: cs.clientRole,
        opposingParty: cs.opposingParty.trim() || undefined,
        lawyerIds,
        summary: cs.summary.trim(),
        openedAt: today,
        conflictCheck,
      };
      if (!upsert("cases", lc)) return;
      link = `case-${lc.id}`;
      log(`Case ${ref} opened for ${client.name}`, "case", link);
    } else {
      const parties: Party[] = [partyFromClient(client, ourRole)];
      if (ks.otherParty.trim()) parties.push({ ...newParty(otherRole), name: ks.otherParty.trim() });
      const tpl = templatesFor("contract", ks.type)[0];
      const k: Contract = {
        id: uid("k"),
        ref,
        title: contractTitle,
        type: ks.type,
        status: "Draft",
        clientId: client.id,
        parties,
        lawyerIds,
        currency: "USD",
        subject: ks.subject.trim(),
        startDate: today,
        templateId: tpl?.id,
        createdAt: today,
        lang: db.firm.docLang,
        conflictCheck,
      };
      k.body = tpl ? fillTemplate(templateHtml(tpl, k.lang!), { firm: db.firm, contract: k, client, lawyer: db.staff.find((s) => s.id === lawyerIds[0]) }) : "";
      if (!upsert("contracts", k)) return;
      link = `contract-${k.id}`;
      log(`Contract ${ref} created for ${client.name}: ${k.title}`, "contract", link);
    }
    patch("consultations", c.id, { status: "Retained", clientId: client.id, matterLink: link, conflictCheck });
    log(`${client.name} retained the firm after a consultation`, "client", link);
    toast.success(kind === "case" ? t("Case {ref} opened for {name}", { ref, name: client.name }) : t("Contract {ref} created for {name}", { ref, name: client.name }));
    onDone();
    navigate(link);
  };

  return (
    <form
      className="grid gap-5"
      onSubmit={(e) => {
        e.preventDefault();
        create();
      }}
    >
      <DialogHeader>
        <DialogTitle>{t("Open a matter for {name}", { name: c.name })}</DialogTitle>
        <DialogDescription>{t("Adds them as a client and opens a case or contract. The details from the consultation are filled in.")}</DialogDescription>
      </DialogHeader>

      <section className="grid gap-3">
        <h3 className="text-sm font-medium">{t("Client")}</h3>
        {match && (
          <div className="grid gap-2 sm:grid-cols-2" role="radiogroup" aria-label={t("Client")}>
            {[
              { on: true, label: t("Use existing client"), sub: `${match.name} · ${match.phone}` },
              { on: false, label: t("Add as a new client"), sub: t("Enter ID and address") },
            ].map((o) => (
              <button
                type="button"
                role="radio"
                aria-checked={useExisting === o.on}
                key={String(o.on)}
                onClick={() => setUseExisting(o.on)}
                className={cn(
                  "cursor-pointer rounded-lg border p-3 text-left transition-colors hover:border-primary/50",
                  useExisting === o.on && "border-primary bg-primary/5 ring-1 ring-primary"
                )}
              >
                <span className="block text-sm font-medium">{o.label}</span>
                <span className="block truncate text-xs text-muted-foreground">{o.sub}</span>
              </button>
            ))}
          </div>
        )}
        {!existing && (
          <div className="grid gap-4 sm:grid-cols-2">
            <div className="grid grid-cols-2 gap-2 rounded-lg bg-muted p-1 sm:col-span-2">
              {(["Individual", "Company"] as const).map((k) => (
                <button
                  type="button"
                  key={k}
                  onClick={() => setN("kind", k)}
                  aria-pressed={nc.kind === k}
                  className={cn("flex cursor-pointer items-center justify-center gap-1.5 rounded-md py-1.5 text-sm font-medium text-muted-foreground transition", nc.kind === k && "bg-background text-foreground shadow-sm")}
                >
                  {k === "Company" ? <Building2 className="size-3.5" /> : <User className="size-3.5" />} {t(k)}
                </button>
              ))}
            </div>
            <Field label={company ? t("Company name") : t("Full name")} htmlFor="r-name">
              <Input id="r-name" value={nc.name} onChange={(e) => setN("name", e.target.value)} />
            </Field>
            <Field label={<>{t("Name in Khmer")} <Optional /></>} htmlFor="r-kh">
              <Input id="r-kh" className="font-khmer" value={nc.nameKh} onChange={(e) => setN("nameKh", e.target.value)} />
            </Field>
            {!company && (
              <Field label={t("ID document")}>
                <Select value={nc.idType} onValueChange={(v) => setN("idType", v as IdType)}>
                  <SelectTrigger>
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="National ID">{t("Khmer national ID card")}</SelectItem>
                    <SelectItem value="Passport">{t("Passport")}</SelectItem>
                  </SelectContent>
                </Select>
              </Field>
            )}
            <Field label={company ? t("Registration no. (MOC)") : nc.idType === "Passport" ? t("Passport number") : t("National ID number")} htmlFor="r-id">
              <Input id="r-id" value={nc.idNumber} onChange={(e) => setN("idNumber", e.target.value)} placeholder={company ? t("e.g. 00012345") : nc.idType === "Passport" ? t("e.g. N01234567") : t("9 digits, e.g. 010245781")} />
            </Field>
            <Field label={<>{company ? t("Registration date") : t("Date of birth")} <Optional /></>} htmlFor="r-dob">
              <Input id="r-dob" type="date" value={nc.dob} onChange={(e) => setN("dob", e.target.value)} />
            </Field>
            <Field label={t("Phone number")} htmlFor="r-phone">
              <Input id="r-phone" type="tel" value={nc.phone} onChange={(e) => setN("phone", e.target.value)} />
            </Field>
            <Field label={<>{t("Telegram")} <Optional /></>} htmlFor="r-tg">
              <Input id="r-tg" value={nc.telegram} onChange={(e) => setN("telegram", e.target.value)} />
            </Field>
            <Field label={<>{t("Email")} <Optional /></>} htmlFor="r-email">
              <Input id="r-email" type="email" value={nc.email} onChange={(e) => setN("email", e.target.value)} />
            </Field>
            <Field label={t("Address")} htmlFor="r-addr" className="sm:col-span-2" hint={t("House no., street, Sangkat/Commune, Khan/District, Province")}>
              <Textarea id="r-addr" rows={2} value={nc.address} onChange={(e) => setN("address", e.target.value)} />
            </Field>
          </div>
        )}
      </section>

      <section className="grid gap-3 border-t pt-4">
        <h3 className="text-sm font-medium">{t("Matter")}</h3>
        <div className="grid grid-cols-2 gap-2 rounded-lg bg-muted p-1">
          {(["case", "contract"] as const).map((k) => (
            <button
              type="button"
              key={k}
              onClick={() => setKind(k)}
              aria-pressed={kind === k}
              className={cn("cursor-pointer rounded-md py-1.5 text-sm font-medium text-muted-foreground transition", kind === k && "bg-background text-foreground shadow-sm")}
            >
              {k === "case" ? t("Case") : t("Contract")}
            </button>
          ))}
        </div>

        {kind === "case" ? (
          <div className="grid gap-4 sm:grid-cols-2">
            <Field label={t("Case title")} htmlFor="r-title" className="sm:col-span-2">
              <Input id="r-title" value={cs.title} onChange={(e) => setCs({ ...cs, title: e.target.value })} />
            </Field>
            <Field label={t("Type of case")}>
              <Select value={cs.type} onValueChange={(v) => setCs({ ...cs, type: v as CaseType, court: courtFor(v as CaseType) })}>
                <SelectTrigger>
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {CASE_TYPES.map((x) => (
                    <SelectItem key={x.value} value={x.value}>
                      {t(x.value)}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </Field>
            <Field label={t("Client's role")}>
              <Select value={cs.clientRole} onValueChange={(v) => setCs({ ...cs, clientRole: v as LegalCase["clientRole"] })}>
                <SelectTrigger>
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {ROLES.map((r) => (
                    <SelectItem key={r} value={r}>
                      {t(r)}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </Field>
            <Field label={t("Court or forum")} className="sm:col-span-2">
              <Select value={cs.court} onValueChange={(v) => setCs({ ...cs, court: v })}>
                <SelectTrigger className="w-full">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {COURTS.map((x) => (
                    <SelectItem key={x.name} value={x.name}>
                      {x.name}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </Field>
            <Field label={<>{t("Opposing party")} <Optional /></>} htmlFor="r-opp" className="sm:col-span-2">
              <Input id="r-opp" value={cs.opposingParty} onChange={(e) => setCs({ ...cs, opposingParty: e.target.value })} />
            </Field>
            <Field label={<>{t("What the case is about")} <Optional /></>} htmlFor="r-sum" className="sm:col-span-2">
              <Textarea id="r-sum" rows={2} value={cs.summary} onChange={(e) => setCs({ ...cs, summary: e.target.value })} />
            </Field>
          </div>
        ) : (
          <div className="grid gap-4 sm:grid-cols-2">
            <Field label={t("Type of contract")}>
              <Select value={ks.type} onValueChange={(v) => setKs({ ...ks, type: v as ContractType, ourRole: "" })}>
                <SelectTrigger>
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {CONTRACT_TYPES.map((x) => (
                    <SelectItem key={x.value} value={x.value}>
                      {t(x.value)}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </Field>
            <Field label={t("Our client is the")}>
              <Select value={ourRole} onValueChange={(v) => setKs({ ...ks, ourRole: v })}>
                <SelectTrigger>
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {kMeta.roles.map((r) => (
                    <SelectItem key={r} value={r}>
                      {t(r)}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </Field>
            <Field label={t("Contract title")} htmlFor="r-ktitle" className="sm:col-span-2">
              <Input id="r-ktitle" value={ks.title} placeholder={contractTitle} onChange={(e) => setKs({ ...ks, title: e.target.value })} />
            </Field>
            <Field label={<>{t("Other party ({role})", { role: t(otherRole).toLowerCase() })} <Optional /></>} htmlFor="r-kother" className="sm:col-span-2">
              <Input id="r-kother" value={ks.otherParty} onChange={(e) => setKs({ ...ks, otherParty: e.target.value })} />
            </Field>
            <Field label={t("What it covers")} htmlFor="r-subject" className="sm:col-span-2" hint={t("Property address and title no., item, amount, or job. This goes into the contract text.")}>
              <Textarea id="r-subject" rows={2} value={ks.subject} onChange={(e) => setKs({ ...ks, subject: e.target.value })} />
            </Field>
          </div>
        )}
        <Field label={t("Lawyers")} hint={t("The first lawyer is the lead lawyer and signs the case documents.")}>
          <StaffPicker value={lawyerIds} onChange={setLawyerIds} lawyersOnly placeholder={t("Assign lawyers")} />
        </Field>
      </section>

      <ConflictAlert check={check} />

      <DialogFooter className="sm:items-center">
        {missing.length > 0 && <p className="text-xs text-muted-foreground sm:mr-auto">{t("Still needed: {list}", { list: missing.join(", ") })}</p>}
        <Button type="button" variant="outline" onClick={onDone}>
          {t("Cancel")}
        </Button>
        <Button type="submit" disabled={check.blocked || missing.length > 0}>
          <Briefcase /> {kind === "case" ? t("Open case {ref}", { ref }) : t("Create contract {ref}", { ref })}
        </Button>
      </DialogFooter>
    </form>
  );
}
