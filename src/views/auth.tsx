"use client";

import { useMemo, useState } from "react";
import { ArrowLeft, ArrowRight, Eye, EyeOff, Lock, Mail, Scale, } from "lucide-react";
import { toast } from "sonner";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Input } from "@/components/ui/input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Field, Optional, PersonAvatar } from "@/components/common";
import { ACCESS_LEVELS, ACCESS_TONE, accessLabel, canSignIn } from "@/lib/permissions";
import { STAFF_ROLES } from "@/lib/constants";
import { useAuth } from "@/lib/store";
import type { AccessLevel, Staff, StaffRole } from "@/lib/types";
import { cn } from "@/lib/utils";
import { interpolate, useLang, useT } from "@/lib/i18n";
import type { UiLang } from "@/lib/types";

type Mode = "signin" | "signup" | "invite" | "forgot" | "code";

const EMAIL = /^\S+@\S+\.\S+$/;

/** Sign in, create a firm account, accept an invitation or reset a password. Sample only: no real accounts. */
export function AuthView() {
  const { db } = useAuth();
  const [mode, setMode] = useState<Mode>(() => (typeof window !== "undefined" && window.location.hash.startsWith("#invite") ? "invite" : "signin"));
  const [pending, setPending] = useState<Staff | null>(null);
  const t = useT();
  const { lang } = useLang();

  return (
    <div className="min-h-dvh lg:grid lg:grid-cols-[minmax(360px,460px)_1fr]">
      <aside className="relative overflow-hidden bg-sidebar px-6 py-8 text-sidebar-foreground sm:px-10 lg:sticky lg:top-0 lg:flex lg:h-dvh lg:flex-col">
        <div className="relative flex items-center gap-3">
          <div className="flex size-10 items-center justify-center rounded-lg bg-sidebar-primary text-sidebar-primary-foreground">
            <Scale className="size-5" />
          </div>
          <div>
            <p className="font-semibold">Sala</p>
            <p className="text-xs text-sidebar-foreground/60">{t("Legal practice management for Cambodian firms")}</p>
          </div>
        </div>
        <div className="relative mt-8 hidden lg:mt-14 lg:block">
          <h1 className={cn("text-3xl font-semibold tracking-tight text-white", lang === "km" ? "leading-snug" : "leading-tight")}>
            {t("Cases, contracts, clients and billing in one place")}
          </h1>
          {lang !== "km" && <p className="mt-2 font-khmer text-sm text-sidebar-foreground/70">គ្រប់គ្រងរឿងក្ដី កិច្ចសន្យា អតិថិជន និងវិក្កយបត្រ</p>}
          <ul className="mt-6 grid gap-2 text-sm text-sidebar-foreground/75">
            <li>{t("Four access levels, so each person sees only their work")}</li>
            <li>{t("Every sign-in and change is kept in the audit trail")}</li>
            <li>{t("Invite lawyers and staff by email")}</li>
          </ul>
        </div>
        <p className="relative mt-auto hidden pt-8 text-xs text-sidebar-foreground/50 lg:block">
          {t("Prototype with sample data. Nothing you type leaves this browser.")}
        </p>
      </aside>

      <main className="relative flex items-start justify-center px-4 pt-16 pb-8 sm:px-8 lg:items-center lg:py-16">
        <AuthLangSwitch className="absolute top-4 right-4 sm:right-8" />
        <div className="w-full max-w-md">
          {mode === "signin" && <SignIn onMode={setMode} onCode={(s) => (setPending(s), setMode("code"))} />}
          {mode === "code" && pending && <CodeStep person={pending} onBack={() => setMode("signin")} />}
          {mode === "signup" && <SignUp onMode={setMode} />}
          {mode === "invite" && <AcceptInvite onMode={setMode} />}
          {mode === "forgot" && <Forgot onMode={setMode} />}
          {mode === "signin" && <DemoAccounts staff={db.staff} onCode={(s) => (setPending(s), setMode("code"))} />}
        </div>
      </main>
    </div>
  );
}

