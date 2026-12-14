"use client";

import { useMemo, useState } from "react";
import { format, startOfMonth, subMonths } from "date-fns";
import { Download, Lock } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardAction,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { EmptyState, PageHeader } from "@/components/common";
import { fmtDate, invoiceTotals, money, todayISO, toUSD } from "@/lib/format";
import { useLang, useT } from "@/lib/i18n";
import { balance, daysOverdue, downloadCSV, isOpen, paymentsOf } from "@/lib/payments";
import { useDB } from "@/lib/store";
import type { Invoice } from "@/lib/types";
import { cn } from "@/lib/utils";

type T = ReturnType<typeof useT>;

const KH_MONTHS = ["មករា", "កុម្ភៈ", "មីនា", "មេសា", "ឧសភា", "មិថុនា", "កក្កដា", "សីហា", "កញ្ញា", "តុលា", "វិច្ឆិកា", "ធ្នូ"];

/** "Dec 2026", or the Khmer month name in Khmer. */
function monthLabel(key: string, lang: string, long = false) {
  const dt = new Date(`${key}-01T00:00:00`);
  if (lang === "km") return `${KH_MONTHS[dt.getMonth()]} ${dt.getFullYear()}`;
  return format(dt, long ? "MMMM yyyy" : "MMM yyyy");
}

const usd0 = (n: number) => `$${Math.round(n).toLocaleString("en-US")}`;
const fix = (n: number, d = 2) => Number(n.toFixed(d));

/** Overdue age groups for money owed. */
const BUCKETS = [
  { key: "current", label: "Not yet due", test: (d: number) => d <= 0 },
  { key: "1-30", label: "1–30 days", test: (d: number) => d >= 1 && d <= 30 },
  { key: "31-60", label: "31–60 days", test: (d: number) => d >= 31 && d <= 60 },
  { key: "61-90", label: "61–90 days", test: (d: number) => d >= 61 && d <= 90 },
  { key: "90+", label: "Over 90 days", test: (d: number) => d > 90 },
] as const;

export function ReportsView() {
  const t = useT();
  const { lang } = useLang();
  const { db, can } = useDB();
  if (!can("reports.view")) {
    return (
      <EmptyState
        icon={Lock}
        title={t("You don't have access to reports")}
        description={t("Ask a partner if you need to see money owed, revenue or VAT.")}
      />
    );
  }
  return (
    <div>
      <PageHeader
        title={t("Reports")}
        kh={lang === "en" ? "របាយការណ៍" : undefined}
        description={
          can("matters.all") || can("billing.all")
            ? t("Money owed, money received and VAT across the firm. Amounts in US dollars; riel converted at {rate} ៛ per USD.", { rate: db.firm.khrRate.toLocaleString() })
            : t("Money owed, money received and VAT on your own cases and contracts. Amounts in US dollars; riel converted at {rate} ៛ per USD.", { rate: db.firm.khrRate.toLocaleString() })
        }
      />
      <div className="grid gap-6">
        <AgingReport />
        <div className="grid gap-6 xl:grid-cols-2">
          <RevenueByMonth />
          <ByLawyer />
        </div>
        <VatSummary />
      </div>
    </div>
  );
}

/** Downloads a report's rows and records the export in the audit trail. */
function useExport() {
  const t = useT();
  const { audit } = useDB();
  return (name: string, file: string, rows: (string | number | undefined)[][]) => {
    downloadCSV(file, rows);
    audit({ action: "export", entity: "Report", label: name, summary: `Exported ${name} as CSV (${Math.max(0, rows.length - 1)} rows)` });
    toast.success(t("{file} downloaded", { file }));
  };
}

function ExportButton({ onClick, disabled }: { onClick: () => void; disabled?: boolean }) {
  const t = useT();
  return (
    <Button variant="outline" size="sm" onClick={onClick} disabled={disabled}>
      <Download /> {t("Export CSV")}
    </Button>
  );
}

/** "12 days overdue", "Due today", "Due in 5 days". */
function dueText(t: T, days: number) {
  if (days > 0) return days === 1 ? t("1 day overdue") : t("{n} days overdue", { n: days });
  if (days === 0) return t("Due today");
  return -days === 1 ? t("Due tomorrow") : t("Due in {n} days", { n: -days });
}

/* ---------- (a) Money owed by age ---------- */

