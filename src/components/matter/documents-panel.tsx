"use client";

import { useMemo, useRef, useState } from "react";
import { FileArchive, FileImage, FileText, FileUp, Eye, Search, Trash2, UploadCloud } from "lucide-react";
import { toast } from "sonner";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { EmptyState } from "@/components/common";
import { DOC_CATEGORIES } from "@/lib/constants";
import { fileSize, fmtDate, todayISO, uid } from "@/lib/format";
import { useDB } from "@/lib/store";
import type { DocFile, ParentType } from "@/lib/types";
import { cn } from "@/lib/utils";

function DocIcon({ mime, className }: { mime: string; className?: string }) {
  if (mime.startsWith("image/")) return <FileImage className={cn("text-chart-3", className)} />;
  if (mime.includes("zip")) return <FileArchive className={cn("text-chart-4", className)} />;
  return <FileText className={cn("text-primary", className)} />;
}

/** Upload area and list of documents for a case, contract or client. Files stay in this browser tab. */
export function DocumentsPanel({ parentType, parentId, defaultCategory = "Evidence" }: { parentType: ParentType; parentId: string; defaultCategory?: string }) {
  const { db, upsert, remove, staff, me, log, can } = useDB();
  const docs = useMemo(() => db.docs.filter((d) => d.parentType === parentType && d.parentId === parentId), [db.docs, parentId, parentType]);
  const [category, setCategory] = useState(defaultCategory);
  const [filter, setFilter] = useState("all");
  const [q, setQ] = useState("");
  const [drag, setDrag] = useState(false);
  const [preview, setPreview] = useState<DocFile | null>(null);
  const input = useRef<HTMLInputElement>(null);

  const add = (files: FileList | null) => {
    if (!files?.length) return;
    Array.from(files).forEach((f) => {
      const doc: DocFile = {
        id: uid("d"),
        parentType,
        parentId,
        name: f.name,
        size: f.size,
        mime: f.type || "application/octet-stream",
        url: URL.createObjectURL(f),
        category,
        uploadedAt: todayISO(),
        uploadedBy: me.id,
      };
      upsert("docs", doc);
    });
    log(`${files.length} document${files.length > 1 ? "s" : ""} uploaded`, "document", parentType === "client" ? "clients" : `${parentType}-${parentId}`);
    toast.success(`${files.length} file${files.length > 1 ? "s" : ""} added to ${category}`);
  };

  const shown = docs
    .filter((d) => filter === "all" || d.category === filter)
    .filter((d) => d.name.toLowerCase().includes(q.toLowerCase()))
    .sort((a, b) => b.uploadedAt.localeCompare(a.uploadedAt));
  const cats = Array.from(new Set(docs.map((d) => d.category)));

  return (
    <div className="grid gap-4">
      <div
        onDragOver={(e) => {
          e.preventDefault();
          setDrag(true);
        }}
        onDragLeave={() => setDrag(false)}
        onDrop={(e) => {
          e.preventDefault();
          setDrag(false);
          add(e.dataTransfer.files);
        }}
        className={cn(
          "flex flex-col items-center gap-3 rounded-lg border-2 border-dashed p-6 text-center transition-colors sm:flex-row sm:text-left",
          drag ? "border-primary bg-primary/5" : "border-input bg-muted/30"
        )}
      >
        <UploadCloud className="size-5 shrink-0 text-muted-foreground" />
        <div className="flex-1">
          <p className="font-medium">Drop files here or browse</p>
          <p className="text-sm text-muted-foreground">ID copies, land titles, evidence, court filings. PDF, images, Word.</p>
        </div>
        <div className="flex w-full flex-col gap-2 sm:w-auto sm:flex-row">
          <Select value={category} onValueChange={setCategory}>
            <SelectTrigger className="bg-background sm:w-40" aria-label="Category for new files">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              {DOC_CATEGORIES.map((c) => (
                <SelectItem key={c} value={c}>
                  {c}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
          <Button onClick={() => input.current?.click()}>
            <FileUp /> Upload
          </Button>
        </div>
        <input
          ref={input}
          type="file"
          multiple
          className="hidden"
          onChange={(e) => {
            add(e.target.files);
            e.target.value = "";
          }}
        />
      </div>

      {docs.length === 0 ? (
        <EmptyState icon={FileText} title="No documents yet" description="Uploaded files appear here, grouped by category." />
      ) : (
        <div className="rounded-lg border bg-card">
          <div className="flex flex-col gap-2 border-b p-3 sm:flex-row sm:items-center">
            <div className="relative flex-1">
              <Search className="absolute top-2.5 left-2.5 size-4 text-muted-foreground" />
              <Input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search documents" className="pl-8" />
            </div>
            <div className="flex flex-wrap gap-1">
              {["all", ...cats].map((c) => (
                <Button key={c} size="sm" variant={filter === c ? "secondary" : "ghost"} onClick={() => setFilter(c)}>
                  {c === "all" ? `All (${docs.length})` : c}
                </Button>
              ))}
            </div>
          </div>
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Name</TableHead>
                <TableHead>Category</TableHead>
                <TableHead className="hidden @3xl:table-cell">Size</TableHead>
                <TableHead className="hidden @3xl:table-cell">Uploaded</TableHead>
                <TableHead className="w-20" />
              </TableRow>
            </TableHeader>
            <TableBody>
              {shown.map((d) => (
                <TableRow key={d.id}>
                  <TableCell className="max-w-[260px]">
                    <button type="button" onClick={() => setPreview(d)} className="flex cursor-pointer items-center gap-2 text-left hover:underline">
                      <DocIcon mime={d.mime} className="size-4 shrink-0" />
                      <span className="truncate">{d.name}</span>
                    </button>
                  </TableCell>
                  <TableCell>
                    <Badge variant="secondary">{d.category}</Badge>
                  </TableCell>
                  <TableCell className="hidden text-muted-foreground @3xl:table-cell">{fileSize(d.size)}</TableCell>
                  <TableCell className="hidden text-muted-foreground @3xl:table-cell">
                    {fmtDate(d.uploadedAt)} · {staff(d.uploadedBy)?.name ?? "—"}
                  </TableCell>
                  <TableCell>
                    <div className="flex justify-end">
                      <Button variant="ghost" size="icon-sm" onClick={() => setPreview(d)} aria-label="Preview">
                        <Eye />
                      </Button>
                      {can("matters.delete") && (
                        <Button
                          variant="ghost"
                          size="icon-sm"
                          onClick={() => {
                            if (remove("docs", d.id)) toast(`${d.name} removed`, { action: { label: "Undo", onClick: () => upsert("docs", d) } });
                          }}
                          aria-label={`Delete ${d.name}`}
                        >
                          <Trash2 />
                        </Button>
                      )}
                    </div>
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </div>
      )}

      <Dialog open={!!preview} onOpenChange={(o) => !o && setPreview(null)}>
        <DialogContent className="sm:max-w-2xl">
          {preview && (
            <>
              <DialogHeader>
                <DialogTitle className="flex items-center gap-2 pr-6">
                  <DocIcon mime={preview.mime} className="size-5 shrink-0" />
                  <span className="truncate">{preview.name}</span>
                </DialogTitle>
                <DialogDescription>
                  {preview.category} · {fileSize(preview.size)} · uploaded {fmtDate(preview.uploadedAt)} by {staff(preview.uploadedBy)?.name ?? "—"}
                </DialogDescription>
              </DialogHeader>
              {preview.url && preview.mime.startsWith("image/") ? (
                // eslint-disable-next-line @next/next/no-img-element
                <img src={preview.url} alt={preview.name} className="max-h-[60vh] w-full rounded-lg border object-contain" />
              ) : (
                <div className="flex aspect-[4/3] flex-col items-center justify-center gap-3 rounded-lg border bg-muted/40 text-center">
                  <DocIcon mime={preview.mime} className="size-12" />
                  <p className="max-w-xs text-sm text-muted-foreground">
                    {preview.url
                      ? "A full viewer for this file type comes with the real app."
                      : "Sample file. In the real app the stored document opens here."}
                  </p>
                </div>
              )}
            </>
          )}
        </DialogContent>
      </Dialog>
    </div>
  );
}