/** Interface language before sign-in. Each option is named in its own language. */
function AuthLangSwitch({ className }: { className?: string }) {
  const t = useT();
  const { lang, setLang } = useLang();
  const options: { value: UiLang; label: string }[] = [
    { value: "en", label: "English" },
    { value: "km", label: "ខ្មែរ" },
  ];
  return (
    <div role="radiogroup" aria-label={t("Language")} className={cn("inline-flex rounded-lg border bg-muted p-0.5 text-xs", className)}>
      {options.map((o) => (
        <button
          key={o.value}
          type="button"
          role="radio"
          lang={o.value}
          aria-checked={lang === o.value}
          onClick={() => setLang(o.value)}
          className={cn(
            "cursor-pointer rounded-md px-2.5 py-1 whitespace-nowrap",
            o.value === "km" && "font-khmer",
            lang === o.value ? "bg-background font-medium shadow-sm" : "text-muted-foreground hover:text-foreground"
          )}
        >
          {o.label}
        </button>
      ))}
    </div>
  );
}

function Heading({ title, kh, children }: { title: string; kh: string; children?: React.ReactNode }) {
  const { lang } = useLang();
  return (
    <div className="mb-6">
      <h2 className="text-2xl font-semibold tracking-tight">{lang === "km" ? kh : title}</h2>
      {lang !== "km" && <p className="font-khmer text-sm text-muted-foreground">{kh}</p>}
      {children && <p className="mt-2 text-sm text-muted-foreground">{children}</p>}
    </div>
  );
}

function PasswordInput({ id, value, onChange, autoComplete, placeholder }: { id: string; value: string; onChange: (v: string) => void; autoComplete: string; placeholder?: string }) {
  const t = useT();
  const [show, setShow] = useState(false);
  return (
    <div className="relative">
      <Lock className="pointer-events-none absolute top-2.5 left-2.5 size-4 text-muted-foreground" />
      <Input id={id} type={show ? "text" : "password"} value={value} onChange={(e) => onChange(e.target.value)} autoComplete={autoComplete} placeholder={placeholder} className="pr-10 pl-8" />
      <button
        type="button"
        onClick={() => setShow(!show)}
        className="absolute top-1.5 right-1.5 cursor-pointer rounded p-1 text-muted-foreground hover:text-foreground"
        aria-label={show ? t("Hide password") : t("Show password")}
      >
        {show ? <EyeOff className="size-4" /> : <Eye className="size-4" />}
      </button>
    </div>
  );
}

function strength(pw: string) {
  let n = 0;
  if (pw.length >= 8) n++;
  if (pw.length >= 12) n++;
  if (/[A-Z]/.test(pw) && /[a-z]/.test(pw)) n++;
  if (/\d/.test(pw) || /[^A-Za-z0-9]/.test(pw)) n++;
  return n;
}

function StrengthMeter({ pw }: { pw: string }) {
  const t = useT();
  const n = strength(pw);
  const label = !pw ? t("At least 8 characters") : n <= 1 ? t("Too weak") : n === 2 ? t("Fair") : n === 3 ? t("Good") : t("Strong");
  return (
    <div className="mt-1.5 flex items-center gap-2">
      <div className="flex flex-1 gap-1">
        {[0, 1, 2, 3].map((i) => (
          <span key={i} className={cn("h-1 flex-1 rounded-full", i < n ? (n <= 1 ? "bg-destructive" : n === 2 ? "bg-warning" : "bg-success") : "bg-muted")} />
        ))}
      </div>
      <span className="min-w-24 shrink-0 text-right text-xs text-muted-foreground" aria-live="polite">{label}</span>
    </div>
  );
}

