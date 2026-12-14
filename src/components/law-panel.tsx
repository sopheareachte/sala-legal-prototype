"use client";

// The law library beside the document editors, and small pieces the library pages share
// (sample notice, reading-language toggle, article text, search highlights).

import { useEffect, useMemo, useState } from "react";
import { ArrowLeft, Check, ExternalLink, Landmark, Link2, Quote, Search, TextCursorInput, X } from "lucide-react";
import { toast } from "sonner";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Sheet, SheetContent, SheetDescription, SheetTitle } from "@/components/ui/sheet";
import { useLang, useT } from "@/lib/i18n";
import {
  articleHeading,
  articleNo,
  articleQuoteHTML,
  articleText,
  citation,
  citationHTML,
  docCitation,
  hasNumber,
  highlightParts,
  lawHref,
  lawName,
  lawTitle,
  lawYear,
  searchLaws,
  snippet,
} from "@/lib/laws";
import { useDB } from "@/lib/store";
import { uid } from "@/lib/format";
import type { DocLang, LawArticle, LawRef, LawText } from "@/lib/types";
import { cn } from "@/lib/utils";

/* ---------- shared pieces ---------- */

/** Shown wherever a sample law is shown. */
export function SampleLawNotice({ className, many = false }: { className?: string; many?: boolean }) {
  const t = useT();
  return (
    <p className={cn("rounded-md bg-warning/15 px-3 py-2 text-xs leading-relaxed text-warning-foreground", className)}>
      {many
        ? t("Entries marked Sample are summaries written for this prototype. Check the official text in the Royal Gazette before relying on them.")
        : t("Sample entry: summaries written for this prototype. Check the official text in the Royal Gazette before relying on it.")}
    </p>
  );
}

export type ReadLang = "km" | "en" | "both";
const READ_KEY = "sala-law-read";

/** Which language(s) the article text is shown in; remembered on this browser. */
export function useReadLang(): [ReadLang, (v: ReadLang) => void] {
  const [v, setV] = useState<ReadLang>(() => {
    if (typeof window === "undefined") return "both";
    try {
      const s = window.localStorage.getItem(READ_KEY);
      return s === "km" || s === "en" || s === "both" ? s : "both";
    } catch {
      return "both";
    }
  });
  const set = (x: ReadLang) => {
    setV(x);
    try {
      window.localStorage.setItem(READ_KEY, x);
    } catch {
      /* ignore */
    }
  };
  return [v, set];
}

export function ReadLangToggle({ value, onChange, className }: { value: ReadLang; onChange: (v: ReadLang) => void; className?: string }) {
  const t = useT();
  const options: { value: ReadLang; label: React.ReactNode; title: string }[] = [
    { value: "km", label: <span className="font-khmer">ខ្មែរ</span>, title: "Khmer" },
    { value: "en", label: "English", title: "English" },
    { value: "both", label: t("Both"), title: "Khmer and English side by side" },
  ];
  return (
    <div role="radiogroup" aria-label={t("Text language")} className={cn("inline-flex shrink-0 rounded-lg border bg-muted p-0.5 text-sm", className)}>
      {options.map((o) => (
        <button
          key={o.value}
          type="button"
          role="radio"
          aria-checked={value === o.value}
          title={t(o.title)}
          onClick={() => onChange(o.value)}
          className={cn(
            "cursor-pointer rounded-md px-2.5 py-1 whitespace-nowrap",
            value === o.value ? "bg-background font-medium shadow-sm" : "text-muted-foreground hover:text-foreground"
          )}
        >
          {o.label}
        </button>
      ))}
    </div>
  );
}

/** Text with the search terms marked. */
export function Highlight({ text, terms, className }: { text: string; terms: string[]; className?: string }) {
  const parts = highlightParts(text, terms);
  return (
    <span className={className}>
      {parts.map((p, i) =>
        p.hit ? (
          <mark key={i} className="rounded-sm bg-primary/15 px-0.5 text-foreground">
            {p.text}
          </mark>
        ) : (
          <span key={i}>{p.text}</span>
        )
      )}
    </span>
  );
}

