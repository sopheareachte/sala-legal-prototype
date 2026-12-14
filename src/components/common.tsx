"use client";

import React, { useRef } from "react";
import { Camera, Check, ChevronsUpDown, ImagePlus, X } from "lucide-react";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip";
import { cn } from "@/lib/utils";
import { initials } from "@/lib/format";
import { useDB } from "@/lib/store";
import { useLang, useT } from "@/lib/i18n";
import type { CaseStatus, ContractStatus, InvoiceStatus, Priority, Staff } from "@/lib/types";

export function PageHeader({
  title,
  kh,
  description,
  actions,
  children,
}: {
  title: React.ReactNode;
  kh?: string;
  description?: React.ReactNode;
  actions?: React.ReactNode;
  children?: React.ReactNode;
}) {
  const t = useT();
  const { lang } = useLang();
  // In Khmer, the Khmer title is the heading and the subtitle is not repeated.
  const heading = lang === "km" ? (kh ?? (typeof title === "string" ? t(title) : title)) : title;
  return (
    <div className="mb-6 flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
      <div className="min-w-0">
        <h1 className={cn("text-2xl font-semibold tracking-tight sm:text-[28px]", lang === "km" && "leading-snug")}>{heading}</h1>
        {kh && lang !== "km" && <p className="font-khmer text-sm text-muted-foreground">{kh}</p>}
        {description && <p className="mt-1 max-w-2xl text-sm text-muted-foreground">{typeof description === "string" ? t(description) : description}</p>}
        {children}
      </div>
      {actions && <div className="flex flex-wrap items-center gap-2">{actions}</div>}
    </div>
  );
}

export function Field({
  label,
  hint,
  children,
  className,
  htmlFor,
}: {
  label: React.ReactNode;
  hint?: React.ReactNode;
  children: React.ReactNode;
  className?: string;
  htmlFor?: string;
}) {
  const t = useT();
  return (
    <div className={cn("grid gap-1.5", className)}>
      <Label htmlFor={htmlFor} className="text-[13px]">
        {typeof label === "string" ? t(label) : label}
      </Label>
      {children}
      {hint && <p className="text-xs text-muted-foreground">{typeof hint === "string" ? t(hint) : hint}</p>}
    </div>
  );
}

export function Optional() {
  const t = useT();
  return <span className="font-normal text-muted-foreground">{t("(optional)")}</span>;
}

const CASE_STATUS_VARIANT: Record<CaseStatus, React.ComponentProps<typeof Badge>["variant"]> = {
  Intake: "secondary",
  Active: "info",
  "Hearing scheduled": "warning",
  "On hold": "outline",
  Closed: "success",
};
export function CaseStatusBadge({ status }: { status: CaseStatus }) {
  const t = useT();
  return <Badge variant={CASE_STATUS_VARIANT[status]}>{t(status)}</Badge>;
}

const CONTRACT_STATUS_VARIANT: Record<ContractStatus, React.ComponentProps<typeof Badge>["variant"]> = {
  Draft: "secondary",
  "Under review": "info",
  "Awaiting signature": "warning",
  Signed: "success",
  Expired: "outline",
};
export function ContractStatusBadge({ status }: { status: ContractStatus }) {
  const t = useT();
  return <Badge variant={CONTRACT_STATUS_VARIANT[status]}>{t(status)}</Badge>;
}

const INVOICE_VARIANT: Record<InvoiceStatus, React.ComponentProps<typeof Badge>["variant"]> = {
  Draft: "secondary",
  Sent: "info",
  "Partly paid": "warning",
  Paid: "success",
  Overdue: "destructive",
};
export function InvoiceStatusBadge({ status }: { status: InvoiceStatus }) {
  const t = useT();
  return <Badge variant={INVOICE_VARIANT[status]}>{t(status)}</Badge>;
}

