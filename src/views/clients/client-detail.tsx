"use client";

import { useState } from "react";
import {
  ArrowLeft,
  Briefcase,
  Building2,
  Clock,
  FileSignature,
  FileText,
  Mail,
  MapPin,
  Pencil,
  Phone,
  Receipt,
  StickyNote,
  UserX,
} from "lucide-react";
import { toast } from "sonner";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Textarea } from "@/components/ui/textarea";
import {
  CaseStatusBadge,
  ContractStatusBadge,
  EmptyState,
  KV,
  PersonAvatar,
  StaffStack,
} from "@/components/common";
import {
  InvoicePreviewDialog,
  InvoiceTable,
  InvoiceEditorDialog,
  PaymentDialog,
  type InvoicePreview,
} from "@/components/matter/billing";
import { DocumentsPanel } from "@/components/matter/documents-panel";
import { age, fmtDate, money } from "@/lib/format";
import { useT } from "@/lib/i18n";
import { statusFor } from "@/lib/payments";
import { RouteLink } from "@/lib/router";
import { useDB } from "@/lib/store";
import { useUI } from "@/lib/ui-state";
import type { Invoice } from "@/lib/types";
import { cn } from "@/lib/utils";
import { ClientDialog } from "./client-dialog";
import { clientStats } from "./client-stats";