/** An article's Khmer and English text: side by side on wide screens when both are shown, stacked on phones. */
export function ArticleTexts({ article, read, compact = false }: { article: LawArticle; read: ReadLang; compact?: boolean }) {
  const t = useT();
  const kh = article.textKh?.trim();
  const en = article.textEn?.trim();
  const showKh = read !== "en" && !!kh;
  const showEn = read !== "km" && !!en;
  const missing = (read === "km" && !kh) || (read === "en" && !en);
  const both = showKh && showEn;
  const kmBlock = showKh && (
    <div lang="km" className="min-w-0">
      {both && <p className="mb-1 text-xs text-muted-foreground">{t("Khmer")}</p>}
      <p className="font-khmer text-[15px] leading-8 whitespace-pre-line">{kh}</p>
    </div>
  );
  const enBlock = showEn && (
    <div lang="en" className="min-w-0">
      {both && <p className="mb-1 text-xs text-muted-foreground">{t("English")}</p>}
      <p className="text-[15px] leading-7 whitespace-pre-line">{en}</p>
    </div>
  );
  return (
    <div className="grid gap-3">
      {missing && (
        <p className="text-xs text-muted-foreground">
          {read === "km" ? t("No Khmer text yet. Showing the English text.") : t("No English text yet. Showing the Khmer text.")}
        </p>
      )}
      {missing ? (
        <p className={cn("text-[15px] whitespace-pre-line", kh ? "font-khmer leading-8" : "leading-7")}>{kh || en}</p>
      ) : (
        <div className={cn("grid gap-4", both && !compact && "md:grid-cols-2 md:gap-8")}>
          {kmBlock}
          {enBlock}
        </div>
      )}
      {!kh && !en && <p className="text-sm text-muted-foreground">{t("No text yet.")}</p>}
    </div>
  );
}

/* ---------- linking laws to matters ---------- */

export function useMatterLinks(parentType: "case" | "contract", parentId: string) {
  const t = useT();
  const { db, can, patch, me } = useDB();
  const matter = parentType === "case" ? db.cases.find((c) => c.id === parentId) : db.contracts.find((c) => c.id === parentId);
  const refs: LawRef[] = matter?.lawRefs ?? [];
  const canLink = !!matter && can("matters.edit");
  const collection = parentType === "case" ? "cases" : "contracts";
  const isLinked = (lawId: string, articleId?: string) => refs.some((r) => r.lawId === lawId && (r.articleId ?? "") === (articleId ?? ""));
  const link = (lawId: string, articleId?: string, note?: string) => {
    if (!matter) return false;
    if (isLinked(lawId, articleId)) {
      toast(t("Already linked to {ref}", { ref: matter.ref }));
      return false;
    }
    const ref: LawRef = { id: uid("lr"), lawId, articleId, note: note?.trim() || undefined, by: me?.id, at: new Date().toISOString() };
    if (!patch(collection, parentId, { lawRefs: [...refs, ref] })) return false;
    toast.success(t("Linked to {ref}", { ref: matter.ref }));
    return true;
  };
  const unlink = (refId: string) => {
    if (!matter) return;
    const old = refs;
    if (patch(collection, parentId, { lawRefs: refs.filter((r) => r.id !== refId) }))
      toast(t("Link removed from {ref}", { ref: matter.ref }), { action: { label: t("Undo"), onClick: () => patch(collection, parentId, { lawRefs: old }) } });
  };
  return { matter, refs, canLink, isLinked, link, unlink };
}

/* ---------- the side panel ---------- */

function PanelSection({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <section className="py-2">
      <h3 className="px-3 pb-1 text-xs font-medium text-muted-foreground">{title}</h3>
      {children}
    </section>
  );
}

type Nav = { kind: "home" } | { kind: "law"; lawId: string } | { kind: "article"; lawId: string; articleId: string };

/**
 * The law library next to a document: search, read an article, insert its citation at the cursor and
 * link it to the case or contract. `lang` is the document's language, used for inserted citations.
 */
