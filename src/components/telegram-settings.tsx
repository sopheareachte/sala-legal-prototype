"use client";

import { useState } from "react";
import { Send } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Separator } from "@/components/ui/separator";
import { Switch } from "@/components/ui/switch";
import { Field } from "@/components/common";
import { uid } from "@/lib/format";
import { useT } from "@/lib/i18n";
import { DEFAULT_TELEGRAM, TEST_SOURCE } from "@/lib/reminders";
import { RouteLink } from "@/lib/router";
import { useDB } from "@/lib/store";
import type { Reminder, TelegramSettings as TG } from "@/lib/types";

/** Tidies a Telegram username or phone. Returns null when it is neither. */
export function normalizeHandle(raw: string): string | null {
  const v = raw.trim().replace(/\s+/g, " ");
  if (!v) return "";
  if (/^\+?[\d ]{8,18}$/.test(v)) return v;
  const name = v.replace(/^@/, "").replace(/^https?:\/\/t\.me\//i, "");
  if (/^[A-Za-z][A-Za-z0-9_]{3,31}$/.test(name)) return `@${name}`;
  return null;
}

/** The signed-in person's own Telegram username or phone. */
export function MyTelegramField({ id = "my-telegram" }: { id?: string }) {
  const { me } = useDB();
  return <MyTelegramForm key={`${me.id}:${me.telegram ?? ""}`} id={id} />;
}

function MyTelegramForm({ id }: { id: string }) {
  const { me, updateMe } = useDB();
  const t = useT();
  const [value, setValue] = useState(me.telegram ?? "");
  const dirty = value.trim() !== (me.telegram ?? "");
  const save = () => {
    const h = normalizeHandle(value);
    if (h === null) return toast.error(t("Enter a Telegram username like @sokdara or a phone number"));
    updateMe({ telegram: h || undefined });
    setValue(h);
    toast.success(h ? t("Your Telegram is now {handle}", { handle: h }) : t("Your Telegram handle was removed"));
  };
  return (
    <Field label={t("Your Telegram username or phone")} htmlFor={id} hint={t("Reminders for your hearings, deadlines and meetings go here.")}>
      <form
        className="flex gap-2"
        onSubmit={(e) => {
          e.preventDefault();
          save();
        }}
      >
        <Input id={id} value={value} onChange={(e) => setValue(e.target.value)} placeholder="@username" autoComplete="off" />
        <Button type="submit" variant="outline" disabled={!dirty}>
          {t("Save")}
        </Button>
      </form>
    </Field>
  );
}

function SwitchRow({ id, label, hint, checked, disabled, onChange }: { id: string; label: string; hint?: string; checked: boolean; disabled?: boolean; onChange: (v: boolean) => void }) {
  return (
    <div className="flex items-start justify-between gap-4">
      <div className="grid gap-0.5">
        <Label htmlFor={id}>{label}</Label>
        {hint && <span className="text-xs text-muted-foreground">{hint}</span>}
      </div>
      <Switch id={id} checked={checked} disabled={disabled} onCheckedChange={onChange} />
    </div>
  );
}

export function TelegramSettings() {
  const { db, me, can, updateFirm, upsert } = useDB();
  const t = useT();
  const manage = can("settings.manage");
  const tg: TG = { ...DEFAULT_TELEGRAM, ...db.firm.telegram };
  const [bot, setBot] = useState(tg.botName);
  const [after, setAfter] = useState(String(tg.overdueAfterDays));
  const [every, setEvery] = useState(String(tg.overdueRepeatDays));

  const save = (p: Partial<TG>, summary: string) => updateFirm({ telegram: { ...tg, ...p } }, summary);

  const saveBot = () => {
    const v = bot.trim();
    if (v === tg.botName) return;
    if (!v) {
      setBot(tg.botName);
      return toast.error(t("Enter the bot's username"));
    }
    const h = normalizeHandle(v);
    if (!h || !h.startsWith("@")) {
      setBot(tg.botName);
      return toast.error(t("A bot username looks like @YourFirmBot"));
    }
    setBot(h);
    if (save({ botName: h }, `Telegram bot set to ${h}`)) toast.success(t("Bot saved"));
  };

  const saveDays = (key: "overdueAfterDays" | "overdueRepeatDays", raw: string, reset: (v: string) => void) => {
    const n = Math.round(Number(raw));
    if (raw.trim() === "" || !Number.isFinite(n) || n < 0 || n > 90) {
      reset(String(tg[key]));
      return toast.error(t("Enter a number of days from 0 to 90"));
    }
    reset(String(n));
    if (n === tg[key]) return;
    if (save({ [key]: n }, key === "overdueAfterDays" ? `First payment reminder set to ${n} days after the due date` : `Payment reminders repeat every ${n} days`))
      toast.success(t("Saved"));
  };

  const sendTest = () => {
    if (!me.telegram) return;
    const now = new Date().toISOString();
    const botName = tg.botName || t("the firm's bot");
    const firm = db.firm.name || "Sala";
    const text =
      me.uiLang === "km"
        ? `សារសាកល្បងពី ${botName}៖ ការរំលឹកពី ${db.firm.nameKh || firm} នឹងផ្ញើមកលោកអ្នកនៅទីនេះ។`
        : `Test message from ${botName}: reminders from ${firm} will reach you here.`;
    const r: Reminder = {
      id: uid("rem-test-"),
      kind: "Meeting",
      toKind: "staff",
      toId: me.id,
      toName: me.name,
      handle: me.telegram,
      text,
      sendAt: now,
      status: "Sent",
      sentAt: now,
      sourceId: TEST_SOURCE,
      link: "reminders",
    };
    if (upsert("reminders", r)) toast.success(t("Test message marked as sent to {handle}", { handle: me.telegram }), { description: t("Simulated in this prototype: nothing leaves this browser.") });
  };

  return (
    <Card>
      <CardHeader>
        <CardTitle>{t("Telegram reminders")}</CardTitle>
        <CardDescription>
          {t("Messages to lawyers and clients before hearings, deadlines, meetings and signings, and to clients about unpaid invoices.")}
        </CardDescription>
      </CardHeader>
      <CardContent className="grid gap-5">
        <SwitchRow
          id="tg-enabled"
          label={t("Send reminders on Telegram")}
          hint={t("When this is off, nothing new is planned or sent.")}
          checked={tg.enabled}
          disabled={!manage}
          onChange={(v) => {
            if (save({ enabled: v }, v ? "Turned on Telegram reminders" : "Turned off Telegram reminders"))
              toast.success(v ? t("Telegram reminders turned on") : t("Telegram reminders turned off"));
          }}
        />
        <Field label={t("Firm's bot")} htmlFor="tg-bot" hint={t("The username of the bot the firm created, for example @MekongLawBot.")}>
          <Input
            id="tg-bot"
            value={bot}
            disabled={!manage}
            placeholder="@YourFirmBot"
            autoComplete="off"
            onChange={(e) => setBot(e.target.value)}
            onBlur={saveBot}
            onKeyDown={(e) => e.key === "Enter" && (e.currentTarget as HTMLInputElement).blur()}
          />
        </Field>
        <SwitchRow
          id="tg-lawyers"
          label={t("Remind lawyers")}
          hint={t("The lawyers on the case or contract, before hearings, deadlines, meetings and signings.")}
          checked={tg.remindLawyers}
          disabled={!manage}
          onChange={(v) => save({ remindLawyers: v }, v ? "Lawyers get Telegram reminders" : "Lawyers no longer get Telegram reminders")}
        />
        <SwitchRow
          id="tg-clients"
          label={t("Remind clients")}
          hint={t("Before their hearings and contract signings, and about unpaid invoices. Clients don't get internal meetings or deadlines.")}
          checked={tg.remindClients}
          disabled={!manage}
          onChange={(v) => save({ remindClients: v }, v ? "Clients get Telegram reminders" : "Clients no longer get Telegram reminders")}
        />
        <div className="grid gap-2">
          <Label>{t("Payment reminders")}</Label>
          <div className="flex flex-wrap items-center gap-2 text-sm">
            <span>{t("First after")}</span>
            <Input
              aria-label={t("Days after the due date")}
              type="number"
              min={0}
              max={90}
              className="w-20 tabular-nums"
              value={after}
              disabled={!manage}
              onChange={(e) => setAfter(e.target.value)}
              onBlur={() => saveDays("overdueAfterDays", after, setAfter)}
            />
            <span>{t("days overdue, then every")}</span>
            <Input
              aria-label={t("Days between payment reminders")}
              type="number"
              min={0}
              max={90}
              className="w-20 tabular-nums"
              value={every}
              disabled={!manage}
              onChange={(e) => setEvery(e.target.value)}
              onBlur={() => saveDays("overdueRepeatDays", every, setEvery)}
            />
            <span>{t("days")}</span>
          </div>
          <p className="text-xs text-muted-foreground">
            {t("Sent at 09:00 while the invoice has a balance. 0 days overdue means on the due date; repeat every 0 days means send once.")}
          </p>
        </div>
        <div className="rounded-md bg-muted/60 px-3 py-2.5 text-xs text-muted-foreground">
          <p className="font-medium text-foreground">{t("How it works in the live product")}</p>
          <p className="mt-1">
            {t(
              "The firm creates a bot with Telegram's BotFather and enters its username here. Each client and lawyer opens a chat with the bot once and presses Start, which allows the bot to message them. After that, reminders go out on their own."
            )}
          </p>
          <p className="mt-1">{t("In this prototype nothing leaves the browser: reminders are only marked as sent.")}</p>
        </div>
        <Separator />
        <div className="grid gap-3">
          <MyTelegramField id="tg-me" />
          <div className="flex flex-wrap items-center gap-x-3 gap-y-2">
            <Button type="button" variant="outline" size="sm" onClick={sendTest} disabled={!me.telegram || !can("calendar.edit")}>
              <Send /> {t("Send a test message to me")}
            </Button>
            {!me.telegram && <span className="text-xs text-muted-foreground">{t("Add your Telegram username or phone above first.")}</span>}
            <RouteLink to="reminders" className="text-sm text-primary underline-offset-4 hover:underline">
              {t("Open Telegram reminders")}
            </RouteLink>
          </div>
        </div>
      </CardContent>
    </Card>
  );
}
