const FINE_QUERY = "(pointer: fine)";
const REDUCED_MOTION_QUERY = "(prefers-reduced-motion: reduce)";
const SELECTOR = "[data-grid-spotlight]";
const LAYER_SELECTOR = "[data-grid]";

export function startGridSpotlight() {
  const container = document.querySelector<HTMLElement>(SELECTOR);
  if (!container) return;
  if (!window.matchMedia(FINE_QUERY).matches) return;
  if (window.matchMedia(REDUCED_MOTION_QUERY).matches) return;
  const layer = document.querySelector<HTMLElement>(LAYER_SELECTOR) ?? container;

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

  container.addEventListener("mousemove", onMove, { passive: true });
  container.addEventListener("mouseleave", onLeave, { passive: true });
  return () => {
    if (raf) cancelAnimationFrame(raf);
    layer.style.setProperty("--grid-o", "0");
    container.removeEventListener("mousemove", onMove);
    container.removeEventListener("mouseleave", onLeave);
  };
}
