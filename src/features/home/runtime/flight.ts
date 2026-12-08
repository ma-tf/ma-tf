import type { Vec3 } from "@features/home/runtime/sphere-geometry";
import type { Place } from "@lib/page-inventory";

import {
  cardKeyframes,
  depthRoute,
  focalPixels,
  frameAt,
  lateralRoute,
  placeCentre,
  type FlightFrame,
  type FlightRole,
  type FlightRoute,
} from "@features/home/runtime/flight-path";
import { passage } from "@features/home/runtime/passage";
import { REDUCED_MOTION_QUERY } from "@lib/client/reduced-motion";
import { AFTER_SWAP_EVENT, BEFORE_SWAP_EVENT } from "@lib/page-lifecycle";
import { startRootState, visitPath } from "@lib/root-state";
import { playSfx, wakeSfx } from "@lib/sfx";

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

export function flightRoute({
  from,
  to,
  reducedMotion,
  viewport,
}: RouteRequest): FlightRoute | undefined {
  if (reducedMotion || from.origin !== to.origin) return undefined;
  if (!(viewport.width > 0 && viewport.height > 0)) return undefined;
  const fromPath = visitPath(from.pathname);
  const toPath = visitPath(to.pathname);
  const flightPassage = passage(fromPath, toPath);
  if (!flightPassage) return undefined;
  const start = placeCentre(flightPassage.from, viewport);
  const relative = (place: Place): Vec3 => {
    const [x, y, z] = placeCentre(place, viewport);
    return [x - start[0], y - start[1], z - start[2]];
  };
  const offset = relative(flightPassage.to);
  const waypoints = flightPassage.waypoints.map(relative);
  let seed = 2166136261;
  for (const char of `${fromPath}>${toPath}`) {
    seed = Math.imul(seed ^ char.charCodeAt(0), 16777619);
  }
  if (flightPassage.kind === "depth") {
    return depthRoute(offset, waypoints, (seed >>> 0) / 2 ** 32, viewport);
  }
  const heading = flightPassage.kind === "pan" ? "pan" : offset[0] > 0 ? "right" : "left";
  return lateralRoute(heading, [...waypoints, offset], viewport, (seed >>> 0) / 2 ** 32);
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
  return Math.min(Math.max(now() - launchedAt, 0), route.ms);
}

export function flightFrame(): FlightFrame | undefined {
  if (!flight?.transition) return undefined;
  return frameAt(flight.route, elapsedOf(flight) / flight.route.ms);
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
    const NativeTransition = root.defaultView?.ViewTransition;
    if (typeof NativeTransition !== "function" || !(viewTransition instanceof NativeTransition)) {
      return land();
    }
    current.transition = viewTransition;
    const incoming = newDocument.documentElement;
    incoming.dataset.flight = current.route.direction;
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
    };
    viewTransition.ready.then(() => {
      if (flight !== current) return;
      const focal = focalPixels(current.bounds.width, current.bounds.height);
      const timing = { duration: current.route.ms, fill: "both" } as const;
      current.animations = (["leaving", "arriving"] as const).map((role) =>
        html.animate(cardKeyframes(current.route, role, focal), {
          ...timing,
          pseudoElement: CARD_PSEUDO_ELEMENTS[role],
        }),
      );
      for (const animation of current.animations) animation.pause();
      const step = () => {
        if (flight !== current) return;
        current.launchedAt ??= current.now();
        const elapsed = elapsedOf(current);
        const done = elapsed >= timing.duration;
        for (const animation of current.animations) {
          if (done) animation.finish();
          else animation.currentTime = elapsed;
        }
        if (!done) root.defaultView?.requestAnimationFrame(step);
      };
      root.defaultView?.requestAnimationFrame(step);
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
