"use client";

import { useState } from "react";
import { Pencil, Plus, Trash2 } from "lucide-react";
import { toast } from "sonner";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Checkbox } from "@/components/ui/checkbox";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Field, Optional } from "@/components/common";
import { CASE_TYPES } from "@/lib/constants";
import { HOLIDAYS_SKIPPED, ruleLength } from "@/lib/deadlines";
import { uid } from "@/lib/format";
import { useT } from "@/lib/i18n";
import { useDB } from "@/lib/store";
import type { CaseType, DeadlineRule } from "@/lib/types";

/** Firm settings: days allowed to appeal or object after a decision. */
export function DeadlineSettings() {
  const t = useT();
  const { db, can, updateFirm } = useDB();
  const manage = can("settings.manage");
  const rules = db.firm.deadlineRules ?? [];
  const [editing, setEditing] = useState<{ rule: DeadlineRule; isNew: boolean } | null>(null);

  const save = (r: DeadlineRule, isNew: boolean) => {
    const next = isNew ? [...rules, r] : rules.map((x) => (x.id === r.id ? r : x));
    if (!updateFirm({ deadlineRules: next }, isNew ? `Added court deadline rule "${r.label}"` : `Changed court deadline rule "${r.label}"`)) return;
    toast.success(isNew ? t("Rule added") : t("Rule saved"));
    setEditing(null);
  };

  const del = (r: DeadlineRule) => {
    const before = rules;
    if (!updateFirm({ deadlineRules: rules.filter((x) => x.id !== r.id) }, `Deleted court deadline rule "${r.label}"`)) return;
    toast(t("Rule deleted"), { action: { label: t("Undo"), onClick: () => updateFirm({ deadlineRules: before }, `Restored court deadline rule "${r.label}"`) } });
  };

  return (
    <Card>
      <CardHeader className="flex flex-row flex-wrap items-start justify-between gap-3">
        <div className="grid gap-1.5">
          <CardTitle>{t("Court deadlines")}</CardTitle>
          <CardDescription>{t("Days allowed to appeal or object after a decision. When a hearing outcome is recorded as a decision, Sala offers these deadlines for the calendar.")}</CardDescription>
        </div>
        {manage && (
          <Button
            size="sm"
            variant="outline"
            onClick={() => setEditing({ rule: { id: uid("dr"), label: "", labelKh: "", caseTypes: [], days: 30, count: "calendar" }, isNew: true })}
          >
            <Plus /> {t("Add rule")}
          </Button>
        )}
      </CardHeader>
      <CardContent className="grid gap-3">
        <p className="rounded-md bg-warning/15 px-3 py-2 text-xs text-warning-foreground">
          {t(
            "The numbers here are samples. The firm must check each one against the Code of Civil Procedure, the Code of Criminal Procedure and the Labour Law before relying on them."
          )}
        </p>
        {rules.length === 0 ? (
          <p className="py-4 text-center text-sm text-muted-foreground">{t("No rules yet.")}</p>
        ) : (
          <ul className="divide-y rounded-lg border">
            {rules.map((r) => (
              <li key={r.id} className="flex items-start gap-3 p-3">
                <div className="min-w-0 flex-1">
                  <p className="text-sm font-medium">{r.label}</p>
                  {r.labelKh && <p className="font-khmer text-sm text-muted-foreground">{r.labelKh}</p>}
                  <div className="mt-1.5 flex flex-wrap items-center gap-1">
                    {r.caseTypes.map((c) => (
                      <Badge key={c} variant="secondary" className="font-normal">
                        {t(c)}
                      </Badge>
                    ))}
                  </div>
                </div>
                <span className="shrink-0 pt-0.5 text-sm tabular-nums">{ruleLength(r, t)}</span>
                {manage && (
                  <div className="flex shrink-0 gap-0.5">
                    <Button variant="ghost" size="icon-sm" onClick={() => setEditing({ rule: r, isNew: false })} aria-label={t("Edit {label}", { label: r.label })}>
                      <Pencil className="size-3.5" />
                    </Button>
                    <Button variant="ghost" size="icon-sm" onClick={() => del(r)} aria-label={t("Delete {label}", { label: r.label })}>
                      <Trash2 className="size-3.5" />
                    </Button>
                  </div>
                )}
              </li>
            ))}
          </ul>
        )}
        <p className="text-xs text-muted-foreground">
          {t("Days are counted from the date of the decision.")}{" "}
          {!HOLIDAYS_SKIPPED && t("Working days skip Saturdays and Sundays only, not public holidays.")}
          {!manage && <> {t("Only people who manage firm settings can change these.")}</>}
        </p>
      </CardContent>

      <Dialog open={!!editing} onOpenChange={(o) => !o && setEditing(null)}>
        <DialogContent>{editing && <RuleForm key={editing.rule.id} rule={editing.rule} isNew={editing.isNew} onCancel={() => setEditing(null)} onSave={save} />}</DialogContent>
      </Dialog>
    </Card>
  );
}

