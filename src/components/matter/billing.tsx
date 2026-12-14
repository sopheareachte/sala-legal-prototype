"use client";

import { useMemo, useState } from "react";
import { addDays, format } from "date-fns";
import {
  Banknote,
  BadgeCheck,
  Clock3,
  Undo2,
  FilePlus2,
  ListPlus,
  Printer,
  Receipt as ReceiptIcon,
  Send,
  Trash2,
  Plus,
} from "lucide-react";
import { toast } from "sonner";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Checkbox } from "@/components/ui/checkbox";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Switch } from "@/components/ui/switch";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { Textarea } from "@/components/ui/textarea";
import { EmptyState, Field, InvoiceStatusBadge } from "@/components/common";
import {
  fmtDate,
  fmtDateEn,
  invoiceTotals,
  khmerDate,
  khNum,
  money,
  todayISO,
  toUSD,
  uid,
} from "@/lib/format";
import { useT } from "@/lib/i18n";
import {
  PAYMENT_METHODS,
  balance,
  invoiceTotal,
  nextDue,
  paidAmount,
  paymentsOf,
  receiptFigures,
  roundMoney,
  scheduleParts,
  statusFor,
  withPayments,
} from "@/lib/payments";
import { awaitingApproval, useDB } from "@/lib/store";
import { needsApproval } from "@/lib/permissions";
import type { Currency, Invoice, InvoiceLang, LineItem, Payment, PaymentMethod, TimeEntry } from "@/lib/types";
import { cn } from "@/lib/utils";
import { A4Page } from "./a4-page";
import { ShareInvoiceBar } from "./share-invoice";

type T = ReturnType<typeof useT>;

/** What a preview dialog shows: the invoice, or the receipt for one payment (the last one when no payment is named). */
export type InvoicePreview = { inv: Invoice; mode: "invoice" | "receipt"; paymentId?: string };

/** The split in the firm's engagement letter. */
const ENGAGEMENT_SPLIT = [
  { label: "On signing", percent: 50 },
  { label: "Before the first hearing", percent: 50 },
];

/** Line items made from a time entry keep the entry's id in theirs, so saving and deleting can update the entry. */
const lineIdFor = (entryId: string) => `te_${entryId}`;

/** Billing tab for a case or contract: invoices, payments and receipts. */
export function BillingPanel({
  parentType,
  parentId,
  clientId,
  billTo,
  defaultItems = [],
}: {
  parentType: "case" | "contract";
  parentId: string;
  clientId?: string;
  billTo: string;
  defaultItems?: Omit<LineItem, "id">[];
}) {
  const t = useT();
  const { db } = useDB();
  const invoices = useMemo(
    () =>
      db.invoices
        .filter((i) => i.parentType === parentType && i.parentId === parentId)
        .sort((a, b) => b.issueDate.localeCompare(a.issueDate)),
    [db.invoices, parentId, parentType],
  );
  const [editing, setEditing] = useState<Invoice | null>(null);
  const [viewing, setViewing] = useState<InvoicePreview | null>(null);
  const [paying, setPaying] = useState<Invoice | null>(null);
  const { nextInvoiceNumber, can } = useDB();

  const rate = db.firm.khrRate;
  const issued = invoices.filter((i) => i.status !== "Draft");
  const billed = issued.reduce((s, i) => s + toUSD(invoiceTotal(i), i.currency, rate), 0);
  const paid = issued.reduce((s, i) => s + toUSD(paidAmount(i), i.currency, rate), 0);
  const outstanding = issued.reduce((s, i) => s + toUSD(balance(i), i.currency, rate), 0);

  const newInvoice = (): Invoice => ({
    id: uid("i"),
    number: nextInvoiceNumber(),
    parentType,
    parentId,
    clientId,
    billTo,
    currency: "USD",
    vat: true,
    issueDate: todayISO(),
    dueDate: format(addDays(new Date(), 14), "yyyy-MM-dd"),
    status: "Draft",
    items: (defaultItems.length
      ? defaultItems
      : [{ description: "Legal services", qty: 1, rate: 0 }]
    ).map((i) => ({ ...i, id: uid("li") })),
  });

  return (
    <div className="grid gap-4">
      <div className="grid gap-3 sm:grid-cols-3">
        <Stat label={t("Billed")} value={billed} />
        <Stat label={t("Paid")} value={paid} tone="text-success" />
        <Stat
          label={t("Outstanding")}
          value={outstanding}
          tone={outstanding > 0 ? "text-warning-foreground" : undefined}
        />
      </div>

      <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
        <p className="text-sm text-muted-foreground">
          {t("Amounts shown in USD. Riel invoices convert at {rate} ៛ per USD.", { rate: rate.toLocaleString() })}
        </p>
        {can("billing.create") && (
          <Button className="w-fit" onClick={() => setEditing(newInvoice())}>
            <FilePlus2 /> {t("New invoice")}
          </Button>
        )}
      </div>

      {invoices.length === 0 ? (
        <EmptyState
          icon={ReceiptIcon}
          title={t("No invoices yet")}
          description={t("Create an invoice, send it, then record each payment to issue a receipt.")}
        />
      ) : (
        <InvoiceTable
          invoices={invoices}
          onOpen={(inv) => setViewing({ inv, mode: "invoice" })}
          onEdit={setEditing}
          onPay={setPaying}
          onReceipt={(inv) => setViewing({ inv, mode: "receipt" })}
        />
      )}

      <InvoiceEditorDialog
        invoice={editing}
        onClose={() => setEditing(null)}
        onSaved={(inv) => setViewing({ inv, mode: "invoice" })}
      />
      <PaymentDialog
        invoice={paying}
        onClose={() => setPaying(null)}
        onPaid={(inv, p) => setViewing({ inv, mode: "receipt", paymentId: p.id })}
      />
      <InvoicePreviewDialog data={viewing} onClose={() => setViewing(null)} />
    </div>
  );
}

function Stat({
  label,
  value,
  tone,
}: {
  label: string;
  value: number;
  tone?: string;
}) {
  return (
    <Card className="gap-1 py-4">
      <CardContent className="px-4">
        <p className="text-xs text-muted-foreground">{label}</p>
        <p className={cn("text-2xl font-semibold tabular-nums", tone)}>
          ${(Math.round(value)).toLocaleString("en-US")}
        </p>
      </CardContent>
    </Card>
  );
}

/** Shows where an invoice drafted by an assistant or staff member stands. */
export function ApprovalBadge({ inv }: { inv: Invoice }) {
  const t = useT();
  const { staff } = useDB();
  const a = inv.approval;
  if (!a) return null;
  if (a.state === "pending")
    return (
      <span className="mt-1 flex items-center gap-1 text-[11px] font-medium text-warning-foreground">
        <Clock3 className="size-3.5" /> {t("Waiting for approval")}
      </span>
    );
  if (a.state === "returned")
    return (
      <span className="mt-1 flex items-center gap-1 text-[11px] font-medium text-destructive">
        <Undo2 className="size-3.5" /> {t("Returned for changes")}
      </span>
    );
  return (
    <span className="mt-1 flex items-center gap-1 text-[11px] text-success">
      <BadgeCheck className="size-3.5" />{" "}
      {a.by ? t("Approved by {name}", { name: staff(a.by)?.name.split(" ").slice(-1)[0] ?? "" }) : t("Approved")}
    </span>
  );
}

/** Who can sign off this invoice: the lawyers on its case or contract, or a partner. */
export function useApprovers(inv: Invoice) {
  const t = useT();
  const { db } = useDB();
  const lawyerIds =
    (inv.parentType === "case" ? db.cases.find((c) => c.id === inv.parentId) : db.contracts.find((c) => c.id === inv.parentId))?.lawyerIds ?? [];
  const names = lawyerIds
    .map((id) => db.staff.find((s) => s.id === id))
    .filter((s) => s && s.access === "Attorney")
    .map((s) => s!.name);
  return names.length ? t("{names}, or a partner", { names: names.join(t(" or ")) }) : t("a partner");
}

