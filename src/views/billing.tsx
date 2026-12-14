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
  type InvoicePreview,
} from "@/components/matter/billing";
import {
  fmtDate,
  money,
  todayISO,
  uid,
} from "@/lib/format";
import { useLang, useT } from "@/lib/i18n";
import {
  allPayments,
  balanceUSD,
  receivedInMonth,
  statusFor,
  totalUSD,
} from "@/lib/payments";
import { awaitingApproval, useDB } from "@/lib/store";
import { needsApproval } from "@/lib/permissions";
import type { Invoice } from "@/lib/types";
import { cn } from "@/lib/utils";

const KH_MONTHS_SHORT = ["មករា", "កុម្ភៈ", "មីនា", "មេសា", "ឧសភា", "មិថុនា", "កក្កដា", "សីហា", "កញ្ញា", "តុលា", "វិច្ឆិកា", "ធ្នូ"];

export function BillingView() {
  const t = useT();
  const { lang } = useLang();
  const { db, me, access, legalCase, contract, can, canApprove } = useDB();
  const rate = db.firm.khrRate;

  const [status, setStatus] = useState("all");
  const [currency, setCurrency] = useState("all");
  const [q, setQ] = useState("");
  const [editing, setEditing] = useState<Invoice | null>(null);
  const [paying, setPaying] = useState<Invoice | null>(null);
  const [preview, setPreview] = useState<InvoicePreview | null>(null);
  const [picking, setPicking] = useState(false);

  const monthKey = format(new Date(), "yyyy-MM");
  const kpis = useMemo(() => {
    const issued = db.invoices.filter((i) => i.status !== "Draft");
    const billed = issued
      .filter((i) => i.issueDate.startsWith(monthKey))
      .reduce((s, i) => s + totalUSD(i, rate), 0);
    const collected = receivedInMonth(db.invoices, monthKey, rate);
    const outstanding = issued.reduce((s, i) => s + balanceUSD(i, rate), 0);
    const overdue = issued.filter((i) => statusFor(i) === "Overdue").length;
    return { billed, collected, outstanding, overdue };
  }, [db.invoices, monthKey, rate]);

  const chart = useMemo(() => {
    const months = Array.from({ length: 6 }, (_, i) =>
      startOfMonth(subMonths(new Date(), 5 - i)),
    );
    return months.map((m) => {
      const key = format(m, "yyyy-MM");
      return {
        key,
        label: lang === "km" ? KH_MONTHS_SHORT[m.getMonth()] : format(m, "MMM"),
        billed: db.invoices
          .filter((i) => i.status !== "Draft" && i.issueDate.startsWith(key))
          .reduce((s, i) => s + totalUSD(i, rate), 0),
        collected: receivedInMonth(db.invoices, key, rate),
      };
    });
  }, [db.invoices, rate, lang]);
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
    (status === "approval"
      ? i.approval?.state === "pending"
      : status === "returned"
        ? i.approval?.state === "returned"
        : statusFor(i) === status);
  const invoices = db.invoices
    .filter(matchStatus)
    .filter((i) => currency === "all" || i.currency === currency)
    .filter((i) =>
      [i.number, i.billTo, matterLabel(i)].some((x) =>
        x.toLowerCase().includes(q.toLowerCase()),
      ),
    )
    .sort((a, b) => b.issueDate.localeCompare(a.issueDate));
  // One receipt per payment, so an invoice paid in parts has several.
  const receipts = allPayments(db.invoices);

  const stats = [
    { label: t("Billed this month"), value: kpis.billed, money: true },
    { label: t("Collected this month"), value: kpis.collected, money: true },
    { label: t("Outstanding"), value: kpis.outstanding, money: true },
    { label: t("Overdue invoices"), value: kpis.overdue, money: false },
  ];

  return (
    <div>
      <PageHeader
        title={t("Billing")}
        kh={lang === "en" ? "វិក្កយបត្រ" : undefined}
        description={t("Every invoice and receipt across cases and contracts. Totals are shown in US dollars, with riel converted at the firm's rate.")}
        actions={
          can("billing.create") && (
            <Button onClick={() => setPicking(true)}>
              <FilePlus2 /> {t("New invoice")}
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
                  {toApprove.length === 1
                    ? t("1 invoice is waiting for your approval")
                    : t("{n} invoices are waiting for your approval", { n: toApprove.length })}
                </p>
                <p className="text-muted-foreground">
                  {t("Drafted by an assistant or staff member. Preview each one, then approve it or send it back with a note.")}
                </p>
              </>
            ) : (
              <>
                <p className="font-medium">
                  {returnedMine.length > 0
                    ? returnedMine.length === 1
                      ? t("1 of your invoices was sent back for changes")
                      : t("{n} of your invoices were sent back for changes", { n: returnedMine.length })
                    : mineWaiting.length === 1
                      ? t("1 of your invoices is with an attorney or partner")
                      : t("{n} of your invoices are with an attorney or partner", { n: mineWaiting.length })}
                </p>
                <p className="text-muted-foreground">
                  {t("You can download and send an invoice once it is approved. Returned invoices show the reason.")}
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
            {toApprove.length > 0 ? t("Show them") : t("Show mine")}
          </Button>
        </div>
      )}

      <div className="grid gap-6 2xl:grid-cols-[1fr_340px]">
        <Tabs defaultValue="invoices" className="min-w-0">
          <TabsList>
            <TabsTrigger value="invoices">
              {t("Invoices ({n})", { n: db.invoices.length })}
            </TabsTrigger>
            <TabsTrigger value="receipts">
              {t("Receipts ({n})", { n: receipts.length })}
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
                  placeholder={t("Search number, client or matter")}
                  aria-label={t("Search invoices")}
                />
              </div>
              <Select value={status} onValueChange={setStatus}>
                <SelectTrigger className="sm:w-48" aria-label={t("Status")}>
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="all">{t("All statuses")}</SelectItem>
                  <SelectItem value="approval">{t("Waiting for approval")}</SelectItem>
                  <SelectItem value="returned">{t("Returned for changes")}</SelectItem>
                  {["Draft", "Sent", "Partly paid", "Paid", "Overdue"].map((s) => (
                    <SelectItem key={s} value={s}>
                      {t(s)}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
              <Select value={currency} onValueChange={setCurrency}>
                <SelectTrigger className="sm:w-36" aria-label={t("Currency")}>
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="all">{t("USD and KHR")}</SelectItem>
                  <SelectItem value="USD">{t("USD only")}</SelectItem>
                  <SelectItem value="KHR">{t("KHR only")}</SelectItem>
                </SelectContent>
              </Select>
            </div>
            {invoices.length === 0 ? (
              <EmptyState icon={Receipt} title={t("No invoices match")} />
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
                title={t("No receipts yet")}
                description={t("A receipt is issued each time you record a payment on an invoice.")}
              />
            ) : (
              <div className="rounded-lg border bg-card">
                <Table>
                  <TableHeader>
                    <TableRow>
                      <TableHead>{t("Receipt")}</TableHead>
                      <TableHead className="hidden @3xl:table-cell">
                        {t("Invoice")}
                      </TableHead>
                      <TableHead className="hidden @xl:table-cell">
                        {t("Received from")}
                      </TableHead>
                      <TableHead>{t("Paid")}</TableHead>
                      <TableHead className="hidden @2xl:table-cell">
                        {t("Method")}
                      </TableHead>
                      <TableHead className="text-right">{t("Amount")}</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {receipts.map(({ inv, p }) => (
                      <TableRow
                        key={p.id}
                        tabIndex={0}
                        className="cursor-pointer"
                        onClick={() => setPreview({ inv, mode: "receipt", paymentId: p.id })}
                        onKeyDown={(e) => {
                          if (e.key === "Enter" || e.key === " ") {
                            e.preventDefault();
                            setPreview({ inv, mode: "receipt", paymentId: p.id });
                          }
                        }}
                      >
                        <TableCell>
                          <span className="font-mono text-xs">{p.receiptNumber}</span>
                          {p.deposit && (
                            <Badge variant="outline" className="ml-1.5">
                              {t("Deposit")}
                            </Badge>
                          )}
                        </TableCell>
                        <TableCell className="hidden font-mono text-xs text-muted-foreground @3xl:table-cell">
                          {inv.number}
                        </TableCell>
                        <TableCell className="hidden max-w-[200px] truncate @xl:table-cell">
                          {inv.billTo}
                        </TableCell>
                        <TableCell>{fmtDate(p.date)}</TableCell>
                        <TableCell className="hidden @2xl:table-cell">
                          <Badge variant="outline">{t(p.method)}</Badge>
                        </TableCell>
                        <TableCell className="text-right font-medium tabular-nums">
                          {money(p.amount, inv.currency)}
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
            <CardTitle className="text-base">{t("Billed and collected")}</CardTitle>
            <CardDescription>{t("Last 6 months, in USD")}</CardDescription>
          </CardHeader>
          <CardContent>
            <div className="flex h-48 items-end gap-3">
              {chart.map((c) => (
                <div
                  key={c.key}
                  className="flex h-full flex-1 flex-col items-center gap-1.5"
                >
                  <div className="flex w-full flex-1 items-end justify-center gap-1">
                    <div
                      className="w-3 rounded-t bg-primary/80"
                      style={{ height: `${(c.billed / max) * 100}%` }}
                      title={`${t("Billed")} ${money(c.billed, "USD")}`}
                    />
                    <div
                      className="w-3 rounded-t bg-success"
                      style={{ height: `${(c.collected / max) * 100}%` }}
                      title={`${t("Collected")} ${money(c.collected, "USD")}`}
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
                <span className="size-2.5 rounded-sm bg-primary/80" /> {t("Billed")}
              </span>
              <span className="inline-flex items-center gap-1.5">
                <span className="size-2.5 rounded-sm bg-success" /> {t("Collected")}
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
      <PaymentDialog
        invoice={paying}
        onClose={() => setPaying(null)}
        onPaid={(inv, p) => setPreview({ inv, mode: "receipt", paymentId: p.id })}
      />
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
  const t = useT();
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
          <DialogTitle>{t("New invoice")}</DialogTitle>
          <DialogDescription>
            {t("Pick the case or contract this invoice is for. The client is filled in from it.")}
          </DialogDescription>
        </DialogHeader>
        <Field label={t("Case or contract")}>
          <Select value={value} onValueChange={setValue}>
            <SelectTrigger className="w-full" aria-label={t("Case or contract")}>
              <SelectValue placeholder={t("Choose a matter")} />
            </SelectTrigger>
            <SelectContent>
              <SelectGroup>
                <SelectLabel>{t("Cases")}</SelectLabel>
                {db.cases.map((c) => (
                  <SelectItem key={c.id} value={`case:${c.id}`}>
                    {c.ref} · {c.title}
                  </SelectItem>
                ))}
              </SelectGroup>
              <SelectGroup>
                <SelectLabel>{t("Contracts")}</SelectLabel>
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
            {t("Cancel")}
          </Button>
          <Button disabled={!value} onClick={start}>
            {t("Continue")}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

