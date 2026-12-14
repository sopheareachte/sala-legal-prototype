"use client";

import { useMemo, useRef, useState } from "react";
import { AnimatePresence, motion } from "motion/react";
import { ArrowLeft, ArrowRight, Check, FileUp, Search, Trash2, UserPlus, Users } from "lucide-react";
import { toast } from "sonner";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Textarea } from "@/components/ui/textarea";
import { Field, KV, Optional, PersonAvatar, StaffPicker } from "@/components/common";
import { PersonFields, emptyPerson, type PersonValue } from "@/components/person-fields";
import { ConflictAlert, useConflictCheck } from "@/components/conflict-alert";
import { CASE_TYPES, COURTS, PRIORITIES } from "@/lib/constants";
import { fileSize, money, todayISO, uid } from "@/lib/format";
import { navigate } from "@/lib/router";
import { useT } from "@/lib/i18n";
import { useDB } from "@/lib/store";
import type { CaseType, Client, Currency, DocFile, LegalCase, Priority } from "@/lib/types";
import { cn } from "@/lib/utils";

const STEPS = ["Case details", "Court & lawyers", "Client", "Review"];
const ROLES: LegalCase["clientRole"][] = ["Plaintiff", "Defendant", "Accused", "Victim", "Applicant", "Respondent"];

interface Form {
  title: string;
  type: CaseType;
  priority: Priority;
  summary: string;
  clientRole: LegalCase["clientRole"];
  opposingParty: string;
  opposingCounsel: string;
  claimValue: string;
  claimCurrency: Currency;
  court: string;
  courtCaseNo: string;
  judge: string;
  lawyerIds: string[];
}

const emptyForm = (): Form => ({
  title: "",
  type: "Civil",
  priority: "Medium",
  summary: "",
  clientRole: "Plaintiff",
  opposingParty: "",
  opposingCounsel: "",
  claimValue: "",
  claimCurrency: "USD",
  court: COURTS[0].name,
  courtCaseNo: "",
  judge: "",
  lawyerIds: [],
});

type NewClient = PersonValue & { kind: Client["kind"]; email: string };

export function NewCaseDialog({ open, onOpenChange }: { open: boolean; onOpenChange: (v: boolean) => void }) {
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-2xl">{open && <NewCaseForm onOpenChange={onOpenChange} />}</DialogContent>
    </Dialog>
  );
}

