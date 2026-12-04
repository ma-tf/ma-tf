import {
  FOCAL,
  REST_CAMERA,
  SPHERE_RADIUS,
  VIEWBOX_SIZE,
  type Vec3,
} from "@features/home/runtime/sphere-geometry";

type DepthRoute = { direction: "forward" | "back"; section: Vec3 };
type Heading = readonly [number, number];
type LateralRoute = {
  direction: "right" | "left" | "pan";
  destination: Vec3;
  eyeDistance: number;
  ms: number;
};
export type FlightRoute = DepthRoute | LateralRoute;
export type FlightRole = "leaving" | "arriving";
type SphereView = { camera: Vec3; opacity: number };
export type FlightFrame = Record<FlightRole, SphereView> & { fog: number };

const DEPTH_FLIGHT_MS = 900;
const LAUNCH_SPEED = 0.3;
const SIDEWAYS_FLIGHT_MS = 1400;
const SECTION_PAN_MS = 900;
const HEADINGS: Readonly<Record<"right" | "left", Heading>> = { right: [1, 0], left: [-1, 0] };
const PHASE_REFERENCE_MS = SIDEWAYS_FLIGHT_MS;
const PULL_PHASE_MS = 400;
const PAN_PHASE_START_MS = 200;
const PAN_PHASE_MS = 1000;
const PUSH_PHASE_START_MS = 1000;
const PUSH_PHASE_MS = 400;
const SPHERE_FILL = 0.85;
const SPACING_MARGIN = 0.1;
const SAMPLE_MS = 10;
export const DEPTH_FOG = 0.3;
export const MAX_CARD_SCALE = 20;
const SECTION_DEPTH = 14;
const SECTION_SPREAD = 3.4;
const MIN_RATIO = 1 / MAX_CARD_SCALE;
const FADE_RATIO = 0.5;
const ARRIVAL_SPAN = 0.5;
const ORIGIN: Vec3 = [0, 0, 0];
const REST_DEPTH = -REST_CAMERA[2];
const TAU = Math.PI * 2;

const clamp = (value: number) => Math.min(1, Math.max(0, value));
const ease = (t: number) => (t < 0.5 ? 4 * t ** 3 : 1 - (-2 * t + 2) ** 3 / 2);
const easeOut = (t: number) => 1 - (1 - t) ** 3;
const launch = (t: number) => LAUNCH_SPEED * t * (1 - t) ** 2 + t ** 2 * (3 - 2 * t);
const relative = ([x, y, z]: Vec3, [cx, cy, cz]: Vec3): Vec3 => [x - cx, y - cy, z - cz];

export function sectionCentre(turn?: number): Vec3 {
  if (turn === undefined) return [0, 0, SECTION_DEPTH];
  const angle = turn * TAU;
  return [SECTION_SPREAD * Math.sin(angle), SECTION_SPREAD * Math.cos(angle), SECTION_DEPTH];
}

function lateralRoute(
  direction: LateralRoute["direction"],
  [dx, dy]: Heading,
  ms: number,
  width: number,
  height: number,
): LateralRoute {
  const longest = Math.max(width, height);
  const visible = (side: number) => (VIEWBOX_SIZE / 2) * (side / longest);
  const eyeDistance = Math.hypot(
    SPHERE_RADIUS,
    (SPHERE_RADIUS * FOCAL) / (SPHERE_FILL * visible(Math.min(width, height))),
  );
  const offScreen = (side: number, along: number) => {
    if (along === 0) return Infinity;
    const slope = visible(side) / FOCAL;
    const clear = eyeDistance * slope + SPHERE_RADIUS * Math.hypot(1, slope) + SPACING_MARGIN;
    return clear / Math.abs(along);
  };
  const spacing = Math.min(offScreen(width, dx), offScreen(height, dy));
  return { direction, destination: [dx * spacing, dy * spacing, 0], eyeDistance, ms };
}

export const sidewaysRoute = (direction: "right" | "left", width: number, height: number) =>
  lateralRoute(direction, HEADINGS[direction], SIDEWAYS_FLIGHT_MS, width, height);

export function panRoute(from: Vec3, to: Vec3, width: number, height: number): LateralRoute {
  const x = to[0] - from[0];
  const y = to[1] - from[1];
  const length = Math.hypot(x, y);
  return lateralRoute("pan", [x / length, y / length], SECTION_PAN_MS, width, height);
}

