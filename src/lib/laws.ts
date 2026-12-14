// Law library helpers: search (Khmer and English, accent- and space-insensitive), snippets with
// highlight ranges, citations, the "recently viewed" list and splitting pasted text into articles.
import { khNum } from "./format";
import type { DB, DocLang, LawArticle, LawRef, LawText } from "./types";

/* ---------- normalising ---------- */

const KH_DIGITS = "០១២៣៤៥៦៧៨៩";
// Spaces, zero-width spaces/joiners and the Khmer word separators that are typed between words.
const SKIP = /[\s​‌‍⁠﻿]/;

/**
 * Folds one character for search: lower case, Latin accents dropped, Khmer digits to 0–9.
 * Khmer vowel signs and the coeng are kept (they are combining marks, but part of the word).
 */
function fold(ch: string, keepSpace = false): string {
  if (SKIP.test(ch)) return keepSpace && /\s/.test(ch) ? " " : "";
  const k = KH_DIGITS.indexOf(ch);
  if (k >= 0) return String(k);
  const code = ch.codePointAt(0) ?? 0;
  if (code >= 0x1780 && code <= 0x19ff) return ch; // Khmer block: unchanged
  return ch.normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase();
}

/** The folded text plus, for each folded character, the index of the original character it came from. */
function foldWithMap(s: string): { text: string; map: number[] } {
  let text = "";
  const map: number[] = [];
  for (let i = 0; i < s.length; i++) {
    const f = fold(s[i]);
    for (const c of f) {
      text += c;
      map.push(i);
    }
  }
  return { text, map };
}

export function normalize(s: string | undefined): string {
  if (!s) return "";
  let out = "";
  for (const ch of s) out += fold(ch);
  return out;
}

/** Like normalize, but spaces are kept (as single spaces), so Latin words can be matched from their start. */
function normalizeSpaced(s: string): string {
  let out = "";
  for (const ch of s) out += fold(ch, true);
  return " " + out.replace(/[^\p{L}\p{N}\p{M}]+/gu, " ").trim() + " ";
}

const LATIN_TERM = /^[a-z0-9]+$/;

/** A Latin-script term should start a word ("lease" doesn't match "release"); Khmer is written without spaces, so any part matches. */
function startsWord(prevChar: string | undefined) {
  return !prevChar || !/[a-z0-9]/i.test(prevChar);
}

/** A searchable form of some text: folded without spaces, and folded with spaces. */
interface Hay {
  flat: string;
  spaced: string;
}
function hay(s: string): Hay {
  return { flat: normalize(s), spaced: normalizeSpaced(s) };
}
function hayHas(h: Hay, term: string) {
  if (!LATIN_TERM.test(term)) return h.flat.includes(term);
  // At the start of a word, or across a space the person left out ("civilcode").
  return h.spaced.includes(" " + term) || (h.flat.includes(term) && !h.spaced.includes(term));
}

