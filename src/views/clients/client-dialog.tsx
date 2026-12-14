"use client";

import { useRef, useState } from "react";
import { FileUp, X } from "lucide-react";
import { toast } from "sonner";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Textarea } from "@/components/ui/textarea";
import { Field, Optional } from "@/components/common";
import { ConflictAlert, useConflictCheck } from "@/components/conflict-alert";
import { fileSize, todayISO, uid } from "@/lib/format";
import { navigate } from "@/lib/router";
import { useT } from "@/lib/i18n";
import { useDB } from "@/lib/store";
import type { Client, DocFile, IdType } from "@/lib/types";
import { cn } from "@/lib/utils";

const emptyClient = (): Client => ({
  id: uid("cl"),
  kind: "Individual",
  name: "",
  nameKh: "",
  gender: "",
  idType: "National ID",
  idNumber: "",
  dob: "",
  address: "",
  phone: "",
  email: "",
  nationality: "Cambodian",
  createdAt: todayISO(),
  tags: [],
});

/** Create or edit a client (individual or company). */
export function ClientDialog({
  open,
  onOpenChange,
  client,
  onSaved,
}: {
  open: boolean;
  onOpenChange: (v: boolean) => void;
  client?: Client;
  onSaved?: (c: Client) => void;
}) {
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-2xl">
        {open && (
          <ClientForm
            key={client?.id ?? "new"}
            client={client}
            onDone={() => onOpenChange(false)}
            onSaved={onSaved}
          />
        )}
      </DialogContent>
    </Dialog>
  );
}

