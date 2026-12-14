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
import { FirmFields, FirmHeaderPreview } from "./setup";

export function SettingsView() {
  const { db, updateFirm, reset, can } = useDB();
  const manage = can("settings.manage");
  const [confirm, setConfirm] = useState(false);
  const [rate, setRate] = useState(String(db.firm.khrRate));

  return (
    <div>
      <PageHeader title="Firm settings" kh="ការកំណត់" description="Your firm's details appear on invoices, receipts and document headers. Changes save as you type." />
      <div className="grid gap-6 xl:grid-cols-[1fr_360px]">
        <div className="grid content-start gap-6">
        <Card>
          <CardHeader>
            <CardTitle>Firm profile</CardTitle>
            <CardDescription>All fields are optional.</CardDescription>
          </CardHeader>
          <CardContent>
            <FirmFields />
          </CardContent>
        </Card>
        <LanguageCard />
        <SecurityCard />
        </div>
        <div className="grid content-start gap-6">
          <div>
            <p className="mb-2 text-sm font-medium">Header preview</p>
            <FirmHeaderPreview />
          </div>
          <Card>
            <CardHeader>
              <CardTitle>Currency</CardTitle>
              <CardDescription>Invoices can be in US dollars or riel. This rate converts between them.</CardDescription>
            </CardHeader>
            <CardContent className="grid gap-3">
              <Field label="Riel per 1 USD" htmlFor="khr-rate">
                <div className="flex gap-2">
                  <Input id="khr-rate" type="number" min={1} value={rate} onChange={(e) => setRate(e.target.value)} />
                  <Button
                    onClick={() => {
                      const n = Number(rate);
                      if (!n || n < 1) return toast.error("Enter a rate above 0");
                      updateFirm({ khrRate: n });
                      toast.success(`Rate saved: 1 USD = ${n.toLocaleString()} ៛`);
                    }}
                  >
                    Save
                  </Button>
                </div>
              </Field>
              <p className="text-xs text-muted-foreground">
                Example: {money(100)} = {money(100 * (Number(rate) || db.firm.khrRate), "KHR")}
              </p>
            </CardContent>
          </Card>
          <Card>
            <CardHeader>
              <CardTitle>Access levels
              </CardTitle>
              <CardDescription>Each person has one level. Partners change levels on the Team page.</CardDescription>
            </CardHeader>
            <CardContent className="grid gap-2">
              {ACCESS_LEVELS.map((a) => (
                <div key={a.value} className="flex items-center justify-between gap-2 text-sm">
                  <AccessBadge level={a.value} />
                  <span className="text-muted-foreground">
                    {db.staff.filter((s) => s.access === a.value && s.account !== "Disabled").length} people
                  </span>
                </div>
              ))}
              <Button variant="outline" className="mt-1 justify-start" onClick={() => navigate("team")}>
                <KeyRound /> See what each level can do
              </Button>
            </CardContent>
          </Card>
          <Card>
            <CardHeader>
              <CardTitle>Prototype tools</CardTitle>
            </CardHeader>
            <CardContent className="grid gap-2">
              <Button variant="outline" className="justify-start" onClick={() => navigate("setup")}>
                <Wand2 /> Run first-time setup again
              </Button>
              <Button variant="outline" className="justify-start text-destructive" disabled={!manage} onClick={() => setConfirm(true)}>
                <RotateCcw /> Reset sample data
              </Button>
            </CardContent>
          </Card>
        </div>
      </div>

      <Dialog open={confirm} onOpenChange={setConfirm}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Reset sample data?</DialogTitle>
            <DialogDescription>
              This removes the cases, contracts, clients, invoices, accounts and changes you made in this browser and loads the original sample data. You will be signed out.
            </DialogDescription>
          </DialogHeader>
          <DialogFooter>
            <Button variant="outline" onClick={() => setConfirm(false)}>
              Cancel
            </Button>
            <Button
              variant="destructive"
              onClick={() => {
                reset();
                setConfirm(false);
                toast.success("Sample data restored. Sign in with any sample account.");
                navigate("dashboard");
              }}
            >
              <RefreshCw /> Reset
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
  const setInvoice = (v: InvoiceLang) => {
    if (v === db.firm.invoiceLang) return;
    if (updateFirm({ invoiceLang: v }, `Invoice language set to ${v === "km" ? "Khmer only" : "English only"}`))
      toast.success(v === "km" ? "Invoices now print in Khmer" : "Invoices now print in English");
  };
  const setDoc = (v: DocLang) => {
    if (v === db.firm.docLang) return;
    if (updateFirm({ docLang: v }, `Document language set to ${v === "km" ? "Khmer only" : "Khmer and English"}`))
      toast.success(v === "km" ? "New documents and contracts start in Khmer only" : "New documents and contracts start in Khmer and English");
  };
  return (
    <Card>
      <CardHeader>
        <CardTitle>Languages
        </CardTitle>
        <CardDescription>The default for new paperwork. You can still switch language on each invoice, document or contract.</CardDescription>
      </CardHeader>
      <CardContent className="grid gap-5">
        <div className="grid gap-2">
          <Label className="flex items-center gap-2">
            <Receipt className="size-4 text-muted-foreground" /> Invoices and receipts
          </Label>
          <Choice
            label="Invoice language"
            value={db.firm.invoiceLang}
            onChange={setInvoice}
            options={[
              { value: "km", title: "ខ្មែរ (Khmer only)", hint: "Recommended for clients in Cambodia", kh: true },
              { value: "en", title: "English only", hint: "For foreign clients and companies" },
            ]}
          />
          {db.firm.invoiceLang === "en" && (
            <Alert>
              <AlertDescription className="text-xs">
                The General Department of Taxation expects VAT tax invoices to show Khmer. Keep Khmer for tax invoices you file, and use English for client copies.
              </AlertDescription>
            </Alert>
          )}
        </div>
        <div className="grid gap-2">
          <Label className="flex items-center gap-2">
            <FileText className="size-4 text-muted-foreground" /> Legal documents and contracts
          </Label>
          <Choice
            label="Document language"
            value={db.firm.docLang}
            onChange={setDoc}
            options={[
              { value: "km", title: "ខ្មែរ (Khmer only)", hint: "For courts, ministries and local parties", kh: true },
              { value: "km-en", title: "ខ្មែរ + English", hint: "Khmer first, English under each line" },
            ]}
          />
          <p className="text-xs text-muted-foreground">If the two versions ever differ, the Khmer text governs. Bilingual contracts say so in their final article.</p>
        </div>
      </CardContent>
    </Card>
  );
}

function SecurityCard() {
  const { db, updateFirm } = useDB();
  const sec = db.firm.security;
  return (
    <Card>
      <CardHeader>
        <CardTitle>Sign-in security
        </CardTitle>
        <CardDescription>Applies to everyone at the firm. In this prototype the code step accepts any 6 digits.</CardDescription>
      </CardHeader>
      <CardContent className="grid gap-4">
        <div className="flex items-start justify-between gap-4">
          <div className="grid gap-0.5">
            <Label htmlFor="req-2fa">Ask for a code at sign-in</Label>
            <span className="text-xs text-muted-foreground">After the password, each person enters a 6-digit code from their phone.</span>
          </div>
          <Switch
            id="req-2fa"
            checked={sec.require2fa}
            onCheckedChange={(v) => {
              if (updateFirm({ security: { ...sec, require2fa: v } }, v ? "Turned on sign-in codes for everyone" : "Turned off sign-in codes"))
                toast.success(v ? "Everyone will be asked for a code at sign-in" : "Sign-in codes turned off");
            }}
          />
        </div>
        <div className="flex items-center justify-between gap-4">
          <div className="grid gap-0.5">
            <Label htmlFor="session-len">Sign people out after</Label>
            <span className="text-xs text-muted-foreground">How long someone stays signed in on one device.</span>
          </div>
          <Select
            value={String(sec.sessionHours)}
            onValueChange={(v) => {
              if (updateFirm({ security: { ...sec, sessionHours: Number(v) } }, `Sign-in length set to ${v} hours`)) toast.success("Saved");
            }}
          >
            <SelectTrigger id="session-len" className="w-32">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              {[4, 8, 12, 24, 72].map((h) => (
                <SelectItem key={h} value={String(h)}>
                  {h < 24 ? `${h} hours` : `${h / 24} day${h > 24 ? "s" : ""}`}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>
      </CardContent>
    </Card>
  );
}
