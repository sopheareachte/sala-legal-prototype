"use client";

import { useMemo, useState } from "react";
import { endOfMonth, format, parseISO, startOfMonth } from "date-fns";
import { Gavel, MapPin } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { PageHeader } from "@/components/common";
import { EVENT_TONE, EventCalendar } from "@/components/matter/event-calendar";
import { EVENT_KINDS } from "@/lib/constants";
import { fmtTime } from "@/lib/format";
import { relLabel } from "@/lib/deadlines";
import { useLang, useT } from "@/lib/i18n";
import { HearingResultBadge, isPastHearing } from "@/components/matter/hearing-log";
import { Badge } from "@/components/ui/badge";
import { useDB } from "@/lib/store";
import type { EventKind } from "@/lib/types";
import { cn } from "@/lib/utils";

export function CalendarView() {
  const t = useT();
  const { lang } = useLang();
  const { db, legalCase, contract } = useDB();
  const [kind, setKind] = useState<EventKind | "all">("Hearing");
  const start = format(startOfMonth(new Date()), "yyyy-MM-dd");
  const end = format(endOfMonth(new Date()), "yyyy-MM-dd");

  const list = useMemo(
    () =>
      db.events
        .filter((e) => (kind === "all" || e.kind === kind) && e.date >= start && e.date <= end)
        .sort((a, b) => (a.date + (a.time ?? "")).localeCompare(b.date + (b.time ?? ""))),
    [db.events, kind, start, end]
  );

  return (
    <div>
      <PageHeader
        title={t("Calendar")}
        kh={lang === "km" ? undefined : "ប្រតិទិន"}
        description={t("Every hearing, meeting, deadline and signing across the firm. Click any day to add an event with a reminder.")}
      />
      <EventCalendar showTasks />

      <Card className="mt-6">
        <CardHeader>
          <CardTitle>{t("This month at a glance")}</CardTitle>
          <CardDescription>{format(new Date(), "MMMM yyyy")}</CardDescription>
        </CardHeader>
        <CardContent className="grid gap-4">
          <div className="flex flex-wrap gap-1">
            {(["all", ...EVENT_KINDS] as const).map((k) => (
              <Button key={k} size="sm" variant={kind === k ? "secondary" : "ghost"} onClick={() => setKind(k)}>
                {k === "all" ? t("All") : t(`${k}s`)}
              </Button>
            ))}
          </div>
          {list.length === 0 ? (
            <p className="py-6 text-center text-sm text-muted-foreground">{t("Nothing of this kind this month.")}</p>
          ) : (
            <ul className="divide-y rounded-lg border">
              {list.map((e) => {
                const parent =
                  e.parentType === "case"
                    ? { to: `case-${e.parentId}`, m: legalCase(e.parentId) }
                    : e.parentType === "contract"
                      ? { to: `contract-${e.parentId}`, m: contract(e.parentId) }
                      : null;
                return (
                  <li key={e.id} className="flex flex-col gap-2 p-3 sm:flex-row sm:items-center sm:gap-4">
                    <div className="flex w-28 shrink-0 items-center gap-2 text-sm">
                      <span className="font-semibold tabular-nums">{format(parseISO(e.date), "EEE d")}</span>
                      <span className="text-muted-foreground">{e.time ? fmtTime(e.time) : t("All day")}</span>
                    </div>
                    <span className={cn("w-fit rounded border px-1.5 text-[11px]", EVENT_TONE[e.kind])}>{t(e.kind)}</span>
                    <div className="min-w-0 flex-1">
                      <p className="truncate text-sm font-medium">{e.title}</p>
                      <p className="flex flex-wrap gap-x-3 text-xs text-muted-foreground">
                        {e.location && (
                          <span className="inline-flex items-center gap-1">
                            {e.kind === "Hearing" ? <Gavel className="size-3.5" /> : <MapPin className="size-3.5" />}
                            {e.location}
                          </span>
                        )}
                        <span>{relLabel(e.date, t)}</span>
                      </p>
                      {e.kind === "Hearing" && (e.outcome || isPastHearing(e)) && (
                        <div className="mt-1">
                          {e.outcome ? <HearingResultBadge outcome={e.outcome} /> : <Badge variant="warning">{t("Outcome not recorded")}</Badge>}
                        </div>
                      )}
                    </div>
                    {parent?.m && (
                      <a href={`#${parent.to}`} className="max-w-xs truncate text-sm text-primary hover:underline">
                        <span className="font-mono text-xs">{parent.m.ref}</span> {parent.m.title}
                      </a>
                    )}
                  </li>
                );
              })}
            </ul>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
