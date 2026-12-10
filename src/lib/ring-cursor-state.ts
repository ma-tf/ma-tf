export type RingCursorState = "default" | "pointer" | "text" | "disabled";

type Point = { x: number; y: number };

const NON_TEXT_INPUTS = [
  "button",
  "submit",
  "reset",
  "checkbox",
  "radio",
  "range",
  "color",
  "file",
  "image",
  "hidden",
].map((type) => `[type=${type}]`);

const DISABLED_SELECTOR = [
  ":disabled",
  "[aria-disabled=true]",
  "[data-disabled=true]",
  "[data-disabled='']",
  ".cursor-not-allowed",
].join(",");

const TEXT_FIELD_SELECTOR = [
  `input:not(${NON_TEXT_INPUTS.join(",")})`,
  "textarea",
  "[contenteditable]:not([contenteditable=false])",
  ".cursor-text",
].join(",");

const POINTER_SELECTOR = [
  "a[href]",
  "button",
  "summary",
  "select",
  "label[for]",
  "[role=button]",
  "[role=link]",
  "[role=option]",
  "[role=menuitem]",
  "[role=tab]",
  "[role=checkbox]",
  "[role=switch]",
  "[role=slider]",
  ".cursor-pointer",
  ...NON_TEXT_INPUTS.map((type) => `input${type}`),
].join(",");

const PROSE_OPT_OUT_SELECTOR = ".cursor-default";

const SELECTABLE_USER_SELECT_VALUES = new Set(["text", "all", "contain"]);

export function ringCursorStateAt(
  target: Element | null,
  overProse: (target: Element) => boolean,
): RingCursorState {
  if (!target) return "default";
  if (target.closest(DISABLED_SELECTOR)) return "disabled";
  if (target.closest(TEXT_FIELD_SELECTOR)) return "text";
  if (target.closest(POINTER_SELECTOR)) return "pointer";
  if (target.closest(PROSE_OPT_OUT_SELECTOR)) return "default";
  return overProse(target) ? "text" : "default";
}

export function isSelectable(element: Element): boolean {
  for (let current: Element | null = element; current; current = current.parentElement) {
    const style = getComputedStyle(current);
    const values = [style.userSelect, style.webkitUserSelect];
    if (values.includes("none")) return false;
    if (values.some((value) => SELECTABLE_USER_SELECT_VALUES.has(value))) return true;
  }
  return true;
}

export function proseAt(point: Point): boolean {
  const node = document.caretPositionFromPoint
    ? document.caretPositionFromPoint(point.x, point.y)?.offsetNode
    : document.caretRangeFromPoint?.(point.x, point.y)?.startContainer;
  if (!(node instanceof Text) || !node.data.trim() || !node.parentElement) return false;
  const range = document.createRange();
  range.selectNodeContents(node);
  const over = Array.from(range.getClientRects()).some(
    (rect) =>
      point.x >= rect.left &&
      point.x <= rect.right &&
      point.y >= rect.top &&
      point.y <= rect.bottom,
  );
  return over && isSelectable(node.parentElement);
}
