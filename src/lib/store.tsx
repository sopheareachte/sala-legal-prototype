"use client";

import React, { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from "react";
import type { Activity, Client, Contract, DB, Firm, LegalCase, Staff } from "./types";
import { buildSeed, DB_VERSION } from "./mock-data";
import { CASE_TYPES, CONTRACT_TYPES } from "./constants";
import { uid } from "./format";

const KEY = "sala-legal-prototype-db";

type Collection = Exclude<keyof DB, "version" | "firm">;
type Item<C extends Collection> = DB[C][number];

interface Store {
  db: DB;
  /** Current user (for "assigned to me" and activity text). */
  me: Staff;
  updateFirm: (patch: Partial<Firm>) => void;
  upsert: <C extends Collection>(collection: C, item: Item<C>) => void;
  patch: <C extends Collection>(collection: C, id: string, patch: Partial<Item<C>>) => void;
  remove: <C extends Collection>(collection: C, id: string) => void;
  log: (text: string, kind: Activity["kind"], link?: string) => void;
  reset: () => void;
  // lookups
  staff: (id?: string) => Staff | undefined;
  client: (id?: string) => Client | undefined;
  legalCase: (id?: string) => LegalCase | undefined;
  contract: (id?: string) => Contract | undefined;
  // numbering
  nextCaseRef: (type: LegalCase["type"]) => string;
  nextContractRef: () => string;
  nextInvoiceNumber: () => string;
  nextReceiptNumber: () => string;
}

const Ctx = createContext<Store | null>(null);

function load(): DB {
  try {
    const raw = window.localStorage.getItem(KEY);
    if (raw) {
      const parsed = JSON.parse(raw) as DB;
      if (parsed.version === DB_VERSION) {
        // blob: URLs from an earlier visit no longer work
        parsed.docs = parsed.docs.map((d) => (d.url?.startsWith("blob:") ? { ...d, url: undefined } : d));
        return parsed;
      }
    }
  } catch {
    /* storage unavailable: fall back to sample data */
  }
  return buildSeed();
}

export function DBProvider({ children }: { children: React.ReactNode }) {
  const [db, setDb] = useState<DB | null>(null);
  const first = useRef(true);

  // Read localStorage only after mount so the static HTML and the first client render match.
  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setDb(load());
  }, []);

  useEffect(() => {
    if (!db) return;
    if (first.current) {
      first.current = false;
      return;
    }
    const t = setTimeout(() => {
      try {
        window.localStorage.setItem(KEY, JSON.stringify(db));
      } catch {
        /* ignore quota or privacy errors */
      }
    }, 250);
    return () => clearTimeout(t);
  }, [db]);

  const updateFirm = useCallback((p: Partial<Firm>) => setDb((s) => (s ? { ...s, firm: { ...s.firm, ...p } } : s)), []);

  const upsert = useCallback(<C extends Collection>(c: C, item: Item<C>) => {
    setDb((s) => {
      if (!s) return s;
      const list = s[c] as Item<C>[];
      const exists = list.some((x) => (x as { id: string }).id === (item as { id: string }).id);
      const next = exists
        ? list.map((x) => ((x as { id: string }).id === (item as { id: string }).id ? item : x))
        : [item, ...list];
      return { ...s, [c]: next };
    });
  }, []);

  const patch = useCallback(<C extends Collection>(c: C, id: string, p: Partial<Item<C>>) => {
    setDb((s) => {
      if (!s) return s;
      const list = s[c] as Item<C>[];
      return { ...s, [c]: list.map((x) => ((x as { id: string }).id === id ? { ...x, ...p } : x)) };
    });
  }, []);

  const remove = useCallback(<C extends Collection>(c: C, id: string) => {
    setDb((s) => {
      if (!s) return s;
      const list = s[c] as Item<C>[];
      return { ...s, [c]: list.filter((x) => (x as { id: string }).id !== id) };
    });
  }, []);

  const log = useCallback((text: string, kind: Activity["kind"], link?: string) => {
    setDb((s) =>
      s ? { ...s, activity: [{ id: uid("a"), at: new Date().toISOString(), text, kind, link }, ...s.activity].slice(0, 60) } : s
    );
  }, []);

  const reset = useCallback(() => {
    try {
      window.localStorage.removeItem(KEY);
    } catch {}
    setDb({ ...buildSeed(), firm: { ...buildSeed().firm, setupDone: true } });
  }, []);

  const value = useMemo<Store | null>(() => {
    if (!db) return null;
    const year = new Date().getFullYear();
    const byId = <T extends { id: string }>(list: T[]) => {
      const m = new Map(list.map((x) => [x.id, x]));
      return (id?: string) => (id ? m.get(id) : undefined);
    };
    const maxSeq = (values: string[], re: RegExp) =>
      values.reduce((m, v) => {
        const r = v.match(re);
        return r ? Math.max(m, Number(r[1])) : m;
      }, 0);
    return {
      db,
      me: db.staff[1] ?? db.staff[0],
      updateFirm,
      upsert,
      patch,
      remove,
      log,
      reset,
      staff: byId(db.staff),
      client: byId(db.clients),
      legalCase: byId(db.cases),
      contract: byId(db.contracts),
      nextCaseRef: (type) => {
        const prefix = CASE_TYPES.find((t) => t.value === type)?.prefix ?? "CS";
        const n = maxSeq(db.cases.map((c) => c.ref), new RegExp(`^[A-Z]{2}-${year}-(\\d+)$`)) + 1;
        return `${prefix}-${year}-${String(n).padStart(3, "0")}`;
      },
      nextContractRef: () => {
        const n = maxSeq(db.contracts.map((c) => c.ref), new RegExp(`^CT-${year}-(\\d+)$`)) + 1;
        return `CT-${year}-${String(n).padStart(3, "0")}`;
      },
      nextInvoiceNumber: () => {
        const n = maxSeq(db.invoices.map((i) => i.number), new RegExp(`^INV-${year}-(\\d+)$`)) + 1;
        return `INV-${year}-${String(n).padStart(4, "0")}`;
      },
      nextReceiptNumber: () => {
        const n = maxSeq(db.invoices.map((i) => i.receiptNumber ?? ""), new RegExp(`^RC-${year}-(\\d+)$`)) + 1;
        return `RC-${year}-${String(n).padStart(4, "0")}`;
      },
    };
  }, [db, updateFirm, upsert, patch, remove, log, reset]);

  if (!value) {
    return (
      <div className="flex min-h-dvh items-center justify-center text-sm text-muted-foreground">Loading workspace…</div>
    );
  }
  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}

export function useDB() {
  const v = useContext(Ctx);
  if (!v) throw new Error("useDB must be used inside DBProvider");
  return v;
}

export function contractTypeMeta(type: Contract["type"]) {
  return CONTRACT_TYPES.find((t) => t.value === type)!;
}
