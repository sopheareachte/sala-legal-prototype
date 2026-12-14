"use client";

import { useMemo, useState } from "react";
import { AnimatePresence, motion } from "motion/react";
import { CalendarClock, ListTodo, Plus, Trash2 } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Input } from "@/components/ui/input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { EmptyState, PersonAvatar, PriorityDot } from "@/components/common";
import { PRIORITIES } from "@/lib/constants";
import { fmtDate, isOverdue, relDays, todayISO, uid } from "@/lib/format";
import { useDB } from "@/lib/store";
import type { Priority, Task } from "@/lib/types";
import { cn } from "@/lib/utils";

/** To-do list for a case or contract (or every task when no parent is given). */
export function TaskList({
  parentType,
  parentId,
  defaultAssignee,
  compact = false,
}: {
  parentType?: "case" | "contract";
  parentId?: string;
  defaultAssignee?: string;
  compact?: boolean;
}) {
  const { db, upsert, patch, remove, staff, log, legalCase, contract } = useDB();
  const tasks = useMemo(
    () =>
      db.tasks
        .filter((t) => !parentId || (t.parentType === parentType && t.parentId === parentId))
        .sort((a, b) => (a.due ?? "9999").localeCompare(b.due ?? "9999")),
    [db.tasks, parentId, parentType]
  );
  const open = tasks.filter((t) => t.status !== "done");
  const done = tasks.filter((t) => t.status === "done");

  const [title, setTitle] = useState("");
  const [due, setDue] = useState(todayISO());
  const [assignee, setAssignee] = useState(defaultAssignee ?? db.staff[0]?.id ?? "");
  const [priority, setPriority] = useState<Priority>("Medium");

  const add = () => {
    if (!title.trim()) return;
    const t: Task = {
      id: uid("t"),
      parentType,
      parentId,
      title: title.trim(),
      status: "todo",
      due,
      assigneeId: assignee,
      priority,
      createdAt: todayISO(),
    };
    upsert("tasks", t);
    log(`Task added: ${t.title}`, "task", parentId ? `${parentType}-${parentId}` : undefined);
    setTitle("");
    toast.success("Task added");
  };

  const parentLabel = (t: Task) =>
    t.parentType === "case" ? legalCase(t.parentId)?.ref : t.parentType === "contract" ? contract(t.parentId)?.ref : "Firm";

  const Row = ({ t }: { t: Task }) => {
    const who = staff(t.assigneeId);
    const late = t.status !== "done" && isOverdue(t.due);
    return (
      <motion.li
        layout
        initial={{ opacity: 0, y: 6 }}
        animate={{ opacity: 1, y: 0 }}
        exit={{ opacity: 0, height: 0 }}
        className="group flex items-start gap-3 rounded-lg border bg-card px-3 py-2.5"
      >
        <Checkbox
          className="mt-0.5"
          checked={t.status === "done"}
          onCheckedChange={(v) => patch("tasks", t.id, { status: v ? "done" : "todo" })}
          aria-label={`Mark ${t.title} done`}
        />
        <div className="min-w-0 flex-1">
          <p className={cn("text-sm leading-snug", t.status === "done" && "text-muted-foreground line-through")}>{t.title}</p>
          <div className="mt-1 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-muted-foreground">
            <PriorityDot priority={t.priority} withLabel />
            {t.due && (
              <span className={cn("inline-flex items-center gap-1", late && "font-medium text-destructive")}>
                <CalendarClock className="size-3" /> {fmtDate(t.due, "d MMM")} · {relDays(t.due)}
              </span>
            )}
            {!parentId && <span className="rounded bg-muted px-1.5 py-0.5 font-mono text-[11px]">{parentLabel(t)}</span>}
            {t.status === "in_progress" && <span className="text-primary">In progress</span>}
            {t.status === "review" && <span className="text-amber-600 dark:text-warning">In review</span>}
          </div>
        </div>
        {who && <PersonAvatar name={who.name} photo={who.photo} className="size-6" />}
        <Button
          variant="ghost"
          size="icon-sm"
          className="opacity-0 group-hover:opacity-100 focus-visible:opacity-100"
          onClick={() => remove("tasks", t.id)}
          aria-label="Delete task"
        >
          <Trash2 />
        </Button>
      </motion.li>
    );
  };

  return (
    <div className="grid gap-4">
      <form
        onSubmit={(e) => {
          e.preventDefault();
          add();
        }}
        className="grid gap-2 rounded-xl border bg-muted/40 p-3 sm:grid-cols-[1fr_auto_auto_auto_auto]"
      >
        <Input value={title} onChange={(e) => setTitle(e.target.value)} placeholder="Add a task, e.g. Request certified court record" className="bg-background" />
        <Input type="date" value={due} onChange={(e) => setDue(e.target.value)} className="bg-background sm:w-38" aria-label="Due date" />
        <Select value={assignee} onValueChange={setAssignee}>
          <SelectTrigger className="bg-background sm:w-40" aria-label="Assignee">
            <SelectValue placeholder="Assignee" />
          </SelectTrigger>
          <SelectContent>
            {db.staff.map((s) => (
              <SelectItem key={s.id} value={s.id}>
                {s.name}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
        <Select value={priority} onValueChange={(v) => setPriority(v as Priority)}>
          <SelectTrigger className="bg-background sm:w-28" aria-label="Priority">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            {PRIORITIES.map((p) => (
              <SelectItem key={p} value={p}>
                {p}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
        <Button type="submit">
          <Plus /> Add
        </Button>
      </form>

      {tasks.length === 0 ? (
        <EmptyState icon={ListTodo} title="No tasks yet" description="Add the first step above. Tasks also show on the board and the dashboard." />
      ) : (
        <div className="grid gap-5">
          <section>
            <h3 className="mb-2 text-xs font-medium text-muted-foreground">Open · {open.length}</h3>
            <ul className="grid gap-2">
              <AnimatePresence initial={false}>
                {open.map((t) => (
                  <Row key={t.id} t={t} />
                ))}
              </AnimatePresence>
            </ul>
          </section>
          {!compact && done.length > 0 && (
            <section>
              <h3 className="mb-2 text-xs font-medium text-muted-foreground">Done · {done.length}</h3>
              <ul className="grid gap-2">
                <AnimatePresence initial={false}>
                  {done.map((t) => (
                    <Row key={t.id} t={t} />
                  ))}
                </AnimatePresence>
              </ul>
            </section>
          )}
        </div>
      )}
    </div>
  );
}