function RuleForm({ rule, isNew, onCancel, onSave }: { rule: DeadlineRule; isNew: boolean; onCancel: () => void; onSave: (r: DeadlineRule, isNew: boolean) => void }) {
  const t = useT();
  const [r, setR] = useState(rule);
  const [days, setDays] = useState(String(rule.days));
  const toggle = (c: CaseType, on: boolean) => setR((x) => ({ ...x, caseTypes: on ? [...x.caseTypes, c] : x.caseTypes.filter((y) => y !== c) }));

  const submit = () => {
    const n = Number(days);
    if (!r.label.trim()) return toast.error(t("Say what the deadline is for"));
    if (!r.caseTypes.length) return toast.error(t("Choose at least one type of case"));
    if (!Number.isInteger(n) || n < 1 || n > 365) return toast.error(t("Enter a number of days from 1 to 365"));
    onSave({ ...r, label: r.label.trim(), labelKh: r.labelKh?.trim() || undefined, days: n }, isNew);
  };

  return (
    <>
      <DialogHeader>
        <DialogTitle>{isNew ? t("Add deadline rule") : t("Edit deadline rule")}</DialogTitle>
        <DialogDescription>{t("Counted from the date of the decision.")}</DialogDescription>
      </DialogHeader>
      <form
        className="grid gap-4"
        onSubmit={(e) => {
          e.preventDefault();
          submit();
        }}
      >
        <Field label={t("What it is for")} htmlFor="dr-label">
          <Input id="dr-label" autoFocus value={r.label} onChange={(e) => setR({ ...r, label: e.target.value })} placeholder={t("e.g. Appeal to the Court of Appeal (civil)")} />
        </Field>
        <Field label={<>{t("In Khmer")} <Optional /></>} htmlFor="dr-kh">
          <Input id="dr-kh" className="font-khmer" value={r.labelKh ?? ""} onChange={(e) => setR({ ...r, labelKh: e.target.value })} placeholder="ប្ដឹងឧទ្ធរណ៍ (រដ្ឋប្បវេណី)" />
        </Field>
        <fieldset className="grid gap-2">
          <legend className="mb-1.5 text-[13px] font-medium">{t("Types of case")}</legend>
          <div className="grid grid-cols-2 gap-2">
            {CASE_TYPES.map((c) => {
              const id = `dr-type-${c.value}`;
              return (
                <label key={c.value} htmlFor={id} className="flex cursor-pointer items-center gap-2 text-sm">
                  <Checkbox id={id} checked={r.caseTypes.includes(c.value)} onCheckedChange={(v) => toggle(c.value, !!v)} />
                  {t(c.value)}
                </label>
              );
            })}
          </div>
        </fieldset>
        <div className="grid grid-cols-2 gap-4">
          <Field label={t("Days")} htmlFor="dr-days">
            <Input id="dr-days" type="number" inputMode="numeric" min={1} max={365} step={1} value={days} onChange={(e) => setDays(e.target.value)} />
          </Field>
          <Field label={t("Count")}>
            <Select value={r.count} onValueChange={(v) => setR({ ...r, count: v as DeadlineRule["count"] })}>
              <SelectTrigger aria-label={t("Count")}>
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="calendar">{t("Calendar days")}</SelectItem>
                <SelectItem value="working">{t("Working days")}</SelectItem>
              </SelectContent>
            </Select>
          </Field>
        </div>
        {r.count === "working" && !HOLIDAYS_SKIPPED && <p className="text-xs text-muted-foreground">{t("Working days skip Saturdays and Sundays only, not public holidays.")}</p>}
        <DialogFooter>
          <Button type="button" variant="outline" onClick={onCancel}>
            {t("Cancel")}
          </Button>
          <Button type="submit">{isNew ? t("Add rule") : t("Save changes")}</Button>
        </DialogFooter>
      </form>
    </>
  );
}
