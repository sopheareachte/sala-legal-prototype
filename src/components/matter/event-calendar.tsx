"use client";

import { useMemo, useState } from "react";
import {
  addMonths,
  eachDayOfInterval,
  endOfMonth,
  endOfWeek,
  format,

  isSameMonth,
  isToday,
  parseISO,
  startOfMonth,
  startOfWeek,
  subMonths,
} from "date-fns";
import { Bell, Check, ChevronLeft, ChevronRight, Clock, MapPin, Plus, Trash2 } from "lucide-react";
import { toast } from "sonner";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Textarea } from "@/components/ui/textarea";
import { Field } from "@/components/common";
import { EVENT_KINDS } from "@/lib/constants";
import { fmtDate, fmtTime, relDays, todayISO, uid } from "@/lib/format";
import { useDB } from "@/lib/store";
import { RouteLink } from "@/lib/router";
import type { CalEvent, EventKind } from "@/lib/types";
import { cn } from "@/lib/utils";

export const EVENT_TONE: Record<EventKind, string> = {
  // Colour only where it changes what someone does: court dates and deadlines.
  Hearing: "bg-primary/10 text-primary border-primary/25",
  Meeting: "bg-muted text-foreground/80 border-border",
  Deadline: "bg-warning/20 text-warning-foreground border-warning/40",
  Reminder: "bg-muted text-foreground/80 border-border",
  Signing: "bg-muted text-foreground/80 border-border",
};

const REMINDERS: CalEvent["remind"][] = ["None", "1 hour before", "1 day before", "3 days before", "1 week before"];

