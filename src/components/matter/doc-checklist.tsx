"use client";

import { useMemo, useRef, useState } from "react";
import { differenceInCalendarDays, parseISO } from "date-fns";
import {
  BellRing,
  Check,
  ClipboardList,
  Copy,
  ExternalLink,
  FileText,
  FileUp,
  ListPlus,
  Mail,
  MoreHorizontal,
  Paperclip,
  Pencil,
  Plus,
  Send,
  Trash2,
} from "lucide-react";
import { toast } from "sonner";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Checkbox } from "@/components/ui/checkbox";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { Input } from "@/components/ui/input";
import { Progress } from "@/components/ui/progress";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Switch } from "@/components/ui/switch";
import { Textarea } from "@/components/ui/textarea";
import { EmptyState, Field } from "@/components/common";
import {
  DOC_FORMS,
  DOC_FROM,
  FORM_LABEL,
  FROM_LABEL,
  buildRequestMessage,
  docCategoryFor,
  hasItem,
  isLate,
  isOpen,
  presetFor,
  requestSubject,
  type DocForm,
  type DocFrom,
  type PresetItem,
} from "@/lib/doc-checklists";
import { fileSize, fmtDate, todayISO, uid } from "@/lib/format";
import { useLang, useT } from "@/lib/i18n";
import { useDB } from "@/lib/store";
import type { DocFile, DocRequest, DocRequestStatus } from "@/lib/types";
import { cn } from "@/lib/utils";

type T = ReturnType<typeof useT>;
type Parent = "case" | "contract";

const STATUSES: DocRequestStatus[] = ["Needed", "Requested", "Received", "Not needed"];

const STATUS_VARIANT: Record<DocRequestStatus, React.ComponentProps<typeof Badge>["variant"]> = {
  Needed: "outline",
  Requested: "info",
  Received: "success",
  "Not needed": "secondary",
};

/** "Asked today", "Asked 3 days ago" in the interface language. */
function askedLabel(t: T, iso?: string) {
  if (!iso) return "";
  const n = differenceInCalendarDays(new Date(), parseISO(iso));
  if (n <= 0) return t("Asked today");
  if (n === 1) return t("Asked yesterday");
  return t("Asked {n} days ago", { n });
}

function openExternal(url: string) {
  const w = window.open(url, "_blank", "noopener,noreferrer");
  return !!w;
}

async function copyText(text: string) {
  try {
    await navigator.clipboard.writeText(text);
    return true;
  } catch {
    // Clipboard can be blocked inside previews; the request is still recorded.
    return false;
  }
}

