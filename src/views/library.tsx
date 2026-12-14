"use client";

// Law library: the firm's collection of Cambodian laws and articles, searchable in Khmer and English,
// readable side by side, citable and linkable to cases and contracts.

import { useEffect, useMemo, useState } from "react";
import { ArrowLeft, ClipboardPaste, Copy, FilePlus2, Landmark, Link2, MoreHorizontal, Pencil, Plus, Search, Trash2, X } from "lucide-react";
import { toast } from "sonner";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { Input } from "@/components/ui/input";
import { Select, SelectContent, SelectGroup, SelectItem, SelectLabel, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Switch } from "@/components/ui/switch";
import { Textarea } from "@/components/ui/textarea";
import { EmptyState, Field, KV, Optional, PageHeader } from "@/components/common";
import { ArticleTexts, Highlight, ReadLangToggle, SampleLawNotice, useReadLang } from "@/components/law-panel";
import { CASE_TYPES, CONTRACT_TYPES } from "@/lib/constants";
import { fmtDate, uid } from "@/lib/format";
import { useLang, useT } from "@/lib/i18n";
import {
  articleHeading,
  articleNo,
  articleText,
  citation,
  hasFullDate,
  hasNumber,
  insertArticle,
  lawHref,
  lawName,
  lawTitle,
  lawYear,
  matterRefs,
  parseArticles,
  pushRecentLaw,
  readRecentLaws,
  searchLaws,
  snippet,
  type MatterRef,
  type ParsedArticle,
} from "@/lib/laws";
import { navigate } from "@/lib/router";
import { useDB } from "@/lib/store";
import type { LawArticle, LawKind, LawRef, LawText } from "@/lib/types";
import { cn } from "@/lib/utils";

export const LAW_KINDS: LawKind[] = ["Constitution", "Code", "Law", "Royal decree", "Sub-decree", "Prakas", "Circular", "Decision"];
const LAW_STATUSES: NonNullable<LawText["status"]>[] = ["In force", "Amended", "Repealed"];
const STATUS_VARIANT = { "In force": "success", Amended: "info", Repealed: "destructive" } as const;

type T = (en: string, vars?: Record<string, string | number>) => string;

/** "Code · National Assembly · 2007" */
function lawMeta(l: LawText, t: T) {
  return [t(l.kind), l.issuer ? t(l.issuer) : "", hasFullDate(l) ? fmtDate(l.date) : lawYear(l)].filter(Boolean).join(" · ");
}

async function copyText(text: string, t: T) {
  try {
    await navigator.clipboard.writeText(text);
    toast.success(t("Copied: {text}", { text }));
  } catch {
    toast.error(t("Copy is blocked in this window"));
  }
}

/* =============================== Library page =============================== */

