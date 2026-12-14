"use client";

import { useMemo, useState } from "react";
import {
  ArrowLeft,
  Braces,
  Copy,
  Eye,
  FileText,
  Pencil,
  RotateCcw,
  ScrollText,
  Search,
  Sparkles,
} from "lucide-react";
import { toast } from "sonner";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { EmptyState, PageHeader, SampleNotice } from "@/components/common";
import { DocEditor } from "@/components/matter/doc-editor";
import { useDB } from "@/lib/store";
import {
  fillTemplate,
  templateHtml,
  TEMPLATES,
  type LegalTemplate,
} from "@/lib/templates";
import { DocLangToggle } from "@/components/lang-toggle";
import type { DocLang } from "@/lib/types";
import { useLang, useT } from "@/lib/i18n";
import { cn } from "@/lib/utils";

const GROUPS: {
  scope: LegalTemplate["scope"];
  title: string;
  kh: string;
  hint: string;
}[] = [
  {
    scope: "case",
    title: "Case documents",
    kh: "ឯកសាររឿងក្តី",
    hint: "Open from a case to fill in the client, court and lawyer.",
  },
  {
    scope: "contract",
    title: "Contracts",
    kh: "កិច្ចសន្យា",
    hint: "Open from a contract to fill in the parties.",
  },
];

const PLACEHOLDER_HELP: Record<string, string> = {
  firm: "Your firm's name, address, phone and email from Settings",
  client: "The client on the case: name, ID, date of birth, address, phone",
  case: "Case reference, title, court, court case number, opposing party, summary",
  lawyer: "The lead lawyer's name and bar number",
  party1: "First party of a contract (for example the landlord or seller)",
  party2: "Second party of a contract (for example the tenant or buyer)",
  contract: "Contract reference, subject, value, start and end dates",
  today: "Today's date",
  todayKh: "Today's date in Khmer (ថ្ងៃទី.. ខែ.. ឆ្នាំ..)",
  lunarKh:
    "Khmer lunar date line with the Buddhist Era year; the lunar day and month are left for you to fill",
};

function placeholders(html: string) {
  return Array.from(
    new Set(Array.from(html.matchAll(/{{\s*([\w.]+)\s*}}/g), (m) => m[1])),
  );
}

