"use client";
import confetti from "canvas-confetti";

/** Magic UI style "side cannons" confetti burst, used when a case or contract is created. */
export function fireConfetti() {
  if (typeof window === "undefined") return;
  if (window.matchMedia?.("(prefers-reduced-motion: reduce)").matches) return;
  const colors = ["#032ea1", "#e00025", "#ffffff", "#3b5bdb"];
  const end = Date.now() + 700;
  const frame = () => {
    if (Date.now() > end) return;
    confetti({ particleCount: 3, angle: 60, spread: 55, startVelocity: 60, origin: { x: 0, y: 0.6 }, colors });
    confetti({ particleCount: 3, angle: 120, spread: 55, startVelocity: 60, origin: { x: 1, y: 0.6 }, colors });
    requestAnimationFrame(frame);
  };
  frame();
}
