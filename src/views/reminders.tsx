"use client";

import { useEffect, useMemo, useState } from "react";
import { differenceInCalendarDays, format, parseISO } from "date-fns";
import { CalendarClock, CircleCheck, Send, UserPen, X } from "lucide-react";
import { toast } from "sonner";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { EmptyState, PageHeader, PersonAvatar } from "@/components/common";
import { MyTelegramField } from "@/components/telegram-settings";
import { useT } from "@/lib/i18n";
import { DEFAULT_TELEGRAM, TEST_SOURCE } from "@/lib/reminders";
import { RouteLink } from "@/lib/router";
import { useDB } from "@/lib/store";
import type { Reminder } from "@/lib/types";
import { cn } from "@/lib/utils";

type Tab = "upcoming" | "sent" | "problems";
type T = ReturnType<typeof useT>;

/** Re-renders once a minute so relative times stay right. */
function useNow() {
  const [now, setNow] = useState(() => new Date());
  useEffect(() => {
    const timer = setInterval(() => setNow(new Date()), 60_000);
    return () => clearInterval(timer);
  }, []);
  return now;
}

function relTime(iso: string, now: Date, t: T) {
  const dt = parseISO(iso);
  const mins = Math.round((dt.getTime() - now.getTime()) / 60_000);
  if (Math.abs(mins) < 1) return t("Now");
  if (Math.abs(mins) < 60) return mins > 0 ? t("In {n} min", { n: mins }) : t("{n} min ago", { n: -mins });
  if (Math.abs(mins) < 12 * 60) {
    const h = Math.round(Math.abs(mins) / 60);
    return mins > 0 ? t("In {n} h", { n: h }) : t("{n} h ago", { n: h });
  }
  const days = differenceInCalendarDays(dt, now);
  if (days === 0) return t("Today");
  if (days === 1) return t("Tomorrow");
  if (days === -1) return t("Yesterday");
  return days > 0 ? t("In {n} days", { n: days }) : t("{n} days ago", { n: -days });
}

function exact(iso: string) {
  return format(parseISO(iso), "EEE d MMM yyyy, HH:mm");
}

function kindLabel(r: Reminder, t: T) {
  return r.sourceId === TEST_SOURCE ? t("Test message") : t(r.kind);
}

function tabOf(r: Reminder): Tab {
  if (r.status === "Scheduled") return "upcoming";
  if (r.status === "Not sent") return "problems";
  return "sent";
}

