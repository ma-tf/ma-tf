import {
  cardKeyframes,
  flightMs,
  focalPixels,
  fogKeyframes,
  frameAt,
  isSideways,
  sectionCentre,
  sidewaysRoute,
  type FlightFrame,
  type FlightRole,
  type FlightRoute,
} from "@features/home/runtime/flight-path";
import { settleGlyphs } from "@lib/glyph-resolve";
import { AFTER_SWAP_EVENT, BEFORE_SWAP_EVENT } from "@lib/page-lifecycle";
import { startRootState, visitPath } from "@lib/root-state";
import { playSfx, wakeSfx } from "@lib/sfx";
import { sectionPaths } from "@lib/site-nav";

type RouteRequest = {
  from: URL;
  to: URL;
  sourceElement?: Element | null | undefined;
  reducedMotion: boolean;
  viewport: { width: number; height: number };
};

type Preparation = Event & { from: URL; to: URL; sourceElement?: Element; signal: AbortSignal };
type BeforeSwap = Event & { newDocument: Document; signal: AbortSignal; viewTransition?: unknown };

type Flight = {
  route: FlightRoute;
  signal: AbortSignal;
  oldTop: number;
  transition?: ViewTransition;
  swapped?: boolean;
  animations: Animation[];
};

const HOME_PATH = "/";
const SIDEWAYS_PATHS = ["/about", "/contact", "/privacy", "/developers"];
const BACKDROP_SELECTOR = "[data-grid]";
const TITLE_SELECTOR = "[data-title]";
const SECTION_ALIASES: Readonly<Record<string, string>> = { "/posts": "/blog" };
const REDUCED_MOTION_QUERY = "(prefers-reduced-motion: reduce)";
const BEFORE_PREPARATION_EVENT = "astro:before-preparation";
const AFTER_PREPARATION_EVENT = "astro:after-preparation";
const OLD_TOP = "--flight-old-top";
const NEW_TOP = "--flight-new-top";
const CARD_PSEUDO_ELEMENTS: Readonly<Record<FlightRole, string>> = {
  leaving: "::view-transition-old(flight-card)",
  arriving: "::view-transition-new(flight-card)",
};

let flight: Flight | undefined;

const within = (path: string, root: string) => path === root || path.startsWith(`${root}/`);

function sectionTurn(path: string) {
  const alias = Object.entries(SECTION_ALIASES).find(([root]) => within(path, root));
  const owner = alias ? alias[1] : path;
  const index = sectionPaths.findIndex((section) => within(owner, section));
  return index < 0 ? undefined : index / sectionPaths.length;
}

export function flightRoute({
  from,
  to,
  sourceElement,
  reducedMotion,
  viewport: { width, height },
}: RouteRequest): FlightRoute | undefined {
  if (reducedMotion || from.origin !== to.origin) return undefined;
  const fromPath = visitPath(from.pathname);
  const toPath = visitPath(to.pathname);
  if (fromPath === toPath) return undefined;
  if (SIDEWAYS_PATHS.includes(toPath)) return sidewaysRoute("right", width, height);
  if (toPath === HOME_PATH && SIDEWAYS_PATHS.includes(fromPath)) {
    return sidewaysRoute("left", width, height);
  }
  if (toPath === HOME_PATH) {
    return { direction: "back", section: sectionCentre(sectionTurn(fromPath)) };
  }
  const turn = sectionTurn(toPath);
  const fromTitle = fromPath === HOME_PATH && Boolean(sourceElement?.closest(TITLE_SELECTOR));
  if (!fromTitle || turn === undefined) return undefined;
  return { direction: "forward", section: sectionCentre(turn) };
}

export function flightFrame(): FlightFrame | undefined {
  if (!flight?.transition) return undefined;
  const elapsed = Number(flight.animations[0]?.currentTime ?? 0);
  return frameAt(flight.route, elapsed / flightMs(flight.route));
}

function isNativeTransition(root: Document, transition: unknown): transition is ViewTransition {
  const Native = root.defaultView?.ViewTransition;
  return typeof Native === "function" && transition instanceof Native;
}

const started = new WeakSet<Document>();

export function startFlight(root: Document = document) {
  if (started.has(root)) return;
  started.add(root);
  startRootState();

  const html = root.documentElement;
  const mainTop = () => root.querySelector("main")?.getBoundingClientRect().top ?? 0;

  const land = () => {
    for (const animation of flight?.animations ?? []) animation.cancel();
    flight = undefined;
    delete html.dataset.flight;
    html.style.removeProperty(OLD_TOP);
    html.style.removeProperty(NEW_TOP);
  };

  const viewport = () => ({
    width: root.defaultView?.innerWidth ?? 0,
    height: root.defaultView?.innerHeight ?? 0,
  });

  const fly = (current: Flight) => {
    const { width, height } = viewport();
    const focal = focalPixels(width, height);
    const timing = { duration: flightMs(current.route), fill: "both" } as const;
    current.animations = (["leaving", "arriving"] as const).map((role) =>
      html.animate(cardKeyframes(current.route, role, focal), {
        ...timing,
        pseudoElement: CARD_PSEUDO_ELEMENTS[role],
      }),
    );
    if (!isSideways(current.route)) return;
    const backdrop = root.querySelector(BACKDROP_SELECTOR);
    if (backdrop) current.animations.push(backdrop.animate(fogKeyframes(), timing));
  };

  root.addEventListener(BEFORE_PREPARATION_EVENT, (event) => {
    const { from, to, sourceElement, signal } = event as Preparation;
    flight?.transition?.skipTransition();
    land();
    if (typeof root.startViewTransition !== "function") return;
    const reducedMotion = root.defaultView?.matchMedia(REDUCED_MOTION_QUERY).matches ?? true;
    const route = flightRoute({ from, to, sourceElement, reducedMotion, viewport: viewport() });
    if (!route) return;
    flight = { route, signal, oldTop: 0, animations: [] };
    wakeSfx();
  });

  root.addEventListener(AFTER_PREPARATION_EVENT, () => {
    if (!flight) return;
    html.dataset.flight = flight.route.direction;
    flight.oldTop = mainTop();
  });

  root.addEventListener(BEFORE_SWAP_EVENT, (event) => {
    const { newDocument, signal, viewTransition } = event as BeforeSwap;
    const current = flight;
    if (!current || current.signal !== signal) return;
    if (!isNativeTransition(root, viewTransition)) return land();
    current.transition = viewTransition;
    const incoming = newDocument.documentElement;
    incoming.dataset.flight = current.route.direction;
    const finishesEntrance = isSideways(current.route) && !incoming.dataset.motion;
    if (finishesEntrance) incoming.dataset.motion = "revisit";
    const settle = () => {
      if (flight === current) land();
    };
    const play = () => {
      if (flight === current) playSfx("flight");
    };
    const abandon = () => {
      if (flight !== current) return;
      land();
      const page = current.swapped ? html : incoming;
      delete page.dataset.flight;
      if (!finishesEntrance || page.dataset.motion !== "revisit") return;
      if (current.swapped) settleGlyphs(root);
      delete page.dataset.motion;
    };
    viewTransition.ready.then(() => {
      if (flight !== current) return;
      fly(current);
      void current.animations[0]?.ready.then(play, () => {});
    }, abandon);
    viewTransition.finished.then(settle, settle);
  });

  root.addEventListener(AFTER_SWAP_EVENT, () => {
    if (!flight?.transition) return;
    flight.swapped = true;
    html.style.setProperty(OLD_TOP, `${flight.oldTop}px`);
    html.style.setProperty(NEW_TOP, `${mainTop()}px`);
  });
}
