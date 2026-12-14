"use client";

import { useState } from "react";
import { AnimatePresence, motion } from "motion/react";
import { ArrowLeft, ArrowRight, Building2, Check, Mail, MapPin, Phone, Scale, Trash2, UserPlus, Users } from "lucide-react";
import { toast } from "sonner";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Textarea } from "@/components/ui/textarea";
import { Field, Optional, PersonAvatar, PhotoUpload } from "@/components/common";
import { LAWYER_ROLES, type Staff, type StaffRole } from "@/lib/types";
import { todayISO, uid } from "@/lib/format";
import { navigate } from "@/lib/router";
import { accessForRole } from "@/lib/permissions";
import { useDB } from "@/lib/store";
import { cn } from "@/lib/utils";
import { interpolate, useLang, useT } from "@/lib/i18n";

const STEPS = [
  { title: "Your firm", kh: "ព័ត៌មានក្រុមហ៊ុន", hint: "Name, logo and contact details" },
  { title: "Your lawyers", kh: "មេធាវី", hint: "Who works on cases" },
  { title: "All set", kh: "រួចរាល់", hint: "Open your workspace" },
];

export function FirmHeaderPreview({ className }: { className?: string }) {
  const { db } = useDB();
  const t = useT();
  const f = db.firm;
  return (
    <div className={cn("relative overflow-hidden rounded-lg bg-white p-5 text-neutral-800 shadow-sm ring-1 ring-black/5", className)}>
      <div className="flex items-start gap-3">
        {f.logo ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img src={f.logo} alt="" className="size-12 rounded-md object-contain" />
        ) : (
          <div className="flex size-12 shrink-0 items-center justify-center rounded-md bg-[#1b3e69] text-lg font-bold text-white">
            {(f.name || "F").slice(0, 1)}
          </div>
        )}
        <div className="min-w-0 flex-1">
          <p className="truncate font-semibold text-neutral-900">{f.name || t("Your law firm")}</p>
          {f.nameKh && <p className="truncate font-khmer text-xs">{f.nameKh}</p>}
          <p className="line-clamp-2 text-[11px] text-neutral-500">{f.address || t("Address")}</p>
          <p className="truncate text-[11px] text-neutral-500">
            {[f.phone, f.email].filter(Boolean).join(" · ") || `${t("Phone")} · ${t("Email")}`}
          </p>
        </div>
        <div className="text-right">
          <p className="text-sm font-bold text-[#1b3e69]">INVOICE</p>
          <p className="font-mono text-[10px] text-neutral-500">INV-{new Date().getFullYear()}-0001</p>
        </div>
      </div>
      <div className="mt-4 space-y-1.5">
        <div className="h-2 w-3/4 rounded bg-neutral-100" />
        <div className="h-2 w-1/2 rounded bg-neutral-100" />
        <div className="h-2 w-2/3 rounded bg-neutral-100" />
      </div>
      <p className="mt-3 text-[10px] text-neutral-400">{t("Preview of your invoice and letter header")}</p>
    </div>
  );
}

