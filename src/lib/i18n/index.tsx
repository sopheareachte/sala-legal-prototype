"use client";

// Interface language. Every visible string in the app goes through t("English text").
// When the signed-in person picks Khmer, t() returns the Khmer text from the dictionaries
// below, and falls back to the English text when a string has no translation yet.
// Placeholders: t("{n} cases open", { n: 3 }).

import React, { createContext, useContext, useEffect, useState } from "react";
import type { UiLang } from "../types";
import { KM } from "./km";

const STORE_KEY = "sala-ui-lang";

// The interface language of the current render, for plain helpers outside React (date
// formatting in lib/format.ts). LangProvider sets it while it renders, before its children.
let CURRENT: UiLang = "en";
export function currentLang(): UiLang {
  return CURRENT;
}
function setCurrentLang(l: UiLang) {
  CURRENT = l;
}

const LangCtx = createContext<{ lang: UiLang; setLang: (l: UiLang) => void } | null>(null);

function fill(s: string, vars?: Record<string, string | number>) {
  if (!vars) return s;
  return s.replace(/\{(\w+)\}/g, (m, k: string) => (k in vars ? String(vars[k]) : m));
}

export function translate(lang: UiLang, en: string, vars?: Record<string, string | number>) {
  return fill(lang === "km" ? (KM[en] ?? en) : en, vars);
}

/**
 * Holds the interface language. `userLang` is the signed-in person's choice; before sign-in the
 * last language used on this browser is used.
 */
export function LangProvider({ userLang, onChange, children }: { userLang?: UiLang; onChange?: (l: UiLang) => void; children: React.ReactNode }) {
  const [local, setLocal] = useState<UiLang>("en");
  useEffect(() => {
    try {
      const v = window.localStorage.getItem(STORE_KEY);
      // eslint-disable-next-line react-hooks/set-state-in-effect
      if (v === "km" || v === "en") setLocal(v);
    } catch {
      /* ignore */
    }
  }, []);
  const lang = userLang ?? local;
  setCurrentLang(lang);
  useEffect(() => {
    document.documentElement.lang = lang === "km" ? "km" : "en";
    try {
      window.localStorage.setItem(STORE_KEY, lang);
    } catch {
      /* ignore */
    }
  }, [lang]);
  const setLang = (l: UiLang) => {
    setCurrentLang(l);
    setLocal(l);
    onChange?.(l);
  };
  return <LangCtx.Provider value={{ lang, setLang }}>{children}</LangCtx.Provider>;
}

export function useLang() {
  return useContext(LangCtx) ?? { lang: "en" as UiLang, setLang: () => {} };
}

/** const t = useT(); t("Cases") → "សំណុំរឿង" when the interface is in Khmer. */
export function useT() {
  const { lang } = useLang();
  return (en: string, vars?: Record<string, string | number>) => translate(lang, en, vars);
}

/** Plain (non-hook) translation in the current interface language, for helpers outside components. */
export function tNow(en: string, vars?: Record<string, string | number>) {
  return translate(CURRENT, en, vars);
}

/**
 * Fills {name} placeholders with React nodes, for sentences that bold or link one part:
 * interpolate(t("Previewing Sala with {level} access."), { level: <strong>{label}</strong> })
 */
export function interpolate(text: string, vars: Record<string, React.ReactNode>): React.ReactNode {
  const parts = text.split(/\{(\w+)\}/g);
  return parts.map((part, i) => (i % 2 === 1 ? <React.Fragment key={i}>{part in vars ? vars[part] : `{${part}}`}</React.Fragment> : part));
}