const PRIORITY_DOT: Record<Priority, string> = {
  Low: "bg-muted-foreground/40",
  Medium: "bg-chart-4",
  High: "bg-warning",
  Urgent: "bg-destructive",
};
export function PriorityDot({ priority, withLabel }: { priority: Priority; withLabel?: boolean }) {
  const t = useT();
  return (
    <span className="inline-flex items-center gap-1.5 text-xs text-muted-foreground" title={withLabel ? undefined : t("{priority} priority", { priority: t(priority) })}>
      <span className={cn("size-2 rounded-full", PRIORITY_DOT[priority])} />
      {withLabel && t(priority)}
    </span>
  );
}


export function PersonAvatar({
  name,
  photo,
  className,
}: {
  name: string;
  photo?: string;
  className?: string;
}) {
  return (
    <Avatar className={className}>
      {photo && <AvatarImage src={photo} alt={name} />}
      <AvatarFallback className="bg-muted text-[0.8em] font-medium text-foreground/80">{initials(name)}</AvatarFallback>
    </Avatar>
  );
}

export function StaffStack({ ids, max = 3, size = "size-7" }: { ids: string[]; max?: number; size?: string }) {
  const { staff } = useDB();
  const t = useT();
  const people = ids.map((id) => staff(id)).filter(Boolean) as Staff[];
  return (
    <div className="flex -space-x-2">
      {people.slice(0, max).map((p) => (
        <Tooltip key={p.id}>
          <TooltipTrigger asChild>
            <span>
              <PersonAvatar name={p.name} photo={p.photo} className={cn(size, "ring-2 ring-background")} />
            </span>
          </TooltipTrigger>
          <TooltipContent>
            {p.name} · {t(p.role)}
          </TooltipContent>
        </Tooltip>
      ))}
      {people.length > max && (
        <span className={cn(size, "flex items-center justify-center rounded-full bg-muted text-[11px] ring-2 ring-background")}>
          +{people.length - max}
        </span>
      )}
    </div>
  );
}

/** Multi-select of lawyers/staff with photos. */
export function StaffPicker({
  value,
  onChange,
  lawyersOnly = false,
  placeholder = "Assign lawyers",
}: {
  value: string[];
  onChange: (ids: string[]) => void;
  lawyersOnly?: boolean;
  placeholder?: string;
}) {
  const { db } = useDB();
  const t = useT();
  const list = db.staff.filter((s) => s.status !== "Inactive" && (!lawyersOnly || s.barNo || s.role === "Trainee lawyer"));
  const toggle = (id: string) => onChange(value.includes(id) ? value.filter((v) => v !== id) : [...value, id]);
  const selected = db.staff.filter((s) => value.includes(s.id));
  return (
    <Popover>
      <PopoverTrigger asChild>
        <Button variant="outline" className="h-auto min-h-9 w-full justify-between py-1.5 font-normal">
          {selected.length === 0 ? (
            <span className="text-muted-foreground">{t(placeholder)}</span>
          ) : (
            <span className="flex flex-wrap gap-1">
              {selected.map((s) => (
                <Badge key={s.id} variant="secondary" className="gap-1.5 pl-0.5">
                  <PersonAvatar name={s.name} photo={s.photo} className="size-5" />
                  {s.name}
                </Badge>
              ))}
            </span>
          )}
          <ChevronsUpDown className="opacity-50" />
        </Button>
      </PopoverTrigger>
      <PopoverContent className="w-(--radix-popover-trigger-width) min-w-72 p-1" align="start">
        <div className="max-h-72 overflow-y-auto">
          {list.map((s) => {
            const on = value.includes(s.id);
            return (
              <button
                type="button"
                key={s.id}
                onClick={() => toggle(s.id)}
                className="flex w-full cursor-pointer items-center gap-3 rounded-md px-2 py-1.5 text-left text-sm hover:bg-accent"
              >
                <PersonAvatar name={s.name} photo={s.photo} className="size-7" />
                <span className="min-w-0 flex-1">
                  <span className="block truncate font-medium">{s.name}</span>
                  <span className="block truncate text-xs text-muted-foreground">
                    {t(s.role)}
                    {s.barNo ? ` · ${s.barNo}` : ""}
                    {s.status === "On leave" ? ` · ${t("On leave")}` : ""}
                  </span>
                </span>
                <Check className={cn("size-4", on ? "opacity-100" : "opacity-0")} />
              </button>
            );
          })}
        </div>
      </PopoverContent>
    </Popover>
  );
}