export function LawPanel({
  parentType,
  parentId,
  onInsert,
  onClose,
  lang: docLang = "km",
  inSheet = false,
  className,
}: {
  parentType: "case" | "contract";
  parentId: string;
  /** Inserts HTML into the document; returns where it went ("cursor" or "end"), or false when it couldn't. */
  onInsert?: (html: string) => "cursor" | "end" | false | void;
  onClose?: () => void;
  lang?: DocLang;
  inSheet?: boolean;
  className?: string;
}) {
  const t = useT();
  const { lang } = useLang();
  const { db } = useDB();
  const { matter, refs, canLink, isLinked, link, unlink } = useMatterLinks(parentType, parentId);
  const [q, setQ] = useState("");
  const [nav, setNav] = useState<Nav>({ kind: "home" });
  const [read, setRead] = useReadLang();
  const res = useMemo(() => searchLaws(db.laws, q), [db.laws, q]);
  const matterType = matter?.type;
  const suggested = useMemo(() => db.laws.filter((l) => matterType && l.areas.includes(matterType)), [db.laws, matterType]);
  const others = db.laws.filter((l) => !suggested.includes(l));

  const law = nav.kind !== "home" ? db.laws.find((l) => l.id === nav.lawId) : undefined;
  const article = nav.kind === "article" ? law?.articles.find((a) => a.id === nav.articleId) : undefined;
  // If the law or article was deleted while open, go back home.
  const view: Nav = nav.kind !== "home" && (!law || (nav.kind === "article" && !article)) ? { kind: "home" } : nav;

  const insert = (html: string) => {
    if (!onInsert) return;
    const where = onInsert(html);
    if (where === false) toast.error(t("Switch to edit mode to insert into the document"));
    else if (where === "end") toast(t("Inserted at the end of the document. Click in the document first to insert at the cursor."));
    else toast.success(t("Inserted at the cursor"));
  };

  const lawRow = (l: LawText) => (
    <li key={l.id}>
      <button
        type="button"
        onClick={() => setNav({ kind: "law", lawId: l.id })}
        className="flex w-full cursor-pointer flex-col gap-0.5 px-3 py-2 text-left hover:bg-muted/60 focus-visible:bg-muted/60 focus-visible:outline-none"
      >
        <span className={cn("text-sm font-medium", lang === "km" && "font-khmer leading-relaxed")}>{lawTitle(l, lang)}</span>
        <span className="text-xs text-muted-foreground">
          {t(l.kind)}
          {lawYear(l) && <span className="tabular-nums"> · {lawYear(l)}</span>} · {t("{n} articles", { n: l.articles.length })}
          {l.sample && <span> · {t("Sample")}</span>}
        </span>
      </button>
    </li>
  );

  let body: React.ReactNode;
  if (view.kind === "article" && law && article) {
    const linked = isLinked(law.id, article.id);
    const label = articleNo(article, lang);
    body = (
      <div className="grid gap-3 p-3">
        <Button variant="ghost" size="sm" className="-ml-2 w-fit" onClick={() => setNav({ kind: "law", lawId: law.id })}>
          <ArrowLeft /> {lawName(law, lang)}
        </Button>
        <div>
          {label && <p className={cn("text-xs font-medium text-muted-foreground", lang === "km" && "font-khmer")}>{label}</p>}
          <h3 className={cn("font-semibold", lang === "km" && "font-khmer leading-relaxed")}>{articleHeading(article, lang) || label}</h3>
          {(article.partKh || article.part) && (
            <p className={cn("text-xs text-muted-foreground", lang === "km" && "font-khmer")}>
              {lang === "km" ? article.partKh || article.part : article.part || article.partKh}
            </p>
          )}
        </div>
        <ReadLangToggle value={read} onChange={setRead} className="w-fit" />
        {law.sample && <SampleLawNotice />}
        <ArticleTexts article={article} read={read} compact />
        <div className="grid gap-2 border-t pt-3">
          {onInsert && (
            <>
              <Button size="sm" className="justify-start" onClick={() => insert(citationHTML(law, article, docLang))}>
                <TextCursorInput /> {t("Insert citation")}
              </Button>
              <p className={cn("-mt-1 text-xs text-muted-foreground", docLang !== "km-en" ? "font-khmer" : "")}>{docCitation(law, article, docLang)}</p>
              <Button
                size="sm"
                variant="outline"
                className="justify-start"
                disabled={law.sample}
                onClick={() => insert(articleQuoteHTML(law, article, docLang))}
              >
                <Quote /> {t("Insert article text")}
              </Button>
              {law.sample && (
                <p className="-mt-1 text-xs text-muted-foreground">
                  {t("Only the citation can be inserted: this sample entry is a summary, not the law's wording.")}
                </p>
              )}
            </>
          )}
          {canLink &&
            (linked ? (
              <p className="flex items-center gap-1.5 text-sm text-muted-foreground">
                <Check className="size-4" /> {t("Linked to this matter")}
              </p>
            ) : (
              <Button size="sm" variant="outline" className="justify-start" onClick={() => link(law.id, article.id)}>
                <Link2 /> {t("Link to this matter")}
              </Button>
            ))}
          <a href={`#${lawHref(law.id, article.id)}`} className="inline-flex items-center gap-1.5 text-sm text-primary hover:underline">
            <ExternalLink className="size-3.5" /> {t("Open in library")}
          </a>
        </div>
      </div>
    );
  } else if (view.kind === "law" && law) {
    body = (
      <div className="grid gap-2 py-3">
        <div className="grid gap-2 px-3">
          <Button variant="ghost" size="sm" className="-ml-2 w-fit" onClick={() => setNav({ kind: "home" })}>
            <ArrowLeft /> {t("Back")}
          </Button>
          <div>
            <h3 className={cn("font-semibold", lang === "km" && "font-khmer leading-relaxed")}>{lawTitle(law, lang)}</h3>
            <p className={cn("text-xs text-muted-foreground", lang !== "km" && "font-khmer")}>{lawTitle(law, lang === "km" ? "en" : "km")}</p>
          </div>
          {law.sample && <SampleLawNotice />}
          <div className="flex flex-wrap gap-2">
            {onInsert && (
              <Button size="sm" variant="outline" onClick={() => insert(citationHTML(law, undefined, docLang))}>
                <TextCursorInput /> {t("Insert citation")}
              </Button>
            )}
            {canLink &&
              (isLinked(law.id) ? (
                <Badge variant="secondary" className="h-8">
                  <Check /> {t("Linked")}
                </Badge>
              ) : (
                <Button size="sm" variant="outline" onClick={() => link(law.id)}>
                  <Link2 /> {t("Link to this matter")}
                </Button>
              ))}
          </div>
        </div>
        {law.articles.length === 0 ? (
          <p className="px-3 text-sm text-muted-foreground">{t("No articles yet.")}</p>
        ) : (
          <ul className="divide-y border-y">
            {law.articles.map((a) => (
              <li key={a.id}>
                <button
                  type="button"
                  onClick={() => setNav({ kind: "article", lawId: law.id, articleId: a.id })}
                  className="flex w-full cursor-pointer flex-col px-3 py-2 text-left hover:bg-muted/60 focus-visible:bg-muted/60 focus-visible:outline-none"
                >
                  {hasNumber(a) && <span className={cn("text-xs text-muted-foreground", lang === "km" && "font-khmer")}>{articleNo(a, lang)}</span>}
                  <span className={cn("text-sm", lang === "km" && "font-khmer leading-relaxed")}>{articleHeading(a, lang) || articleNo(a, lang)}</span>
                </button>
              </li>
            ))}
          </ul>
        )}
      </div>
    );
  } else {
    const terms = res.terms;
    body = (
      <div className="divide-y">
        <PanelSection title={t("Linked to this matter")}>
          {refs.length === 0 ? (
            <p className="px-3 pb-2 text-sm text-muted-foreground">
              {t("Nothing linked yet. Link the laws and articles this matter relies on, so the team finds them here.")}
            </p>
          ) : (
            <ul>
              {refs.map((r) => {
                const l = db.laws.find((x) => x.id === r.lawId);
                const a = l?.articles.find((x) => x.id === r.articleId);
                return (
                  <li key={r.id} className="group flex items-start gap-1 pr-1">
                    <button
                      type="button"
                      disabled={!l}
                      onClick={() => l && setNav(a ? { kind: "article", lawId: l.id, articleId: a.id } : { kind: "law", lawId: l.id })}
                      className="min-w-0 flex-1 cursor-pointer px-3 py-1.5 text-left hover:bg-muted/60 focus-visible:bg-muted/60 focus-visible:outline-none disabled:cursor-default"
                    >
                      <span className={cn("block text-sm", lang === "km" && "font-khmer leading-relaxed")}>
                        {l ? citation(l, a, lang) : t("Removed from the library")}
                      </span>
                      {r.note && <span className="block text-xs text-muted-foreground">{r.note}</span>}
                    </button>
                    {canLink && (
                      <Button variant="ghost" size="icon-sm" className="mt-0.5 shrink-0" aria-label={t("Remove link")} onClick={() => unlink(r.id)}>
                        <X />
                      </Button>
                    )}
                  </li>
                );
              })}
            </ul>
          )}
        </PanelSection>
        {q.trim() ? (
          res.laws.length === 0 && res.articles.length === 0 ? (
            <p className="px-3 py-6 text-center text-sm text-muted-foreground">{t("No laws or articles match")}</p>
          ) : (
            <>
              {res.laws.length > 0 && (
                <PanelSection title={t("Laws")}>
                  <ul>{res.laws.slice(0, 6).map(lawRow)}</ul>
                </PanelSection>
              )}
              {res.articles.length > 0 && (
                <PanelSection title={t("Articles")}>
                  {res.articles.some((h) => h.law.sample) && <SampleLawNotice many className="mx-3 mb-2" />}
                  <ul>
                    {res.articles.slice(0, 25).map(({ law: l, article: a }) => {
                      const text = articleText(a, lang);
                      return (
                        <li key={a.id}>
                          <button
                            type="button"
                            onClick={() => setNav({ kind: "article", lawId: l.id, articleId: a.id })}
                            className="flex w-full cursor-pointer flex-col gap-0.5 px-3 py-2 text-left hover:bg-muted/60 focus-visible:bg-muted/60 focus-visible:outline-none"
                          >
                            <span className={cn("text-xs text-muted-foreground", lang === "km" && "font-khmer")}>
                              {citation(l, hasNumber(a) ? a : undefined, lang)}
                            </span>
                            <Highlight
                              text={articleHeading(a, lang) || articleNo(a, lang)}
                              terms={terms}
                              className={cn("text-sm font-medium", lang === "km" && "font-khmer leading-relaxed")}
                            />
                            <Highlight
                              text={snippet(text, terms, 50)}
                              terms={terms}
                              className={cn("text-xs text-muted-foreground", lang === "km" && "font-khmer leading-relaxed")}
                            />
                          </button>
                        </li>
                      );
                    })}
                  </ul>
                </PanelSection>
              )}
            </>
          )
        ) : (
          <>
            {suggested.length > 0 && (
              <PanelSection title={t("Often used for {type}", { type: t(matterType ?? "") })}>
                <ul>{suggested.map(lawRow)}</ul>
              </PanelSection>
            )}
            <PanelSection title={suggested.length ? t("Other laws") : t("All laws")}>
              {others.length === 0 && suggested.length === 0 ? (
                <p className="px-3 pb-2 text-sm text-muted-foreground">{t("The library is empty.")}</p>
              ) : (
                <ul>{others.map(lawRow)}</ul>
              )}
            </PanelSection>
          </>
        )}
      </div>
    );
  }

  return (
    <div className={cn("flex h-full min-h-0 flex-col bg-card", className)}>
      <div className={cn("flex items-center gap-2 border-b px-3 py-2", inSheet && "pr-12")}>
        <Landmark className="size-4 shrink-0 text-muted-foreground" />
        <h2 className="min-w-0 flex-1 text-sm font-semibold">{t("Law library")}</h2>
        {!inSheet && (
          <a href="#library" className="text-xs text-primary hover:underline">
            {t("Open in library")}
          </a>
        )}
        {onClose && (
          <Button variant="ghost" size="icon-sm" aria-label={t("Close law library")} onClick={onClose}>
            <X />
          </Button>
        )}
      </div>
      <div className="border-b p-3">
        <div className="relative">
          <Search className="absolute top-2.5 left-2.5 size-4 text-muted-foreground" />
          <Input
            value={q}
            onChange={(e) => {
              setQ(e.target.value);
              setNav({ kind: "home" });
            }}
            placeholder={t("Search laws, articles, words")}
            aria-label={t("Search the law library")}
            className="pl-8"
          />
        </div>
      </div>
      <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain">{body}</div>
    </div>
  );
}

