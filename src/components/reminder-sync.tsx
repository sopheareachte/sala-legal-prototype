"use client";

// Keeps the Telegram reminders in step with the calendar and invoices. Mounted once in the
// signed-in shell. Sending is simulated: due reminders are only marked "Sent" in this browser.

import { useEffect, useRef } from "react";
import { useDB } from "@/lib/store";
import { syncReminders } from "@/lib/reminders";
import type { Reminder } from "@/lib/types";

const EVERY_MS = 60_000;

export function ReminderSync() {
  const store = useDB();
  const { db, can, upsert, remove } = store;
  // Planning needs every matter and invoice. Attorneys and assistants see only their own, so the
  // sync runs only for people who see everything (partners and staff).
  const seesAll = can("calendar.edit") && can("billing.all") && (can("matters.all") || !can("matters.view"));
  const enabled = seesAll && !!db.firm.telegram?.enabled;

  const dbRef = useRef(db);
  const fns = useRef({ upsert, remove, replace: (store as { replaceReminders?: (list: Reminder[]) => void }).replaceReminders });
  useEffect(() => {
    dbRef.current = db;
    fns.current = { upsert, remove, replace: (store as { replaceReminders?: (list: Reminder[]) => void }).replaceReminders };
  });

  const run = useRef(() => {
    const r = syncReminders(dbRef.current, new Date());
    if (!r.changed) return;
    const { upsert: up, remove: rm, replace } = fns.current;
    // A store method that swaps the list in one write keeps the audit trail quiet.
    if (replace) return replace(r.reminders);
    for (const item of r.upserts) up("reminders", item);
    for (const id of r.removedIds) rm("reminders", id);
  });

  useEffect(() => {
    if (!enabled) return;
    const first = setTimeout(() => run.current(), 300);
    const timer = setInterval(() => run.current(), EVERY_MS);
    return () => {
      clearTimeout(first);
      clearInterval(timer);
    };
  }, [enabled]);

  // Plan again shortly after events, invoices, people or settings change.
  const { events, invoices, cases, contracts, clients, staff, firm } = db;
  useEffect(() => {
    if (!enabled) return;
    const t = setTimeout(() => run.current(), 1000);
    return () => clearTimeout(t);
  }, [enabled, events, invoices, cases, contracts, clients, staff, firm.telegram, firm.name, firm.nameKh]);

  return null;
}