/** The "Documents needed" checklist at the top of a case's or contract's Documents tab. */
export function DocChecklist({ parentType, parentId }: { parentType: Parent; parentId: string }) {
  const t = useT();
  const { lang } = useLang();
  const { db, can, patch, upsert, remove, log, me, legalCase, contract } = useDB();
  const matter = parentType === "case" ? legalCase(parentId) : contract(parentId);
  const link = `${parentType}-${parentId}`;
  const canEdit = can("matters.edit");

  const items = useMemo(
    () => db.docRequests.filter((r) => r.parentType === parentType && r.parentId === parentId),
    [db.docRequests, parentId, parentType],
  );
  const docs = useMemo(
    () => db.docs.filter((d) => d.parentType === parentType && d.parentId === parentId),
    [db.docs, parentId, parentType],
  );
  const preset = presetFor(parentType, matter?.type);

  const [send, setSend] = useState<{ reminder: boolean; ids: string[]; n: number } | null>(null);
  const [editing, setEditing] = useState<DocRequest | "new" | null>(null);
  const [receiving, setReceiving] = useState<DocRequest | null>(null);
  const [presetOpen, setPresetOpen] = useState(false);
  const [preview, setPreview] = useState<DocFile | null>(null);
  const sendSeq = useRef(0);

  if (!matter) return null;
  if (items.length === 0 && !canEdit) return null;

  const counted = items.filter((r) => r.status !== "Not needed");
  const received = counted.filter((r) => r.status === "Received").length;
  const open = items.filter(isOpen);
  const late = items.filter(isLate);
  const pct = counted.length ? Math.round((received / counted.length) * 100) : 0;

  const addPreset = (list: PresetItem[], dueDate?: string) => {
    if (!list.length) return;
    let n = 0;
    list.forEach((p) => {
      const ok = upsert("docRequests", {
        id: uid("dr"),
        parentType,
        parentId,
        label: p.label,
        labelKh: p.labelKh,
        from: p.from,
        form: p.form,
        required: p.required,
        status: "Needed",
        dueDate: dueDate || undefined,
        createdAt: todayISO(),
        createdBy: me.id,
      });
      if (ok) n++;
    });
    if (!n) return;
    log(`${n} document${n > 1 ? "s" : ""} added to the checklist for ${matter.ref}`, "document", link);
    toast.success(n === 1 ? t("1 document added to the checklist") : t("{n} documents added to the checklist", { n }));
  };

  const markReceived = (r: DocRequest, opts?: { docId?: string; date?: string }) => {
    const before = { status: r.status, receivedAt: r.receivedAt, docId: r.docId };
    const ok = patch("docRequests", r.id, {
      status: "Received",
      receivedAt: opts?.date || todayISO(),
      docId: opts?.docId ?? r.docId,
    });
    if (!ok) return;
    log(`Document received for ${matter.ref}: ${r.label}`, "document", link);
    toast.success(t("Marked {name} as received", { name: lang === "km" ? r.labelKh || r.label : r.label }), {
      action: { label: t("Undo"), onClick: () => patch("docRequests", r.id, before) },
    });
  };

  const markRequested = (r: DocRequest) => {
    if (patch("docRequests", r.id, { status: "Requested", requestedAt: r.requestedAt ?? todayISO(), lastAskedAt: todayISO() }))
      toast.success(t("Marked as requested"));
  };

  const setStatus = (r: DocRequest, status: DocRequestStatus) => {
    const before = { status: r.status };
    if (patch("docRequests", r.id, { status }))
      toast(t("Marked as {status}", { status: t(status).toLowerCase() }), {
        action: { label: t("Undo"), onClick: () => patch("docRequests", r.id, before) },
      });
  };

  const del = (r: DocRequest) => {
    if (remove("docRequests", r.id))
      toast(t("{name} removed from the checklist", { name: lang === "km" ? r.labelKh || r.label : r.label }), {
        action: { label: t("Undo"), onClick: () => upsert("docRequests", r) },
      });
  };

  const openSend = (reminder: boolean, ids?: string[]) => {
    sendSeq.current += 1;
    const pool = reminder ? items.filter((r) => r.status === "Requested") : open;
    // By default ask for what the client brings or obtains; the other side's papers and the firm's own drafts stay unticked.
    const chosen = ids ?? pool.filter((r) => r.from !== "Firm" && r.from !== "Other side").map((r) => r.id);
    setSend({ reminder, ids: chosen.length ? chosen : pool.map((r) => r.id), n: sendSeq.current });
  };

  const missingRequired = preset.filter((p) => p.required && !hasItem(items, p));

  return (
    <Card>
      <CardHeader>
        <CardTitle>{t("Documents needed")}</CardTitle>
        <CardDescription>
          {counted.length > 0
            ? t("{received} of {total} received", { received, total: counted.length })
            : t("Papers this matter needs from the client and others")}
          {late.length > 0 && (
            <span className="font-medium text-destructive">
              {" · "}
              {late.length === 1 ? t("1 request is late") : t("{n} requests are late", { n: late.length })}
            </span>
          )}
        </CardDescription>
      </CardHeader>
      <CardContent className="grid gap-4">
        {items.length === 0 ? (
          <EmptyState
            icon={ClipboardList}
            title="No document checklist yet"
            description="List the papers this matter needs, like ID cards, land titles or the family book, and tick them off as they come in."
            action={
              <div className="flex flex-col items-stretch gap-2 sm:flex-row sm:items-center">
                {missingRequired.length > 0 && (
                  <Button onClick={() => addPreset(missingRequired)}>
                    <ListPlus />{" "}
                    {t("Add the {n} usual documents for {type}", { n: missingRequired.length, type: t(matter.type).toLowerCase() })}
                  </Button>
                )}
                {preset.length > 0 && (
                  <Button variant="outline" onClick={() => setPresetOpen(true)}>
                    {t("Choose from the list")}
                  </Button>
                )}
                <Button variant={preset.length ? "ghost" : "default"} onClick={() => setEditing("new")}>
                  <Plus /> {t("Add your own item")}
                </Button>
              </div>
            }
          />
        ) : (
          <>
            {counted.length > 0 && (
              <Progress
                value={pct}
                className="h-1.5"
                indicatorClassName={pct === 100 ? "bg-success" : undefined}
                aria-label={t("{received} of {total} received", { received, total: counted.length })}
              />
            )}
            {canEdit && (
              <div className="flex flex-wrap gap-2">
                {open.length > 0 && (
                  <Button className="h-10 flex-1 sm:h-9 sm:flex-none" onClick={() => openSend(false)}>
                    <Send /> {t("Send list to client")}
                  </Button>
                )}
                <Button variant="outline" className="h-10 flex-1 sm:h-9 sm:flex-none" onClick={() => setPresetOpen(true)}>
                  <ListPlus /> {preset.length ? t("Add from list") : t("Add item")}
                </Button>
              </div>
            )}
            <ul className="divide-y border-t">
              {items.map((r) => (
                <Row
                  key={r.id}
                  r={r}
                  doc={r.docId ? db.docs.find((d) => d.id === r.docId) : undefined}
                  canEdit={canEdit}
                  onReceived={() => markReceived(r)}
                  onReceivedWithFile={() => setReceiving(r)}
                  onRequested={() => markRequested(r)}
                  onStatus={(s) => setStatus(r, s)}
                  onRemind={() => openSend(true, [r.id])}
                  onEdit={() => setEditing(r)}
                  onDelete={() => del(r)}
                  onPreview={setPreview}
                />
              ))}
            </ul>
          </>
        )}
      </CardContent>

      {send && (
        <SendDialog
          key={send.n}
          parentType={parentType}
          parentId={parentId}
          pool={send.reminder ? items.filter((r) => r.status === "Requested") : open}
          initial={send.ids}
          reminder={send.reminder}
          onClose={() => setSend(null)}
        />
      )}
      {editing && (
        <ItemDialog
          key={editing === "new" ? "new" : editing.id}
          parentType={parentType}
          parentId={parentId}
          item={editing === "new" ? undefined : editing}
          onClose={() => setEditing(null)}
        />
      )}
      {receiving && (
        <ReceiveDialog key={receiving.id} r={receiving} docs={docs} parentType={parentType} parentId={parentId} onSave={markReceived} onClose={() => setReceiving(null)} />
      )}
      {presetOpen && (
        <PresetDialog
          preset={preset}
          items={items}
          typeLabel={t(matter.type)}
          onAdd={(list, due) => {
            addPreset(list, due);
            setPresetOpen(false);
          }}
          onOwn={() => {
            setPresetOpen(false);
            setEditing("new");
          }}
          onClose={() => setPresetOpen(false)}
        />
      )}
      <DocPreview doc={preview} onClose={() => setPreview(null)} />
    </Card>
  );
}