/** Month calendar with hearings, meetings, deadlines and reminders. */
export function EventCalendar({
  parentType,
  parentId,
  showTasks = false,
}: {
  parentType?: "case" | "contract";
  parentId?: string;
  showTasks?: boolean;
}) {
  const { db, upsert, remove, log, legalCase, contract, can } = useDB();
  const canEdit = can("calendar.edit");
  const [month, setMonth] = useState(() => startOfMonth(new Date()));
  const [editing, setEditing] = useState<CalEvent | null>(null);

  const events = useMemo(
    () => db.events.filter((e) => !parentId || (e.parentType === parentType && e.parentId === parentId)),
    [db.events, parentId, parentType]
  );
  const tasks = useMemo(
    () => (showTasks ? db.tasks.filter((t) => t.due && t.status !== "done" && (!parentId || t.parentId === parentId)) : []),
    [db.tasks, showTasks, parentId]
  );
  const days = eachDayOfInterval({ start: startOfWeek(startOfMonth(month)), end: endOfWeek(endOfMonth(month)) });
  const upcoming = [...events].filter((e) => e.date >= todayISO()).sort((a, b) => (a.date + (a.time ?? "")).localeCompare(b.date + (b.time ?? ""))).slice(0, 8);

  const newEvent = (date = todayISO()): CalEvent => ({
    id: uid("e"),
    parentType,
    parentId,
    title: "",
    kind: "Meeting",
    date,
    time: "09:00",
    location: "",
    remind: "1 day before",
  });

  // People who can't open cases and contracts see the event without a link to the matter.
  const parentLink = (e: CalEvent) =>
    !can("matters.view")
      ? null
      : e.parentType === "case"
      ? { to: `case-${e.parentId}`, label: legalCase(e.parentId)?.ref }
      : e.parentType === "contract"
        ? { to: `contract-${e.parentId}`, label: contract(e.parentId)?.ref }
        : null;

  return (
    <div className="grid gap-4 xl:grid-cols-[1fr_300px]">
      <Card className="gap-3 py-4">
        <CardHeader className="flex flex-row items-center justify-between gap-2 px-4">
          <CardTitle className="text-base">{format(month, "MMMM yyyy")}</CardTitle>
          <div className="flex items-center gap-1">
            <Button variant="outline" size="icon-sm" onClick={() => setMonth((m) => subMonths(m, 1))} aria-label="Previous month">
              <ChevronLeft />
            </Button>
            <Button variant="outline" size="sm" onClick={() => setMonth(startOfMonth(new Date()))}>
              Today
            </Button>
            <Button variant="outline" size="icon-sm" onClick={() => setMonth((m) => addMonths(m, 1))} aria-label="Next month">
              <ChevronRight />
            </Button>
            <Button size="sm" className="ml-2" disabled={!canEdit} onClick={() => setEditing(newEvent())}>
              <Plus /> Event
            </Button>
          </div>
        </CardHeader>
        <CardContent className="px-2 sm:px-4">
          <div className="grid grid-cols-7 text-center text-xs text-muted-foreground">
            {["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"].map((d) => (
              <div key={d} className="py-2">
                {d}
              </div>
            ))}
          </div>
          <div className="grid grid-cols-7 overflow-hidden rounded-lg border bg-border gap-px">
            {days.map((day) => {
              const iso = format(day, "yyyy-MM-dd");
              const dayEvents = events.filter((e) => e.date === iso);
              const dayTasks = tasks.filter((t) => t.due === iso);
              return (
                <button
                  type="button"
                  key={iso}
                  onClick={() => setEditing(newEvent(iso))}
                  className={cn(
                    "group flex min-h-16 cursor-pointer flex-col gap-1 bg-card p-1 sm:p-1.5 text-left align-top transition-colors hover:bg-accent/60 sm:min-h-24",
                    !isSameMonth(day, month) && "bg-muted/40 text-muted-foreground"
                  )}
                >
                  <span
                    className={cn(
                      "flex size-6 items-center justify-center rounded-full text-xs",
                      isToday(day) && "bg-primary font-semibold text-primary-foreground"
                    )}
                  >
                    {format(day, "d")}
                  </span>
                  {dayEvents.length > 0 && (
                    <span className="flex flex-col gap-0.5 sm:hidden" aria-hidden>
                      {dayEvents.slice(0, 3).map((e) => (
                        <span key={e.id} className={cn("h-1.5 w-full rounded-full border", EVENT_TONE[e.kind])} />
                      ))}
                    </span>
                  )}
                  {dayEvents.slice(0, 3).map((e) => (
                    <span
                      key={e.id}
                      role="button"
                      tabIndex={0}
                      onClick={(ev) => {
                        ev.stopPropagation();
                        setEditing(e);
                      }}
                      className={cn("hidden truncate rounded border px-1 py-0.5 text-[11px] leading-tight font-medium sm:block", EVENT_TONE[e.kind])}
                    >
                      {e.time ? `${e.time} ` : ""}
                      {e.title}
                    </span>
                  ))}
                  {dayEvents.length > 3 && <span className="hidden text-[11px] text-muted-foreground sm:inline">+{dayEvents.length - 3} more</span>}
                  {dayTasks.length > 0 && (
                    <span className="mt-auto text-[11px] text-muted-foreground">
                      <span className="inline-flex items-center gap-0.5 sm:hidden">{dayTasks.length}<Check className="size-3" /></span>
                      <span className="hidden sm:inline">
                        {dayTasks.length} task{dayTasks.length > 1 ? "s" : ""} due
                      </span>
                    </span>
                  )}
                </button>
              );
            })}
          </div>
          <div className="mt-3 flex flex-wrap gap-2">
            {EVENT_KINDS.map((k) => (
              <span key={k} className={cn("rounded border px-1.5 py-0.5 text-[11px]", EVENT_TONE[k])}>
                {k}
              </span>
            ))}
          </div>
        </CardContent>
      </Card>

      <Card className="gap-3 py-4">
        <CardHeader className="px-4">
          <CardTitle className="text-base">Coming up</CardTitle>
        </CardHeader>
        <CardContent className="grid divide-y px-4">
          {upcoming.length === 0 && <p className="text-sm text-muted-foreground">Nothing scheduled. Click a day to add one.</p>}
          {upcoming.map((e) => {
            const link = !parentId ? parentLink(e) : null;
            return (
              <button
                type="button"
                key={e.id}
                onClick={() => setEditing(e)}
                className="-mx-2 flex cursor-pointer gap-3 rounded-md px-2 py-2.5 text-left transition-colors hover:bg-accent/60"
              >
                <div className="flex w-11 shrink-0 flex-col items-center rounded-md border py-1">
                  <span className="text-[10px] text-muted-foreground uppercase">{format(parseISO(e.date), "MMM")}</span>
                  <span className="text-lg leading-none font-semibold">{format(parseISO(e.date), "d")}</span>
                </div>
                <div className="min-w-0 flex-1">
                  <p className="truncate text-sm font-medium">{e.title}</p>
                  <p className="flex flex-wrap items-center gap-x-2 text-xs text-muted-foreground">
                    <span className={cn("rounded border px-1 text-[10px]", EVENT_TONE[e.kind])}>{e.kind}</span>
                    {e.time && (
                      <span className="inline-flex items-center gap-1">
                        <Clock className="size-3.5" />
                        {fmtTime(e.time)}
                      </span>
                    )}
                    <span>{relDays(e.date)}</span>
                    {link?.label && <span className="font-mono">{link.label}</span>}
                  </p>
                  {e.remind !== "None" && (
                    <p className="mt-0.5 inline-flex items-center gap-1 text-[11px] text-muted-foreground">
                      <Bell className="size-3.5" /> Reminder {e.remind}
                    </p>
                  )}
                </div>
              </button>
            );
          })}
        </CardContent>
      </Card>

      <EventDialog
        event={editing}
        onClose={() => setEditing(null)}
        isNew={!!editing && !events.some((e) => e.id === editing.id)}
        parentLink={editing && !parentId ? parentLink(editing) : null}
        onSave={(e) => {
          upsert("events", e);
          log(`${e.kind} scheduled: ${e.title} on ${fmtDate(e.date)}`, "case", e.parentId ? `${e.parentType}-${e.parentId}` : "calendar");
          toast.success(e.remind === "None" ? "Event saved" : `Event saved. Reminder set ${e.remind}.`);
          setEditing(null);
        }}
        onDelete={(id) => {
          remove("events", id);
          setEditing(null);
          toast("Event deleted");
        }}
      />
    </div>
  );
}

