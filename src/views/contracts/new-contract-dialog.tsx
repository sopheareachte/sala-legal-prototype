"use client";

import { useState } from "react";
import { motion } from "motion/react";
import { ArrowLeft, ArrowRight, Check, Plus } from "lucide-react";
import { toast } from "sonner";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Textarea } from "@/components/ui/textarea";
import { Field, KV, Optional, StaffPicker } from "@/components/common";
import { ConflictAlert, useConflictCheck } from "@/components/conflict-alert";
import { sameName } from "@/lib/conflicts";
import { CONTRACT_TYPES } from "@/lib/constants";
import { fmtDate, money, todayISO, uid } from "@/lib/format";
import { navigate } from "@/lib/router";
import { useT } from "@/lib/i18n";
import { useDB } from "@/lib/store";
import { fillTemplate, templateHtml, templatesFor } from "@/lib/templates";
import { DocLangToggle } from "@/components/lang-toggle";
import type { Contract, ContractType, Currency, Party, DocLang } from "@/lib/types";
import { cn } from "@/lib/utils";
import { CONTRACT_ICONS, MoneyInput, PartyEditor, newParty, partyFromClient } from "./shared";

const STEPS = ["Type", "Details", "Parties", "Review"];

interface Draft {
  type: ContractType | null;
  title: string;
  subject: string;
  value?: number;
  currency: Currency;
  startDate: string;
  endDate: string;
  clientId: string;
  lawyerIds: string[];
  parties: Party[];
}

const blank = (): Draft => ({
  type: null,
  title: "",
  subject: "",
  value: undefined,
  currency: "USD",
  startDate: todayISO(),
  endDate: "",
  clientId: "",
  lawyerIds: [],
  parties: [],
});

const BOTH = "__both";

export function NewContractDialog({ open, onOpenChange }: { open: boolean; onOpenChange: (v: boolean) => void }) {
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-3xl">{open && <NewContractForm onOpenChange={onOpenChange} />}</DialogContent>
    </Dialog>
  );
}