export function TemplatesView() {
  const [openId, setOpenId] = useState<string | null>(null);
  const [scope, setScope] = useState<"all" | LegalTemplate["scope"]>("all");
  const [q, setQ] = useState("");
  const t = useT();
  const { lang } = useLang();

  const open = TEMPLATES.find((x) => x.id === openId);
  if (open)
    return (
      <TemplatePreview
        key={open.id}
        template={open}
        onBack={() => setOpenId(null)}
      />
    );

  const query = q.trim().toLowerCase();
  const match = (x: LegalTemplate) =>
    (scope === "all" || x.scope === scope) &&
    (!query ||
      [x.name, x.kh, x.description, t(x.description), x.contractType ?? "", x.contractType ? t(x.contractType) : ""].some((s) =>
        (s ?? "").toLowerCase().includes(query),
      ));

  return (
    <div>
      <PageHeader
        title={t("Templates")}
        kh={lang === "en" ? "គំរូឯកសារ" : undefined}
        description={t("{n} sample documents you can preview and edit. Open one from a case or contract to fill it in automatically.", { n: TEMPLATES.length })}
      />
      <div>
        <SampleNotice />
      </div>

      <div className="my-5 flex flex-col gap-3 sm:flex-row sm:items-center">
        <div className="relative flex-1 sm:max-w-sm">
          <Search className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted-foreground" />
          <Input
            value={q}
            onChange={(e) => setQ(e.target.value)}
            placeholder={t("Search templates")}
            className="pl-9"
            aria-label={t("Search templates")}
          />
        </div>
        <Tabs value={scope} onValueChange={(v) => setScope(v as typeof scope)}>
          <TabsList>
            <TabsTrigger value="all">{t("All")}</TabsTrigger>
            <TabsTrigger value="case">{t("Case documents")}</TabsTrigger>
            <TabsTrigger value="contract">{t("Contracts")}</TabsTrigger>
          </TabsList>
        </Tabs>
      </div>

      {TEMPLATES.filter(match).length === 0 && (
        <EmptyState
          icon={Search}
          title={t("No templates match")}
          description={t("Try another word, or clear the search.")}
        />
      )}

      <div className="grid gap-8">
        {GROUPS.map((g) => {
          const items = TEMPLATES.filter(
            (x) => x.scope === g.scope && match(x),
          );
          if (!items.length) return null;
          return (
            <section key={g.scope}>
              <div className="mb-3 flex flex-wrap items-baseline gap-x-3 gap-y-1">
                <h2 className="text-lg font-semibold">{t(g.title)}</h2>
                {lang === "en" && (
                  <span className="font-khmer text-sm text-muted-foreground">
                    {g.kh}
                  </span>
                )}
                <span className="text-xs text-muted-foreground">{t(g.hint)}</span>
              </div>
              <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
                {items.map((tpl) => {
                  const Icon = tpl.scope === "case" ? FileText : ScrollText;
                  const primary = lang === "km" && tpl.kh ? tpl.kh : tpl.name;
                  const secondary = lang === "km" && tpl.kh ? tpl.name : tpl.kh;
                  return (
                    <div key={tpl.id}>
                      <button
                        type="button"
                        onClick={() => setOpenId(tpl.id)}
                        className="block h-full w-full cursor-pointer text-left"
                      >
                        <div className="border bg-card transition-colors hover:border-foreground/25 h-full rounded-lg">
                          <div className="flex h-full flex-col gap-3 p-5">
                            <div className="flex items-start justify-between gap-3">
                              <Icon className="size-5 shrink-0 text-muted-foreground" />
                              <div className="flex flex-wrap justify-end gap-1">
                                {tpl.contractType && (
                                  <Badge variant="secondary">
                                    {t(tpl.contractType)}
                                  </Badge>
                                )}
                              </div>
                            </div>
                            <div>
                              <h3 className={cn("font-medium", lang === "km" && tpl.kh && "font-khmer")}>{primary}</h3>
                              {secondary && (
                                <p className={cn("text-sm text-muted-foreground", !(lang === "km" && tpl.kh) && "font-khmer")}>
                                  {secondary}
                                </p>
                              )}
                            </div>
                            <p className="flex-1 text-sm text-muted-foreground">
                              {t(tpl.description)}
                            </p>
                            <div className="flex items-center justify-between text-xs text-muted-foreground">
                              <span className="flex items-center gap-1">
                                <Braces className="size-3.5" />{" "}
                                {t("{n} fill-in fields", { n: placeholders(tpl.html).length })}
                              </span>
                              <span className="font-medium text-primary">
                                {t("Open →")}
                              </span>
                            </div>
                          </div>
                        </div>
                      </button>
                    </div>
                  );
                })}
              </div>
            </section>
          );
        })}
      </div>
    </div>
  );
}