export function SetupView() {
  const { db, updateFirm, upsert, remove } = useDB();
  const t = useT();
  const { lang } = useLang();
  const km = lang === "km";
  const [step, setStep] = useState(0);
  const f = db.firm;
  const lawyers = db.staff.filter((s) => LAWYER_ROLES.includes(s.role));

  const finish = () => {
    updateFirm({ setupDone: true });
    toast.success(f.name ? t("Welcome to Sala, {firm}", { firm: f.name }) : t("Welcome to Sala"));
    navigate("dashboard");
  };

  const skip = (
    <button type="button" onClick={finish} className="cursor-pointer text-sm text-muted-foreground underline-offset-4 hover:text-foreground hover:underline">
      {t("Skip and use the sample firm")}
    </button>
  );

  return (
    <div className="min-h-dvh lg:grid lg:grid-cols-[420px_1fr]">
      {/* Brand panel */}
      <aside className="relative overflow-hidden bg-sidebar px-6 py-8 text-sidebar-foreground sm:px-10 lg:sticky lg:top-0 lg:flex lg:h-dvh lg:flex-col">
        <div className="relative flex items-center gap-3">
          <div className="flex size-10 items-center justify-center rounded-lg bg-sidebar-primary text-sidebar-primary-foreground">
            <Scale className="size-5" />
          </div>
          <div>
            <p className="font-semibold">Sala</p>
            <p className="text-xs text-sidebar-foreground/60">{t("Legal case management for Cambodian firms")}</p>
          </div>
        </div>
        <div className="relative mt-8 lg:mt-14">
          <h1 className={cn("text-3xl font-semibold tracking-tight text-white sm:text-4xl", km ? "leading-snug" : "leading-tight")}>
            {t("Set up your firm in a minute")}
          </h1>
          {!km && <p className="mt-2 font-khmer text-sm text-sidebar-foreground/70">រៀបចំការិយាល័យមេធាវីរបស់អ្នក</p>}
          <p className="mt-3 max-w-sm text-sm text-sidebar-foreground/70">{t("Every field is optional. You can change all of it later in Firm settings.")}</p>
        </div>
        <ol className="relative mt-8 hidden space-y-1 lg:block">
          {STEPS.map((s, i) => (
            <li key={s.title}>
              <button
                type="button"
                onClick={() => setStep(i)}
                className={cn(
                  "flex w-full cursor-pointer items-center gap-3 rounded-lg px-3 py-2.5 text-left transition-colors",
                  step === i ? "bg-sidebar-accent text-white" : "hover:bg-sidebar-accent/60"
                )}
              >
                <span
                  className={cn(
                    "flex size-7 shrink-0 items-center justify-center rounded-full border text-xs font-semibold",
                    i < step ? "border-transparent bg-sidebar-primary text-sidebar-primary-foreground" : step === i ? "border-white" : "border-sidebar-foreground/30"
                  )}
                >
                  {i < step ? <Check className="size-3.5" /> : i + 1}
                </span>
                <span>
                  <span className="block text-sm font-medium">{km ? s.kh : s.title}</span>
                  <span className="block text-xs text-sidebar-foreground/60">
                    {km ? (
                      t(s.hint)
                    ) : (
                      <>
                        <span className="font-khmer">{s.kh}</span> · {s.hint}
                      </>
                    )}
                  </span>
                </span>
              </button>
            </li>
          ))}
        </ol>
        <div className="relative mt-8 hidden lg:mt-auto lg:block">
          <FirmHeaderPreview className="rotate-[-1.5deg]" />
        </div>
      </aside>

      {/* Form panel */}
      <main className="flex min-w-0 flex-col px-4 py-8 sm:px-10 lg:px-16 lg:py-14">
        <div className="mb-6 flex items-center gap-2 lg:hidden">
          {STEPS.map((s, i) => (
            <div key={s.title} className={cn("h-1.5 flex-1 rounded-full", i <= step ? "bg-primary" : "bg-muted")} />
          ))}
        </div>
        <div className="mx-auto w-full max-w-2xl flex-1">
          <AnimatePresence mode="wait">
            <motion.div
              key={step}
              initial={{ opacity: 0, x: 24, filter: "blur(4px)" }}
              animate={{ opacity: 1, x: 0, filter: "blur(0px)" }}
              exit={{ opacity: 0, x: -24, filter: "blur(4px)" }}
              transition={{ duration: 0.25 }}
            >
              <p className="text-sm text-muted-foreground">{t("Step {n} of {total}", { n: step + 1, total: STEPS.length })}</p>
              <h2 className="mt-1 text-2xl font-semibold tracking-tight">{km ? STEPS[step].kh : STEPS[step].title}</h2>
              {!km && <p className="font-khmer text-sm text-muted-foreground">{STEPS[step].kh}</p>}

              {step === 0 && <FirmStep />}
              {step === 1 && (
                <LawyersStep
                  lawyers={lawyers}
                  onAdd={(s) => {
                    upsert("staff", s);
                    toast.success(t("{name} added", { name: s.name }));
                  }}
                  onRemove={(id) => remove("staff", id)}
                />
              )}
              {step === 2 && (
                <div className="mt-6 grid gap-6">
                  <div className="relative overflow-hidden rounded-lg border bg-card p-6">
                    <div className="grid gap-4 sm:grid-cols-3">
                      <Summary icon={Building2} label={t("Firm")} value={f.name || t("Not named yet")} />
                      <Summary icon={Users} label={t("Lawyers")} value={t("{n} added", { n: lawyers.length })} />
                      <Summary icon={UserPlus} label={t("Staff in total")} value={`${db.staff.length}`} />
                    </div>
                    <p className="mt-5 text-sm text-muted-foreground">
                      {interpolate(
                        t("Your workspace has sample cases, contracts, clients and invoices so you can click through the whole flow. Use {path} any time."),
                        { path: <span className="font-medium text-foreground">{t("Firm settings → Reset sample data")}</span> }
                      )}
                    </p>
                  </div>
                  <div className="lg:hidden">
                    <FirmHeaderPreview />
                  </div>
                  <Button className="h-12 w-full text-base sm:w-fit sm:px-8" onClick={finish}>
                    {t("Open dashboard")} <ArrowRight />
                  </Button>
                </div>
              )}
            </motion.div>
          </AnimatePresence>
        </div>

        <div className="mx-auto mt-10 flex w-full max-w-2xl flex-col-reverse items-center gap-4 border-t pt-6 sm:flex-row sm:justify-between">
          {skip}
          <div className="flex gap-2">
            {step > 0 && (
              <Button variant="outline" onClick={() => setStep(step - 1)}>
                <ArrowLeft /> {t("Back")}
              </Button>
            )}
            {step < STEPS.length - 1 && (
              <Button onClick={() => setStep(step + 1)}>
                {t("Continue")} <ArrowRight />
              </Button>
            )}
          </div>
        </div>
      </main>
    </div>
  );
}

