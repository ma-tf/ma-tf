import {
  FOCAL,
  REST_CAMERA,
  SPHERE_RADIUS,
  VIEWBOX_SIZE,
  type Vec3,
} from "@features/home/runtime/sphere-geometry";

export type FlightRoute = { direction: "forward" | "back"; section: Vec3 };
export type FlightRole = "leaving" | "arriving";
type SphereView = { camera: Vec3; opacity: number };
export type FlightFrame = Record<FlightRole, SphereView>;

export const FLIGHT_MS = 900;
export const MAX_CARD_SCALE = 20;
const SECTION_DEPTH = 14;
const SECTION_SPREAD = 3.4;
const SAMPLES = 90;
const MIN_RATIO = 1 / MAX_CARD_SCALE;
const FADE_RATIO = 0.5;
const ARRIVAL_SPAN = 0.5;
const HOME: Vec3 = [0, 0, 0];
const REST_DEPTH = -REST_CAMERA[2];
const TAU = Math.PI * 2;

const clamp = (value: number) => Math.min(1, Math.max(0, value));
const ease = (t: number) => (t < 0.5 ? 4 * t ** 3 : 1 - (-2 * t + 2) ** 3 / 2);
const relative = ([x, y, z]: Vec3, [cx, cy, cz]: Vec3): Vec3 => [x - cx, y - cy, z - cz];

export function sectionCentre(turn?: number): Vec3 {
  if (turn === undefined) return [0, 0, SECTION_DEPTH];
  const angle = turn * TAU;
  return [SECTION_SPREAD * Math.sin(angle), SECTION_SPREAD * Math.cos(angle), SECTION_DEPTH];
}

function cameraAt({ direction, section }: FlightRoute, t: number): Vec3 {
  const eased = ease(clamp(t));
  const travelled = direction === "forward" ? eased : 1 - eased;
  const swung = 1 - (1 - travelled) ** 2;
  return [section[0] * swung, section[1] * swung, section[2] * travelled];
}

const isHome = ({ direction }: FlightRoute, role: FlightRole) =>
  (direction === "forward") === (role === "leaving");

const centreOf = (route: FlightRoute, role: FlightRole) =>
  isHome(route, role) ? HOME : route.section;

const contentRatio = (centre: Vec3, camera: Vec3) =>
  (centre[2] - camera[2] + REST_DEPTH) / REST_DEPTH;

function eyeDistance(centre: Vec3, camera: Vec3) {
  const [x, y, z] = relative(camera, centre);
  return Math.hypot(x + REST_CAMERA[0], y + REST_CAMERA[1], z + REST_CAMERA[2]);
}

const homeOpacity = (camera: Vec3) =>
  clamp((contentRatio(HOME, camera) - MIN_RATIO) / (FADE_RATIO - MIN_RATIO));

const outsideHome = (camera: Vec3) => eyeDistance(HOME, camera) - SPHERE_RADIUS;

const sectionOpacity = ({ direction, section }: FlightRoute, camera: Vec3) =>
  direction === "forward"
    ? clamp(outsideHome(camera) / ARRIVAL_SPAN)
    : clamp(outsideHome(camera) / outsideHome(section));

const pageOpacity = (route: FlightRoute, role: FlightRole, camera: Vec3) =>
  isHome(route, role) ? homeOpacity(camera) : sectionOpacity(route, camera);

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
  return Array.from({ length: SAMPLES + 1 }, (_, i) => {
    const camera = cameraAt(route, i / SAMPLES);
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
