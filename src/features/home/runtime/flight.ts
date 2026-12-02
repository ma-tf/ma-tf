import {
  FLIGHT_MS,
  cardKeyframes,
  focalPixels,
  frameAt,
  sectionCentre,
  type FlightFrame,
  type FlightRole,
  type FlightRoute,
} from "@features/home/runtime/flight-path";
import { AFTER_SWAP_EVENT, BEFORE_SWAP_EVENT } from "@lib/page-lifecycle";
import { visitPath } from "@lib/root-state";
import { playSfx, wakeSfx } from "@lib/sfx";
import { sectionPaths } from "@lib/site-nav";

type RouteRequest = {
  from: URL;
  to: URL;
  sourceElement?: Element | null | undefined;
  reducedMotion: boolean;
};

type Preparation = Event & { from: URL; to: URL; sourceElement?: Element; signal: AbortSignal };
type BeforeSwap = Event & { newDocument: Document; signal: AbortSignal; viewTransition?: unknown };

type Flight = {
  route: FlightRoute;
  signal: AbortSignal;
  oldTop: number;
  transition?: ViewTransition;
  cards: Animation[];
};

const HOME_PATH = "/";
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
}: RouteRequest): FlightRoute | undefined {
  if (reducedMotion || from.origin !== to.origin) return undefined;
  const fromPath = visitPath(from.pathname);
  const toPath = visitPath(to.pathname);
  if (fromPath === toPath) return undefined;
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
  const elapsed = Number(flight.cards[0]?.currentTime ?? 0);
  return frameAt(flight.route, elapsed / FLIGHT_MS);
}

function isNativeTransition(root: Document, transition: unknown): transition is ViewTransition {
  const Native = root.defaultView?.ViewTransition;
  return typeof Native === "function" && transition instanceof Native;
}

const started = new WeakSet<Document>();

export function startFlight(root: Document = document) {
  if (started.has(root)) return;
  started.add(root);

  const html = root.documentElement;
  const mainTop = () => root.querySelector("main")?.getBoundingClientRect().top ?? 0;

  const land = () => {
    for (const card of flight?.cards ?? []) card.cancel();
    flight = undefined;
    delete html.dataset.flight;
    html.style.removeProperty(OLD_TOP);
    html.style.removeProperty(NEW_TOP);
  };

  const fly = (current: Flight) => {
    const view = root.defaultView;
    const focal = focalPixels(view?.innerWidth ?? 0, view?.innerHeight ?? 0);
    current.cards = (["leaving", "arriving"] as const).map((role) =>
      html.animate(cardKeyframes(current.route, role, focal), {
        duration: FLIGHT_MS,
        fill: "both",
        pseudoElement: CARD_PSEUDO_ELEMENTS[role],
      }),
    );
  };

  root.addEventListener(BEFORE_PREPARATION_EVENT, (event) => {
    const { from, to, sourceElement, signal } = event as Preparation;
    flight?.transition?.skipTransition();
    land();
    if (typeof root.startViewTransition !== "function") return;
    const reducedMotion = root.defaultView?.matchMedia(REDUCED_MOTION_QUERY).matches ?? true;
    const route = flightRoute({ from, to, sourceElement, reducedMotion });
    if (!route) return;
    flight = { route, signal, oldTop: 0, cards: [] };
    wakeSfx();
  });

  root.addEventListener(AFTER_PREPARATION_EVENT, () => {
    if (!flight) return;
    flight.oldTop = mainTop();
    html.dataset.flight = flight.route.direction;
  });

  root.addEventListener(BEFORE_SWAP_EVENT, (event) => {
    const { newDocument, signal, viewTransition } = event as BeforeSwap;
    const current = flight;
    if (!current || current.signal !== signal) return;
    if (!isNativeTransition(root, viewTransition)) return land();
    current.transition = viewTransition;
    newDocument.documentElement.dataset.flight = current.route.direction;
    const settle = () => {
      if (flight === current) land();
    };
    viewTransition.ready.then(() => {
      if (flight !== current) return;
      fly(current);
      playSfx("flight");
    }, settle);
    viewTransition.finished.then(settle, settle);
  });

  root.addEventListener(AFTER_SWAP_EVENT, () => {
    if (!flight?.transition) return;
    html.style.setProperty(OLD_TOP, `${flight.oldTop}px`);
    html.style.setProperty(NEW_TOP, `${mainTop()}px`);
  });
}
