"use client";

import { useState } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Textarea } from "@/components/ui/textarea";
import { Field, StaffPicker } from "@/components/common";
import { CASE_TYPES, COURTS, PRIORITIES } from "@/lib/constants";
import { useLang, useT } from "@/lib/i18n";
import { useDB } from "@/lib/store";
import type { CaseType, Currency, LegalCase, Priority } from "@/lib/types";

const ROLES: LegalCase["clientRole"][] = ["Plaintiff", "Defendant", "Accused", "Victim", "Applicant", "Respondent"];

export function EditCaseDialog({ legalCase, open, onOpenChange }: { legalCase: LegalCase; open: boolean; onOpenChange: (v: boolean) => void }) {
  const t = useT();
  const { lang } = useLang();
  const { upsert, log } = useDB();
  const [d, setD] = useState<LegalCase>(legalCase);
  const [wasOpen, setWasOpen] = useState(open);
  if (open !== wasOpen) {
    setWasOpen(open);
    if (open) setD(legalCase);
  }
  const set = <K extends keyof LegalCase>(k: K, v: LegalCase[K]) => setD((s) => ({ ...s, [k]: v }));

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-2xl">
        <DialogHeader>
          <DialogTitle>{t("Edit case details")}</DialogTitle>
          <DialogDescription className="font-mono">{d.ref}</DialogDescription>
        </DialogHeader>
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label={t("Title")} className="sm:col-span-2">
            <Input value={d.title} onChange={(e) => set("title", e.target.value)} />
          </Field>
          <Field label={t("Type")}>
            <Select value={d.type} onValueChange={(v) => set("type", v as CaseType)}>
              <SelectTrigger>
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {CASE_TYPES.map((ct) => (
                  <SelectItem key={ct.value} value={ct.value}>
                    {t(ct.value)} {lang === "en" && <span className="font-khmer text-muted-foreground">{ct.kh}</span>}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </Field>
          <Field label={t("Priority")}>
            <Select value={d.priority} onValueChange={(v) => set("priority", v as Priority)}>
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
          <Field label={t("Court or forum")} className="sm:col-span-2">
            <Select value={d.court} onValueChange={(v) => set("court", v)}>
              <SelectTrigger>
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {COURTS.map((c) => (
                  <SelectItem key={c.name} value={c.name}>
                    {lang === "km" ? <span className="font-khmer">{c.kh}</span> : c.name}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </Field>
          <Field label={t("Court case number")}>
            <Input value={d.courtCaseNo ?? ""} onChange={(e) => set("courtCaseNo", e.target.value)} />
          </Field>
          <Field label={t("Judge")}>
            <Input value={d.judge ?? ""} onChange={(e) => set("judge", e.target.value)} />
          </Field>
          <Field label={t("Opposing party")}>
            <Input value={d.opposingParty ?? ""} onChange={(e) => set("opposingParty", e.target.value)} />
          </Field>
          <Field label={t("Opposing counsel")}>
            <Input value={d.opposingCounsel ?? ""} onChange={(e) => set("opposingCounsel", e.target.value)} />
          </Field>
          <Field label={t("Client's role")}>
            <Select value={d.clientRole} onValueChange={(v) => set("clientRole", v as LegalCase["clientRole"])}>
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
          <div className="grid grid-cols-[1fr_auto] gap-2">
            <Field label={t("Claim value")}>
              <Input type="number" min={0} value={d.claimValue ?? ""} onChange={(e) => set("claimValue", e.target.value ? Number(e.target.value) : undefined)} />
            </Field>
            <Field label={t("Currency")}>
              <Select value={d.claimCurrency ?? "USD"} onValueChange={(v) => set("claimCurrency", v as Currency)}>
                <SelectTrigger className="min-w-24">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="USD">USD</SelectItem>
                  <SelectItem value="KHR">KHR</SelectItem>
                </SelectContent>
              </Select>
            </Field>
          </div>
          <Field label={t("Lawyers")} className="sm:col-span-2">
            <StaffPicker value={d.lawyerIds} onChange={(ids) => set("lawyerIds", ids)} lawyersOnly />
          </Field>
          <Field label={t("What the case is about")} className="sm:col-span-2">
            <Textarea rows={4} value={d.summary} onChange={(e) => set("summary", e.target.value)} />
          </Field>
        </div>
        <DialogFooter>
          <Button variant="outline" onClick={() => onOpenChange(false)}>
            {t("Cancel")}
          </Button>
          <Button
            onClick={() => {
              if (!d.title.trim()) return toast.error(t("The case needs a title"));
              upsert("cases", { ...d, claimCurrency: d.claimValue ? (d.claimCurrency ?? "USD") : undefined });
              log(`Case ${d.ref} details updated`, "case", `case-${d.id}`);
              toast.success(t("Case details saved"));
              onOpenChange(false);
            }}
          >
            {t("Save changes")}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
