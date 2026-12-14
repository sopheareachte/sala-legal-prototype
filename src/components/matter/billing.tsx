"use client";

import { useMemo, useState } from "react";
import { addDays, format } from "date-fns";
import { Banknote, CheckCircle2, FilePlus2, Printer, Receipt as ReceiptIcon, Send, Trash2, Plus } from "lucide-react";
import { toast } from "sonner";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Switch } from "@/components/ui/switch";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Textarea } from "@/components/ui/textarea";
import { EmptyState, Field, InvoiceStatusBadge } from "@/components/common";
import { NumberTicker } from "@/components/magicui/number-ticker";
import { fmtDate, invoiceTotals, money, todayISO, toUSD, uid } from "@/lib/format";
import { useDB } from "@/lib/store";
import type { Currency, Invoice, LineItem } from "@/lib/types";
import { cn } from "@/lib/utils";

const METHODS: NonNullable<Invoice["paymentMethod"]>[] = ["ABA Pay", "KHQR", "Bank transfer", "Cash", "Cheque"];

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
    () => db.invoices.filter((i) => i.parentType === parentType && i.parentId === parentId).sort((a, b) => b.issueDate.localeCompare(a.issueDate)),
    [db.invoices, parentId, parentType]
  );
  const [editing, setEditing] = useState<Invoice | null>(null);
  const [viewing, setViewing] = useState<{ inv: Invoice; mode: "invoice" | "receipt" } | null>(null);
  const [paying, setPaying] = useState<Invoice | null>(null);
  const { nextInvoiceNumber } = useDB();

  const rate = db.firm.khrRate;
  const sum = (list: Invoice[]) => list.reduce((s, i) => s + toUSD(invoiceTotals(i).total, i.currency, rate), 0);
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
    items: (defaultItems.length ? defaultItems : [{ description: "Legal services", qty: 1, rate: 0 }]).map((i) => ({ ...i, id: uid("li") })),
  });

  return (
    <div className="grid gap-4">
      <div className="grid gap-3 sm:grid-cols-3">
        <Stat label="Billed" value={billed} />
        <Stat label="Paid" value={paid} tone="text-success" />
        <Stat label="Outstanding" value={outstanding} tone={outstanding > 0 ? "text-brand-red" : undefined} />
      </div>

      <div className="flex items-center justify-between">
        <p className="text-sm text-muted-foreground">Amounts shown in USD. Riel invoices convert at {rate.toLocaleString()} ៛ per USD.</p>
        <Button onClick={() => setEditing(newInvoice())}>
          <FilePlus2 /> New invoice
        </Button>
      </div>

      {invoices.length === 0 ? (
        <EmptyState icon={ReceiptIcon} title="No invoices yet" description="Create an invoice, send it, then record the payment to issue a receipt." />
      ) : (
        <InvoiceTable
          invoices={invoices}
          onOpen={(inv) => setViewing({ inv, mode: "invoice" })}
          onEdit={setEditing}
          onPay={setPaying}
          onReceipt={(inv) => setViewing({ inv, mode: "receipt" })}
        />
      )}

      <InvoiceEditorDialog invoice={editing} onClose={() => setEditing(null)} onSaved={(inv) => setViewing({ inv, mode: "invoice" })} />
      <PaymentDialog invoice={paying} onClose={() => setPaying(null)} onPaid={(inv) => setViewing({ inv, mode: "receipt" })} />
      <InvoicePreviewDialog data={viewing} onClose={() => setViewing(null)} />
    </div>
  );
}

