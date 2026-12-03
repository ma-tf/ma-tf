import {
  cardKeyframes,
  flightMs,
  focalPixels,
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

type Bounds = { width: number; height: number; centre: number; bottom: number };

type Flight = {
  route: FlightRoute;
  signal: AbortSignal;
  bounds: Bounds;
  oldTop: number;
  transition?: ViewTransition;
  swapped?: boolean;
  animations: Animation[];
  now: () => number;
  launchedAt?: number;
};

const HOME_PATH = "/";
const SIDEWAYS_PATHS = ["/about", "/contact", "/privacy", "/developers"];
const TITLE_SELECTOR = "[data-title]";
const SECTION_ALIASES: Readonly<Record<string, string>> = { "/posts": "/blog" };
const REDUCED_MOTION_QUERY = "(prefers-reduced-motion: reduce)";
const BEFORE_PREPARATION_EVENT = "astro:before-preparation";
const AFTER_PREPARATION_EVENT = "astro:after-preparation";
const OLD_TOP = "--flight-old-top";
const NEW_TOP = "--flight-new-top";
const CENTRE = "--flight-centre";
const BOTTOM = "--flight-bottom";
const SPHERE_SELECTOR = "canvas[data-sphere-grid]";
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

export function sphereBounds(root: Document): Bounds {
  const sphere = root.querySelector(SPHERE_SELECTOR)?.getBoundingClientRect();
  if (sphere && sphere.width > 0 && sphere.height > 0) {
    const { width, height, top, bottom } = sphere;
    return { width, height, centre: top + height / 2, bottom };
  }
  const width = root.defaultView?.innerWidth ?? 0;
  const height = root.defaultView?.innerHeight ?? 0;
  return { width, height, centre: height / 2, bottom: height };
}

function elapsedOf({ route, now, launchedAt }: Flight) {
  if (launchedAt === undefined) return 0;
  return Math.min(Math.max(now() - launchedAt, 0), flightMs(route));
}

export function flightFrame(): FlightFrame | undefined {
  if (!flight?.transition) return undefined;
  return frameAt(flight.route, elapsedOf(flight) / flightMs(flight.route));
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
    html.style.removeProperty(CENTRE);
    html.style.removeProperty(BOTTOM);
  };

  const fly = (current: Flight) => {
    const focal = focalPixels(current.bounds.width, current.bounds.height);
    const timing = { duration: flightMs(current.route), fill: "both" } as const;
    current.animations = (["leaving", "arriving"] as const).map((role) =>
      html.animate(cardKeyframes(current.route, role, focal), {
        ...timing,
        pseudoElement: CARD_PSEUDO_ELEMENTS[role],
      }),
    );
    for (const animation of current.animations) animation.pause();
    current.launchedAt = current.now();
    const step = () => {
      if (flight !== current) return;
      const elapsed = elapsedOf(current);
      const done = elapsed >= timing.duration;
      for (const animation of current.animations) {
        if (done) animation.finish();
        else animation.currentTime = elapsed;
      }
      if (!done) root.defaultView?.requestAnimationFrame(step);
    };
    step();
  };

  const now = () => Number(root.timeline.currentTime ?? root.defaultView?.performance.now() ?? 0);

  root.addEventListener(BEFORE_PREPARATION_EVENT, (event) => {
    const { from, to, sourceElement, signal } = event as Preparation;
    flight?.transition?.skipTransition();
    land();
    if (typeof root.startViewTransition !== "function") return;
    const reducedMotion = root.defaultView?.matchMedia(REDUCED_MOTION_QUERY).matches ?? true;
    const bounds = sphereBounds(root);
    const route = flightRoute({ from, to, sourceElement, reducedMotion, viewport: bounds });
    if (!route) return;
    flight = { route, signal, bounds, oldTop: 0, animations: [], now };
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
    html.style.setProperty(CENTRE, `${flight.bounds.centre}px`);
    html.style.setProperty(BOTTOM, `${flight.bounds.bottom}px`);
  });
}