function SignIn({ onMode, onCode }: { onMode: (m: Mode) => void; onCode: (s: Staff) => void }) {
  const { db, signIn } = useAuth();
  const t = useT();
  const [email, setEmail] = useState("");
  const [pw, setPw] = useState("");
  const [error, setError] = useState("");

  const submit = (e: React.FormEvent) => {
    e.preventDefault();
    setError("");
    const who = db.staff.find((s) => s.email.toLowerCase() === email.trim().toLowerCase());
    if (!EMAIL.test(email.trim())) return setError(t("Enter the email address you use for Sala."));
    if (!pw) return setError(t("Enter your password."));
    if (!who) return setError(t("No account uses that email. Check the spelling, or ask a partner to invite you."));
    if (who.account === "Invited") return setError(t("This invitation hasn't been accepted yet. Use “I have an invitation” below to set your password."));
    if (!canSignIn(who)) return setError(t("This account is turned off. Ask a partner at your firm to turn it back on."));
    if (db.firm.security.require2fa) return onCode(who);
    signIn(who.id);
    toast.success(t("Welcome back, {name}", { name: who.name.split(" ").slice(-1)[0] }));
  };

  return (
    <>
      <Heading title="Sign in" kh="ចូលប្រើប្រាស់" />
      <form onSubmit={submit} className="grid gap-4" noValidate>
        <Field label="Work email" htmlFor="si-email">
          <div className="relative">
            <Mail className="pointer-events-none absolute top-2.5 left-2.5 size-4 text-muted-foreground" />
            <Input id="si-email" type="email" autoComplete="email" value={email} onChange={(e) => setEmail(e.target.value)} placeholder="name@yourfirm.com.kh" className="pl-8" />
          </div>
        </Field>
        <Field
          label={
            <span className="flex w-full flex-wrap items-center justify-between gap-x-2">
              {t("Password")}
              <button type="button" onClick={() => onMode("forgot")} className="cursor-pointer text-xs font-normal text-primary hover:underline">
                {t("Forgot password?")}
              </button>
            </span>
          }
          htmlFor="si-pw"
        >
          <PasswordInput id="si-pw" value={pw} onChange={setPw} autoComplete="current-password" />
        </Field>
        {error && (
          <p role="alert" className="rounded-md bg-destructive/10 px-3 py-2 text-sm text-destructive">
            {error}
          </p>
        )}
        <Button type="submit" size="lg">
          {t("Sign in")} <ArrowRight />
        </Button>
      </form>
      <div className="mt-4 flex flex-wrap items-center justify-between gap-2 text-sm">
        <button type="button" onClick={() => onMode("invite")} className="cursor-pointer text-primary hover:underline">
          {t("I have an invitation")}
        </button>
        <span className="text-muted-foreground">
          {t("New firm?")}{" "}
          <button type="button" onClick={() => onMode("signup")} className="cursor-pointer font-medium text-primary hover:underline">
            {t("Create an account")}
          </button>
        </span>
      </div>
    </>
  );
}

/** One-click sign-in as a sample person at each access level, so the prototype can be tried as each role. */
function DemoAccounts({ staff, onCode }: { staff: Staff[]; onCode: (s: Staff) => void }) {
  const { db, signIn } = useAuth();
  const t = useT();
  const picks = useMemo(
    () =>
      ACCESS_LEVELS.map((a) => ({ level: a, person: staff.find((s) => s.access === a.value && canSignIn(s) && s.account === "Active") })).filter(
        (x): x is { level: (typeof ACCESS_LEVELS)[number]; person: Staff } => !!x.person
      ),
    [staff]
  );
  if (!picks.length) return null;
  return (
    <div className="mt-8 rounded-lg border bg-card p-4">
      <p className="text-sm font-medium">{t("Try the prototype as someone at the sample firm")}</p>
      <p className="mb-3 text-xs text-muted-foreground">{t("No password needed. Each person has a different access level.")}</p>
      <div className="grid gap-2 sm:grid-cols-2">
        {picks.map(({ level, person }) => (
          <button
            key={level.value}
            type="button"
            onClick={() => {
              if (db.firm.security.require2fa) return onCode(person);
              signIn(person.id);
              toast.success(t("Signed in as {name}", { name: person.name }), { description: t("{level} access", { level: t(level.label) }) });
            }}
            className="flex cursor-pointer items-center gap-2.5 rounded-lg border p-2.5 text-left transition-colors hover:border-primary/60 hover:bg-primary/5"
          >
            <PersonAvatar name={person.name} photo={person.photo} className="size-8" />
            <span className="min-w-0 flex-1">
              <span className="block truncate text-sm font-medium">{person.name}</span>
              <span className={cn("mt-0.5 inline-block rounded border px-1.5 text-[11px]", ACCESS_TONE[level.value])}>{t(level.label)}</span>
            </span>
          </button>
        ))}
      </div>
    </div>
  );
}

