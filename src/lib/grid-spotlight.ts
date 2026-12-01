const FINE_QUERY = "(pointer: fine)";
const REDUCED_MOTION_QUERY = "(prefers-reduced-motion: reduce)";
const LAYER_SELECTOR = "[data-grid]";

export function startGridSpotlight() {
  const layer = document.querySelector<HTMLElement>(LAYER_SELECTOR);
  if (!layer) return;
  if (!window.matchMedia(FINE_QUERY).matches) return;
  if (window.matchMedia(REDUCED_MOTION_QUERY).matches) return;
  const page = document.documentElement;

  let raf = 0;

  const show = (x: number, y: number) => {
    raf = 0;
    layer.style.setProperty("--grid-x", `${x}px`);
    layer.style.setProperty("--grid-y", `${y}px`);
    layer.style.setProperty("--grid-o", "1");
  };

  const hide = () => {
    raf = 0;
    layer.style.setProperty("--grid-o", "0");
  };

  const onMove = (event: MouseEvent) => {
    const rect = layer.getBoundingClientRect();
    const x = event.clientX - rect.left;
    const y = event.clientY - rect.top;
    if (raf) cancelAnimationFrame(raf);
    raf = requestAnimationFrame(() => show(x, y));
  };

  const onLeave = () => {
    if (raf) cancelAnimationFrame(raf);
    raf = requestAnimationFrame(hide);
  };

  page.addEventListener("mousemove", onMove, { passive: true });
  page.addEventListener("mouseleave", onLeave, { passive: true });
  return () => {
    if (raf) cancelAnimationFrame(raf);
    layer.style.setProperty("--grid-o", "0");
    page.removeEventListener("mousemove", onMove);
    page.removeEventListener("mouseleave", onLeave);
  };
}
