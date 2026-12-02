import {
  FOCAL,
  REST_CAMERA,
  SPHERE_RADIUS,
  VIEWBOX_SIZE,
  type Vec3,
} from "@features/home/runtime/sphere-geometry";

type DepthRoute = { direction: "forward" | "back"; section: Vec3 };
type SidewaysRoute = { direction: "right" | "left"; destination: Vec3; eyeDistance: number };
export type FlightRoute = DepthRoute | SidewaysRoute;
export type FlightRole = "leaving" | "arriving";
type SphereView = { camera: Vec3; opacity: number };
export type FlightFrame = Record<FlightRole, SphereView>;

const DEPTH_FLIGHT_MS = 900;
const LAUNCH_SPEED = 0.3;
const SIDEWAYS_FLIGHT_MS = 1400;
const PULL_MS = 400;
const PAN_START_MS = 200;
const PAN_MS = 1000;
const PUSH_START_MS = 1000;
const PUSH_MS = 400;
const SPHERE_FILL = 0.85;
const SPACING_MARGIN = 0.1;
const SAMPLE_MS = 10;
const DEPTH_FOG = 0.3;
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

export function sidewaysRoute(
  direction: SidewaysRoute["direction"],
  width: number,
  height: number,
): SidewaysRoute {
  const longest = Math.max(width, height);
  const visible = (side: number) => (VIEWBOX_SIZE / 2) * (side / longest);
  const eyeDistance = Math.hypot(
    SPHERE_RADIUS,
    (SPHERE_RADIUS * FOCAL) / (SPHERE_FILL * visible(Math.min(width, height))),
  );
  const slope = visible(width) / FOCAL;
  const spacing = eyeDistance * slope + SPHERE_RADIUS * Math.hypot(1, slope) + SPACING_MARGIN;
  return {
    direction,
    destination: [direction === "right" ? spacing : -spacing, 0, 0],
    eyeDistance,
  };
}

export const isSideways = (route: FlightRoute): route is SidewaysRoute =>
  route.direction === "right" || route.direction === "left";

export const flightMs = (route: FlightRoute) =>
  isSideways(route) ? SIDEWAYS_FLIGHT_MS : DEPTH_FLIGHT_MS;

function sidewaysCameraAt({ destination, eyeDistance }: SidewaysRoute, t: number): Vec3 {
  const ms = clamp(t) * SIDEWAYS_FLIGHT_MS;
  const progress = (start: number, duration: number) => clamp((ms - start) / duration);
  const pulled = easeOut(progress(0, PULL_MS)) - ease(progress(PUSH_START_MS, PUSH_MS));
  return [
    destination[0] * ease(progress(PAN_START_MS, PAN_MS)),
    0,
    (REST_DEPTH - eyeDistance) * pulled,
  ];
}

function depthCameraAt({ direction, section }: DepthRoute, t: number): Vec3 {
  const eased = launch(clamp(t));
  const travelled = direction === "forward" ? eased : 1 - eased;
  const swung = 1 - (1 - travelled) ** 2;
  return [section[0] * swung, section[1] * swung, section[2] * travelled];
}

const cameraAt = (route: FlightRoute, t: number) =>
  isSideways(route) ? sidewaysCameraAt(route, t) : depthCameraAt(route, t);

const isAtOrigin = ({ direction }: FlightRoute, role: FlightRole) =>
  (direction !== "back") === (role === "leaving");

function centreOf(route: FlightRoute, role: FlightRole) {
  if (isAtOrigin(route, role)) return ORIGIN;
  return isSideways(route) ? route.destination : route.section;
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
  if (isSideways(route)) return 1;
  return isAtOrigin(route, role) ? originOpacity(camera) : sectionOpacity(route, camera);
}

export function frameAt(route: FlightRoute, t: number): FlightFrame {
  const camera = cameraAt(route, t);
  const view = (role: FlightRole): SphereView => ({
    camera: relative(camera, centreOf(route, role)),
    opacity: pageOpacity(route, role, camera),
  });
  return { leaving: view("leaving"), arriving: view("arriving") };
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

export const fogKeyframes = (): Keyframe[] => [
  { "--depth-fog": DEPTH_FOG, offset: 0, easing: "ease-out" },
  { "--depth-fog": 1, offset: PULL_MS / SIDEWAYS_FLIGHT_MS },
  { "--depth-fog": 1, offset: PUSH_START_MS / SIDEWAYS_FLIGHT_MS, easing: "ease-in-out" },
  { "--depth-fog": DEPTH_FOG, offset: 1 },
];