export function RemindersView() {
  const { db, can, patch, me, legalCase, contract, staff, client } = useDB();
  const t = useT();
  const now = useNow();
  const tg = { ...DEFAULT_TELEGRAM, ...db.firm.telegram };
  const [tab, setTab] = useState<Tab>("upcoming");
  const [kind, setKind] = useState<"all" | Reminder["kind"]>("all");
  const [to, setTo] = useState<"all" | Reminder["toKind"]>("all");
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const edit = can("calendar.edit");

  const filtered = useMemo(
    () => db.reminders.filter((r) => (kind === "all" || (r.kind === kind && r.sourceId !== TEST_SOURCE)) && (to === "all" || r.toKind === to)),
    [db.reminders, kind, to]
  );
  const counts = useMemo(() => {
    const c: Record<Tab, number> = { upcoming: 0, sent: 0, problems: 0 };
    for (const r of filtered) c[tabOf(r)]++;
    return c;
  }, [filtered]);
  const rows = useMemo(() => {
    const list = filtered.filter((r) => tabOf(r) === tab);
    const when = (r: Reminder) => Date.parse(tab === "sent" ? (r.sentAt ?? r.sendAt) : r.sendAt);
    return list.sort((a, b) => (tab === "upcoming" ? when(a) - when(b) : when(b) - when(a)));
  }, [filtered, tab]);
  const selected = rows.find((r) => r.id === selectedId) ?? rows[0];

  /** The person's handle as it is now, which may be newer than the one on the reminder. */
  const liveHandle = (r: Reminder) => (r.toKind === "client" ? client(r.toId)?.telegram : staff(r.toId)?.telegram) || r.handle;

  const sendNow = (r: Reminder) => {
    const handle = liveHandle(r);
    if (!handle) return;
    if (patch("reminders", r.id, { status: "Sent", sentAt: new Date().toISOString(), handle, problem: undefined }))
      toast.success(t("Marked as sent to {name}", { name: r.toName }), { description: t("Simulated in this prototype: nothing leaves this browser.") });
  };
  const cancel = (r: Reminder) => {
    if (patch("reminders", r.id, { status: "Cancelled" })) toast(t("Reminder to {name} cancelled", { name: r.toName }));
  };

  const matterLabel = (r: Reminder) => {
    if (!r.link) return null;
    if (r.link === "billing") return can("billing.view") ? t("Billing") : null;
    if (r.link === "reminders") return null;
    const m = r.link.match(/^(case|contract)-(.+)$/);
    if (!m) return null;
    return (m[1] === "case" ? legalCase(m[2])?.ref : contract(m[2])?.ref) ?? null;
  };
  const handleLink = (r: Reminder) => {
    if (r.toKind === "client") return can("clients.view") ? `client-${r.toId}` : null;
    return can("team.view") ? "team" : null;
  };

  const empty = {
    upcoming: {
      icon: CalendarClock,
      title: t("No reminders planned"),
      description: t(
        "Reminders are planned from the reminder setting on calendar events (hearings, deadlines, meetings and signings on a case or contract) and from invoices that are past due."
      ),
    },
    sent: { icon: Send, title: t("Nothing sent yet"), description: t("Reminders show here once their time comes, or when you send one early.") },
    problems: {
      icon: CircleCheck,
      title: t("No problems"),
      description: t("Reminders that could not go out, for example because someone has no Telegram username or phone, show here."),
    },
  }[tab];

  return (
    <div>
      <PageHeader
        title={t("Telegram reminders")}
        description={t("Messages to lawyers and clients before hearings, deadlines, meetings and signings, and to clients about unpaid invoices.")}
      />

      <Card className="mb-4 py-3">
        <CardContent className="flex flex-wrap items-center gap-x-4 gap-y-1.5 px-4 text-sm">
          <span className="flex items-center gap-2">
            <Send className="size-4 text-muted-foreground" />
            <span className="font-medium">{tg.botName || t("No bot set up")}</span>
            <Badge variant={tg.enabled ? "success" : "secondary"}>{tg.enabled ? t("On") : t("Off")}</Badge>
          </span>
          <span className="text-muted-foreground">{t("Simulated in this prototype: nothing leaves this browser.")}</span>
          {can("settings.manage") && (
            <RouteLink to="settings" className="text-primary underline-offset-4 hover:underline sm:ml-auto">
              {t("Change settings")}
            </RouteLink>
          )}
        </CardContent>
      </Card>
      {!tg.enabled && (
        <p className="mb-4 rounded-md bg-warning/15 px-3 py-2 text-sm text-warning-foreground">
          {t("Telegram reminders are turned off. Nothing new is planned or sent until a partner turns them on in Firm settings.")}
        </p>
      )}

      <div className="mb-4 flex flex-col gap-2 md:flex-row md:items-center md:justify-between">
        <Tabs value={tab} onValueChange={(v) => setTab(v as Tab)}>
          <TabsList>
            {(
              [
                ["upcoming", t("Upcoming")],
                ["sent", t("Sent")],
                ["problems", t("Problems")],
              ] as [Tab, string][]
            ).map(([v, label]) => (
              <TabsTrigger key={v} value={v}>
                {label}
                <span className={cn("tabular-nums", v === "problems" && counts.problems ? "text-destructive" : "text-muted-foreground")}>{counts[v]}</span>
              </TabsTrigger>
            ))}
          </TabsList>
        </Tabs>
        <div className="flex flex-wrap gap-2">
          <Select value={kind} onValueChange={(v) => setKind(v as typeof kind)}>
            <SelectTrigger className="w-40" aria-label={t("Kind")}>
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="all">{t("All kinds")}</SelectItem>
              {(["Hearing", "Deadline", "Meeting", "Signing", "Payment"] as const).map((k) => (
                <SelectItem key={k} value={k}>
                  {t(k)}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
          <Select value={to} onValueChange={(v) => setTo(v as typeof to)}>
            <SelectTrigger className="w-40" aria-label={t("Who it goes to")}>
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="all">{t("To everyone")}</SelectItem>
              <SelectItem value="client">{t("To clients")}</SelectItem>
              <SelectItem value="staff">{t("To lawyers")}</SelectItem>
            </SelectContent>
          </Select>
        </div>
      </div>

      <div className="grid gap-6 lg:grid-cols-[1fr_320px]">
        <div className="min-w-0">
          {rows.length === 0 ? (
            <EmptyState icon={empty.icon} title={empty.title} description={empty.description} />
          ) : (
            <div className="@container divide-y rounded-lg border bg-card">
              {rows.map((r) => {
                const isSel = selected?.id === r.id;
                const ref = matterLabel(r);
                const hLink = handleLink(r);
                const handle = liveHandle(r);
                const when = r.status === "Sent" && r.sentAt ? r.sentAt : r.sendAt;
                return (
                  <div key={r.id} className={cn("px-4 py-3", isSel && "bg-muted/40")}>
                    <div className="flex flex-col gap-2 @2xl:flex-row @2xl:items-start @2xl:gap-4">
                      <button
                        type="button"
                        onClick={() => setSelectedId(r.id)}
                        aria-pressed={isSel}
                        aria-label={t("Preview the message to {name}", { name: r.toName })}
                        className="grid min-w-0 flex-1 cursor-pointer gap-2 text-left @2xl:grid-cols-[140px_190px_1fr] @2xl:gap-4"
                      >
                        <span className="grid gap-0.5">
                          <span className="text-sm font-medium">{relTime(when, now, t)}</span>
                          <span className="text-xs text-muted-foreground tabular-nums">{exact(when)}</span>
                          {r.status === "Sent" && r.sentAt && Date.parse(r.sentAt) - Date.parse(r.sendAt) < -60_000 && (
                            <span className="text-xs text-muted-foreground">{t("Sent early")}</span>
                          )}
                        </span>
                        <span className="flex min-w-0 items-center gap-2.5">
                          <PersonAvatar name={r.toName} photo={r.toKind === "staff" ? staff(r.toId)?.photo : undefined} className="size-7 shrink-0" />
                          <span className="min-w-0">
                            <span className="block truncate text-sm">{r.toName}</span>
                            <span className={cn("block truncate text-xs", r.handle || handle ? "font-mono text-muted-foreground" : "text-destructive")}>
                              {r.handle || handle || t("No handle")}
                            </span>
                          </span>
                        </span>
                        <span className="grid min-w-0 gap-1">
                          <span className="flex flex-wrap items-center gap-1.5">
                            <Badge variant="outline">{kindLabel(r, t)}</Badge>
                            <Badge variant="secondary">{r.toKind === "client" ? t("Client") : t("Lawyer")}</Badge>
                            {r.status === "Cancelled" && <Badge variant="outline">{t("Cancelled")}</Badge>}
                            {r.status === "Not sent" && <Badge variant="destructive">{t("Not sent")}</Badge>}
                            {r.status === "Scheduled" && r.problem && !handle && <Badge variant="warning">{t("No handle")}</Badge>}
                          </span>
                          <span className="line-clamp-2 text-sm whitespace-pre-line text-muted-foreground">{r.text}</span>
                          {r.problem && r.status !== "Sent" && !handle && <span className="text-xs text-destructive">{t(r.problem)}</span>}
                        </span>
                      </button>
                      <div className="flex flex-wrap items-center gap-1.5 @2xl:w-44 @2xl:flex-col @2xl:items-end">
                        {ref && r.link && (
                          <RouteLink to={r.link} className="text-sm text-primary underline-offset-4 hover:underline">
                            {ref}
                          </RouteLink>
                        )}
                        {edit && (r.status === "Scheduled" || r.status === "Not sent") && handle && (
                          <Button size="sm" variant="outline" onClick={() => sendNow(r)}>
                            <Send /> {t("Send now")}
                          </Button>
                        )}
                        {edit && r.status === "Scheduled" && (
                          <Button size="sm" variant="ghost" onClick={() => cancel(r)}>
                            <X /> {t("Cancel")}
                          </Button>
                        )}
                        {!handle && r.status !== "Sent" && r.status !== "Cancelled" && hLink && (
                          <Button size="sm" variant="outline" asChild>
                            <RouteLink to={hLink}>
                              <UserPen /> {t("Add a Telegram handle")}
                            </RouteLink>
                          </Button>
                        )}
                      </div>
                    </div>
                    {isSel && (
                      <div className="mt-3 lg:hidden">
                        <MessagePreview r={r} bot={tg.botName} />
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          )}
        </div>
        <div className="grid content-start gap-6">
          {selected && (
            <div className="hidden lg:block">
              <MessagePreview r={selected} bot={tg.botName} />
            </div>
          )}
          <Card className="py-4">
            <CardContent className="px-4">
              <MyTelegramField id="reminders-my-telegram" />
              {!me.telegram && <p className="mt-2 text-xs text-muted-foreground">{t("Without one, your reminders show under Problems.")}</p>}
            </CardContent>
          </Card>
        </div>
      </div>
    </div>
  );
}

/** A simple phone-style view of the message as the person would see it. */
function MessagePreview({ r, bot }: { r: Reminder; bot: string }) {
  const t = useT();
  const time = r.sentAt ?? r.sendAt;
  return (
    <figure className="grid gap-2">
      <div className="mx-auto w-full max-w-[300px] overflow-hidden rounded-lg border bg-card">
        <div className="flex items-center gap-2.5 border-b px-3 py-2">
          <PersonAvatar name={(bot || "Bot").replace(/^@/, "")} className="size-7" />
          <div className="min-w-0">
            <p className="truncate text-sm font-medium">{bot || t("Firm's bot")}</p>
            <p className="text-[11px] text-muted-foreground">{t("bot")}</p>
          </div>
        </div>
        <div className="min-h-48 bg-muted/50 p-3">
          <div className="max-w-[92%] rounded-lg border bg-card px-3 py-2 shadow-none">
            <p className="font-khmer text-sm leading-relaxed whitespace-pre-line">{r.text}</p>
            <p className="mt-1 text-right text-[11px] text-muted-foreground tabular-nums">{format(parseISO(time), "HH:mm")}</p>
          </div>
        </div>
      </div>
      <figcaption className="text-center text-xs text-muted-foreground">
        {t("What {name} sees", { name: r.toName })}
        {r.handle ? <span className="font-mono"> · {r.handle}</span> : null}
      </figcaption>
    </figure>
  );
}