/* ---------- layout beside an editor ---------- */

const PANEL_KEY = "sala-law-panel";
/**
 * Below this content width (about a 1280px screen with the sidebar) the A4 page would shrink too far
 * beside the panel, so the panel opens as a sheet over the document instead.
 */
const SIDE_BY_SIDE_MIN = 940;
/** The document column never gets narrower than this beside the panel; it scrolls sideways instead, so the A4 page stays readable. */
const DOC_MIN = 620;

export interface LawPanelState {
  open: boolean;
  /** True when the panel sits beside the document; false when it opens as a sheet over it. */
  wide: boolean;
  phone: boolean;
  width: number;
  setOpen: (v: boolean) => void;
  containerRef: (el: HTMLDivElement | null) => void;
}

/**
 * Open/closed state of the law panel for an editor. On large screens it is open by default and the
 * choice is remembered on this browser; on phones and tablets it opens as a sheet when asked.
 */
export function useLawPanel(): LawPanelState {
  const [el, setEl] = useState<HTMLDivElement | null>(null);
  const [width, setWidth] = useState(0);
  const [pref, setPref] = useState<boolean | null>(() => {
    if (typeof window === "undefined") return null;
    try {
      const v = window.localStorage.getItem(PANEL_KEY);
      return v === "1" ? true : v === "0" ? false : null;
    } catch {
      return null;
    }
  });
  const [sheet, setSheet] = useState(false);
  useEffect(() => {
    if (!el) return;
    const ro = new ResizeObserver(() => setWidth(el.clientWidth));
    ro.observe(el);
    return () => ro.disconnect();
  }, [el]);
  const wide = width >= SIDE_BY_SIDE_MIN;
  const open = wide ? (pref ?? true) : sheet;
  const setOpen = (v: boolean) => {
    if (wide) {
      setPref(v);
      try {
        window.localStorage.setItem(PANEL_KEY, v ? "1" : "0");
      } catch {
        /* ignore */
      }
    } else setSheet(v);
  };
  return { open, wide, phone: width > 0 && width < 640, width, setOpen, containerRef: setEl };
}

