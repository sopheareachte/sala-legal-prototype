/** True on phone-sized screens (below Tailwind's md breakpoint). Views only render
 *  in the browser, so this is safe to call in a useState initializer. */
export function isNarrowScreen() {
  return typeof window !== "undefined" && window.matchMedia("(max-width: 767px)").matches;
}
