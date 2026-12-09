import { playSfx } from "@lib/sfx";

const SCREEN_SELECTOR = "[data-prev-screen]";
const REVEAL_SELECTOR = "[data-prev-reveal]";
const TITLE_SELECTOR = "[data-title][data-wash]";
const IMAGE_SELECTOR = "[data-prev-image]";
const LOADING_MS = 800;
const startedScreens = new WeakSet<Element>();

export function startHomePreview() {
  const screen = document.querySelector<HTMLElement>(SCREEN_SELECTOR);
  const reveal = document.querySelector<HTMLElement>(REVEAL_SELECTOR);
  if (!screen || !reveal || startedScreens.has(screen)) return;
  startedScreens.add(screen);

  const imageWashes = new Set(
    [...screen.querySelectorAll<HTMLElement>(IMAGE_SELECTOR)].map(
      (layer) => layer.dataset.prevImage,
    ),
  );

  let topic: string | null = null;
  let closing = false;
  let open = false;
  let loadingTimer: number | undefined;

  const sound = (next: boolean) => {
    if (next === open) return;
    open = next;
    playSfx(next ? "previewOpen" : "previewClose");
  };

  const settle = (event: TransitionEvent) => {
    if (event.target !== reveal || event.propertyName !== "grid-template-rows") return;
    if (closing) delete screen.dataset.prevOpened;
    else screen.dataset.prevOpened = "";
  };

  const enter = (event: Event) => {
    const title = event.currentTarget as HTMLElement;
    const next = title.dataset.wash ?? null;
    if (!next || next === topic) return;
    closing = !imageWashes.has(next);
    topic = next;
    sound(!closing);
    delete screen.dataset.loading;
    void screen.getBoundingClientRect();
    screen.dataset.loading = "";
    if (loadingTimer !== undefined) window.clearTimeout(loadingTimer);
    loadingTimer = window.setTimeout(() => {
      loadingTimer = undefined;
      delete screen.dataset.loading;
    }, LOADING_MS);
  };

  const leave = (event: Event) => {
    const title = event.currentTarget as HTMLElement;
    // fallow-ignore-next-line code-duplication -- five-line guard, not worth a shared module
    const next =
      event instanceof FocusEvent || event instanceof MouseEvent ? event.relatedTarget : null;
    if (next instanceof Node && title.contains(next)) return;
    closing = true;
    topic = null;
    sound(false);
  };

  reveal.addEventListener("transitionend", settle);
  const stop = () => window.clearTimeout(loadingTimer);

  for (const title of document.querySelectorAll<HTMLElement>(TITLE_SELECTOR)) {
    title.addEventListener("pointerenter", enter);
    title.addEventListener("pointerleave", leave);
    title.addEventListener("focusin", enter);
    title.addEventListener("focusout", leave);
  }

  return stop;
}
