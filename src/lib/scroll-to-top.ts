import { prefersReducedMotion } from "@lib/client/reduced-motion";
const SELECTOR = "[data-scroll-to-top]";

export function startScrollToTop() {
  const button = document.querySelector<HTMLElement>(SELECTOR);
  if (!button) return;

  const syncVisibility = () => {
    const root = document.documentElement;
    button.hidden = root.scrollHeight <= root.clientHeight + 1;
  };

  syncVisibility();
  window.addEventListener("resize", syncVisibility);
  const observer =
    typeof ResizeObserver === "undefined" ? null : new ResizeObserver(syncVisibility);
  observer?.observe(document.body);

  button.addEventListener("click", () => {
    const behavior: ScrollBehavior = prefersReducedMotion() ? "auto" : "smooth";
    window.scrollTo({ top: 0, behavior });
  });

  return () => {
    window.removeEventListener("resize", syncVisibility);
    observer?.disconnect();
  };
}
