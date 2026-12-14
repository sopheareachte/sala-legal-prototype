"use client";

import { useMemo, useState } from "react";
import { addDays, format } from "date-fns";
import {
  Banknote,
  BadgeCheck,
  CheckCircle2,
  Clock3,
  Undo2,
  FilePlus2,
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
  invoiceTotals,
  khmerDate,
  khNum,
  money,
  todayISO,
  toUSD,
  uid,
} from "@/lib/format";
import { awaitingApproval, useDB } from "@/lib/store";
import { needsApproval } from "@/lib/permissions";
import type { Currency, Invoice, InvoiceLang, LineItem } from "@/lib/types";
import { cn } from "@/lib/utils";
import { A4Page } from "./a4-page";
import { ShareInvoiceBar } from "./share-invoice";

const METHODS: NonNullable<Invoice["paymentMethod"]>[] = [
  "ABA Pay",
  "KHQR",
  "Bank transfer",
  "Cash",
  "Cheque",
];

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
  const { db } = useDB();
  const invoices = useMemo(
    () =>
      db.invoices
        .filter((i) => i.parentType === parentType && i.parentId === parentId)
        .sort((a, b) => b.issueDate.localeCompare(a.issueDate)),
    [db.invoices, parentId, parentType],
  );
  const [editing, setEditing] = useState<Invoice | null>(null);
  const [viewing, setViewing] = useState<{
    inv: Invoice;
    mode: "invoice" | "receipt";
  } | null>(null);
  const [paying, setPaying] = useState<Invoice | null>(null);
  const { nextInvoiceNumber, can } = useDB();

  const rate = db.firm.khrRate;
  const sum = (list: Invoice[]) =>
    list.reduce(
      (s, i) => s + toUSD(invoiceTotals(i).total, i.currency, rate),
      0,
    );
  const billed = sum(invoices.filter((i) => i.status !== "Draft"));
  const paid = sum(invoices.filter((i) => i.status === "Paid"));
  const outstanding = billed - paid;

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
        <Stat label="Billed" value={billed} />
        <Stat label="Paid" value={paid} tone="text-success" />
        <Stat
          label="Outstanding"
          value={outstanding}
          tone={outstanding > 0 ? "text-warning-foreground" : undefined}
        />
      </div>

      <div className="flex items-center justify-between">
        <p className="text-sm text-muted-foreground">
          Amounts shown in USD. Riel invoices convert at {rate.toLocaleString()}{" "}
          ៛ per USD.
        </p>
        {can("billing.create") && (
          <Button onClick={() => setEditing(newInvoice())}>
            <FilePlus2 /> New invoice
          </Button>
        )}
      </div>

      {invoices.length === 0 ? (
        <EmptyState
          icon={ReceiptIcon}
          title="No invoices yet"
          description="Create an invoice, send it, then record the payment to issue a receipt."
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
        onPaid={(inv) => setViewing({ inv, mode: "receipt" })}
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
        <p className={cn("text-2xl font-semibold", tone)}>
          ${(Math.round(value)).toLocaleString("en-US")}
        </p>
      </CardContent>
    </Card>
  );
}

/** Shows where an invoice drafted by an assistant or staff member stands. */
export function ApprovalBadge({ inv }: { inv: Invoice }) {
  const { staff } = useDB();
  const a = inv.approval;
  if (!a) return null;
  if (a.state === "pending")
    return (
      <span className="mt-1 flex items-center gap-1 text-[11px] font-medium text-warning-foreground">
        <Clock3 className="size-3.5" /> Waiting for approval
      </span>
    );
  if (a.state === "returned")
    return (
      <span className="mt-1 flex items-center gap-1 text-[11px] font-medium text-destructive">
        <Undo2 className="size-3.5" /> Returned for changes
      </span>
    );
  return (
    <span className="mt-1 flex items-center gap-1 text-[11px] text-success">
      <BadgeCheck className="size-3.5" /> Approved{a.by ? ` by ${staff(a.by)?.name.split(" ").slice(-1)[0]}` : ""}
    </span>
  );
}

