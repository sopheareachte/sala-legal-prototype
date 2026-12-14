"use client";

import { useMemo, useState } from "react";
import { addDays, format, startOfMonth, subMonths } from "date-fns";
import {
  Clock3,
  FilePlus2,
  Receipt,
  Search,
  } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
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
  SelectGroup,
  SelectItem,
  SelectLabel,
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
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { EmptyState, Field, PageHeader } from "@/components/common";
import {
  InvoiceEditorDialog,
  InvoicePreviewDialog,
  InvoiceTable,
  PaymentDialog,
} from "@/components/matter/billing";
import {
  fmtDate,
  invoiceTotals,
  money,
  toUSD,
  todayISO,
  uid,
} from "@/lib/format";
import { awaitingApproval, useDB } from "@/lib/store";
import { needsApproval } from "@/lib/permissions";
import type { Invoice } from "@/lib/types";
import { cn } from "@/lib/utils";

export function BillingView() {
  const { db, me, access, legalCase, contract, can, canApprove } = useDB();
  const rate = db.firm.khrRate;
  const usd = (inv: Invoice) =>
    toUSD(invoiceTotals(inv).total, inv.currency, rate);

  const [status, setStatus] = useState("all");
  const [currency, setCurrency] = useState("all");
  const [q, setQ] = useState("");
  const [editing, setEditing] = useState<Invoice | null>(null);
  const [paying, setPaying] = useState<Invoice | null>(null);
  const [preview, setPreview] = useState<{
    inv: Invoice;
    mode: "invoice" | "receipt";
  } | null>(null);
  const [picking, setPicking] = useState(false);

  const monthKey = format(new Date(), "yyyy-MM");
  const kpis = useMemo(() => {
    const billed = db.invoices
      .filter((i) => i.status !== "Draft" && i.issueDate.startsWith(monthKey))
      .reduce((s, i) => s + usd(i), 0);
    const collected = db.invoices
      .filter((i) => i.status === "Paid" && i.paidAt?.startsWith(monthKey))
      .reduce((s, i) => s + usd(i), 0);
    const outstanding = db.invoices
      .filter((i) => i.status === "Sent" || i.status === "Overdue")
      .reduce((s, i) => s + usd(i), 0);
    const overdue = db.invoices.filter((i) => i.status === "Overdue").length;
    return { billed, collected, outstanding, overdue };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [db.invoices, monthKey, rate]);

  const chart = useMemo(() => {
    const months = Array.from({ length: 6 }, (_, i) =>
      startOfMonth(subMonths(new Date(), 5 - i)),
    );
    return months.map((m) => {
      const key = format(m, "yyyy-MM");
      return {
        label: format(m, "MMM"),
        billed: db.invoices
          .filter((i) => i.status !== "Draft" && i.issueDate.startsWith(key))
          .reduce((s, i) => s + usd(i), 0),
        collected: db.invoices
          .filter((i) => i.status === "Paid" && i.paidAt?.startsWith(key))
          .reduce((s, i) => s + usd(i), 0),
      };
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [db.invoices, rate]);
  const max = Math.max(1, ...chart.flatMap((c) => [c.billed, c.collected]));

  const matterLabel = (inv: Invoice) =>
    (inv.parentType === "case"
      ? legalCase(inv.parentId)?.ref
      : contract(inv.parentId)?.ref) ?? "";
  const pending = db.invoices.filter((i) => i.approval?.state === "pending");
  const toApprove = pending.filter((i) => canApprove(i));
  const mineWaiting = needsApproval(access)
    ? db.invoices.filter((i) => i.createdBy === me?.id && awaitingApproval(i))
    : [];
  const returnedMine = mineWaiting.filter((i) => i.approval?.state === "returned");
  const matchStatus = (i: Invoice) =>
    status === "all" ||
    (status === "approval" ? i.approval?.state === "pending" : status === "returned" ? i.approval?.state === "returned" : i.status === status);
  const invoices = db.invoices
    .filter(matchStatus)
    .filter((i) => currency === "all" || i.currency === currency)
    .filter((i) =>
      [i.number, i.billTo, matterLabel(i)].some((x) =>
        x.toLowerCase().includes(q.toLowerCase()),
      ),
    )
    .sort((a, b) => b.issueDate.localeCompare(a.issueDate));
  const receipts = db.invoices
    .filter((i) => i.status === "Paid" && i.receiptNumber)
    .sort((a, b) => (b.paidAt ?? "").localeCompare(a.paidAt ?? ""));

  const stats = [
    {
      label: "Billed this month",
      value: kpis.billed,
      money: true,
    },
    {
      label: "Collected this month",
      value: kpis.collected,
      money: true,
    },
    {
      label: "Outstanding",
      value: kpis.outstanding,
      money: true,
    },
    {
      label: "Overdue invoices",
      value: kpis.overdue,
      money: false,
    },
  ];

  return (
    <div>
      <PageHeader
        title="Billing"
        kh="វិក្កយបត្រ"
        description="Every invoice and receipt across cases and contracts. Totals are shown in US dollars, with riel converted at the firm's rate."
        actions={
          can("billing.create") && (
            <Button onClick={() => setPicking(true)}>
              <FilePlus2 /> New invoice
            </Button>
          )
        }
      />

      <div className="mb-6 grid grid-cols-2 gap-3 lg:grid-cols-4">
        {stats.map((s) => (
          <div key={s.label}>
            <Card className="gap-1 py-4">
              <CardContent className="px-4">
                <p className="text-sm text-muted-foreground">{s.label}</p>
                <p
                  className={cn(
                    "text-2xl font-semibold tracking-tight tabular-nums",
                    !s.money && s.value > 0 && "text-destructive",
                  )}
                >
                  {s.money && "$"}
                  {(Math.round(s.value)).toLocaleString("en-US")}
                </p>
              </CardContent>
            </Card>
          </div>
        ))}
      </div>

      {(toApprove.length > 0 || mineWaiting.length > 0) && (
        <div className="mb-6 flex flex-col gap-3 rounded-lg border border-warning/40 bg-warning/10 p-4 sm:flex-row sm:items-center">
          <Clock3 className="size-5 shrink-0 text-warning-foreground" />
          <div className="flex-1 text-sm">
            {toApprove.length > 0 ? (
              <>
                <p className="font-medium">
                  {toApprove.length} {toApprove.length === 1 ? "invoice is" : "invoices are"} waiting for your approval
                </p>
                <p className="text-muted-foreground">
                  Drafted by an assistant or staff member. Preview each one, then approve it or send it back with a note.
                </p>
              </>
            ) : (
              <>
                <p className="font-medium">
                  {returnedMine.length > 0
                    ? `${returnedMine.length} of your ${returnedMine.length === 1 ? "invoices was" : "invoices were"} sent back for changes`
                    : `${mineWaiting.length} of your ${mineWaiting.length === 1 ? "invoices is" : "invoices are"} with an attorney or partner`}
                </p>
                <p className="text-muted-foreground">
                  You can download and send an invoice once it is approved. Returned invoices show the reason.
                </p>
              </>
            )}
          </div>
          <Button
            variant="outline"
            size="sm"
            className="w-fit"
            onClick={() => setStatus(toApprove.length > 0 ? "approval" : returnedMine.length > 0 ? "returned" : "approval")}
          >
            Show {toApprove.length > 0 ? "them" : "mine"}
          </Button>
        </div>
      )}

      <div className="grid gap-6 2xl:grid-cols-[1fr_340px]">
        <Tabs defaultValue="invoices" className="min-w-0">
          <TabsList>
            <TabsTrigger value="invoices">
              Invoices ({db.invoices.length})
            </TabsTrigger>
            <TabsTrigger value="receipts">
              Receipts ({receipts.length})
            </TabsTrigger>
          </TabsList>
          <TabsContent value="invoices" className="grid gap-3">
            <div className="flex flex-col gap-2 sm:flex-row">
              <div className="relative flex-1">
                <Search className="absolute top-2.5 left-2.5 size-4 text-muted-foreground" />
                <Input
                  className="pl-8"
                  value={q}
                  onChange={(e) => setQ(e.target.value)}
                  placeholder="Search number, client or matter"
                />
              </div>
              <Select value={status} onValueChange={setStatus}>
                <SelectTrigger className="sm:w-48">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="all">All statuses</SelectItem>
                  <SelectItem value="approval">Waiting for approval</SelectItem>
                  <SelectItem value="returned">Returned for changes</SelectItem>
                  {["Draft", "Sent", "Paid", "Overdue"].map((s) => (
                    <SelectItem key={s} value={s}>
                      {s}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
              <Select value={currency} onValueChange={setCurrency}>
                <SelectTrigger className="sm:w-32">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="all">USD and KHR</SelectItem>
                  <SelectItem value="USD">USD only</SelectItem>
                  <SelectItem value="KHR">KHR only</SelectItem>
                </SelectContent>
              </Select>
            </div>
            {invoices.length === 0 ? (
              <EmptyState icon={Receipt} title="No invoices match" />
            ) : (
              <InvoiceTable
                invoices={invoices}
                showMatter
                onOpen={(inv) => setPreview({ inv, mode: "invoice" })}
                onEdit={setEditing}
                onPay={setPaying}
                onReceipt={(inv) => setPreview({ inv, mode: "receipt" })}
              />
            )}
          </TabsContent>
          <TabsContent value="receipts">
            {receipts.length === 0 ? (
              <EmptyState
                icon={Receipt}
                title="No receipts yet"
                description="A receipt is issued when you record a payment on an invoice."
              />
            ) : (
              <div className="rounded-lg border bg-card">
                <Table>
                  <TableHeader>
                    <TableRow>
                      <TableHead>Receipt</TableHead>
                      <TableHead className="hidden @3xl:table-cell">
                        Invoice
                      </TableHead>
                      <TableHead className="hidden @xl:table-cell">
                        Received from
                      </TableHead>
                      <TableHead>Paid</TableHead>
                      <TableHead className="hidden @2xl:table-cell">
                        Method
                      </TableHead>
                      <TableHead className="text-right">Amount</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {receipts.map((r) => (
                      <TableRow
                        key={r.id}
                        className="cursor-pointer"
                        onClick={() => setPreview({ inv: r, mode: "receipt" })}
                      >
                        <TableCell className="font-mono text-xs">
                          {r.receiptNumber}
                        </TableCell>
                        <TableCell className="hidden font-mono text-xs text-muted-foreground @3xl:table-cell">
                          {r.number}
                        </TableCell>
                        <TableCell className="hidden max-w-[200px] truncate @xl:table-cell">
                          {r.billTo}
                        </TableCell>
                        <TableCell>
                          {r.paidAt ? fmtDate(r.paidAt) : "—"}
                        </TableCell>
                        <TableCell className="hidden @2xl:table-cell">
                          <Badge variant="outline">
                            {r.paymentMethod ?? "—"}
                          </Badge>
                        </TableCell>
                        <TableCell className="text-right font-medium">
                          {money(invoiceTotals(r).total, r.currency)}
                        </TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
              </div>
            )}
          </TabsContent>
        </Tabs>

        <Card className="h-fit">
          <CardHeader>
            <CardTitle className="text-base">Billed and collected</CardTitle>
            <CardDescription>Last 6 months, in USD</CardDescription>
          </CardHeader>
          <CardContent>
            <div className="flex h-48 items-end gap-3">
              {chart.map((c) => (
                <div
                  key={c.label}
                  className="flex h-full flex-1 flex-col items-center gap-1.5"
                >
                  <div className="flex w-full flex-1 items-end justify-center gap-1">
                    <div
                      className="w-3 rounded-t bg-primary/80"
                      style={{ height: `${(c.billed / max) * 100}%` }}
                      title={`Billed ${money(c.billed, "USD")}`}
                    />
                    <div
                      className="w-3 rounded-t bg-success"
                      style={{ height: `${(c.collected / max) * 100}%` }}
                      title={`Collected ${money(c.collected, "USD")}`}
                    />
                  </div>
                  <span className="text-xs text-muted-foreground">
                    {c.label}
                  </span>
                </div>
              ))}
            </div>
            <div className="mt-4 flex gap-4 text-xs text-muted-foreground">
              <span className="inline-flex items-center gap-1.5">
                <span className="size-2.5 rounded-sm bg-primary/80" /> Billed
              </span>
              <span className="inline-flex items-center gap-1.5">
                <span className="size-2.5 rounded-sm bg-success" /> Collected
              </span>
            </div>
            <p className="mt-3 text-xs text-muted-foreground">
              1 USD = {rate.toLocaleString()} KHR
            </p>
          </CardContent>
        </Card>
      </div>

      <NewInvoicePicker
        open={picking}
        onOpenChange={setPicking}
        onPick={setEditing}
      />
      <InvoiceEditorDialog invoice={editing} onClose={() => setEditing(null)} />
      <PaymentDialog invoice={paying} onClose={() => setPaying(null)} />
      <InvoicePreviewDialog data={preview} onClose={() => setPreview(null)} />
    </div>
  );
}

function NewInvoicePicker({
  open,
  onOpenChange,
  onPick,
}: {
  open: boolean;
  onOpenChange: (v: boolean) => void;
  onPick: (inv: Invoice) => void;
}) {
  const { db, client, nextInvoiceNumber } = useDB();
  const [value, setValue] = useState("");
  const start = () => {
    const [type, id] = value.split(":") as ["case" | "contract", string];
    const matter =
      type === "case"
        ? db.cases.find((c) => c.id === id)
        : db.contracts.find((c) => c.id === id);
    if (!matter) return;
    const cl = client(matter.clientId);
    onPick({
      id: uid("i"),
      number: nextInvoiceNumber(),
      parentType: type,
      parentId: id,
      clientId: matter.clientId,
      billTo: cl?.name ?? "",
      items: [
        { id: uid("li"), description: "Legal services", qty: 1, rate: 0 },
      ],
      currency: "USD",
      vat: true,
      issueDate: todayISO(),
      dueDate: format(addDays(new Date(), 14), "yyyy-MM-dd"),
      status: "Draft",
    });
    setValue("");
    onOpenChange(false);
  };
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>New invoice</DialogTitle>
          <DialogDescription>
            Pick the case or contract this invoice is for. The client is filled
            in from it.
          </DialogDescription>
        </DialogHeader>
        <Field label="Case or contract">
          <Select value={value} onValueChange={setValue}>
            <SelectTrigger className="w-full">
              <SelectValue placeholder="Choose a matter" />
            </SelectTrigger>
            <SelectContent>
              <SelectGroup>
                <SelectLabel>Cases</SelectLabel>
                {db.cases.map((c) => (
                  <SelectItem key={c.id} value={`case:${c.id}`}>
                    {c.ref} · {c.title}
                  </SelectItem>
                ))}
              </SelectGroup>
              <SelectGroup>
                <SelectLabel>Contracts</SelectLabel>
                {db.contracts.map((c) => (
                  <SelectItem key={c.id} value={`contract:${c.id}`}>
                    {c.ref} · {c.title}
                  </SelectItem>
                ))}
              </SelectGroup>
            </SelectContent>
          </Select>
        </Field>
        <DialogFooter>
          <Button variant="outline" onClick={() => onOpenChange(false)}>
            Cancel
          </Button>
          <Button disabled={!value} onClick={start}>
            Continue
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