function ReturnInvoiceDialog({ inv, onClose }: { inv: Invoice | null; onClose: () => void }) {
  const t = useT();
  const { returnInvoice } = useDB();
  const [note, setNote] = useState("");
  return (
    <Dialog open={!!inv} onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>{t("Return {number} for changes", { number: inv?.number ?? "" })}</DialogTitle>
          <DialogDescription>{t("Say what needs fixing. The person who drafted it sees your note when they open it.")}</DialogDescription>
        </DialogHeader>
        <Textarea
          rows={3}
          value={note}
          onChange={(e) => setNote(e.target.value)}
          placeholder={t("e.g. Use the agreed fixed fee of $1,500 for the hearing.")}
          aria-label={t("Note")}
          autoFocus
        />
        <DialogFooter>
          <Button variant="outline" onClick={onClose}>
            {t("Cancel")}
          </Button>
          <Button
            disabled={!note.trim()}
            onClick={() => {
              if (inv && returnInvoice(inv.id, note.trim())) toast(t("{number} returned with your note", { number: inv.number }));
              setNote("");
              onClose();
            }}
          >
            <Undo2 /> {t("Return")}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

/** Approve and Return buttons, for an attorney or partner looking at a waiting invoice. */
export function ApprovalActions({ inv, size = "sm" }: { inv: Invoice; size?: "sm" | "default" }) {
  const t = useT();
  const { canApprove, approveInvoice } = useDB();
  const [returning, setReturning] = useState<Invoice | null>(null);
  if (inv.approval?.state !== "pending" || !canApprove(inv)) return null;
  return (
    <>
      <Button size={size} variant="ghost" onClick={() => setReturning(inv)}>
        <Undo2 /> {t("Return")}
      </Button>
      <Button
        size={size}
        onClick={() => {
          if (approveInvoice(inv.id)) toast.success(t("{number} approved", { number: inv.number }), { description: t("It can now be downloaded and sent.") });
        }}
      >
        <BadgeCheck /> {t("Approve")}
      </Button>
      <ReturnInvoiceDialog inv={returning} onClose={() => setReturning(null)} />
    </>
  );
}

/** Can a payment be recorded on this invoice now? It must be issued, approved and still owed. */
export function canTakePayment(inv: Invoice) {
  return inv.status !== "Draft" && !awaitingApproval(inv) && balance(inv) > 0;
}

export function InvoiceTable({
  invoices,
  onOpen,
  onEdit,
  onPay,
  onReceipt,
  showMatter = false,
}: {
  invoices: Invoice[];
  onOpen: (inv: Invoice) => void;
  onEdit: (inv: Invoice) => void;
  onPay: (inv: Invoice) => void;
  onReceipt: (inv: Invoice) => void;
  showMatter?: boolean;
}) {
  const t = useT();
  const { patch, log, legalCase, contract, can } = useDB();
  const edit = can("billing.create");
  const send = can("billing.send");
  return (
    <div className="rounded-lg border bg-card">
      <Table>
        <TableHeader>
          <TableRow>
            <TableHead>{t("Invoice")}</TableHead>
            {showMatter && (
              <TableHead className="hidden @6xl:table-cell">{t("Matter")}</TableHead>
            )}
            <TableHead className="hidden @xl:table-cell">{t("Bill to")}</TableHead>
            <TableHead className="hidden @3xl:table-cell">{t("Due")}</TableHead>
            <TableHead className="text-right">{t("Total")}</TableHead>
            <TableHead>{t("Status")}</TableHead>
            <TableHead className="text-right">{t("Actions")}</TableHead>
          </TableRow>
        </TableHeader>
        <TableBody>
          {invoices.map((inv) => {
            const total = invoiceTotal(inv);
            const left = balance(inv);
            const status = statusFor(inv);
            const hasPayments = paymentsOf(inv).length > 0;
            const matter =
              inv.parentType === "case"
                ? legalCase(inv.parentId)
                : contract(inv.parentId);
            return (
              <TableRow key={inv.id}>
                <TableCell>
                  <button
                    type="button"
                    onClick={() => onOpen(inv)}
                    className="cursor-pointer font-mono text-[13px] font-medium hover:underline"
                  >
                    {inv.number}
                  </button>
                  <p className="text-xs text-muted-foreground">
                    {fmtDate(inv.issueDate)}
                  </p>
                </TableCell>
                {showMatter && (
                  <TableCell className="hidden max-w-[220px] @6xl:table-cell">
                    <a
                      href={`#${inv.parentType}-${inv.parentId}`}
                      className="block truncate text-sm hover:underline"
                    >
                      <span className="font-mono text-xs text-muted-foreground">
                        {matter?.ref}
                      </span>{" "}
                      {matter?.title}
                    </a>
                  </TableCell>
                )}
                <TableCell className="hidden max-w-[180px] truncate @xl:table-cell">
                  {inv.billTo}
                </TableCell>
                <TableCell className="hidden text-muted-foreground @3xl:table-cell">
                  {fmtDate(inv.dueDate)}
                </TableCell>
                <TableCell className="text-right tabular-nums">
                  <span className="font-medium">{money(total, inv.currency)}</span>
                  {hasPayments && left > 0 && (
                    <p className="text-[11px] text-muted-foreground">
                      {t("{amount} left", { amount: money(left, inv.currency) })}
                    </p>
                  )}
                </TableCell>
                <TableCell>
                  <InvoiceStatusBadge status={status} />
                  <ApprovalBadge inv={inv} />
                  {(() => {
                    const last = inv.shares?.filter((x) => x.via !== "Copied" && x.via !== "Other" && !x.receipt).at(-1);
                    return last && !awaitingApproval(inv) ? (
                      <p className="mt-1 text-[11px] text-muted-foreground">{t("via {channel}", { channel: last.via })}</p>
                    ) : null;
                  })()}
                </TableCell>
                <TableCell>
                  <div className="flex flex-wrap justify-end gap-1">
                    {inv.status === "Draft" && <ApprovalActions inv={inv} />}
                    {edit && inv.status === "Draft" && (
                      <>
                        <Button
                          size="sm"
                          variant="ghost"
                          onClick={() => onEdit(inv)}
                        >
                          {t("Edit")}
                        </Button>
                        {send && !awaitingApproval(inv) && (
                          <Button
                            size="sm"
                            variant="outline"
                            onClick={() => {
                              if (!patch("invoices", inv.id, { status: "Sent" })) return;
                              log(
                                `Invoice ${inv.number} marked as sent to ${inv.billTo}`,
                                "billing",
                                `${inv.parentType}-${inv.parentId}`,
                              );
                              toast.success(t("{number} marked as sent", { number: inv.number }));
                            }}
                          >
                            <Send /> {t("Mark sent")}
                          </Button>
                        )}
                      </>
                    )}
                    {send && canTakePayment(inv) && (
                      <Button
                        size="sm"
                        variant="outline"
                        onClick={() => onPay(inv)}
                      >
                        <Banknote /> {t("Record payment")}
                      </Button>
                    )}
                    {hasPayments && (
                      <Button
                        size="sm"
                        variant="outline"
                        onClick={() => onReceipt(inv)}
                      >
                        <ReceiptIcon /> {t("Receipt")}
                      </Button>
                    )}
                  </div>
                </TableCell>
              </TableRow>
            );
          })}
        </TableBody>
      </Table>
    </div>
  );
}

/** Converts an amount from a time entry's currency to the invoice's. */
function convert(amount: number, from: Currency, to: Currency, khrRate: number) {
  if (from === to) return amount;
  return to === "USD" ? amount / khrRate : amount * khrRate;
}

/** The line item a time entry or expense becomes on an invoice. */
function lineFromEntry(e: TimeEntry, currency: Currency, khrRate: number, staffName: string): LineItem {
  const rate = roundMoney(convert(e.rate, e.currency, currency, khrRate), currency);
  if (e.kind === "Expense") {
    return { id: lineIdFor(e.id), description: `${e.description} (disbursement)`, qty: 1, rate };
  }
  return {
    id: lineIdFor(e.id),
    description: `${e.description} (${staffName}, ${fmtDateEn(e.date)})`,
    qty: e.hours ?? 0,
    rate,
  };
}

export function InvoiceEditorDialog({
  invoice,
  onClose,
  onSaved,
}: {
  invoice: Invoice | null;
  onClose: () => void;
  onSaved?: (inv: Invoice) => void;
}) {
  const t = useT();
  const { upsert, remove, patch, log, db, access, can, staff } = useDB();
  const [draft, setDraft] = useState<Invoice | null>(invoice);
  const [picking, setPicking] = useState(false);
  const asks = needsApproval(access);
  const [lastId, setLastId] = useState(invoice?.id);
  if (invoice?.id !== lastId) {
    setLastId(invoice?.id);
    setDraft(invoice);
  }
  if (!draft) return <Dialog open={false} />;
  const saved = db.invoices.find((i) => i.id === draft.id);
  const exists = !!saved;
  const set = <K extends keyof Invoice>(k: K, v: Invoice[K]) =>
    setDraft({ ...draft, [k]: v });
  const setItem = (id: string, p: Partial<LineItem>) =>
    set(
      "items",
      draft.items.map((i) => (i.id === id ? { ...i, ...p } : i)),
    );
  const totals = invoiceTotals(draft);
  const schedule = draft.schedule ?? [];
  const schedulePercent = schedule.reduce((s, p) => s + (Number(p.percent) || 0), 0);
  const setPart = (i: number, p: Partial<{ label: string; percent: number }>) =>
    set("schedule", schedule.map((x, n) => (n === i ? { ...x, ...p } : x)));

  // Unbilled billable time and expenses on this case or contract. An entry whose invoice no longer exists counts as unbilled.
  const invoiceIds = new Set(db.invoices.map((i) => i.id));
  const onDraft = new Set(draft.items.map((i) => i.id));
  const unbilled = db.time.filter(
    (e) =>
      e.parentType === draft.parentType &&
      e.parentId === draft.parentId &&
      e.billable &&
      (!e.invoiceId || !invoiceIds.has(e.invoiceId)) &&
      !onDraft.has(lineIdFor(e.id)),
  );
  const canBillTime = can("matters.edit");

  /** Links time entries to this invoice when their line is on it, and frees those whose line was taken off. */
  const syncTime = (inv: Invoice, before?: Invoice) => {
    if (!canBillTime) return;
    const now = new Set(inv.items.map((i) => i.id));
    const was = new Set((before?.items ?? []).map((i) => i.id));
    for (const e of db.time) {
      const line = lineIdFor(e.id);
      if (now.has(line) && e.invoiceId !== inv.id) patch("time", e.id, { invoiceId: inv.id });
      else if (!now.has(line) && was.has(line) && e.invoiceId === inv.id) patch("time", e.id, { invoiceId: undefined });
    }
  };

  const save = () => {
    if (!draft.billTo.trim()) return toast.error(t("Add who the invoice is for"));
    if (!draft.items.some((i) => i.description.trim() && i.qty * i.rate > 0))
      return toast.error(t("Add at least one line with an amount"));
    const parts = schedule.filter((p) => p.label.trim() || p.percent);
    if (parts.length && Math.abs(parts.reduce((s, p) => s + (Number(p.percent) || 0), 0) - 100) > 0.001)
      return toast.error(t("The payment schedule has to add up to 100%"));
    const next: Invoice = {
      ...draft,
      schedule: parts.length ? parts.map((p) => ({ label: p.label.trim() || t("Part"), percent: Number(p.percent) })) : undefined,
    };
    if (!upsert("invoices", next)) return;
    syncTime(next, saved);
    if (!exists)
      log(
        `Invoice ${next.number} created for ${next.billTo}`,
        "billing",
        `${next.parentType}-${next.parentId}`,
      );
    toast.success(
      asks ? t("{number} sent for approval", { number: next.number }) : t("Invoice {number} saved", { number: next.number }),
      asks ? { description: t("You can preview it now. Download and sending open once it's approved.") } : undefined,
    );
    onClose();
    onSaved?.(next);
  };

  const del = () => {
    if (!remove("invoices", draft.id)) return;
    if (canBillTime) {
      for (const e of db.time) if (e.invoiceId === draft.id) patch("time", e.id, { invoiceId: undefined });
    }
    onClose();
    toast(t("Invoice deleted"));
  };

  return (
    <Dialog open={!!invoice} onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="max-h-[92dvh] overflow-y-auto sm:max-w-3xl">
        <DialogHeader>
          <DialogTitle>
            {exists ? t("Edit invoice") : t("New invoice")}{" "}
            <span className="font-mono text-muted-foreground">
              {draft.number}
            </span>
          </DialogTitle>
          <DialogDescription>
            {asks
              ? t("Line items, currency and VAT. When you save, it goes to an attorney or partner to approve before anyone can download or send it.")
              : t("Line items, currency and VAT. Saved as a draft until you mark it sent.")}
          </DialogDescription>
        </DialogHeader>
        {draft.approval?.state === "returned" && (
          <div className="rounded-lg border border-warning/40 bg-warning/10 px-3 py-2 text-sm">
            <p className="font-medium">
              {t("Returned by {name}", { name: staff(draft.approval.by)?.name ?? t("an approver") })}
            </p>
            <p className="text-muted-foreground">{draft.approval.note}</p>
          </div>
        )}
        <div className="grid gap-4 sm:grid-cols-4">
          <Field label={t("Bill to")} htmlFor="inv-billto" className="sm:col-span-2">
            <Input
              id="inv-billto"
              value={draft.billTo}
              onChange={(e) => set("billTo", e.target.value)}
            />
          </Field>
          <Field label={t("Issue date")} htmlFor="inv-issue">
            <Input
              id="inv-issue"
              type="date"
              value={draft.issueDate}
              onChange={(e) => set("issueDate", e.target.value)}
            />
          </Field>
          <Field label={t("Due date")} htmlFor="inv-due">
            <Input
              id="inv-due"
              type="date"
              value={draft.dueDate}
              onChange={(e) => set("dueDate", e.target.value)}
            />
          </Field>
          <Field label={t("Currency")}>
            <Select
              value={draft.currency}
              onValueChange={(v) => set("currency", v as Currency)}
            >
              <SelectTrigger aria-label={t("Currency")}>
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="USD">{t("US dollar (USD)")}</SelectItem>
                <SelectItem value="KHR">{t("Khmer riel (KHR ៛)")}</SelectItem>
              </SelectContent>
            </Select>
          </Field>
          <div className="flex items-end gap-2 pb-2 sm:col-span-3">
            <Switch
              id="vat"
              checked={draft.vat}
              onCheckedChange={(v) => set("vat", v)}
            />
            <label htmlFor="vat" className="text-sm">
              {t("Add VAT 10%")}
            </label>
          </div>
        </div>

        <div className="rounded-lg border">
          <div className="hidden grid-cols-[1fr_80px_130px_120px_36px] gap-2 border-b bg-muted/40 px-3 py-2 text-xs text-muted-foreground sm:grid">
            <span>{t("Description")}</span>
            <span>{t("Qty / hrs")}</span>
            <span>{t("Rate ({currency})", { currency: draft.currency })}</span>
            <span className="text-right">{t("Amount")}</span>
            <span />
          </div>
          <div className="grid gap-2 p-3">
            {draft.items.map((it) => (
              <div
                key={it.id}
                className="grid grid-cols-[1fr_80px] gap-2 sm:grid-cols-[1fr_80px_130px_120px_36px] sm:items-center"
              >
                <Input
                  value={it.description}
                  onChange={(e) =>
                    setItem(it.id, { description: e.target.value })
                  }
                  placeholder={t("e.g. Court appearance")}
                  aria-label={t("Description")}
                  className="col-span-2 sm:col-span-1"
                />
                <Input
                  type="number"
                  min={0}
                  step="any"
                  value={it.qty}
                  onChange={(e) =>
                    setItem(it.id, { qty: Number(e.target.value) })
                  }
                  aria-label={t("Quantity")}
                />
                <Input
                  type="number"
                  min={0}
                  step="any"
                  value={it.rate}
                  onChange={(e) =>
                    setItem(it.id, { rate: Number(e.target.value) })
                  }
                  aria-label={t("Rate")}
                />
                <span className="text-right text-sm tabular-nums">
                  {money(it.qty * it.rate, draft.currency)}
                </span>
                <Button
                  variant="ghost"
                  size="icon-sm"
                  onClick={() =>
                    set(
                      "items",
                      draft.items.filter((i) => i.id !== it.id),
                    )
                  }
                  aria-label={t("Remove line")}
                >
                  <Trash2 />
                </Button>
              </div>
            ))}
            <div className="flex flex-wrap gap-1">
              <Button
                variant="ghost"
                size="sm"
                className="w-fit"
                onClick={() =>
                  set("items", [
                    ...draft.items,
                    { id: uid("li"), description: "", qty: 1, rate: 0 },
                  ])
                }
              >
                <Plus /> {t("Add line")}
              </Button>
              {canBillTime && (
                <Button
                  variant="ghost"
                  size="sm"
                  className="w-fit"
                  disabled={unbilled.length === 0}
                  onClick={() => setPicking(true)}
                >
                  <ListPlus />{" "}
                  {unbilled.length
                    ? t("Add unbilled time and expenses ({n})", { n: unbilled.length })
                    : t("No unbilled time or expenses")}
                </Button>
              )}
            </div>
          </div>
          <div className="grid gap-1 border-t px-3 py-3 text-sm sm:ml-auto sm:w-72">
            <Row label={t("Subtotal")} value={money(totals.subtotal, draft.currency)} />
            {draft.vat && (
              <Row label={t("VAT 10%")} value={money(totals.vat, draft.currency)} />
            )}
            <Row label={t("Total")} value={money(totals.total, draft.currency)} strong />
            <Row
              label={draft.currency === "USD" ? t("In riel") : t("In USD")}
              value={
                draft.currency === "USD"
                  ? money(totals.total * db.firm.khrRate, "KHR")
                  : money(totals.total / db.firm.khrRate, "USD")
              }
              muted
            />
          </div>
        </div>

        <div className="grid gap-3 rounded-lg border p-3">
          <div className="flex flex-col gap-2 sm:flex-row sm:items-start sm:justify-between">
            <div>
              <p className="text-sm font-medium">{t("Payment schedule")}</p>
              <p className="text-xs text-muted-foreground">
                {t("Optional. Splits the total into parts, printed on the invoice.")}
              </p>
            </div>
            <div className="flex flex-wrap gap-1">
              <Button
                size="sm"
                variant="outline"
                onClick={() => set("schedule", ENGAGEMENT_SPLIT.map((p) => ({ ...p, label: p.label })))}
              >
                {t("50% on signing, 50% before the first hearing")}
              </Button>
              <Button
                size="sm"
                variant="ghost"
                onClick={() => set("schedule", [...schedule, { label: "", percent: Math.max(0, 100 - schedulePercent) }])}
              >
                <Plus /> {t("Add a part")}
              </Button>
            </div>
          </div>
          {schedule.length > 0 && (
            <>
              <ul className="grid gap-2">
                {schedule.map((p, i) => (
                  <li key={i} className="grid grid-cols-[1fr_88px_36px] items-center gap-2 sm:grid-cols-[1fr_96px_120px_36px]">
                    <Input
                      value={p.label}
                      onChange={(e) => setPart(i, { label: e.target.value })}
                      placeholder={t("e.g. On signing")}
                      aria-label={t("When this part is due")}
                    />
                    <div className="relative">
                      <Input
                        type="number"
                        min={0}
                        max={100}
                        step="any"
                        value={p.percent}
                        onChange={(e) => setPart(i, { percent: Number(e.target.value) })}
                        aria-label={t("Percent of the total")}
                        className="pr-7"
                      />
                      <span className="pointer-events-none absolute top-2 right-2.5 text-sm text-muted-foreground">%</span>
                    </div>
                    <span className="hidden text-right text-sm tabular-nums sm:block">
                      {money((totals.total * (Number(p.percent) || 0)) / 100, draft.currency)}
                    </span>
                    <Button
                      variant="ghost"
                      size="icon-sm"
                      onClick={() => set("schedule", schedule.filter((_, n) => n !== i))}
                      aria-label={t("Remove part")}
                    >
                      <Trash2 />
                    </Button>
                  </li>
                ))}
              </ul>
              <p className={cn("text-xs tabular-nums", Math.abs(schedulePercent - 100) > 0.001 ? "text-destructive" : "text-muted-foreground")}>
                {t("Parts add up to {n}%", { n: Math.round(schedulePercent * 100) / 100 })}
              </p>
            </>
          )}
        </div>

        <Field label={t("Notes on invoice")} htmlFor="inv-notes">
          <Textarea
            id="inv-notes"
            rows={2}
            value={draft.notes ?? ""}
            onChange={(e) => set("notes", e.target.value)}
            placeholder={t("Payment by ABA Pay, KHQR or bank transfer to the account below.")}
          />
        </Field>
        <DialogFooter className="gap-2 sm:justify-between">
          {exists && can("billing.delete") ? (
            <Button
              variant="ghost"
              className="text-destructive"
              onClick={del}
            >
              <Trash2 /> {t("Delete draft")}
            </Button>
          ) : (
            <span />
          )}
          <div className="flex flex-col-reverse gap-2 sm:flex-row">
            <Button variant="outline" onClick={onClose}>
              {t("Cancel")}
            </Button>
            <Button onClick={save}>
              {asks ? t("Save and send for approval") : t("Save and preview")}
            </Button>
          </div>
        </DialogFooter>
        <UnbilledPicker
          open={picking}
          entries={unbilled}
          currency={draft.currency}
          onClose={() => setPicking(false)}
          onAdd={(lines) => {
            // Drop an empty starter line so the invoice only lists real work.
            const kept = draft.items.filter((i) => i.description.trim() || i.qty * i.rate > 0);
            set("items", [...kept, ...lines]);
            setPicking(false);
          }}
        />
      </DialogContent>
    </Dialog>
  );
}

/** Lists a matter's unbilled time and expenses to tick and put on the invoice. */
function UnbilledPicker({
  open,
  entries,
  currency,
  onClose,
  onAdd,
}: {
  open: boolean;
  entries: TimeEntry[];
  currency: Currency;
  onClose: () => void;
  onAdd: (lines: LineItem[]) => void;
}) {
  const t = useT();
  const { db, staff } = useDB();
  const rate = db.firm.khrRate;
  const [picked, setPicked] = useState<Set<string> | null>(null);
  // Everything is ticked until the person changes it.
  const sel = picked ?? new Set(entries.map((e) => e.id));
  const toggle = (id: string, on: boolean) => {
    const next = new Set(sel);
    if (on) next.add(id);
    else next.delete(id);
    setPicked(next);
  };
  const amountOf = (e: TimeEntry) => (e.kind === "Time" ? (e.hours ?? 0) * e.rate : e.rate);
  const chosen = entries.filter((e) => sel.has(e.id));
  const converted = chosen.some((e) => e.currency !== currency);
  const sum = chosen.reduce((s, e) => s + convert(amountOf(e), e.currency, currency, rate), 0);
  const close = () => {
    setPicked(null);
    onClose();
  };
  return (
    <Dialog open={open} onOpenChange={(o) => !o && close()}>
      <DialogContent className="max-h-[90dvh] overflow-y-auto sm:max-w-xl">
        <DialogHeader>
          <DialogTitle>{t("Add unbilled time and expenses")}</DialogTitle>
          <DialogDescription>
            {t("Billable work on this matter that is not on an invoice yet. Tick what to bill.")}
          </DialogDescription>
        </DialogHeader>
        <label className="flex items-center gap-2 text-sm">
          <Checkbox
            checked={chosen.length === entries.length ? true : chosen.length ? "indeterminate" : false}
            onCheckedChange={(v) => setPicked(v ? new Set(entries.map((e) => e.id)) : new Set())}
          />
          {t("Select all")}
        </label>
        <ul className="divide-y rounded-lg border">
          {entries.map((e) => {
            const who = staff(e.staffId)?.name ?? "";
            const amount = amountOf(e);
            return (
              <li key={e.id}>
                <label className="flex cursor-pointer items-start gap-3 px-3 py-2.5">
                  <Checkbox
                    className="mt-0.5"
                    checked={sel.has(e.id)}
                    onCheckedChange={(v) => toggle(e.id, !!v)}
                  />
                  <span className="min-w-0 flex-1">
                    <span className="block text-sm">{e.description}</span>
                    <span className="block text-xs text-muted-foreground">
                      {e.kind === "Time"
                        ? t("{hours} h at {rate} · {name} · {date}", { hours: e.hours ?? 0, rate: money(e.rate, e.currency), name: who, date: fmtDate(e.date) })
                        : t("Expense · {category} · {name} · {date}", { category: e.category ? t(e.category) : t("Other"), name: who, date: fmtDate(e.date) })}
                    </span>
                  </span>
                  <span className="shrink-0 text-right text-sm tabular-nums">
                    {money(amount, e.currency)}
                    {e.currency !== currency && (
                      <span className="block text-xs text-muted-foreground">
                        {money(roundMoney(convert(amount, e.currency, currency, rate), currency), currency)}
                      </span>
                    )}
                  </span>
                </label>
              </li>
            );
          })}
        </ul>
        {converted && (
          <p className="text-xs text-muted-foreground">
            {currency === "USD"
              ? t("Riel amounts are converted to US dollars at {rate} ៛ per USD.", { rate: rate.toLocaleString() })
              : t("Dollar amounts are converted to riel at {rate} ៛ per USD.", { rate: rate.toLocaleString() })}
          </p>
        )}
        <DialogFooter className="items-center gap-2 sm:justify-between">
          <span className="text-sm tabular-nums text-muted-foreground">
            {t("{n} selected · {amount}", { n: chosen.length, amount: money(sum, currency) })}
          </span>
          <div className="flex flex-col-reverse gap-2 sm:flex-row">
            <Button variant="outline" onClick={close}>
              {t("Cancel")}
            </Button>
            <Button
              disabled={!chosen.length}
              onClick={() => {
                onAdd(chosen.map((e) => lineFromEntry(e, currency, rate, staff(e.staffId)?.name ?? "")));
                setPicked(null);
              }}
            >
              <Plus /> {t("Add to invoice")}
            </Button>
          </div>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

function Row({
  label,
  value,
  strong,
  muted,
}: {
  label: string;
  value: string;
  strong?: boolean;
  muted?: boolean;
}) {
  return (
    <div
      className={cn(
        "flex justify-between gap-4",
        strong && "text-base font-semibold",
        muted && "text-xs text-muted-foreground",
      )}
    >
      <span>{label}</span>
      <span className="tabular-nums">{value}</span>
    </div>
  );
}

/** Records one payment on an invoice, full or partial, and issues its receipt. */
export function PaymentDialog({
  invoice,
  onClose,
  onPaid,
}: {
  invoice: Invoice | null;
  onClose: () => void;
  onPaid?: (inv: Invoice, payment: Payment) => void;
}) {
  const t = useT();
  const { db, me, patch, log, guard, audit, nextReceiptNumber } = useDB();
  const live = invoice ? (db.invoices.find((i) => i.id === invoice.id) ?? invoice) : null;
  const [form, setForm] = useState<{ key?: string; amount: string; method: PaymentMethod; date: string; note: string; deposit: boolean }>({
    amount: "",
    method: "ABA Pay",
    date: todayISO(),
    note: "",
    deposit: false,
  });
  if (!live) return <Dialog open={false} />;
  const next = nextDue(live);
  // Start each invoice with the next scheduled part, or the balance.
  const key = live.id;
  const f =
    form.key === key
      ? form
      : { key, amount: String(next.amount), method: form.method, date: todayISO(), note: "", deposit: next.first && !!live.schedule?.length };
  const set = (p: Partial<typeof f>) => setForm({ ...f, ...p });
  const total = invoiceTotal(live);
  const left = balance(live);
  const amount = roundMoney(Number(f.amount) || 0, live.currency);
  const after = Math.max(0, roundMoney(left - amount, live.currency));

  const record = () => {
    if (!guard("billing.send", "record payments")) return;
    if (awaitingApproval(live)) {
      toast.error(t("{number} is waiting for approval", { number: live.number }), { description: t("An attorney or partner has to approve it first.") });
      return;
    }
    if (!(amount > 0)) return toast.error(t("Enter the amount received"));
    if (amount - left > (live.currency === "KHR" ? 1 : 0.005))
      return toast.error(t("That is more than the balance of {amount}", { amount: money(left, live.currency) }));
    if (!f.date) return toast.error(t("Add the payment date"));
    const payment: Payment = {
      id: uid("pay"),
      amount: Math.min(amount, left),
      date: f.date,
      method: f.method,
      receiptNumber: nextReceiptNumber(),
      by: me.id,
      note: f.note.trim() || undefined,
      deposit: f.deposit || undefined,
    };
    const updated = withPayments(live, [...paymentsOf(live).filter((p) => !p.id.startsWith("legacy-")), payment]);
    if (
      !patch("invoices", live.id, {
        payments: updated.payments,
        status: updated.status,
        paidAt: updated.paidAt,
        receiptNumber: updated.receiptNumber,
        paymentMethod: updated.paymentMethod,
      })
    )
      return;
    audit({
      action: "update",
      entity: "Invoice",
      entityId: live.id,
      label: live.number,
      summary: `Recorded ${payment.deposit ? "a deposit" : "a payment"} of ${money(payment.amount, live.currency)} on ${live.number}, receipt ${payment.receiptNumber}`,
      link: `${live.parentType}-${live.parentId}`,
    });
    log(
      `Receipt ${payment.receiptNumber} issued to ${live.billTo} for ${money(payment.amount, live.currency)}`,
      "billing",
      `${live.parentType}-${live.parentId}`,
    );
    toast.success(t("Payment of {amount} recorded. Receipt {number} is ready.", { amount: money(payment.amount, live.currency), number: payment.receiptNumber }));
    setForm({ ...f, key: undefined });
    onClose();
    onPaid?.(updated, payment);
  };

  const cancel = () => {
    setForm({ ...f, key: undefined });
    onClose();
  };

  return (
    <Dialog open={!!invoice} onOpenChange={(o) => !o && cancel()}>
      <DialogContent className="sm:max-w-lg">
        <DialogHeader>
          <DialogTitle>{t("Record payment")}</DialogTitle>
          <DialogDescription>
            {live.number} · {live.billTo}
          </DialogDescription>
        </DialogHeader>
        <dl className="grid grid-cols-3 gap-2 rounded-lg bg-muted/50 p-3 text-sm">
          <div>
            <dt className="text-xs text-muted-foreground">{t("Total")}</dt>
            <dd className="font-medium tabular-nums">{money(total, live.currency)}</dd>
          </div>
          <div>
            <dt className="text-xs text-muted-foreground">{t("Paid so far")}</dt>
            <dd className="font-medium tabular-nums">{money(paidAmount(live), live.currency)}</dd>
          </div>
          <div>
            <dt className="text-xs text-muted-foreground">{t("Balance due")}</dt>
            <dd className="font-medium tabular-nums">{money(left, live.currency)}</dd>
          </div>
        </dl>
        <div className="grid gap-4 sm:grid-cols-2">
          <Field
            label={t("Amount received ({currency})", { currency: live.currency })}
            htmlFor="pay-amount"
            className="sm:col-span-2"
            hint={
              after > 0
                ? t("{amount} will be left to pay.", { amount: money(after, live.currency) })
                : t("This pays the invoice in full.")
            }
          >
            <Input
              id="pay-amount"
              type="number"
              inputMode="decimal"
              min={0}
              step="any"
              value={f.amount}
              onChange={(e) => set({ amount: e.target.value })}
            />
            <div className="flex flex-wrap gap-1">
              {next.label && next.amount < left && (
                <Button size="sm" variant="outline" type="button" onClick={() => set({ amount: String(next.amount) })}>
                  {t("Next part: {label}", { label: scheduleLabel(next.label, t) })} · {money(next.amount, live.currency)}
                </Button>
              )}
              <Button size="sm" variant="outline" type="button" onClick={() => set({ amount: String(left) })}>
                {t("Full balance")} · {money(left, live.currency)}
              </Button>
            </div>
          </Field>
          <Field label={t("Paid by")}>
            <Select value={f.method} onValueChange={(v) => set({ method: v as PaymentMethod })}>
              <SelectTrigger aria-label={t("Paid by")}>
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {PAYMENT_METHODS.map((m) => (
                  <SelectItem key={m} value={m}>
                    {t(m)}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </Field>
          <Field label={t("Payment date")} htmlFor="pay-date">
            <Input id="pay-date" type="date" value={f.date} onChange={(e) => set({ date: e.target.value })} />
          </Field>
          <Field label={t("Note (optional)")} htmlFor="pay-note" className="sm:col-span-2">
            <Input
              id="pay-note"
              value={f.note}
              onChange={(e) => set({ note: e.target.value })}
              placeholder={t("e.g. ABA transaction reference")}
            />
          </Field>
          <label className="flex items-center justify-between gap-3 text-sm sm:col-span-2">
            <span>
              {t("This is a deposit")}
              <span className="block text-xs text-muted-foreground">{t("Money taken before the work starts, such as the part due on signing.")}</span>
            </span>
            <Switch checked={f.deposit} onCheckedChange={(v) => set({ deposit: v })} aria-label={t("This is a deposit")} />
          </label>
        </div>
        <DialogFooter>
          <Button variant="outline" onClick={cancel}>
            {t("Cancel")}
          </Button>
          <Button onClick={record}>
            <ReceiptIcon /> {t("Record and issue receipt")}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

/** Known schedule labels in Khmer, for the screen and the Khmer print. Labels typed by the firm print as typed. */
const SCHEDULE_KH: Record<string, string> = {
  "On signing": "នៅពេលចុះហត្ថលេខា",
  "Before the first hearing": "មុនសវនាការលើកដំបូង",
  "On sending": "នៅពេលផ្ញើវិក្កយបត្រ",
  "After the trial hearing": "បន្ទាប់ពីសវនាការជំនុំជម្រះ",
  "On filing": "នៅពេលដាក់ពាក្យបណ្ដឹង",
  Part: "ផ្នែក",
};
function scheduleLabel(label: string, t: T) {
  return t(label);
}

/** Payments on an invoice, on screen: each one's receipt, and undo for people who can delete. */
function PaymentsList({
  inv,
  onReceipt,
}: {
  inv: Invoice;
  onReceipt: (paymentId: string) => void;
}) {
  const t = useT();
  const { can, guard, patch, audit, log, staff } = useDB();
  const [confirming, setConfirming] = useState<Payment | null>(null);
  const list = paymentsOf(inv);
  if (!list.length) return null;
  const undo = (p: Payment) => {
    if (!guard("billing.delete", "undo payments")) return;
    const updated = withPayments(inv, paymentsOf(inv).filter((x) => x.id !== p.id));
    if (
      !patch("invoices", inv.id, {
        payments: updated.payments,
        status: updated.status,
        paidAt: updated.paidAt,
        receiptNumber: updated.receiptNumber,
        paymentMethod: updated.paymentMethod,
      })
    )
      return;
    audit({
      action: "delete",
      entity: "Invoice",
      entityId: inv.id,
      label: inv.number,
      summary: `Removed payment of ${money(p.amount, inv.currency)} (receipt ${p.receiptNumber}) from ${inv.number}`,
      link: `${inv.parentType}-${inv.parentId}`,
    });
    log(`Payment ${p.receiptNumber} removed from ${inv.number}`, "billing", `${inv.parentType}-${inv.parentId}`);
    toast(t("Payment {number} removed", { number: p.receiptNumber }));
    setConfirming(null);
  };
  return (
    <div className="no-print rounded-lg border">
      <div className="flex flex-wrap items-baseline justify-between gap-2 border-b px-3 py-2">
        <p className="text-sm font-medium">{t("Payments")}</p>
        <p className="text-xs text-muted-foreground tabular-nums">
          {t("Paid so far")} {money(paidAmount(inv), inv.currency)} · {t("Balance due")} {money(balance(inv), inv.currency)}
        </p>
      </div>
      <ul className="divide-y">
        {list.map((p) => (
          <li key={p.id} className="flex flex-wrap items-center gap-x-3 gap-y-1 px-3 py-2 text-sm">
            <span className="min-w-0 flex-1">
              <span className="font-mono text-xs">{p.receiptNumber}</span>{" "}
              {p.deposit && <Badge variant="outline" className="ml-1">{t("Deposit")}</Badge>}
              <span className="block text-xs text-muted-foreground">
                {fmtDate(p.date)} · {t(p.method)}
                {p.by && staff(p.by) ? ` · ${staff(p.by)!.name}` : ""}
                {p.note ? ` · ${p.note}` : ""}
              </span>
            </span>
            <span className="font-medium tabular-nums">{money(p.amount, inv.currency)}</span>
            <span className="flex gap-1">
              <Button size="sm" variant="ghost" onClick={() => onReceipt(p.id)}>
                <ReceiptIcon /> {t("Receipt")}
              </Button>
              {can("billing.delete") && !p.id.startsWith("legacy-") && (
                <Button size="icon-sm" variant="ghost" aria-label={t("Remove payment {number}", { number: p.receiptNumber })} onClick={() => setConfirming(p)}>
                  <Trash2 />
                </Button>
              )}
            </span>
          </li>
        ))}
      </ul>
      <Dialog open={!!confirming} onOpenChange={(o) => !o && setConfirming(null)}>
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle>{t("Remove payment {number}?", { number: confirming?.receiptNumber ?? "" })}</DialogTitle>
            <DialogDescription>
              {t("Use this when a payment was recorded by mistake. The balance and status go back, and the receipt number is not used again.")}
            </DialogDescription>
          </DialogHeader>
          <DialogFooter>
            <Button variant="outline" onClick={() => setConfirming(null)}>
              {t("Cancel")}
            </Button>
            <Button variant="destructive" onClick={() => confirming && undo(confirming)}>
              <Trash2 /> {t("Remove payment")}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}

/** Printable invoice or receipt, styled like a document. */
const PAY_KH: Record<string, string> = {
  "ABA Pay": "ABA Pay",
  KHQR: "KHQR",
  "Bank transfer": "ផ្ទេរតាមធនាគារ",
  Cash: "សាច់ប្រាក់",
  Cheque: "មូលប្បទានបត្រ",
};

function khShortDate(iso?: string) {
  if (!iso) return "";
  const dt = new Date(iso.length === 10 ? `${iso}T00:00:00` : iso);
  return khmerDate(dt).replace(/^ថ្ងៃទី/, "");
}

export function InvoicePreviewDialog({
  data,
  onClose,
}: {
  data: InvoicePreview | null;
  onClose: () => void;
}) {
  const t = useT();
  const { db, can } = useDB();
  const [lang, setLang] = useState<InvoiceLang | null>(null);
  // The dialog can move between the invoice and a receipt without the parent knowing.
  const [view, setView] = useState<{ from: InvoicePreview | null; mode: "invoice" | "receipt"; paymentId?: string } | null>(null);
  const [paying, setPaying] = useState<Invoice | null>(null);
  if (!data) return <Dialog open={false} />;
  const cur = view && view.from === data ? view : { from: data, mode: data.mode, paymentId: data.paymentId };
  const current = lang ?? db.firm.invoiceLang;
  const inv = db.invoices.find((i) => i.id === data.inv.id) ?? data.inv;
  const payments = paymentsOf(inv);
  const payment = cur.mode === "receipt" ? (payments.find((p) => p.id === cur.paymentId) ?? payments.at(-1)) : undefined;
  const mode = cur.mode === "receipt" && payment ? "receipt" : "invoice";
  const locked = mode === "invoice" && awaitingApproval(inv);
  const close = () => {
    setLang(null);
    setView(null);
    onClose();
  };
  const show = (m: "invoice" | "receipt", paymentId?: string) => setView({ from: data, mode: m, paymentId });
  return (
    <Dialog
      open={!!data}
      onOpenChange={(o) => {
        if (!o) close();
      }}
    >
      <DialogContent className="max-h-[94dvh] overflow-y-auto sm:max-w-[860px]">
        <DialogHeader className="no-print">
          <DialogTitle>
            {mode === "receipt"
              ? t("Receipt {number}", { number: payment?.receiptNumber ?? "" })
              : t("Invoice {number}", { number: inv.number })}
          </DialogTitle>
          <DialogDescription>
            {current === db.firm.invoiceLang
              ? t(current === "km" ? "Printed in Khmer, as set in Firm settings. You can switch for this copy." : "Printed in English, as set in Firm settings. You can switch for this copy.")
              : t(current === "km" ? "Printed in Khmer for this copy. Firm settings use English." : "Printed in English for this copy. Firm settings use Khmer.")}
          </DialogDescription>
        </DialogHeader>
        <div className="no-print flex flex-wrap items-center gap-2">
          <div
            role="radiogroup"
            aria-label={t("Invoice language")}
            className="inline-flex rounded-lg border bg-muted p-0.5 text-sm"
          >
            {(["km", "en"] as const).map((l) => (
              <button
                key={l}
                type="button"
                role="radio"
                aria-checked={current === l}
                onClick={() => setLang(l)}
                className={cn(
                  "cursor-pointer rounded-md px-3 py-1",
                  current === l
                    ? "bg-background font-medium shadow-sm"
                    : "text-muted-foreground hover:text-foreground",
                )}
              >
                {l === "km" ? (
                  <span className="font-khmer">ខ្មែរ</span>
                ) : (
                  "English"
                )}
              </button>
            ))}
          </div>
          {mode === "receipt" && (
            <Button size="sm" variant="ghost" onClick={() => show("invoice")}>
              {t("Show invoice {number}", { number: inv.number })}
            </Button>
          )}
          {current === "en" && inv.vat && (
            <p className="text-xs text-warning-foreground">
              {t("Tax invoices must be in Khmer under GDT rules. Use English for a client copy.")}
            </p>
          )}
        </div>
        {locked && <LockedNote inv={inv} />}
        {mode === "invoice" && (
          <>
            <PaymentsList inv={inv} onReceipt={(id) => show("receipt", id)} />
            {can("billing.send") && canTakePayment(inv) && (
              <div className="no-print flex flex-wrap items-center justify-between gap-2 rounded-lg border border-dashed px-3 py-2 text-sm">
                <span className="text-muted-foreground">
                  {t("{amount} still to pay", { amount: money(balance(inv), inv.currency) })}
                </span>
                <Button size="sm" variant="outline" onClick={() => setPaying(inv)}>
                  <Banknote /> {t("Record payment")}
                </Button>
              </div>
            )}
          </>
        )}
        <div className="relative">
          <InvoiceSheet inv={inv} mode={mode} lang={current} paymentId={payment?.id} />
          {locked && (
            <div className="pointer-events-none absolute inset-0 flex items-center justify-center overflow-hidden">
              <span className="-rotate-[28deg] rounded-lg border-4 border-warning/60 px-6 py-2 text-3xl font-bold tracking-widest text-warning/60 uppercase sm:text-5xl">
                {t("Preview only")}
              </span>
            </div>
          )}
        </div>
        <ShareInvoiceBar inv={inv} receipt={mode === "receipt"} payment={payment} lang={current} />
        <DialogFooter className="no-print">
          <Badge variant="outline" className="mr-auto hidden sm:inline-flex">
            {t("Sample only")}
          </Badge>
          {locked && <ApprovalActions inv={inv} size="default" />}
          <Button
            variant="outline"
            disabled={locked}
            title={locked ? t("Opens once an attorney or partner approves it") : undefined}
            onClick={() =>
              toast(t("In the real app this downloads a PDF or opens the print dialog."))
            }
          >
            <Printer /> {t("Download PDF")}
          </Button>
          <Button onClick={close}>{t("Done")}</Button>
        </DialogFooter>
        <PaymentDialog
          invoice={paying}
          onClose={() => setPaying(null)}
          onPaid={(_, p) => show("receipt", p.id)}
        />
      </DialogContent>
    </Dialog>
  );
}

function LockedNote({ inv }: { inv: Invoice }) {
  const t = useT();
  const who = useApprovers(inv);
  const { staff, me } = useDB();
  const a = inv.approval!;
  return (
    <div
      className={cn(
        "no-print rounded-lg border px-3 py-2 text-sm",
        a.state === "returned" ? "border-destructive/30 bg-destructive/5" : "border-warning/40 bg-warning/10",
      )}
    >
      {a.state === "returned" ? (
        <>
          <p className="font-medium">{t("Returned for changes by {name}", { name: staff(a.by)?.name ?? t("an approver") })}</p>
          <p className="text-muted-foreground">{a.note}</p>
        </>
      ) : (
        <>
          <p className="font-medium">{t("Waiting for approval from {who}", { who })}</p>
          <p className="text-muted-foreground">
            {t("Drafted by {name}. It can be previewed, but not downloaded or sent until it is approved.", {
              name: a.requestedBy === me.id ? t("you") : (staff(a.requestedBy)?.name ?? t("a team member")),
            })}
          </p>
        </>
      )}
    </div>
  );
}

/** One printed invoice or receipt on an A4 page, in Khmer only or English only. */
export function InvoiceSheet({
  inv,
  mode,
  lang,
  paymentId,
}: {
  inv: Invoice;
  mode: "invoice" | "receipt";
  lang: InvoiceLang;
  /** For a receipt: which payment. The last one when not given. */
  paymentId?: string;
}) {
  const { db, legalCase, contract, client: clientById } = useDB();
  const client = inv.clientId ? clientById(inv.clientId) : undefined;
  const firm = db.firm;
  const totals = invoiceTotals(inv);
  const matter =
    inv.parentType === "case"
      ? legalCase(inv.parentId)
      : contract(inv.parentId);
  const isReceipt = mode === "receipt";
  const km = lang === "km";
  const L = (kh: string, en: string) => (km ? kh : en);
  const date = (iso?: string) => (km ? khShortDate(iso) : fmtDateEn(iso));
  const head = km
    ? "font-moul"
    : "font-serif font-bold uppercase tracking-wide";
  const rc = isReceipt ? receiptFigures(inv, paymentId) : null;
  const pay = rc?.payment;
  const paidSoFar = paidAmount(inv);
  const parts = scheduleParts(inv);
  const label = (s: string) => (km ? (SCHEDULE_KH[s] ?? s) : s);
  const stamp = !rc || rc.balanceAfter === 0 ? L("បានបង់", "PAID") : pay?.deposit ? L("ប្រាក់កក់", "DEPOSIT") : L("បង់មួយផ្នែក", "PART PAID");
  const line = (a: string, b: string, cls?: string) => (
    <div className={cn("flex justify-between gap-3", cls)}>
      <span>{a}</span>
      <span className="tabular-nums">{b}</span>
    </div>
  );
  return (
    <A4Page
      sheetClassName={cn(
        "invoice-sheet relative flex flex-col overflow-hidden px-[56px] py-[48px] text-[13px] text-neutral-800",
        !km && "invoice-en",
      )}
    >
      {isReceipt && (
        <div className="pointer-events-none absolute top-24 right-6 rotate-12 rounded-md border-4 border-[#1d754c]/70 px-3 py-1 text-xl font-bold text-[#1d754c]/80">
          {stamp}
        </div>
      )}
      {/* National header, as on Cambodian official and commercial documents */}
      <div className="text-center">
        {km ? (
          <p className="font-moul text-[15px] leading-8 text-neutral-900">
            ព្រះរាជាណាចក្រកម្ពុជា
            <br />
            ជាតិ សាសនា ព្រះមហាក្សត្រ
          </p>
        ) : (
          <p className="font-serif text-[15px] leading-7 font-bold tracking-wide text-neutral-900">
            KINGDOM OF CAMBODIA
            <br />
            NATION RELIGION KING
          </p>
        )}
        <p className="text-xs text-neutral-500">✵✵✵</p>
      </div>
      <div className="mt-4 text-center">
        <p className={cn("text-lg leading-9 text-[#1b3e69]", head)}>
          {isReceipt
            ? L("បង្កាន់ដៃទទួលប្រាក់", "Receipt")
            : inv.vat
              ? L("វិក្កយបត្រអាករ", "Tax invoice")
              : L("វិក្កយបត្រ", "Invoice")}
        </p>
      </div>
      <div className="mt-5 grid grid-cols-2 gap-4">
        <div>
          <p className="text-[11px] text-neutral-500">
            {isReceipt
              ? L("ទទួលពី", "Received from")
              : L("អតិថិជន", "Customer")}
          </p>
          <p className="font-medium text-neutral-900">
            {km && client?.nameKh ? client.nameKh : inv.billTo}
          </p>
          {km && client?.nameKh && <p className="text-xs">{inv.billTo}</p>}
          {client?.address && (
            <p className="max-w-xs text-xs text-neutral-500">
              {client.address}
            </p>
          )}
          {inv.vat && !isReceipt && (
            <p className="text-xs text-neutral-500">
              {L("លេខអត្តសញ្ញាណកម្មអតប", "VAT TIN")}:{" "}
              <span className="text-neutral-400">
                {L(
                  "[លេខ អតប អតិថិជន បើមាន]",
                  "[customer's TIN, if registered]",
                )}
              </span>
            </p>
          )}
          <p className="mt-2 text-[11px] text-neutral-500">
            {L("រឿងក្តី / កិច្ចសន្យា", "Matter")}
          </p>
          <p className="text-neutral-900">
            {matter?.ref} · {matter?.title}
          </p>
        </div>
        <div className="grid content-start gap-0.5 text-right text-xs">
          <p>
            <span className="text-neutral-500">{L("លេខ", "No.")}:</span>{" "}
            <span className="font-mono text-sm text-neutral-900">
              {isReceipt ? pay?.receiptNumber : inv.number}
            </span>
          </p>
          {isReceipt ? (
            <>
              <p>
                <span className="text-neutral-500">
                  {L("កាលបរិច្ឆេទ", "Date")}:
                </span>{" "}
                {date(pay?.date)}
              </p>
              <p>
                <span className="text-neutral-500">
                  {L("វិក្កយបត្រលេខ", "For invoice")}:
                </span>{" "}
                {inv.number}
              </p>
              <p>
                <span className="text-neutral-500">
                  {L("បង់តាម", "Paid by")}:
                </span>{" "}
                {km
                  ? (PAY_KH[pay?.method ?? ""] ?? pay?.method)
                  : pay?.method}
              </p>
            </>
          ) : (
            <>
              <p>
                <span className="text-neutral-500">
                  {L("កាលបរិច្ឆេទ", "Date")}:
                </span>{" "}
                {date(inv.issueDate)}
              </p>
              <p>
                <span className="text-neutral-500">
                  {L("ថ្ងៃផុតកំណត់", "Due")}:
                </span>{" "}
                {date(inv.dueDate)}
              </p>
            </>
          )}
        </div>
      </div>
      <div className="mt-5">
        <table className="w-full">
          <thead>
            <tr className="border-y border-neutral-300 bg-neutral-50 text-left text-[11px] text-neutral-600">
              <th className="w-10 py-1.5 pl-1 font-medium">
                {L("ល.រ", "No.")}
              </th>
              <th className="py-1.5 font-medium">
                {L("បរិយាយ", "Description")}
              </th>
              <th className="py-1.5 text-right font-medium">
                {L("បរិមាណ", "Qty")}
              </th>
              <th className="py-1.5 text-right font-medium">
                {L("តម្លៃឯកតា", "Unit price")}
              </th>
              <th className="py-1.5 pr-1 text-right font-medium">
                {L("ថ្លៃទំនិញ", "Amount")}
              </th>
            </tr>
          </thead>
          <tbody>
            {inv.items.map((i, n) => (
              <tr key={i.id} className="border-b border-neutral-100">
                <td className="py-2 pl-1 tabular-nums">
                  {km ? khNum(n + 1) : n + 1}
                </td>
                <td className="py-2 pr-2">{i.description}</td>
                <td className="py-2 text-right tabular-nums">{i.qty}</td>
                <td className="py-2 text-right tabular-nums">
                  {money(i.rate, inv.currency)}
                </td>
                <td className="py-2 pr-1 text-right tabular-nums">
                  {money(i.qty * i.rate, inv.currency)}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <div className="mt-4 ml-auto grid w-full max-w-80 gap-1">
        {line(inv.vat ? L("សរុប (មិនរួម អតប)", "Subtotal (excl. VAT)") : L("សរុប", "Subtotal"), money(totals.subtotal, inv.currency))}
        {inv.vat && line(L("អតប ១០%", "VAT 10%"), money(totals.vat, inv.currency))}
        {line(
          isReceipt ? L("សរុបវិក្កយបត្រ", "Invoice total") : L("សរុបរួម", "Total"),
          money(totals.total, inv.currency),
          cn("border-t border-neutral-300 pt-1 font-semibold text-neutral-900", !isReceipt && "text-base"),
        )}
        {inv.currency === "USD" && !isReceipt && (
          <>
            {line(L("សរុបជាប្រាក់រៀល", "Total in riel"), money(Math.round(totals.total * firm.khrRate), "KHR"), "font-semibold text-neutral-900")}
            {inv.vat && line(L("អតប ជាប្រាក់រៀល", "VAT in riel"), money(Math.round(totals.vat * firm.khrRate), "KHR"), "text-xs text-neutral-500")}
          </>
        )}
        {rc && pay && (
          <>
            {line(
              pay.deposit ? L("ប្រាក់កក់បានទទួល", "Deposit received") : L("ប្រាក់បានទទួល", "Received"),
              money(pay.amount, inv.currency),
              "mt-1 border-t border-neutral-300 pt-1 text-base font-semibold text-neutral-900",
            )}
            {inv.currency === "USD" && line(L("ជាប្រាក់រៀល", "In riel"), money(Math.round(pay.amount * firm.khrRate), "KHR"), "text-xs text-neutral-500")}
            {line(L("បានបង់សរុបមកដល់ពេលនេះ", "Paid to date"), money(rc.paidToDate, inv.currency))}
            {line(L("សមតុល្យនៅសល់", "Balance due"), money(rc.balanceAfter, inv.currency), "font-semibold text-neutral-900")}
          </>
        )}
        {!isReceipt && paidSoFar > 0 && (
          <>
            {line(L("បានបង់រួច", "Paid so far"), money(paidSoFar, inv.currency), "mt-1 border-t border-neutral-300 pt-1")}
            {line(L("សមតុល្យត្រូវបង់", "Balance due"), money(balance(inv), inv.currency), "text-base font-semibold text-neutral-900")}
          </>
        )}
        {line(L("អត្រាប្ដូរប្រាក់", "Exchange rate"), `1 USD = ${firm.khrRate.toLocaleString()} ៛`, "text-xs text-neutral-500")}
      </div>
      {rc && pay?.note && (
        <p className="mt-3 text-xs text-neutral-600">
          {L("កំណត់សម្គាល់", "Note")}: {pay.note}
        </p>
      )}
      {!isReceipt && parts.length > 0 && (
        <div className="mt-5">
          <p className="mb-1 text-[11px] font-medium text-neutral-600">{L("កាលវិភាគបង់ប្រាក់", "Payment schedule")}</p>
          <table className="w-full text-xs">
            <tbody>
              {parts.map((p, n) => (
                <tr key={n} className="border-b border-neutral-100">
                  <td className="py-1.5 pl-1">{label(p.label)}</td>
                  <td className="py-1.5 text-right tabular-nums">{km ? `${khNum(p.percent)}%` : `${p.percent}%`}</td>
                  <td className="py-1.5 text-right tabular-nums">{money(p.amount, inv.currency)}</td>
                  <td className="w-24 py-1.5 pr-1 text-right text-neutral-500">
                    {p.done ? L("បានបង់", "Paid") : p.covered > 0 ? L("បានបង់មួយផ្នែក", "Partly paid") : ""}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
      {!isReceipt && (
        <div className="mt-6 flex flex-row items-center gap-4 rounded-md bg-neutral-50 p-4">
          <div
            className="grid size-20 shrink-0 grid-cols-5 gap-0.5 rounded bg-white p-1.5 ring-1 ring-neutral-200"
            aria-label={L("គំរូ KHQR", "Sample KHQR code")}
          >
            {Array.from({ length: 25 }).map((_, k) => (
              <span
                key={k}
                className={cn(
                  "rounded-[1px]",
                  (k * 7 + inv.number.length) % 3 === 0 ||
                    [0, 4, 20].includes(k)
                    ? "bg-neutral-900"
                    : "bg-white",
                )}
              />
            ))}
          </div>
          <div className="text-xs text-neutral-600">
            <p className="font-medium text-neutral-900">
              {L(
                "ទូទាត់តាម KHQR, ABA Pay ឬផ្ទេរតាមធនាគារ",
                "Pay by KHQR, ABA Pay or bank transfer",
              )}
            </p>
            <p>
              {L("គណនីគំរូ", "Sample bank details")}: ABA Bank ·{" "}
              {(km && firm.nameKh) || firm.name || "Your firm"} · 000 123 456
            </p>
            {inv.notes && <p className="mt-1">{inv.notes}</p>}
          </div>
        </div>
      )}
      {/* Signatures: customer on the left, seller on the right */}
      <div className="mt-10 mb-10 grid grid-cols-2 gap-10 text-center text-xs text-neutral-600">
        <div>
          <p>
            {L("ហត្ថលេខា និងឈ្មោះអតិថិជន", "Customer's signature and name")}
          </p>
          <div className="mt-12 border-t border-neutral-300" />
        </div>
        <div>
          <p>
            {isReceipt
              ? L(
                  "ហត្ថលេខា និងឈ្មោះអ្នកទទួលប្រាក់",
                  "Received by, signature and name",
                )
              : L("ហត្ថលេខា និងឈ្មោះអ្នកលក់", "Seller's signature and name")}
          </p>
          <div className="mt-12 border-t border-neutral-300" />
        </div>
      </div>
      {/* Company details at the bottom */}
      <div className="mt-auto flex flex-row items-start gap-3 border-t-2 border-[#1b3e69] pt-4">
        {firm.logo ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img
            src={firm.logo}
            alt=""
            className="size-11 shrink-0 rounded-md object-contain"
          />
        ) : (
          <div className="flex size-11 shrink-0 items-center justify-center rounded-md bg-[#1b3e69] text-base font-bold text-white">
            {(firm.name || "Firm").slice(0, 1)}
          </div>
        )}
        <div className="grid gap-0.5 text-xs text-neutral-500">
          <p className="text-sm font-semibold text-neutral-900">
            {(km && firm.nameKh) || firm.name || "Your law firm"}
          </p>
          {firm.vatTin && (
            <p>
              {L("លេខអត្តសញ្ញាណកម្មអតប", "VAT TIN")}: {firm.vatTin}
            </p>
          )}
          <p>
            {L("អាសយដ្ឋាន", "Address")}: {firm.address}
          </p>
          <p>
            {L("ទូរស័ព្ទ", "Tel")}: {firm.phone}
            {firm.email && ` · ${firm.email}`}
          </p>
        </div>
      </div>
    </A4Page>
  );
}

