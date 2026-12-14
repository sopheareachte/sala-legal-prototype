"use client";

import { useEffect, useRef } from "react";
import { EditorContent, useEditor, useEditorState, type Editor } from "@tiptap/react";
import { StarterKit } from "@tiptap/starter-kit";
import { TextAlign } from "@tiptap/extension-text-align";
import { Highlight } from "@tiptap/extension-highlight";
import { TableKit } from "@tiptap/extension-table";
import {
  AlignCenter,
  AlignLeft,
  AlignRight,
  Bold,
  Heading1,
  Heading2,
  Highlighter,
  Italic,
  List,
  ListOrdered,
  Minus,
  Redo2,
  Strikethrough,
  Underline,
  Undo2,
} from "lucide-react";
import { Separator } from "@/components/ui/separator";
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip";
import { useT } from "@/lib/i18n";
import { cn } from "@/lib/utils";
import { A4Page } from "./a4-page";

/** What a side panel (the law library) can do with the open document. */
export interface DocEditorApi {
  /**
   * Inserts HTML where the cursor was last placed in the document. If the person hasn't clicked in
   * the document yet, it goes at the end. Returns where it went, or false when it couldn't be inserted.
   */
  insertHTML: (html: string) => "cursor" | "end" | false;
}

/** Rich text editor for legal documents (Tiptap). Highlighted text marks blanks still to fill. */
export function DocEditor({
  html,
  onChange,
  editable = true,
  className,
  onReady,
}: {
  html: string;
  onChange?: (html: string) => void;
  editable?: boolean;
  className?: string;
  /** Called with an API for inserting text at the cursor once the editor is ready, and with null when it goes away. */
  onReady?: (api: DocEditorApi | null) => void;
}) {
  // Set once the person has placed the cursor in this document, so inserts go there and not at the end.
  const placed = useRef(false);
  const editor = useEditor({
    extensions: [
      StarterKit,
      TextAlign.configure({ types: ["heading", "paragraph"] }),
      Highlight,
      TableKit.configure({ table: { resizable: false } }),
    ],
    content: html,
    editable,
    immediatelyRender: false,
    onUpdate: ({ editor }) => onChange?.(editor.getHTML()),
    onFocus: () => {
      placed.current = true;
    },
  });

  // Load new content when the caller swaps documents (for example after picking a template).
  useEffect(() => {
    if (editor && html !== editor.getHTML()) {
      editor.commands.setContent(html, { emitUpdate: false });
      placed.current = false;
    }
  }, [html, editor]);

  useEffect(() => {
    editor?.setEditable(editable);
  }, [editor, editable]);

  const readyRef = useRef(onReady);
  useEffect(() => {
    readyRef.current = onReady;
  });
  useEffect(() => {
    if (!editor) return;
    readyRef.current?.({
      insertHTML: (content) => {
        if (editor.isDestroyed || !editor.isEditable) return false;
        const where = placed.current ? "cursor" : "end";
        const chain = where === "cursor" ? editor.chain().focus() : editor.chain().focus("end");
        const ok = chain.insertContent(content).run();
        placed.current = true;
        return ok ? where : false;
      },
    });
    return () => readyRef.current?.(null);
  }, [editor]);

  return (
    <div className={cn("overflow-hidden rounded-lg border bg-card", className)}>
      {editable && editor && <Toolbar editor={editor} />}
      <div className="bg-muted/40 p-2 sm:p-6">
        <A4Page sheetClassName="doc-prose px-[64px] pt-[60px] pb-[72px] pl-[80px]">
          <EditorContent editor={editor} />
        </A4Page>
      </div>
    </div>
  );
}

function Toolbar({ editor }: { editor: Editor }) {
  const t = useT();
  const s = useEditorState({
    editor,
    selector: ({ editor: e }) => ({
      bold: e.isActive("bold"),
      italic: e.isActive("italic"),
      underline: e.isActive("underline"),
      strike: e.isActive("strike"),
      h1: e.isActive("heading", { level: 1 }),
      h2: e.isActive("heading", { level: 2 }),
      bullet: e.isActive("bulletList"),
      ordered: e.isActive("orderedList"),
      highlight: e.isActive("highlight"),
      left: e.isActive({ textAlign: "left" }),
      center: e.isActive({ textAlign: "center" }),
      right: e.isActive({ textAlign: "right" }),
      canUndo: e.can().undo(),
      canRedo: e.can().redo(),
    }),
  });
  const c = () => editor.chain().focus();
  const groups: { icon: React.ComponentType; label: string; on?: boolean; run: () => void; disabled?: boolean }[][] = [
    [
      { icon: Undo2, label: "Undo", run: () => c().undo().run(), disabled: !s.canUndo },
      { icon: Redo2, label: "Redo", run: () => c().redo().run(), disabled: !s.canRedo },
    ],
    [
      { icon: Heading1, label: "Title", on: s.h1, run: () => c().toggleHeading({ level: 1 }).run() },
      { icon: Heading2, label: "Heading", on: s.h2, run: () => c().toggleHeading({ level: 2 }).run() },
    ],
    [
      { icon: Bold, label: "Bold", on: s.bold, run: () => c().toggleBold().run() },
      { icon: Italic, label: "Italic", on: s.italic, run: () => c().toggleItalic().run() },
      { icon: Underline, label: "Underline", on: s.underline, run: () => c().toggleUnderline().run() },
      { icon: Strikethrough, label: "Strikethrough", on: s.strike, run: () => c().toggleStrike().run() },
      { icon: Highlighter, label: "Mark as blank to fill", on: s.highlight, run: () => c().toggleHighlight().run() },
    ],
    [
      { icon: List, label: "Bullet list", on: s.bullet, run: () => c().toggleBulletList().run() },
      { icon: ListOrdered, label: "Numbered list", on: s.ordered, run: () => c().toggleOrderedList().run() },
      { icon: Minus, label: "Divider", run: () => c().setHorizontalRule().run() },
    ],
    [
      { icon: AlignLeft, label: "Align left", on: s.left, run: () => c().setTextAlign("left").run() },
      { icon: AlignCenter, label: "Center", on: s.center, run: () => c().setTextAlign("center").run() },
      { icon: AlignRight, label: "Align right", on: s.right, run: () => c().setTextAlign("right").run() },
    ],
  ];
  return (
    <div role="toolbar" aria-label={t("Formatting")} className="flex flex-wrap items-center gap-1 border-b bg-card px-2 py-1.5">
      {groups.map((g, gi) => (
        <div key={gi} className="flex items-center gap-0.5">
          {gi > 0 && <Separator orientation="vertical" className="mx-1 !h-5" />}
          {g.map(({ icon: Icon, label: en, on, run, disabled }) => {
            const label = t(en);
            return (
              <Tooltip key={en}>
                <TooltipTrigger asChild>
                  <button
                    type="button"
                    onClick={run}
                    disabled={disabled}
                    aria-label={label}
                    aria-pressed={on}
                    className={cn(
                      "flex size-8 cursor-pointer items-center justify-center rounded-md text-muted-foreground transition-colors hover:bg-accent hover:text-foreground disabled:pointer-events-none disabled:opacity-40 [&_svg]:size-4",
                      on && "bg-primary/10 text-primary"
                    )}
                  >
                    <Icon />
                  </button>
                </TooltipTrigger>
                <TooltipContent>{label}</TooltipContent>
              </Tooltip>
            );
          })}
        </div>
      ))}
    </div>
  );
}