function CodeStep({ person, onBack }: { person: Staff; onBack: () => void }) {
  const { signIn } = useAuth();
  const t = useT();
  const [code, setCode] = useState("");
  return (
    <>
      <button type="button" onClick={onBack} className="mb-4 inline-flex cursor-pointer items-center gap-1 text-sm text-muted-foreground hover:text-foreground">
        <ArrowLeft className="size-4" /> {t("Back")}
      </button>
      <Heading title="Enter your sign-in code" kh="បញ្ចូលលេខកូដចូលប្រើ">
        {t("Your firm asks for a second step. Enter the 6-digit code from your authenticator app. In this prototype any 6 digits work.")}
      </Heading>
      <form
        className="grid gap-4"
        onSubmit={(e) => {
          e.preventDefault();
          if (!/^\d{6}$/.test(code)) return toast.error(t("Enter the 6 digits from your app"));
          signIn(person.id);
          toast.success(t("Signed in as {name}", { name: person.name }));
        }}
      >
        <Input
          autoFocus
          inputMode="numeric"
          autoComplete="one-time-code"
          maxLength={6}
          value={code}
          onChange={(e) => setCode(e.target.value.replace(/\D/g, ""))}
          placeholder="123456"
          className="h-12 text-center font-mono text-2xl tracking-[0.5em]"
          aria-label={t("Six-digit code")}
        />
        <Button type="submit" size="lg">
          {t("Verify and sign in")}
        </Button>
      </form>
    </>
  );
}

