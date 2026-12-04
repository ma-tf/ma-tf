import {
  cardKeyframes,
  flightMs,
  focalPixels,
  frameAt,
  isLateral,
  panRoute,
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
  reducedMotion: boolean;
  viewport: { width: number; height: number };
};

type Preparation = Event & { from: URL; to: URL; signal: AbortSignal };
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
const SUPPLEMENTARY_PATHS = ["/about", "/cv", "/contact", "/privacy", "/developers"];
const SUBPAGE_ROOTS: Readonly<Record<string, string>> = { "/posts": "/blog" };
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

type Place =
  | { kind: "home" }
  | { kind: "section"; turn: number; level: 0 | 1 }
  | { kind: "supplementary"; order: number };

const within = (path: string, root: string) => path === root || path.startsWith(`${root}/`);

function sectionPlace(path: string, level: 0 | 1): Place | undefined {
  const index = sectionPaths.findIndex((section) => within(path, section));
  return index < 0 ? undefined : { kind: "section", turn: index / sectionPaths.length, level };
}

function placeOf(path: string): Place | undefined {
  if (path === HOME_PATH) return { kind: "home" };
  const order = SUPPLEMENTARY_PATHS.indexOf(path);
  if (order >= 0) return { kind: "supplementary", order };
  const subpage = Object.entries(SUBPAGE_ROOTS).find(([root]) => path.startsWith(`${root}/`));
  return subpage ? sectionPlace(subpage[1], 1) : sectionPlace(path, 0);
}

type Viewport = RouteRequest["viewport"];
type SectionPlace = Extract<Place, { kind: "section" }>;

const isSupplementary = (place?: Place) => place?.kind === "supplementary";

function supplementaryRoute(from: Place | undefined, to: Place | undefined, viewport: Viewport) {
  if (!isSupplementary(to) && !isSupplementary(from)) return undefined;
  const earlier = to?.kind === "supplementary" && from?.kind === "supplementary";
  const leftward = earlier ? to.order < from.order : !isSupplementary(to);
  return sidewaysRoute(leftward ? "left" : "right", viewport.width, viewport.height);
}

function homeRoute(from: Place | undefined): FlightRoute {
  const turn = from?.kind === "section" ? from.turn : undefined;
  return { direction: "back", section: sectionCentre(turn) };
}

function sectionRoute(
  from: SectionPlace,
  to: SectionPlace,
  viewport: Viewport,
): FlightRoute | undefined {
  if (from.turn !== to.turn) {
    const [start, end] = [sectionCentre(from.turn), sectionCentre(to.turn)];
    return panRoute(start, end, viewport.width, viewport.height);
  }
  if (from.level === to.level) return undefined;
  const direction = to.level > from.level ? "forward" : "back";
  return { direction, section: sectionCentre() };
}

function intoSection(
  from: Place | undefined,
  to: SectionPlace,
  viewport: Viewport,
): FlightRoute | undefined {
  if (from?.kind === "home") return { direction: "forward", section: sectionCentre(to.turn) };
  return from?.kind === "section" ? sectionRoute(from, to, viewport) : undefined;
}

function placeRoute(
  from: Place | undefined,
  to: Place | undefined,
  viewport: Viewport,
): FlightRoute | undefined {
  const sideways = supplementaryRoute(from, to, viewport);
  if (sideways) return sideways;
  if (to?.kind === "home") return homeRoute(from);
  return to?.kind === "section" ? intoSection(from, to, viewport) : undefined;
}

export function flightRoute({
  from,
  to,
  reducedMotion,
  viewport,
}: RouteRequest): FlightRoute | undefined {
  if (reducedMotion || from.origin !== to.origin) return undefined;
  const fromPath = visitPath(from.pathname);
  const toPath = visitPath(to.pathname);
  if (fromPath === toPath) return undefined;
  return placeRoute(placeOf(fromPath), placeOf(toPath), viewport);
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
    const { from, to, signal } = event as Preparation;
    flight?.transition?.skipTransition();
    land();
    if (typeof root.startViewTransition !== "function") return;
    const reducedMotion = root.defaultView?.matchMedia(REDUCED_MOTION_QUERY).matches ?? true;
    const bounds = sphereBounds(root);
    const route = flightRoute({ from, to, reducedMotion, viewport: bounds });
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
    const finishesEntrance = isLateral(current.route) && !incoming.dataset.motion;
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