/** Reads an image file, shrinks it, and returns a data URL (kept small for localStorage). */
export function readImage(file: File, max = 256): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = reject;
    reader.onload = () => {
      const img = new Image();
      img.onerror = reject;
      img.onload = () => {
        const scale = Math.min(1, max / Math.max(img.width, img.height));
        const canvas = document.createElement("canvas");
        canvas.width = Math.round(img.width * scale);
        canvas.height = Math.round(img.height * scale);
        canvas.getContext("2d")!.drawImage(img, 0, 0, canvas.width, canvas.height);
        resolve(canvas.toDataURL("image/png"));
      };
      img.src = reader.result as string;
    };
    reader.readAsDataURL(file);
  });
}

export function PhotoUpload({
  value,
  onChange,
  name = "",
  shape = "circle",
  label = "Upload photo",
}: {
  value?: string;
  onChange: (dataUrl?: string) => void;
  name?: string;
  shape?: "circle" | "square";
  label?: string;
}) {
  const ref = useRef<HTMLInputElement>(null);
  const t = useT();
  return (
    <div className="flex items-center gap-4">
      <button
        type="button"
        onClick={() => ref.current?.click()}
        aria-label={t(label)}
        className={cn(
          "group relative flex size-20 shrink-0 cursor-pointer items-center justify-center overflow-hidden border-2 border-dashed border-input bg-muted/50 text-muted-foreground transition hover:border-primary hover:text-primary",
          shape === "circle" ? "rounded-full" : "rounded-lg"
        )}
      >
        {value ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img src={value} alt={name || t("Uploaded image")} className="size-full object-cover" />
        ) : shape === "circle" ? (
          <Camera className="size-6" />
        ) : (
          <ImagePlus className="size-6" />
        )}
      </button>
      <div className="grid gap-1">
        <div className="flex gap-2">
          <Button type="button" size="sm" variant="outline" onClick={() => ref.current?.click()}>
            {t(label)}
          </Button>
          {value && (
            <Button type="button" size="sm" variant="ghost" onClick={() => onChange(undefined)}>
              <X /> {t("Remove")}
            </Button>
          )}
        </div>
        <p className="text-xs text-muted-foreground">{t("PNG or JPG. Resized in your browser.")}</p>
      </div>
      <input
        ref={ref}
        type="file"
        accept="image/*"
        className="hidden"
        onChange={async (e) => {
          const f = e.target.files?.[0];
          if (f) onChange(await readImage(f));
          e.target.value = "";
        }}
      />
    </div>
  );
}

export function EmptyState({
  icon: Icon,
  title,
  description,
  action,
  className,
}: {
  icon: React.ComponentType<{ className?: string }>;
  title: string;
  description?: string;
  action?: React.ReactNode;
  className?: string;
}) {
  const t = useT();
  return (
    <div className={cn("flex flex-col items-center justify-center gap-2 rounded-lg border border-dashed px-6 py-10 text-center", className)}>
      <Icon className="size-5 shrink-0 text-muted-foreground" />
      <p className="font-medium">{t(title)}</p>
      {description && <p className="max-w-sm text-sm text-muted-foreground">{t(description)}</p>}
      {action && <div className="mt-2">{action}</div>}
    </div>
  );
}

export function SampleNotice({ className }: { className?: string }) {
  const t = useT();
  return (
    <p className={cn("rounded-md bg-warning/15 px-3 py-2 text-xs text-warning-foreground", className)}>
      {t("Sample template for the prototype only. Placeholder text, not legal advice; have a Cambodian lawyer write the real version.")}
    </p>
  );
}

export function KV({ label, children, className }: { label: string; children: React.ReactNode; className?: string }) {
  const t = useT();
  return (
    <div className={cn("grid gap-0.5", className)}>
      <dt className="text-xs text-muted-foreground">{t(label)}</dt>
      <dd className="text-sm font-medium break-words">{children || "—"}</dd>
    </div>
  );
}
