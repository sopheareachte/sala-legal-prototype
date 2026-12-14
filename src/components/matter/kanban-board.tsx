"use client";

import { useMemo, useState } from "react";
import {
  DndContext,
  DragOverlay,
  PointerSensor,
  KeyboardSensor,
  useDraggable,
  useDroppable,
  useSensor,
  useSensors,
  type DragEndEvent,
  type DragStartEvent,
} from "@dnd-kit/core";
import { CalendarClock, GripVertical, Plus } from "lucide-react";
import { toast } from "sonner";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { PersonAvatar, PriorityDot } from "@/components/common";
import { TASK_COLUMNS } from "@/lib/constants";
import { fmtDate, isOverdue, todayISO, uid } from "@/lib/format";
import { useT } from "@/lib/i18n";
import { useDB } from "@/lib/store";
import type { Task, TaskStatus } from "@/lib/types";
import { cn } from "@/lib/utils";

const COLUMN_TONE: Record<TaskStatus, string> = {
  todo: "bg-muted-foreground/50",
  in_progress: "bg-primary",
  review: "bg-warning",
  done: "bg-success",
};

/** Kanban board of tasks. Drag a card to move it between stages. */
export function KanbanBoard({ parentType, parentId }: { parentType?: "case" | "contract"; parentId?: string }) {
  const t = useT();
  const { db, patch, upsert, log, legalCase, contract } = useDB();
  const tasks = useMemo(
    () => db.tasks.filter((k) => !parentId || (k.parentType === parentType && k.parentId === parentId)),
    [db.tasks, parentId, parentType]
  );
  const [activeId, setActiveId] = useState<string | null>(null);
  const sensors = useSensors(useSensor(PointerSensor, { activationConstraint: { distance: 6 } }), useSensor(KeyboardSensor));

  const onDragStart = (e: DragStartEvent) => setActiveId(String(e.active.id));
  const onDragEnd = (e: DragEndEvent) => {
    setActiveId(null);
    const to = e.over?.id as TaskStatus | undefined;
    const task = tasks.find((k) => k.id === e.active.id);
    if (!to || !task || task.status === to) return;
    patch("tasks", task.id, { status: to });
    const label = TASK_COLUMNS.find((c) => c.id === to)?.title;
    log(`"${task.title}" moved to ${label}`, "task", parentId ? `${parentType}-${parentId}` : undefined);
    if (label) toast(t("Moved to {column}", { column: t(label) }));
  };

  const active = tasks.find((k) => k.id === activeId);
  const parentRef = (k: Task) => (k.parentType === "case" ? legalCase(k.parentId)?.ref : k.parentType === "contract" ? contract(k.parentId)?.ref : undefined);

  return (
    <DndContext sensors={sensors} onDragStart={onDragStart} onDragEnd={onDragEnd} onDragCancel={() => setActiveId(null)}>
      <div className="-mx-1 flex snap-x gap-3 overflow-x-auto px-1 pb-2">
        {TASK_COLUMNS.map((col) => (
          <Column
            key={col.id}
            id={col.id}
            title={t(col.title)}
            tasks={tasks.filter((k) => k.status === col.id)}
            parentRef={!parentId ? parentRef : undefined}
            onAdd={(title) => {
              upsert("tasks", {
                id: uid("t"),
                parentType,
                parentId,
                title,
                status: col.id,
                due: todayISO(),
                assigneeId: db.staff[0]?.id,
                priority: "Medium",
                createdAt: todayISO(),
              });
            }}
          />
        ))}
      </div>
      <DragOverlay dropAnimation={{ duration: 180 }}>{active ? <Card task={active} dragging /> : null}</DragOverlay>
    </DndContext>
  );
}

function Column({
  id,
  title,
  tasks,
  onAdd,
  parentRef,
}: {
  id: TaskStatus;
  title: string;
  tasks: Task[];
  onAdd: (title: string) => void;
  parentRef?: (t: Task) => string | undefined;
}) {
  const t = useT();
  const { setNodeRef, isOver } = useDroppable({ id });
  const [adding, setAdding] = useState(false);
  const [text, setText] = useState("");
  return (
    <div
      ref={setNodeRef}
      className={cn(
        "flex w-72 shrink-0 snap-start flex-col rounded-lg border bg-muted/40 p-2 transition-colors",
        isOver && "border-primary/50 bg-primary/5"
      )}
    >
      <div className="flex items-center justify-between px-1.5 py-1">
        <div className="flex min-w-0 items-center gap-2 text-sm font-medium">
          <span className={cn("size-2 rounded-full", COLUMN_TONE[id])} />
          {title}
          <Badge variant="secondary" className="h-5 px-1.5 text-[11px]">
            {tasks.length}
          </Badge>
        </div>
        <Button variant="ghost" size="icon-sm" onClick={() => setAdding(true)} aria-label={t("Add card to {column}", { column: title })}>
          <Plus />
        </Button>
      </div>
      <div className="flex min-h-24 flex-1 flex-col gap-2 p-1">
        {adding && (
          <form
            onSubmit={(e) => {
              e.preventDefault();
              if (text.trim()) onAdd(text.trim());
              setText("");
              setAdding(false);
            }}
          >
            <Input autoFocus value={text} onChange={(e) => setText(e.target.value)} onBlur={() => !text && setAdding(false)} placeholder={t("Card title, press Enter")} className="bg-background" />
          </form>
        )}
        {tasks.map((k) => (
          <DraggableCard key={k.id} task={k} parentRef={parentRef?.(k)} />
        ))}
        {tasks.length === 0 && !adding && <p className="py-6 text-center text-xs text-muted-foreground">{t("Drop cards here")}</p>}
      </div>
    </div>
  );
}

function DraggableCard({ task, parentRef }: { task: Task; parentRef?: string }) {
  const { attributes, listeners, setNodeRef, isDragging } = useDraggable({ id: task.id });
  return (
    <div ref={setNodeRef} {...listeners} {...attributes} className={cn("touch-none outline-none", isDragging && "opacity-30")}>
      <Card task={task} parentRef={parentRef} />
    </div>
  );
}

function Card({ task, dragging, parentRef }: { task: Task; dragging?: boolean; parentRef?: string }) {
  const t = useT();
  const { staff } = useDB();
  const who = staff(task.assigneeId);
  const late = task.status !== "done" && isOverdue(task.due);
  return (
    <div
      className={cn(
        "group cursor-grab rounded-lg border bg-card p-3 text-sm transition-colors hover:border-foreground/25 active:cursor-grabbing",
        dragging && "shadow-md ring-1 ring-primary/40"
      )}
    >
      <div className="flex items-start gap-2">
        <p className={cn("flex-1 leading-snug", task.status === "done" && "text-muted-foreground line-through")}>{task.title}</p>
        <GripVertical className="size-4 shrink-0 text-muted-foreground/50" />
      </div>
      <div className="mt-3 flex items-center justify-between gap-2">
        <div className="flex flex-wrap items-center gap-2">
          <span className="inline-flex items-center gap-1.5 text-xs text-muted-foreground">
            <PriorityDot priority={task.priority} />
            {t(task.priority)}
          </span>
          {task.due && (
            <span className={cn("inline-flex items-center gap-1 text-xs text-muted-foreground", late && "text-destructive")}>
              <CalendarClock className="size-3.5" />
              {fmtDate(task.due, "d MMM")}
            </span>
          )}
          {parentRef && <span className="rounded bg-muted px-1.5 font-mono text-[11px] text-muted-foreground">{parentRef}</span>}
        </div>
        {who && <PersonAvatar name={who.name} photo={who.photo} className="size-6" />}
      </div>
    </div>
  );
}