function EventDialog({
  event,
  isNew,
  onClose,
  onSave,
  onDelete,
  parentLink,
}: {
  event: CalEvent | null;
  isNew: boolean;
  onClose: () => void;
  onSave: (e: CalEvent) => void;
  onDelete: (id: string) => void;
  parentLink: { to: string; label?: string } | null;
}) {
  const [draft, setDraft] = useState<CalEvent | null>(event);
  const [lastId, setLastId] = useState<string | undefined>(event?.id);
  if (event?.id !== lastId) {
    setLastId(event?.id);
    setDraft(event);
  }
  if (!draft) return <Dialog open={false} />;
  const set = <K extends keyof CalEvent>(k: K, v: CalEvent[K]) => setDraft({ ...draft, [k]: v });
  return (
    <Dialog open={!!event} onOpenChange={(o) => !o && onClose()}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>{isNew ? "New event" : "Edit event"}</DialogTitle>
          <DialogDescription>
            Hearings, meetings, deadlines and reminders.
            {parentLink?.label && (
              <>
                {" "}
                Linked to{" "}
                <RouteLink to={parentLink.to} className="font-mono text-primary underline-offset-2 hover:underline" onClick={onClose}>
                  {parentLink.label}
                </RouteLink>
                .
              </>
            )}
          </DialogDescription>
        </DialogHeader>
        <form
          className="grid gap-4"
          onSubmit={(e) => {
            e.preventDefault();
            if (!draft.title.trim()) return toast.error("Give the event a title");
            onSave(draft);
          }}
        >
          <Field label="Title" htmlFor="ev-title">
            <Input id="ev-title" autoFocus value={draft.title} onChange={(e) => set("title", e.target.value)} placeholder="e.g. Hearing at Court of Appeal" />
          </Field>
          <div className="grid grid-cols-2 gap-4">
            <Field label="Type">
              <Select value={draft.kind} onValueChange={(v) => set("kind", v as EventKind)}>
                <SelectTrigger>
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {EVENT_KINDS.map((k) => (
                    <SelectItem key={k} value={k}>
                      {k}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </Field>
            <Field label="Reminder">
              <Select value={draft.remind} onValueChange={(v) => set("remind", v as CalEvent["remind"])}>
                <SelectTrigger>
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {REMINDERS.map((r) => (
                    <SelectItem key={r} value={r}>
                      {r}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </Field>
            <Field label="Date" htmlFor="ev-date">
              <Input id="ev-date" type="date" value={draft.date} onChange={(e) => set("date", e.target.value)} />
            </Field>
            <Field label="Time" htmlFor="ev-time">
              <Input id="ev-time" type="time" value={draft.time ?? ""} onChange={(e) => set("time", e.target.value)} />
            </Field>
          </div>
          <Field label="Location" htmlFor="ev-loc">
            <div className="relative">
              <MapPin className="absolute top-2.5 left-2.5 size-4 text-muted-foreground" />
              <Input id="ev-loc" className="pl-8" value={draft.location ?? ""} onChange={(e) => set("location", e.target.value)} placeholder="Court room, office, Zoom…" />
            </div>
          </Field>
          <Field label="Notes" htmlFor="ev-notes">
            <Textarea id="ev-notes" rows={2} value={draft.notes ?? ""} onChange={(e) => set("notes", e.target.value)} />
          </Field>
          {draft.remind !== "None" && (
            <Badge variant="info" className="w-fit">
              <Bell /> In the real app this sends a reminder {draft.remind} (in-app, email or Telegram)
            </Badge>
          )}
          <DialogFooter className="sm:justify-between">
            {!isNew ? (
              <Button type="button" variant="ghost" className="text-destructive" onClick={() => onDelete(draft.id)}>
                <Trash2 /> Delete
              </Button>
            ) : (
              <span />
            )}
            <div className="flex gap-2">
              <Button type="button" variant="outline" onClick={onClose}>
                Cancel
              </Button>
              <Button type="submit">Save event</Button>
            </div>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}

