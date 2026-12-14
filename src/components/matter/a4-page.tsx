"use client";

import { useEffect, useRef, useState } from "react";
import { cn } from "@/lib/utils";

/** A4 at 96 dpi: 210 mm × 297 mm. */
export const A4_WIDTH = 794;
export const A4_HEIGHT = 1123;

/**
 * A fixed A4 sheet that keeps its print layout on every screen. On narrow screens the whole
 * sheet is scaled down to fit (like a print preview) instead of reflowing the text.
 * Uses a transform rather than CSS zoom, because browsers enlarge tiny zoomed text to a
 * minimum size, which would push words past the page edge.
 */
export function A4Page({ children, className, sheetClassName }: { children: React.ReactNode; className?: string; sheetClassName?: string }) {
  const outer = useRef<HTMLDivElement>(null);
  const sheet = useRef<HTMLDivElement>(null);
  const [scale, setScale] = useState(1);
  const [height, setHeight] = useState(A4_HEIGHT);

  useEffect(() => {
    const o = outer.current;
    const s = sheet.current;
    if (!o || !s) return;
    const fit = () => {
      setScale(Math.min(1, o.clientWidth / A4_WIDTH));
      setHeight(s.offsetHeight);
    };
    fit();
    const ro = new ResizeObserver(fit);
    ro.observe(o);
    ro.observe(s);
    return () => ro.disconnect();
  }, []);

  const scaled = scale < 1;
  return (
    <div ref={outer} className={cn("w-full", scaled && "overflow-hidden", className)} style={scaled ? { height: height * scale } : undefined}>
      <div
        ref={sheet}
        className={cn("a4-sheet bg-white text-neutral-900 shadow-sm ring-1 ring-black/10", !scaled && "mx-auto", sheetClassName)}
        style={{ width: A4_WIDTH, minHeight: A4_HEIGHT, transform: scaled ? `scale(${scale})` : undefined, transformOrigin: "top left" }}
      >
        {children}
      </div>
    </div>
  );
}
