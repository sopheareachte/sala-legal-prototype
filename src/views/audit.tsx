"use client";

import { useMemo, useState } from "react";
import { format, isToday, isYesterday, subDays } from "date-fns";
import { ChevronDown, Download, History, Search, ShieldAlert } from "lucide-react";
import { toast } from "sonner";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { EmptyState, PageHeader, PersonAvatar } from "@/components/common";
import { useDB } from "@/lib/store";
import type { AuditAction, AuditEntry } from "@/lib/types";
import { cn } from "@/lib/utils";
import { useLang, useT } from "@/lib/i18n";
import type { UiLang } from "@/lib/types";

const ACTION: Record<AuditAction, { label: string; variant: React.ComponentProps<typeof Badge>["variant"] }> = {
  create: { label: "Created", variant: "success" },
  update: { label: "Edited", variant: "info" },
  delete: { label: "Deleted", variant: "destructive" },
  sign_in: { label: "Signed in", variant: "secondary" },
  sign_out: { label: "Signed out", variant: "secondary" },
  sign_up: { label: "Account", variant: "success" },
  invite: { label: "Invited", variant: "info" },
  access_change: { label: "Access", variant: "warning" },
  settings: { label: "Settings", variant: "warning" },
  export: { label: "Exported", variant: "outline" },
  submit: { label: "Sent for approval", variant: "warning" },
  approve: { label: "Approved", variant: "success" },
  return: { label: "Returned", variant: "warning" },
  share: { label: "Shared", variant: "info" },
  denied: { label: "Blocked", variant: "destructive" },
};

/**
 * Action badges use their own dictionary keys ("Created (audit action)") so a short word such as
 * "Created" can read as an action here while it means a date column elsewhere.
 */
function inContext(t: ReturnType<typeof useT>, en: string, context: string) {
  const key = `${en} (${context})`;
  const v = t(key);
  return v === key ? en : v;
}

function actionLabel(t: ReturnType<typeof useT>, action: AuditAction) {
  return inContext(t, ACTION[action].label, "audit action");
}

const ACTION_GROUPS: { value: string; label: string; actions: AuditAction[] }[] = [
  { value: "all", label: "All actions", actions: [] },
  { value: "changes", label: "Created, edited or deleted", actions: ["create", "update", "delete"] },
  { value: "delete", label: "Deleted only", actions: ["delete"] },
  { value: "sessions", label: "Sign-ins and sign-outs", actions: ["sign_in", "sign_out", "sign_up"] },
  { value: "people", label: "Invitations and access", actions: ["invite", "access_change"] },
  { value: "approvals", label: "Invoice approvals", actions: ["submit", "approve", "return"] },
  { value: "shares", label: "Invoices shared", actions: ["share"] },
  { value: "settings", label: "Firm settings", actions: ["settings"] },
  { value: "export", label: "Exports", actions: ["export"] },
  { value: "denied", label: "Blocked attempts", actions: ["denied"] },
];

const RANGES = [
  { value: "1", label: "Today" },
  { value: "7", label: "Last 7 days" },
  { value: "30", label: "Last 30 days" },
  { value: "all", label: "All time" },
];

const KH_DAYS = ["អាទិត្យ", "ចន្ទ", "អង្គារ", "ពុធ", "ព្រហស្បតិ៍", "សុក្រ", "សៅរ៍"];
const KH_MONTHS = ["មករា", "កុម្ភៈ", "មីនា", "មេសា", "ឧសភា", "មិថុនា", "កក្កដា", "សីហា", "កញ្ញា", "តុលា", "វិច្ឆិកា", "ធ្នូ"];

function dayLabel(iso: string, t: ReturnType<typeof useT>, lang: UiLang) {
  const d = new Date(iso);
  if (isToday(d)) return t("Today");
  if (isYesterday(d)) return t("Yesterday");
  if (lang === "km") return `ថ្ងៃ${KH_DAYS[d.getDay()]} ទី${d.getDate()} ខែ${KH_MONTHS[d.getMonth()]} ឆ្នាំ${d.getFullYear()}`;
  return format(d, "EEEE d MMMM yyyy");
}