function AgingReport() {
  const t = useT();
  const { db, legalCase, contract } = useDB();
  const run = useExport();
  const rate = db.firm.khrRate;
  const today = todayISO();
  const [only, setOnly] = useState<string | null>(null);

  const groups = useMemo(() => {
    const open = db.invoices
      .filter(isOpen)
      .map((inv) => ({ inv, days: daysOverdue(inv, today), left: balance(inv) }))
      .map((x) => ({ ...x, usd: toUSD(x.left, x.inv.currency, rate) }));
    return BUCKETS.map((b) => {
      const rows = open.filter((x) => b.test(x.days)).sort((a, z) => z.days - a.days);
      return { ...b, rows, total: rows.reduce((s, x) => s + x.usd, 0) };
    });
  }, [db.invoices, rate, today]);
  const grand = groups.reduce((s, g) => s + g.total, 0);
  const matterOf = (inv: Invoice) => (inv.parentType === "case" ? legalCase(inv.parentId) : contract(inv.parentId));
  const shown = groups.filter((g) => (only ? g.key === only : g.rows.length > 0));

  const exportRows = () =>
    run("Money owed by age", `money-owed-${today}.csv`, [
      ["Age", "Invoice", "Client", "Matter", "Due date", "Days overdue", "Currency", "Balance", "Balance (USD)"],
      ...groups.flatMap((g) =>
        g.rows.map((x) => [
          g.label,
          x.inv.number,
          x.inv.billTo,
          matterOf(x.inv)?.ref ?? "",
          x.inv.dueDate,
          Math.max(0, x.days),
          x.inv.currency,
          x.left,
          fix(x.usd),
        ]),
      ),
      ["Total", "", "", "", "", "", "USD", "", fix(grand)],
    ]);

  return (
    <Card>
      <CardHeader>
        <CardTitle>{t("Money owed by age")}</CardTitle>
        <CardDescription>
          {t("Balances still owed on sent invoices, by how long they are overdue. {total} in all.", { total: usd0(grand) })}
        </CardDescription>
        <CardAction>
          <ExportButton onClick={exportRows} disabled={grand === 0} />
        </CardAction>
      </CardHeader>
      <CardContent className="grid gap-5">
        <div className="grid grid-cols-2 gap-2 sm:grid-cols-5">
          {groups.map((g) => {
            const active = only === g.key;
            return (
              <button
                key={g.key}
                type="button"
                aria-pressed={active}
                onClick={() => setOnly(active ? null : g.key)}
                className={cn(
                  "grid cursor-pointer gap-1 rounded-lg border p-3 text-left transition-colors hover:border-foreground/25",
                  active && "border-primary bg-primary/5",
                  g.key === "90+" && "col-span-2 sm:col-span-1",
                )}
              >
                <span className="text-xs text-muted-foreground">{t(g.label)}</span>
                <span className={cn("text-lg font-semibold tabular-nums", g.key !== "current" && g.total > 0 && "text-destructive")}>
                  {usd0(g.total)}
                </span>
                <span className="h-1.5 overflow-hidden rounded-full bg-muted">
                  <span className="block h-full rounded-full bg-primary" style={{ width: `${grand ? (g.total / grand) * 100 : 0}%` }} />
                </span>
                <span className="text-[11px] text-muted-foreground tabular-nums">
                  {g.rows.length === 1 ? t("1 invoice") : t("{n} invoices", { n: g.rows.length })}
                </span>
              </button>
            );
          })}
        </div>
        {shown.length === 0 || shown.every((g) => !g.rows.length) ? (
          <p className="py-4 text-center text-sm text-muted-foreground">{t("Nothing owed here.")}</p>
        ) : (
          <div className="grid gap-4">
            {shown.map((g) => (
              <section key={g.key} aria-label={t(g.label)}>
                <div className="mb-1 flex items-baseline justify-between gap-2 border-b pb-1.5">
                  <h3 className="text-sm font-medium">{t(g.label)}</h3>
                  <span className="text-sm tabular-nums text-muted-foreground">{usd0(g.total)}</span>
                </div>
                <ul className="divide-y">
                  {g.rows.map((x) => {
                    const m = matterOf(x.inv);
                    return (
                      <li key={x.inv.id}>
                        <a
                          href={`#${x.inv.parentType}-${x.inv.parentId}`}
                          className="-mx-2 flex items-center gap-3 rounded-md px-2 py-2 hover:bg-accent/60"
                        >
                          <span className="min-w-0 flex-1">
                            <span className="block truncate text-sm">
                              <span className="font-mono text-[13px] font-medium">{x.inv.number}</span> · {x.inv.billTo}
                            </span>
                            <span className="block truncate text-xs text-muted-foreground">
                              {m?.ref} · {dueText(t, x.days)}
                            </span>
                          </span>
                          <span className="shrink-0 text-right tabular-nums">
                            <span className="block text-sm font-medium">{money(x.left, x.inv.currency)}</span>
                            {x.inv.currency === "KHR" && (
                              <span className="block text-xs text-muted-foreground">{money(x.usd, "USD")}</span>
                            )}
                          </span>
                        </a>
                      </li>
                    );
                  })}
                </ul>
              </section>
            ))}
          </div>
        )}
      </CardContent>
    </Card>
  );
}

