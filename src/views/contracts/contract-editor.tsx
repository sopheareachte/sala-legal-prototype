"use client";

import { useRef, useState } from "react";
import { Copy, Eye, History, Pencil, RefreshCw, Save } from "lucide-react";
import { toast } from "sonner";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { SampleNotice } from "@/components/common";
import { DocEditor, type DocEditorApi } from "@/components/matter/doc-editor";
import { LawPanelButton, LawPanelLayout, useLawPanel } from "@/components/law-panel";
import { SaveVersionDialog } from "@/components/matter/contract-versions";
import { useT } from "@/lib/i18n";
import { useDB } from "@/lib/store";
import { fillTemplate, templateHtml, templatesFor, TEMPLATES } from "@/lib/templates";
import type { Contract, DocLang } from "@/lib/types";
import { DOC_LANG_NAME, DocLangToggle } from "@/components/lang-toggle";

/** Contract text: pick a template, fill it from the parties, then edit. */
export function ContractEditor({ contract }: { contract: Contract }) {
  const { db, patch, log, can } = useDB();
  const t = useT();
  const [versioning, setVersioning] = useState(false);
  const options = templatesFor("contract", contract.type);
  const all = TEMPLATES.filter((t) => t.scope === "contract");
  const [templateId, setTemplateId] = useState(contract.templateId ?? options[0]?.id ?? all[0]?.id);
  const [html, setHtml] = useState(contract.body ?? "");
  const [editing, setEditing] = useState(!contract.body);
  const [dirty, setDirty] = useState(false);
  const [lang, setLang] = useState<DocLang>(contract.lang ?? db.firm.docLang);
  const canEdit = can("matters.edit");
  // Law library beside the text while editing.
  const lawPanel = useLawPanel();
  const editorApi = useRef<DocEditorApi | null>(null);

  const fill = (id = templateId, l = lang) => {
    const tpl = TEMPLATES.find((x) => x.id === id);
    if (!tpl) return;
    const next = fillTemplate(templateHtml(tpl, l), {
      firm: db.firm,
      contract,
      client: db.clients.find((c) => c.id === contract.clientId),
      lawyer: db.staff.find((s) => s.id === contract.lawyerIds[0]),
    });
    setHtml(next);
    setDirty(true);
    setEditing(true);
  };

  const save = () => {
    if (!patch("contracts", contract.id, { body: html, templateId, lang })) return;
    log(`Contract text of ${contract.ref} saved`, "contract", `contract-${contract.id}`);
    setDirty(false);
    toast.success(t("Contract text saved"));
  };

  const blanks = (html.match(/<mark>/g) ?? []).length;

  return (
    <div className="grid gap-3">
      <SampleNotice />
      <div className="flex flex-col gap-2 rounded-lg border bg-card p-3 lg:flex-row lg:items-center">
        <div className="flex flex-1 flex-wrap items-center gap-2">
          <Select
            value={templateId}
            onValueChange={(v) => {
              setTemplateId(v);
              fill(v);
              toast(t("Loaded \"{name}\" with the parties filled in", { name: TEMPLATES.find((x) => x.id === v)?.name ?? "" }));
            }}
          >
            <SelectTrigger className="w-full sm:w-64" aria-label={t("Template")}>
              <SelectValue placeholder={t("Choose a template")} />
            </SelectTrigger>
            <SelectContent>
              {all.map((x) => (
                <SelectItem key={x.id} value={x.id}>
                  {x.name} {x.contractType === contract.type ? `· ${t("suggested")}` : ""}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
          <DocLangToggle
            value={lang}
            onChange={(v) => {
              if (v === lang) return;
              const name = t(DOC_LANG_NAME[v]).toLowerCase();
              if (html && !window.confirm(t("Switch the contract text to {lang}? The text is refilled from the template, so edits to the wording are replaced.", { lang: name }))) return;
              setLang(v);
              fill(templateId, v);
              toast(t("Contract text is now {lang}", { lang: name }));
            }}
          />
          <Button
            variant="outline"
            disabled={!canEdit}
            onClick={() => {
              fill();
              toast.success(t("Refilled from the latest parties and contract details"));
            }}
          >
            <RefreshCw /> {t("Refill from parties")}
          </Button>
          {blanks > 0 ? (
            <Badge variant="warning">{blanks === 1 ? t("1 blank to fill") : t("{n} blanks to fill", { n: blanks })}</Badge>
          ) : (
            html && <Badge variant="success">{t("No blanks left")}</Badge>
          )}
          {dirty && <Badge variant="outline">{t("Unsaved changes")}</Badge>}
        </div>
        <div className="flex flex-wrap gap-2">
          {editing && html && <LawPanelButton state={lawPanel} />}
          <Button variant={editing ? "secondary" : "outline"} onClick={() => setEditing(!editing)}>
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
            onClick={async () => {
              const text = new DOMParser().parseFromString(html, "text/html").body.innerText;
              try {
                await navigator.clipboard.writeText(text);
                toast.success(t("Contract text copied"));
              } catch {
                toast.error(t("Copy is blocked in this window"));
              }
            }}
          >
            <Copy /> {t("Copy text")}
          </Button>
          {canEdit && (
            <Button variant="outline" onClick={() => setVersioning(true)} disabled={!html}>
              <History /> {t("Save as version")}
            </Button>
          )}
          <Button onClick={save} disabled={!dirty}>
            <Save /> {t("Save")}
          </Button>
        </div>
      </div>
      {html ? (
        <LawPanelLayout
          state={lawPanel}
          enabled={editing}
          parentType="contract"
          parentId={contract.id}
          lang={lang}
          onInsert={(h) => editorApi.current?.insertHTML(h) ?? false}
        >
          <DocEditor
            html={html}
            editable={editing}
            onReady={(api) => {
              editorApi.current = api;
            }}
            onChange={(h) => {
              setHtml(h);
              setDirty(true);
            }}
          />
        </LawPanelLayout>
      ) : (
        <div className="rounded-lg border border-dashed p-10 text-center text-sm text-muted-foreground">
          {t("No text yet.")}{" "}
          <button type="button" className="cursor-pointer text-primary underline" onClick={() => fill()}>
            {t("Fill the suggested template")}
          </button>
        </div>
      )}
      <SaveVersionDialog
        contract={contract}
        html={html}
        open={versioning}
        onOpenChange={setVersioning}
        // Unsaved edits are saved as the contract text too, so the version and the text match.
        extra={dirty ? { body: html, templateId, lang } : undefined}
        onSaved={() => setDirty(false)}
      />
    </div>
  );
}