export const isLateral = (route: FlightRoute): route is LateralRoute => "destination" in route;

export const flightMs = (route: FlightRoute) => (isLateral(route) ? route.ms : DEPTH_FLIGHT_MS);

const phase = (t: number, start: number, duration: number) =>
  clamp((clamp(t) * PHASE_REFERENCE_MS - start) / duration);

const pulledBack = (t: number) =>
  easeOut(phase(t, 0, PULL_PHASE_MS)) - ease(phase(t, PUSH_PHASE_START_MS, PUSH_PHASE_MS));

function lateralCameraAt({ destination, eyeDistance }: LateralRoute, t: number): Vec3 {
  const panned = ease(phase(t, PAN_PHASE_START_MS, PAN_PHASE_MS));
  return [
    destination[0] * panned,
    destination[1] * panned,
    (REST_DEPTH - eyeDistance) * pulledBack(t),
  ];
}

function depthCameraAt({ direction, section }: DepthRoute, t: number): Vec3 {
  const eased = launch(clamp(t));
  const travelled = direction === "forward" ? eased : 1 - eased;
  const swung = 1 - (1 - travelled) ** 2;
  return [section[0] * swung, section[1] * swung, section[2] * travelled];
}

const cameraAt = (route: FlightRoute, t: number) =>
  isLateral(route) ? lateralCameraAt(route, t) : depthCameraAt(route, t);

const isAtOrigin = ({ direction }: FlightRoute, role: FlightRole) =>
  (direction !== "back") === (role === "leaving");

function centreOf(route: FlightRoute, role: FlightRole) {
  if (isAtOrigin(route, role)) return ORIGIN;
  return isLateral(route) ? route.destination : route.section;
}

const contentRatio = (centre: Vec3, camera: Vec3) =>
  (centre[2] - camera[2] + REST_DEPTH) / REST_DEPTH;

function eyeDistanceFrom(centre: Vec3, camera: Vec3) {
  const [x, y, z] = relative(camera, centre);
  return Math.hypot(x + REST_CAMERA[0], y + REST_CAMERA[1], z + REST_CAMERA[2]);
}

const originOpacity = (camera: Vec3) =>
  clamp((contentRatio(ORIGIN, camera) - MIN_RATIO) / (FADE_RATIO - MIN_RATIO));

const outsideOrigin = (camera: Vec3) => eyeDistanceFrom(ORIGIN, camera) - SPHERE_RADIUS;

const sectionOpacity = ({ direction, section }: DepthRoute, camera: Vec3) =>
  direction === "forward"
    ? clamp(outsideOrigin(camera) / ARRIVAL_SPAN)
    : clamp(outsideOrigin(camera) / outsideOrigin(section));

function pageOpacity(route: FlightRoute, role: FlightRole, camera: Vec3) {
  if (isLateral(route)) return 1;
  return isAtOrigin(route, role) ? originOpacity(camera) : sectionOpacity(route, camera);
}

export function frameAt(route: FlightRoute, t: number): FlightFrame {
  const camera = cameraAt(route, t);
  const view = (role: FlightRole): SphereView => ({
    camera: relative(camera, centreOf(route, role)),
    opacity: pageOpacity(route, role, camera),
  });
  const fog = isLateral(route) ? DEPTH_FOG + (1 - DEPTH_FOG) * pulledBack(t) : DEPTH_FOG;
  return { leaving: view("leaving"), arriving: view("arriving"), fog };
}

export const focalPixels = (width: number, height: number) =>
  (FOCAL * Math.max(width, height)) / VIEWBOX_SIZE;

export function cardKeyframes(route: FlightRoute, role: FlightRole, focal: number): Keyframe[] {
  const centre = centreOf(route, role);
  const samples = flightMs(route) / SAMPLE_MS;
  return Array.from({ length: samples + 1 }, (_, i) => {
    const camera = cameraAt(route, i / samples);
    const ratio = Math.max(contentRatio(centre, camera), MIN_RATIO);
    const perUnit = focal / (ratio * REST_DEPTH);
    const x = (centre[0] - camera[0]) * perUnit;
    const y = (camera[1] - centre[1]) * perUnit;
    return {
      transform: `translate(${x}px, ${y}px) scale(${1 / ratio})`,
      opacity: pageOpacity(route, role, camera),
    };
  });
}