function TemplatePreview({
  template,
  onBack,
}: {
  template: LegalTemplate;
  onBack: () => void;
}) {
  const { db, can } = useDB();
  const t = useT();
  const { lang: uiLang } = useLang();
  const [lang, setLang] = useState<DocLang>(db.firm.docLang);
  const initial = useMemo(
    () => fillTemplate(templateHtml(template, lang), { firm: db.firm }),
    [template, lang, db.firm],
  );
  const [html, setHtml] = useState(initial);
  const [editing, setEditing] = useState(false);
  const [version, setVersion] = useState(0);
  const keys = placeholders(template.html);
  const groups = Array.from(new Set(keys.map((k) => k.split(".")[0])));

  return (
    <div>
      <div>
        <button
          type="button"
          onClick={onBack}
          className="mb-3 inline-flex cursor-pointer items-center gap-1 text-sm text-muted-foreground hover:text-foreground"
        >
          <ArrowLeft className="size-4" /> {t("All templates")}
        </button>
        <div className="mb-4 flex flex-col gap-3 lg:flex-row lg:items-end lg:justify-between">
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <h1 className={cn("text-2xl font-semibold tracking-tight", uiLang === "km" && template.kh && "font-khmer")}>
                {uiLang === "km" && template.kh ? template.kh : template.name}
              </h1>
              <Badge variant="outline">{t("Sample")}</Badge>
              {template.contractType && (
                <Badge variant="secondary">{t(template.contractType)}</Badge>
              )}
            </div>
            <p className={cn("text-muted-foreground", !(uiLang === "km" && template.kh) && "font-khmer")}>
              {uiLang === "km" && template.kh ? template.name : template.kh}
            </p>
            <p className="mt-1 max-w-2xl text-sm text-muted-foreground">
              {t(template.description)}
            </p>
          </div>
          <div className="flex flex-wrap gap-2">
            <DocLangToggle
              value={lang}
              onChange={(v) => {
                setLang(v);
                setHtml(
                  fillTemplate(templateHtml(template, v), { firm: db.firm }),
                );
                setVersion((x) => x + 1);
              }}
            />
            <Button
              variant={editing ? "secondary" : "outline"}
              onClick={() => setEditing(!editing)}
            >
              {editing ? (
                <>
                  <Eye /> {t("Read mode")}
                </>
              ) : (
                <>
                  <Pencil /> {t("Edit mode")}
                </>
              )}
            </Button>
            <Button
              variant="outline"
              onClick={() => {
                setHtml(initial);
                setVersion((v) => v + 1);
                toast(t("Template reset to the original sample"));
              }}
            >
              <RotateCcw /> {t("Reset")}
            </Button>
            <Button
              disabled={!can("templates.manage")}
              title={
                can("templates.manage")
                  ? undefined
                  : t("Only partners and attorneys can save firm templates")
              }
              onClick={() =>
                toast(
                  t("Saving your own firm templates comes with the real app"),
                  {
                    description: t(
                      "In this prototype your edits stay on this screen only.",
                    ),
                  },
                )
              }
            >
              <Sparkles /> {t("Save as firm template")}
            </Button>
          </div>
        </div>
        <SampleNotice />
      </div>

      <div className="mt-4 grid gap-4 lg:grid-cols-[1fr_300px]">
        <div>
          <DocEditor
            key={version}
            html={html}
            editable={editing}
            onChange={setHtml}
          />
        </div>
        <div>
          <aside className="grid content-start gap-4 rounded-lg border bg-card p-4 lg:sticky lg:top-4">
            <div>
              <h2 className="flex items-center gap-2 text-sm font-semibold">
                <Braces className="size-4" /> {t("Fill-in fields")}
              </h2>
              <p className="mt-1 text-xs text-muted-foreground">
                {(() => {
                  // The sentence keeps a {sample} slot where the highlighted example goes.
                  const [before, after = ""] = (
                    template.scope === "case"
                      ? t("Highlighted {sample} fields are filled in automatically when you use this template from a case. Firm details are already filled from Settings.")
                      : t("Highlighted {sample} fields are filled in automatically when you use this template from a contract. Firm details are already filled from Settings.")
                  ).split("{sample}");
                  return (
                    <>
                      {before}
                      <mark className="rounded px-1">{t("[like this]")}</mark>
                      {after}
                    </>
                  );
                })()}
              </p>
            </div>
            {groups.map((g) => (
              <div key={g}>
                <p className="mb-1 text-xs font-medium">
                  {PLACEHOLDER_HELP[g] ? t(PLACEHOLDER_HELP[g]) : g}
                </p>
                <div className="flex flex-wrap gap-1">
                  {keys
                    .filter((k) => k.split(".")[0] === g)
                    .map((k) => (
                      <button
                        key={k}
                        type="button"
                        title={t("Copy")}
                        aria-label={t("Copy {field}", { field: `{{${k}}}` })}
                        onClick={async () => {
                          try {
                            await navigator.clipboard.writeText(`{{${k}}}`);
                            toast.success(t("Copied {field}", { field: `{{${k}}}` }));
                          } catch {
                            toast.error(t("Copy is blocked in this window"));
                          }
                        }}
                        className="inline-flex cursor-pointer items-center gap-1 rounded-md border bg-muted/50 px-1.5 py-0.5 font-mono text-[11px] hover:bg-accent"
                      >
                        {k} <Copy className="size-3.5 opacity-50" />
                      </button>
                    ))}
                </div>
              </div>
            ))}
            {template.scope === "contract" && (
              <Button variant="outline" asChild>
                <a href="#contracts">{t("Start a contract with it")}</a>
              </Button>
            )}
            {template.scope === "case" && (
              <Button variant="outline" asChild>
                <a href="#cases">{t("Open a case to use it")}</a>
              </Button>
            )}
          </aside>
        </div>
      </div>
    </div>
  );
}
