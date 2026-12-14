"use client";

import { useState } from "react";
import { Copy, Eye, Pencil, RefreshCw, Save } from "lucide-react";
import { toast } from "sonner";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { SampleNotice } from "@/components/common";
import { DocEditor } from "@/components/matter/doc-editor";
import { useDB } from "@/lib/store";
import { fillTemplate, templatesFor, TEMPLATES } from "@/lib/templates";
import type { Contract } from "@/lib/types";

/** Contract text: pick a template, fill it from the parties, then edit. */
export function ContractEditor({ contract }: { contract: Contract }) {
  const { db, patch, log } = useDB();
  const options = templatesFor("contract", contract.type);
  const all = TEMPLATES.filter((t) => t.scope === "contract");
  const [templateId, setTemplateId] = useState(contract.templateId ?? options[0]?.id ?? all[0]?.id);
  const [html, setHtml] = useState(contract.body ?? "");
  const [editing, setEditing] = useState(!contract.body);
  const [dirty, setDirty] = useState(false);

  const fill = (id = templateId) => {
    const t = TEMPLATES.find((x) => x.id === id);
    if (!t) return;
    const next = fillTemplate(t.html, { firm: db.firm, contract, client: db.clients.find((c) => c.id === contract.clientId) });
    setHtml(next);
    setDirty(true);
    setEditing(true);
  };

  const save = () => {
    patch("contracts", contract.id, { body: html, templateId });
    log(`Contract text of ${contract.ref} saved`, "contract", `contract-${contract.id}`);
    setDirty(false);
    toast.success("Contract text saved");
  };

  const blanks = (html.match(/<mark>/g) ?? []).length;

  return (
    <div className="grid gap-3">
      <SampleNotice />
      <div className="flex flex-col gap-2 rounded-xl border bg-card p-3 lg:flex-row lg:items-center">
        <div className="flex flex-1 flex-wrap items-center gap-2">
          <Select
            value={templateId}
            onValueChange={(v) => {
              setTemplateId(v);
              fill(v);
              toast(`Loaded "${TEMPLATES.find((t) => t.id === v)?.name}" with the parties filled in`);
            }}
          >
            <SelectTrigger className="w-full sm:w-64" aria-label="Template">
              <SelectValue placeholder="Choose a template" />
            </SelectTrigger>
            <SelectContent>
              {all.map((t) => (
                <SelectItem key={t.id} value={t.id}>
                  {t.name} {t.contractType === contract.type ? "· suggested" : ""}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
          <Button
            variant="outline"
            onClick={() => {
              fill();
              toast.success("Refilled from the latest parties and contract details");
            }}
          >
            <RefreshCw /> Refill from parties
          </Button>
          {blanks > 0 ? (
            <Badge variant="warning">{blanks} blanks to fill</Badge>
          ) : (
            html && <Badge variant="success">No blanks left</Badge>
          )}
          {dirty && <Badge variant="outline">Unsaved changes</Badge>}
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
            onClick={async () => {
              const text = new DOMParser().parseFromString(html, "text/html").body.innerText;
              try {
                await navigator.clipboard.writeText(text);
                toast.success("Contract text copied");
              } catch {
                toast.error("Copy is blocked in this window");
              }
            }}
          >
            <Copy /> Copy text
          </Button>
          <Button onClick={save} disabled={!dirty}>
            <Save /> Save
          </Button>
        </div>
      </div>
      {html ? (
        <DocEditor
          html={html}
          editable={editing}
          onChange={(h) => {
            setHtml(h);
            setDirty(true);
          }}
        />
      ) : (
        <div className="rounded-xl border border-dashed p-10 text-center text-sm text-muted-foreground">
          No text yet.{" "}
          <button type="button" className="cursor-pointer text-primary underline" onClick={() => fill()}>
            Fill the suggested template
          </button>
        </div>
      )}
    </div>
  );
}
