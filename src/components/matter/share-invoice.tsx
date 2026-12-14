"use client";

import { useState } from "react";
import { format, parseISO } from "date-fns";
import { Copy, Lock, Mail, MessageCircle, MoreHorizontal, Send, Share2 } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { Input } from "@/components/ui/input";
import { Switch } from "@/components/ui/switch";
import { Textarea } from "@/components/ui/textarea";
import { Field } from "@/components/common";
import { fmtDate, invoiceTotals, money } from "@/lib/format";
import { awaitingApproval, useDB } from "@/lib/store";
import type { Invoice, InvoiceLang, ShareChannel } from "@/lib/types";
import { cn } from "@/lib/utils";

type Channel = "Telegram" | "Email" | "WhatsApp";

/** Sample link to the client's copy. In the real app this is a private link to the PDF. */
const sampleLink = (inv: Invoice, receipt: boolean) =>
  `https://pay.example.com/${receipt ? inv.receiptNumber ?? inv.number : inv.number}`;

/** 012 345 678 → 85512345678, for WhatsApp links. */
const intlPhone = (phone?: string) => {
  const d = (phone ?? "").replace(/\D/g, "");
  if (!d) return "";
  return d.startsWith("855") ? d : `855${d.replace(/^0/, "")}`;
};

const kmDate = (iso?: string) => (iso ? format(parseISO(iso), "dd/MM/yyyy") : "");

function useMessage(inv: Invoice, receipt: boolean, lang: InvoiceLang) {
  const { db, me } = useDB();
  const total = money(invoiceTotals(inv).total, inv.currency);
  const firm = lang === "km" ? db.firm.nameKh || db.firm.name : db.firm.name;
  const sender = lang === "km" ? me.nameKh || me.name : me.name;
  if (lang === "km") {
    return receipt
      ? `ជម្រាបសួរ ${inv.billTo}\n\nសូមអរគុណចំពោះការទូទាត់។ នេះជាបង្កាន់ដៃលេខ ${inv.receiptNumber} សម្រាប់វិក្កយបត្រលេខ ${inv.number} ចំនួន ${total} ដែលបានទូទាត់នៅថ្ងៃទី ${kmDate(inv.paidAt)}។\n\nដោយក្តីគោរព\n${sender}\n${firm}`
      : `ជម្រាបសួរ ${inv.billTo}\n\nសូមពិនិត្យវិក្កយបត្រលេខ ${inv.number} ពី ${firm} ចំនួនទឹកប្រាក់ ${total} ដែលត្រូវទូទាត់ត្រឹមថ្ងៃទី ${kmDate(inv.dueDate)}។ លោកអ្នកអាចទូទាត់តាម ABA Pay, KHQR ឬផ្ទេរតាមធនាគារ។\n\nសូមអរគុណ\n${sender}\n${firm}`;
  }
  return receipt
    ? `Dear ${inv.billTo},\n\nThank you for your payment. Here is receipt ${inv.receiptNumber} for invoice ${inv.number} (${total}), paid on ${fmtDate(inv.paidAt)}.\n\nKind regards,\n${sender}\n${firm}`
    : `Dear ${inv.billTo},\n\nPlease find invoice ${inv.number} from ${firm} for ${total}, due on ${fmtDate(inv.dueDate)}. You can pay by ABA Pay, KHQR or bank transfer.\n\nThank you,\n${sender}\n${firm}`;
}

function openExternal(url: string) {
  const w = window.open(url, "_blank", "noopener,noreferrer");
  return !!w;
}

