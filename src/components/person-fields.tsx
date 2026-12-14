"use client";

import { Input } from "@/components/ui/input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Textarea } from "@/components/ui/textarea";
import { Field } from "@/components/common";
import type { IdType } from "@/lib/types";
import { useT } from "@/lib/i18n";

export interface PersonValue {
  name: string;
  idType: IdType;
  idNumber: string;
  dob: string;
  address: string;
  phone: string;
}

export const emptyPerson = (): PersonValue => ({ name: "", idType: "National ID", idNumber: "", dob: "", address: "", phone: "" });

/** Shared identity fields for clients and contract parties (Cambodian national ID or passport). */
export function PersonFields<T extends PersonValue>({
  value,
  onChange,
  idPrefix,
  nameLabel = "Full name",
}: {
  value: T;
  onChange: (v: T) => void;
  idPrefix: string;
  nameLabel?: string;
}) {
  const t = useT();
  const set = <K extends keyof PersonValue>(k: K, v: PersonValue[K]) => onChange({ ...value, [k]: v });
  return (
    <div className="grid gap-4 sm:grid-cols-2">
      <Field label={nameLabel} htmlFor={`${idPrefix}-name`} className="sm:col-span-2">
        <Input id={`${idPrefix}-name`} value={value.name} onChange={(e) => set("name", e.target.value)} placeholder={t("e.g. {example}", { example: "Sok Dara" })} />
      </Field>
      <Field label="ID document">
        <Select value={value.idType} onValueChange={(v) => set("idType", v as IdType)}>
          <SelectTrigger>
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="National ID">{t("Khmer national ID card")}</SelectItem>
            <SelectItem value="Passport">{t("Passport")}</SelectItem>
          </SelectContent>
        </Select>
      </Field>
      <Field label={value.idType === "Passport" ? "Passport number" : "National ID number"} htmlFor={`${idPrefix}-id`}>
        <Input
          id={`${idPrefix}-id`}
          value={value.idNumber}
          onChange={(e) => set("idNumber", e.target.value)}
          placeholder={value.idType === "Passport" ? t("e.g. {example}", { example: "N01234567" }) : t("9 digits, e.g. {example}", { example: "010245781" })}
        />
      </Field>
      <Field label="Date of birth" htmlFor={`${idPrefix}-dob`}>
        <Input id={`${idPrefix}-dob`} type="date" value={value.dob} onChange={(e) => set("dob", e.target.value)} />
      </Field>
      <Field label="Phone number" htmlFor={`${idPrefix}-phone`}>
        <Input id={`${idPrefix}-phone`} type="tel" value={value.phone} onChange={(e) => set("phone", e.target.value)} placeholder="012 345 678" />
      </Field>
      <Field label="Address" htmlFor={`${idPrefix}-addr`} className="sm:col-span-2" hint="House no., street, Sangkat/Commune, Khan/District, Province">
        <Textarea
          id={`${idPrefix}-addr`}
          rows={2}
          value={value.address}
          onChange={(e) => set("address", e.target.value)}
          placeholder={t("No. 45, Street 240, Sangkat Chey Chumneah, Khan Daun Penh, Phnom Penh")}
        />
      </Field>
    </div>
  );
}