function NewCaseForm({ onOpenChange }: { onOpenChange: (v: boolean) => void }) {
  const { db, upsert, log, nextCaseRef, client: getClient, staff, me } = useDB();
  const t = useT();
  const [step, setStep] = useState(0);
  const [dir, setDir] = useState(1);
  const [f, setF] = useState<Form>(emptyForm);
  const [mode, setMode] = useState<"existing" | "new">("existing");
  const [clientId, setClientId] = useState<string>("");
  const [clientQ, setClientQ] = useState("");
  const [nc, setNc] = useState<NewClient>({ ...emptyPerson(), kind: "Individual", email: "" });
  const [files, setFiles] = useState<File[]>([]);
  const fileInput = useRef<HTMLInputElement>(null);

  const set = <K extends keyof Form>(k: K, v: Form[K]) => setF((s) => ({ ...s, [k]: v }));

  // The form is mounted only while the dialog is open, so closing it starts the next case fresh.
  const close = (v: boolean) => onOpenChange(v);

  const clients = useMemo(() => {
    const q = clientQ.trim().toLowerCase();
    return db.clients.filter((c) => !q || [c.name, c.nameKh, c.phone, c.idNumber].some((x) => x?.toLowerCase().includes(q)));
  }, [db.clients, clientQ]);

  const selectedClient = getClient(clientId);
  const clientName = mode === "existing" ? selectedClient?.name : nc.name;
  const typeMeta = CASE_TYPES.find((ct) => ct.value === f.type)!;
  const ref = nextCaseRef(f.type);

  // Conflict check: the client against the opposing party. Runs as soon as the opposing party is typed.
  const conflicts = useConflictCheck({
    forNames: mode === "existing" ? [selectedClient?.name ?? "", selectedClient?.nameKh ?? ""] : [nc.name],
    againstNames: [f.opposingParty],
    idNumbers: mode === "existing" ? [selectedClient?.idNumber ?? ""] : [nc.idNumber],
    skipClientId: mode === "existing" ? clientId || undefined : undefined,
  });

  const valid = (s: number) => {
    if (s === 0) return f.title.trim().length > 0;
    if (s === 1) return !!f.court && f.lawyerIds.length > 0;
    if (s === 2) return mode === "existing" ? !!clientId : nc.name.trim().length > 0;
    return true;
  };
  const why = [t("Give the case a title"), t("Pick a court and assign at least one lawyer"), t("Choose a client or enter the new client's name"), ""];

  const go = (to: number) => {
    if (to > step && !valid(step)) {
      toast.error(why[step]);
      return;
    }
    setDir(to > step ? 1 : -1);
    setStep(to);
  };

  const create = () => {
    if (conflicts.blocked) {
      toast.error(t("A partner or attorney needs to clear the possible conflict first"));
      return;
    }
    let cid = clientId;
    if (mode === "new") {
      cid = uid("cl");
      const c: Client = {
        id: cid,
        kind: nc.kind,
        name: nc.name.trim(),
        idType: nc.idType,
        idNumber: nc.idNumber,
        dob: nc.dob,
        address: nc.address,
        phone: nc.phone,
        email: nc.email || undefined,
        createdAt: todayISO(),
      };
      upsert("clients", c);
      log(`New client ${c.name} added`, "client", `client-${cid}`);
      files.forEach((file) => {
        const d: DocFile = {
          id: uid("d"),
          parentType: "client",
          parentId: cid,
          name: file.name,
          size: file.size,
          mime: file.type || "application/octet-stream",
          url: URL.createObjectURL(file),
          category: "ID copy",
          uploadedAt: todayISO(),
          uploadedBy: me.id,
        };
        upsert("docs", d);
      });
    }
    const id = uid("c");
    const lc: LegalCase = {
      id,
      ref,
      title: f.title.trim(),
      type: f.type,
      status: "Intake",
      priority: f.priority,
      court: f.court,
      courtCaseNo: f.courtCaseNo || undefined,
      judge: f.judge || undefined,
      clientId: cid,
      clientRole: f.clientRole,
      opposingParty: f.opposingParty || undefined,
      opposingCounsel: f.opposingCounsel || undefined,
      lawyerIds: f.lawyerIds,
      summary: f.summary,
      claimValue: f.claimValue ? Number(f.claimValue) : undefined,
      claimCurrency: f.claimValue ? f.claimCurrency : undefined,
      openedAt: todayISO(),
      conflictCheck: conflicts.record(),
    };
    upsert("cases", lc);
    log(`Case ${ref} opened for ${clientName}`, "case", `case-${id}`);
    toast.success(t("Case {ref} created", { ref }));
    close(false);
    navigate(`case-${id}`);
  };

  return (
    <>
      <DialogHeader>
        <DialogTitle>{t("New case")}</DialogTitle>
        <DialogDescription>
          {t("Reference {ref} is given when you create it.", { ref })}
        </DialogDescription>
      </DialogHeader>

      <ol className="grid grid-cols-4 gap-2">
        {STEPS.map((s, i) => (
          <li key={s}>
            <button
              type="button"
              onClick={() => (i < step ? go(i) : undefined)}
              className={cn("flex w-full flex-col gap-1.5 text-left", i < step && "cursor-pointer")}
            >
              <span className={cn("h-1 rounded-full bg-muted transition-colors", i <= step && "bg-primary")} />
              <span className={cn("flex items-center gap-1 text-xs", i === step ? "font-medium text-foreground" : "text-muted-foreground")}>
                {i < step ? <Check className="size-3.5 text-primary" /> : <span className="tabular-nums">{i + 1}.</span>}
                <span className="truncate">{t(s)}</span>
              </span>
            </button>
          </li>
        ))}
      </ol>

      <div className="relative min-h-[340px] overflow-hidden">
        <AnimatePresence mode="wait" initial={false} custom={dir}>
          <motion.div
            key={step}
            custom={dir}
            initial={{ opacity: 0, x: dir * 40 }}
            animate={{ opacity: 1, x: 0 }}
            exit={{ opacity: 0, x: dir * -40 }}
            transition={{ duration: 0.2, ease: "easeOut" }}
            className="grid gap-4 p-0.5"
          >
            {step === 0 && (
              <>
                <Field label={t("Case title")} htmlFor="nc-title">
                  <Input id="nc-title" autoFocus value={f.title} onChange={(e) => set("title", e.target.value)} placeholder={t("e.g. Sok Dara v. ABC Construction")} />
                </Field>
                <Field label={t("Type of case")}>
                  <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
                    {CASE_TYPES.map((ct) => (
                      <button
                        type="button"
                        key={ct.value}
                        onClick={() => set("type", ct.value)}
                        className={cn(
                          "cursor-pointer rounded-lg border px-3 py-2 text-left transition-colors hover:border-primary/50",
                          f.type === ct.value && "border-primary bg-primary/5 ring-1 ring-primary"
                        )}
                      >
                        <span className="block text-sm font-medium">{t(ct.value)}</span>
                        {t(ct.value) === ct.value && <span className="block font-khmer text-xs text-muted-foreground">{ct.kh}</span>}
                      </button>
                    ))}
                  </div>
                </Field>
                <div className="grid gap-4 sm:grid-cols-2">
                  <Field label={t("Priority")}>
                    <Select value={f.priority} onValueChange={(v) => set("priority", v as Priority)}>
                      <SelectTrigger>
                        <SelectValue />
                      </SelectTrigger>
                      <SelectContent>
                        {PRIORITIES.map((p) => (
                          <SelectItem key={p} value={p}>
                            {t(p)}
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  </Field>
                  <Field label={t("Client's role")}>
                    <Select value={f.clientRole} onValueChange={(v) => set("clientRole", v as LegalCase["clientRole"])}>
                      <SelectTrigger>
                        <SelectValue />
                      </SelectTrigger>
                      <SelectContent>
                        {ROLES.map((r) => (
                          <SelectItem key={r} value={r}>
                            {t(r)}
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  </Field>
                </div>
                <Field label={<>{t("What the case is about")} <Optional /></>} htmlFor="nc-sum">
                  <Textarea id="nc-sum" rows={3} value={f.summary} onChange={(e) => set("summary", e.target.value)} placeholder={t("Short summary of the facts and what the client wants")} />
                </Field>
                <div className="grid gap-4 sm:grid-cols-[1fr_160px_110px]">
                  <Field label={<>{t("Opposing party")} <Optional /></>} htmlFor="nc-opp">
                    <Input id="nc-opp" value={f.opposingParty} onChange={(e) => set("opposingParty", e.target.value)} />
                  </Field>
                  <Field label={<>{t("Claim value")} <Optional /></>} htmlFor="nc-claim">
                    <Input id="nc-claim" type="number" min={0} value={f.claimValue} onChange={(e) => set("claimValue", e.target.value)} />
                  </Field>
                  <Field label={t("Currency")}>
                    <Select value={f.claimCurrency} onValueChange={(v) => set("claimCurrency", v as Currency)}>
                      <SelectTrigger>
                        <SelectValue />
                      </SelectTrigger>
                      <SelectContent>
                        <SelectItem value="USD">USD</SelectItem>
                        <SelectItem value="KHR">KHR ៛</SelectItem>
                      </SelectContent>
                    </Select>
                  </Field>
                </div>
                <ConflictAlert check={conflicts} />
              </>
            )}

            {step === 1 && (
              <>
                <Field label={t("Court or forum")}>
                  <Select value={f.court} onValueChange={(v) => set("court", v)}>
                    <SelectTrigger className="h-auto min-h-9">
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      {COURTS.map((c) => (
                        <SelectItem key={c.name} value={c.name}>
                          <span className="flex flex-col">
                            <span>{c.name}</span>
                            <span className="font-khmer text-xs text-muted-foreground">{c.kh}</span>
                          </span>
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </Field>
                <div className="grid gap-4 sm:grid-cols-2">
                  <Field label={<>{t("Court case number")} <Optional /></>} htmlFor="nc-courtno">
                    <Input id="nc-courtno" value={f.courtCaseNo} onChange={(e) => set("courtCaseNo", e.target.value)} placeholder={t("Given by the court clerk")} />
                  </Field>
                  <Field label={<>{t("Judge")} <Optional /></>} htmlFor="nc-judge">
                    <Input id="nc-judge" value={f.judge} onChange={(e) => set("judge", e.target.value)} />
                  </Field>
                  <Field label={<>{t("Opposing counsel")} <Optional /></>} className="sm:col-span-2" htmlFor="nc-counsel">
                    <Input id="nc-counsel" value={f.opposingCounsel} onChange={(e) => set("opposingCounsel", e.target.value)} />
                  </Field>
                </div>
                <Field label={t("Assign lawyers")} hint={t("The first lawyer is the lead lawyer and signs the case documents.")}>
                  <StaffPicker value={f.lawyerIds} onChange={(ids) => set("lawyerIds", ids)} lawyersOnly placeholder={t("Assign lawyers")} />
                </Field>
              </>
            )}

            {step === 2 && (
              <>
                <div className="grid grid-cols-2 gap-2">
                  {(
                    [
                      { m: "existing", icon: Users, label: t("Existing client"), sub: t("{n} in your client list", { n: db.clients.length }) },
                      { m: "new", icon: UserPlus, label: t("New client"), sub: t("Enter ID, birthday, address, phone") },
                    ] as const
                  ).map(({ m, icon: Icon, label, sub }) => (
                    <button
                      type="button"
                      key={m}
                      onClick={() => setMode(m)}
                      className={cn(
                        "flex cursor-pointer items-start gap-3 rounded-lg border p-3 text-left transition-colors hover:border-primary/50",
                        mode === m && "border-primary bg-primary/5 ring-1 ring-primary"
                      )}
                    >
                      <Icon className="mt-0.5 size-4 text-primary" />
                      <span>
                        <span className="block text-sm font-medium">{label}</span>
                        <span className="block text-xs text-muted-foreground">{sub}</span>
                      </span>
                    </button>
                  ))}
                </div>
                {mode === "existing" ? (
                  <div className="grid gap-2">
                    <div className="relative">
                      <Search className="absolute top-2.5 left-2.5 size-4 text-muted-foreground" />
                      <Input value={clientQ} onChange={(e) => setClientQ(e.target.value)} placeholder={t("Search by name, phone or ID number")} aria-label={t("Search clients")} className="pl-8" />
                    </div>
                    <div className="grid max-h-64 gap-1 overflow-y-auto rounded-lg border p-1">
                      {clients.map((c) => (
                        <button
                          type="button"
                          key={c.id}
                          onClick={() => setClientId(c.id)}
                          className={cn(
                            "flex cursor-pointer items-center gap-3 rounded-md px-2 py-1.5 text-left text-sm hover:bg-accent",
                            clientId === c.id && "bg-primary/10"
                          )}
                        >
                          <PersonAvatar name={c.name} className="size-8" />
                          <span className="min-w-0 flex-1">
                            <span className="block truncate font-medium">
                              {c.name} {c.nameKh && <span className="font-khmer font-normal text-muted-foreground">{c.nameKh}</span>}
                            </span>
                            <span className="block truncate text-xs text-muted-foreground">
                              {t(c.idType)} {c.idNumber} · {c.phone}
                            </span>
                          </span>
                          {clientId === c.id && <Check className="size-4 text-primary" />}
                        </button>
                      ))}
                      {clients.length === 0 && <p className="py-6 text-center text-sm text-muted-foreground">{t("No client matches. Create a new one.")}</p>}
                    </div>
                  </div>
                ) : (
                  <div className="grid gap-4">
                    <div className="grid gap-4 sm:grid-cols-2">
                      <Field label={t("Client type")}>
                        <Select value={nc.kind} onValueChange={(v) => setNc({ ...nc, kind: v as Client["kind"] })}>
                          <SelectTrigger>
                            <SelectValue />
                          </SelectTrigger>
                          <SelectContent>
                            <SelectItem value="Individual">{t("Individual")}</SelectItem>
                            <SelectItem value="Company">{t("Company")}</SelectItem>
                          </SelectContent>
                        </Select>
                      </Field>
                      <Field label={<>{t("Email")} <Optional /></>} htmlFor="ncl-email">
                        <Input id="ncl-email" type="email" value={nc.email} onChange={(e) => setNc({ ...nc, email: e.target.value })} />
                      </Field>
                    </div>
                    <PersonFields value={nc} onChange={setNc} idPrefix="ncl" nameLabel={nc.kind === "Company" ? t("Company name") : t("Full name")} />
                    <Field label={<>{t("Documents")} <Optional /></>} hint={t("ID card or passport copy, company registration. Kept in this browser only.")}>
                      <div className="grid gap-2">
                        <Button type="button" variant="outline" className="w-fit" onClick={() => fileInput.current?.click()}>
                          <FileUp /> {t("Upload files")}
                        </Button>
                        <input
                          ref={fileInput}
                          type="file"
                          multiple
                          className="hidden"
                          onChange={(e) => {
                            const list = e.target.files;
                            if (list) setFiles((s) => [...s, ...Array.from(list)]);
                            e.target.value = "";
                          }}
                        />
                        {files.map((file, i) => (
                          <div key={i} className="flex items-center gap-2 rounded-md border px-2 py-1 text-sm">
                            <span className="flex-1 truncate">{file.name}</span>
                            <span className="text-xs text-muted-foreground">{fileSize(file.size)}</span>
                            <Button type="button" variant="ghost" size="icon-sm" onClick={() => setFiles((s) => s.filter((_, j) => j !== i))} aria-label={t("Remove file")}>
                              <Trash2 />
                            </Button>
                          </div>
                        ))}
                      </div>
                    </Field>
                  </div>
                )}
              </>
            )}

            {step === 3 && (
              <div className="grid gap-4 rounded-lg border bg-muted/30 p-4">
                <div>
                  <p className="font-mono text-xs text-muted-foreground">{ref}</p>
                  <p className="text-lg font-semibold">{f.title}</p>
                  <div className="mt-1 flex flex-wrap gap-2">
                    <Badge variant="info">
                      {t(f.type)} {t(f.type) === f.type && <span className="font-khmer">{typeMeta.kh}</span>}
                    </Badge>
                    <Badge variant="outline">{t("{priority} priority", { priority: t(f.priority) })}</Badge>
                    <Badge variant="secondary">{t("Intake")}</Badge>
                  </div>
                </div>
                <dl className="grid gap-3 sm:grid-cols-2">
                  <KV label={t("Court")}>{f.court}</KV>
                  <KV label={t("Court case number")}>{f.courtCaseNo}</KV>
                  <KV label={t("Client")}>
                    {clientName} ({t(f.clientRole)}){mode === "new" && <Badge variant="success" className="ml-2">{t("New")}</Badge>}
                  </KV>
                  <KV label={t("Opposing party")}>{f.opposingParty}</KV>
                  <KV label={t("Lawyers")}>{f.lawyerIds.map((id) => staff(id)?.name).join(", ")}</KV>
                  <KV label={t("Claim value")}>{f.claimValue ? money(Number(f.claimValue), f.claimCurrency) : ""}</KV>
                  {mode === "new" && files.length > 0 && <KV label={t("Client documents")}>{t("{n} file(s)", { n: files.length })}</KV>}
                </dl>
                {f.summary && <p className="text-sm text-muted-foreground">{f.summary}</p>}
                <ConflictAlert check={conflicts} />
              </div>
            )}
          </motion.div>
        </AnimatePresence>
      </div>

      <div className="flex items-center justify-between gap-2">
        <Button variant="ghost" onClick={() => (step === 0 ? close(false) : go(step - 1))}>
          {step === 0 ? t("Cancel") : (
            <>
              <ArrowLeft /> {t("Back")}
            </>
          )}
        </Button>
        {step < STEPS.length - 1 ? (
          <Button onClick={() => go(step + 1)}>
            {t("Next")} <ArrowRight />
          </Button>
        ) : (
          <Button onClick={create} className="h-9" disabled={conflicts.blocked}>
            <Check /> {t("Create case")}
          </Button>
        )}
      </div>
    </>
  );
}
