import { BEFORE_SWAP_EVENT } from "@lib/page-lifecycle";

const VISITED_KEY = "visited-pages";
const THEME_KEY = "theme";
const TRAILING_SLASHES = /\/+$/;
const REVISIT = "revisit";
const GREETED_KEY = "greeted";
const GREETED_PATH = "/";

export const RING_CURSOR = "ring";

// Runs before the body parses, so a revisit never flashes. Visits are per tab, so a new tab
// plays each entrance once.
export const VISIT_SCRIPT = `(() => {
  const key = ${JSON.stringify(VISITED_KEY)};
  const path = location.pathname.replace(${String(TRAILING_SLASHES)}, "") || "/";
  if (path === ${JSON.stringify(GREETED_PATH)} && !navigator.webdriver) {
    try {
      if (!localStorage.getItem(${JSON.stringify(GREETED_KEY)})) document.documentElement.dataset.greeting = "";
    } catch {}
  } else if (path !== ${JSON.stringify(GREETED_PATH)}) {
    // Arriving anywhere but the homepage is a visit: going home afterwards skips the greeting.
    try {
      localStorage.setItem(${JSON.stringify(GREETED_KEY)}, "1");
    } catch {}
  }
  let visited = [];
  try {
    const stored = JSON.parse(sessionStorage.getItem(key) || "[]");
    if (Array.isArray(stored)) visited = stored.filter((entry) => typeof entry === "string");
  } catch {}
  if (visited.includes(path)) {
    document.documentElement.dataset.motion = ${JSON.stringify(REVISIT)};
    return;
  }
  try {
    sessionStorage.setItem(key, JSON.stringify([...visited, path]));
  } catch {}
})();`;

type BeforeSwap = Event & { newDocument: Document; to: URL };

export function visitPath(pathname: string): string {
  return pathname.replace(TRAILING_SLASHES, "") || "/";
}

function readVisited(): string[] {
  try {
    const stored: unknown = JSON.parse(sessionStorage.getItem(VISITED_KEY) || "[]");
    return Array.isArray(stored) ? stored.filter((entry) => typeof entry === "string") : [];
  } catch {
    return [];
  }
}

function writeVisited(paths: string[]): void {
  try {
    sessionStorage.setItem(VISITED_KEY, JSON.stringify(paths));
  } catch {
    return;
  }
}

export function recordVisit(pathname: string): boolean {
  const path = visitPath(pathname);
  const visited = readVisited();
  if (visited.includes(path)) return true;
  writeVisited([...visited, path]);
  return false;
}

export function forgetVisit(pathname: string): void {
  const path = visitPath(pathname);
  writeVisited(readVisited().filter((entry) => entry !== path));
}

export function forgetAllVisits(): void {
  writeVisited([]);
}

export function isGreeting(): boolean {
  return "greeting" in document.documentElement.dataset;
}

export function markGreeted(): void {
  try {
    localStorage.setItem(GREETED_KEY, "1");
  } catch {
    return;
  }
}

export function forgetGreeting(): void {
  try {
    localStorage.removeItem(GREETED_KEY);
  } catch {
    return;
  }
}

// The router does not re-run VISIT_SCRIPT, so the incoming document is marked before the swap.
export function carryRootState(next: Document, to: URL): void {
  const root = next.documentElement;
  if (document.documentElement.dataset.cursor === RING_CURSOR) root.dataset.cursor = RING_CURSOR;
  else delete root.dataset.cursor;
  let dark = true;
  try {
    dark = localStorage.getItem(THEME_KEY) !== "light";
  } catch {
    dark = true;
  }
  root.classList.toggle("dark", dark);
  if (recordVisit(to.pathname)) root.dataset.motion = REVISIT;
  else delete root.dataset.motion;
  delete root.dataset.greeting;
  if (visitPath(to.pathname) !== GREETED_PATH || navigator.webdriver) return;
  try {
    if (!localStorage.getItem(GREETED_KEY)) root.dataset.greeting = "";
  } catch {
    return;
  }
}

export function markRingCursor(drawn: boolean): void {
  if (drawn) document.documentElement.dataset.cursor = RING_CURSOR;
  else delete document.documentElement.dataset.cursor;
}

export function markMotionSkipped(root: Document): void {
  root.documentElement.dataset.motion = "skipped";
}

let started = false;

export function startRootState(): void {
  if (started) return;
  started = true;
  document.addEventListener(BEFORE_SWAP_EVENT, (event) => {
    const { newDocument, to } = event as BeforeSwap;
    carryRootState(newDocument, to);
  });
}