/** Splits a search box value into folded terms. Each term must match; spaces inside the text don't matter. */
export function searchTerms(q: string): string[] {
  return q
    .split(/\s+/)
    .map((x) => normalize(x.replace(/^[("“'.,:;]+|[)"”'.,:;]+$/g, "")))
    .filter(Boolean);
}

/** Ranges [start, end) in the original string where any of the terms appear. */
export function matchRanges(s: string | undefined, terms: string[]): [number, number][] {
  if (!s || terms.length === 0) return [];
  const { text, map } = foldWithMap(s);
  const out: [number, number][] = [];
  for (const term of terms) {
    let from = 0;
    const latin = LATIN_TERM.test(term);
    while (term && from <= text.length) {
      const i = text.indexOf(term, from);
      if (i < 0) break;
      if (!latin || startsWord(s[map[i] - 1])) out.push([map[i], map[i + term.length - 1] + 1]);
      from = i + term.length;
    }
  }
  out.sort((a, b) => a[0] - b[0]);
  // Merge overlaps.
  const merged: [number, number][] = [];
  for (const r of out) {
    const last = merged[merged.length - 1];
    if (last && r[0] <= last[1]) last[1] = Math.max(last[1], r[1]);
    else merged.push([...r]);
  }
  return merged;
}

/** Splits text into plain and highlighted pieces. */
export function highlightParts(s: string, terms: string[]): { text: string; hit: boolean }[] {
  const ranges = matchRanges(s, terms);
  if (!ranges.length) return [{ text: s, hit: false }];
  const parts: { text: string; hit: boolean }[] = [];
  let at = 0;
  for (const [a, b] of ranges) {
    if (a > at) parts.push({ text: s.slice(at, a), hit: false });
    parts.push({ text: s.slice(a, b), hit: true });
    at = b;
  }
  if (at < s.length) parts.push({ text: s.slice(at), hit: false });
  return parts;
}

/** A short window of text around the first match, with ellipses where it was cut. */
export function snippet(s: string | undefined, terms: string[], radius = 70): string {
  if (!s) return "";
  const ranges = matchRanges(s, terms);
  if (!ranges.length) return s.length > radius * 2 ? s.slice(0, radius * 2).trimEnd() + "…" : s;
  const [a, b] = ranges[0];
  const start = Math.max(0, a - radius);
  const end = Math.min(s.length, b + radius);
  return (start > 0 ? "…" : "") + s.slice(start, end).trim() + (end < s.length ? "…" : "");
}

/* ---------- searching ---------- */

const ARTICLE_WORDS = new Set(["article", "art", "arts", "articles", "មាត្រា"]);

export function hasNumber(a: Pick<LawArticle, "number">) {
  const n = a.number?.trim();
  return !!n && n !== "—" && n !== "-";
}

function lawHay(l: LawText) {
  return hay([l.title, l.titleKh, l.shortName, l.shortNameKh, l.number, l.issuer, l.kind, l.note].filter(Boolean).join(" "));
}

function articleHay(a: LawArticle) {
  const num = hasNumber(a) ? `${a.number} ${khNum(a.number)}` : "";
  return hay([num, a.part, a.partKh, a.heading, a.headingKh, a.textKh, a.textEn].filter(Boolean).join(" "));
}

export interface ArticleHit {
  law: LawText;
  article: LawArticle;
  /** Higher is better. */
  score: number;
}

export interface LawSearch {
  terms: string[];
  laws: LawText[];
  articles: ArticleHit[];
}

/**
 * Finds laws whose titles, short names, number or issuer match every term, and articles whose
 * number, heading, part or text (Khmer or English) match. Terms that only name the law (e.g.
 * "labour") narrow the article results to that law. "Article 67", "art 67" and "មាត្រា ៦៧" all work.
 */
export function searchLaws(laws: LawText[], q: string): LawSearch {
  const raw = searchTerms(q);
  // Words like "article" only say what is looked for; the number that follows is what matters.
  const terms = raw.filter((x) => !ARTICLE_WORDS.has(x));
  if (!terms.length) return { terms: [], laws: [], articles: [] };
  const lawHits: { law: LawText; score: number }[] = [];
  const articles: ArticleHit[] = [];
  const hays = laws.map((law) => ({ law, h: lawHay(law) }));
  for (const { law, h } of hays) {
    if (!terms.every((x) => hayHas(h, x))) continue;
    const title = normalize(`${law.shortName ?? ""} ${law.title} ${law.shortNameKh ?? ""} ${law.titleKh}`);
    lawHits.push({ law, score: terms.reduce((s, x) => s + (title.startsWith(x) ? 3 : title.includes(x) ? 2 : 1), 0) });
  }
  // When the words name a law ("civil code"), only articles that hold every word themselves are listed,
  // so other codes' articles that mention "civil" don't crowd the results.
  const namesALaw = lawHits.length > 0;
  for (const { law, h: lh } of hays) {
    for (const article of law.articles) {
      const ah = articleHay(article);
      const own = terms.filter((x) => hayHas(ah, x));
      if (!own.length) continue;
      if (namesALaw ? own.length < terms.length : !terms.every((x) => own.includes(x) || hayHas(lh, x))) continue;
      let score = own.length;
      if (hasNumber(article) && terms.includes(normalize(article.number))) score += 5;
      const head = normalize(`${article.heading ?? ""} ${article.headingKh ?? ""}`);
      score += own.filter((x) => head.includes(x)).length * 2;
      articles.push({ law, article, score });
    }
  }
  lawHits.sort((a, b) => b.score - a.score);
  articles.sort((a, b) => b.score - a.score);
  return { terms, laws: lawHits.map((x) => x.law), articles };
}

/* ---------- display ---------- */

/** The year a law was made, from its date ("2007" or "2007-12-08"). */
export function lawYear(l: Pick<LawText, "date">): string {
  const m = l.date?.match(/^(\d{4})/);
  return m ? m[1] : "";
}

/** True when the law's date is a full date rather than a year alone. */
export function hasFullDate(l: Pick<LawText, "date">) {
  return !!l.date && /^\d{4}-\d{2}-\d{2}/.test(l.date);
}

export function lawName(l: Pick<LawText, "title" | "titleKh" | "shortName" | "shortNameKh">, lang: "en" | "km") {
  return lang === "km" ? l.shortNameKh || l.titleKh || l.shortName || l.title : l.shortName || l.title || l.shortNameKh || l.titleKh;
}

export function lawTitle(l: Pick<LawText, "title" | "titleKh">, lang: "en" | "km") {
  return lang === "km" ? l.titleKh || l.title : l.title || l.titleKh;
}

export function articleHeading(a: LawArticle, lang: "en" | "km") {
  return lang === "km" ? a.headingKh || a.heading || "" : a.heading || a.headingKh || "";
}

export function articleText(a: LawArticle, lang: "en" | "km") {
  return lang === "km" ? a.textKh || a.textEn || "" : a.textEn || a.textKh || "";
}

/** True when Khmer letters make up most of the text. */
export function isKhmer(s: string) {
  const kh = (s.match(/[ក-៿]/g) ?? []).length;
  const lat = (s.match(/[A-Za-z]/g) ?? []).length;
  return kh > 0 && kh >= lat;
}

/* ---------- citations ---------- */

/** "Article 67 of the Labour Law" / "មាត្រា ៦៧ នៃច្បាប់ស្ដីពីការងារ". Without an article number, the law and the article heading. */
export function citation(law: LawText, article: LawArticle | undefined, lang: "en" | "km"): string {
  if (lang === "km") {
    const name = law.shortNameKh || law.titleKh || law.shortName || law.title;
    if (!article) return name;
    if (hasNumber(article)) return `មាត្រា ${khNum(article.number)} នៃ${name}`;
    const h = article.headingKh || article.heading;
    return h ? `${name} (${h})` : name;
  }
  const name = law.shortName || law.title || law.shortNameKh || law.titleKh;
  const the = /^(the |sub-decree|royal|prakas|circular|decision|[0-9])/i.test(name) ? "" : "the ";
  if (!article) return name;
  if (hasNumber(article)) return `Article ${article.number} of ${the}${name}`;
  const h = article.heading || article.headingKh;
  return h ? `${name} (${h})` : name;
}

/** The citation in a document's language: Khmer only, or Khmer followed by English. */
export function docCitation(law: LawText, article: LawArticle | undefined, docLang: DocLang | "en"): string {
  if (docLang === "en") return citation(law, article, "en");
  const km = citation(law, article, "km");
  if (docLang !== "km-en") return km;
  const en = citation(law, article, "en");
  // "មាត្រា ៦៧ នៃ… (Article 67 of …)"; without a number the two already end in brackets, so a slash reads better.
  return article && !hasNumber(article) ? `${km} / ${en}` : `${km} (${en})`;
}

function esc(s: string) {
  return s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
}

/** Inline citation for the editor, inserted where the cursor is. */
export function citationHTML(law: LawText, article: LawArticle | undefined, docLang: DocLang | "en"): string {
  return esc(docCitation(law, article, docLang)) + " ";
}

/** The article text as a quote, with its citation, for the editor. Only for official (non-sample) entries. */
export function articleQuoteHTML(law: LawText, article: LawArticle, docLang: DocLang | "en"): string {
  const kh = article.textKh?.trim();
  const en = article.textEn?.trim();
  const body =
    docLang === "en"
      ? en || kh || ""
      : docLang === "km-en"
        ? [kh, en]
            .filter(Boolean)
            .map((x) => esc(x!))
            .join("<br>")
        : kh || en || "";
  const text = docLang === "km-en" ? body : esc(body);
  return `<blockquote><p><strong>${esc(docCitation(law, article, docLang))}</strong></p><p><em>${text}</em></p></blockquote><p></p>`;
}

/* ---------- references from matters ---------- */

export interface MatterRef {
  parentType: "case" | "contract";
  parentId: string;
  ref: string;
  title: string;
  lawRef: LawRef;
}

/** Every case and contract reference to laws, for the matters in this (already scoped) database. */
export function matterRefs(db: DB): MatterRef[] {
  const out: MatterRef[] = [];
  for (const c of db.cases) for (const r of c.lawRefs ?? []) out.push({ parentType: "case", parentId: c.id, ref: c.ref, title: c.title, lawRef: r });
  for (const c of db.contracts) for (const r of c.lawRefs ?? []) out.push({ parentType: "contract", parentId: c.id, ref: c.ref, title: c.title, lawRef: r });
  return out;
}

/** "#law-<lawId>" or "#law-<lawId>~<articleId>" without the hash. */
export function lawHref(lawId: string, articleId?: string) {
  return articleId ? `law-${lawId}~${articleId}` : `law-${lawId}`;
}

/* ---------- recently viewed ---------- */

const RECENT_KEY = "sala-law-recent";

export function readRecentLaws(): string[] {
  try {
    const v = JSON.parse(window.localStorage.getItem(RECENT_KEY) ?? "[]");
    return Array.isArray(v) ? v.filter((x) => typeof x === "string") : [];
  } catch {
    return [];
  }
}

export function pushRecentLaw(id: string) {
  try {
    const next = [id, ...readRecentLaws().filter((x) => x !== id)].slice(0, 8);
    window.localStorage.setItem(RECENT_KEY, JSON.stringify(next));
  } catch {
    /* ignore */
  }
}

/* ---------- pasting many articles ---------- */

export interface ParsedArticle {
  number: string;
  heading?: string;
  text: string;
  part?: string;
}

export interface ParsedPaste {
  articles: ParsedArticle[];
  /** Text before the first "Article N" line, which is left out. */
  skipped: string;
  khmer: boolean;
}

const ARTICLE_LINE = /^\s*(?:article|art\.?|មាត្រា)\s*([0-9០-៩]+(?:\s*(?:bis|ter|quater|ថ្មី|new))?)\s*(?:[.:\-–—)]\s*)?(.*)$/i;
const PART_LINE = /^(?:(?:book|part|title|chapter|section)\s+(?:[0-9]+|[IVXLC]+)\b|(?:គន្ថី|ភាគ|លន្តិកៈ|ជំពូក|ផ្នែក|កថាភាគ)\s*(?:ទី)?\s*[0-9០-៩])/i;

function toLatinDigits(s: string) {
  return s.replace(/[០-៩]/g, (d) => String(KH_DIGITS.indexOf(d)));
}

/**
 * Splits pasted text into articles at lines that start with "Article N", "Art. N" or "មាត្រា N".
 * A short rest of that line followed by more lines is read as the heading. Lines such as
 * "Chapter 2: Lease" or "ជំពូកទី២" set the part for the articles after them.
 */
export function parseArticles(input: string): ParsedPaste {
  const lines = input.replace(/\r\n?/g, "\n").split("\n");
  const out: (ParsedArticle & { body: string[]; rest: string })[] = [];
  const skipped: string[] = [];
  let part: string | undefined;
  for (const line of lines) {
    const m = line.match(ARTICLE_LINE);
    if (m) {
      out.push({ number: toLatinDigits(m[1]).replace(/\s+/g, " ").trim(), rest: m[2].trim(), body: [], text: "", part });
      continue;
    }
    const trimmed = line.trim();
    if (trimmed && trimmed.length <= 90 && PART_LINE.test(trimmed)) {
      part = trimmed;
      continue;
    }
    if (out.length) out[out.length - 1].body.push(line);
    else if (trimmed) skipped.push(trimmed);
  }
  const articles = out.map(({ rest, body, ...a }) => {
    const bodyText = body
      .join("\n")
      .replace(/\n{3,}/g, "\n\n")
      .trim();
    if (rest && bodyText && rest.length <= 90) return { ...a, heading: rest.replace(/[.:]$/, ""), text: bodyText };
    return { ...a, text: [rest, bodyText].filter(Boolean).join("\n").trim() };
  });
  return { articles, skipped: skipped.join(" "), khmer: isKhmer(input) };
}

/* ---------- small display helpers ---------- */

/** "Article 67" / "មាត្រា ៦៧", or "" when the entry has no article number. */
export function articleNo(a: Pick<LawArticle, "number">, lang: "en" | "km") {
  if (!hasNumber(a)) return "";
  return lang === "km" ? `មាត្រា ${khNum(a.number)}` : `Article ${a.number}`;
}

/** Guesses whether a document is Khmer only or Khmer and English, from how much Latin text it holds. */
export function guessDocLang(html: string): DocLang {
  const text = html.replace(/<[^>]+>/g, " ");
  const kh = (text.match(/[ក-៿]/g) ?? []).length;
  const lat = (text.match(/[A-Za-z]/g) ?? []).length;
  return lat > kh * 0.25 ? "km-en" : "km";
}

/** Keeps articles in reading order: a numbered article goes before the first one with a higher number. */
export function insertArticle(list: LawArticle[], a: LawArticle): LawArticle[] {
  const n = parseInt(a.number, 10);
  if (!hasNumber(a) || Number.isNaN(n)) return [...list, a];
  const i = list.findIndex((x) => hasNumber(x) && parseInt(x.number, 10) > n);
  return i < 0 ? [...list, a] : [...list.slice(0, i), a, ...list.slice(i)];
}