/* ---------- (b) Revenue ---------- */

function useLastMonths(n = 6) {
  return useMemo(
    () => Array.from({ length: n }, (_, i) => format(startOfMonth(subMonths(new Date(), n - 1 - i)), "yyyy-MM")),
    [n],
  );
}

function RevenueByMonth() {
  const t = useT();
  const { lang } = useLang();
  const { db } = useDB();
  const run = useExport();
  const rate = db.firm.khrRate;
  const months = useLastMonths();
  const rows = useMemo(
    () =>
      months.map((m) => {
        const list = db.invoices.flatMap((inv) => paymentsOf(inv).filter((p) => p.date.startsWith(m)).map((p) => toUSD(p.amount, inv.currency, rate)));
        return { month: m, usd: list.reduce((s, x) => s + x, 0), count: list.length };
      }),
    [db.invoices, months, rate],
  );
  const max = Math.max(1, ...rows.map((r) => r.usd));
  const total = rows.reduce((s, r) => s + r.usd, 0);
  return (
    <Card>
      <CardHeader>
        <CardTitle>{t("Payments received")}</CardTitle>
        <CardDescription>{t("By month, last 6 months, in USD. {total} in all.", { total: usd0(total) })}</CardDescription>
        <CardAction>
          <ExportButton
            onClick={() =>
              run("Payments received by month", `payments-by-month-${todayISO()}.csv`, [
                ["Month", "Payments", "Received (USD)"],
                ...rows.map((r) => [r.month, r.count, fix(r.usd)]),
                ["Total", rows.reduce((s, r) => s + r.count, 0), fix(total)],
              ])
            }
          />
        </CardAction>
      </CardHeader>
      <CardContent>
        <ul className="grid gap-2.5">
          {rows.map((r) => (
            <li key={r.month} className="grid grid-cols-[72px_1fr_auto] items-center gap-3 text-sm sm:grid-cols-[88px_1fr_auto]">
              <span className="truncate text-muted-foreground">{monthLabel(r.month, lang)}</span>
              <span className="h-3 overflow-hidden rounded-sm bg-muted">
                <span className="block h-full rounded-sm bg-primary" style={{ width: `${(r.usd / max) * 100}%` }} />
              </span>
              <span className="min-w-16 text-right font-medium tabular-nums">{usd0(r.usd)}</span>
            </li>
          ))}
        </ul>
      </CardContent>
    </Card>
  );
}