/** Who can sign off this invoice: the lawyers on its case or contract, or a partner. */
export function useApprovers(inv: Invoice) {
  const { db } = useDB();
  const lawyerIds =
    (inv.parentType === "case" ? db.cases.find((c) => c.id === inv.parentId) : db.contracts.find((c) => c.id === inv.parentId))?.lawyerIds ?? [];
  const names = lawyerIds
    .map((id) => db.staff.find((s) => s.id === id))
    .filter((s) => s && s.access === "Attorney")
    .map((s) => s!.name);
  return names.length ? `${names.join(" or ")}, or a partner` : "a partner";
}

function ReturnInvoiceDialog({ inv, onClose }: { inv: Invoice | null; onClose: () => void }) {
  const { returnInvoice } = useDB();
  const [note, setNote] = useState("");
  return (
    <Dialog open={!!inv} onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>Return {inv?.number} for changes</DialogTitle>
          <DialogDescription>Say what needs fixing. The person who drafted it sees your note when they open it.</DialogDescription>
        </DialogHeader>
        <Textarea rows={3} value={note} onChange={(e) => setNote(e.target.value)} placeholder="e.g. Use the agreed fixed fee of $1,500 for the hearing." autoFocus />
        <DialogFooter>
          <Button variant="outline" onClick={onClose}>
            Cancel
          </Button>
          <Button
            disabled={!note.trim()}
            onClick={() => {
              if (inv && returnInvoice(inv.id, note.trim())) toast(`${inv.number} returned with your note`);
              setNote("");
              onClose();
            }}
          >
            <Undo2 /> Return
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

/** Approve and Return buttons, for an attorney or partner looking at a waiting invoice. */
export function ApprovalActions({ inv, size = "sm" }: { inv: Invoice; size?: "sm" | "default" }) {
  const { canApprove, approveInvoice } = useDB();
  const [returning, setReturning] = useState<Invoice | null>(null);
  if (inv.approval?.state !== "pending" || !canApprove(inv)) return null;
  return (
    <>
      <Button size={size} variant="ghost" onClick={() => setReturning(inv)}>
        <Undo2 /> Return
      </Button>
      <Button
        size={size}
        onClick={() => {
          if (approveInvoice(inv.id)) toast.success(`${inv.number} approved`, { description: "It can now be downloaded and sent." });
        }}
      >
        <BadgeCheck /> Approve
      </Button>
      <ReturnInvoiceDialog inv={returning} onClose={() => setReturning(null)} />
    </>
  );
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
  const { patch, log, legalCase, contract, can } = useDB();
  const edit = can("billing.create");
  const send = can("billing.send");
  return (
    <div className="rounded-lg border bg-card">
      <Table>
        <TableHeader>
          <TableRow>
            <TableHead>Invoice</TableHead>
            {showMatter && (
              <TableHead className="hidden @6xl:table-cell">Matter</TableHead>
            )}
            <TableHead className="hidden @xl:table-cell">Bill to</TableHead>
            <TableHead className="hidden @3xl:table-cell">Due</TableHead>
            <TableHead className="text-right">Total</TableHead>
            <TableHead>Status</TableHead>
            <TableHead className="text-right">Actions</TableHead>
          </TableRow>
        </TableHeader>
        <TableBody>
          {invoices.map((inv) => {
            const { total } = invoiceTotals(inv);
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
                <TableCell className="text-right font-medium tabular-nums">
                  {money(total, inv.currency)}
                </TableCell>
                <TableCell>
                  <InvoiceStatusBadge status={inv.status} />
                  <ApprovalBadge inv={inv} />
                  {(() => {
                    const last = inv.shares?.filter((x) => x.via !== "Copied" && x.via !== "Other" && !x.receipt).at(-1);
                    return last && !awaitingApproval(inv) ? (
                      <p className="mt-1 text-[11px] text-muted-foreground">via {last.via}</p>
                    ) : null;
                  })()}
                </TableCell>
                <TableCell>
                  <div className="flex justify-end gap-1">
                    {inv.status === "Draft" && <ApprovalActions inv={inv} />}
                    {edit && inv.status === "Draft" && (
                      <>
                        <Button
                          size="sm"
                          variant="ghost"
                          onClick={() => onEdit(inv)}
                        >
                          Edit
                        </Button>
                        {send && !awaitingApproval(inv) && (
                        <Button
                          size="sm"
                          variant="outline"
                          onClick={() => {
                            patch("invoices", inv.id, { status: "Sent" });
                            log(
                              `Invoice ${inv.number} marked as sent to ${inv.billTo}`,
                              "billing",
                              `${inv.parentType}-${inv.parentId}`,
                            );
                            toast.success(`${inv.number} marked as sent`);
                          }}
                        >
                          <Send /> Mark sent
                        </Button>
                        )}
                      </>
                    )}
                    {send &&
                      (inv.status === "Sent" || inv.status === "Overdue") && (
                        <Button
                          size="sm"
                          variant="outline"
                          onClick={() => onPay(inv)}
                        >
                          <Banknote /> Record payment
                        </Button>
                      )}
                    {inv.status === "Paid" && (
                      <Button
                        size="sm"
                        variant="outline"
                        onClick={() => onReceipt(inv)}
                      >
                        <ReceiptIcon /> Receipt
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

export function InvoiceEditorDialog({
  invoice,
  onClose,
  onSaved,
}: {
  invoice: Invoice | null;
  onClose: () => void;
  onSaved?: (inv: Invoice) => void;
}) {
  const { upsert, remove, log, db, access, can, staff } = useDB();
  const [draft, setDraft] = useState<Invoice | null>(invoice);
  const asks = needsApproval(access);
  const [lastId, setLastId] = useState(invoice?.id);
  if (invoice?.id !== lastId) {
    setLastId(invoice?.id);
    setDraft(invoice);
  }
  if (!draft) return <Dialog open={false} />;
  const exists = db.invoices.some((i) => i.id === draft.id);
  const set = <K extends keyof Invoice>(k: K, v: Invoice[K]) =>
    setDraft({ ...draft, [k]: v });
  const setItem = (id: string, p: Partial<LineItem>) =>
    set(
      "items",
      draft.items.map((i) => (i.id === id ? { ...i, ...p } : i)),
    );
  const t = invoiceTotals(draft);

  return (
    <Dialog open={!!invoice} onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="sm:max-w-3xl">
        <DialogHeader>
          <DialogTitle>
            {exists ? "Edit" : "New"} invoice{" "}
            <span className="font-mono text-muted-foreground">
              {draft.number}
            </span>
          </DialogTitle>
          <DialogDescription>
            {asks
              ? "Line items, currency and VAT. When you save, it goes to an attorney or partner to approve before anyone can download or send it."
              : "Line items, currency and VAT. Saved as a draft until you mark it sent."}
          </DialogDescription>
        </DialogHeader>
        {draft.approval?.state === "returned" && (
          <div className="rounded-lg border border-warning/40 bg-warning/10 px-3 py-2 text-sm">
            <p className="font-medium">
              Returned by {staff(draft.approval.by)?.name ?? "an approver"}
            </p>
            <p className="text-muted-foreground">{draft.approval.note}</p>
          </div>
        )}
        <div className="grid gap-4 sm:grid-cols-4">
          <Field label="Bill to" className="sm:col-span-2">
            <Input
              value={draft.billTo}
              onChange={(e) => set("billTo", e.target.value)}
            />
          </Field>
          <Field label="Issue date">
            <Input
              type="date"
              value={draft.issueDate}
              onChange={(e) => set("issueDate", e.target.value)}
            />
          </Field>
          <Field label="Due date">
            <Input
              type="date"
              value={draft.dueDate}
              onChange={(e) => set("dueDate", e.target.value)}
            />
          </Field>
          <Field label="Currency">
            <Select
              value={draft.currency}
              onValueChange={(v) => set("currency", v as Currency)}
            >
              <SelectTrigger>
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="USD">US dollar (USD)</SelectItem>
                <SelectItem value="KHR">Khmer riel (KHR ៛)</SelectItem>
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
              Add VAT 10%
            </label>
          </div>
        </div>

        <div className="rounded-lg border">
          <div className="hidden grid-cols-[1fr_80px_130px_120px_36px] gap-2 border-b bg-muted/40 px-3 py-2 text-xs text-muted-foreground sm:grid">
            <span>Description</span>
            <span>Qty / hrs</span>
            <span>Rate ({draft.currency})</span>
            <span className="text-right">Amount</span>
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
                  placeholder="e.g. Court appearance"
                  className="col-span-2 sm:col-span-1"
                />
                <Input
                  type="number"
                  min={0}
                  value={it.qty}
                  onChange={(e) =>
                    setItem(it.id, { qty: Number(e.target.value) })
                  }
                  aria-label="Quantity"
                />
                <Input
                  type="number"
                  min={0}
                  value={it.rate}
                  onChange={(e) =>
                    setItem(it.id, { rate: Number(e.target.value) })
                  }
                  aria-label="Rate"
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
                  aria-label="Remove line"
                >
                  <Trash2 />
                </Button>
              </div>
            ))}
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
              <Plus /> Add line
            </Button>
          </div>
          <div className="grid gap-1 border-t px-3 py-3 text-sm sm:ml-auto sm:w-72">
            <Row label="Subtotal" value={money(t.subtotal, draft.currency)} />
            {draft.vat && (
              <Row label="VAT 10%" value={money(t.vat, draft.currency)} />
            )}
            <Row label="Total" value={money(t.total, draft.currency)} strong />
            <Row
              label={draft.currency === "USD" ? "In riel" : "In USD"}
              value={
                draft.currency === "USD"
                  ? money(t.total * db.firm.khrRate, "KHR")
                  : money(t.total / db.firm.khrRate, "USD")
              }
              muted
            />
          </div>
        </div>
        <Field label="Notes on invoice">
          <Textarea
            rows={2}
            value={draft.notes ?? ""}
            onChange={(e) => set("notes", e.target.value)}
            placeholder="Payment by ABA Pay, KHQR or bank transfer to the account below."
          />
        </Field>
        <DialogFooter className="sm:justify-between">
          {exists && can("billing.delete") ? (
            <Button
              variant="ghost"
              className="text-destructive"
              onClick={() => {
                remove("invoices", draft.id);
                onClose();
                toast("Invoice deleted");
              }}
            >
              <Trash2 /> Delete draft
            </Button>
          ) : (
            <span />
          )}
          <div className="flex gap-2">
            <Button variant="outline" onClick={onClose}>
              Cancel
            </Button>
            <Button
              onClick={() => {
                if (!draft.billTo.trim()) return toast.error("Add who the invoice is for");
                if (!draft.items.some((i) => i.description.trim() && i.qty * i.rate > 0))
                  return toast.error("Add at least one line with an amount");
                if (!upsert("invoices", draft)) return;
                if (!exists)
                  log(
                    `Invoice ${draft.number} created for ${draft.billTo}`,
                    "billing",
                    `${draft.parentType}-${draft.parentId}`,
                  );
                toast.success(
                  asks ? `${draft.number} sent for approval` : `Invoice ${draft.number} saved`,
                  asks ? { description: "You can preview it now. Download and sending open once it's approved." } : undefined,
                );
                onClose();
                onSaved?.(draft);
              }}
            >
              {asks ? "Save and send for approval" : "Save and preview"}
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

export function PaymentDialog({
  invoice,
  onClose,
  onPaid,
}: {
  invoice: Invoice | null;
  onClose: () => void;
  onPaid?: (inv: Invoice) => void;
}) {
  const { upsert, log, nextReceiptNumber } = useDB();
  const [method, setMethod] =
    useState<NonNullable<Invoice["paymentMethod"]>>("ABA Pay");
  const [date, setDate] = useState(todayISO());
  if (!invoice) return <Dialog open={false} />;
  const { total } = invoiceTotals(invoice);
  return (
    <Dialog open={!!invoice} onOpenChange={(o) => !o && onClose()}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Record payment</DialogTitle>
          <DialogDescription>
            {invoice.number} · {invoice.billTo} ·{" "}
            {money(total, invoice.currency)}
          </DialogDescription>
        </DialogHeader>
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label="Paid by">
            <Select
              value={method}
              onValueChange={(v) => setMethod(v as typeof method)}
            >
              <SelectTrigger>
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {METHODS.map((m) => (
                  <SelectItem key={m} value={m}>
                    {m}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </Field>
          <Field label="Payment date">
            <Input
              type="date"
              value={date}
              onChange={(e) => setDate(e.target.value)}
            />
          </Field>
        </div>
        <DialogFooter>
          <Button variant="outline" onClick={onClose}>
            Cancel
          </Button>
          <Button
            onClick={() => {
              const paid: Invoice = {
                ...invoice,
                status: "Paid",
                paidAt: date,
                paymentMethod: method,
                receiptNumber: nextReceiptNumber(),
              };
              upsert("invoices", paid);
              log(
                `Receipt ${paid.receiptNumber} issued to ${paid.billTo}`,
                "billing",
                `${paid.parentType}-${paid.parentId}`,
              );
              toast.success(
                `Payment recorded. Receipt ${paid.receiptNumber} ready.`,
              );
              onClose();
              onPaid?.(paid);
            }}
          >
            <CheckCircle2 /> Mark paid and issue receipt
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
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
  data: { inv: Invoice; mode: "invoice" | "receipt" } | null;
  onClose: () => void;
}) {
  const { db } = useDB();
  const [lang, setLang] = useState<InvoiceLang | null>(null);
  if (!data) return <Dialog open={false} />;
  const current = lang ?? db.firm.invoiceLang;
  const inv = db.invoices.find((i) => i.id === data.inv.id) ?? data.inv;
  const locked = data.mode === "invoice" && awaitingApproval(inv);
  return (
    <Dialog
      open={!!data}
      onOpenChange={(o) => {
        if (!o) {
          setLang(null);
          onClose();
        }
      }}
    >
      <DialogContent className="sm:max-w-[860px]">
        <DialogHeader className="no-print">
          <DialogTitle>
            {data.mode === "receipt" ? "Receipt" : "Invoice"} preview
          </DialogTitle>
          <DialogDescription>
            {current === db.firm.invoiceLang
              ? `Printed in ${current === "km" ? "Khmer" : "English"}, as set in Firm settings. You can switch for this copy.`
              : `Printed in ${current === "km" ? "Khmer" : "English"} for this copy. Firm settings use ${db.firm.invoiceLang === "km" ? "Khmer" : "English"}.`}
          </DialogDescription>
        </DialogHeader>
        <div className="no-print flex flex-wrap items-center gap-2">
          <div
            role="radiogroup"
            aria-label="Invoice language"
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
          {current === "en" && data.inv.vat && (
            <p className="text-xs text-warning-foreground">
              Tax invoices must be in Khmer under GDT rules. Use English for a
              client copy.
            </p>
          )}
        </div>
        {locked && <LockedNote inv={inv} />}
        <div className="relative">
          <InvoiceSheet inv={inv} mode={data.mode} lang={current} />
          {locked && (
            <div className="pointer-events-none absolute inset-0 flex items-center justify-center overflow-hidden">
              <span className="-rotate-[28deg] rounded-lg border-4 border-warning/60 px-6 py-2 text-3xl font-bold tracking-widest text-warning/60 uppercase sm:text-5xl">
                Preview only
              </span>
            </div>
          )}
        </div>
        <ShareInvoiceBar inv={inv} receipt={data.mode === "receipt"} lang={current} />
        <DialogFooter className="no-print">
          <Badge variant="outline" className="mr-auto hidden sm:inline-flex">
            Sample only
          </Badge>
          {locked && <ApprovalActions inv={inv} size="default" />}
          <Button
            variant="outline"
            disabled={locked}
            title={locked ? "Opens once an attorney or partner approves it" : undefined}
            onClick={() =>
              toast(
                "In the real app this downloads a PDF or opens the print dialog.",
              )
            }
          >
            <Printer /> Download PDF
          </Button>
          <Button
            onClick={() => {
              setLang(null);
              onClose();
            }}
          >
            Done
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

function LockedNote({ inv }: { inv: Invoice }) {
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
          <p className="font-medium">Returned for changes by {staff(a.by)?.name ?? "an approver"}</p>
          <p className="text-muted-foreground">{a.note}</p>
        </>
      ) : (
        <>
          <p className="font-medium">Waiting for approval from {who}</p>
          <p className="text-muted-foreground">
            Drafted by {a.requestedBy === me.id ? "you" : (staff(a.requestedBy)?.name ?? "a team member")}. It can be previewed, but not downloaded or sent until it is approved.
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
}: {
  inv: Invoice;
  mode: "invoice" | "receipt";
  lang: InvoiceLang;
}) {
  const { db, legalCase, contract, client: clientById } = useDB();
  const client = inv.clientId ? clientById(inv.clientId) : undefined;
  const firm = db.firm;
  const t = invoiceTotals(inv);
  const matter =
    inv.parentType === "case"
      ? legalCase(inv.parentId)
      : contract(inv.parentId);
  const isReceipt = mode === "receipt";
  const km = lang === "km";
  const L = (kh: string, en: string) => (km ? kh : en);
  const date = (iso?: string) => (km ? khShortDate(iso) : fmtDate(iso));
  const head = km
    ? "font-moul"
    : "font-serif font-bold uppercase tracking-wide";
  return (
    <A4Page
      sheetClassName={cn(
        "invoice-sheet relative flex flex-col overflow-hidden px-[56px] py-[48px] text-[13px] text-neutral-800",
        !km && "invoice-en",
      )}
    >
      {isReceipt && (
        <div className="pointer-events-none absolute top-24 right-6 rotate-12 rounded-md border-4 border-[#1d754c]/70 px-3 py-1 text-xl font-bold text-[#1d754c]/80">
          {L("បានបង់", "PAID")}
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
              {isReceipt ? inv.receiptNumber : inv.number}
            </span>
          </p>
          {isReceipt ? (
            <>
              <p>
                <span className="text-neutral-500">
                  {L("កាលបរិច្ឆេទ", "Date")}:
                </span>{" "}
                {date(inv.paidAt)}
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
                  ? (PAY_KH[inv.paymentMethod ?? ""] ?? inv.paymentMethod)
                  : inv.paymentMethod}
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
        <div className="flex justify-between gap-3">
          <span>
            {inv.vat
              ? L("សរុប (មិនរួម អតប)", "Subtotal (excl. VAT)")
              : L("សរុប", "Subtotal")}
          </span>
          <span className="tabular-nums">
            {money(t.subtotal, inv.currency)}
          </span>
        </div>
        {inv.vat && (
          <div className="flex justify-between gap-3">
            <span>{L("អតប ១០%", "VAT 10%")}</span>
            <span className="tabular-nums">{money(t.vat, inv.currency)}</span>
          </div>
        )}
        <div className="flex justify-between gap-3 border-t border-neutral-300 pt-1 text-base font-semibold text-neutral-900">
          <span>
            {isReceipt ? L("ប្រាក់បានទទួល", "Received") : L("សរុបរួម", "Total")}
          </span>
          <span className="tabular-nums">{money(t.total, inv.currency)}</span>
        </div>
        {inv.currency === "USD" && (
          <>
            <div className="flex justify-between gap-3 font-semibold text-neutral-900">
              <span>{L("សរុបជាប្រាក់រៀល", "Total in riel")}</span>
              <span className="tabular-nums">
                {money(Math.round(t.total * firm.khrRate), "KHR")}
              </span>
            </div>
            {inv.vat && (
              <div className="flex justify-between gap-3 text-xs text-neutral-500">
                <span>{L("អតប ជាប្រាក់រៀល", "VAT in riel")}</span>
                <span className="tabular-nums">
                  {money(Math.round(t.vat * firm.khrRate), "KHR")}
                </span>
              </div>
            )}
          </>
        )}
        <div className="flex justify-between gap-3 text-xs text-neutral-500">
          <span>{L("អត្រាប្ដូរប្រាក់", "Exchange rate")}</span>
          <span className="tabular-nums">
            1 USD = {firm.khrRate.toLocaleString()} ៛
          </span>
        </div>
      </div>
      {!isReceipt && (
        <div className="mt-6 flex flex-row items-center gap-4 rounded-md bg-neutral-50 p-4">
          <div
            className="grid size-20 shrink-0 grid-cols-5 gap-0.5 rounded bg-white p-1.5 ring-1 ring-neutral-200"
            aria-label="Sample KHQR code"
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