export function LibraryView() {
  const t = useT();
  const { lang } = useLang();
  const { db, can } = useDB();
  const [q, setQ] = useState("");
  const [kind, setKind] = useState("all");
  const [area, setArea] = useState("all");
  const [adding, setAdding] = useState(false);
  const [recent] = useState<string[]>(() => (typeof window === "undefined" ? [] : readRecentLaws()));

  const pool = useMemo(
    () =>
      db.laws
        .filter((l) => (kind === "all" || l.kind === kind) && (area === "all" || l.areas.includes(area)))
        .sort((a, b) => LAW_KINDS.indexOf(a.kind) - LAW_KINDS.indexOf(b.kind) || lawTitle(a, "en").localeCompare(lawTitle(b, "en"))),
    [db.laws, kind, area]
  );
  const res = useMemo(() => searchLaws(pool, q), [pool, q]);
  const searching = res.terms.length > 0;
  const laws = searching ? res.laws : pool;
  const articleCount = db.laws.reduce((s, l) => s + l.articles.length, 0);
  const filtered = kind !== "all" || area !== "all";

  const linked = useMemo(() => {
    const by = new Map<string, MatterRef[]>();
    for (const r of matterRefs(db)) {
      const list = by.get(r.lawRef.lawId) ?? [];
      // One row per matter, even when it cites several articles of the same law.
      if (!list.some((x) => x.parentId === r.parentId)) list.push(r);
      by.set(r.lawRef.lawId, list);
    }
    return [...by.entries()]
      .map(([lawId, matters]) => ({ law: db.laws.find((l) => l.id === lawId), matters }))
      .filter((x): x is { law: LawText; matters: MatterRef[] } => !!x.law)
      .sort((a, b) => b.matters.length - a.matters.length);
  }, [db]);
  const recentLaws = recent.map((id) => db.laws.find((l) => l.id === id)).filter((l): l is LawText => !!l);

  return (
    <div>
      <PageHeader
        title={t("Law library")}
        kh={lang === "en" ? "បណ្ណាល័យច្បាប់" : undefined}
        description={[t("{n} laws", { n: db.laws.length }), t("{n} articles", { n: articleCount })].join(" · ")}
        actions={
          can("library.edit") && (
            <Button onClick={() => setAdding(true)}>
              <Plus /> {t("Add a law")}
            </Button>
          )
        }
      />

      <div className="mb-4 flex flex-col gap-2 md:flex-row">
        <div className="relative flex-1">
          <Search className="absolute top-2.5 left-2.5 size-4 text-muted-foreground" />
          <Input
            value={q}
            onChange={(e) => setQ(e.target.value)}
            placeholder={t("Search titles, article numbers and text, in Khmer or English")}
            aria-label={t("Search the law library")}
            className="pl-8"
          />
        </div>
        <div className="grid grid-cols-2 gap-2 md:flex">
          <Select value={kind} onValueChange={setKind}>
            <SelectTrigger className="w-full md:w-44" aria-label={t("Kind of text")}>
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="all">{t("All kinds")}</SelectItem>
              {LAW_KINDS.map((k) => (
                <SelectItem key={k} value={k}>
                  {t(k)}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
          <Select value={area} onValueChange={setArea}>
            <SelectTrigger className="w-full md:w-52" aria-label={t("Area")}>
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="all">{t("All areas")}</SelectItem>
              <SelectGroup>
                <SelectLabel>{t("Case types")}</SelectLabel>
                {CASE_TYPES.map((c) => (
                  <SelectItem key={c.value} value={c.value}>
                    {t(c.value)}
                  </SelectItem>
                ))}
              </SelectGroup>
              <SelectGroup>
                <SelectLabel>{t("Contract types")}</SelectLabel>
                {CONTRACT_TYPES.map((c) => (
                  <SelectItem key={c.value} value={c.value}>
                    {t(c.value)}
                  </SelectItem>
                ))}
              </SelectGroup>
            </SelectContent>
          </Select>
        </div>
      </div>

      {pool.some((l) => l.sample) && <SampleLawNotice many className="mb-4" />}

      {!searching && recentLaws.length > 0 && (
        <nav aria-label={t("Recently viewed")} className="mb-5">
          <h2 className="mb-2 text-sm font-medium">{t("Recently viewed")}</h2>
          <div className="flex gap-2 overflow-x-auto pb-1">
            {recentLaws.map((l) => (
              <a
                key={l.id}
                href={`#${lawHref(l.id)}`}
                className={cn("shrink-0 rounded-md border bg-card px-3 py-1.5 text-sm transition-colors hover:bg-accent", lang === "km" && "font-khmer")}
              >
                {lawName(l, lang)}
              </a>
            ))}
          </div>
        </nav>
      )}

      <div className={cn("grid items-start gap-6", can("matters.view") && "lg:grid-cols-[minmax(0,1fr)_300px]")}>
        <div className="grid min-w-0 gap-6">
          {searching && laws.length === 0 && res.articles.length === 0 ? (
            <EmptyState
              icon={Search}
              title="No laws or articles match"
              description={filtered ? "Try other words, or clear the kind and area filters." : "Try other words, or search in the other language."}
            />
          ) : (
            <>
              {(!searching || laws.length > 0) && (
                <section aria-labelledby="lib-laws">
                  <h2 id="lib-laws" className="mb-2 text-sm font-medium">
                    {searching ? t("Laws") : filtered ? t("{n} laws shown", { n: laws.length }) : t("All laws")}
                  </h2>
                  {laws.length === 0 ? (
                    <EmptyState
                      icon={Landmark}
                      title={db.laws.length ? "No laws match these filters" : "The library is empty"}
                      description={db.laws.length ? undefined : "Add the laws your firm uses, with their articles in Khmer and English."}
                    />
                  ) : (
                    <ul className="divide-y rounded-lg border bg-card">
                      {laws.map((l) => (
                        <LawListRow key={l.id} law={l} terms={res.terms} />
                      ))}
                    </ul>
                  )}
                </section>
              )}
              {searching && res.articles.length > 0 && (
                <section aria-labelledby="lib-articles">
                  <h2 id="lib-articles" className="mb-2 text-sm font-medium">
                    {t("Articles")} <span className="font-normal text-muted-foreground tabular-nums">{res.articles.length}</span>
                  </h2>
                  <ul className="divide-y rounded-lg border bg-card">
                    {res.articles.slice(0, 60).map(({ law, article }) => (
                      <li key={article.id}>
                        <a href={`#${lawHref(law.id, article.id)}`} className="block px-4 py-3 transition-colors hover:bg-muted/50">
                          <span className={cn("block text-xs text-muted-foreground", lang === "km" && "font-khmer")}>
                            {citation(law, hasNumber(article) ? article : undefined, lang)}
                            {law.sample && ` · ${t("Sample")}`}
                          </span>
                          <Highlight
                            text={articleHeading(article, lang) || articleNo(article, lang)}
                            terms={res.terms}
                            className={cn("block font-medium", lang === "km" && "font-khmer leading-relaxed")}
                          />
                          <Highlight
                            text={snippet(articleText(article, lang), res.terms)}
                            terms={res.terms}
                            className={cn("mt-0.5 block max-w-3xl text-sm text-muted-foreground", lang === "km" ? "font-khmer leading-7" : "leading-6")}
                          />
                        </a>
                      </li>
                    ))}
                  </ul>
                  {res.articles.length > 60 && (
                    <p className="mt-2 text-xs text-muted-foreground">{t("Showing the first 60. Add words to narrow the search.")}</p>
                  )}
                </section>
              )}
            </>
          )}
        </div>

        <aside className="grid gap-6">
          {can("matters.view") && (
            <section aria-labelledby="lib-linked">
              <h2 id="lib-linked" className="mb-2 text-sm font-medium">
                {t("Linked to your matters")}
              </h2>
              {linked.length === 0 ? (
                <p className="rounded-lg border border-dashed px-4 py-6 text-center text-sm text-muted-foreground">
                  {t("Laws linked to your cases and contracts show here.")}
                </p>
              ) : (
                <ul className="divide-y rounded-lg border bg-card">
                  {linked.map(({ law, matters }) => (
                    <li key={law.id} className="px-4 py-3">
                      <a
                        href={`#${lawHref(law.id)}`}
                        className={cn("block text-sm font-medium hover:underline", lang === "km" && "font-khmer leading-relaxed")}
                      >
                        {lawName(law, lang)}
                      </a>
                      <div className="mt-1 flex flex-wrap gap-x-2 gap-y-1">
                        {matters.map((m) => (
                          <a
                            key={m.parentId}
                            href={`#${m.parentType}-${m.parentId}`}
                            title={m.title}
                            className="font-mono text-xs text-muted-foreground hover:text-foreground hover:underline"
                          >
                            {m.ref}
                          </a>
                        ))}
                      </div>
                    </li>
                  ))}
                </ul>
              )}
            </section>
          )}
        </aside>
      </div>

      {adding && <LawDialog open onOpenChange={setAdding} />}
    </div>
  );
}

function LawListRow({ law, terms }: { law: LawText; terms: string[] }) {
  const t = useT();
  const { lang } = useLang();
  const first = lawTitle(law, lang);
  const second = lawTitle(law, lang === "km" ? "en" : "km");
  return (
    <li>
      <a href={`#${lawHref(law.id)}`} className="flex flex-col gap-1 px-4 py-3 transition-colors hover:bg-muted/50 sm:flex-row sm:items-start sm:gap-4">
        <span className="min-w-0 flex-1">
          <Highlight text={first} terms={terms} className={cn("block font-medium", lang === "km" && "font-khmer leading-relaxed")} />
          {second !== first && <Highlight text={second} terms={terms} className={cn("block text-sm text-muted-foreground", lang !== "km" && "font-khmer")} />}
          <span className="mt-0.5 block text-xs text-muted-foreground">
            {lawMeta(law, t)} ·{" "}
            <span className="tabular-nums">{law.articles.length === 1 ? t("1 article") : t("{n} articles", { n: law.articles.length })}</span>
          </span>
        </span>
        <span className="flex shrink-0 flex-wrap gap-1.5">
          <Badge variant="secondary">{t(law.kind)}</Badge>
          {law.status && law.status !== "In force" && <Badge variant={STATUS_VARIANT[law.status]}>{t(law.status)}</Badge>}
          {law.sample && <Badge variant="warning">{t("Sample")}</Badge>}
        </span>
      </a>
    </li>
  );
}

/* =============================== Law page =============================== */

interface Group {
  key: string;
  part?: string;
  partKh?: string;
  articles: LawArticle[];
}

function groupArticles(list: LawArticle[]): Group[] {
  const out: Group[] = [];
  for (const a of list) {
    const last = out[out.length - 1];
    const key = `${a.part ?? ""}|${a.partKh ?? ""}`;
    if (last && last.key === key) last.articles.push(a);
    else out.push({ key, part: a.part, partKh: a.partKh, articles: [a] });
  }
  return out;
}

function scrollToArticle(lawId: string, articleId: string) {
  try {
    window.history.replaceState(null, "", `#${lawHref(lawId, articleId)}`);
  } catch {
    /* ignore */
  }
  document.getElementById(`art-${articleId}`)?.scrollIntoView({ block: "start", behavior: "smooth" });
}

export function LawView({ id }: { id: string }) {
  const t = useT();
  const { lang } = useLang();
  const { db, can, upsert, remove, patch } = useDB();
  const [lawId, targetId] = id.split("~");
  const law = db.laws.find((l) => l.id === lawId);
  const [read, setRead] = useReadLang();
  const [flash, setFlash] = useState<string | undefined>(targetId);
  const [editing, setEditing] = useState(false);
  const [articleEdit, setArticleEdit] = useState<LawArticle | "new" | null>(null);
  const [pasting, setPasting] = useState(false);
  const [linking, setLinking] = useState<{ articleId?: string } | null>(null);
  const canEdit = can("library.edit");
  const canLink = can("matters.edit") && can("matters.view");
  const seesMatters = can("matters.view");

  useEffect(() => {
    if (law) pushRecentLaw(law.id);
  }, [law]);

  // Deep link "#law-<lawId>~<articleId>": scroll to the article and mark it for a moment.
  useEffect(() => {
    if (!targetId) return;
    const a = setTimeout(() => document.getElementById(`art-${targetId}`)?.scrollIntoView({ block: "start" }), 60);
    const b = setTimeout(() => setFlash(undefined), 2600);
    return () => {
      clearTimeout(a);
      clearTimeout(b);
    };
  }, [targetId]);

  const cites = useMemo(() => (law ? matterRefs(db).filter((r) => r.lawRef.lawId === law.id) : []), [db, law]);
  const groups = useMemo(() => groupArticles(law?.articles ?? []), [law]);

  if (!law) {
    return (
      <EmptyState
        icon={Landmark}
        title="This law isn't in the library"
        description="It may have been deleted. Go back to the library to find another."
        action={
          <Button variant="outline" asChild>
            <a href="#library">
              <ArrowLeft /> {t("Law library")}
            </a>
          </Button>
        }
      />
    );
  }

  const otherTitle = lawTitle(law, lang === "km" ? "en" : "km");
  const jump = (articleId: string) => {
    setFlash(articleId);
    scrollToArticle(law.id, articleId);
    setTimeout(() => setFlash((f) => (f === articleId ? undefined : f)), 2600);
  };

  const deleteLaw = () => {
    if (!window.confirm(t("Delete {name} and its {n} articles from the library?", { name: lawName(law, lang), n: law.articles.length }))) return;
    if (!remove("laws", law.id)) return;
    toast(t("{name} deleted", { name: lawName(law, lang) }), { action: { label: t("Undo"), onClick: () => upsert("laws", law) } });
    navigate("library");
  };

  const deleteArticle = (a: LawArticle) => {
    const name = articleNo(a, lang) || articleHeading(a, lang);
    if (!window.confirm(t("Delete {name}?", { name }))) return;
    const before = law;
    if (upsert("laws", { ...law, articles: law.articles.filter((x) => x.id !== a.id), updatedAt: new Date().toISOString() }))
      toast(t("{name} deleted", { name }), { action: { label: t("Undo"), onClick: () => upsert("laws", before) } });
  };

  const unlink = (m: MatterRef) => {
    const matter = m.parentType === "case" ? db.cases.find((c) => c.id === m.parentId) : db.contracts.find((c) => c.id === m.parentId);
    if (!matter) return;
    const old = matter.lawRefs ?? [];
    const collection = m.parentType === "case" ? "cases" : "contracts";
    if (patch(collection, matter.id, { lawRefs: old.filter((r) => r.id !== m.lawRef.id) }))
      toast(t("Link removed from {ref}", { ref: matter.ref }), { action: { label: t("Undo"), onClick: () => patch(collection, matter.id, { lawRefs: old }) } });
  };

  return (
    <div>
      <Button variant="ghost" size="sm" className="mb-3 -ml-2" asChild>
        <a href="#library">
          <ArrowLeft /> {t("Law library")}
        </a>
      </Button>

      <div className="mb-5 flex flex-col gap-4 lg:flex-row lg:items-start lg:justify-between">
        <div className="min-w-0">
          <h1 className={cn("text-2xl font-semibold tracking-tight", lang === "km" ? "font-khmer leading-snug" : "")}>{lawTitle(law, lang)}</h1>
          {otherTitle !== lawTitle(law, lang) && <p className={cn("text-muted-foreground", lang !== "km" && "font-khmer")}>{otherTitle}</p>}
          <div className="mt-2 flex flex-wrap items-center gap-2 text-sm text-muted-foreground">
            <span>{lawMeta(law, t)}</span>
            {law.status && <Badge variant={STATUS_VARIANT[law.status]}>{t(law.status)}</Badge>}
            {law.sample && <Badge variant="warning">{t("Sample")}</Badge>}
          </div>
        </div>
        <div className="flex flex-wrap gap-2">
          <CopyCitationMenu law={law} />
          {canLink && (
            <Button variant="outline" onClick={() => setLinking({})}>
              <Link2 /> {t("Link to a matter")}
            </Button>
          )}
          {canEdit && (
            <>
              <Button variant="outline" onClick={() => setEditing(true)}>
                <Pencil /> {t("Edit")}
              </Button>
              <DropdownMenu>
                <DropdownMenuTrigger asChild>
                  <Button variant="outline" size="icon" aria-label={t("More actions")}>
                    <MoreHorizontal />
                  </Button>
                </DropdownMenuTrigger>
                <DropdownMenuContent align="end">
                  <DropdownMenuItem onSelect={() => setArticleEdit("new")}>
                    <FilePlus2 /> {t("Add an article")}
                  </DropdownMenuItem>
                  <DropdownMenuItem onSelect={() => setPasting(true)}>
                    <ClipboardPaste /> {t("Paste articles")}
                  </DropdownMenuItem>
                  <DropdownMenuSeparator />
                  <DropdownMenuItem variant="destructive" onSelect={deleteLaw}>
                    <Trash2 /> {t("Delete law")}
                  </DropdownMenuItem>
                </DropdownMenuContent>
              </DropdownMenu>
            </>
          )}
        </div>
      </div>

      {law.sample && <SampleLawNotice className="mb-5" />}

      <div className={cn("mb-6 grid gap-4", seesMatters && "md:grid-cols-2")}>
        <Card className="gap-0 py-0">
          <CardContent className="p-4">
            <h2 className="mb-3 text-sm font-medium">{t("About this text")}</h2>
            <dl className="grid grid-cols-2 gap-3">
              <KV label="Kind">{t(law.kind)}</KV>
              <KV label="Issued by">{law.issuer ? t(law.issuer) : ""}</KV>
              <KV label={hasFullDate(law) ? "Date" : "Year"}>
                <span className="tabular-nums">{hasFullDate(law) ? fmtDate(law.date) : lawYear(law)}</span>
              </KV>
              <KV label="Official number">{law.number ? <span className="font-mono text-[13px]">{law.number}</span> : ""}</KV>
              <KV label="Used for" className="col-span-2">
                {law.areas.length ? law.areas.map((a) => t(a)).join(", ") : ""}
              </KV>
              {law.source && (
                <KV label="Source" className="col-span-2">
                  {t(law.source)}
                </KV>
              )}
              {law.note && (
                <KV label="Note" className="col-span-2">
                  {law.note}
                </KV>
              )}
            </dl>
          </CardContent>
        </Card>
        {seesMatters && (
          <Card className="gap-0 py-0">
            <CardContent className="p-4">
              <h2 className="mb-2 text-sm font-medium">
                {t("Cited in")} <span className="font-normal text-muted-foreground tabular-nums">{cites.length}</span>
              </h2>
              {cites.length === 0 ? (
                <p className="text-sm text-muted-foreground">{t("No case or contract you can see cites this law yet.")}</p>
              ) : (
                <ul className="-mx-1 divide-y">
                  {cites.map((m) => {
                    const a = law.articles.find((x) => x.id === m.lawRef.articleId);
                    return (
                      <li key={m.lawRef.id} className="flex items-start gap-2 px-1 py-2">
                        <div className="min-w-0 flex-1">
                          <a href={`#${m.parentType}-${m.parentId}`} className="block truncate text-sm hover:underline" title={m.title}>
                            <span className="font-mono text-xs text-muted-foreground">{m.ref}</span> {m.title}
                          </a>
                          <span className={cn("block text-xs text-muted-foreground", lang === "km" && "font-khmer")}>
                            {a ? (
                              <button type="button" className="cursor-pointer hover:underline" onClick={() => jump(a.id)}>
                                {articleNo(a, lang) || articleHeading(a, lang)}
                              </button>
                            ) : (
                              t("Whole law")
                            )}
                            {m.lawRef.note && ` · ${m.lawRef.note}`}
                          </span>
                        </div>
                        {canLink && (
                          <Button variant="ghost" size="icon-sm" aria-label={t("Remove link from {ref}", { ref: m.ref })} onClick={() => unlink(m)}>
                            <X />
                          </Button>
                        )}
                      </li>
                    );
                  })}
                </ul>
              )}
            </CardContent>
          </Card>
        )}
      </div>

      {law.articles.length === 0 ? (
        <EmptyState
          icon={FilePlus2}
          title="No articles yet"
          description={canEdit ? "Add the articles one by one, or paste the whole text and it is split at each article." : undefined}
          action={
            canEdit && (
              <div className="flex flex-wrap justify-center gap-2">
                <Button variant="outline" onClick={() => setArticleEdit("new")}>
                  <FilePlus2 /> {t("Add an article")}
                </Button>
                <Button variant="outline" onClick={() => setPasting(true)}>
                  <ClipboardPaste /> {t("Paste articles")}
                </Button>
              </div>
            )
          }
        />
      ) : (
        <div className="grid items-start gap-6 lg:grid-cols-[230px_minmax(0,1fr)]">
          {/* Table of contents: a select on phones and tablets, a sticky list on desktop. */}
          <div className="lg:hidden">
            <Select value="" onValueChange={jump}>
              <SelectTrigger className="w-full" aria-label={t("Go to an article")}>
                <SelectValue placeholder={t("Go to an article")} />
              </SelectTrigger>
              <SelectContent>
                {groups.map((g) => (
                  <SelectGroup key={g.key}>
                    {(g.part || g.partKh) && <SelectLabel>{lang === "km" ? g.partKh || g.part : g.part || g.partKh}</SelectLabel>}
                    {g.articles.map((a) => (
                      <SelectItem key={a.id} value={a.id}>
                        {[articleNo(a, lang), articleHeading(a, lang)].filter(Boolean).join(" · ")}
                      </SelectItem>
                    ))}
                  </SelectGroup>
                ))}
              </SelectContent>
            </Select>
          </div>
          <nav aria-label={t("Contents")} className="sticky top-[4.5rem] hidden max-h-[calc(100dvh-6rem)] overflow-y-auto pr-1 lg:block">
            <p className="mb-2 text-xs font-medium text-muted-foreground">{t("Contents")}</p>
            <ul className="grid gap-3 text-sm">
              {groups.map((g) => (
                <li key={g.key}>
                  {(g.part || g.partKh) && (
                    <p className={cn("mb-1 text-xs font-medium text-muted-foreground", lang === "km" && "font-khmer")}>
                      {lang === "km" ? g.partKh || g.part : g.part || g.partKh}
                    </p>
                  )}
                  <ul className="grid gap-0.5">
                    {g.articles.map((a) => (
                      <li key={a.id}>
                        <button
                          type="button"
                          onClick={() => jump(a.id)}
                          className={cn(
                            "w-full cursor-pointer rounded-md px-2 py-1 text-left leading-snug text-muted-foreground hover:bg-accent hover:text-foreground",
                            lang === "km" && "font-khmer leading-relaxed"
                          )}
                        >
                          {hasNumber(a) && (
                            <span className="mr-1 tabular-nums text-foreground">{lang === "km" ? articleNo(a, "km").replace("មាត្រា ", "") : a.number}</span>
                          )}
                          {articleHeading(a, lang)}
                        </button>
                      </li>
                    ))}
                  </ul>
                </li>
              ))}
            </ul>
          </nav>

          <div className="min-w-0">
            <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
              <ReadLangToggle value={read} onChange={setRead} />
              {canEdit && (
                <div className="flex flex-wrap gap-2">
                  <Button size="sm" variant="outline" onClick={() => setArticleEdit("new")}>
                    <FilePlus2 /> {t("Add an article")}
                  </Button>
                  <Button size="sm" variant="outline" onClick={() => setPasting(true)}>
                    <ClipboardPaste /> {t("Paste articles")}
                  </Button>
                </div>
              )}
            </div>
            <div className="grid gap-8">
              {groups.map((g) => (
                <section key={g.key} className="grid gap-2">
                  {(g.part || g.partKh) && (
                    <h2 className={cn("border-b pb-2 text-base font-semibold", lang === "km" && "font-khmer leading-relaxed")}>
                      {lang === "km" ? g.partKh || g.part : g.part || g.partKh}
                      {g.part && g.partKh && (
                        <span className={cn("ml-2 text-sm font-normal text-muted-foreground", lang !== "km" && "font-khmer")}>
                          {lang === "km" ? g.part : g.partKh}
                        </span>
                      )}
                    </h2>
                  )}
                  <div className="divide-y">
                    {g.articles.map((a) => (
                      <article
                        key={a.id}
                        id={`art-${a.id}`}
                        aria-labelledby={`art-h-${a.id}`}
                        className={cn(
                          "scroll-mt-20 rounded-md py-5 transition-colors",
                          flash === a.id && "bg-primary/5 ring-2 ring-primary/30 ring-offset-4 ring-offset-background"
                        )}
                      >
                        <div className="mb-3 flex items-start gap-2">
                          <div className="min-w-0 flex-1">
                            {hasNumber(a) && <p className={cn("text-sm font-semibold text-primary", lang === "km" && "font-khmer")}>{articleNo(a, lang)}</p>}
                            <h3 id={`art-h-${a.id}`} className={cn("font-semibold", lang === "km" && "font-khmer leading-relaxed")}>
                              {articleHeading(a, lang) || articleNo(a, lang)}
                            </h3>
                            {lang === "km"
                              ? a.heading && <p className="text-sm text-muted-foreground">{a.heading}</p>
                              : a.headingKh && <p className="font-khmer text-sm text-muted-foreground">{a.headingKh}</p>}
                          </div>
                          <div className="flex shrink-0 items-center">
                            <CopyCitationMenu law={law} article={a} icon />
                            {canLink && (
                              <Button
                                variant="ghost"
                                size="icon-sm"
                                aria-label={t("Link to a matter")}
                                title={t("Link to a matter")}
                                onClick={() => setLinking({ articleId: a.id })}
                              >
                                <Link2 />
                              </Button>
                            )}
                            {canEdit && (
                              <DropdownMenu>
                                <DropdownMenuTrigger asChild>
                                  <Button variant="ghost" size="icon-sm" aria-label={t("More actions")}>
                                    <MoreHorizontal />
                                  </Button>
                                </DropdownMenuTrigger>
                                <DropdownMenuContent align="end">
                                  <DropdownMenuItem onSelect={() => setArticleEdit(a)}>
                                    <Pencil /> {t("Edit article")}
                                  </DropdownMenuItem>
                                  <DropdownMenuItem variant="destructive" onSelect={() => deleteArticle(a)}>
                                    <Trash2 /> {t("Delete article")}
                                  </DropdownMenuItem>
                                </DropdownMenuContent>
                              </DropdownMenu>
                            )}
                          </div>
                        </div>
                        <div className={cn(read !== "both" && "max-w-[70ch]")}>
                          <ArticleTexts article={a} read={read} />
                        </div>
                      </article>
                    ))}
                  </div>
                </section>
              ))}
            </div>
            {law.sample && <SampleLawNotice className="mt-6" />}
          </div>
        </div>
      )}

      {editing && <LawDialog law={law} open onOpenChange={setEditing} />}
      {articleEdit && (
        <ArticleDialog law={law} article={articleEdit === "new" ? undefined : articleEdit} open onOpenChange={(v) => !v && setArticleEdit(null)} />
      )}
      {pasting && <PasteArticlesDialog law={law} open onOpenChange={setPasting} />}
      {linking && <LinkMatterDialog law={law} articleId={linking.articleId} open onOpenChange={(v) => !v && setLinking(null)} />}
    </div>
  );
}

function CopyCitationMenu({ law, article, icon = false }: { law: LawText; article?: LawArticle; icon?: boolean }) {
  const t = useT();
  const km = citation(law, article, "km");
  const en = citation(law, article, "en");
  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        {icon ? (
          <Button variant="ghost" size="icon-sm" aria-label={t("Copy citation")} title={t("Copy citation")}>
            <Copy />
          </Button>
        ) : (
          <Button variant="outline">
            <Copy /> {t("Copy citation")}
          </Button>
        )}
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" className="max-w-80">
        <DropdownMenuLabel className="text-xs font-normal text-muted-foreground">{t("Copy citation")}</DropdownMenuLabel>
        <DropdownMenuItem onSelect={() => copyText(km, t)} className="font-khmer">
          {km}
        </DropdownMenuItem>
        <DropdownMenuItem onSelect={() => copyText(en, t)}>{en}</DropdownMenuItem>
        <DropdownMenuItem onSelect={() => copyText(`${km} (${en})`, t)}>
          <span>
            <span className="font-khmer">{km}</span> ({en})
          </span>
        </DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}

/* =============================== Dialogs =============================== */

const AREAS: string[] = [...CASE_TYPES.map((c) => c.value), ...CONTRACT_TYPES.map((c) => c.value)];

function toArticles(parsed: ParsedArticle[], khmer: boolean): LawArticle[] {
  return parsed.map((p) => ({
    id: uid("la"),
    number: p.number,
    ...(p.part ? (khmer ? { partKh: p.part } : { part: p.part }) : {}),
    ...(p.heading ? (khmer ? { headingKh: p.heading } : { heading: p.heading }) : {}),
    ...(khmer ? { textKh: p.text } : { textEn: p.text }),
  }));
}

/** Add or edit a law's details. A new law can come with its articles pasted in. */
function LawDialog({ law, open, onOpenChange }: { law?: LawText; open: boolean; onOpenChange: (v: boolean) => void }) {
  const t = useT();
  const { upsert, me } = useDB();
  const [f, setF] = useState(() => ({
    kind: law?.kind ?? ("Law" as LawKind),
    title: law?.title ?? "",
    titleKh: law?.titleKh ?? "",
    shortName: law?.shortName ?? "",
    shortNameKh: law?.shortNameKh ?? "",
    number: law?.number ?? "",
    year: lawYear(law ?? {}) || "",
    date: law && hasFullDate(law) ? law.date!.slice(0, 10) : "",
    issuer: law?.issuer ?? "",
    areas: law?.areas ?? [],
    source: law?.source ?? "",
    status: law?.status ?? ("In force" as NonNullable<LawText["status"]>),
    note: law?.note ?? "",
    sample: law?.sample ?? false,
  }));
  const [paste, setPaste] = useState("");
  const [pasteLang, setPasteLang] = useState<"auto" | "km" | "en">("auto");
  const set = <K extends keyof typeof f>(k: K, v: (typeof f)[K]) => setF((x) => ({ ...x, [k]: v }));
  const parsed = useMemo(() => parseArticles(paste), [paste]);
  const khmer = pasteLang === "auto" ? parsed.khmer : pasteLang === "km";

  const save = () => {
    if (!f.title.trim() && !f.titleKh.trim()) {
      toast.error(t("Add a title in Khmer or English"));
      return;
    }
    if (f.year && !/^\d{4}$/.test(f.year)) {
      toast.error(t("Write the year as four digits, for example 2007"));
      return;
    }
    const now = new Date().toISOString();
    const date = f.date || f.year || undefined;
    const base: LawText = law ?? { id: uid("lw"), createdAt: now, createdBy: me?.id, kind: f.kind, title: "", titleKh: "", areas: [], articles: [] };
    const next: LawText = {
      ...base,
      kind: f.kind,
      title: f.title.trim(),
      titleKh: f.titleKh.trim(),
      shortName: f.shortName.trim() || undefined,
      shortNameKh: f.shortNameKh.trim() || undefined,
      number: f.number.trim() || undefined,
      date,
      issuer: f.issuer.trim() || undefined,
      areas: f.areas,
      source: f.source.trim() || undefined,
      status: f.status,
      note: f.note.trim() || undefined,
      sample: law ? f.sample || undefined : undefined,
      articles: law ? law.articles : toArticles(parsed.articles, khmer),
      updatedAt: law ? now : undefined,
    };
    if (!upsert("laws", next)) return;
    toast.success(law ? t("Law saved") : t("{name} added to the library", { name: lawName(next, "en") }));
    onOpenChange(false);
    if (!law) navigate(lawHref(next.id));
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-2xl">
        <DialogHeader>
          <DialogTitle>{law ? t("Edit law") : t("Add a law")}</DialogTitle>
          <DialogDescription>{t("Enter the details as they appear in the Royal Gazette.")}</DialogDescription>
        </DialogHeader>
        <div className="grid gap-4">
          <div className="grid gap-4 sm:grid-cols-2">
            <Field label="Kind of text">
              <Select value={f.kind} onValueChange={(v) => set("kind", v as LawKind)}>
                <SelectTrigger className="w-full">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {LAW_KINDS.map((k) => (
                    <SelectItem key={k} value={k}>
                      {t(k)}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </Field>
            <Field label="Status">
              <Select value={f.status} onValueChange={(v) => set("status", v as NonNullable<LawText["status"]>)}>
                <SelectTrigger className="w-full">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {LAW_STATUSES.map((s) => (
                    <SelectItem key={s} value={s}>
                      {t(s)}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </Field>
            <Field label="Title in Khmer" htmlFor="law-title-kh">
              <Input
                id="law-title-kh"
                lang="km"
                className="font-khmer"
                value={f.titleKh}
                onChange={(e) => set("titleKh", e.target.value)}
                placeholder="ច្បាប់ស្ដីពី…"
              />
            </Field>
            <Field label="Title in English" htmlFor="law-title">
              <Input id="law-title" value={f.title} onChange={(e) => set("title", e.target.value)} placeholder={t("Law on …")} />
            </Field>
            <Field
              label={
                <>
                  {t("Short name in Khmer")} <Optional />
                </>
              }
              hint="Used in citations."
              htmlFor="law-short-kh"
            >
              <Input id="law-short-kh" lang="km" className="font-khmer" value={f.shortNameKh} onChange={(e) => set("shortNameKh", e.target.value)} />
            </Field>
            <Field
              label={
                <>
                  {t("Short name in English")} <Optional />
                </>
              }
              hint="Used in citations, e.g. Civil Code."
              htmlFor="law-short"
            >
              <Input id="law-short" value={f.shortName} onChange={(e) => set("shortName", e.target.value)} />
            </Field>
            <Field
              label={
                <>
                  {t("Official number")} <Optional />
                </>
              }
              htmlFor="law-number"
            >
              <Input id="law-number" value={f.number} onChange={(e) => set("number", e.target.value)} placeholder="NS/RKM/…" className="font-mono" />
            </Field>
            <Field
              label={
                <>
                  {t("Issued by")} <Optional />
                </>
              }
              htmlFor="law-issuer"
            >
              <Input id="law-issuer" value={f.issuer} onChange={(e) => set("issuer", e.target.value)} placeholder={t("National Assembly")} />
            </Field>
            <Field
              label={
                <>
                  {t("Year")} <Optional />
                </>
              }
              htmlFor="law-year"
            >
              <Input
                id="law-year"
                inputMode="numeric"
                maxLength={4}
                value={f.year}
                onChange={(e) => set("year", e.target.value.replace(/\D/g, ""))}
                className="tabular-nums"
              />
            </Field>
            <Field
              label={
                <>
                  {t("Date promulgated")} <Optional />
                </>
              }
              hint="Leave empty if you only know the year."
              htmlFor="law-date"
            >
              <Input
                id="law-date"
                type="date"
                value={f.date}
                onChange={(e) => setF((x) => ({ ...x, date: e.target.value, year: e.target.value ? e.target.value.slice(0, 4) : x.year }))}
              />
            </Field>
          </div>
          <Field label="Used for" hint="Case and contract types this text is mostly used for. The editor's law panel suggests it for those matters.">
            <div className="flex flex-wrap gap-1.5" role="group" aria-label={t("Used for")}>
              {AREAS.map((a) => {
                const on = f.areas.includes(a);
                return (
                  <button
                    key={a}
                    type="button"
                    aria-pressed={on}
                    onClick={() => set("areas", on ? f.areas.filter((x) => x !== a) : [...f.areas, a])}
                    className={cn(
                      "cursor-pointer rounded-full border px-2.5 py-1 text-xs transition-colors",
                      on ? "border-primary bg-primary text-primary-foreground" : "bg-card hover:bg-accent"
                    )}
                  >
                    {t(a)}
                    {(a === "Labor" || a === "Employment") && <span className="sr-only"> ({t(a === "Labor" ? "case" : "contract")})</span>}
                  </button>
                );
              })}
            </div>
          </Field>
          <div className="grid gap-4 sm:grid-cols-2">
            <Field
              label={
                <>
                  {t("Source")} <Optional />
                </>
              }
              htmlFor="law-source"
            >
              <Input id="law-source" value={f.source} onChange={(e) => set("source", e.target.value)} placeholder={t("Royal Gazette")} />
            </Field>
            <Field
              label={
                <>
                  {t("Note")} <Optional />
                </>
              }
              htmlFor="law-note"
            >
              <Input id="law-note" value={f.note} onChange={(e) => set("note", e.target.value)} />
            </Field>
          </div>
          {law?.sample && (
            <label className="flex items-start gap-3 rounded-md border p-3 text-sm">
              <Switch checked={f.sample} onCheckedChange={(v) => set("sample", v)} className="mt-0.5" />
              <span>
                <span className="font-medium">{t("Sample entry")}</span>
                <span className="block text-muted-foreground">{t("Turn off once the articles hold the official text.")}</span>
              </span>
            </label>
          )}
          {!law && (
            <div className="grid gap-2 border-t pt-4">
              <h3 className="text-sm font-medium">
                {t("Articles")} <Optional />
              </h3>
              <PasteBox value={paste} onChange={setPaste} lang={pasteLang} onLang={setPasteLang} />
              {paste.trim() && <PastePreview parsed={parsed.articles} skipped={parsed.skipped} khmer={khmer} />}
              <p className="text-xs text-muted-foreground">{t("You can also add articles one by one on the law's page after saving.")}</p>
            </div>
          )}
        </div>
        <DialogFooter>
          <Button variant="outline" onClick={() => onOpenChange(false)}>
            {t("Cancel")}
          </Button>
          <Button onClick={save}>
            {law ? t("Save") : parsed.articles.length ? t("Add law with {n} articles", { n: parsed.articles.length }) : t("Add law")}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

function PasteBox({
  value,
  onChange,
  lang,
  onLang,
}: {
  value: string;
  onChange: (v: string) => void;
  lang: "auto" | "km" | "en";
  onLang: (v: "auto" | "km" | "en") => void;
}) {
  const t = useT();
  return (
    <div className="grid gap-2">
      <Textarea
        value={value}
        onChange={(e) => onChange(e.target.value)}
        rows={7}
        className="max-h-72 font-khmer leading-7"
        aria-label={t("Paste the text of the law")}
        placeholder={t(
          'Paste the text. Each line that starts with "Article 12" or "មាត្រា ១២" starts a new article. Lines such as "Chapter 2" or "ជំពូកទី២" set the chapter.'
        )}
      />
      <div className="flex flex-wrap items-center gap-2 text-sm">
        <span className="text-muted-foreground">{t("Text language")}</span>
        <Select value={lang} onValueChange={(v) => onLang(v as "auto" | "km" | "en")}>
          <SelectTrigger size="sm" className="w-44" aria-label={t("Text language")}>
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="auto">{t("Detect")}</SelectItem>
            <SelectItem value="km">{t("Khmer")}</SelectItem>
            <SelectItem value="en">{t("English")}</SelectItem>
          </SelectContent>
        </Select>
      </div>
    </div>
  );
}

function PastePreview({
  parsed,
  skipped,
  khmer,
  status,
}: {
  parsed: ParsedArticle[];
  skipped: string;
  khmer: boolean;
  /** For pasting into an existing law: what happens to each article. */
  status?: (p: ParsedArticle) => string;
}) {
  const t = useT();
  if (parsed.length === 0)
    return (
      <p className="rounded-md bg-muted px-3 py-2 text-sm text-muted-foreground">
        {t('No articles found yet. Start each article on a new line with "Article" or "មាត្រា" and its number.')}
      </p>
    );
  return (
    <div className="grid gap-2">
      <p className="text-sm">{t("Preview: {n} articles, {lang} text", { n: parsed.length, lang: khmer ? t("Khmer") : t("English") })}</p>
      {skipped && <p className="text-xs text-muted-foreground">{t("Text before the first article is left out.")}</p>}
      <ul className="max-h-64 divide-y overflow-y-auto rounded-md border">
        {parsed.map((p, i) => (
          <li key={i} className="grid gap-0.5 px-3 py-2 text-sm">
            <div className="flex flex-wrap items-baseline gap-x-2">
              <span className="font-medium tabular-nums">{khmer ? `មាត្រា ${p.number}` : `Article ${p.number}`}</span>
              {p.heading && <span className={cn(khmer && "font-khmer")}>{p.heading}</span>}
              {status && <span className="ml-auto text-xs text-muted-foreground">{status(p)}</span>}
            </div>
            {p.part && <span className={cn("text-xs text-muted-foreground", khmer && "font-khmer")}>{p.part}</span>}
            <span className={cn("line-clamp-2 text-muted-foreground", khmer && "font-khmer leading-6")}>{p.text || t("No text")}</span>
          </li>
        ))}
      </ul>
    </div>
  );
}

/** Paste many articles into an existing law. Numbers that already exist get the pasted language's text added. */
function PasteArticlesDialog({ law, open, onOpenChange }: { law: LawText; open: boolean; onOpenChange: (v: boolean) => void }) {
  const t = useT();
  const { upsert } = useDB();
  const [paste, setPaste] = useState("");
  const [pasteLang, setPasteLang] = useState<"auto" | "km" | "en">("auto");
  const parsed = useMemo(() => parseArticles(paste), [paste]);
  const khmer = pasteLang === "auto" ? parsed.khmer : pasteLang === "km";
  const existing = (p: ParsedArticle) => law.articles.find((a) => hasNumber(a) && a.number === p.number);
  const status = (p: ParsedArticle) => {
    const ex = existing(p);
    if (!ex) return t("New");
    const has = khmer ? ex.textKh : ex.textEn;
    return has
      ? t("Replaces the {lang} text", { lang: khmer ? t("Khmer") : t("English") })
      : t("Adds the {lang} text", { lang: khmer ? t("Khmer") : t("English") });
  };

  const save = () => {
    if (!parsed.articles.length) return;
    let articles = [...law.articles];
    let added = 0;
    let updated = 0;
    for (const p of parsed.articles) {
      const ex = articles.find((a) => hasNumber(a) && a.number === p.number);
      if (ex) {
        const patchA: Partial<LawArticle> = khmer
          ? { textKh: p.text, ...(p.heading ? { headingKh: p.heading } : {}), ...(p.part && !ex.partKh ? { partKh: p.part } : {}) }
          : { textEn: p.text, ...(p.heading ? { heading: p.heading } : {}), ...(p.part && !ex.part ? { part: p.part } : {}) };
        articles = articles.map((a) => (a.id === ex.id ? { ...a, ...patchA } : a));
        updated++;
      } else {
        articles = insertArticle(articles, toArticles([p], khmer)[0]);
        added++;
      }
    }
    if (!upsert("laws", { ...law, articles, updatedAt: new Date().toISOString() })) return;
    toast.success(t("{added} articles added, {updated} updated", { added, updated }));
    onOpenChange(false);
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-2xl">
        <DialogHeader>
          <DialogTitle>{t("Paste articles")}</DialogTitle>
          <DialogDescription>
            {t("Paste the Khmer or English text. Articles whose number already exists get this language's text; the rest are added.")}
          </DialogDescription>
        </DialogHeader>
        <PasteBox value={paste} onChange={setPaste} lang={pasteLang} onLang={setPasteLang} />
        {paste.trim() && <PastePreview parsed={parsed.articles} skipped={parsed.skipped} khmer={khmer} status={status} />}
        <DialogFooter>
          <Button variant="outline" onClick={() => onOpenChange(false)}>
            {t("Cancel")}
          </Button>
          <Button onClick={save} disabled={!parsed.articles.length}>
            {t("Save {n} articles", { n: parsed.articles.length })}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

function ArticleDialog({ law, article, open, onOpenChange }: { law: LawText; article?: LawArticle; open: boolean; onOpenChange: (v: boolean) => void }) {
  const t = useT();
  const { lang } = useLang();
  const { upsert } = useDB();
  const [f, setF] = useState(() => ({
    number: article && hasNumber(article) ? article.number : "",
    part: article?.part ?? "",
    partKh: article?.partKh ?? "",
    heading: article?.heading ?? "",
    headingKh: article?.headingKh ?? "",
    textKh: article?.textKh ?? "",
    textEn: article?.textEn ?? "",
  }));
  const set = (k: keyof typeof f, v: string) => setF((x) => ({ ...x, [k]: v }));
  const number = f.number.trim().replace(/[០-៩]/g, (d) => String("០១២៣៤៥៦៧៨៩".indexOf(d)));
  const clash = number && law.articles.some((a) => a.id !== article?.id && hasNumber(a) && a.number === number);

  const save = () => {
    if (!f.textKh.trim() && !f.textEn.trim() && !f.heading.trim() && !f.headingKh.trim()) {
      toast.error(t("Add the article's text in Khmer or English"));
      return;
    }
    const next: LawArticle = {
      id: article?.id ?? uid("la"),
      number: number || "—",
      part: f.part.trim() || undefined,
      partKh: f.partKh.trim() || undefined,
      heading: f.heading.trim() || undefined,
      headingKh: f.headingKh.trim() || undefined,
      textKh: f.textKh.trim() || undefined,
      textEn: f.textEn.trim() || undefined,
    };
    const articles = article ? law.articles.map((a) => (a.id === article.id ? next : a)) : insertArticle(law.articles, next);
    if (!upsert("laws", { ...law, articles, updatedAt: new Date().toISOString() })) return;
    toast.success(article ? t("Article saved") : t("Article added"));
    onOpenChange(false);
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-3xl">
        <DialogHeader>
          <DialogTitle>{article ? t("Edit article") : t("Add an article")}</DialogTitle>
          <DialogDescription className={cn(lang === "km" && "font-khmer")}>{lawTitle(law, lang)}</DialogDescription>
        </DialogHeader>
        <div className="grid gap-4">
          <div className="grid gap-4 sm:grid-cols-[140px_1fr_1fr]">
            <Field label="Article number" hint={clash ? "Another article has this number." : "Leave empty if it has none."} htmlFor="art-number">
              <Input
                id="art-number"
                value={f.number}
                onChange={(e) => set("number", e.target.value)}
                placeholder="336"
                className="tabular-nums"
                aria-invalid={!!clash}
              />
            </Field>
            <Field
              label={
                <>
                  {t("Chapter or part in Khmer")} <Optional />
                </>
              }
              htmlFor="art-part-kh"
            >
              <Input id="art-part-kh" lang="km" className="font-khmer" value={f.partKh} onChange={(e) => set("partKh", e.target.value)} />
            </Field>
            <Field
              label={
                <>
                  {t("Chapter or part in English")} <Optional />
                </>
              }
              htmlFor="art-part"
            >
              <Input id="art-part" value={f.part} onChange={(e) => set("part", e.target.value)} />
            </Field>
          </div>
          <div className="grid gap-4 md:grid-cols-2">
            <Field
              label={
                <>
                  {t("Heading in Khmer")} <Optional />
                </>
              }
              htmlFor="art-h-kh"
            >
              <Input id="art-h-kh" lang="km" className="font-khmer" value={f.headingKh} onChange={(e) => set("headingKh", e.target.value)} />
            </Field>
            <Field
              label={
                <>
                  {t("Heading in English")} <Optional />
                </>
              }
              htmlFor="art-h"
            >
              <Input id="art-h" value={f.heading} onChange={(e) => set("heading", e.target.value)} />
            </Field>
            <Field label="Text in Khmer" htmlFor="art-kh">
              <Textarea id="art-kh" lang="km" rows={9} className="font-khmer leading-7" value={f.textKh} onChange={(e) => set("textKh", e.target.value)} />
            </Field>
            <Field label="Text in English" htmlFor="art-en">
              <Textarea id="art-en" rows={9} className="leading-6" value={f.textEn} onChange={(e) => set("textEn", e.target.value)} />
            </Field>
          </div>
        </div>
        <DialogFooter>
          <Button variant="outline" onClick={() => onOpenChange(false)}>
            {t("Cancel")}
          </Button>
          <Button onClick={save}>{article ? t("Save") : t("Add article")}</Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

/** Adds a reference to this law (or one of its articles) to a case or contract the person can edit. */
function LinkMatterDialog({ law, articleId, open, onOpenChange }: { law: LawText; articleId?: string; open: boolean; onOpenChange: (v: boolean) => void }) {
  const t = useT();
  const { lang } = useLang();
  const { db, patch, me } = useDB();
  const [matter, setMatter] = useState("");
  const [article, setArticle] = useState(articleId ?? "__law");
  const [note, setNote] = useState("");
  // Open matters first; closed cases and expired contracts can still be linked.
  const openCases = [...db.cases].sort((a, b) => Number(a.status === "Closed") - Number(b.status === "Closed"));
  const openContracts = [...db.contracts].sort((a, b) => Number(a.status === "Expired") - Number(b.status === "Expired"));

  const save = () => {
    const [type, id] = matter.split(":");
    const m = type === "case" ? db.cases.find((c) => c.id === id) : db.contracts.find((c) => c.id === id);
    if (!m) {
      toast.error(t("Choose a case or contract"));
      return;
    }
    const aId = article === "__law" ? undefined : article;
    const refs = m.lawRefs ?? [];
    if (refs.some((r) => r.lawId === law.id && (r.articleId ?? "") === (aId ?? ""))) {
      toast(t("Already linked to {ref}", { ref: m.ref }));
      return;
    }
    const ref: LawRef = { id: uid("lr"), lawId: law.id, articleId: aId, note: note.trim() || undefined, by: me?.id, at: new Date().toISOString() };
    if (!patch(type === "case" ? "cases" : "contracts", m.id, { lawRefs: [...refs, ref] })) return;
    toast.success(t("Linked to {ref}", { ref: m.ref }));
    onOpenChange(false);
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-lg">
        <DialogHeader>
          <DialogTitle>{t("Link to a matter")}</DialogTitle>
          <DialogDescription>{t("The team sees linked laws on the case or contract, and in the editor's law panel.")}</DialogDescription>
        </DialogHeader>
        <div className="grid gap-4">
          <Field label="Case or contract">
            <Select value={matter} onValueChange={setMatter}>
              <SelectTrigger className="w-full" aria-label={t("Case or contract")}>
                <SelectValue placeholder={t("Choose a case or contract")} />
              </SelectTrigger>
              <SelectContent>
                {openCases.length > 0 && (
                  <SelectGroup>
                    <SelectLabel>{t("Cases")}</SelectLabel>
                    {openCases.map((c) => (
                      <SelectItem key={c.id} value={`case:${c.id}`}>
                        <span className="font-mono text-xs text-muted-foreground">{c.ref}</span> <span className="truncate">{c.title}</span>
                      </SelectItem>
                    ))}
                  </SelectGroup>
                )}
                {openContracts.length > 0 && (
                  <SelectGroup>
                    <SelectLabel>{t("Contracts")}</SelectLabel>
                    {openContracts.map((c) => (
                      <SelectItem key={c.id} value={`contract:${c.id}`}>
                        <span className="font-mono text-xs text-muted-foreground">{c.ref}</span> <span className="truncate">{c.title}</span>
                      </SelectItem>
                    ))}
                  </SelectGroup>
                )}
              </SelectContent>
            </Select>
          </Field>
          <Field label="Article">
            <Select value={article} onValueChange={setArticle}>
              <SelectTrigger className="w-full" aria-label={t("Article")}>
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="__law">{t("The whole law")}</SelectItem>
                {law.articles.map((a) => (
                  <SelectItem key={a.id} value={a.id}>
                    <span className={cn(lang === "km" && "font-khmer")}>{[articleNo(a, lang), articleHeading(a, lang)].filter(Boolean).join(" · ")}</span>
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </Field>
          <Field
            label={
              <>
                {t("Note")} <Optional />
              </>
            }
            hint="Why it matters for this matter, e.g. the notice period the other side missed."
            htmlFor="link-note"
          >
            <Input id="link-note" value={note} onChange={(e) => setNote(e.target.value)} />
          </Field>
        </div>
        <DialogFooter>
          <Button variant="outline" onClick={() => onOpenChange(false)}>
            {t("Cancel")}
          </Button>
          <Button onClick={save} disabled={!matter}>
            <Link2 /> {t("Link")}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
