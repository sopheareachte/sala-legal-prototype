"use client";

import { useMemo, useState } from "react";
import { ArrowLeft, Braces, Copy, Eye, FileText, Pencil, RotateCcw, ScrollText, Search, Sparkles } from "lucide-react";
import { toast } from "sonner";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { EmptyState, PageHeader, SampleNotice } from "@/components/common";
import { BlurFade } from "@/components/magicui/blur-fade";
import { MagicCard } from "@/components/magicui/magic-card";
import { DocEditor } from "@/components/matter/doc-editor";
import { useDB } from "@/lib/store";
import { fillTemplate, TEMPLATES, type LegalTemplate } from "@/lib/templates";

const GROUPS: { scope: LegalTemplate["scope"]; title: string; kh: string; hint: string }[] = [
  { scope: "case", title: "Case documents", kh: "ឯកសាររឿងក្តី", hint: "Open from a case to fill in the client, court and lawyer." },
  { scope: "contract", title: "Contracts", kh: "កិច្ចសន្យា", hint: "Open from a contract to fill in the parties." },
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
};

function placeholders(html: string) {
  return Array.from(new Set(Array.from(html.matchAll(/{{\s*([\w.]+)\s*}}/g), (m) => m[1])));
}

export function TemplatesView() {
  const [openId, setOpenId] = useState<string | null>(null);
  const [scope, setScope] = useState<"all" | LegalTemplate["scope"]>("all");
  const [q, setQ] = useState("");

  const open = TEMPLATES.find((t) => t.id === openId);
  if (open) return <TemplatePreview key={open.id} template={open} onBack={() => setOpenId(null)} />;

  const query = q.trim().toLowerCase();
  const match = (t: LegalTemplate) =>
    (scope === "all" || t.scope === scope) &&
    (!query || [t.name, t.kh, t.description, t.contractType ?? ""].some((s) => (s ?? "").toLowerCase().includes(query)));

  return (
    <div>
      <PageHeader
        title="Templates"
        kh="គំរូឯកសារ"
        description={`${TEMPLATES.length} sample documents you can preview and edit. Open one from a case or contract to fill it in automatically.`}
      />
      <BlurFade delay={0.05}>
        <SampleNotice />
      </BlurFade>

      <div className="my-5 flex flex-col gap-3 sm:flex-row sm:items-center">
        <div className="relative flex-1 sm:max-w-sm">
          <Search className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted-foreground" />
          <Input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search templates" className="pl-9" aria-label="Search templates" />
        </div>
        <Tabs value={scope} onValueChange={(v) => setScope(v as typeof scope)}>
          <TabsList>
            <TabsTrigger value="all">All</TabsTrigger>
            <TabsTrigger value="case">Case documents</TabsTrigger>
            <TabsTrigger value="contract">Contracts</TabsTrigger>
          </TabsList>
        </Tabs>
      </div>

      {TEMPLATES.filter(match).length === 0 && (
        <EmptyState icon={Search} title="No templates match" description="Try another word, or clear the search." />
      )}

      <div className="grid gap-8">
        {GROUPS.map((g, gi) => {
          const items = TEMPLATES.filter((t) => t.scope === g.scope && match(t));
          if (!items.length) return null;
          return (
            <section key={g.scope}>
              <div className="mb-3 flex flex-wrap items-baseline gap-x-3 gap-y-1">
                <h2 className="text-lg font-semibold">{g.title}</h2>
                <span className="font-khmer text-sm text-muted-foreground">{g.kh}</span>
                <span className="text-xs text-muted-foreground">{g.hint}</span>
              </div>
              <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
                {items.map((t, i) => {
                  const Icon = t.scope === "case" ? FileText : ScrollText;
                  return (
                    <BlurFade key={t.id} delay={0.05 + gi * 0.1 + i * 0.04}>
                      <button type="button" onClick={() => setOpenId(t.id)} className="block h-full w-full cursor-pointer text-left">
                        <MagicCard className="h-full rounded-xl">
                          <div className="flex h-full flex-col gap-3 p-5">
                            <div className="flex items-start justify-between gap-3">
                              <span className="flex size-10 items-center justify-center rounded-lg bg-primary/10 text-primary">
                                <Icon className="size-5" />
                              </span>
                              <div className="flex flex-wrap justify-end gap-1">
                                {t.contractType && <Badge variant="secondary">{t.contractType}</Badge>}
                                <Badge variant="outline">Sample</Badge>
                              </div>
                            </div>
                            <div>
                              <h3 className="font-medium">{t.name}</h3>
                              {t.kh && <p className="font-khmer text-sm text-muted-foreground">{t.kh}</p>}
                            </div>
                            <p className="flex-1 text-sm text-muted-foreground">{t.description}</p>
                            <div className="flex items-center justify-between text-xs text-muted-foreground">
                              <span className="flex items-center gap-1">
                                <Braces className="size-3.5" /> {placeholders(t.html).length} fill-in fields
                              </span>
                              <span className="font-medium text-primary">Open →</span>
                            </div>
                          </div>
                        </MagicCard>
                      </button>
                    </BlurFade>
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

function TemplatePreview({ template, onBack }: { template: LegalTemplate; onBack: () => void }) {
  const { db } = useDB();
  const initial = useMemo(() => fillTemplate(template.html, { firm: db.firm }), [template.html, db.firm]);
  const [html, setHtml] = useState(initial);
  const [editing, setEditing] = useState(false);
  const [version, setVersion] = useState(0);
  const keys = placeholders(template.html);
  const groups = Array.from(new Set(keys.map((k) => k.split(".")[0])));

  return (
    <div>
      <BlurFade>
        <button type="button" onClick={onBack} className="mb-3 inline-flex cursor-pointer items-center gap-1 text-sm text-muted-foreground hover:text-foreground">
          <ArrowLeft className="size-4" /> All templates
        </button>
        <div className="mb-4 flex flex-col gap-3 lg:flex-row lg:items-end lg:justify-between">
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <h1 className="text-2xl font-semibold tracking-tight">{template.name}</h1>
              <Badge variant="outline">Sample</Badge>
              {template.contractType && <Badge variant="secondary">{template.contractType}</Badge>}
            </div>
            <p className="font-khmer text-muted-foreground">{template.kh}</p>
            <p className="mt-1 max-w-2xl text-sm text-muted-foreground">{template.description}</p>
          </div>
          <div className="flex flex-wrap gap-2">
            <Button variant={editing ? "secondary" : "outline"} onClick={() => setEditing(!editing)}>
              {editing ? (
                <>
                  <Eye /> Read mode
                </>
              ) : (
                <>
                  <Pencil /> Edit mode
                </>
              )}
            </Button>
            <Button
              variant="outline"
              onClick={() => {
                setHtml(initial);
                setVersion((v) => v + 1);
                toast("Template reset to the original sample");
              }}
            >
              <RotateCcw /> Reset
            </Button>
            <Button
              onClick={() =>
                toast("Saving your own firm templates comes with the real app", {
                  description: "In this prototype your edits stay on this screen only.",
                })
              }
            >
              <Sparkles /> Save as firm template
            </Button>
          </div>
        </div>
        <SampleNotice />
      </BlurFade>

      <div className="mt-4 grid gap-4 lg:grid-cols-[1fr_300px]">
        <BlurFade delay={0.05}>
          <DocEditor key={version} html={html} editable={editing} onChange={setHtml} />
        </BlurFade>
        <BlurFade delay={0.1}>
          <aside className="grid content-start gap-4 rounded-xl border bg-card p-4 lg:sticky lg:top-4">
            <div>
              <h2 className="flex items-center gap-2 text-sm font-semibold">
                <Braces className="size-4" /> Fill-in fields
              </h2>
              <p className="mt-1 text-xs text-muted-foreground">
                Highlighted <mark className="rounded px-1">[like this]</mark> fields are filled in automatically when you use this template from a{" "}
                {template.scope === "case" ? "case" : "contract"}. Firm details are already filled from Settings.
              </p>
            </div>
            {groups.map((g) => (
              <div key={g}>
                <p className="mb-1 text-xs font-medium">{PLACEHOLDER_HELP[g] ?? g}</p>
                <div className="flex flex-wrap gap-1">
                  {keys
                    .filter((k) => k.split(".")[0] === g)
                    .map((k) => (
                      <button
                        key={k}
                        type="button"
                        title="Copy"
                        onClick={async () => {
                          try {
                            await navigator.clipboard.writeText(`{{${k}}}`);
                            toast.success(`Copied {{${k}}}`);
                          } catch {
                            toast.error("Copy is blocked in this window");
                          }
                        }}
                        className="inline-flex cursor-pointer items-center gap-1 rounded-md border bg-muted/50 px-1.5 py-0.5 font-mono text-[11px] hover:bg-accent"
                      >
                        {k} <Copy className="size-3 opacity-50" />
                      </button>
                    ))}
                </div>
              </div>
            ))}
            {template.scope === "contract" && (
              <Button variant="outline" asChild>
                <a href="#contracts">Start a contract with it</a>
              </Button>
            )}
            {template.scope === "case" && (
              <Button variant="outline" asChild>
                <a href="#cases">Open a case to use it</a>
              </Button>
            )}
          </aside>
        </BlurFade>
      </div>
    </div>
  );
}