function csvCell(v: unknown) {
  const s = String(v ?? "");
  return /[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
}

export function AuditView() {
  const { db, staff, audit } = useDB();
  const [q, setQ] = useState("");
  const [who, setWho] = useState("all");
  const [group, setGroup] = useState("all");
  const [entity, setEntity] = useState("all");
  const [range, setRange] = useState("30");
  const [limit, setLimit] = useState(60);
  const [open, setOpen] = useState<string | null>(null);
  const t = useT();
  const { lang } = useLang();

  const entities = useMemo(() => Array.from(new Set(db.audit.map((a) => a.entity))).sort(), [db.audit]);

  const rows = useMemo(() => {
    const since = range === "all" ? 0 : subDays(new Date(), Number(range) - 1).setHours(0, 0, 0, 0);
    const acts = ACTION_GROUPS.find((g) => g.value === group)?.actions ?? [];
    const s = q.trim().toLowerCase();
    return db.audit
      .filter((a) => Date.parse(a.at) >= since)
      .filter((a) => who === "all" || a.actorId === who)
      .filter((a) => !acts.length || acts.includes(a.action))
      .filter((a) => entity === "all" || a.entity === entity)
      .filter(
        (a) =>
          !s ||
          [a.summary, a.label, a.entity, staff(a.actorId)?.name, ...(a.changes ?? []).flatMap((c) => [c.field, c.from, c.to])].some((x) => x?.toLowerCase().includes(s))
      )
      .sort((a, b) => b.at.localeCompare(a.at));
  }, [db.audit, range, group, who, entity, q, staff]);

  const stats = {
    changes: rows.filter((r) => ["create", "update", "delete"].includes(r.action)).length,
    signIns: rows.filter((r) => r.action === "sign_in").length,
    denied: rows.filter((r) => r.action === "denied").length,
  };

  const exportCsv = () => {
    const head = ["Date and time", "Person", "Access level", "Action", "Item type", "Item", "What happened", "Changes"].map((h) => inContext(t, h, "audit column"));
    const lines = rows.map((r) => {
      const p = staff(r.actorId);
      return [
        format(new Date(r.at), "yyyy-MM-dd HH:mm:ss"),
        p?.name ?? t("System"),
        p ? t(p.access) : "",
        actionLabel(t, r.action),
        t(r.entity),
        r.label,
        r.summary,
        (r.changes ?? []).map((c) => `${t(c.field)}: ${c.from ?? t("(empty)")} → ${c.to ?? t("(empty)")}`).join("; "),
      ]
        .map(csvCell)
        .join(",");
    });
    const blob = new Blob([`﻿${[head.join(","), ...lines].join("\n")}`], { type: "text/csv;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `audit-trail-${format(new Date(), "yyyy-MM-dd")}.csv`;
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
    audit({ action: "export", entity: "Audit trail", label: "Audit trail", summary: `Downloaded ${rows.length} audit entries as a spreadsheet` });
    toast.success(rows.length === 1 ? t("Downloaded 1 entry") : t("Downloaded {n} entries", { n: rows.length }), { description: t("Opens in Excel or Google Sheets.") });
  };

  const filtered = q || who !== "all" || group !== "all" || entity !== "all" || range !== "30";
  const shown = rows.slice(0, limit).map((r, i, list) => ({ r, day: dayLabel(r.at, t, lang), header: i === 0 || new Date(list[i - 1].at).toDateString() !== new Date(r.at).toDateString() }));

  return (
    <div>
      <PageHeader
        title={t("Audit trail")}
        kh={lang === "en" ? "កំណត់ត្រាសកម្មភាព" : undefined}
        description={t("Who did what, and when. Every sign-in, change, deletion, invitation and blocked attempt is kept here. Only partners can see this page.")}
        actions={
          <Button variant="outline" onClick={exportCsv} disabled={!rows.length}>
            <Download /> {t("Download spreadsheet")}
          </Button>
        }
      />
      <Tabs defaultValue="audit">
        <TabsList>
          <TabsTrigger value="audit">{t("Audit trail")}</TabsTrigger>
          <TabsTrigger value="activity">{t("Activity feed")}</TabsTrigger>
        </TabsList>
        <TabsContent value="audit" className="grid gap-4">
          <div className="grid gap-2 rounded-lg border bg-card p-3 sm:grid-cols-2 lg:grid-cols-[1.4fr_1fr_1fr_1fr_1fr]">
            <div className="relative sm:col-span-2 lg:col-span-1">
              <Search className="pointer-events-none absolute top-2.5 left-2.5 size-4 text-muted-foreground" />
              <Input value={q} onChange={(e) => setQ(e.target.value)} placeholder={t("Search names, numbers, changes")} className="pl-8" aria-label={t("Search the audit trail")} />
            </div>
            <Select value={who} onValueChange={setWho}>
              <SelectTrigger aria-label={t("Person")}>
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="all">{t("Everyone")}</SelectItem>
                {db.staff.map((s) => (
                  <SelectItem key={s.id} value={s.id}>
                    {s.name}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
            <Select value={group} onValueChange={setGroup}>
              <SelectTrigger aria-label={t("Action")}>
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {ACTION_GROUPS.map((g) => (
                  <SelectItem key={g.value} value={g.value}>
                    {t(g.label)}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
            <Select value={entity} onValueChange={setEntity}>
              <SelectTrigger aria-label={t("Item type")}>
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="all">{t("All item types")}</SelectItem>
                {entities.map((e) => (
                  <SelectItem key={e} value={e}>
                    {t(e)}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
            <Select value={range} onValueChange={setRange}>
              <SelectTrigger aria-label={t("Date range")}>
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {RANGES.map((r) => (
                  <SelectItem key={r.value} value={r.value}>
                    {t(r.label)}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>

          <div className="flex flex-wrap items-center gap-2 text-sm">
            <span className="text-muted-foreground">
              {rows.length === 1 ? t("1 entry") : t("{n} entries", { n: rows.length })}
            </span>
            <Badge variant="info">{stats.changes === 1 ? t("1 change") : t("{n} changes", { n: stats.changes })}</Badge>
            <Badge variant="secondary">{stats.signIns === 1 ? t("1 sign-in") : t("{n} sign-ins", { n: stats.signIns })}</Badge>
            {stats.denied > 0 && (
              <button type="button" onClick={() => setGroup("denied")} className="cursor-pointer">
                <Badge variant="destructive">
                  <ShieldAlert /> {t("{n} blocked", { n: stats.denied })}
                </Badge>
              </button>
            )}
            {filtered && (
              <button
                type="button"
                className="cursor-pointer text-primary hover:underline"
                onClick={() => {
                  setQ("");
                  setWho("all");
                  setGroup("all");
                  setEntity("all");
                  setRange("30");
                }}
              >
                {t("Clear filters")}
              </button>
            )}
          </div>

          {rows.length === 0 ? (
            <EmptyState icon={History} title={t("Nothing matches")} description={t("Try a longer date range or clear the filters.")} />
          ) : (
            <div className="overflow-hidden rounded-lg border bg-card">
              {shown.map(({ r, day, header }) => (
                <div key={r.id}>
                  {header && <p className="border-b bg-muted/50 px-4 py-1.5 text-xs font-medium text-muted-foreground">{day}</p>}
                  <AuditRow entry={r} open={open === r.id} onToggle={() => setOpen(open === r.id ? null : r.id)} />
                </div>
              ))}
              {rows.length > limit && (
                <div className="border-t p-3 text-center">
                  <Button variant="ghost" onClick={() => setLimit(limit + 60)}>
                    {t("Show {n} more", { n: Math.min(60, rows.length - limit) })}
                  </Button>
                </div>
              )}
            </div>
          )}
          <p className="text-xs text-muted-foreground">
            {t("In the real app entries cannot be edited or deleted, and they are kept for at least 7 years. This prototype keeps the latest 500 on this browser.")}
          </p>
        </TabsContent>
        <TabsContent value="activity">
          <ActivityFeed />
        </TabsContent>
      </Tabs>
    </div>
  );
}

function AuditRow({ entry: r, open, onToggle }: { entry: AuditEntry; open: boolean; onToggle: () => void }) {
  const { staff } = useDB();
  const t = useT();
  const p = staff(r.actorId);
  const a = ACTION[r.action];
  const more = !!r.changes?.length;
  return (
    <div className="border-b last:border-b-0">
      <div
        className={cn("flex items-start gap-3 px-4 py-3", more && "cursor-pointer hover:bg-muted/40")}
        onClick={more ? onToggle : undefined}
        role={more ? "button" : undefined}
        aria-expanded={more ? open : undefined}
        tabIndex={more ? 0 : undefined}
        onKeyDown={(e) => more && (e.key === "Enter" || e.key === " ") && (e.preventDefault(), onToggle())}
      >
        <PersonAvatar name={p?.name ?? "System"} photo={p?.photo} className="mt-0.5 size-8" />
        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
            <span className="text-sm font-medium">{p?.name ?? t("System")}</span>
            <Badge variant={a.variant}>{actionLabel(t, r.action)}</Badge>
            <span className="text-xs text-muted-foreground">{t(r.entity)}</span>
          </div>
          <p className="mt-0.5 text-sm break-words">
            {r.summary}
            {r.link && (
              <>
                {" "}
                <a href={`#${r.link}`} onClick={(e) => e.stopPropagation()} className="text-primary hover:underline">
                  {t("Open")}
                </a>
              </>
            )}
          </p>
          {more && !open && (
            <p className="mt-0.5 text-xs text-muted-foreground">
              {t("{fields} · show what changed", { fields: r.changes!.map((c) => t(c.field)).join(", ") })}
            </p>
          )}
          {open && more && (
            <dl className="mt-2 grid gap-1 rounded-lg bg-muted/50 p-2.5 text-xs">
              {r.changes!.map((c) => (
                <div key={c.field} className="grid gap-x-2 sm:grid-cols-[140px_1fr]">
                  <dt className="font-medium">{t(c.field)}</dt>
                  <dd className="break-words text-muted-foreground">
                    <span className="line-through decoration-muted-foreground/50">{c.from === undefined ? t("(empty)") : t(c.from)}</span> →{" "}
                    <span className="text-foreground">{c.to === undefined ? t("(empty)") : t(c.to)}</span>
                  </dd>
                </div>
              ))}
            </dl>
          )}
        </div>
        <div className="flex shrink-0 items-center gap-1 text-xs text-muted-foreground tabular-nums">
          {format(new Date(r.at), "HH:mm")}
          {more && <ChevronDown className={cn("size-4 transition-transform", open && "rotate-180")} />}
        </div>
      </div>
    </div>
  );
}

/** Plain-language feed of what happened across the firm. */
export function ActivityFeed({ limit = 80 }: { limit?: number }) {
  const { db, staff } = useDB();
  const t = useT();
  const items = [...db.activity].sort((a, b) => b.at.localeCompare(a.at)).slice(0, limit);
  if (!items.length) return <EmptyState icon={History} title={t("No activity yet")} description={t("Changes to cases, contracts, clients and invoices show up here.")} />;
  return (
    <ol className="overflow-hidden rounded-lg border bg-card">
      {items.map((a) => {
        const p = staff(a.actorId);
        return (
          <li key={a.id} className="flex items-start gap-3 border-b px-4 py-3 last:border-b-0">
            <PersonAvatar name={p?.name ?? "Sala"} photo={p?.photo} className="size-7" />
            <div className="min-w-0 flex-1 text-sm">
              {a.link ? (
                <a href={`#${a.link}`} className="hover:underline">
                  {a.text}
                </a>
              ) : (
                a.text
              )}
              <p className="text-xs text-muted-foreground">
                {p ? `${p.name} · ` : ""}
                {format(new Date(a.at), "d MMM yyyy, HH:mm")}
              </p>
            </div>
          </li>
        );
      })}
    </ol>
  );
}