function Summary({ icon: Icon, label, value }: { icon: React.ComponentType<{ className?: string }>; label: string; value: string }) {
  return (
    <div className="flex items-center gap-3">
      <Icon className="size-5 shrink-0 text-muted-foreground" />
      <div className="min-w-0">
        <p className="text-xs text-muted-foreground">{label}</p>
        <p className="truncate font-medium">{value}</p>
      </div>
    </div>
  );
}

export function FirmFields() {
  const { db, updateFirm } = useDB();
  const t = useT();
  const f = db.firm;
  return (
    <div className="grid gap-5">
      <Field label={<>{t("Firm logo")} <Optional /></>}>
        <PhotoUpload shape="square" label="Upload logo" value={f.logo} onChange={(logo) => updateFirm({ logo })} name={f.name} />
      </Field>
      <div className="grid gap-4 sm:grid-cols-2">
        <Field label={<>{t("Firm name")} <Optional /></>} htmlFor="firm-name">
          <Input id="firm-name" value={f.name} onChange={(e) => updateFirm({ name: e.target.value })} placeholder={t("e.g. {example}", { example: "Mekong Law Group" })} />
        </Field>
        <Field label={<>{t("Name in Khmer")} <Optional /></>} htmlFor="firm-kh">
          <Input id="firm-kh" className="font-khmer" value={f.nameKh ?? ""} onChange={(e) => updateFirm({ nameKh: e.target.value })} placeholder="ក្រុមហ៊ុនមេធាវី…" />
        </Field>
      </div>
      <Field label={<>{t("Office address")} <Optional /></>} htmlFor="firm-addr" hint="House no., street, Sangkat, Khan, Phnom Penh or province">
        <div className="relative">
          <MapPin className="absolute top-2.5 left-2.5 size-4 text-muted-foreground" />
          <Textarea id="firm-addr" rows={2} className="pl-8" value={f.address} onChange={(e) => updateFirm({ address: e.target.value })} />
        </div>
      </Field>
      <div className="grid gap-4 sm:grid-cols-3">
        <Field label={<>{t("Email")} <Optional /></>} htmlFor="firm-email">
          <div className="relative">
            <Mail className="absolute top-2.5 left-2.5 size-4 text-muted-foreground" />
            <Input id="firm-email" type="email" className="pl-8" value={f.email} onChange={(e) => updateFirm({ email: e.target.value })} placeholder="office@firm.com.kh" />
          </div>
        </Field>
        <Field label={<>{t("Phone")} <Optional /></>} htmlFor="firm-phone">
          <div className="relative">
            <Phone className="absolute top-2.5 left-2.5 size-4 text-muted-foreground" />
            <Input id="firm-phone" type="tel" className="pl-8" value={f.phone} onChange={(e) => updateFirm({ phone: e.target.value })} placeholder="023 218 456" />
          </div>
        </Field>
        <Field label={<>{t("VAT TIN")} <Optional /></>} htmlFor="firm-tin">
          <Input id="firm-tin" value={f.vatTin ?? ""} onChange={(e) => updateFirm({ vatTin: e.target.value })} placeholder="K009-…" />
        </Field>
      </div>
    </div>
  );
}