function NewContractForm({ onOpenChange }: { onOpenChange: (v: boolean) => void }) {
  const { db, me, upsert, log, nextContractRef, client } = useDB();
  const t = useT();
  const [step, setStep] = useState(0);
  const [d, setD] = useState<Draft>(blank);
  const [lang, setLang] = useState<DocLang | null>(null);
  // Which side the firm acts for. null: worked out from the linked client.
  const [side, setSide] = useState<string | null>(null);

  // The form is mounted only while the dialog is open, so closing it starts the next contract fresh.
  const close = (v: boolean) => onOpenChange(v);

  const meta = CONTRACT_TYPES.find((ct) => ct.value === d.type);

  // Conflict check: the parties on our client's side against the parties on the other side.
  const linked = client(d.clientId);
  const named = d.parties.filter((p) => p.name.trim());
  const mainRoles: string[] = meta ? [...meta.roles] : [];
  const clientParty = linked
    ? named.find((p) => sameName(p.name, linked.name) || (!!p.idNumber.trim() && p.idNumber.trim() === linked.idNumber.trim()))
    : undefined;
  const autoSide = clientParty && mainRoles.includes(clientParty.role) ? clientParty.role : BOTH;
  const ourSide = side && (side === BOTH || mainRoles.includes(side)) ? side : autoSide;
  const ours = named.filter((p) => mainRoles.includes(p.role) && (ourSide === BOTH || p.role === ourSide));
  const theirs = ourSide === BOTH ? [] : named.filter((p) => mainRoles.includes(p.role) && p.role !== ourSide);
  const conflicts = useConflictCheck({
    forNames: [...ours.map((p) => p.name), linked?.name ?? "", linked?.nameKh ?? ""],
    againstNames: theirs.map((p) => p.name),
    idNumbers: named.map((p) => p.idNumber),
    skipClientId: linked?.id,
  });

  const pickType = (type: ContractType) => {
    const m = CONTRACT_TYPES.find((ct) => ct.value === type)!;
    setD((x) => ({
      ...x,
      type,
      title: x.title || `${type} contract`,
      lawyerIds: x.lawyerIds.length ? x.lawyerIds : me.barNo ? [me.id] : [],
      // keep any parties already entered, but reset roles to this type's pair
      parties:
        x.parties.length >= 2
          ? x.parties.map((p, i) => (i < 2 ? { ...p, role: m.roles[i] } : p))
          : [newParty(m.roles[0]), newParty(m.roles[1])],
    }));
    setStep(1);
  };

  const canNext =
    step === 0 ? !!d.type : step === 1 ? d.title.trim().length > 0 && d.subject.trim().length > 0 : step === 2 ? d.parties.filter((p) => p.name.trim()).length >= 2 : true;

  const create = () => {
    if (!d.type) return;
    const id = uid("k");
    const tpl = templatesFor("contract", d.type)[0];
    const contract: Contract = {
      id,
      ref: nextContractRef(),
      title: d.title.trim(),
      type: d.type,
      status: "Draft",
      clientId: d.clientId || undefined,
      parties: d.parties.filter((p) => p.name.trim()),
      lawyerIds: d.lawyerIds,
      value: d.value,
      currency: d.currency,
      subject: d.subject.trim(),
      startDate: d.startDate,
      endDate: d.endDate || undefined,
      templateId: tpl?.id,
      createdAt: todayISO(),
      conflictCheck: conflicts.record(),
    };
    contract.lang = lang ?? db.firm.docLang;
    contract.body = tpl ? fillTemplate(templateHtml(tpl, contract.lang), { firm: db.firm, contract, lawyer: db.staff.find((s) => s.id === contract.lawyerIds[0]) }) : "";
    upsert("contracts", contract);
    log(`Contract ${contract.ref} created: ${contract.title}`, "contract", `contract-${id}`);
    toast.success(t("{ref} created as a draft", { ref: contract.ref }), { description: t("The contract text was filled from the parties you entered.") });
    close(false);
    navigate(`contract-${id}`);
  };

  return (
    <>
      <DialogHeader>
        <DialogTitle>{t("New contract")}</DialogTitle>
        <DialogDescription>
          {meta ? (
            t(meta.value) === meta.value ? (
              <>
                {meta.value} · <span className="font-khmer">{meta.kh}</span>
              </>
            ) : (
              t(meta.value)
            )
          ) : (
            t("Choose what kind of contract to prepare.")
          )}
        </DialogDescription>
      </DialogHeader>

      <ol className="flex items-center gap-2">
        {STEPS.map((s, i) => (
          <li key={s} className="flex flex-1 items-center gap-2">
            <button
              type="button"
              disabled={i > step}
              onClick={() => setStep(i)}
              className={cn(
                "flex size-7 shrink-0 cursor-pointer items-center justify-center rounded-full border text-xs font-medium transition-colors disabled:cursor-default",
                i < step && "border-primary bg-primary text-primary-foreground",
                i === step && "border-primary text-primary",
                i > step && "text-muted-foreground"
              )}
            >
              {i < step ? <Check className="size-3.5" /> : i + 1}
            </button>
            <span className={cn("hidden text-sm sm:inline", i === step ? "font-medium" : "text-muted-foreground")}>{t(s)}</span>
            {i < STEPS.length - 1 && <span className={cn("h-px flex-1", i < step ? "bg-primary" : "bg-border")} />}
          </li>
        ))}
      </ol>

      <motion.div key={step} initial={{ opacity: 0, x: 12 }} animate={{ opacity: 1, x: 0 }} transition={{ duration: 0.2 }} className="min-h-72">
        {step === 0 && (
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
            {CONTRACT_TYPES.map((ct) => {
              const Icon = CONTRACT_ICONS[ct.value];
              const on = d.type === ct.value;
              return (
                <button
                  type="button"
                  key={ct.value}
                  onClick={() => pickType(ct.value)}
                  className={cn(
                    "group flex cursor-pointer flex-col gap-2 rounded-lg border p-4 text-left transition-colors hover:border-foreground/25",
                    on && "border-primary ring-1 ring-primary"
                  )}
                >
                  <div className="flex items-center justify-between">
                    <Icon className="size-5 shrink-0 text-muted-foreground" />
                    {on && <Check className="size-4 text-primary" />}
                  </div>
                  <div>
                    <p className="font-medium">{t(ct.value)}</p>
                    {t(ct.value) === ct.value && <p className="font-khmer text-xs text-muted-foreground">{ct.kh}</p>}
                  </div>
                  <p className="text-xs text-muted-foreground">{t(ct.blurb)}</p>
                  <p className="mt-auto text-[11px] text-muted-foreground">
                    {t(ct.roles[0])} · {t(ct.roles[1])}
                  </p>
                </button>
              );
            })}
          </div>
        )}

        {step === 1 && (
          <div className="grid gap-4 sm:grid-cols-2">
            <Field label={t("Contract title")} htmlFor="nc-title" className="sm:col-span-2">
              <Input id="nc-title" value={d.title} onChange={(e) => setD({ ...d, title: e.target.value })} placeholder={t("e.g. Shophouse lease, Street 271")} />
            </Field>
            <Field label={t("What it covers")} htmlFor="nc-subject" className="sm:col-span-2" hint={t("Property address and title no., item, amount, or job. This goes into the contract text.")}>
              <Textarea
                id="nc-subject"
                rows={3}
                value={d.subject}
                onChange={(e) => setD({ ...d, subject: e.target.value })}
                placeholder={t("Two-storey shophouse at No. 17, Street 271, Sangkat Tuek L'ak III, Khan Toul Kork, Phnom Penh.")}
              />
            </Field>
            <Field label={t(d.type === "Lease" ? "Monthly rent" : d.type === "Employment" ? "Monthly wage" : d.type === "Gift" ? "Estimated value" : "Contract value")} htmlFor="nc-value">
              <div className="flex gap-2">
                <MoneyInput id="nc-value" value={d.value} onChange={(v) => setD({ ...d, value: v })} />
                <Select value={d.currency} onValueChange={(v) => setD({ ...d, currency: v as Currency })}>
                  <SelectTrigger className="w-28" aria-label={t("Currency")}>
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="USD">USD $</SelectItem>
                    <SelectItem value="KHR">KHR ៛</SelectItem>
                  </SelectContent>
                </Select>
              </div>
            </Field>
            <Field label={<>{t("Our client")} <Optional /></>}>
              <Select
                value={d.clientId || "none"}
                onValueChange={(v) => {
                  const id = v === "none" ? "" : v;
                  const c = client(id);
                  setD((x) => {
                    // Prefill the first empty party with the client to save typing.
                    const idx = x.parties.findIndex((p) => !p.name.trim());
                    const parties = c && idx >= 0 ? x.parties.map((p, i) => (i === idx ? partyFromClient(c, p.role, p.id) : p)) : x.parties;
                    return { ...x, clientId: id, parties };
                  });
                }}
              >
                <SelectTrigger>
                  <SelectValue placeholder={t("Link a client")} />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="none">{t("No client linked")}</SelectItem>
                  {db.clients.map((c) => (
                    <SelectItem key={c.id} value={c.id}>
                      {c.name}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </Field>
            <Field label={t("Start or signing date")} htmlFor="nc-start">
              <Input id="nc-start" type="date" value={d.startDate} onChange={(e) => setD({ ...d, startDate: e.target.value })} />
            </Field>
            <Field label={<>{t("End date")} <Optional /></>} htmlFor="nc-end">
              <Input id="nc-end" type="date" value={d.endDate} onChange={(e) => setD({ ...d, endDate: e.target.value })} />
            </Field>
            <Field label={t("Responsible lawyers")} className="sm:col-span-2">
              <StaffPicker value={d.lawyerIds} onChange={(ids) => setD({ ...d, lawyerIds: ids })} lawyersOnly placeholder={t("Assign lawyers")} />
            </Field>
          </div>
        )}

        {step === 2 && d.type && (
          <div className="grid gap-3">
            <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
              <p className="text-sm text-muted-foreground">
                {t("Enter at least the {a} and the {b}. Add witnesses or guarantors if needed.", { a: t(mainRoles[0] ?? "").toLowerCase(), b: t(mainRoles[1] ?? "").toLowerCase() })}
              </p>
              <Field label={t("The firm acts for")} className="w-full shrink-0 sm:w-56">
                <Select value={ourSide} onValueChange={setSide}>
                  <SelectTrigger>
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    {mainRoles.map((r) => (
                      <SelectItem key={r} value={r}>
                        {t("The {role}", { role: t(r).toLowerCase() })}
                      </SelectItem>
                    ))}
                    <SelectItem value={BOTH}>{t("Both parties")}</SelectItem>
                  </SelectContent>
                </Select>
              </Field>
            </div>
            {d.parties.map((p, i) => (
              <PartyEditor
                key={p.id}
                index={i}
                party={p}
                type={d.type!}
                onChange={(np) => setD({ ...d, parties: d.parties.map((x) => (x.id === p.id ? np : x)) })}
                onRemove={d.parties.length > 2 ? () => setD({ ...d, parties: d.parties.filter((x) => x.id !== p.id) }) : undefined}
              />
            ))}
            <Button type="button" variant="outline" className="w-fit" onClick={() => setD({ ...d, parties: [...d.parties, newParty("Witness")] })}>
              <Plus /> {t("Add another party")}
            </Button>
            <ConflictAlert check={conflicts} />
          </div>
        )}

        {step === 3 && d.type && (
          <div className="grid gap-4">
            <div className="grid gap-4 rounded-lg border bg-muted/30 p-4 sm:grid-cols-3">
              <KV label={t("Type")}>
                {t(d.type)} {t(d.type) === d.type && <span className="font-khmer text-xs font-normal text-muted-foreground">{meta?.kh}</span>}
              </KV>
              <KV label={t("Title")}>{d.title}</KV>
              <KV label={t("Value")}>{d.value ? money(d.value, d.currency) : "—"}</KV>
              <KV label={t("Dates")}>
                {d.endDate ? t("{from} to {to}", { from: fmtDate(d.startDate), to: fmtDate(d.endDate) }) : fmtDate(d.startDate)}
              </KV>
              <KV label={t("Client")}>{client(d.clientId)?.name ?? t("None")}</KV>
              <KV label={t("Lawyers")}>{d.lawyerIds.map((id) => db.staff.find((s) => s.id === id)?.name).join(", ") || "—"}</KV>
              <KV label={t("What it covers")} className="sm:col-span-3">
                {d.subject}
              </KV>
            </div>
            <div className="grid gap-2 sm:grid-cols-2">
              {d.parties
                .filter((p) => p.name.trim())
                .map((p) => (
                  <div key={p.id} className="rounded-lg border p-3 text-sm">
                    <Badge variant="info" className="mb-1">
                      {t(p.role)}
                    </Badge>
                    <p className="font-medium">{p.name}</p>
                    <p className="text-xs text-muted-foreground">
                      {t(p.idType)} {p.idNumber || "—"} · {t("born {date}", { date: fmtDate(p.dob) })} · {p.phone || t("no phone")}
                    </p>
                    <p className="text-xs text-muted-foreground">{p.address}</p>
                  </div>
                ))}
            </div>
            <div className="flex flex-col gap-2 rounded-lg border p-3 sm:flex-row sm:items-center sm:justify-between">
              <p className="text-sm text-muted-foreground">
                {t("The text is filled from the sample {type} template. You can edit it on the Contract tab.", { type: t(d.type).toLowerCase() })}
              </p>
              <DocLangToggle value={lang ?? db.firm.docLang} onChange={setLang} />
            </div>
            <ConflictAlert check={conflicts} />
          </div>
        )}
      </motion.div>

      <div className="flex items-center justify-between gap-2 border-t pt-4">
        <Button variant="ghost" onClick={() => (step === 0 ? close(false) : setStep(step - 1))}>
          {step === 0 ? t("Cancel") : (
            <>
              <ArrowLeft /> {t("Back")}
            </>
          )}
        </Button>
        {step < 3 ? (
          <Button onClick={() => setStep(step + 1)} disabled={!canNext}>
            {t("Next")} <ArrowRight />
          </Button>
        ) : (
          <Button onClick={create} disabled={conflicts.blocked}>
            <Check /> {t("Create contract")}
          </Button>
        )}
      </div>
    </>
  );
}
