"use client";

import { useState } from "react";
import { format } from "date-fns";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Field, Optional, PhotoUpload } from "@/components/common";
import { STAFF_ROLES } from "@/lib/constants";
import { money, uid } from "@/lib/format";
import { useDB } from "@/lib/store";
import { LAWYER_ROLES, type AccessLevel, type Staff, type StaffRole } from "@/lib/types";
import { ACCESS_LEVELS, accessForRole } from "@/lib/permissions";
import { Switch } from "@/components/ui/switch";
import { useT } from "@/lib/i18n";

/** Add or edit a lawyer or staff member. */
export function StaffDialog({
  open,
  onOpenChange,
  staff,
}: {
  open: boolean;
  onOpenChange: (v: boolean) => void;
  staff?: Staff;
}) {
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-2xl">
        {open && <StaffForm key={staff?.id ?? "new"} staff={staff} onDone={() => onOpenChange(false)} />}
      </DialogContent>
    </Dialog>
  );
}

function StaffForm({ staff, onDone }: { staff?: Staff; onDone: () => void }) {
  const t = useT();
  const { db, upsert, log, can, invite, me } = useDB();
  const isNew = !staff;
  const manage = can("team.manage");
  const [sendInvite, setSendInvite] = useState(true);
  const [accessTouched, setAccessTouched] = useState(!!staff);
  const [s, setS] = useState<Staff>(
    () =>
      staff ?? {
        id: uid("s"),
        name: "",
        nameKh: "",
        role: "Lawyer",
        staffId: nextStaffId(db.staff),
        barNo: "",
        phone: "",
        email: "",
        status: "Active",
        joinedAt: format(new Date(), "yyyy-MM-dd"),
        languages: ["Khmer"],
        access: "Attorney",
        account: "Invited",
      }
  );
  const [langs, setLangs] = useState((staff?.languages ?? ["Khmer"]).join(", "));
  const [hourly, setHourly] = useState(staff?.hourlyRate != null ? String(staff.hourlyRate) : "");
  const set = <K extends keyof Staff>(k: K, v: Staff[K]) => setS((x) => ({ ...x, [k]: v }));
  const isLawyer = LAWYER_ROLES.includes(s.role);

  const save = () => {
    if (!s.name.trim()) return toast.error(t("Enter a name"));
    if (isNew && sendInvite && !/^\S+@\S+\.\S+$/.test(s.email.trim())) return toast.error(t("Enter an email address to send the invitation to"));
    if (!isNew && staff.id === me.id && s.access !== staff.access) return toast.error(t("You can't change your own access level. Ask another partner."));
    if (db.staff.some((x) => x.id !== s.id && x.email && x.email.toLowerCase() === s.email.trim().toLowerCase()))
      return toast.error(t("Someone on the team already uses that email"));
    const rate = hourly.trim() === "" ? undefined : Number(hourly);
    if (rate !== undefined && !(rate >= 0)) return toast.error(t("Enter the hourly rate as a number, or leave it empty"));
    const saved: Staff = {
      ...s,
      name: s.name.trim(),
      barNo: isLawyer ? s.barNo : undefined,
      telegram: s.telegram?.trim() || undefined,
      hourlyRate: rate,
      languages: langs
        .split(",")
        .map((l) => l.trim())
        .filter(Boolean),
    };
    if (isNew && sendInvite) {
      const p = invite({ name: saved.name, email: saved.email, role: saved.role, access: saved.access, phone: saved.phone, profile: saved });
      if (!p) return;
      log(`${saved.name} was invited as ${saved.role}`, "team", "team");
      toast.success(t("Invitation sent to {email}", { email: saved.email }), { description: t("Sample only. No email is sent in this prototype.") });
      return onDone();
    }
    if (!upsert("staff", isNew ? { ...saved, account: "Disabled" } : saved)) return;
    log(isNew ? `${saved.name} joined as ${saved.role}` : `${saved.name}'s profile updated`, "team", "team");
    toast.success(isNew ? t("{name} added to the team", { name: saved.name }) : t("Profile saved"));
    onDone();
  };

  return (
    <>
      <DialogHeader>
        <DialogTitle>{isNew ? t("Add or invite a team member") : t("Edit {name}", { name: staff.name })}</DialogTitle>
        <DialogDescription>
          {isNew
            ? t("Invited people get an email to set a password and sign in. Their access level decides what they can see and do.")
            : t("Lawyers can be assigned to cases and contracts. Everyone can be given tasks.")}
        </DialogDescription>
      </DialogHeader>
      <form
        className="grid gap-5"
        onSubmit={(e) => {
          e.preventDefault();
          save();
        }}
      >
        <PhotoUpload value={s.photo} onChange={(v) => set("photo", v)} name={s.name} label={t("Upload photo")} />
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label={t("Full name")} htmlFor="st-name">
            <Input id="st-name" autoFocus value={s.name} onChange={(e) => set("name", e.target.value)} placeholder={t("e.g. Chan Sophea")} />
          </Field>
          <Field label={<>{t("Name in Khmer")} <Optional /></>} htmlFor="st-kh">
            <Input id="st-kh" className="font-khmer" value={s.nameKh ?? ""} onChange={(e) => set("nameKh", e.target.value)} placeholder="ចាន់ សុភា" />
          </Field>
          <Field label={t("Role")}>
            <Select
              value={s.role}
              onValueChange={(v) => {
                set("role", v as StaffRole);
                if (!accessTouched) set("access", accessForRole(v as StaffRole));
              }}
            >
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
          <Field label={t("Access level")} hint={t(ACCESS_LEVELS.find((a) => a.value === s.access)?.description ?? "")}>
            <Select
              value={s.access}
              disabled={!manage || (!isNew && staff.id === me.id)}
              onValueChange={(v) => {
                setAccessTouched(true);
                set("access", v as AccessLevel);
              }}
            >
              <SelectTrigger>
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {ACCESS_LEVELS.map((a) => (
                  <SelectItem key={a.value} value={a.value}>
                    {t(a.label)} <span className="font-khmer text-muted-foreground">{a.kh}</span>
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </Field>
          <Field label={t("Staff ID")} htmlFor="st-id">
            <Input id="st-id" value={s.staffId} onChange={(e) => set("staffId", e.target.value)} />
          </Field>
          {isLawyer && (
            <Field label={t("Bar Association no.")} htmlFor="st-bar" hint={t("Bar Association of the Kingdom of Cambodia (BAKC)")}>
              <Input id="st-bar" value={s.barNo ?? ""} onChange={(e) => set("barNo", e.target.value)} placeholder="BAKC-0000" />
            </Field>
          )}
          <Field label={t("Status")}>
            <Select value={s.status} onValueChange={(v) => set("status", v as Staff["status"])}>
              <SelectTrigger>
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="Active">{t("Active")}</SelectItem>
                <SelectItem value="On leave">{t("On leave")}</SelectItem>
                <SelectItem value="Inactive">{t("Inactive")}</SelectItem>
              </SelectContent>
            </Select>
          </Field>
          <Field label={t("Phone")} htmlFor="st-phone">
            <Input id="st-phone" type="tel" value={s.phone} onChange={(e) => set("phone", e.target.value)} placeholder="012 345 678" />
          </Field>
          <Field label={isNew && sendInvite ? t("Email (invitation goes here)") : t("Email")} htmlFor="st-email">
            <Input id="st-email" type="email" value={s.email} onChange={(e) => set("email", e.target.value)} />
          </Field>
          <Field label={<>{t("Telegram")} <Optional /></>} htmlFor="st-tg" hint={t("Reminders go here")}>
            <Input id="st-tg" value={s.telegram ?? ""} onChange={(e) => set("telegram", e.target.value)} placeholder={t("@username or phone")} />
          </Field>
          <Field
            label={<>{t("Hourly rate (USD)")} <Optional /></>}
            htmlFor="st-rate"
            hint={t("Prefilled on their time entries. Empty uses the firm's rate of {rate}.", { rate: money(db.firm.defaultHourlyRate ?? 0) })}
          >
            <Input id="st-rate" type="number" inputMode="decimal" min={0} step="any" value={hourly} onChange={(e) => setHourly(e.target.value)} placeholder={String(db.firm.defaultHourlyRate ?? "")} />
          </Field>
          <Field label={t("Joined")} htmlFor="st-joined">
            <Input id="st-joined" type="date" value={s.joinedAt} onChange={(e) => set("joinedAt", e.target.value)} />
          </Field>
          <Field label={t("Languages")} htmlFor="st-langs" hint={t("Comma separated")}>
            <Input id="st-langs" value={langs} onChange={(e) => setLangs(e.target.value)} />
          </Field>
        </div>
        {isNew && (
          <label className="flex cursor-pointer items-start gap-3 rounded-lg border bg-muted/40 p-3">
            <Switch checked={sendInvite} onCheckedChange={setSendInvite} className="mt-0.5" />
            <span className="text-sm">
              <span className="font-medium">{t("Invite them to sign in to Sala")}</span>
              <span className="block text-muted-foreground">
                {t("Turn off to keep a record only, for example a driver or a cleaner who doesn't use the app.")}
              </span>
            </span>
          </label>
        )}
        <DialogFooter>
          <Button type="button" variant="outline" onClick={onDone}>
            {t("Cancel")}
          </Button>
          <Button type="submit">{isNew ? (sendInvite ? t("Send invitation") : t("Add to team")) : t("Save changes")}</Button>
        </DialogFooter>
      </form>
    </>
  );
}

function nextStaffId(list: Staff[]) {
  const n = list.reduce((m, x) => Math.max(m, Number(x.staffId.match(/(\d+)$/)?.[1] ?? 0)), 0) + 1;
  const prefix = list.find((x) => x.staffId)?.staffId.replace(/-?\d+$/, "") || "STAFF";
  return `${prefix}-${String(n).padStart(3, "0")}`;
}
