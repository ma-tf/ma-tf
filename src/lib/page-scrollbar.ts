import { AFTER_SWAP_EVENT } from "@lib/page-lifecycle";

const ROOT_RAIL_SELECTOR = '[data-page-scrollbar="root"]';
const THUMB_SELECTOR = "[data-page-scrollbar-thumb]";
const PAGE_LOAD_EVENT = "astro:page-load";
const MIN_THUMB_PX = 24;

export function thumbRatio(viewport: number, content: number, rail: number): number {
  if (content <= 0 || rail <= 0) return 1;
  const ratio = Math.min(1, viewport / content);
  return Math.min(1, Math.max(ratio, MIN_THUMB_PX / rail));
}

export function scrollForThumb(
  thumbTop: number,
  rail: number,
  thumb: number,
  maxScroll: number,
): number {
  const travel = rail - thumb;
  if (travel <= 0) return 0;
  const progress = Math.min(1, Math.max(0, thumbTop / travel));
  return progress * maxScroll;
}

export type ScrollbarBinding = { refresh: () => void; release: () => void };

export function bindScrollbar(rail: HTMLElement, scroller: HTMLElement): ScrollbarBinding | null {
  const thumb = rail.querySelector<HTMLElement>(THUMB_SELECTOR);
  if (!thumb) return null;

  const isRoot = scroller === document.documentElement;
  const scrollTarget: Window | HTMLElement = isRoot ? window : scroller;
  const timelineSupported =
    typeof CSS !== "undefined" && CSS.supports("animation-timeline: scroll()");
  const maxScroll = () => scroller.scrollHeight - scroller.clientHeight;
  const overflowHidden = () =>
    getComputedStyle(isRoot ? document.body : scroller).overflowY === "hidden";

  const syncProgress = () => {
    const max = maxScroll();
    const progress = max > 0 ? Math.min(1, Math.max(0, scroller.scrollTop / max)) : 0;
    rail.style.setProperty("--page-scroll-progress", String(progress));
  };

  const measure = () => {
    rail.toggleAttribute("data-scrollable", maxScroll() > 1 && !overflowHidden());
    const ratio = thumbRatio(scroller.clientHeight, scroller.scrollHeight, rail.clientHeight);
    rail.style.setProperty("--page-thumb-ratio", String(ratio));
    if (!timelineSupported) syncProgress();
  };

  const resizeObserver = typeof ResizeObserver === "undefined" ? null : new ResizeObserver(measure);
  const refresh = () => {
    resizeObserver?.disconnect();
    resizeObserver?.observe(isRoot ? document.body : scroller);
    resizeObserver?.observe(rail);
    measure();
  };

  let dragOffset = 0;
  let dragging = false;

  const scrollToThumbTop = (thumbTop: number) => {
    const top = scrollForThumb(thumbTop, rail.clientHeight, thumb.offsetHeight, maxScroll());
    scrollTarget.scrollTo({ top, behavior: "instant" });
  };

  const onPointerDown = (event: PointerEvent) => {
    if (event.button !== 0) return;
    event.preventDefault();
    const railTop = rail.getBoundingClientRect().top;
    const thumbBox = thumb.getBoundingClientRect();
    const onThumb = event.clientY >= thumbBox.top && event.clientY <= thumbBox.bottom;
    dragOffset = onThumb ? event.clientY - thumbBox.top : thumbBox.height / 2;
    if (!onThumb) scrollToThumbTop(event.clientY - railTop - dragOffset);
    dragging = true;
    rail.setAttribute("data-dragging", "");
    rail.setPointerCapture(event.pointerId);
  };

  const onPointerMove = (event: PointerEvent) => {
    if (!dragging) return;
    scrollToThumbTop(event.clientY - rail.getBoundingClientRect().top - dragOffset);
  };

  const endDrag = (event: PointerEvent) => {
    if (!dragging) return;
    dragging = false;
    rail.removeAttribute("data-dragging");
    if (rail.hasPointerCapture(event.pointerId)) rail.releasePointerCapture(event.pointerId);
  };

  refresh();
  window.addEventListener("resize", measure);
  if (!timelineSupported) scrollTarget.addEventListener("scroll", syncProgress, { passive: true });
  rail.addEventListener("pointerdown", onPointerDown);
  rail.addEventListener("pointermove", onPointerMove);
  rail.addEventListener("pointerup", endDrag);
  rail.addEventListener("pointercancel", endDrag);

  const release = () => {
    resizeObserver?.disconnect();
    window.removeEventListener("resize", measure);
    scrollTarget.removeEventListener("scroll", syncProgress);
    rail.removeEventListener("pointerdown", onPointerDown);
    rail.removeEventListener("pointermove", onPointerMove);
    rail.removeEventListener("pointerup", endDrag);
    rail.removeEventListener("pointercancel", endDrag);
  };

  return { refresh, release };
}

let started = false;

export function startPageScrollbar(): void {
  if (started) return;
  const rail = document.querySelector<HTMLElement>(ROOT_RAIL_SELECTOR);
  const binding = rail && bindScrollbar(rail, document.documentElement);
  if (!binding) return;
  started = true;
  document.addEventListener(AFTER_SWAP_EVENT, binding.refresh);
  document.addEventListener(PAGE_LOAD_EVENT, binding.refresh);
}
