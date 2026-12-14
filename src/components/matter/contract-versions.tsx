"use client";

import { useMemo, useState } from "react";
import { diffArrays } from "diff";
import { ArrowRightLeft, ClipboardPaste, Eye, GitCompareArrows, History, RotateCcw, Save } from "lucide-react";
import { toast } from "sonner";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Switch } from "@/components/ui/switch";
import { Textarea } from "@/components/ui/textarea";
import { EmptyState, Field, Optional } from "@/components/common";
import { DocEditor } from "@/components/matter/doc-editor";
import { fmtDate, uid } from "@/lib/format";
import { useT } from "@/lib/i18n";
import { useDB } from "@/lib/store";
import type { Contract, ContractVersion } from "@/lib/types";

/* ---------- text helpers ---------- */

/** Plain text of a contract's HTML: paragraphs end with a blank line, <br> becomes a line break. */
export function htmlToText(html: string): string {
  const entities: Record<string, string> = { amp: "&", lt: "<", gt: ">", quot: '"', apos: "'", nbsp: " " };
  return html
    .replace(/<br\s*\/?>/gi, "\n")
    .replace(/<\/(p|h[1-6]|li|div|tr|blockquote|table|ul|ol)>/gi, "\n\n")
    .replace(/<\/t[dh]>/gi, "\t")
    .replace(/<[^>]+>/g, "")
    .replace(/&(#x[0-9a-f]+|#\d+|\w+);/gi, (m, e: string) =>
      e[0] === "#" ? String.fromCodePoint(e[1] === "x" || e[1] === "X" ? parseInt(e.slice(2), 16) : Number(e.slice(1))) : (entities[e.toLowerCase()] ?? m)
    )
    .replace(/[ \t]+\n/g, "\n")
    .replace(/\n{3,}/g, "\n\n")
    .trim();
}

/** Pasted plain text as simple HTML paragraphs. */
export function textToHtml(text: string): string {
  const esc = (s: string) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
  return text
    .replace(/\r\n?/g, "\n")
    .split(/\n\s*\n/)
    .map((p) => p.trim())
    .filter(Boolean)
    .map((p) => `<p>${esc(p).replace(/\n/g, "<br>")}</p>`)
    .join("");
}

const KH_LETTERS = /^[ក-៓ៗៜ៝]+$/;
// Line breaks, spaces, Khmer numbers, Khmer punctuation, runs of Khmer letters, Latin words and numbers, anything else one character at a time.
const TOKEN =
  /\n+|[^\S\n]+|[០-៩]+(?:[.,][០-៩]+)*|[។-៖៘-៛]|[ក-៓ៗៜ៝]+|\d+(?:[.,]\d+)*|[\p{Script=Latin}\d][\p{Script=Latin}\p{Mn}\d_'’]*|[^]/gu;

let khSegmenter: Intl.Segmenter | null | undefined;
/** Khmer is written without spaces between words: split a run into words where the browser knows how. */
function khmerWords(run: string): string[] {
  if (khSegmenter === undefined) {
    try {
      khSegmenter = typeof Intl !== "undefined" && "Segmenter" in Intl ? new Intl.Segmenter("km", { granularity: "word" }) : null;
    } catch {
      khSegmenter = null;
    }
  }
  if (!khSegmenter) return [run];
  return Array.from(khSegmenter.segment(run), (s) => s.segment);
}

/** A Khmer letter with its vowel signs and subscript consonants, so a diff never cuts a syllable apart. */
const CLUSTER = /[ក-ឳ](?:្[ក-ឳ]|[឴-៑៓៝])*|[^]/gu;

export function tokenize(text: string): string[] {
  const out: string[] = [];
  for (const tok of text.match(TOKEN) ?? []) {
    if (tok.length > 2 && KH_LETTERS.test(tok)) out.push(...khmerWords(tok));
    else out.push(tok);
  }
  return out;
}

export type DiffPart = { text: string; kind: "same" | "add" | "del" };

const isWord = (s: string) => /[\p{L}\p{N}]/u.test(s);
const hasKhmerLetters = (s: string) => /[\u1780-\u17B3]/.test(s);

/**
 * Word-level comparison of two texts. Khmer has no spaces between words, so Khmer runs are split
 * into words (or, where the browser can't, compared syllable by syllable when they mostly match),
 * which keeps a changed number inside a Khmer sentence a small change.
 */
export function compareTexts(a: string, b: string) {
  const changes = diffArrays(tokenize(a), tokenize(b));
  const parts: DiffPart[] = [];
  const push = (text: string, kind: DiffPart["kind"]) => {
    if (!text) return;
    const last = parts[parts.length - 1];
    if (last && last.kind === kind) last.text += text;
    else parts.push({ text, kind });
  };
  let added = 0;
  let removed = 0;
  for (let i = 0; i < changes.length; i++) {
    const c = changes[i];
    const next = changes[i + 1];
    if (c.removed && next?.added) {
      const x = c.value.join("");
      const y = next.value.join("");
      if (hasKhmerLetters(x) && hasKhmerLetters(y)) {
        const cx = x.match(CLUSTER) ?? [];
        const cy = y.match(CLUSTER) ?? [];
        const fine = diffArrays(cx, cy);
        const common = fine.filter((f) => !f.added && !f.removed).reduce((n, f) => n + f.value.length, 0);
        if (common / Math.max(cx.length, cy.length) >= 0.5) {
          for (const f of fine) {
            const text = f.value.join("");
            if (f.added) added += isWord(text) ? 1 : 0;
            if (f.removed) removed += isWord(text) ? 1 : 0;
            push(text, f.added ? "add" : f.removed ? "del" : "same");
          }
          i++;
          continue;
        }
      }
    }
    const text = c.value.join("");
    if (c.added) added += c.value.filter(isWord).length;
    if (c.removed) removed += c.value.filter(isWord).length;
    push(text, c.added ? "add" : c.removed ? "del" : "same");
  }
  // Places: runs of changes, counting changes split only by spaces as one place.
  let places = 0;
  let inPlace = false;
  for (const p of parts) {
    if (p.kind !== "same") {
      if (!inPlace) places++;
      inPlace = true;
    } else if (/\S/.test(p.text)) inPlace = false;
  }
  return { parts, added, removed, places };
}

/** Splits the compared text into paragraphs, so unchanged paragraphs can be folded away. */
function paragraphs(parts: DiffPart[]): DiffPart[][] {
  const out: DiffPart[][] = [[]];
  for (const p of parts) {
    const pieces = p.text.split(/(\n{2,})/);
    pieces.forEach((piece) => {
      if (/^\n{2,}$/.test(piece)) out.push([]);
      else if (piece) out[out.length - 1].push({ text: piece, kind: p.kind });
    });
  }
  return out.filter((para) => para.some((x) => x.text.trim()));
}

const SOURCES: NonNullable<ContractVersion["source"]>[] = ["Our draft", "Other side", "Client"];
const SOURCE_VARIANT: Record<NonNullable<ContractVersion["source"]>, "info" | "warning" | "secondary"> = {
  "Our draft": "info",
  "Other side": "warning",
  Client: "secondary",
};

function sameText(a?: string, b?: string) {
  return htmlToText(a ?? "") === htmlToText(b ?? "");
}

function nextN(c: Contract) {
  return (c.versions ?? []).reduce((m, v) => Math.max(m, v.n), 0) + 1;
}

/* ---------- save a version ---------- */

/**
 * Saves a round of the contract text as a new version. Used by the Versions tab (current text,
 * or text pasted from the other side) and by the contract editor's "Save as version".
 */
export function SaveVersionDialog({
  contract,
  html,
  open,
  onOpenChange,
  paste = false,
  extra,
  onSaved,
}: {
  contract: Contract;
  /** Text to save. Ignored when paste is true. */
  html?: string;
  open: boolean;
  onOpenChange: (v: boolean) => void;
  /** Ask for the text: the other side's version pasted in. */
  paste?: boolean;
  /** Other changes to save with it, e.g. the editor's unsaved text. */
  extra?: Partial<Contract>;
  onSaved?: (v: ContractVersion) => void;
}) {
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className={paste ? "sm:max-w-2xl" : "sm:max-w-md"}>
        {open && <SaveVersionForm contract={contract} html={html} paste={paste} extra={extra} onDone={() => onOpenChange(false)} onSaved={onSaved} />}
      </DialogContent>
    </Dialog>
  );
}

function SaveVersionForm({
  contract,
  html,
  paste,
  extra,
  onDone,
  onSaved,
}: {
  contract: Contract;
  html?: string;
  paste: boolean;
  extra?: Partial<Contract>;
  onDone: () => void;
  onSaved?: (v: ContractVersion) => void;
}) {
  const { patch, log, me } = useDB();
  const t = useT();
  const [source, setSource] = useState<NonNullable<ContractVersion["source"]>>(paste ? "Other side" : "Our draft");
  const [note, setNote] = useState("");
  const [text, setText] = useState("");
  const n = nextN(contract);
  const versions = contract.versions ?? [];
  const latest = versions.reduce<ContractVersion | undefined>((m, v) => (!m || v.n > m.n ? v : m), undefined);
  const value = paste ? textToHtml(text) : (html ?? "");
  const empty = !htmlToText(value);
  const same = !empty && !!latest && sameText(value, latest.html);

  const save = () => {
    if (empty) return toast.error(paste ? t("Paste the text of their version") : t("The contract has no text yet"));
    if (same) return toast.error(t("This text is the same as version {n}", { n: latest!.n }));
    const v: ContractVersion = { id: uid("kv"), n, at: new Date().toISOString(), by: me.id, html: value, note: note.trim() || undefined, source };
    if (!patch("contracts", contract.id, { ...extra, versions: [...versions, v] })) return;
    log(`Version ${n} of ${contract.ref} saved (${source.toLowerCase()})`, "contract", `contract-${contract.id}`);
    toast.success(t("Saved as version {n}", { n }));
    onDone();
    onSaved?.(v);
  };

  return (
    <form
      className="grid gap-4"
      onSubmit={(e) => {
        e.preventDefault();
        save();
      }}
    >
      <DialogHeader>
        <DialogTitle>{paste ? t("Add the other side's version") : t("Save the text as version {n}", { n })}</DialogTitle>
        <DialogDescription>
          {paste
            ? t("Paste the text they sent back. It is saved as version {n} so you can compare it with yours.", { n })
            : t("Keeps a copy of the contract text as it is now, so you can compare later rounds with it.")}
        </DialogDescription>
      </DialogHeader>
      <div className="grid gap-4 sm:grid-cols-2">
        <Field label={t("Where this version came from")}>
          <Select value={source} onValueChange={(v) => setSource(v as typeof source)}>
            <SelectTrigger>
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              {SOURCES.map((s) => (
                <SelectItem key={s} value={s}>
                  {t(s)}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </Field>
        <Field label={<>{t("Note")} <Optional /></>} htmlFor="kv-note">
          <Input id="kv-note" value={note} onChange={(e) => setNote(e.target.value)} placeholder={t("e.g. Sent to the lessor's lawyer")} />
        </Field>
      </div>
      {paste && (
        <Field label={t("Their text")} htmlFor="kv-text" hint={t("Copy the text from their Word file or email and paste it here. Blank lines start a new paragraph.")}>
          <Textarea id="kv-text" rows={12} value={text} onChange={(e) => setText(e.target.value)} className="max-h-[50vh] font-khmer" />
        </Field>
      )}
      {same && <p className="text-sm text-muted-foreground">{t("This text is the same as version {n}", { n: latest!.n })}</p>}
      <DialogFooter>
        <Button type="button" variant="outline" onClick={onDone}>
          {t("Cancel")}
        </Button>
        <Button type="submit" disabled={empty || same}>
          <Save /> {t("Save version {n}", { n })}
        </Button>
      </DialogFooter>
    </form>
  );
}

/* ---------- compare ---------- */

const CURRENT = "current";

function DiffView({ parts, onlyChanges }: { parts: DiffPart[]; onlyChanges: boolean }) {
  const t = useT();
  const paras = paragraphs(parts);
  const blocks: ({ kind: "para"; parts: DiffPart[] } | { kind: "skip"; n: number })[] = [];
  for (const para of paras) {
    const changed = para.some((p) => p.kind !== "same");
    if (onlyChanges && !changed) {
      const last = blocks[blocks.length - 1];
      if (last?.kind === "skip") last.n++;
      else blocks.push({ kind: "skip", n: 1 });
    } else blocks.push({ kind: "para", parts: para });
  }
  return (
    <div className="grid gap-3 text-sm leading-relaxed">
      {blocks.map((b, i) =>
        b.kind === "skip" ? (
          <p key={i} className="text-xs text-muted-foreground">
            {b.n === 1 ? t("1 unchanged paragraph") : t("{n} unchanged paragraphs", { n: b.n })}
          </p>
        ) : (
          <p key={i} className="whitespace-pre-wrap break-words">
            {b.parts.map((p, j) =>
              p.kind === "same" ? (
                <span key={j}>{p.text}</span>
              ) : p.kind === "del" ? (
                <del key={j} className="rounded-sm bg-destructive/10 text-destructive decoration-destructive/70">
                  {p.text}
                </del>
              ) : (
                <ins key={j} className="rounded-sm bg-success/15 text-success underline decoration-success/70 underline-offset-2">
                  {p.text}
                </ins>
              )
            )}
          </p>
        )
      )}
    </div>
  );
}

function summary(t: ReturnType<typeof useT>, r: { added: number; removed: number; places: number }) {
  if (!r.places) return t("No differences");
  const added = r.added === 1 ? t("1 word added") : t("{n} words added", { n: r.added });
  const removed = t("{n} removed", { n: r.removed });
  const places = r.places === 1 ? t("in 1 place") : t("in {n} places", { n: r.places });
  return t("{added}, {removed} {places}", { added, removed, places });
}

/* ---------- the Versions tab ---------- */

export function ContractVersions({ contractId }: { contractId: string }) {
  const { contract, can, staff, patch, log, me } = useDB();
  const t = useT();
  const k = contract(contractId);
  const [saving, setSaving] = useState<"current" | "paste" | null>(null);
  const [pair, setPair] = useState<{ from: string; to: string } | null>(null);
  const [onlyChanges, setOnlyChanges] = useState(false);
  const [viewing, setViewing] = useState<ContractVersion | null>(null);
  const [restoring, setRestoring] = useState<ContractVersion | null>(null);

  const versions = useMemo(() => [...(k?.versions ?? [])].sort((a, b) => b.n - a.n), [k?.versions]);
  const body = k?.body ?? "";
  const hasBody = !!htmlToText(body);
  const latest = versions[0];
  const bodyChanged = hasBody && (!latest || !sameText(body, latest.html));

  const exists = (id: string) => (id === CURRENT ? hasBody : versions.some((v) => v.id === id));
  const defaults = bodyChanged && latest ? { from: latest.id, to: CURRENT } : versions.length >= 2 ? { from: versions[1].id, to: versions[0].id } : null;
  const shown = pair && exists(pair.from) && exists(pair.to) ? pair : defaults;
  const htmlOf = (id: string) => (id === CURRENT ? body : (versions.find((v) => v.id === id)?.html ?? ""));
  const fromHtml = shown ? htmlOf(shown.from) : "";
  const toHtml = shown ? htmlOf(shown.to) : "";
  const result = useMemo(() => compareTexts(htmlToText(fromHtml), htmlToText(toHtml)), [fromHtml, toHtml]);

  if (!k) return null;
  const canEdit = can("matters.edit");
  const label = (id: string) => {
    if (id === CURRENT) return t("Current text");
    const v = versions.find((x) => x.id === id);
    return v ? t("Version {n}", { n: v.n }) : "";
  };

  const restore = (v: ContractVersion) => {
    const list = k.versions ?? [];
    const keep = hasBody && !list.some((x) => sameText(x.html, body));
    const n = nextN(k);
    const saved: ContractVersion | undefined = keep
      ? { id: uid("kv"), n, at: new Date().toISOString(), by: me.id, html: body, source: "Our draft", note: t("Text before version {n} was restored", { n: v.n }) }
      : undefined;
    if (!patch("contracts", k.id, { body: v.html, versions: saved ? [...list, saved] : list })) return;
    log(`Version ${v.n} of ${k.ref} restored as the contract text`, "contract", `contract-${k.id}`);
    toast.success(t("Version {n} is now the contract text", { n: v.n }), {
      description: saved ? t("The text it replaced was saved as version {n}.", { n }) : undefined,
    });
    setRestoring(null);
    setPair(null);
  };

  const options = [...(hasBody ? [{ id: CURRENT, text: t("Current text") }] : []), ...versions.map((v) => ({ id: v.id, text: `${t("Version {n}", { n: v.n })} · ${fmtDate(v.at)}${v.source ? ` · ${t(v.source)}` : ""}` }))];

  return (
    <div className="grid gap-4">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <p className="max-w-xl text-sm text-muted-foreground">{t("Save each round of the contract text and see what changed between them.")}</p>
        {canEdit && (
          <div className="flex flex-wrap gap-2">
            <Button variant="outline" onClick={() => setSaving("paste")}>
              <ClipboardPaste /> {t("Add the other side's version")}
            </Button>
            <Button onClick={() => setSaving("current")} disabled={!hasBody} title={hasBody ? undefined : t("Write or fill the contract text first")}>
              <Save /> {t("Save current text as a version")}
            </Button>
          </div>
        )}
      </div>

      {versions.length === 0 ? (
        <EmptyState
          icon={History}
          title={t("No versions saved yet")}
          description={t("Save the contract text before you send it, and add the other side's text when it comes back. Then compare the two.")}
        />
      ) : (
        <div className="grid gap-4 lg:grid-cols-[minmax(0,1fr)_340px] lg:items-start">
          <Card className="min-w-0 gap-3">
            <CardHeader className="gap-3">
              <CardTitle className="flex items-center gap-2 text-base">
                <GitCompareArrows className="size-4 text-muted-foreground" /> {t("Compare")}
              </CardTitle>
              {shown ? (
                <div className="grid gap-2 sm:grid-cols-[minmax(0,1fr)_auto_minmax(0,1fr)] sm:items-end">
                  <Field label={t("From")}>
                    <Select value={shown.from} onValueChange={(v) => setPair({ ...shown, from: v })}>
                      <SelectTrigger className="w-full">
                        <SelectValue />
                      </SelectTrigger>
                      <SelectContent>
                        {options.map((o) => (
                          <SelectItem key={o.id} value={o.id} disabled={o.id === shown.to}>
                            {o.text}
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  </Field>
                  <Button variant="ghost" size="icon" className="justify-self-start sm:mb-0.5" onClick={() => setPair({ from: shown.to, to: shown.from })} aria-label={t("Swap the two texts")}>
                    <ArrowRightLeft />
                  </Button>
                  <Field label={t("To")}>
                    <Select value={shown.to} onValueChange={(v) => setPair({ ...shown, to: v })}>
                      <SelectTrigger className="w-full">
                        <SelectValue />
                      </SelectTrigger>
                      <SelectContent>
                        {options.map((o) => (
                          <SelectItem key={o.id} value={o.id} disabled={o.id === shown.from}>
                            {o.text}
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  </Field>
                </div>
              ) : (
                <p className="text-sm text-muted-foreground">{t("Save another version to compare it with this one.")}</p>
              )}
            </CardHeader>
            {shown && result && (
              <CardContent className="grid gap-3">
                <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-2 border-y py-2">
                  <p className="text-sm font-medium tabular-nums">{summary(t, result)}</p>
                  <div className="flex flex-wrap items-center gap-3 text-xs text-muted-foreground">
                    <span className="flex items-center gap-1.5">
                      <del className="rounded-sm bg-destructive/10 px-1 text-destructive">{t("removed")}</del>
                      <ins className="rounded-sm bg-success/15 px-1 text-success underline">{t("added")}</ins>
                    </span>
                    <span className="flex items-center gap-2">
                      <Switch id="kv-only" checked={onlyChanges} onCheckedChange={setOnlyChanges} />
                      <Label htmlFor="kv-only" className="text-xs font-normal whitespace-normal">
                        {t("Only changed paragraphs")}
                      </Label>
                    </span>
                  </div>
                </div>
                <p className="sr-only">
                  {t("Comparing {from} with {to}", { from: label(shown.from), to: label(shown.to) })}
                </p>
                {result.places ? (
                  <DiffView parts={result.parts} onlyChanges={onlyChanges} />
                ) : (
                  <p className="text-sm text-muted-foreground">{t("The two texts are the same.")}</p>
                )}
              </CardContent>
            )}
          </Card>

          <Card className="gap-0 py-0">
            <CardHeader className="border-b py-3">
              <CardTitle className="text-base">{t("Saved versions")}</CardTitle>
            </CardHeader>
            <ul className="divide-y">
              {versions.map((v, i) => {
                const prev = versions[i + 1];
                const who = staff(v.by)?.name;
                const isCurrent = hasBody && sameText(v.html, body);
                return (
                  <li key={v.id} className="grid gap-1.5 px-4 py-3">
                    <div className="flex flex-wrap items-center gap-1.5">
                      <span className="font-medium">{t("Version {n}", { n: v.n })}</span>
                      {v.source && <Badge variant={SOURCE_VARIANT[v.source]}>{t(v.source)}</Badge>}
                      {isCurrent && <Badge variant="outline">{t("Same as current text")}</Badge>}
                    </div>
                    <p className="text-xs text-muted-foreground tabular-nums">
                      {fmtDate(v.at, "d MMM yyyy, HH:mm")}
                      {who ? ` · ${who}` : ""}
                    </p>
                    {v.note && <p className="text-sm">{v.note}</p>}
                    <div className="-ml-2 flex flex-wrap gap-1">
                      {(prev || (hasBody && !isCurrent)) && (
                        <Button
                          size="sm"
                          variant="ghost"
                          onClick={() => setPair(prev ? { from: prev.id, to: v.id } : { from: v.id, to: CURRENT })}
                        >
                          <GitCompareArrows /> {prev ? t("Compare with version {n}", { n: prev.n }) : t("Compare with current text")}
                        </Button>
                      )}
                      <Button size="sm" variant="ghost" onClick={() => setViewing(v)}>
                        <Eye /> {t("Read")}
                      </Button>
                      {canEdit && !isCurrent && (
                        <Button size="sm" variant="ghost" onClick={() => setRestoring(v)}>
                          <RotateCcw /> {t("Restore")}
                        </Button>
                      )}
                    </div>
                  </li>
                );
              })}
            </ul>
          </Card>
        </div>
      )}

      <SaveVersionDialog
        contract={k}
        html={body}
        paste={saving === "paste"}
        open={!!saving}
        onOpenChange={(o) => !o && setSaving(null)}
        onSaved={(v) => setPair(latest ? { from: latest.id, to: v.id } : null)}
      />

      <Dialog open={!!viewing} onOpenChange={(o) => !o && setViewing(null)}>
        <DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-3xl">
          {viewing && (
            <>
              <DialogHeader>
                <DialogTitle>{t("Version {n}", { n: viewing.n })}</DialogTitle>
                <DialogDescription>
                  {[fmtDate(viewing.at, "d MMM yyyy, HH:mm"), viewing.source && t(viewing.source), staff(viewing.by)?.name, viewing.note].filter(Boolean).join(" · ")}
                </DialogDescription>
              </DialogHeader>
              <DocEditor html={viewing.html} editable={false} />
            </>
          )}
        </DialogContent>
      </Dialog>

      <Dialog open={!!restoring} onOpenChange={(o) => !o && setRestoring(null)}>
        <DialogContent className="sm:max-w-md">
          {restoring && (
            <>
              <DialogHeader>
                <DialogTitle>{t("Restore version {n}?", { n: restoring.n })}</DialogTitle>
                <DialogDescription>
                  {hasBody && !(k.versions ?? []).some((x) => sameText(x.html, body))
                    ? t("The contract text goes back to version {n}. The current text is saved as version {m} first, so nothing is lost.", { n: restoring.n, m: nextN(k) })
                    : t("The contract text goes back to version {n}. The current text is already saved as a version.", { n: restoring.n })}
                </DialogDescription>
              </DialogHeader>
              <DialogFooter>
                <Button variant="outline" onClick={() => setRestoring(null)}>
                  {t("Cancel")}
                </Button>
                <Button onClick={() => restore(restoring)}>
                  <RotateCcw /> {t("Restore version {n}", { n: restoring.n })}
                </Button>
              </DialogFooter>
            </>
          )}
        </DialogContent>
      </Dialog>
    </div>
  );
}
