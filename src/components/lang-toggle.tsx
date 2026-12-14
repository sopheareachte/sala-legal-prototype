"use client";

import type { DocLang } from "@/lib/types";
import { cn } from "@/lib/utils";

const OPTIONS: { value: DocLang; label: React.ReactNode; title: string }[] = [
  { value: "km", label: <span className="font-khmer">ខ្មែរ</span>, title: "Khmer only" },
  { value: "km-en", label: <><span className="font-khmer">ខ្មែរ</span> + English</>, title: "Khmer and English" },
];

/** Picks the language of a legal document or contract made from a template. */
export function DocLangToggle({ value, onChange, className }: { value: DocLang; onChange: (v: DocLang) => void; className?: string }) {
  return (
    <div role="radiogroup" aria-label="Document language" className={cn("inline-flex shrink-0 rounded-lg border bg-muted p-0.5 text-sm", className)}>
      {OPTIONS.map((o) => (
        <button
          key={o.value}
          type="button"
          role="radio"
          aria-checked={value === o.value}
          title={o.title}
          onClick={() => onChange(o.value)}
          className={cn(
            "cursor-pointer rounded-md px-3 py-1 whitespace-nowrap",
            value === o.value ? "bg-background font-medium shadow-sm" : "text-muted-foreground hover:text-foreground"
          )}
        >
          {o.label}
        </button>
      ))}
    </div>
  );
}

export const DOC_LANG_NAME: Record<DocLang, string> = { km: "Khmer only", "km-en": "Khmer and English" };