/** The "Send to client" bar that sits under an invoice or receipt preview. */
export function ShareInvoiceBar({ inv, receipt, lang }: { inv: Invoice; receipt: boolean; lang: InvoiceLang }) {
  const { can, shareInvoice, staff } = useDB();
  const [channel, setChannel] = useState<Channel | null>(null);
  const message = useMessage(inv, receipt, lang);
  if (!can("billing.send")) return null;
  const locked = !receipt && awaitingApproval(inv);
  const link = sampleLink(inv, receipt);
  const full = `${message}\n\n${link}`;
  const history = (inv.shares ?? []).filter((s) => !!s.receipt === receipt).slice(-2).reverse();

  const copy = async () => {
    try {
      await navigator.clipboard.writeText(full);
    } catch {
      /* clipboard can be blocked in previews; the message is still recorded */
    }
    if (shareInvoice(inv.id, { via: "Copied", receipt })) toast.success("Message copied. Paste it into any app.");
  };
  const systemShare = async () => {
    const title = receipt ? `Receipt ${inv.receiptNumber}` : `Invoice ${inv.number}`;
    if (typeof navigator.share === "function") {
      try {
        await navigator.share({ title, text: message, url: link });
        shareInvoice(inv.id, { via: "Other", receipt });
        return;
      } catch (e) {
        if ((e as Error)?.name === "AbortError") return;
      }
    }
    await copy();
  };

  return (
    <div className="no-print grid gap-2 rounded-lg border bg-muted/40 p-3">
      <div className="flex flex-wrap items-center gap-2">
        <p className="mr-auto flex items-center gap-1.5 text-sm font-medium">
          <Share2 className="size-4 text-muted-foreground" />
          Send {receipt ? "receipt" : "invoice"} to {inv.billTo}
        </p>
        <div className="flex w-full flex-wrap gap-2 sm:w-auto">
          <Button
            size="sm"
            disabled={locked}
            className="flex-1 bg-[#229ED9] text-white hover:bg-[#1c8cc2] sm:flex-none"
            onClick={() => setChannel("Telegram")}
          >
            <Send /> Telegram
          </Button>
          <Button size="sm" variant="outline" disabled={locked} className="flex-1 sm:flex-none" onClick={() => setChannel("Email")}>
            <Mail /> Email
          </Button>
          <Button size="sm" variant="outline" disabled={locked} className="flex-1 sm:flex-none" onClick={() => setChannel("WhatsApp")}>
            <MessageCircle /> WhatsApp
          </Button>
          <DropdownMenu>
            <DropdownMenuTrigger asChild>
              <Button size="sm" variant="outline" disabled={locked} aria-label="More ways to share">
                <MoreHorizontal />
                <span className="sm:hidden">More</span>
              </Button>
            </DropdownMenuTrigger>
            <DropdownMenuContent align="end">
              <DropdownMenuItem onSelect={() => void copy()}>
                <Copy /> Copy message and link
              </DropdownMenuItem>
              <DropdownMenuItem onSelect={() => void systemShare()}>
                <Share2 /> Share with another app (Line, Messenger…)
              </DropdownMenuItem>
            </DropdownMenuContent>
          </DropdownMenu>
        </div>
      </div>
      {locked ? (
        <p className="flex items-center gap-1.5 text-xs text-muted-foreground">
          <Lock className="size-3.5" /> Sharing opens once an attorney or partner approves this invoice.
        </p>
      ) : history.length > 0 ? (
        <p className="text-xs text-muted-foreground">
          {history
            .map((h) => `${h.via === "Copied" ? "Copied" : h.via === "Other" ? "Shared" : `Sent by ${h.via}`} ${fmtDate(h.at.slice(0, 10))} by ${staff(h.by)?.name ?? "a team member"}`)
            .join(" · ")}
        </p>
      ) : (
        <p className="text-xs text-muted-foreground">Not sent yet. Telegram opens with the message ready; pick the client&apos;s chat and press send.</p>
      )}
      <ShareDialog
        inv={inv}
        receipt={receipt}
        channel={channel}
        message={message}
        link={link}
        onClose={() => setChannel(null)}
      />
    </div>
  );
}

