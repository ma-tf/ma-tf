import {
  cardKeyframes,
  cardPose,
  type CardPose,
  focalPixels,
  type FlightFrame,
  type FlightRole,
  type FlightRoute,
} from "@features/home/runtime/flight-path";
import { planFlight } from "@features/home/runtime/flight-plan";
import { createFlightSession, type Flight } from "@features/home/runtime/flight-session";
import { REDUCED_MOTION_QUERY } from "@lib/client/reduced-motion";
import { AFTER_SWAP_EVENT, BEFORE_SWAP_EVENT } from "@lib/page-lifecycle";
import { startRootState, visitPath } from "@lib/root-state";
import { playSfx, wakeSfx } from "@lib/sfx";

const FLIGHT_FADE_MS = 600;

type RouteRequest = {
  from: URL;
  to: URL;
  reducedMotion: boolean;
  viewport: { width: number; height: number };
};

type Preparation = Event & { from: URL; to: URL; signal: AbortSignal };
type BeforeSwap = Event & { newDocument: Document; signal: AbortSignal; viewTransition?: unknown };

type Bounds = { width: number; height: number; centre: number; bottom: number };

type Stage = {
  signal: AbortSignal;
  bounds: Bounds;
  oldTop: number;
  transition?: ViewTransition;
  animations: Animation[];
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

const session = createFlightSession<Stage>();

export function flightRoute({
  from,
  to,
  reducedMotion,
  viewport,
}: RouteRequest): FlightRoute | undefined {
  if (reducedMotion || from.origin !== to.origin) return undefined;
  if (!(viewport.width > 0 && viewport.height > 0)) return undefined;
  return planFlight(visitPath(from.pathname), visitPath(to.pathname), viewport);
}

// The canvas, not the viewport: mobile `vh` assumes the toolbar hidden, so `50vh` sits below
// the sphere's centre whenever the toolbar shows.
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

export function flightFrame(time: number): FlightFrame | undefined {
  return session.frame(time);
}

export type LeavingCard = CardPose & { t: number; origin: { x: number; y: number } };

export function leavingCard(time: number): LeavingCard | undefined {
  const at = session.progress(time);
  if (!at) return undefined;
  const { route, detail } = at.flight;
  const { width, height, centre } = detail.bounds;
  return {
    ...cardPose(route, "leaving", at.t, focalPixels(width, height)),
    t: at.t,
    origin: { x: width / 2, y: centre },
  };
}

const started = new WeakSet<Document>();

export function startFlight(root: Document = document) {
  if (started.has(root)) return;
  started.add(root);
  startRootState();

  const html = root.documentElement;
  const mainTop = () => root.querySelector("main")?.getBoundingClientRect().top ?? 0;

  const clear = (flight: Flight<Stage> | undefined) => {
    for (const animation of flight?.detail.animations ?? []) animation.cancel();
    delete html.dataset.flight;
    html.style.removeProperty(OLD_TOP);
    html.style.removeProperty(NEW_TOP);
    html.style.removeProperty(CENTRE);
    html.style.removeProperty(BOTTOM);
  };

  const abandon = (flight?: Flight<Stage>) => {
    const abandoned = session.abandon(flight);
    abandoned?.detail.transition?.skipTransition();
    return abandoned;
  };

  root.addEventListener(BEFORE_PREPARATION_EVENT, (event) => {
    const { from, to, signal } = event as Preparation;
    clear(abandon());
    if (typeof root.startViewTransition !== "function") return;
    const reducedMotion = root.defaultView?.matchMedia(REDUCED_MOTION_QUERY).matches ?? true;
    const bounds = sphereBounds(root);
    const route = flightRoute({ from, to, reducedMotion, viewport: bounds });
    if (!route) return;
    const flight = session.begin(route, { signal, bounds, oldTop: 0, animations: [] });
    signal.addEventListener(
      "abort",
      () => {
        if (abandon(flight)) clear(flight);
      },
      { once: true },
    );
    wakeSfx();
  });

  root.addEventListener(AFTER_PREPARATION_EVENT, () => {
    const flight = session.current();
    if (!flight || !session.prepare(flight)) return;
    html.dataset.flight = flight.route.direction;
    flight.detail.oldTop = mainTop();
  });

  root.addEventListener(BEFORE_SWAP_EVENT, (event) => {
    const { newDocument, signal, viewTransition } = event as BeforeSwap;
    const flight = session.current();
    if (flight?.detail.signal !== signal) return;
    const NativeTransition = root.defaultView?.ViewTransition;
    // A router-simulated transition after the browser's own (a swipe back) lands at once.
    if (typeof NativeTransition !== "function" || !(viewTransition instanceof NativeTransition)) {
      return clear(session.abandon(flight));
    }
    if (!session.swap(flight)) return;
    flight.detail.transition = viewTransition;
    const incoming = newDocument.documentElement;
    incoming.dataset.flight = flight.route.direction;
    const { route } = flight;
    const { bounds, animations } = flight.detail;
    const step = (time: number) => {
      const elapsed = session.advance(flight, time);
      if (elapsed === undefined) return;
      const done = elapsed >= route.ms;
      for (const animation of animations) {
        if (done) animation.finish();
        else animation.currentTime = elapsed;
      }
      if (!done) root.defaultView?.requestAnimationFrame(step);
    };
    viewTransition.ready.then(
      () => {
        if (!session.animate(flight)) return;
        const focal = focalPixels(bounds.width, bounds.height);
        for (const role of ["leaving", "arriving"] as const) {
          const animation = html.animate(cardKeyframes(route, role, focal), {
            duration: route.ms,
            fill: "both",
            pseudoElement: CARD_PSEUDO_ELEMENTS[role],
          });
          // Running, it would play on the compositor and glide on while the main-thread sphere
          // skips frames on a busy phone; `step` drives it from the clock the sphere reads.
          animation.pause();
          animations.push(animation);
        }
        root.defaultView?.requestAnimationFrame(step);
        void animations[0]?.ready.then(
          () => {
            // The bells far outlast a flight: fade them at landing and let the plate reverb ring on.
            if (flight.phase === "animating")
              playSfx("flight", { maxMs: route.ms, fadeMs: FLIGHT_FADE_MS });
          },
          () => {},
        );
      },
      () => {
        if (!session.abandon(flight)) return;
        clear(flight);
        delete incoming.dataset.flight;
      },
    );
    const settle = () => {
      if (session.land(flight)) clear(flight);
    };
    viewTransition.finished.then(settle, settle);
  });

  root.addEventListener(AFTER_SWAP_EVENT, () => {
    const flight = session.flying();
    if (!flight) return;
    html.style.setProperty(OLD_TOP, `${flight.detail.oldTop}px`);
    html.style.setProperty(NEW_TOP, `${mainTop()}px`);
    html.style.setProperty(CENTRE, `${flight.detail.bounds.centre}px`);
    html.style.setProperty(BOTTOM, `${flight.detail.bounds.bottom}px`);
  });
}