function ByLawyer() {
  const t = useT();
  const { db } = useDB();
  const run = useExport();
  const rate = db.firm.khrRate;
  const months = useLastMonths();
  const from = `${months[0]}-01`;

  const rows = useMemo(() => {
    const by = new Map<string, { received: number; hours: number; billed: number }>();
    const row = (id: string) => {
      if (!by.has(id)) by.set(id, { received: 0, hours: 0, billed: 0 });
      return by.get(id)!;
    };
    for (const inv of db.invoices) {
      const matter = inv.parentType === "case" ? db.cases.find((c) => c.id === inv.parentId) : db.contracts.find((c) => c.id === inv.parentId);
      const ids = matter?.lawyerIds.length ? matter.lawyerIds : ["none"];
      for (const p of paymentsOf(inv)) {
        if (p.date < from) continue;
        const share = toUSD(p.amount, inv.currency, rate) / ids.length;
        for (const id of ids) row(id).received += share;
      }
    }
    for (const e of db.time) {
      if (e.kind !== "Time" || !e.billable || e.date < from) continue;
      const r = row(e.staffId);
      r.hours += e.hours ?? 0;
      if (e.invoiceId) r.billed += e.hours ?? 0;
    }
    return [...by.entries()]
      .map(([id, v]) => {
        const s = db.staff.find((x) => x.id === id);
        return { id, name: s?.name ?? "", ...v };
      })
      .sort((a, z) => z.received - a.received || z.hours - a.hours);
  }, [db.invoices, db.cases, db.contracts, db.time, db.staff, from, rate]);
  const max = Math.max(1, ...rows.map((r) => r.received));
  const nameOf = (r: (typeof rows)[number]) => (r.id === "none" ? t("No lawyer on the matter") : r.name || t("Former staff"));

  return (
    <Card>
      <CardHeader>
        <CardTitle>{t("By lawyer")}</CardTitle>
        <CardDescription>
          {t("Since {date}. Payments are shared evenly between the lawyers on the matter. Hours are billable time logged; billed hours are on an invoice.", { date: fmtDate(from) })}
        </CardDescription>
        <CardAction>
          <ExportButton
            disabled={!rows.length}
            onClick={() =>
              run("Revenue and hours by lawyer", `by-lawyer-${todayISO()}.csv`, [
                ["Name", "Received (USD)", "Billable hours", "Billed hours"],
                ...rows.map((r) => [r.id === "none" ? "No lawyer on the matter" : r.name, fix(r.received), r.hours, r.billed]),
              ])
            }
          />
        </CardAction>
      </CardHeader>
      <CardContent>
        {rows.length === 0 ? (
          <p className="py-4 text-center text-sm text-muted-foreground">{t("No payments or time in this period.")}</p>
        ) : (
          <>
            <div className="mb-1 hidden grid-cols-[1fr_96px_64px_64px] gap-3 text-xs text-muted-foreground sm:grid">
              <span>{t("Name")}</span>
              <span className="text-right">{t("Received")}</span>
              <span className="text-right">{t("Hours")}</span>
              <span className="text-right">{t("Billed")}</span>
            </div>
            <ul className="divide-y">
              {rows.map((r) => (
                <li key={r.id} className="grid grid-cols-[1fr_auto] items-center gap-x-3 gap-y-1 py-2 text-sm sm:grid-cols-[1fr_96px_64px_64px]">
                  <span className="min-w-0">
                    <span className="block truncate">{nameOf(r)}</span>
                    <span className="mt-1 block h-1.5 overflow-hidden rounded-full bg-muted">
                      <span className="block h-full rounded-full bg-primary" style={{ width: `${(r.received / max) * 100}%` }} />
                    </span>
                  </span>
                  <span className="text-right font-medium tabular-nums">{usd0(r.received)}</span>
                  <span className="col-span-2 text-xs text-muted-foreground tabular-nums sm:hidden">
                    {t("{hours} h billable · {billed} h billed", { hours: fix(r.hours), billed: fix(r.billed) })}
                  </span>
                  <span className="hidden text-right tabular-nums sm:block">{fix(r.hours)}</span>
                  <span className="hidden text-right tabular-nums sm:block">{fix(r.billed)}</span>
                </li>
              ))}
            </ul>
          </>
        )}
      </CardContent>
    </Card>
  );
}

/* ---------- (c) VAT summary ---------- */

