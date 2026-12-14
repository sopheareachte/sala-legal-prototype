"use client";

import { useMemo, useState } from "react";
import {
  Building2,
  LayoutGrid,
  List,
  Phone,
  Search,
  UserPlus,
  Users,
} from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { EmptyState, PageHeader, PersonAvatar } from "@/components/common";
import { fmtDate, money } from "@/lib/format";
import { useLang, useT } from "@/lib/i18n";
import { navigate } from "@/lib/router";
import { useDB } from "@/lib/store";
import { useUI } from "@/lib/ui-state";
import { cn } from "@/lib/utils";
import { clientStats } from "./client-stats";
import { isNarrowScreen } from "@/lib/viewport";

export function ClientsView() {
  const t = useT();
  const { lang } = useLang();
  const { db, can } = useDB();
  const ui = useUI();
  const [q, setQ] = useState("");
  const [kind, setKind] = useState("all");
  const [tag, setTag] = useState("all");
  const [open, setOpen] = useState("all");
  const [layout, setLayout] = useState<"table" | "cards">(() =>
    isNarrowScreen() ? "cards" : "table",
  );

  const rows = useMemo(
    () => db.clients.map((c) => ({ c, s: clientStats(db, c) })),
    [db],
  );
  const tags = Array.from(new Set(db.clients.flatMap((c) => c.tags ?? [])));
  const now = new Date();
  const monthKey = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, "0")}`;

  const kpis = [
    { label: t("Clients"), value: db.clients.length },
    {
      label: t("Individuals"),
      value: db.clients.filter((c) => c.kind === "Individual").length,
    },
    {
      label: t("Companies"),
      value: db.clients.filter((c) => c.kind === "Company").length,
    },
    {
      label: t("New this month"),
      value: db.clients.filter((c) => c.createdAt.startsWith(monthKey)).length,
    },
    {
      label: t("With open matters"),
      value: rows.filter(
        (r) => r.s.openCases.length + r.s.openContracts.length > 0,
      ).length,
    },
  ];

  const shown = rows
    .filter(({ c }) => {
      const s = q.trim().toLowerCase();
      if (!s) return true;
      return [c.name, c.nameKh, c.phone, c.idNumber, c.email].some((x) =>
        x?.toLowerCase().includes(s),
      );
    })
    .filter(({ c }) => kind === "all" || c.kind === kind)
    .filter(({ c }) => tag === "all" || c.tags?.includes(tag))
    .filter(
      ({ s }) =>
        open === "all" ||
        (open === "yes" ? s.openCases.length > 0 : s.openCases.length === 0),
    )
    .sort((a, b) => b.c.createdAt.localeCompare(a.c.createdAt));

  return (
    <div>
      <PageHeader
        title={t("Clients")}
        kh={lang === "en" ? "អតិថិជន" : undefined}
        description={t("Everyone the firm works for, with their cases, contracts and what they owe.")}
        actions={
          can("clients.edit") && (
            <Button onClick={() => ui.setNewClient(true)}>
              <UserPlus /> {t("New client")}
            </Button>
          )
        }
      />

      <div className="mb-6 grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-5">
        {kpis.map((k) => (
          <div key={k.label}>
            <Card className="gap-1 py-4">
              <CardContent className="px-4">
                <p className="text-sm text-muted-foreground">{k.label}</p>
                <p className="text-2xl font-semibold tracking-tight tabular-nums">
                  {(k.value).toLocaleString("en-US")}
                </p>
              </CardContent>
            </Card>
          </div>
        ))}
      </div>

      <div className="mb-4 flex flex-col gap-2 xl:flex-row xl:items-center">
        <div className="relative flex-1">
          <Search className="absolute top-2.5 left-2.5 size-4 text-muted-foreground" />
          <Input
            value={q}
            onChange={(e) => setQ(e.target.value)}
            placeholder={t("Search name, Khmer name, phone or ID number")}
            aria-label={t("Search clients")}
            className="pl-8"
          />
        </div>
        <div className="flex flex-wrap gap-2">
          <Select value={kind} onValueChange={setKind}>
            <SelectTrigger className="min-w-36" aria-label={t("Client type")}>
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="all">{t("All types")}</SelectItem>
              <SelectItem value="Individual">{t("Individuals")}</SelectItem>
              <SelectItem value="Company">{t("Companies")}</SelectItem>
            </SelectContent>
          </Select>
          <Select value={tag} onValueChange={setTag}>
            <SelectTrigger className="min-w-36" aria-label={t("Tag")}>
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="all">{t("All tags")}</SelectItem>
              {tags.map((tg) => (
                <SelectItem key={tg} value={tg}>
                  {tg}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
          <Select value={open} onValueChange={setOpen}>
            <SelectTrigger className="min-w-40" aria-label={t("Open cases")}>
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="all">{t("Any case status")}</SelectItem>
              <SelectItem value="yes">{t("Has an open case")}</SelectItem>
              <SelectItem value="no">{t("No open case")}</SelectItem>
            </SelectContent>
          </Select>
          <div className="flex rounded-md border p-0.5">
            <Button
              size="icon-sm"
              variant={layout === "table" ? "secondary" : "ghost"}
              onClick={() => setLayout("table")}
              aria-label={t("Table view")}
            >
              <List />
            </Button>
            <Button
              size="icon-sm"
              variant={layout === "cards" ? "secondary" : "ghost"}
              onClick={() => setLayout("cards")}
              aria-label={t("Card view")}
            >
              <LayoutGrid />
            </Button>
          </div>
        </div>
      </div>

      {shown.length === 0 ? (
        <EmptyState
          icon={Users}
          title={t("No clients match")}
          description={t("Try another search or clear the filters.")}
        />
      ) : layout === "table" ? (
        <div className="rounded-lg border bg-card">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>{t("Client")}</TableHead>
                <TableHead className="hidden @3xl:table-cell">{t("ID")}</TableHead>
                <TableHead className="hidden @xl:table-cell">{t("Phone")}</TableHead>
                <TableHead className="text-center">{t("Open cases")}</TableHead>
                <TableHead className="hidden text-center @3xl:table-cell">
                  {t("Contracts")}
                </TableHead>
                <TableHead className="text-right">{t("Outstanding")}</TableHead>
                <TableHead className="hidden @6xl:table-cell">
                  {t("Last activity")}
                </TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {shown.map(({ c, s }) => (
                <TableRow
                  key={c.id}
                  className="cursor-pointer"
                  onClick={() => navigate(`client-${c.id}`)}
                >
                  <TableCell>
                    <div className="flex items-center gap-3">
                      <PersonAvatar name={c.name} className="size-8" />
                      <div className="min-w-0">
                        <p className="flex items-center gap-1.5 font-medium">
                          <span className="max-w-[220px] truncate">
                            {c.name}
                          </span>
                          {c.kind === "Company" && (
                            <Building2 className="size-3.5 text-muted-foreground" aria-label={t("Company")} />
                          )}
                        </p>
                        <p className="flex items-center gap-1.5 text-xs text-muted-foreground">
                          {c.nameKh && (
                            <span className="font-khmer">{c.nameKh}</span>
                          )}
                          {c.tags?.slice(0, 2).map((tg) => (
                            <Badge
                              key={tg}
                              variant="outline"
                              className="h-4 px-1 text-[10px]"
                            >
                              {tg}
                            </Badge>
                          ))}
                        </p>
                      </div>
                    </div>
                  </TableCell>
                  <TableCell className="hidden @3xl:table-cell">
                    <p className="text-xs text-muted-foreground">
                      {c.kind === "Company" ? t("Registration") : t(c.idType)}
                    </p>
                    <p className="font-mono text-[13px]">{c.idNumber || "—"}</p>
                  </TableCell>
                  <TableCell className="hidden @xl:table-cell">
                    {c.phone}
                  </TableCell>
                  <TableCell className="text-center">
                    {s.openCases.length ? (
                      <Badge variant="info">{s.openCases.length}</Badge>
                    ) : (
                      <span className="text-muted-foreground">0</span>
                    )}
                  </TableCell>
                  <TableCell className="hidden text-center @3xl:table-cell">
                    {s.contracts.length}
                  </TableCell>
                  <TableCell
                    className={cn(
                      "text-right tabular-nums",
                      s.outstanding > 0
                        ? "font-medium text-warning-foreground"
                        : "text-muted-foreground",
                    )}
                  >
                    {s.outstanding > 0 ? money(s.outstanding) : "—"}
                  </TableCell>
                  <TableCell className="hidden text-muted-foreground @6xl:table-cell">
                    {fmtDate(s.lastActivity ?? c.createdAt)}
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </div>
      ) : (
        <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
          {shown.map(({ c, s }) => (
            <div key={c.id}>
              <div
                className="border bg-card transition-colors hover:border-foreground/25 h-full cursor-pointer rounded-lg"
                onClick={() => navigate(`client-${c.id}`)}
              >
                <div className="flex h-full flex-col gap-3 p-4">
                  <div className="flex items-center gap-3">
                    <PersonAvatar name={c.name} className="size-10" />
                    <div className="min-w-0">
                      <p className="truncate font-medium">{c.name}</p>
                      <p className="truncate text-xs text-muted-foreground">
                        {c.nameKh && (
                          <span className="font-khmer">{c.nameKh} · </span>
                        )}
                        {t(c.kind)}
                      </p>
                    </div>
                  </div>
                  <p className="flex items-center gap-1.5 text-sm text-muted-foreground">
                    <Phone className="size-3.5" /> {c.phone}
                  </p>
                  <div className="mt-auto grid grid-cols-3 gap-2 border-t pt-3 text-center text-xs">
                    <div>
                      <p className="text-base font-semibold">
                        {s.openCases.length}
                      </p>
                      <p className="text-muted-foreground">{t("Open cases")}</p>
                    </div>
                    <div>
                      <p className="text-base font-semibold">
                        {s.contracts.length}
                      </p>
                      <p className="text-muted-foreground">{t("Contracts")}</p>
                    </div>
                    <div>
                      <p
                        className={cn(
                          "text-base font-semibold",
                          s.outstanding > 0 && "text-warning-foreground",
                        )}
                      >
                        ${Math.round(s.outstanding).toLocaleString("en-US")}
                      </p>
                      <p className="text-muted-foreground">{t("Owed")}</p>
                    </div>
                  </div>
                </div>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