function Stat({ label, value, tone }: { label: string; value: number; tone?: string }) {
  return (
    <Card className="gap-1 py-4">
      <CardContent className="px-4">
        <p className="text-xs text-muted-foreground">{label}</p>
        <p className={cn("text-2xl font-semibold", tone)}>
          $<NumberTicker value={Math.round(value)} />
        </p>
      </CardContent>
    </Card>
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
  const { patch, log, legalCase, contract } = useDB();
  return (
    <div className="rounded-xl border bg-card">
      <Table>
        <TableHeader>
          <TableRow>
            <TableHead>Invoice</TableHead>
            {showMatter && <TableHead className="hidden @6xl:table-cell">Matter</TableHead>}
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
            const matter = inv.parentType === "case" ? legalCase(inv.parentId) : contract(inv.parentId);
            return (
              <TableRow key={inv.id}>
                <TableCell>
                  <button type="button" onClick={() => onOpen(inv)} className="cursor-pointer font-mono text-[13px] font-medium hover:underline">
                    {inv.number}
                  </button>
                  <p className="text-xs text-muted-foreground">{fmtDate(inv.issueDate)}</p>
                </TableCell>
                {showMatter && (
                  <TableCell className="hidden max-w-[220px] @6xl:table-cell">
                    <a href={`#${inv.parentType}-${inv.parentId}`} className="block truncate text-sm hover:underline">
                      <span className="font-mono text-xs text-muted-foreground">{matter?.ref}</span> {matter?.title}
                    </a>
                  </TableCell>
                )}
                <TableCell className="hidden max-w-[180px] truncate @xl:table-cell">{inv.billTo}</TableCell>
                <TableCell className="hidden text-muted-foreground @3xl:table-cell">{fmtDate(inv.dueDate)}</TableCell>
                <TableCell className="text-right font-medium tabular-nums">{money(total, inv.currency)}</TableCell>
                <TableCell>
                  <InvoiceStatusBadge status={inv.status} />
                </TableCell>
                <TableCell>
                  <div className="flex justify-end gap-1">
                    {inv.status === "Draft" && (
                      <>
                        <Button size="sm" variant="ghost" onClick={() => onEdit(inv)}>
                          Edit
                        </Button>
                        <Button
                          size="sm"
                          variant="outline"
                          onClick={() => {
                            patch("invoices", inv.id, { status: "Sent" });
                            log(`Invoice ${inv.number} marked as sent to ${inv.billTo}`, "billing", `${inv.parentType}-${inv.parentId}`);
                            toast.success(`${inv.number} marked as sent`);
                          }}
                        >
                          <Send /> Mark sent
                        </Button>
                      </>
                    )}
                    {(inv.status === "Sent" || inv.status === "Overdue") && (
                      <Button size="sm" variant="outline" onClick={() => onPay(inv)}>
                        <Banknote /> Record payment
                      </Button>
                    )}
                    {inv.status === "Paid" && (
                      <Button size="sm" variant="outline" onClick={() => onReceipt(inv)}>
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
  const { upsert, remove, log, db } = useDB();
  const [draft, setDraft] = useState<Invoice | null>(invoice);
  const [lastId, setLastId] = useState(invoice?.id);
  if (invoice?.id !== lastId) {
    setLastId(invoice?.id);
    setDraft(invoice);
  }
  if (!draft) return <Dialog open={false} />;
  const exists = db.invoices.some((i) => i.id === draft.id);
  const set = <K extends keyof Invoice>(k: K, v: Invoice[K]) => setDraft({ ...draft, [k]: v });
  const setItem = (id: string, p: Partial<LineItem>) => set("items", draft.items.map((i) => (i.id === id ? { ...i, ...p } : i)));
  const t = invoiceTotals(draft);

  return (
    <Dialog open={!!invoice} onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="sm:max-w-3xl">
        <DialogHeader>
          <DialogTitle>
            {exists ? "Edit" : "New"} invoice <span className="font-mono text-muted-foreground">{draft.number}</span>
          </DialogTitle>
          <DialogDescription>Line items, currency and VAT. Saved as a draft until you mark it sent.</DialogDescription>
        </DialogHeader>
        <div className="grid gap-4 sm:grid-cols-4">
          <Field label="Bill to" className="sm:col-span-2">
            <Input value={draft.billTo} onChange={(e) => set("billTo", e.target.value)} />
          </Field>
          <Field label="Issue date">
            <Input type="date" value={draft.issueDate} onChange={(e) => set("issueDate", e.target.value)} />
          </Field>
          <Field label="Due date">
            <Input type="date" value={draft.dueDate} onChange={(e) => set("dueDate", e.target.value)} />
          </Field>
          <Field label="Currency">
            <Select value={draft.currency} onValueChange={(v) => set("currency", v as Currency)}>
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
            <Switch id="vat" checked={draft.vat} onCheckedChange={(v) => set("vat", v)} />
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
              <div key={it.id} className="grid grid-cols-[1fr_80px] gap-2 sm:grid-cols-[1fr_80px_130px_120px_36px] sm:items-center">
                <Input value={it.description} onChange={(e) => setItem(it.id, { description: e.target.value })} placeholder="e.g. Court appearance" className="col-span-2 sm:col-span-1" />
                <Input type="number" min={0} value={it.qty} onChange={(e) => setItem(it.id, { qty: Number(e.target.value) })} aria-label="Quantity" />
                <Input type="number" min={0} value={it.rate} onChange={(e) => setItem(it.id, { rate: Number(e.target.value) })} aria-label="Rate" />
                <span className="text-right text-sm tabular-nums">{money(it.qty * it.rate, draft.currency)}</span>
                <Button variant="ghost" size="icon-sm" onClick={() => set("items", draft.items.filter((i) => i.id !== it.id))} aria-label="Remove line">
                  <Trash2 />
                </Button>
              </div>
            ))}
            <Button
              variant="ghost"
              size="sm"
              className="w-fit"
              onClick={() => set("items", [...draft.items, { id: uid("li"), description: "", qty: 1, rate: 0 }])}
            >
              <Plus /> Add line
            </Button>
          </div>
          <div className="grid gap-1 border-t px-3 py-3 text-sm sm:ml-auto sm:w-72">
            <Row label="Subtotal" value={money(t.subtotal, draft.currency)} />
            {draft.vat && <Row label="VAT 10%" value={money(t.vat, draft.currency)} />}
            <Row label="Total" value={money(t.total, draft.currency)} strong />
            <Row
              label={draft.currency === "USD" ? "In riel" : "In USD"}
              value={draft.currency === "USD" ? money(t.total * db.firm.khrRate, "KHR") : money(t.total / db.firm.khrRate, "USD")}
              muted
            />
          </div>
        </div>
        <Field label="Notes on invoice">
          <Textarea rows={2} value={draft.notes ?? ""} onChange={(e) => set("notes", e.target.value)} placeholder="Payment by ABA Pay, KHQR or bank transfer to the account below." />
        </Field>
        <DialogFooter className="sm:justify-between">
          {exists ? (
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
                upsert("invoices", draft);
                if (!exists) log(`Invoice ${draft.number} created for ${draft.billTo}`, "billing", `${draft.parentType}-${draft.parentId}`);
                toast.success(`Invoice ${draft.number} saved`);
                onClose();
                onSaved?.(draft);
              }}
            >
              Save and preview
            </Button>
          </div>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

function Row({ label, value, strong, muted }: { label: string; value: string; strong?: boolean; muted?: boolean }) {
  return (
    <div className={cn("flex justify-between gap-4", strong && "text-base font-semibold", muted && "text-xs text-muted-foreground")}>
      <span>{label}</span>
      <span className="tabular-nums">{value}</span>
    </div>
  );
}

export function PaymentDialog({ invoice, onClose, onPaid }: { invoice: Invoice | null; onClose: () => void; onPaid?: (inv: Invoice) => void }) {
  const { upsert, log, nextReceiptNumber } = useDB();
  const [method, setMethod] = useState<NonNullable<Invoice["paymentMethod"]>>("ABA Pay");
  const [date, setDate] = useState(todayISO());
  if (!invoice) return <Dialog open={false} />;
  const { total } = invoiceTotals(invoice);
  return (
    <Dialog open={!!invoice} onOpenChange={(o) => !o && onClose()}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Record payment</DialogTitle>
          <DialogDescription>
            {invoice.number} · {invoice.billTo} · {money(total, invoice.currency)}
          </DialogDescription>
        </DialogHeader>
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label="Paid by">
            <Select value={method} onValueChange={(v) => setMethod(v as typeof method)}>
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
            <Input type="date" value={date} onChange={(e) => setDate(e.target.value)} />
          </Field>
        </div>
        <DialogFooter>
          <Button variant="outline" onClick={onClose}>
            Cancel
          </Button>
          <Button
            onClick={() => {
              const paid: Invoice = { ...invoice, status: "Paid", paidAt: date, paymentMethod: method, receiptNumber: nextReceiptNumber() };
              upsert("invoices", paid);
              log(`Receipt ${paid.receiptNumber} issued to ${paid.billTo}`, "billing", `${paid.parentType}-${paid.parentId}`);
              toast.success(`Payment recorded. Receipt ${paid.receiptNumber} ready.`);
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
export function InvoicePreviewDialog({ data, onClose }: { data: { inv: Invoice; mode: "invoice" | "receipt" } | null; onClose: () => void }) {
  const { db, legalCase, contract } = useDB();
  if (!data) return <Dialog open={false} />;
  const { inv, mode } = data;
  const firm = db.firm;
  const t = invoiceTotals(inv);
  const matter = inv.parentType === "case" ? legalCase(inv.parentId) : contract(inv.parentId);
  const isReceipt = mode === "receipt";
  return (
    <Dialog open={!!data} onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="sm:max-w-3xl">
        <DialogHeader className="no-print">
          <DialogTitle>{isReceipt ? "Receipt" : "Invoice"} preview</DialogTitle>
          <DialogDescription>Sample layout. Check the tax invoice rules with your accountant before using it.</DialogDescription>
        </DialogHeader>
        <div className="relative overflow-hidden rounded-lg border bg-white p-6 text-[13px] text-neutral-800 shadow-sm sm:p-8">
          {isReceipt && (
            <div className="pointer-events-none absolute top-10 right-6 rotate-12 rounded-md border-4 border-emerald-600/70 px-3 py-1 text-xl font-bold text-emerald-700/80">
              PAID
            </div>
          )}
          <div className="flex flex-col justify-between gap-4 sm:flex-row">
            <div className="flex items-start gap-3">
              {firm.logo ? (
                // eslint-disable-next-line @next/next/no-img-element
                <img src={firm.logo} alt="" className="size-14 rounded-md object-contain" />
              ) : (
                <div className="flex size-14 items-center justify-center rounded-md bg-[#032ea1] text-lg font-bold text-white">
                  {(firm.name || "Firm").slice(0, 1)}
                </div>
              )}
              <div>
                <p className="text-base font-semibold text-neutral-900">{firm.name || "Your law firm"}</p>
                {firm.nameKh && <p className="font-khmer text-xs">{firm.nameKh}</p>}
                <p className="max-w-xs text-xs text-neutral-500">{firm.address}</p>
                <p className="text-xs text-neutral-500">
                  {firm.phone} {firm.email && `· ${firm.email}`}
                </p>
                {firm.vatTin && <p className="text-xs text-neutral-500">VAT TIN: {firm.vatTin}</p>}
              </div>
            </div>
            <div className="sm:text-right">
              <p className="text-2xl font-bold tracking-tight text-[#032ea1]">{isReceipt ? "RECEIPT" : inv.vat ? "TAX INVOICE" : "INVOICE"}</p>
              <p className="font-khmer text-xs text-neutral-500">{isReceipt ? "បង្កាន់ដៃទទួលប្រាក់" : "វិក្កយបត្រ"}</p>
              <p className="mt-2 font-mono text-sm">{isReceipt ? inv.receiptNumber : inv.number}</p>
              <p className="text-xs text-neutral-500">
                {isReceipt ? `Paid ${fmtDate(inv.paidAt)} by ${inv.paymentMethod}` : `Issued ${fmtDate(inv.issueDate)} · Due ${fmtDate(inv.dueDate)}`}
              </p>
              {isReceipt && <p className="text-xs text-neutral-500">For invoice {inv.number}</p>}
            </div>
          </div>
          <div className="mt-6 grid gap-4 sm:grid-cols-2">
            <div>
              <p className="text-[11px] tracking-wide text-neutral-500 uppercase">{isReceipt ? "Received from" : "Bill to"}</p>
              <p className="font-medium text-neutral-900">{inv.billTo}</p>
            </div>
            <div>
              <p className="text-[11px] tracking-wide text-neutral-500 uppercase">Matter</p>
              <p className="font-medium text-neutral-900">
                {matter?.ref} · {matter?.title}
              </p>
            </div>
          </div>
          <table className="mt-6 w-full">
            <thead>
              <tr className="border-b border-neutral-300 text-left text-[11px] text-neutral-500 uppercase">
                <th className="py-2 font-medium">Description</th>
                <th className="py-2 text-right font-medium">Qty</th>
                <th className="py-2 text-right font-medium">Rate</th>
                <th className="py-2 text-right font-medium">Amount</th>
              </tr>
            </thead>
            <tbody>
              {inv.items.map((i) => (
                <tr key={i.id} className="border-b border-neutral-100">
                  <td className="py-2 pr-2">{i.description}</td>
                  <td className="py-2 text-right tabular-nums">{i.qty}</td>
                  <td className="py-2 text-right tabular-nums">{money(i.rate, inv.currency)}</td>
                  <td className="py-2 text-right tabular-nums">{money(i.qty * i.rate, inv.currency)}</td>
                </tr>
              ))}
            </tbody>
          </table>
          <div className="mt-4 ml-auto grid w-full max-w-72 gap-1">
            <div className="flex justify-between">
              <span>Subtotal</span>
              <span className="tabular-nums">{money(t.subtotal, inv.currency)}</span>
            </div>
            {inv.vat && (
              <div className="flex justify-between">
                <span>VAT 10%</span>
                <span className="tabular-nums">{money(t.vat, inv.currency)}</span>
              </div>
            )}
            <div className="flex justify-between border-t border-neutral-300 pt-1 text-base font-semibold text-neutral-900">
              <span>{isReceipt ? "Amount received" : "Total due"}</span>
              <span className="tabular-nums">{money(t.total, inv.currency)}</span>
            </div>
            <div className="flex justify-between text-xs text-neutral-500">
              <span>Equivalent at {firm.khrRate.toLocaleString()} ៛/USD</span>
              <span className="tabular-nums">
                {inv.currency === "USD" ? money(t.total * firm.khrRate, "KHR") : money(t.total / firm.khrRate, "USD")}
              </span>
            </div>
          </div>
          {!isReceipt && (
            <div className="mt-6 flex flex-col gap-4 rounded-md bg-neutral-50 p-4 sm:flex-row sm:items-center">
              <div className="grid size-20 shrink-0 grid-cols-5 gap-0.5 rounded bg-white p-1.5 ring-1 ring-neutral-200" aria-label="Sample KHQR code">
                {Array.from({ length: 25 }).map((_, k) => (
                  <span key={k} className={cn("rounded-[1px]", (k * 7 + inv.number.length) % 3 === 0 || [0, 4, 20].includes(k) ? "bg-neutral-900" : "bg-white")} />
                ))}
              </div>
              <div className="text-xs text-neutral-600">
                <p className="font-medium text-neutral-900">Pay by KHQR, ABA Pay or bank transfer</p>
                <p>Sample bank details: ABA Bank · {firm.name || "Your firm"} · 000 123 456</p>
                {inv.notes && <p className="mt-1">{inv.notes}</p>}
              </div>
            </div>
          )}
          <div className="mt-8 grid grid-cols-2 gap-8 text-xs text-neutral-500">
            <div className="border-t border-neutral-300 pt-1">{isReceipt ? "Received by" : "Prepared by"}</div>
            <div className="border-t border-neutral-300 pt-1">Client</div>
          </div>
        </div>
        <DialogFooter className="no-print">
          <Badge variant="outline" className="mr-auto hidden sm:inline-flex">
            Sample only
          </Badge>
          <Button variant="outline" onClick={() => toast("In the real app this downloads a PDF or opens the print dialog.")}>
            <Printer /> Download PDF
          </Button>
          <Button onClick={onClose}>Done</Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
