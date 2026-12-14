"use client";

import { useState } from "react";
import {
  Banknote,
  BriefcaseBusiness,
  Gift,
  HandCoins,
  Handshake,
  KeyRound,
  Stamp,
  Trash2,
  UserPlus,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Field } from "@/components/common";
import { PersonFields, emptyPerson } from "@/components/person-fields";
import { CONTRACT_TYPES } from "@/lib/constants";
import { uid } from "@/lib/format";
import { useT } from "@/lib/i18n";
import { useDB } from "@/lib/store";
import type { Client, ContractType, Party } from "@/lib/types";

export const CONTRACT_ICONS: Record<ContractType, React.ComponentType<{ className?: string }>> = {
  Lease: KeyRound,
  Sale: HandCoins,
  Gift: Gift,
  Loan: Banknote,
  Service: Handshake,
  Employment: BriefcaseBusiness,
  "Power of attorney": Stamp,
};

export const EXTRA_ROLES = ["Witness", "Guarantor", "Co-owner", "Spouse (consent)", "Interpreter", "Other"];

export function rolesFor(type: ContractType) {
  const base = CONTRACT_TYPES.find((t) => t.value === type)?.roles ?? ["Party A", "Party B"];
  return [...base, ...EXTRA_ROLES];
}

export function newParty(role: string): Party {
  return { id: uid("p"), role, ...emptyPerson() };
}

export function partyFromClient(c: Client, role: string, id = uid("p")): Party {
  return {
    id,
    role,
    name: c.name,
    phone: c.phone,
    address: c.address,
    dob: c.dob,
    idType: c.idType,
    idNumber: c.idNumber,
  };
}

/** Role select + identity fields for one party, with "copy from client" and remove. */
export function PartyEditor({
  party,
  type,
  onChange,
  onRemove,
  index,
}: {
  party: Party;
  type: ContractType;
  onChange: (p: Party) => void;
  onRemove?: () => void;
  index: number;
}) {
  const t = useT();
  const { db } = useDB();
  const roles = rolesFor(type);
  const roleOptions = roles.includes(party.role) ? roles : [party.role, ...roles];
  return (
    <div className="grid gap-4 rounded-lg border bg-card p-4">
      <div className="flex flex-wrap items-end gap-3">
        <div className="flex size-8 items-center justify-center rounded-full border text-sm font-medium">{index + 1}</div>
        <Field label={t("Role in contract")} className="min-w-40 flex-1">
          <Select value={party.role} onValueChange={(v) => onChange({ ...party, role: v })}>
            <SelectTrigger>
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              {roleOptions.map((r) => (
                <SelectItem key={r} value={r}>
                  {t(r)}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </Field>
        <Field label={t("Copy from client")} className="min-w-48 flex-1">
          <Select
            value=""
            onValueChange={(id) => {
              const c = db.clients.find((x) => x.id === id);
              if (c) onChange(partyFromClient(c, party.role, party.id));
            }}
          >
            <SelectTrigger>
              <SelectValue placeholder={t("Pick an existing client")} />
            </SelectTrigger>
            <SelectContent>
              {db.clients.map((c) => (
                <SelectItem key={c.id} value={c.id}>
                  {c.name}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </Field>
        {onRemove && (
          <Button type="button" variant="ghost" size="icon" onClick={onRemove} aria-label={t("Remove party")} className="text-muted-foreground">
            <Trash2 />
          </Button>
        )}
      </div>
      <PersonFields value={party} onChange={onChange} idPrefix={`party-${party.id}`} nameLabel={t("Full name or company name")} />
    </div>
  );
}

/** Dialog to edit or add one party on an existing contract. */
export function PartyDialog({
  party,
  type,
  onClose,
  onSave,
  isNew,
}: {
  party: Party | null;
  type: ContractType;
  onClose: () => void;
  onSave: (p: Party) => void;
  isNew: boolean;
}) {
  const t = useT();
  const [draft, setDraft] = useState<Party | null>(party);
  const [lastId, setLastId] = useState(party?.id);
  if (party?.id !== lastId) {
    setLastId(party?.id);
    setDraft(party);
  }
  if (!draft) return <Dialog open={false} />;
  return (
    <Dialog open={!!party} onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="sm:max-w-2xl">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <UserPlus className="size-5 text-primary" /> {isNew ? t("Add party") : t("Edit {role}", { role: t(draft.role).toLowerCase() })}
          </DialogTitle>
          <DialogDescription>{t("Name, phone, address, date of birth and Khmer national ID or passport.")}</DialogDescription>
        </DialogHeader>
        <PartyEditor party={draft} type={type} onChange={setDraft} index={0} />
        <DialogFooter>
          <Button variant="outline" onClick={onClose}>
            {t("Cancel")}
          </Button>
          <Button onClick={() => onSave(draft)} disabled={!draft.name.trim()}>
            {t("Save party")}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

export function MoneyInput({
  value,
  onChange,
  id,
}: {
  value?: number;
  onChange: (n: number | undefined) => void;
  id?: string;
}) {
  return (
    <Input
      id={id}
      type="number"
      min={0}
      value={value ?? ""}
      onChange={(e) => onChange(e.target.value === "" ? undefined : Number(e.target.value))}
      placeholder="0"
    />
  );
}