/* ---------- One row ---------- */

function Row({
  r,
  doc,
  canEdit,
  onReceived,
  onReceivedWithFile,
  onRequested,
  onStatus,
  onRemind,
  onEdit,
  onDelete,
  onPreview,
}: {
  r: DocRequest;
  doc?: DocFile;
  canEdit: boolean;
  onReceived: () => void;
  onReceivedWithFile: () => void;
  onRequested: () => void;
  onStatus: (s: DocRequestStatus) => void;
  onRemind: () => void;
  onEdit: () => void;
  onDelete: () => void;
  onPreview: (d: DocFile) => void;
}) {
  const t = useT();
  const { lang } = useLang();
  const primary = lang === "km" ? r.labelKh || r.label : r.label;
  const secondary = lang === "km" ? (r.labelKh ? r.label : "") : r.labelKh;
  const late = isLate(r);
  const openItem = isOpen(r);
  const dueLate = openItem && !!r.dueDate && r.dueDate < todayISO();
  const meta = [r.from ? t(FROM_LABEL[r.from]) : "", r.form ? t(FORM_LABEL[r.form]) : "", r.required ? "" : t("Optional")].filter(Boolean);

  return (
    <li className={cn("flex flex-col gap-2.5 py-3 sm:flex-row sm:items-start sm:gap-4", r.status === "Not needed" && "opacity-70")}>
      <div className="min-w-0 flex-1">
        <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
          <p className={cn("font-medium break-words", lang === "km" && r.labelKh && "font-khmer", r.status === "Not needed" && "line-through")}>{primary}</p>
          <Badge variant={late ? "warning" : STATUS_VARIANT[r.status]}>{t(r.status)}</Badge>
        </div>
        {secondary && <p className={cn("text-sm break-words text-muted-foreground", lang !== "km" && "font-khmer")}>{secondary}</p>}
        <p className="mt-1 flex flex-wrap gap-x-2 gap-y-0.5 text-xs text-muted-foreground">
          {meta.map((m, i) => (
            <span key={i}>
              {i > 0 && <span aria-hidden className="mr-2">·</span>}
              {m}
            </span>
          ))}
          {r.dueDate && r.status !== "Received" && r.status !== "Not needed" && (
            <span className={cn(dueLate && "font-medium text-destructive")}>
              {meta.length > 0 && <span aria-hidden className="mr-2 font-normal text-muted-foreground">·</span>}
              {t("Due {date}", { date: fmtDate(r.dueDate, "d MMM") })}
            </span>
          )}
        </p>
        {r.status === "Requested" && (r.lastAskedAt || r.requestedAt) && (
          <p className={cn("mt-0.5 text-xs", late && !dueLate ? "font-medium text-destructive" : "text-muted-foreground")}>
            {askedLabel(t, r.lastAskedAt ?? r.requestedAt)}
            {r.requestedAt && r.lastAskedAt && r.lastAskedAt !== r.requestedAt && ` · ${t("first asked {date}", { date: fmtDate(r.requestedAt, "d MMM") })}`}
          </p>
        )}
        {r.status === "Received" && (
          <p className="mt-0.5 flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-muted-foreground">
            {r.receivedAt && <span>{t("Received {date}", { date: fmtDate(r.receivedAt) })}</span>}
            {doc ? (
              <button
                type="button"
                onClick={() => onPreview(doc)}
                className="inline-flex max-w-full cursor-pointer items-center gap-1 text-primary hover:underline"
                title={doc.name}
              >
                <FileText className="size-3.5 shrink-0" />
                <span className="truncate">{doc.name}</span>
              </button>
            ) : (
              canEdit && (
                <button type="button" onClick={onReceivedWithFile} className="inline-flex cursor-pointer items-center gap-1 text-primary hover:underline">
                  <Paperclip className="size-3.5" /> {t("Attach the file")}
                </button>
              )
            )}
          </p>
        )}
        {r.note && <p className="mt-1 text-sm break-words text-muted-foreground">{r.note}</p>}
      </div>

      {canEdit && (
        <div className="flex items-center gap-2 sm:shrink-0">
          {openItem && (
            <Button variant="outline" className="h-10 flex-1 sm:h-9 sm:flex-none" onClick={onReceived}>
              <Check /> {t("Received")}
            </Button>
          )}
          {late && (
            <Button variant="outline" className="h-10 flex-1 sm:h-9 sm:flex-none" onClick={onRemind}>
              <BellRing /> {t("Remind")}
            </Button>
          )}
          <DropdownMenu>
            <DropdownMenuTrigger asChild>
              <Button variant="ghost" size="icon" className="size-10 shrink-0 sm:size-9" aria-label={t("More actions for {name}", { name: r.label })}>
                <MoreHorizontal />
              </Button>
            </DropdownMenuTrigger>
            <DropdownMenuContent align="end">
              {openItem && (
                <DropdownMenuItem onSelect={onReceivedWithFile}>
                  <FileUp /> {t("Received, with the file")}
                </DropdownMenuItem>
              )}
              {r.status === "Received" && (
                <DropdownMenuItem onSelect={onReceivedWithFile}>
                  <Paperclip /> {doc ? t("Change the file") : t("Attach the file")}
                </DropdownMenuItem>
              )}
              {r.status === "Needed" && (
                <DropdownMenuItem onSelect={onRequested}>
                  <Send /> {t("Mark as requested")}
                </DropdownMenuItem>
              )}
              {r.status === "Requested" && !late && (
                <DropdownMenuItem onSelect={onRemind}>
                  <BellRing /> {t("Remind client")}
                </DropdownMenuItem>
              )}
              {r.status !== "Needed" && (
                <DropdownMenuItem onSelect={() => onStatus("Needed")}>
                  <ClipboardList /> {t("Mark as still needed")}
                </DropdownMenuItem>
              )}
              {r.status !== "Not needed" && (
                <DropdownMenuItem onSelect={() => onStatus("Not needed")}>
                  <Check /> {t("Mark as not needed")}
                </DropdownMenuItem>
              )}
              <DropdownMenuSeparator />
              <DropdownMenuItem onSelect={onEdit}>
                <Pencil /> {t("Edit")}
              </DropdownMenuItem>
              <DropdownMenuItem onSelect={onDelete} className="text-destructive focus:text-destructive">
                <Trash2 /> {t("Delete")}
              </DropdownMenuItem>
            </DropdownMenuContent>
          </DropdownMenu>
        </div>
      )}
    </li>
  );
}

