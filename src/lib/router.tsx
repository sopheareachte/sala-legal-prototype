"use client";

// Hash routing (#cases, #case-c1 …). The preview runs inside a sandboxed frame that only
// keeps plain #names, so the prototype routes on the hash instead of URL paths.
// Moving each view to its own App Router segment later is a mechanical change.

import React, { useEffect, useState } from "react";

export type View =
  | "dashboard"
  | "cases"
  | "case"
  | "contracts"
  | "contract"
  | "clients"
  | "client"
  | "team"
  | "billing"
  | "calendar"
  | "templates"
  | "settings"
  | "audit"
  | "intake"
  | "reports"
  | "reminders"
  | "library"
  | "law"
  | "setup";

const SINGLE: Record<string, View> = { case: "case", contract: "contract", client: "client", law: "law" };

export function parseHash(hash: string): { view: View; id?: string } {
  const h = hash.replace(/^#/, "");
  if (!h) return { view: "dashboard" };
  const m = h.match(/^(case|contract|client|law)-(.+)$/);
  if (m) return { view: SINGLE[m[1]], id: m[2] };
  const known: View[] = ["dashboard", "cases", "contracts", "clients", "team", "billing", "calendar", "templates", "settings", "audit", "intake", "reports", "reminders", "library", "setup"];
  return { view: (known as string[]).includes(h) ? (h as View) : "dashboard" };
}

export function useRoute() {
  const [route, setRoute] = useState(() => (typeof window === "undefined" ? { view: "dashboard" as View } : parseHash(window.location.hash)));
  useEffect(() => {
    const on = () => {
      setRoute(parseHash(window.location.hash));
      window.scrollTo({ top: 0 });
    };
    on();
    window.addEventListener("hashchange", on);
    return () => window.removeEventListener("hashchange", on);
  }, []);
  return route;
}

export function navigate(to: string) {
  window.location.hash = to;
}

export function RouteLink({ to, ...props }: { to: string } & React.ComponentProps<"a">) {
  return <a href={`#${to}`} {...props} />;
}
