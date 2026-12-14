"use client";

import { useMemo, useState } from "react";
import { ArrowLeft, Copy, FilePlus2, FileText, Pencil, Save, Trash2 } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { EmptyState, SampleNotice } from "@/components/common";
import { DocEditor } from "@/components/matter/doc-editor";
import { fmtDate, todayISO, uid } from "@/lib/format";
import { useDB } from "@/lib/store";
import { TEMPLATES, fillTemplate, templateHtml, templatesFor } from "@/lib/templates";
import { DocLangToggle } from "@/components/lang-toggle";
import type { DocLang } from "@/lib/types";
import type { Draft, LegalCase } from "@/lib/types";

/** Case documents drafted from sample templates, edited in the rich text editor. */
export function LegalDocuments({ legalCase }: { legalCase: LegalCase }) {
  const { db, upsert, remove, log, client, staff, can } = useDB();
  const drafts = useMemo(
    () => db.drafts.filter((d) => d.parentType === "case" && d.parentId === legalCase.id).sort((a, b) => b.updatedAt.localeCompare(a.updatedAt)),
    [db.drafts, legalCase.id]
  );
  const [picking, setPicking] = useState(false);
  const [lang, setLang] = useState<DocLang | null>(null);
  const [openId, setOpenId] = useState<string | null>(null);
  const [html, setHtml] = useState("");
  const [title, setTitle] = useState("");
  const [dirty, setDirty] = useState(false);
  const current = drafts.find((d) => d.id === openId);

  const open = (d: Draft) => {
    setOpenId(d.id);
    setHtml(d.html);
    setTitle(d.title);
    setDirty(false);
  };

  const createFrom = (templateId: string) => {
    const t = TEMPLATES.find((x) => x.id === templateId)!;
    const d: Draft = {
      id: uid("dr"),
      parentType: "case",
      parentId: legalCase.id,
      title: `${t.name} – ${legalCase.ref}`,
      templateId,
      html: fillTemplate(templateHtml(t, lang ?? db.firm.docLang), {
        firm: db.firm,
        client: client(legalCase.clientId),
        legalCase,
        lawyer: staff(legalCase.lawyerIds[0]),
      }),
      updatedAt: new Date().toISOString(),
    };
    upsert("drafts", d);
    log(`${t.name} drafted for ${legalCase.ref}`, "document", `case-${legalCase.id}`);
    setPicking(false);
    open(d);
    toast.success("Draft created from template. Highlighted parts are blanks to fill.");
  };

  const save = () => {
    if (!current) return;
    upsert("drafts", { ...current, title: title.trim() || current.title, html, updatedAt: new Date().toISOString() });
    setDirty(false);
    toast.success("Document saved");
  };

  const copy = async () => {
    const text = new DOMParser().parseFromString(html, "text/html").body.innerText;
    try {
      await navigator.clipboard.writeText(text);
      toast.success("Text copied");
    } catch {
      toast.error("Copy isn't allowed here. Select the text in the editor and copy it instead.");
    }
  };

  if (current) {
    return (
      <div className="grid gap-3">
        <div className="flex flex-col gap-2 sm:flex-row sm:items-center">
          <Button
            variant="ghost"
            size="sm"
            className="w-fit"
            onClick={() => {
              if (dirty) save();
              setOpenId(null);
            }}
          >
            <ArrowLeft /> All documents
          </Button>
          <div className="relative flex-1">
            <Pencil className="absolute top-2.5 left-2.5 size-4 text-muted-foreground" />
            <Input
              value={title}
              onChange={(e) => {
                setTitle(e.target.value);
                setDirty(true);
              }}
              className="pl-8 font-medium"
              aria-label="Document name"
            />
          </div>
          <div className="flex gap-2">
            <Button variant="outline" size="sm" onClick={copy}>
              <Copy /> Copy text
            </Button>
            <Button size="sm" onClick={save} disabled={!dirty}>
              <Save /> {dirty ? "Save" : "Saved"}
            </Button>
          </div>
        </div>
        <SampleNotice />
        <DocEditor
          html={html}
          onChange={(h) => {
            setHtml(h);
            setDirty(true);
          }}
        />
      </div>
    );
  }

  return (
    <div className="grid gap-4">
      <div className="flex flex-col justify-between gap-2 sm:flex-row sm:items-center">
        <p className="text-sm text-muted-foreground">Court filings, letters and agreements for this case, prefilled with the case and client details.</p>
        <Button onClick={() => setPicking(true)}>
          <FilePlus2 /> New from template
        </Button>
      </div>
      {drafts.length === 0 ? (
        <EmptyState
          icon={FileText}
          title="No legal documents yet"
          description="Start from a sample template such as a power of attorney or a letter of demand."
          action={
            <Button variant="outline" onClick={() => setPicking(true)}>
              <FilePlus2 /> Choose a template
            </Button>
          }
        />
      ) : (
        <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
          {drafts.map((d) => {
            const t = TEMPLATES.find((x) => x.id === d.templateId);
            return (
              <div key={d.id}>
                <Card className="h-full gap-3 py-4 transition-colors hover:border-foreground/25">
                  <CardContent className="flex h-full flex-col gap-3 px-4">
                    <button type="button" onClick={() => open(d)} className="flex cursor-pointer items-start gap-3 text-left">
                      <FileText className="size-5 shrink-0 text-muted-foreground" />
                      <span className="min-w-0">
                        <span className="line-clamp-2 font-medium hover:underline">{d.title}</span>
                        {t?.kh && <span className="block font-khmer text-xs text-muted-foreground">{t.kh}</span>}
                      </span>
                    </button>
                    <div className="mt-auto flex items-center justify-between text-xs text-muted-foreground">
                      <span>Edited {fmtDate(d.updatedAt)}</span>
                      <div className="flex">
                        <Button variant="ghost" size="sm" onClick={() => open(d)}>
                          Open
                        </Button>
                        {can("matters.delete") && (
                          <Button
                            variant="ghost"
                            size="icon-sm"
                            aria-label={`Delete ${d.title}`}
                            onClick={() => {
                              if (remove("drafts", d.id)) toast(`${d.title} deleted`, { action: { label: "Undo", onClick: () => upsert("drafts", d) } });
                            }}
                          >
                            <Trash2 />
                          </Button>
                        )}
                      </div>
                    </div>
                  </CardContent>
                </Card>
              </div>
            );
          })}
        </div>
      )}

      <Dialog open={picking} onOpenChange={setPicking}>
        <DialogContent className="sm:max-w-2xl">
          <DialogHeader>
            <DialogTitle>Choose a template</DialogTitle>
            <DialogDescription>
              Case, client and lawyer details are filled in for you. Created {fmtDate(todayISO())}.
            </DialogDescription>
          </DialogHeader>
          <div className="flex flex-wrap items-center gap-2">
            <span className="text-sm text-muted-foreground">Language</span>
            <DocLangToggle value={lang ?? db.firm.docLang} onChange={setLang} />
          </div>
          <SampleNotice />
          <div className="grid gap-2 sm:grid-cols-2">
            {templatesFor("case").map((t) => (
              <button
                type="button"
                key={t.id}
                onClick={() => createFrom(t.id)}
                className="flex cursor-pointer flex-col gap-1 rounded-lg border p-3 text-left transition-colors hover:border-primary/60 hover:bg-primary/5"
              >
                <span className="font-medium">{t.name}</span>
                {t.kh && <span className="font-khmer text-xs text-muted-foreground">{t.kh}</span>}
                <span className="text-sm text-muted-foreground">{t.description}</span>
              </button>
            ))}
          </div>
        </DialogContent>
      </Dialog>
    </div>
  );
}
