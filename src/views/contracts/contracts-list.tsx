"use client";

import { useMemo, useState } from "react";
import { differenceInCalendarDays, parseISO } from "date-fns";
import { FileSignature, Hourglass, LayoutGrid, List, Plus, Search } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { ContractStatusBadge, EmptyState, PageHeader, StaffStack } from "@/components/common";
import { CONTRACT_STATUSES, CONTRACT_TYPES } from "@/lib/constants";
import { fmtDate, money } from "@/lib/format";
import { useLang, useT } from "@/lib/i18n";
import { navigate } from "@/lib/router";
import { useDB } from "@/lib/store";
import { useUI } from "@/lib/ui-state";
import type { Contract } from "@/lib/types";
import { cn } from "@/lib/utils";
import { CONTRACT_ICONS } from "./shared";
import { isNarrowScreen } from "@/lib/viewport";

export function expiringInDays(c: Contract) {
  if (!c.endDate || c.status === "Expired") return null;
  const n = differenceInCalendarDays(parseISO(c.endDate), new Date());
  return n >= 0 && n <= 60 ? n : null;
}

export function ContractsView() {
  const t = useT();
  const { lang } = useLang();
  const { db } = useDB();
  const ui = useUI();
  const [type, setType] = useState<string>("all");
  const [status, setStatus] = useState<string>("all");
  const [q, setQ] = useState("");
  const [mode, setMode] = useState<"table" | "grid">(() => (isNarrowScreen() ? "grid" : "table"));

  const shown = useMemo(() => {
    const s = q.trim().toLowerCase();
    return db.contracts
      .filter((c) => type === "all" || c.type === type)
      .filter((c) => status === "all" || c.status === status)
      .filter(
        (c) =>
          !s ||
          c.title.toLowerCase().includes(s) ||
          c.ref.toLowerCase().includes(s) ||
          c.parties.some((p) => p.name.toLowerCase().includes(s))
      )
      .sort((a, b) => b.createdAt.localeCompare(a.createdAt));
  }, [db.contracts, type, status, q]);

  const count = (type: string) => db.contracts.filter((c) => c.type === type).length;
  const expiring = db.contracts.filter((c) => expiringInDays(c) !== null);
  const awaiting = db.contracts.filter((c) => c.status === "Awaiting signature").length;

  return (
    <div>
      <PageHeader
        title={t("Contracts")}
        kh={lang === "en" ? "កិច្ចសន្យា" : undefined}
        description={[
          t("{n} contracts", { n: db.contracts.length }),
          t("{n} awaiting signature", { n: awaiting }),
          expiring.length ? t("{n} ending within 60 days", { n: expiring.length }) : null,
        ]
          .filter(Boolean)
          .join(" · ")}
        actions={
          <Button onClick={() => ui.setNewContract(true)}>
            <Plus /> {t("New contract")}
          </Button>
        }
      />

      <div className="mb-4 flex gap-2 overflow-x-auto pb-1 md:flex-wrap md:overflow-visible">
        <Chip on={type === "all"} onClick={() => setType("all")} label={t("All")} n={db.contracts.length} />
        {CONTRACT_TYPES.map((ct) => (
          <Chip
            key={ct.value}
            on={type === ct.value}
            onClick={() => setType(ct.value)}
            label={t(ct.value)}
            kh={lang === "en" ? ct.kh : undefined}
            n={count(ct.value)}
          />
        ))}
      </div>

      <div className="mb-4 flex flex-col gap-2 sm:flex-row">
        <div className="relative flex-1">
          <Search className="absolute top-2.5 left-2.5 size-4 text-muted-foreground" />
          <Input value={q} onChange={(e) => setQ(e.target.value)} placeholder={t("Search by title, reference or party name")} aria-label={t("Search contracts")} className="pl-8" />
        </div>
        <Select value={status} onValueChange={setStatus}>
          <SelectTrigger className="sm:w-48" aria-label={t("Status")}>
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="all">{t("All statuses")}</SelectItem>
            {CONTRACT_STATUSES.map((s) => (
              <SelectItem key={s} value={s}>
                {t(s)}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
        <div className="flex rounded-md border p-0.5">
          <Button size="icon-sm" variant={mode === "table" ? "secondary" : "ghost"} onClick={() => setMode("table")} aria-label={t("Table view")}>
            <List />
          </Button>
          <Button size="icon-sm" variant={mode === "grid" ? "secondary" : "ghost"} onClick={() => setMode("grid")} aria-label={t("Card view")}>
            <LayoutGrid />
          </Button>
        </div>
      </div>

      {shown.length === 0 ? (
        <EmptyState
          icon={FileSignature}
          title={t("No contracts match")}
          description={t("Try another filter, or start a new lease, sale, gift or loan contract.")}
          action={
            <Button onClick={() => ui.setNewContract(true)}>
              <Plus /> {t("New contract")}
            </Button>
          }
        />
      ) : mode === "table" ? (
        <div className="rounded-lg border bg-card">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>{t("Contract")}</TableHead>
                <TableHead className="hidden @3xl:table-cell">{t("Parties")}</TableHead>
                <TableHead className="hidden @5xl:table-cell">{t("Dates")}</TableHead>
                <TableHead className="hidden @xl:table-cell text-right">{t("Value")}</TableHead>
                <TableHead>{t("Status")}</TableHead>
                <TableHead className="hidden @5xl:table-cell">{t("Lawyers")}</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {shown.map((c) => {
                const Icon = CONTRACT_ICONS[c.type];
                const exp = expiringInDays(c);
                return (
                  <TableRow key={c.id} className="cursor-pointer" onClick={() => navigate(`contract-${c.id}`)}>
                    <TableCell className="max-w-[300px]">
                      <a href={`#contract-${c.id}`} className="flex items-center gap-3" onClick={(e) => e.stopPropagation()}>
                        <Icon className="size-4 shrink-0 text-muted-foreground" />
                        <span className="min-w-0">
                          <span className="block truncate font-medium hover:underline">{c.title}</span>
                          <span className="text-xs text-muted-foreground">
                            <span className="font-mono">{c.ref}</span> · {t(c.type)}
                          </span>
                        </span>
                      </a>
                    </TableCell>
                    <TableCell className="hidden max-w-[240px] @3xl:table-cell">
                      <span className="block truncate text-sm">{c.parties.slice(0, 2).map((p) => p.name).join(" · ")}</span>
                      <span className="text-xs text-muted-foreground">{c.parties.slice(0, 2).map((p) => t(p.role)).join(" / ")}</span>
                    </TableCell>
                    <TableCell className="hidden text-sm @5xl:table-cell">
                      {fmtDate(c.startDate)}
                      {c.endDate && <span className="text-muted-foreground"> → {fmtDate(c.endDate)}</span>}
                      {exp !== null && (
                        <Badge variant="warning" className="ml-2">
                          <Hourglass /> {exp === 0 ? t("Ends today") : t("Ends in {n} days", { n: exp })}
                        </Badge>
                      )}
                    </TableCell>
                    <TableCell className="hidden text-right tabular-nums @xl:table-cell">{c.value ? money(c.value, c.currency) : "—"}</TableCell>
                    <TableCell>
                      <ContractStatusBadge status={c.status} />
                    </TableCell>
                    <TableCell className="hidden @5xl:table-cell">
                      <StaffStack ids={c.lawyerIds} />
                    </TableCell>
                  </TableRow>
                );
              })}
            </TableBody>
          </Table>
        </div>
      ) : (
        <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
          {shown.map((c) => {
            const Icon = CONTRACT_ICONS[c.type];
            const exp = expiringInDays(c);
            const meta = CONTRACT_TYPES.find((ct) => ct.value === c.type);
            return (
              <div key={c.id}>
                <a href={`#contract-${c.id}`} className="block h-full">
                  <div className={cn("border bg-card transition-colors hover:border-foreground/25", "h-full rounded-lg", exp !== null && "ring-1 ring-warning/50")}>
                    <div className="flex h-full flex-col gap-3 p-5">
                      <div className="flex items-start justify-between gap-2">
                        <Icon className="size-5 shrink-0 text-muted-foreground" />
                        <ContractStatusBadge status={c.status} />
                      </div>
                      <div>
                        <p className="font-medium leading-snug">{c.title}</p>
                        <p className="text-xs text-muted-foreground">
                          <span className="font-mono">{c.ref}</span> · {lang === "en" ? c.type : null}{" "}
                          <span className="font-khmer">{meta?.kh ?? t(c.type)}</span>
                        </p>
                      </div>
                      <ul className="grid gap-1 text-sm">
                        {c.parties.slice(0, 2).map((p) => (
                          <li key={p.id} className="flex justify-between gap-2">
                            <span className="text-muted-foreground">{t(p.role)}</span>
                            <span className="truncate text-right">{p.name}</span>
                          </li>
                        ))}
                      </ul>
                      <div className="mt-auto flex items-center justify-between gap-2 border-t pt-3 text-sm">
                        <span className="tabular-nums font-medium">{c.value ? money(c.value, c.currency) : t("No value")}</span>
                        {exp !== null ? (
                          <Badge variant="warning">
                            <Hourglass /> {exp === 0 ? t("Ends today") : t("Ends in {n} days", { n: exp })}
                          </Badge>
                        ) : (
                          <StaffStack ids={c.lawyerIds} size="size-6" />
                        )}
                      </div>
                    </div>
                  </div>
                </a>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}

function Chip({ on, onClick, label, kh, n, icon }: { on: boolean; onClick: () => void; label: string; kh?: string; n: number; icon?: React.ReactNode }) {
  return (
    <button
      type="button"
      onClick={onClick}
      className={cn(
        "flex shrink-0 cursor-pointer items-center gap-2 rounded-full border px-3 py-1.5 text-sm transition-colors",
        on ? "border-primary bg-primary text-primary-foreground" : "bg-card hover:bg-accent"
      )}
    >
      {icon}
      <span>{label}</span>
      {kh && <span className={cn("hidden font-khmer text-[11px] xl:inline", on ? "opacity-80" : "text-muted-foreground")}>{kh}</span>}
      <span className={cn("rounded-full px-1.5 text-[11px] tabular-nums", on ? "bg-white/20" : "bg-muted")}>{n}</span>
    </button>
  );
}
