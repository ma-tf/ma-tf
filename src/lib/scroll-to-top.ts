const SELECTOR = "[data-scroll-to-top]";
const REDUCED_MOTION_QUERY = "(prefers-reduced-motion: reduce)";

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
    const behavior: ScrollBehavior = window.matchMedia(REDUCED_MOTION_QUERY).matches
      ? "auto"
      : "smooth";
    window.scrollTo({ top: 0, behavior });
  });

  return () => {
    window.removeEventListener("resize", syncVisibility);
    observer?.disconnect();
  };
}
