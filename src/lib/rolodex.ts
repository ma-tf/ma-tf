import { AFTER_SWAP_EVENT, BEFORE_SWAP_EVENT } from "@lib/page-lifecycle";
import { visitPath } from "@lib/root-state";

export type RolodexTurn = "forward" | "back";

export type TurnRequest = {
  from: URL;
  to: URL;
  sourceElement?: Element | null | undefined;
  reducedMotion: boolean;
};

type Preparation = Event & { from: URL; to: URL; sourceElement?: Element };
type BeforeSwap = Event & {
  newDocument: Document;
  viewTransition?: { finished: Promise<unknown> };
};

const HOME_PATH = "/";
const TITLE_SELECTOR = "[data-title]";
const REDUCED_MOTION_QUERY = "(prefers-reduced-motion: reduce)";
const BEFORE_PREPARATION_EVENT = "astro:before-preparation";
const AFTER_PREPARATION_EVENT = "astro:after-preparation";
const OLD_TOP = "--rolodex-old-top";
const NEW_TOP = "--rolodex-new-top";

export function rolodexTurn({
  from,
  to,
  sourceElement,
  reducedMotion,
}: TurnRequest): RolodexTurn | undefined {
  if (reducedMotion || from.origin !== to.origin) return undefined;
  const fromHome = visitPath(from.pathname) === HOME_PATH;
  const toHome = visitPath(to.pathname) === HOME_PATH;
  if (fromHome === toHome) return undefined;
  if (toHome) return "back";
  return sourceElement?.closest(TITLE_SELECTOR) ? "forward" : undefined;
}

const started = new WeakSet<Document>();

export function startRolodex(root: Document = document) {
  if (started.has(root)) return;
  started.add(root);

  const html = root.documentElement;
  let pending: RolodexTurn | undefined;
  let navigation = 0;
  let oldTop = 0;

  const mainTop = () => root.querySelector("main")?.getBoundingClientRect().top ?? 0;

  const clear = () => {
    pending = undefined;
    delete html.dataset.rolodex;
    html.style.removeProperty(OLD_TOP);
    html.style.removeProperty(NEW_TOP);
  };

  root.addEventListener(BEFORE_PREPARATION_EVENT, (event) => {
    const { from, to, sourceElement } = event as Preparation;
    navigation += 1;
    clear();
    pending = rolodexTurn({
      from,
      to,
      sourceElement,
      reducedMotion: root.defaultView?.matchMedia(REDUCED_MOTION_QUERY).matches ?? false,
    });
  });

  root.addEventListener(AFTER_PREPARATION_EVENT, () => {
    if (!pending) return;
    oldTop = mainTop();
    html.dataset.rolodex = pending;
  });

  root.addEventListener(BEFORE_SWAP_EVENT, (event) => {
    if (!pending) return;
    const { newDocument, viewTransition } = event as BeforeSwap;
    newDocument.documentElement.dataset.rolodex = pending;
    const current = navigation;
    const finish = () => {
      if (current === navigation) clear();
    };
    if (viewTransition) viewTransition.finished.then(finish, finish);
    else finish();
  });

  root.addEventListener(AFTER_SWAP_EVENT, () => {
    if (!pending) return;
    html.style.setProperty(OLD_TOP, `${oldTop}px`);
    html.style.setProperty(NEW_TOP, `${mainTop()}px`);
  });
}