function FirmStep() {
  const { updateFirm } = useDB();
  const t = useT();
  return (
    <div className="mt-6 grid gap-6">
      <div className="flex flex-wrap items-center gap-2 rounded-lg bg-muted/60 px-3 py-2 text-sm text-muted-foreground">
        <Badge variant="info">{t("Sample")}</Badge>
        {t("Filled in with a sample firm so you can see how it looks.")}
        <Button
          variant="link"
          size="sm"
          className="h-auto px-0"
          onClick={() => updateFirm({ name: "", nameKh: "", logo: undefined, address: "", email: "", phone: "", vatTin: "" })}
        >
          {t("Start blank")}
        </Button>
      </div>
      <FirmFields />
      <div className="lg:hidden">
        <FirmHeaderPreview />
      </div>
    </div>
  );
}

function LawyersStep({ lawyers, onAdd, onRemove }: { lawyers: Staff[]; onAdd: (s: Staff) => void; onRemove: (id: string) => void }) {
  const empty = { name: "", staffId: "", barNo: "", photo: undefined as string | undefined, role: "Lawyer" as StaffRole };
  const [form, setForm] = useState(empty);
  const t = useT();
  return (
    <div className="mt-6 grid gap-6">
      <form
        className="grid gap-4 rounded-lg border bg-card p-4 sm:p-5"
        onSubmit={(e) => {
          e.preventDefault();
          if (!form.name.trim()) return toast.error(t("Add the lawyer's name"));
          onAdd({
            id: uid("s"),
            name: form.name.trim(),
            role: form.role,
            staffId: form.staffId || `STF-${String(lawyers.length + 1).padStart(3, "0")}`,
            barNo: form.barNo || undefined,
            photo: form.photo,
            phone: "",
            email: "",
            status: "Active",
            joinedAt: todayISO(),
            access: accessForRole(form.role),
            account: "Disabled",
          });
          setForm(empty);
        }}
      >
        <p className="font-medium">{t("Add a lawyer")}</p>
        <PhotoUpload value={form.photo} onChange={(photo) => setForm({ ...form, photo })} name={form.name} />
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label="Full name" htmlFor="lw-name">
            <Input id="lw-name" value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} placeholder={t("e.g. {example}", { example: "Sok Dara" })} />
          </Field>
          <Field label="Role">
            <Select value={form.role} onValueChange={(v) => setForm({ ...form, role: v as StaffRole })}>
              <SelectTrigger>
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {LAWYER_ROLES.map((r) => (
                  <SelectItem key={r} value={r}>
                    {t(r)}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </Field>
          <Field label={<>{t("Staff ID")} <Optional /></>} htmlFor="lw-id">
            <Input id="lw-id" value={form.staffId} onChange={(e) => setForm({ ...form, staffId: e.target.value })} placeholder="MLG-021" />
          </Field>
          <Field label={<>{t("Bar Association no.")} <Optional /></>} htmlFor="lw-bar" hint="Bar Association of the Kingdom of Cambodia">
            <Input id="lw-bar" value={form.barNo} onChange={(e) => setForm({ ...form, barNo: e.target.value })} placeholder="BAKC-0000" />
          </Field>
        </div>
        <Button type="submit" className="w-fit">
          <UserPlus /> {t("Add lawyer")}
        </Button>
      </form>

      <div>
        <p className="mb-2 text-sm text-muted-foreground">{t("{n} lawyers in your firm", { n: lawyers.length })}</p>
        <ul className="grid gap-2 sm:grid-cols-2">
          <AnimatePresence initial={false}>
            {lawyers.map((s) => (
              <motion.li
                key={s.id}
                layout
                initial={{ opacity: 0, scale: 0.95 }}
                animate={{ opacity: 1, scale: 1 }}
                exit={{ opacity: 0, scale: 0.95 }}
                className="flex items-center gap-3 rounded-lg border bg-card p-2.5"
              >
                <PersonAvatar name={s.name} photo={s.photo} className="size-10" />
                <div className="min-w-0 flex-1">
                  <p className="truncate text-sm font-medium">{s.name}</p>
                  <p className="truncate text-xs text-muted-foreground">
                    {t(s.role)} · {s.staffId}
                    {s.barNo ? ` · ${s.barNo}` : ""}
                  </p>
                </div>
                <Button variant="ghost" size="icon-sm" onClick={() => onRemove(s.id)} aria-label={t("Remove {name}", { name: s.name })}>
                  <Trash2 />
                </Button>
              </motion.li>
            ))}
          </AnimatePresence>
        </ul>
        <p className="mt-3 text-xs text-muted-foreground">{t("Paralegals, accountants and office staff can be added later under Lawyers & staff.")}</p>
      </div>
    </div>
  );
}