function ShareDialog({
  inv,
  receipt,
  channel,
  message,
  link,
  onClose,
}: {
  inv: Invoice;
  receipt: boolean;
  channel: Channel | null;
  message: string;
  link: string;
  onClose: () => void;
}) {
  const { client, shareInvoice } = useDB();
  const c = client(inv.clientId);
  const defaultTo = channel === "Email" ? c?.email ?? "" : c?.phone ?? "";
  // Keyed state: reset when the channel or invoice changes.
  const key = `${channel}-${inv.id}-${receipt}`;
  const [state, setState] = useState({ key, to: defaultTo, text: message, markSent: true });
  const s = state.key === key ? state : { key, to: defaultTo, text: message, markSent: true };
  const set = (patch: Partial<typeof s>) => setState({ ...s, ...patch });
  const canMark = !receipt && inv.status === "Draft";

  const send = () => {
    if (!channel) return;
    if (channel === "Email" && !/^\S+@\S+\.\S+$/.test(s.to.trim())) {
      toast.error("Enter the client's email address");
      return;
    }
    const body = `${s.text}\n\n${link}`;
    const subject = receipt ? `Receipt ${inv.receiptNumber}` : `Invoice ${inv.number}`;
    const url =
      channel === "Telegram"
        ? `https://t.me/share/url?url=${encodeURIComponent(link)}&text=${encodeURIComponent(s.text)}`
        : channel === "WhatsApp"
          ? `https://wa.me/${intlPhone(s.to)}?text=${encodeURIComponent(body)}`
          : `mailto:${encodeURIComponent(s.to.trim())}?subject=${encodeURIComponent(subject)}&body=${encodeURIComponent(body)}`;
    const opened = openExternal(url);
    const via: ShareChannel = channel;
    if (shareInvoice(inv.id, { via, to: s.to.trim() || inv.billTo, receipt, markSent: canMark && s.markSent })) {
      toast.success(
        `${opened ? `Opened ${channel === "Email" ? "your email app" : channel}` : `Ready in ${channel}`}${canMark && s.markSent ? `. ${inv.number} is now marked as sent.` : "."}`
      );
      onClose();
    }
  };

  return (
    <Dialog open={!!channel} onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="sm:max-w-lg">
        <DialogHeader>
          <DialogTitle>
            Send {receipt ? inv.receiptNumber : inv.number} by {channel}
          </DialogTitle>
          <DialogDescription>
            {channel === "Telegram"
              ? "Telegram opens with this message. Pick the client's chat and press send."
              : channel === "WhatsApp"
                ? "WhatsApp opens a chat with this number and the message ready."
                : "Your email app opens with the message ready."}{" "}
            In the real app the PDF goes with it.
          </DialogDescription>
        </DialogHeader>
        <div className="grid gap-4">
          <Field
            label={channel === "Email" ? "Client's email" : channel === "Telegram" ? "Client's phone or Telegram username" : "Client's phone"}
            htmlFor="share-to"
            hint={channel === "Telegram" ? "Kept on the invoice so you know where it went." : undefined}
          >
            <Input
              id="share-to"
              type={channel === "Email" ? "email" : "text"}
              inputMode={channel === "Email" ? "email" : "tel"}
              value={s.to}
              onChange={(e) => set({ to: e.target.value })}
              placeholder={channel === "Email" ? "name@example.com" : "012 345 678"}
            />
          </Field>
          <Field label="Message" htmlFor="share-text">
            <Textarea
              id="share-text"
              rows={7}
              value={s.text}
              onChange={(e) => set({ text: e.target.value })}
              className={cn("text-sm", /[ក-៿]/.test(s.text) && "font-khmer leading-7")}
            />
          </Field>
          <p className="truncate rounded-md bg-muted px-2.5 py-1.5 font-mono text-xs text-muted-foreground" title={link}>
            {link} <span className="font-sans">(sample link to the PDF)</span>
          </p>
          {canMark && (
            <label className="flex items-center justify-between gap-3 text-sm">
              <span>
                Mark {inv.number} as sent
                <span className="block text-xs text-muted-foreground">Moves it from Draft to Sent so you can track payment.</span>
              </span>
              <Switch checked={s.markSent} onCheckedChange={(v) => set({ markSent: v })} />
            </label>
          )}
        </div>
        <DialogFooter>
          <Button variant="outline" onClick={onClose}>
            Cancel
          </Button>
          <Button
            onClick={send}
            className={channel === "Telegram" ? "bg-[#229ED9] text-white hover:bg-[#1c8cc2]" : undefined}
          >
            {channel === "Telegram" ? <Send /> : channel === "Email" ? <Mail /> : <MessageCircle />} Open {channel === "Email" ? "email" : channel}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