/* ---------- Send list / reminder ---------- */

function SendDialog({
  parentType,
  parentId,
  pool,
  initial,
  reminder,
  onClose,
}: {
  parentType: Parent;
  parentId: string;
  pool: DocRequest[];
  initial: string[];
  reminder: boolean;
  onClose: () => void;
}) {
  const t = useT();
  const { lang } = useLang();
  const { db, me, patch, log, client, legalCase, contract } = useDB();
  const matter = parentType === "case" ? legalCase(parentId) : contract(parentId);
  const c = client(matter?.clientId);
  const [ids, setIds] = useState<string[]>(initial);
  const [email, setEmail] = useState(c?.email ?? "");
  const selected = pool.filter((r) => ids.includes(r.id));
  const key = `${reminder}-${ids.join(",")}`;
  const generated = buildRequestMessage({
    items: selected,
    firm: db.firm,
    sender: me,
    client: c,
    matterRef: matter?.ref ?? "",
    matterTitle: matter?.title ?? "",
    reminder,
    kind: parentType,
  });
  const [edit, setEdit] = useState<{ key: string; text: string } | null>(null);
  const text = edit?.key === key ? edit.text : generated;
  const tg = c?.telegram?.trim();
  const tgUser = tg && /^@\w{4,}$/.test(tg) ? tg.slice(1) : "";

  if (!matter) return null;

  const record = (via: string) => {
    const today = todayISO();
    selected.forEach((r) =>
      patch("docRequests", r.id, { status: "Requested", requestedAt: r.requestedAt ?? today, lastAskedAt: today }),
    );
    log(
      `${reminder ? "Reminder" : "Document list"} sent to ${c?.name ?? "the client"} by ${via} for ${matter.ref} (${selected.length} item${selected.length === 1 ? "" : "s"})`,
      "document",
      `${parentType}-${parentId}`,
    );
  };

  const sendBy = async (channel: "Telegram" | "Email" | "Copy") => {
    if (!selected.length) {
      toast.error(t("Tick at least one document"));
      return;
    }
    if (channel === "Email" && !/^\S+@\S+\.\S+$/.test(email.trim())) {
      toast.error(t("Enter the client's email address"));
      return;
    }
    let done = "";
    if (channel === "Copy") {
      await copyText(text);
      done = t("Message copied. Paste it into any app.");
    } else if (channel === "Telegram") {
      if (tgUser) {
        await copyText(text);
        openExternal(`https://t.me/${tgUser}`);
        done = t("Message copied. Paste it in the chat with @{name} and press send.", { name: tgUser });
      } else {
        const opened = openExternal(`https://t.me/share/url?url=&text=${encodeURIComponent(text)}`);
        done = opened ? t("Opened {channel}.", { channel: "Telegram" }) : t("Ready in {channel}.", { channel: "Telegram" });
      }
    } else {
      const url = `mailto:${encodeURIComponent(email.trim())}?subject=${encodeURIComponent(requestSubject(matter.ref, reminder))}&body=${encodeURIComponent(text)}`;
      done = openExternal(url) ? t("Opened your email app.") : t("Ready in {channel}.", { channel: t("Email") });
    }
    record(channel === "Copy" ? "copied message" : channel);
    toast.success(`${done} ${selected.length === 1 ? t("1 document marked as requested.") : t("{n} documents marked as requested.", { n: selected.length })}`);
    onClose();
  };

  const toggle = (id: string, v: boolean) => setIds((cur) => (v ? [...cur, id] : cur.filter((x) => x !== id)));

  return (
    <Dialog open onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="sm:max-w-xl">
        <DialogHeader>
          <DialogTitle>{reminder ? t("Remind {name}", { name: c?.name ?? t("the client") }) : t("Send list to {name}", { name: c?.name ?? t("the client") })}</DialogTitle>
          <DialogDescription>
            {t("The message is in Khmer, then English. Sending marks the ticked documents as requested.")}
          </DialogDescription>
        </DialogHeader>

        <div className="grid gap-4">
          {c ? (
            <dl className="grid gap-x-4 gap-y-1 rounded-md bg-muted/50 px-3 py-2 text-sm sm:grid-cols-2">
              <div className="flex gap-2">
                <dt className="text-muted-foreground">{t("Phone")}</dt>
                <dd className="tabular-nums">{c.phone || "—"}</dd>
              </div>
              <div className="flex min-w-0 gap-2">
                <dt className="text-muted-foreground">Telegram</dt>
                <dd className="truncate">{tg || "—"}</dd>
              </div>
            </dl>
          ) : (
            <p className="text-sm text-muted-foreground">{t("This matter has no client linked. Pick the chat or address yourself when the app opens.")}</p>
          )}

          <fieldset className="grid gap-1">
            <legend className="mb-1.5 text-[13px] font-medium">{t("Documents to ask for")}</legend>
            {pool.map((r) => (
              <label key={r.id} className="flex min-h-10 cursor-pointer items-center gap-3 rounded-md px-1 py-1.5 hover:bg-accent/50">
                <Checkbox checked={ids.includes(r.id)} onCheckedChange={(v) => toggle(r.id, !!v)} />
                <span className="min-w-0 flex-1 text-sm">
                  <span className={cn("block break-words", lang === "km" && r.labelKh && "font-khmer")}>{lang === "km" ? r.labelKh || r.label : r.label}</span>
                  <span className="block text-xs text-muted-foreground">
                    {[r.from ? t(FROM_LABEL[r.from]) : "", r.form ? t(FORM_LABEL[r.form]) : "", r.dueDate ? t("Due {date}", { date: fmtDate(r.dueDate, "d MMM") }) : ""]
                      .filter(Boolean)
                      .join(" · ")}
                  </span>
                </span>
              </label>
            ))}
          </fieldset>

          <Field label={t("Message")} htmlFor="dc-msg">
            <Textarea id="dc-msg" rows={9} value={text} onChange={(e) => setEdit({ key, text: e.target.value })} className="font-khmer text-sm leading-7" />
          </Field>

          <Field label={t("Client's email")} htmlFor="dc-email" hint={t("Used only when you send by email.")}>
            <Input id="dc-email" type="email" inputMode="email" value={email} onChange={(e) => setEmail(e.target.value)} placeholder="name@example.com" />
          </Field>
          {tgUser && <p className="text-xs text-muted-foreground">{t("Telegram: the message is copied and the chat with @{name} opens. Paste it and press send.", { name: tgUser })}</p>}
        </div>

        <DialogFooter className="gap-2 sm:flex-wrap">
          <Button variant="outline" onClick={onClose} className="h-10 sm:h-9">
            {t("Cancel")}
          </Button>
          <Button variant="outline" className="h-10 sm:h-9" onClick={() => void sendBy("Copy")}>
            <Copy /> {t("Copy text")}
          </Button>
          <Button variant="outline" className="h-10 sm:h-9" onClick={() => void sendBy("Email")}>
            <Mail /> {t("Email")}
          </Button>
          <Button className="h-10 bg-[#229ED9] text-white hover:bg-[#1c8cc2] sm:h-9" onClick={() => void sendBy("Telegram")}>
            <Send /> Telegram
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

/* ---------- Add or edit an item ---------- */

function ItemDialog({ parentType, parentId, item, onClose }: { parentType: Parent; parentId: string; item?: DocRequest; onClose: () => void }) {
  const t = useT();
  const { upsert, patch, me, log } = useDB();
  const [f, setF] = useState({
    label: item?.label ?? "",
    labelKh: item?.labelKh ?? "",
    from: (item?.from ?? "Client") as DocFrom,
    form: (item?.form ?? "Copy") as DocForm,
    required: item?.required ?? true,
    status: (item?.status ?? "Needed") as DocRequestStatus,
    dueDate: item?.dueDate ?? "",
    note: item?.note ?? "",
  });
  const set = (p: Partial<typeof f>) => setF((cur) => ({ ...cur, ...p }));

  const save = () => {
    if (!f.label.trim() && !f.labelKh.trim()) {
      toast.error(t("Enter the document's name"));
      return;
    }
    const today = todayISO();
    const fields = {
      label: f.label.trim() || f.labelKh.trim(),
      labelKh: f.labelKh.trim() || undefined,
      from: f.from,
      form: f.form,
      required: f.required,
      status: f.status,
      dueDate: f.dueDate || undefined,
      note: f.note.trim() || undefined,
      requestedAt: f.status === "Requested" ? (item?.requestedAt ?? today) : item?.requestedAt,
      lastAskedAt: f.status === "Requested" ? (item?.lastAskedAt ?? today) : item?.lastAskedAt,
      receivedAt: f.status === "Received" ? (item?.receivedAt ?? today) : item?.receivedAt,
    };
    if (item) {
      if (!patch("docRequests", item.id, fields)) return;
      toast.success(t("Saved"));
    } else {
      if (!upsert("docRequests", { id: uid("dr"), parentType, parentId, createdAt: today, createdBy: me.id, ...fields })) return;
      log(`Document added to the checklist: ${fields.label}`, "document", `${parentType}-${parentId}`);
      toast.success(t("Document added to the checklist"));
    }
    onClose();
  };

  return (
    <Dialog open onOpenChange={(o) => !o && onClose()}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>{item ? t("Edit document") : t("Add your own item")}</DialogTitle>
          <DialogDescription>{t("A paper this matter needs. The client sees the name in the message you send.")}</DialogDescription>
        </DialogHeader>
        <form
          id="dc-item"
          onSubmit={(e) => {
            e.preventDefault();
            save();
          }}
          className="grid gap-4"
        >
          <Field label={t("Name in English")} htmlFor="dc-label">
            <Input id="dc-label" value={f.label} onChange={(e) => set({ label: e.target.value })} placeholder={t("e.g. {example}", { example: "Bank statement" })} />
          </Field>
          <Field label={t("Name in Khmer")} htmlFor="dc-label-kh">
            <Input id="dc-label-kh" value={f.labelKh} onChange={(e) => set({ labelKh: e.target.value })} className="font-khmer" placeholder="ឧ. របាយការណ៍គណនីធនាគារ" />
          </Field>
          <div className="grid gap-4 sm:grid-cols-2">
            <Field label={t("Who provides it")}>
              <Select value={f.from} onValueChange={(v) => set({ from: v as DocFrom })}>
                <SelectTrigger className="w-full" aria-label={t("Who provides it")}>
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {DOC_FROM.map((x) => (
                    <SelectItem key={x} value={x}>
                      {t(FROM_LABEL[x])}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </Field>
            <Field label={t("Form")}>
              <Select value={f.form} onValueChange={(v) => set({ form: v as DocForm })}>
                <SelectTrigger className="w-full" aria-label={t("Form")}>
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {DOC_FORMS.map((x) => (
                    <SelectItem key={x} value={x}>
                      {t(FORM_LABEL[x])}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </Field>
            <Field label={t("Status")}>
              <Select value={f.status} onValueChange={(v) => set({ status: v as DocRequestStatus })}>
                <SelectTrigger className="w-full" aria-label={t("Status")}>
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {STATUSES.map((x) => (
                    <SelectItem key={x} value={x}>
                      {t(x)}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </Field>
            <Field label={t("Due date")} htmlFor="dc-due">
              <Input id="dc-due" type="date" value={f.dueDate} onChange={(e) => set({ dueDate: e.target.value })} />
            </Field>
          </div>
          <label className="flex items-center justify-between gap-3 text-sm">
            <span>
              {t("Required")}
              <span className="block text-xs text-muted-foreground">{t("Turn off for papers that help but are not essential.")}</span>
            </span>
            <Switch checked={f.required} onCheckedChange={(v) => set({ required: v })} aria-label={t("Required")} />
          </label>
          <Field label={t("Note")} htmlFor="dc-note">
            <Textarea id="dc-note" rows={2} value={f.note} onChange={(e) => set({ note: e.target.value })} />
          </Field>
        </form>
        <DialogFooter>
          <Button variant="outline" onClick={onClose}>
            {t("Cancel")}
          </Button>
          <Button type="submit" form="dc-item">
            {item ? t("Save") : t("Add")}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

/* ---------- Mark received with a file ---------- */

const NONE = "__none";

function ReceiveDialog({
  r,
  docs,
  parentType,
  parentId,
  onSave,
  onClose,
}: {
  r: DocRequest;
  docs: DocFile[];
  parentType: Parent;
  parentId: string;
  onSave: (r: DocRequest, opts: { docId?: string; date?: string }) => void;
  onClose: () => void;
}) {
  const t = useT();
  const { lang } = useLang();
  const { upsert, me, log } = useDB();
  const [docId, setDocId] = useState(r.docId ?? NONE);
  const [date, setDate] = useState(r.receivedAt ?? todayISO());
  const input = useRef<HTMLInputElement>(null);
  const sorted = [...docs].sort((a, b) => b.uploadedAt.localeCompare(a.uploadedAt));
  const name = lang === "km" ? r.labelKh || r.label : r.label;

  const upload = (files: FileList | null) => {
    const f = files?.[0];
    if (!f) return;
    const doc: DocFile = {
      id: uid("d"),
      parentType,
      parentId,
      name: f.name,
      size: f.size,
      mime: f.type || "application/octet-stream",
      url: URL.createObjectURL(f),
      category: docCategoryFor(r.label, parentType),
      uploadedAt: todayISO(),
      uploadedBy: me.id,
    };
    if (!upsert("docs", doc)) return;
    log(`1 document uploaded`, "document", `${parentType}-${parentId}`);
    setDocId(doc.id);
    toast.success(t("1 file added to {category}", { category: t(doc.category) }));
  };

  return (
    <Dialog open onOpenChange={(o) => !o && onClose()}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle className="pr-6 leading-snug">{t("{name} received", { name })}</DialogTitle>
          <DialogDescription>{t("Link the uploaded file, or upload it now. It also appears in the documents below.")}</DialogDescription>
        </DialogHeader>
        <div className="grid gap-4">
          <Field label={t("File")}>
            <Select value={docId} onValueChange={setDocId}>
              <SelectTrigger className="w-full" aria-label={t("File")}>
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value={NONE}>{t("No file yet")}</SelectItem>
                {sorted.map((d) => (
                  <SelectItem key={d.id} value={d.id}>
                    <span className="truncate">{d.name}</span>
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </Field>
          <Button variant="outline" className="h-10 sm:h-9" onClick={() => input.current?.click()}>
            <FileUp /> {t("Upload a file")}
          </Button>
          <input
            ref={input}
            type="file"
            className="hidden"
            accept="image/*,application/pdf,.doc,.docx"
            onChange={(e) => {
              upload(e.target.files);
              e.target.value = "";
            }}
          />
          <Field label={t("Date received")} htmlFor="dc-received">
            <Input id="dc-received" type="date" value={date} max={todayISO()} onChange={(e) => setDate(e.target.value)} />
          </Field>
        </div>
        <DialogFooter>
          <Button variant="outline" onClick={onClose}>
            {t("Cancel")}
          </Button>
          <Button
            onClick={() => {
              onSave(r, { docId: docId === NONE ? undefined : docId, date });
              onClose();
            }}
          >
            <Check /> {t("Mark received")}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

/* ---------- Add from the usual list ---------- */

function PresetDialog({
  preset,
  items,
  typeLabel,
  onAdd,
  onOwn,
  onClose,
}: {
  preset: PresetItem[];
  items: DocRequest[];
  typeLabel: string;
  onAdd: (list: PresetItem[], due?: string) => void;
  onOwn: () => void;
  onClose: () => void;
}) {
  const t = useT();
  const { lang } = useLang();
  const [picked, setPicked] = useState<string[]>(() => preset.filter((p) => p.required && !hasItem(items, p)).map((p) => p.key));
  const [due, setDue] = useState("");
  const chosen = preset.filter((p) => picked.includes(p.key) && !hasItem(items, p));

  return (
    <Dialog open onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="sm:max-w-lg">
        <DialogHeader>
          <DialogTitle>{t("Add from list")}</DialogTitle>
          <DialogDescription>
            {preset.length
              ? t("Papers usually needed for {type}. Check them against the matter before asking the client.", { type: typeLabel.toLowerCase() })
              : t("There is no usual list for this type yet. Add your own items.")}
          </DialogDescription>
        </DialogHeader>
        {preset.length > 0 && (
          <ul className="grid gap-0.5">
            {preset.map((p) => {
              const added = hasItem(items, p);
              const id = `dc-p-${p.key}`;
              return (
                <li key={p.key}>
                  <label htmlFor={id} className={cn("flex min-h-11 items-center gap-3 rounded-md px-1 py-1.5", added ? "cursor-default" : "cursor-pointer hover:bg-accent/50")}>
                    <Checkbox
                      id={id}
                      checked={added || picked.includes(p.key)}
                      disabled={added}
                      onCheckedChange={(v) => setPicked((cur) => (v ? [...cur, p.key] : cur.filter((k) => k !== p.key)))}
                    />
                    <span className="min-w-0 flex-1 text-sm">
                      <span className={cn("block break-words", lang === "km" && "font-khmer")}>{lang === "km" ? p.labelKh : p.label}</span>
                      <span className={cn("block text-xs text-muted-foreground", lang !== "km" && "font-khmer")}>{lang === "km" ? p.label : p.labelKh}</span>
                      <span className="block text-xs text-muted-foreground">
                        {[t(FROM_LABEL[p.from]), t(FORM_LABEL[p.form]), p.required ? "" : t("Optional")].filter(Boolean).join(" · ")}
                      </span>
                    </span>
                    {added && <span className="shrink-0 text-xs text-muted-foreground">{t("Added")}</span>}
                  </label>
                </li>
              );
            })}
          </ul>
        )}
        {preset.length > 0 && (
          <Field label={t("Due date for the new items")} htmlFor="dc-preset-due" hint={t("Optional. Shown to the client in the message.")}>
            <Input id="dc-preset-due" type="date" value={due} min={todayISO()} onChange={(e) => setDue(e.target.value)} />
          </Field>
        )}
        <DialogFooter className="gap-2">
          <Button variant="ghost" onClick={onOwn} className="sm:mr-auto">
            <Plus /> {t("Add your own item")}
          </Button>
          <Button variant="outline" onClick={onClose}>
            {t("Cancel")}
          </Button>
          {preset.length > 0 && (
            <Button disabled={!chosen.length} onClick={() => onAdd(chosen, due)}>
              {chosen.length === 1 ? t("Add 1 document") : t("Add {n} documents", { n: chosen.length })}
            </Button>
          )}
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

/* ---------- Quick look at the linked file ---------- */

function DocPreview({ doc, onClose }: { doc: DocFile | null; onClose: () => void }) {
  const t = useT();
  const { staff } = useDB();
  return (
    <Dialog open={!!doc} onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="sm:max-w-2xl">
        {doc && (
          <>
            <DialogHeader>
              <DialogTitle className="flex items-center gap-2 pr-6">
                <FileText className="size-5 shrink-0" />
                <span className="truncate">{doc.name}</span>
              </DialogTitle>
              <DialogDescription>
                {t(doc.category)} · {fileSize(doc.size)} ·{" "}
                {t("uploaded {date} by {name}", { date: fmtDate(doc.uploadedAt), name: staff(doc.uploadedBy)?.name ?? "—" })}
              </DialogDescription>
            </DialogHeader>
            {doc.url && doc.mime.startsWith("image/") ? (
              // eslint-disable-next-line @next/next/no-img-element
              <img src={doc.url} alt={doc.name} className="max-h-[60vh] w-full rounded-lg border object-contain" />
            ) : (
              <div className="flex aspect-[4/3] flex-col items-center justify-center gap-3 rounded-lg border bg-muted/40 p-4 text-center">
                <FileText className="size-12 text-muted-foreground" />
                <p className="max-w-xs text-sm text-muted-foreground">
                  {doc.url ? t("A full viewer for this file type comes with the real app.") : t("Sample file. In the real app the stored document opens here.")}
                </p>
                {doc.url && (
                  <Button variant="outline" asChild>
                    <a href={doc.url} target="_blank" rel="noreferrer">
                      <ExternalLink /> {t("Open file")}
                    </a>
                  </Button>
                )}
              </div>
            )}
          </>
        )}
      </DialogContent>
    </Dialog>
  );
}