/** The "Law library" button for an editor toolbar. */
export function LawPanelButton({ state, size = "default" }: { state: LawPanelState; size?: "default" | "sm" }) {
  const t = useT();
  return (
    <Button variant={state.open ? "secondary" : "outline"} size={size} aria-pressed={state.open} onClick={() => state.setOpen(!state.open)}>
      <Landmark /> {t("Law library")}
    </Button>
  );
}

/**
 * Puts the document (children) and the law panel side by side when there is room: the document in the
 * middle, the panel on the right with its own scroll, sticky under the header. Otherwise the panel
 * opens as a sheet from the right (from the bottom on phones).
 */
export function LawPanelLayout({
  state,
  enabled = true,
  parentType,
  parentId,
  onInsert,
  lang,
  children,
}: {
  state: LawPanelState;
  enabled?: boolean;
  parentType: "case" | "contract";
  parentId: string;
  onInsert?: (html: string) => "cursor" | "end" | false | void;
  lang?: DocLang;
  children: React.ReactNode;
}) {
  const t = useT();
  const { open, wide, phone, width, setOpen, containerRef } = state;
  const side = enabled && wide && open;
  const panelWidth = width >= 1150 ? 400 : 360;
  return (
    <>
      <div
        ref={containerRef}
        className={cn(side && "grid items-start gap-4")}
        style={side ? { gridTemplateColumns: `minmax(0, 1fr) ${panelWidth}px` } : undefined}
      >
        {/* Same elements whether or not the panel is open, so the editor isn't remounted (and keeps its cursor). */}
        <div className={cn("min-w-0", side && "overflow-x-auto")}>
          <div style={side ? { minWidth: DOC_MIN } : undefined}>{children}</div>
        </div>
        {side && (
          <aside aria-label={t("Law library")} className="sticky top-[4.5rem] h-[calc(100dvh-5.5rem)] overflow-hidden rounded-lg border">
            <LawPanel parentType={parentType} parentId={parentId} onInsert={onInsert} lang={lang} onClose={() => setOpen(false)} />
          </aside>
        )}
      </div>
      {enabled && !wide && (
        <Sheet open={open} onOpenChange={setOpen}>
          <SheetContent side={phone ? "bottom" : "right"} className={cn("gap-0 p-0", phone ? "h-[85dvh] rounded-t-lg" : "w-full sm:max-w-md")}>
            <SheetTitle className="sr-only">{t("Law library")}</SheetTitle>
            <SheetDescription className="sr-only">{t("Search laws and insert citations into the document.")}</SheetDescription>
            <LawPanel
              parentType={parentType}
              parentId={parentId}
              lang={lang}
              inSheet
              onInsert={
                onInsert
                  ? (html) => {
                      const r = onInsert(html);
                      // Close the sheet so the person sees what went into the document.
                      if (r !== false) setOpen(false);
                      return r;
                    }
                  : undefined
              }
            />
          </SheetContent>
        </Sheet>
      )}
    </>
  );
}