function SignUp({ onMode }: { onMode: (m: Mode) => void }) {
  const { db, signUp } = useAuth();
  const t = useT();
  const [f, setF] = useState({ firmName: "", name: "", email: "", phone: "", role: "Managing partner" as StaffRole, pw: "", pw2: "", sample: true, agree: false });
  const [errors, setErrors] = useState<Record<string, string>>({});
  const set = <K extends keyof typeof f>(k: K, v: (typeof f)[K]) => setF((x) => ({ ...x, [k]: v }));

  const submit = (e: React.FormEvent) => {
    e.preventDefault();
    const er: Record<string, string> = {};
    if (!f.firmName.trim()) er.firmName = t("Enter your firm's name");
    if (!f.name.trim()) er.name = t("Enter your name");
    if (!EMAIL.test(f.email.trim())) er.email = t("Enter a valid email");
    else if (f.sample && db.staff.some((s) => s.email.toLowerCase() === f.email.trim().toLowerCase())) er.email = t("That email is already used by someone at the sample firm");
    if (f.pw.length < 8) er.pw = t("Use at least 8 characters");
    if (f.pw2 !== f.pw) er.pw2 = t("The passwords don't match");
    if (!f.agree) er.agree = t("Tick the box to continue");
    setErrors(er);
    if (Object.keys(er).length) return;
    signUp({ firmName: f.firmName, name: f.name, email: f.email, phone: f.phone, role: f.role, sample: f.sample });
    toast.success(t("Your firm account is ready"), { description: t("Next, add your firm's details. You can skip any step.") });
  };

  const err = (k: string) => errors[k] && <p className="text-xs text-destructive">{errors[k]}</p>;

  return (
    <>
      <button type="button" onClick={() => onMode("signin")} className="mb-4 inline-flex cursor-pointer items-center gap-1 text-sm text-muted-foreground hover:text-foreground">
        <ArrowLeft className="size-4" /> {t("Back to sign in")}
      </button>
      <Heading title="Create your firm account" kh="បង្កើតគណនីក្រុមហ៊ុនមេធាវី">
        {t("You become the first partner, with full access. You can invite your lawyers and staff afterwards.")}
      </Heading>
      <form onSubmit={submit} className="grid gap-4" noValidate>
        <Field label="Law firm name" htmlFor="su-firm">
          <Input id="su-firm" autoFocus value={f.firmName} onChange={(e) => set("firmName", e.target.value)} placeholder={t("e.g. {example}", { example: "Mekong Law Group" })} aria-invalid={!!errors.firmName} />
          {err("firmName")}
        </Field>
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label="Your full name" htmlFor="su-name">
            <Input id="su-name" autoComplete="name" value={f.name} onChange={(e) => set("name", e.target.value)} placeholder={t("e.g. {example}", { example: "Sok Dara" })} aria-invalid={!!errors.name} />
            {err("name")}
          </Field>
          <Field label="Your job title">
            <Select value={f.role} onValueChange={(v) => set("role", v as StaffRole)}>
              <SelectTrigger>
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {STAFF_ROLES.map((r) => (
                  <SelectItem key={r} value={r}>
                    {t(r)}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </Field>
          <Field label="Work email" htmlFor="su-email">
            <Input id="su-email" type="email" autoComplete="email" value={f.email} onChange={(e) => set("email", e.target.value)} placeholder="you@yourfirm.com.kh" aria-invalid={!!errors.email} />
            {err("email")}
          </Field>
          <Field label={<>{t("Phone")} <Optional /></>} htmlFor="su-phone">
            <Input id="su-phone" type="tel" autoComplete="tel" value={f.phone} onChange={(e) => set("phone", e.target.value)} placeholder="012 345 678" />
          </Field>
        </div>
        <Field label="Password" htmlFor="su-pw">
          <PasswordInput id="su-pw" value={f.pw} onChange={(v) => set("pw", v)} autoComplete="new-password" />
          <StrengthMeter pw={f.pw} />
          {err("pw")}
        </Field>
        <Field label="Type the password again" htmlFor="su-pw2">
          <PasswordInput id="su-pw2" value={f.pw2} onChange={(v) => set("pw2", v)} autoComplete="new-password" />
          {err("pw2")}
        </Field>
        <label className="flex cursor-pointer items-start gap-3 rounded-lg border bg-muted/40 p-3 text-sm">
          <Checkbox checked={f.sample} onCheckedChange={(v) => set("sample", v === true)} className="mt-0.5" />
          <span>
            <span className="font-medium">{t("Start with sample cases, clients and invoices")}</span>
            <span className="block text-muted-foreground">{t("Good for looking around. Turn off to start with an empty firm.")}</span>
          </span>
        </label>
        <label className="flex cursor-pointer items-start gap-3 text-sm">
          <Checkbox checked={f.agree} onCheckedChange={(v) => set("agree", v === true)} className="mt-0.5" aria-invalid={!!errors.agree} />
          <span className="text-muted-foreground">{t("I understand this is a prototype and that client details here are sample data only.")}</span>
        </label>
        {err("agree")}
        <Button type="submit" size="lg">
          {t("Create account")} <ArrowRight />
        </Button>
      </form>
    </>
  );
}

function AcceptInvite({ onMode }: { onMode: (m: Mode) => void }) {
  const { db, acceptInvite } = useAuth();
  const t = useT();
  const invited = db.staff.filter((s) => s.account === "Invited");
  const [id, setId] = useState(invited[0]?.id ?? "");
  const [pw, setPw] = useState("");
  const [pw2, setPw2] = useState("");
  const who = invited.find((s) => s.id === id);
  const inviter = db.staff.find((s) => s.id === who?.invitedBy);

  return (
    <>
      <button type="button" onClick={() => onMode("signin")} className="mb-4 inline-flex cursor-pointer items-center gap-1 text-sm text-muted-foreground hover:text-foreground">
        <ArrowLeft className="size-4" /> {t("Back to sign in")}
      </button>
      <Heading title="Accept your invitation" kh="ទទួលយកការអញ្ជើញ">
        {t("In the real app you open this from the link in your invitation email. Here you can pick a pending invitation.")}
      </Heading>
      {invited.length === 0 ? (
        <p className="rounded-lg border border-dashed p-6 text-center text-sm text-muted-foreground">
          {t("No invitations are waiting. A partner can invite people from the Team page.")}
        </p>
      ) : (
        <form
          className="grid gap-4"
          onSubmit={(e) => {
            e.preventDefault();
            if (!who) return;
            if (pw.length < 8) return toast.error(t("Use at least 8 characters for your password"));
            if (pw !== pw2) return toast.error(t("The passwords don't match"));
            acceptInvite(who.id);
            toast.success(t("Welcome to {firm}, {name}", { firm: db.firm.name, name: who.name.split(" ").slice(-1)[0] }));
          }}
        >
          <Field label="Invitation for">
            <Select value={id} onValueChange={setId}>
              <SelectTrigger>
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {invited.map((s) => (
                  <SelectItem key={s.id} value={s.id}>
                    {s.name} · {s.email}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </Field>
          {who && (
            <div className="rounded-lg bg-muted/50 p-3 text-sm">
              <p>
                {interpolate(
                  inviter ? t("{inviter} invited you to {firm} as {role}.", { inviter: inviter.name, role: t(who.role).toLowerCase() }) : t("You were invited to {firm} as {role}.", { role: t(who.role).toLowerCase() }),
                  { firm: <span className="font-medium">{db.firm.name}</span> }
                )}
              </p>
              <p className="mt-1 flex items-center gap-2">
                {t("Access level")} <AccessBadge level={who.access} />
              </p>
            </div>
          )}
          <Field label="Choose a password" htmlFor="ai-pw">
            <PasswordInput id="ai-pw" value={pw} onChange={setPw} autoComplete="new-password" />
            <StrengthMeter pw={pw} />
          </Field>
          <Field label="Type it again" htmlFor="ai-pw2">
            <PasswordInput id="ai-pw2" value={pw2} onChange={setPw2} autoComplete="new-password" />
          </Field>
          <Button type="submit" size="lg">
            {t("Join {firm}", { firm: db.firm.name })} <ArrowRight />
          </Button>
        </form>
      )}
    </>
  );
}

function Forgot({ onMode }: { onMode: (m: Mode) => void }) {
  const t = useT();
  const [email, setEmail] = useState("");
  const [sent, setSent] = useState(false);
  return (
    <>
      <button type="button" onClick={() => onMode("signin")} className="mb-4 inline-flex cursor-pointer items-center gap-1 text-sm text-muted-foreground hover:text-foreground">
        <ArrowLeft className="size-4" /> {t("Back to sign in")}
      </button>
      <Heading title="Reset your password" kh="កំណត់ពាក្យសម្ងាត់ឡើងវិញ" />
      {sent ? (
        <div className="rounded-lg border bg-card p-4 text-sm">
          <p className="font-medium">{t("Check your email")}</p>
          <p className="mt-1 text-muted-foreground">
            {t("If an account uses {email}, a link to set a new password is on its way. The link works for 30 minutes. (Sample only: no email is sent.)", { email })}
          </p>
        </div>
      ) : (
        <form
          className="grid gap-4"
          onSubmit={(e) => {
            e.preventDefault();
            if (!EMAIL.test(email.trim())) return toast.error(t("Enter a valid email"));
            setSent(true);
          }}
        >
          <Field label="Work email" htmlFor="fp-email" hint="We'll send a link to set a new password.">
            <Input id="fp-email" type="email" autoFocus value={email} onChange={(e) => setEmail(e.target.value)} />
          </Field>
          <Button type="submit" size="lg">
            {t("Send reset link")}
          </Button>
        </form>
      )}
    </>
  );
}

export function AccessBadge({ level, className }: { level: AccessLevel; className?: string }) {
  const t = useT();
  return (
    <Badge variant="outline" className={cn("font-medium", ACCESS_TONE[level], className)}>
      {t(accessLabel(level))}
    </Badge>
  );
}