function VatSummary() {
  const t = useT();
  const { lang } = useLang();
  const { db } = useDB();
  const run = useExport();
  const rate = db.firm.khrRate;
  const [month, setMonth] = useState(() => todayISO().slice(0, 7));

  const issued = db.invoices.filter((i) => i.status !== "Draft" && i.issueDate.startsWith(month));
  const rows = issued
    .filter((i) => i.vat)
    .sort((a, b) => a.issueDate.localeCompare(b.issueDate) || a.number.localeCompare(b.number))
    .map((inv) => {
      const x = invoiceTotals(inv);
      const asUSD = (n: number) => toUSD(n, inv.currency, rate);
      const asKHR = (n: number) => (inv.currency === "KHR" ? n : n * rate);
      return {
        inv,
        usd: { taxable: asUSD(x.subtotal), vat: asUSD(x.vat), total: asUSD(x.total) },
        khr: { taxable: Math.round(asKHR(x.subtotal)), vat: Math.round(asKHR(x.vat)), total: Math.round(asKHR(x.total)) },
      };
    });
  const sum = (k: "taxable" | "vat" | "total", c: "usd" | "khr") => rows.reduce((s, r) => s + r[c][k], 0);
  const noVat = issued.length - rows.length;
  const label = monthLabel(month, lang, true);

  const exportRows = () =>
    run(`VAT summary ${month}`, `vat-summary-${month}.csv`, [
      ["Invoice", "Issue date", "Client", "Currency", "Taxable (USD)", "VAT 10% (USD)", "Total (USD)", "Taxable (KHR)", "VAT 10% (KHR)", "Total (KHR)"],
      ...rows.map((r) => [
        r.inv.number,
        r.inv.issueDate,
        r.inv.billTo,
        r.inv.currency,
        fix(r.usd.taxable),
        fix(r.usd.vat),
        fix(r.usd.total),
        r.khr.taxable,
        r.khr.vat,
        r.khr.total,
      ]),
      ["Total", "", "", "", fix(sum("taxable", "usd")), fix(sum("vat", "usd")), fix(sum("total", "usd")), sum("taxable", "khr"), sum("vat", "khr"), sum("total", "khr")],
    ]);

  const cell = (usdV: number, khrV: number, strong?: boolean) => (
    <span className="text-right tabular-nums">
      <span className={cn("block", strong && "font-semibold")}>{money(usdV, "USD")}</span>
      <span className="block text-xs text-muted-foreground">{money(khrV, "KHR")}</span>
    </span>
  );

  return (
    <Card>
      <CardHeader>
        <CardTitle>{t("VAT summary")}</CardTitle>
        <CardDescription>{t("Invoices with VAT issued in {month}, in USD and riel at the firm's rate.", { month: label })}</CardDescription>
        <CardAction>
          <ExportButton onClick={exportRows} disabled={!rows.length} />
        </CardAction>
      </CardHeader>
      <CardContent className="grid gap-4">
        <div className="flex flex-wrap items-end gap-3">
          <label className="grid gap-1.5 text-[13px] font-medium" htmlFor="vat-month">
            {t("Month")}
            <Input
              id="vat-month"
              type="month"
              className="w-44"
              value={month}
              max={todayISO().slice(0, 7)}
              onChange={(e) => e.target.value && setMonth(e.target.value)}
            />
          </label>
          {noVat > 0 && (
            <p className="pb-2 text-xs text-muted-foreground">
              {noVat === 1
                ? t("1 invoice without VAT issued this month is not included.")
                : t("{n} invoices without VAT issued this month are not included.", { n: noVat })}
            </p>
          )}
        </div>
        {rows.length === 0 ? (
          <p className="rounded-lg border border-dashed py-6 text-center text-sm text-muted-foreground">
            {t("No invoices with VAT were issued in {month}.", { month: label })}
          </p>
        ) : (
          <div className="rounded-lg border">
            <div className="hidden grid-cols-[1.6fr_1fr_1fr_1fr] gap-3 border-b bg-muted/40 px-3 py-2 text-xs text-muted-foreground sm:grid">
              <span>{t("Invoice")}</span>
              <span className="text-right">{t("Taxable amount")}</span>
              <span className="text-right">{t("VAT 10%")}</span>
              <span className="text-right">{t("Total")}</span>
            </div>
            <ul className="divide-y">
              {rows.map((r) => (
                <li key={r.inv.id} className="grid grid-cols-3 gap-x-3 gap-y-1.5 px-3 py-2.5 text-sm sm:grid-cols-[1.6fr_1fr_1fr_1fr]">
                  <span className="col-span-3 min-w-0 sm:col-span-1">
                    <a href={`#${r.inv.parentType}-${r.inv.parentId}`} className="font-mono text-[13px] font-medium hover:underline">
                      {r.inv.number}
                    </a>
                    <span className="block truncate text-xs text-muted-foreground">
                      {fmtDate(r.inv.issueDate)} · {r.inv.billTo}
                    </span>
                  </span>
                  <span className="grid sm:contents">
                    <span className="text-right text-[11px] text-muted-foreground sm:hidden">{t("Taxable amount")}</span>
                    {cell(r.usd.taxable, r.khr.taxable)}
                  </span>
                  <span className="grid sm:contents">
                    <span className="text-right text-[11px] text-muted-foreground sm:hidden">{t("VAT 10%")}</span>
                    {cell(r.usd.vat, r.khr.vat)}
                  </span>
                  <span className="grid sm:contents">
                    <span className="text-right text-[11px] text-muted-foreground sm:hidden">{t("Total")}</span>
                    {cell(r.usd.total, r.khr.total)}
                  </span>
                </li>
              ))}
              <li className="grid grid-cols-3 gap-x-3 gap-y-1.5 bg-muted/40 px-3 py-2.5 text-sm sm:grid-cols-[1.6fr_1fr_1fr_1fr]">
                <span className="col-span-3 font-semibold sm:col-span-1">
                  {rows.length === 1 ? t("Total, 1 invoice") : t("Total, {n} invoices", { n: rows.length })}
                </span>
                {cell(sum("taxable", "usd"), sum("taxable", "khr"), true)}
                {cell(sum("vat", "usd"), sum("vat", "khr"), true)}
                {cell(sum("total", "usd"), sum("total", "khr"), true)}
              </li>
            </ul>
          </div>
        )}
        <p className="text-xs text-muted-foreground">
          {t("The firm files its monthly VAT return with the General Department of Taxation (GDT). This is a working summary to help prepare it, not the return itself. Riel amounts use the firm's rate of {rate} ៛ per USD; check the rate the GDT requires for the month.", { rate: rate.toLocaleString() })}
        </p>
      </CardContent>
    </Card>
  );
}
