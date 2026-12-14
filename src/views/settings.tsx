"use client";

import { useState } from "react";
import { FileText, KeyRound, Receipt, RefreshCw, RotateCcw, Wand2 } from "lucide-react";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Switch } from "@/components/ui/switch";
import { ACCESS_LEVELS } from "@/lib/permissions";
import type { DocLang, InvoiceLang } from "@/lib/types";
import { AccessBadge } from "./auth";
import { cn } from "@/lib/utils";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Field, PageHeader } from "@/components/common";
import { money } from "@/lib/format";
import { navigate } from "@/lib/router";
import { useDB } from "@/lib/store";
import { useLang, useT } from "@/lib/i18n";
import { FirmFields, FirmHeaderPreview } from "./setup";
import { DeadlineSettings } from "@/components/deadline-settings";
import { TelegramSettings } from "@/components/telegram-settings";

export function SettingsView() {
  const { db, updateFirm, reset, can } = useDB();
  const manage = can("settings.manage");
  const [confirm, setConfirm] = useState(false);
  const [rate, setRate] = useState(String(db.firm.khrRate));
  const [hourly, setHourly] = useState(String(db.firm.defaultHourlyRate ?? 100));
  const t = useT();
  const { lang } = useLang();

  return (
    <div>
      <PageHeader
        title={t("Firm settings")}
        kh={lang === "en" ? "ការកំណត់" : undefined}
        description={t("Your firm's details appear on invoices, receipts and document headers. Changes save as you type.")}
      />
      <div className="grid gap-6 xl:grid-cols-[1fr_360px]">
        <div className="grid content-start gap-6">
        <Card>
          <CardHeader>
            <CardTitle>{t("Firm profile")}</CardTitle>
            <CardDescription>{t("All fields are optional.")}</CardDescription>
          </CardHeader>
          <CardContent>
            <FirmFields />
          </CardContent>
        </Card>
        <LanguageCard />
        <DeadlineSettings />
        <TelegramSettings />
        <SecurityCard />
        </div>
        <div className="grid content-start gap-6">
          <div>
            <p className="mb-2 text-sm font-medium">{t("Header preview")}</p>
            <FirmHeaderPreview />
          </div>
          <Card>
            <CardHeader>
              <CardTitle>{t("Currency")}</CardTitle>
              <CardDescription>{t("Invoices can be in US dollars or riel. This rate converts between them.")}</CardDescription>
            </CardHeader>
            <CardContent className="grid gap-3">
              <Field label={t("Riel per 1 USD")} htmlFor="khr-rate">
                <div className="flex gap-2">
                  <Input id="khr-rate" type="number" min={1} value={rate} onChange={(e) => setRate(e.target.value)} />
                  <Button
                    onClick={() => {
                      const n = Number(rate);
                      if (!n || n < 1) return toast.error(t("Enter a rate above 0"));
                      updateFirm({ khrRate: n });
                      toast.success(t("Rate saved: 1 USD = {rate} ៛", { rate: n.toLocaleString("en-US") }));
                    }}
                  >
                    {t("Save")}
                  </Button>
                </div>
              </Field>
              <p className="text-xs text-muted-foreground">
                {t("Example: {usd} = {khr}", { usd: money(100), khr: money(100 * (Number(rate) || db.firm.khrRate), "KHR") })}
              </p>
              <Field label={t("Default hourly rate (USD)")} htmlFor="hourly-rate" hint={t("Used for time entries when a person has no rate of their own.")}>
                <div className="flex gap-2">
                  <Input id="hourly-rate" type="number" min={0} step={5} value={hourly} disabled={!manage} onChange={(e) => setHourly(e.target.value)} />
                  <Button
                    variant="outline"
                    disabled={!manage}
                    onClick={() => {
                      const n = Number(hourly);
                      if (!(n >= 0)) return toast.error(t("Enter a rate of 0 or more"));
                      updateFirm({ defaultHourlyRate: n });
                      toast.success(t("Default rate saved: {amount} an hour", { amount: money(n) }));
                    }}
                  >
                    {t("Save")}
                  </Button>
                </div>
              </Field>
            </CardContent>
          </Card>
          <Card>
            <CardHeader>
              <CardTitle>{t("Access levels")}</CardTitle>
              <CardDescription>{t("Each person has one level. Partners change levels on the Team page.")}</CardDescription>
            </CardHeader>
            <CardContent className="grid gap-2">
              {ACCESS_LEVELS.map((a) => (
                <div key={a.value} className="flex items-center justify-between gap-2 text-sm">
                  <AccessBadge level={a.value} />
                  <span className="text-muted-foreground">
                    {t("{n} people", { n: db.staff.filter((s) => s.access === a.value && s.account !== "Disabled").length })}
                  </span>
                </div>
              ))}
              <Button variant="outline" className="mt-1 justify-start" onClick={() => navigate("team")}>
                <KeyRound /> {t("See what each level can do")}
              </Button>
            </CardContent>
          </Card>
          <Card>
            <CardHeader>
              <CardTitle>{t("Prototype tools")}</CardTitle>
            </CardHeader>
            <CardContent className="grid gap-2">
              <Button variant="outline" className="justify-start" onClick={() => navigate("setup")}>
                <Wand2 /> {t("Run first-time setup again")}
              </Button>
              <Button variant="outline" className="justify-start text-destructive" disabled={!manage} onClick={() => setConfirm(true)}>
                <RotateCcw /> {t("Reset sample data")}
              </Button>
            </CardContent>
          </Card>
        </div>
      </div>

      <Dialog open={confirm} onOpenChange={setConfirm}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>{t("Reset sample data?")}</DialogTitle>
            <DialogDescription>
              {t("This removes the cases, contracts, clients, invoices, accounts and changes you made in this browser and loads the original sample data. You will be signed out.")}
            </DialogDescription>
          </DialogHeader>
          <DialogFooter>
            <Button variant="outline" onClick={() => setConfirm(false)}>
              {t("Cancel")}
            </Button>
            <Button
              variant="destructive"
              onClick={() => {
                reset();
                setConfirm(false);
                toast.success(t("Sample data restored. Sign in with any sample account."));
                navigate("dashboard");
              }}
            >
              <RefreshCw /> {t("Reset")}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}

function Choice<T extends string>({
  value,
  onChange,
  options,
  label,
}: {
  value: T;
  onChange: (v: T) => void;
  options: { value: T; title: string; hint: string; kh?: boolean }[];
  label: string;
}) {
  return (
    <div role="radiogroup" aria-label={label} className="grid gap-2 sm:grid-cols-2">
      {options.map((o) => (
        <button
          key={o.value}
          type="button"
          role="radio"
          aria-checked={value === o.value}
          onClick={() => onChange(o.value)}
          className={cn(
            "grid gap-0.5 rounded-lg border p-3 text-left transition-colors hover:bg-muted/50",
            value === o.value && "border-primary bg-primary/5 ring-1 ring-primary",
          )}
        >
          <span className={cn("text-sm font-medium", o.kh && "font-khmer")}>{o.title}</span>
          <span className="text-xs text-muted-foreground">{o.hint}</span>
        </button>
      ))}
    </div>
  );
}

function LanguageCard() {
  const { db, updateFirm } = useDB();
  const t = useT();
  const setInvoice = (v: InvoiceLang) => {
    if (v === db.firm.invoiceLang) return;
    if (updateFirm({ invoiceLang: v }, `Invoice language set to ${v === "km" ? "Khmer only" : "English only"}`))
      toast.success(v === "km" ? t("Invoices now print in Khmer") : t("Invoices now print in English"));
  };
  const setDoc = (v: DocLang) => {
    if (v === db.firm.docLang) return;
    if (updateFirm({ docLang: v }, `Document language set to ${v === "km" ? "Khmer only" : "Khmer and English"}`))
      toast.success(v === "km" ? t("New documents and contracts start in Khmer only") : t("New documents and contracts start in Khmer and English"));
  };
  return (
    <Card>
      <CardHeader>
        <CardTitle>{t("Document languages")}</CardTitle>
        <CardDescription>{t("The default for new paperwork. You can still switch language on each invoice, document or contract.")}</CardDescription>
      </CardHeader>
      <CardContent className="grid gap-5">
        <div className="grid gap-2">
          <Label className="flex items-center gap-2">
            <Receipt className="size-4 text-muted-foreground" /> {t("Invoices and receipts")}
          </Label>
          <Choice
            label={t("Invoice language")}
            value={db.firm.invoiceLang}
            onChange={setInvoice}
            options={[
              { value: "km", title: t("ខ្មែរ (Khmer only)"), hint: t("Recommended for clients in Cambodia"), kh: true },
              { value: "en", title: t("English only"), hint: t("For foreign clients and companies") },
            ]}
          />
          {db.firm.invoiceLang === "en" && (
            <Alert>
              <AlertDescription className="text-xs">
                {t("The General Department of Taxation expects VAT tax invoices to show Khmer. Keep Khmer for tax invoices you file, and use English for client copies.")}
              </AlertDescription>
            </Alert>
          )}
        </div>
        <div className="grid gap-2">
          <Label className="flex items-center gap-2">
            <FileText className="size-4 text-muted-foreground" /> {t("Legal documents and contracts")}
          </Label>
          <Choice
            label={t("Document language")}
            value={db.firm.docLang}
            onChange={setDoc}
            options={[
              { value: "km", title: t("ខ្មែរ (Khmer only)"), hint: t("For courts, ministries and local parties"), kh: true },
              { value: "km-en", title: t("ខ្មែរ + English"), hint: t("Khmer first, English under each line") },
            ]}
          />
          <p className="text-xs text-muted-foreground">{t("If the two versions ever differ, the Khmer text governs. Bilingual contracts say so in their final article.")}</p>
        </div>
      </CardContent>
    </Card>
  );
}

function SecurityCard() {
  const { db, updateFirm } = useDB();
  const sec = db.firm.security;
  const t = useT();
  return (
    <Card>
      <CardHeader>
        <CardTitle>{t("Sign-in security")}</CardTitle>
        <CardDescription>{t("Applies to everyone at the firm. In this prototype the code step accepts any 6 digits.")}</CardDescription>
      </CardHeader>
      <CardContent className="grid gap-4">
        <div className="flex items-start justify-between gap-4">
          <div className="grid gap-0.5">
            <Label htmlFor="req-2fa">{t("Ask for a code at sign-in")}</Label>
            <span className="text-xs text-muted-foreground">{t("After the password, each person enters a 6-digit code from their phone.")}</span>
          </div>
          <Switch
            id="req-2fa"
            checked={sec.require2fa}
            onCheckedChange={(v) => {
              if (updateFirm({ security: { ...sec, require2fa: v } }, v ? "Turned on sign-in codes for everyone" : "Turned off sign-in codes"))
                toast.success(v ? t("Everyone will be asked for a code at sign-in") : t("Sign-in codes turned off"));
            }}
          />
        </div>
        <div className="flex items-center justify-between gap-4">
          <div className="grid gap-0.5">
            <Label htmlFor="session-len">{t("Sign people out after")}</Label>
            <span className="text-xs text-muted-foreground">{t("How long someone stays signed in on one device.")}</span>
          </div>
          <Select
            value={String(sec.sessionHours)}
            onValueChange={(v) => {
              if (updateFirm({ security: { ...sec, sessionHours: Number(v) } }, `Sign-in length set to ${v} hours`)) toast.success(t("Saved"));
            }}
          >
            <SelectTrigger id="session-len" className="w-auto min-w-32">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              {[4, 8, 12, 24, 72].map((h) => (
                <SelectItem key={h} value={String(h)}>
                  {h < 24 ? t("{n} hours", { n: h }) : h === 24 ? t("1 day") : t("{n} days", { n: h / 24 })}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>
      </CardContent>
    </Card>
  );
}