export function ClientDetailView({ id }: { id: string }) {
  const t = useT();
  const { db, client, patch, can } = useDB();
  const ui = useUI();
  const c = client(id);
  const [editOpen, setEditOpen] = useState(false);
  const [notes, setNotes] = useState(c?.notes ?? "");
  const [viewing, setViewing] = useState<InvoicePreview | null>(null);
  const [paying, setPaying] = useState<Invoice | null>(null);
  const [editing, setEditing] = useState<Invoice | null>(null);

  if (!c) {
    return (
      <EmptyState
        icon={UserX}
        title={t("Client not found")}
        description={t("This client may have been removed.")}
        action={
          <Button asChild variant="outline">
            <a href="#clients">{t("Back to clients")}</a>
          </Button>
        }
      />
    );
  }
  const s = clientStats(db, c);
  const company = c.kind === "Company";
  const timeline = db.activity.filter(
    (a) =>
      a.text.includes(c.name) ||
      s.cases.some((k) => a.text.includes(k.ref)) ||
      s.contracts.some((k) => a.text.includes(k.ref)),
  );
  const docsCount = db.docs.filter(
    (d) => d.parentType === "client" && d.parentId === c.id,
  ).length;
  const paid = s.invoices.filter((i) => statusFor(i) === "Paid").length;
  const years = age(c.dob);

  return (
    <div>
      <RouteLink
        to="clients"
        className="mb-4 inline-flex items-center gap-1 text-sm text-muted-foreground hover:text-foreground"
      >
        <ArrowLeft className="size-4" /> {t("All clients")}
      </RouteLink>

      <div className="mb-6 flex flex-col gap-4 rounded-lg border bg-card p-5 sm:flex-row sm:items-center">
        <PersonAvatar name={c.name} className="size-16 text-lg" />
        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-center gap-2">
            <h1 className="text-2xl font-semibold tracking-tight">{c.name}</h1>
            <Badge variant="secondary">
              {company ? <Building2 /> : null}
              {t(c.kind)}
            </Badge>
            {c.tags?.map((tg) => (
              <Badge key={tg} variant="outline">
                {tg}
              </Badge>
            ))}
          </div>
          {c.nameKh && (
            <p className="font-khmer text-muted-foreground">{c.nameKh}</p>
          )}
          <p className="mt-1 flex flex-wrap gap-x-4 gap-y-1 text-sm text-muted-foreground">
            <span className="inline-flex items-center gap-1">
              <Phone className="size-3.5" /> {c.phone}
            </span>
            {c.email && (
              <span className="inline-flex items-center gap-1">
                <Mail className="size-3.5" /> {c.email}
              </span>
            )}
            <span className="inline-flex items-center gap-1">
              <Clock className="size-3.5" /> {t("Client since {date}", { date: fmtDate(c.createdAt) })}
            </span>
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          {can("clients.edit") && (
            <Button variant="outline" onClick={() => setEditOpen(true)}>
              <Pencil /> {t("Edit")}
            </Button>
          )}
          {can("matters.create") && (
            <Button variant="outline" onClick={() => ui.setNewContract(true)}>
              <FileSignature /> {t("New contract")}
            </Button>
          )}
          {can("matters.create") && (
            <Button onClick={() => ui.setNewCase(true)}>
              <Briefcase /> {t("New case")}
            </Button>
          )}
        </div>
      </div>

      <div className="grid gap-6 xl:grid-cols-[320px_1fr]">
        <div className="grid h-fit gap-4">
          <Card className="gap-4">
            <CardHeader>
              <CardTitle className="text-base">{t("Identity")}</CardTitle>
            </CardHeader>
            <CardContent>
              <dl className="grid grid-cols-2 gap-4">
                <KV label={company ? t("Registration") : t("ID document")}>
                  {company ? t("Ministry of Commerce") : t(c.idType)}
                </KV>
                <KV label={company ? t("Registration no.") : t("Number")}>
                  <span className="font-mono">{c.idNumber}</span>
                </KV>
                <KV label={company ? t("Registered on") : t("Date of birth")}>
                  {fmtDate(c.dob)}
                  {!company && years !== null && (
                    <span className="font-normal text-muted-foreground">
                      {" "}
                      · {t("{n} yrs", { n: years })}
                    </span>
                  )}
                </KV>
                {!company && <KV label={t("Gender")}>{c.gender ? t(c.gender) : ""}</KV>}
                <KV label={t("Nationality")}>{c.nationality}</KV>
                <KV label={t("Address")} className="col-span-2">
                  <span className="inline-flex gap-1">
                    <MapPin className="mt-0.5 size-3.5 shrink-0 text-muted-foreground" />
                    {c.address}
                  </span>
                </KV>
              </dl>
            </CardContent>
          </Card>
          <div className="grid grid-cols-3 gap-3">
            {[
              { label: t("Open cases"), v: s.openCases.length },
              { label: t("Contracts"), v: s.contracts.length },
              { label: t("Paid invoices"), v: paid },
            ].map((x) => (
              <Card key={x.label} className="gap-0 py-3 text-center">
                <p className="text-xl font-semibold tabular-nums">
                  {(x.v).toLocaleString("en-US")}
                </p>
                <p className="text-[11px] text-muted-foreground">{x.label}</p>
              </Card>
            ))}
          </div>
          <Card
            className={cn(
              "gap-1 py-4",
              s.outstanding > 0 && "border-warning/50",
            )}
          >
            <CardContent className="px-5">
              <p className="text-xs text-muted-foreground">
                {t("Outstanding balance")}
              </p>
              <p
                className={cn(
                  "text-2xl font-semibold tabular-nums",
                  s.outstanding > 0 ? "text-warning-foreground" : "text-success",
                )}
              >
                {s.outstanding > 0 ? money(s.outstanding) : t("Nothing owed")}
              </p>
            </CardContent>
          </Card>
        </div>

        <Tabs
          defaultValue={
            can("matters.view")
              ? "cases"
              : can("billing.view")
                ? "billing"
                : "docs"
          }
        >
          <TabsList>
            {can("matters.view") && (
              <TabsTrigger value="cases">
                <Briefcase /> {t("Cases ({n})", { n: s.cases.length })}
              </TabsTrigger>
            )}
            {can("matters.view") && (
              <TabsTrigger value="contracts">
                <FileSignature /> {t("Contracts ({n})", { n: s.contracts.length })}
              </TabsTrigger>
            )}
            {can("billing.view") && (
              <TabsTrigger value="billing">
                <Receipt /> {t("Billing")}
              </TabsTrigger>
            )}
            <TabsTrigger value="docs">
              <FileText /> {t("Documents ({n})", { n: docsCount })}
            </TabsTrigger>
            <TabsTrigger value="notes">
              <StickyNote /> {t("Notes")}
            </TabsTrigger>
            <TabsTrigger value="timeline">
              <Clock /> {t("Timeline")}
            </TabsTrigger>
          </TabsList>

          {can("matters.view") && (
            <TabsContent value="cases" className="grid gap-2">
              {s.cases.length === 0 && (
                <EmptyState
                  icon={Briefcase}
                  title={t("No cases yet")}
                  action={
                    <Button onClick={() => ui.setNewCase(true)}>
                      {t("Open a case")}
                    </Button>
                  }
                />
              )}
              {s.cases.map((k) => (
                <a
                  key={k.id}
                  href={`#case-${k.id}`}
                  className="flex flex-col gap-2 rounded-lg border bg-card p-4 transition hover:border-primary/40 hover:bg-accent/50 sm:flex-row sm:items-center"
                >
                  <div className="min-w-0 flex-1">
                    <p className="text-xs text-muted-foreground">
                      <span className="font-mono">{k.ref}</span> · {t(k.type)} · {t(k.clientRole)}
                    </p>
                    <p className="truncate font-medium">{k.title}</p>
                    <p className="truncate text-xs text-muted-foreground">
                      {k.court}
                    </p>
                  </div>
                  <div className="flex items-center gap-3">
                    <StaffStack ids={k.lawyerIds} />
                    <CaseStatusBadge status={k.status} />
                  </div>
                </a>
              ))}
            </TabsContent>
          )}

          {can("matters.view") && (
            <TabsContent value="contracts" className="grid gap-2">
              {s.contracts.length === 0 && (
                <EmptyState
                  icon={FileSignature}
                  title={t("No contracts yet")}
                  action={
                    <Button onClick={() => ui.setNewContract(true)}>
                      {t("Draft a contract")}
                    </Button>
                  }
                />
              )}
              {s.contracts.map((k) => (
                <a
                  key={k.id}
                  href={`#contract-${k.id}`}
                  className="flex flex-col gap-2 rounded-lg border bg-card p-4 transition hover:border-primary/40 hover:bg-accent/50 sm:flex-row sm:items-center"
                >
                  <div className="min-w-0 flex-1">
                    <p className="text-xs text-muted-foreground">
                      <span className="font-mono">{k.ref}</span> · {t(k.type)}
                      {k.clientId !== c.id && <> · {t("named as a party")}</>}
                    </p>
                    <p className="truncate font-medium">{k.title}</p>
                    <p className="truncate text-xs text-muted-foreground">
                      {k.parties.map((p) => t("{role}: {name}", { role: t(p.role), name: p.name })).join(" · ")}
                    </p>
                  </div>
                  <div className="flex items-center gap-3">
                    {k.value ? (
                      <span className="text-sm tabular-nums">
                        {money(k.value, k.currency)}
                      </span>
                    ) : null}
                    <ContractStatusBadge status={k.status} />
                  </div>
                </a>
              ))}
            </TabsContent>
          )}

          {can("billing.view") && (
            <TabsContent value="billing">
              {s.invoices.length === 0 ? (
                <EmptyState
                  icon={Receipt}
                  title={t("No invoices for this client")}
                  description={t("Invoices are created from a case or contract.")}
                />
              ) : (
                <InvoiceTable
                  invoices={[...s.invoices].sort((a, b) =>
                    b.issueDate.localeCompare(a.issueDate),
                  )}
                  showMatter
                  onOpen={(inv) => setViewing({ inv, mode: "invoice" })}
                  onEdit={setEditing}
                  onPay={setPaying}
                  onReceipt={(inv) => setViewing({ inv, mode: "receipt" })}
                />
              )}
            </TabsContent>
          )}

          <TabsContent value="docs">
            <DocumentsPanel
              parentType="client"
              parentId={c.id}
              defaultCategory="ID copy"
            />
          </TabsContent>

          <TabsContent value="notes">
            <Card className="gap-3">
              <CardContent className="grid gap-3">
                <Textarea
                  rows={8}
                  value={notes}
                  onChange={(e) => setNotes(e.target.value)}
                  placeholder={t("Preferences, how they like to be contacted, family or company background…")}
                  aria-label={t("Notes")}
                />
                <div className="flex justify-end">
                  <Button
                    onClick={() => {
                      patch("clients", c.id, { notes });
                      toast.success(t("Notes saved"));
                    }}
                  >
                    {t("Save notes")}
                  </Button>
                </div>
              </CardContent>
            </Card>
          </TabsContent>

          <TabsContent value="timeline">
            {timeline.length === 0 ? (
              <EmptyState icon={Clock} title={t("No activity yet")} />
            ) : (
              <ol className="relative ml-2 grid gap-4 border-l pl-6">
                {timeline.map((a) => (
                  <li key={a.id} className="relative">
                    <span className="absolute top-1.5 -left-[29px] size-2.5 rounded-full bg-primary ring-4 ring-background" />
                    <p className="text-sm">
                      {a.link ? (
                        <a href={`#${a.link}`} className="hover:underline">
                          {a.text}
                        </a>
                      ) : (
                        a.text
                      )}
                    </p>
                    <p className="text-xs text-muted-foreground">
                      {fmtDate(a.at, "d MMM yyyy, h:mm a")}
                    </p>
                  </li>
                ))}
                <li className="relative">
                  <span className="absolute top-1.5 -left-[29px] size-2.5 rounded-full bg-muted-foreground/40 ring-4 ring-background" />
                  <p className="text-sm">{t("Became a client")}</p>
                  <p className="text-xs text-muted-foreground">
                    {fmtDate(c.createdAt)}
                  </p>
                </li>
              </ol>
            )}
          </TabsContent>
        </Tabs>
      </div>

      <ClientDialog open={editOpen} onOpenChange={setEditOpen} client={c} />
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