function ClientForm({
  client,
  onDone,
  onSaved,
}: {
  client?: Client;
  onDone: () => void;
  onSaved?: (c: Client) => void;
}) {
  const { upsert, log, me } = useDB();
  const t = useT();
  const isNew = !client;
  const [c, setC] = useState<Client>(() => client ?? emptyClient());
  const [tags, setTags] = useState((client?.tags ?? []).join(", "));
  const [files, setFiles] = useState<File[]>([]);
  const fileRef = useRef<HTMLInputElement>(null);
  const company = c.kind === "Company";
  const set = <K extends keyof Client>(k: K, v: Client[K]) =>
    setC((s) => ({ ...s, [k]: v }));
  // Check new clients, and existing ones when their name or ID number changes.
  const identityChanged =
    isNew ||
    c.name.trim() !== client.name ||
    (c.nameKh ?? "").trim() !== (client.nameKh ?? "") ||
    c.idNumber.trim() !== client.idNumber;
  const conflicts = useConflictCheck({
    forNames: identityChanged ? [c.name, c.nameKh ?? ""] : [],
    againstNames: [],
    idNumbers: identityChanged ? [c.idNumber] : [],
    skipClientId: client?.id,
  });

  const save = () => {
    if (!c.name.trim())
      return toast.error(
        company ? t("Enter the company name") : t("Enter the client's name"),
      );
    if (conflicts.blocked)
      return toast.error(t("A partner or attorney needs to clear the possible conflict first"));
    const saved: Client = {
      ...c,
      name: c.name.trim(),
      telegram: c.telegram?.trim() || undefined,
      tags: tags
        .split(",")
        .map((t) => t.trim())
        .filter(Boolean),
    };
    upsert("clients", saved);
    files.forEach((f) => {
      const doc: DocFile = {
        id: uid("d"),
        parentType: "client",
        parentId: saved.id,
        name: f.name,
        size: f.size,
        mime: f.type || "application/octet-stream",
        url: URL.createObjectURL(f),
        category: "ID copy",
        uploadedAt: todayISO(),
        uploadedBy: me.id,
      };
      upsert("docs", doc);
    });
    log(
      isNew ? `New client ${saved.name} added` : `Client ${saved.name} updated`,
      "client",
      `client-${saved.id}`,
    );
    toast.success(isNew ? t("{name} added to clients", { name: saved.name }) : t("Client saved"));
    onDone();
    onSaved?.(saved);
    if (isNew) navigate(`client-${saved.id}`);
  };

  return (
    <>
      <DialogHeader>
        <DialogTitle>
          {isNew ? t("New client") : t("Edit {name}", { name: client.name })}
        </DialogTitle>
        <DialogDescription>
          {t("Identity details as on the Khmer national ID card, passport or company registration.")}
        </DialogDescription>
      </DialogHeader>
      <form
        className="grid gap-5"
        onSubmit={(e) => {
          e.preventDefault();
          save();
        }}
      >
        <div className="grid grid-cols-2 gap-2 rounded-lg bg-muted p-1">
          {(["Individual", "Company"] as const).map((k) => (
            <button
              type="button"
              key={k}
              onClick={() => set("kind", k)}
              className={cn(
                "cursor-pointer rounded-md py-1.5 text-sm font-medium text-muted-foreground transition",
                c.kind === k && "bg-background text-foreground shadow-sm",
              )}
            >
              {t(k)}
            </button>
          ))}
        </div>

        <div className="grid gap-4 sm:grid-cols-2">
          <Field
            label={company ? t("Company name") : t("Full name")}
            htmlFor="cl-name"
          >
            <Input
              id="cl-name"
              autoFocus
              value={c.name}
              onChange={(e) => set("name", e.target.value)}
              placeholder={
                company ? t("e.g. Angkor Rice Export Co., Ltd.") : t("e.g. Sok Dara")
              }
            />
          </Field>
          <Field
            label={
              <>
                {t("Name in Khmer")} <Optional />
              </>
            }
            htmlFor="cl-kh"
          >
            <Input
              id="cl-kh"
              className="font-khmer"
              value={c.nameKh ?? ""}
              onChange={(e) => set("nameKh", e.target.value)}
              placeholder="សុខ ដារ៉ា"
            />
          </Field>
          {!company && (
            <Field label={t("ID document")}>
              <Select
                value={c.idType}
                onValueChange={(v) => set("idType", v as IdType)}
              >
                <SelectTrigger>
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="National ID">
                    {t("Khmer national ID card")}
                  </SelectItem>
                  <SelectItem value="Passport">{t("Passport")}</SelectItem>
                </SelectContent>
              </Select>
            </Field>
          )}
          <Field
            label={
              company
                ? t("Registration no. (MOC)")
                : c.idType === "Passport"
                  ? t("Passport number")
                  : t("National ID number")
            }
            htmlFor="cl-id"
          >
            <Input
              id="cl-id"
              value={c.idNumber}
              onChange={(e) => set("idNumber", e.target.value)}
              placeholder={
                company
                  ? t("e.g. 00012345")
                  : c.idType === "Passport"
                    ? t("e.g. N01234567")
                    : t("9 digits, e.g. 010245781")
              }
            />
          </Field>
          <Field
            label={company ? t("Registration date") : t("Date of birth")}
            htmlFor="cl-dob"
          >
            <Input
              id="cl-dob"
              type="date"
              value={c.dob}
              onChange={(e) => set("dob", e.target.value)}
            />
          </Field>
          {!company && (
            <Field
              label={
                <>
                  {t("Gender")} <Optional />
                </>
              }
            >
              <Select
                value={c.gender || "none"}
                onValueChange={(v) =>
                  set("gender", v === "none" ? "" : (v as Client["gender"]))
                }
              >
                <SelectTrigger>
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="none">{t("Not set")}</SelectItem>
                  <SelectItem value="Female">{t("Female")}</SelectItem>
                  <SelectItem value="Male">{t("Male")}</SelectItem>
                </SelectContent>
              </Select>
            </Field>
          )}
          <Field label={t("Phone number")} htmlFor="cl-phone">
            <Input
              id="cl-phone"
              type="tel"
              value={c.phone}
              onChange={(e) => set("phone", e.target.value)}
              placeholder="012 345 678"
            />
          </Field>
          <Field
            label={
              <>
                {t("Email")} <Optional />
              </>
            }
            htmlFor="cl-email"
          >
            <Input
              id="cl-email"
              type="email"
              value={c.email ?? ""}
              onChange={(e) => set("email", e.target.value)}
            />
          </Field>
          <Field
            label={
              <>
                {t("Telegram")} <Optional />
              </>
            }
            htmlFor="cl-telegram"
            hint={t("Username or phone for reminders")}
          >
            <Input
              id="cl-telegram"
              value={c.telegram ?? ""}
              onChange={(e) => set("telegram", e.target.value)}
              placeholder={t("@username or 012 345 678")}
            />
          </Field>
          <Field label={t("Nationality")} htmlFor="cl-nat">
            <Input
              id="cl-nat"
              value={c.nationality ?? ""}
              onChange={(e) => set("nationality", e.target.value)}
            />
          </Field>
          <Field
            label={
              <>
                {t("Tags")} <Optional />
              </>
            }
            htmlFor="cl-tags"
            hint={t("Comma separated, e.g. Retainer, Expat")}
          >
            <Input
              id="cl-tags"
              value={tags}
              onChange={(e) => setTags(e.target.value)}
            />
          </Field>
          <Field
            label={t("Address")}
            htmlFor="cl-addr"
            className="sm:col-span-2"
            hint={t("House no., street, Sangkat/Commune, Khan/District, Province")}
          >
            <Textarea
              id="cl-addr"
              rows={2}
              value={c.address}
              onChange={(e) => set("address", e.target.value)}
              placeholder={t("No. 45, Street 240, Sangkat Chey Chumneah, Khan Daun Penh, Phnom Penh")}
            />
          </Field>
        </div>

        <ConflictAlert check={conflicts} />

        {isNew && (
          <div className="grid gap-2 rounded-lg border border-dashed p-3">
            <div className="flex items-center justify-between gap-2">
              <div>
                <p className="text-sm font-medium">
                  {t("Documents")} <Optional />
                </p>
                <p className="text-xs text-muted-foreground">
                  {t("ID card or passport copy, company certificate")}
                </p>
              </div>
              <Button
                type="button"
                size="sm"
                variant="outline"
                onClick={() => fileRef.current?.click()}
              >
                <FileUp /> {t("Add files")}
              </Button>
            </div>
            {files.length > 0 && (
              <div className="flex flex-wrap gap-1.5">
                {files.map((f, i) => (
                  <Badge key={i} variant="secondary" className="gap-1">
                    {f.name} · {fileSize(f.size)}
                    <button
                      type="button"
                      className="cursor-pointer"
                      onClick={() => setFiles(files.filter((_, j) => j !== i))}
                      aria-label={t("Remove file")}
                    >
                      <X />
                    </button>
                  </Badge>
                ))}
              </div>
            )}
            <input
              ref={fileRef}
              type="file"
              multiple
              className="hidden"
              onChange={(e) => {
                setFiles([...files, ...Array.from(e.target.files ?? [])]);
                e.target.value = "";
              }}
            />
          </div>
        )}

        <DialogFooter>
          <Button type="button" variant="outline" onClick={onDone}>
            {t("Cancel")}
          </Button>
          <Button type="submit" disabled={conflicts.blocked}>
            {isNew ? t("Add client") : t("Save changes")}
          </Button>
        </DialogFooter>
      </form>
    </>
  );
}
