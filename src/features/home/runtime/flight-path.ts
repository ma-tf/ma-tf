import {
  FOCAL,
  REST_CAMERA,
  SPHERE_RADIUS,
  VIEWBOX_SIZE,
  type Vec3,
} from "@features/home/runtime/sphere-geometry";

export type Viewport = { width: number; height: number };
type DepthRoute = {
  direction: "forward" | "back";
  offset: Vec3;
  passing: readonly Vec3[];
  eye: number;
  seed: number;
  ms: number;
};
type Corner = { mark: number; reach: number; dip: number };
type Leg = { arc: readonly number[]; rate: number; start: number; end: number };
type LateralRoute = {
  direction: "right" | "left" | "pan";
  offset: Vec3;
  passing: readonly Vec3[];
  eye: number;
  points: readonly Vec3[];
  legs: readonly Leg[];
  marks: readonly number[];
  corners: readonly Corner[];
  clock: readonly number[];
  pulled: number;
  passes: readonly number[];
  pushing: number;
  seed: number;
  ms: number;
};
export type FlightRoute = DepthRoute | LateralRoute;
export type FlightRole = "leaving" | "arriving";
type SphereView = { camera: Vec3; opacity: number };
export type FlightFrame = Record<FlightRole, SphereView> & { fog: number; passing: SphereView[] };

// Shorter reads as a jump cut. A capped route speeds up evenly, so Blog to About keeps the
// braking at its homepage corner.
export const MIN_FLIGHT_MS = 900;
export const MAX_FLIGHT_MS = 2800;
const FLIGHT_SPEED = 3.8;
// Without it, the homepage to a section and to About come out the same length, and About
// loses its pan.
const PAN_WEIGHT = 3.5;
const RUN_EXTRA = 0.84;
const RUN_EXPONENT = 0.75;
const STRAIGHT_TURN = 0.02;
// Above rest so cards move in the first frames. Speed and its slope must stay continuous
// across waypoints, or the camera jerks.
const LAUNCH_SPEED = 0.3;
const RAMP_SHARE = 0.3;
const CORNER_SPEED = 0.25;
const CORNER_REACH = 1.2;
const CORNER_ROOM = 0.8;
const CLOCK_STEPS = 800;
const ARC_SAMPLES = 256;
const CURVE_TENSION = 0.5;
const SPHERE_FILL = 0.85;
const SPACING_MARGIN = 0.1;
const SAMPLE_MS = 10;
export const JOSTLE_ANGLE = 0.006;
const JOSTLE_HERTZ = [0.7, 1.3, 2.3] as const;
// Fading starts beyond the farthest a one-step move reaches, so a neighbour stays whole.
const PASSING_NEAR = 2;
const PASSING_FAR = 4;
const PAGE_NEAR = 2.5;
const PAGE_FAR = 4.5;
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
const relative = ([x, y, z]: Vec3, [cx, cy, cz]: Vec3): Vec3 => [x - cx, y - cy, z - cz];
const plus = ([x, y, z]: Vec3, [dx, dy, dz]: Vec3, k = 1): Vec3 => [
  x + dx * k,
  y + dy * k,
  z + dz * k,
];
const distance = (a: Vec3, b: Vec3) => Math.hypot(...relative(a, b));

export function sectionCentre(turn: number, level: 0 | 1 = 0): Vec3 {
  const angle = turn * TAU;
  return [
    SECTION_SPREAD * Math.sin(angle),
    SECTION_SPREAD * Math.cos(angle),
    SECTION_DEPTH * (level + 1),
  ];
}

const slopeOf = (side: number, { width, height }: Viewport) =>
  ((VIEWBOX_SIZE / 2) * (side / Math.max(width, height))) / FOCAL;

function pulledBackEye(viewport: Viewport) {
  const shorter = Math.min(viewport.width, viewport.height);
  return Math.hypot(SPHERE_RADIUS, SPHERE_RADIUS / (SPHERE_FILL * slopeOf(shorter, viewport)));
}

export function sidewaysSpacing(viewport: Viewport) {
  const slope = slopeOf(viewport.width, viewport);
  return pulledBackEye(viewport) * slope + SPHERE_RADIUS * Math.hypot(1, slope) + SPACING_MARGIN;
}

// After van Wijk and Nuij's smooth zoom: one speed along a perceptual length, where depth
// is the log of the eye-distance ratio and a pan is in widths of the canvas's longer side.
const zoomLength = (from: number, to: number) => Math.abs(Math.log(to / from));

const msFor = (length: number) => {
  const ms = Math.round((1000 * length) / FLIGHT_SPEED / SAMPLE_MS) * SAMPLE_MS;
  return Math.min(MAX_FLIGHT_MS, Math.max(MIN_FLIGHT_MS, ms));
};

export function depthRoute(
  offset: Vec3,
  passing: readonly Vec3[] = [],
  seed = 0,
  viewport: Viewport = { width: 1920, height: 1080 },
): DepthRoute {
  const length = zoomLength(REST_DEPTH, REST_DEPTH + Math.abs(offset[2]));
  const direction = offset[2] > 0 ? "forward" : "back";
  return { direction, offset, passing, eye: pulledBackEye(viewport), seed, ms: msFor(length) };
}

function speedAt(corners: readonly Corner[], progress: number) {
  const rising = clamp(progress / RAMP_SHARE);
  const launch = LAUNCH_SPEED + (1 - LAUNCH_SPEED) * rising * rising * (3 - 2 * rising);
  const left = clamp((1 - progress) / RAMP_SHARE);
  const landing = (left * (2 - left)) ** (2 / 3);
  return corners.reduce(
    (speed, { mark, reach, dip }) => {
      const away = Math.abs(progress - mark) / reach;
      return away < 1 ? speed * (1 - (dip * (1 + Math.cos(Math.PI * away))) / 2) : speed;
    },
    Math.min(launch, landing),
  );
}

function clockOf(corners: readonly Corner[]) {
  const times = [0];
  for (let i = 0; i < CLOCK_STEPS; i++) {
    times.push((times[i] ?? 0) + 1 / speedAt(corners, (i + 0.5) / CLOCK_STEPS));
  }
  const total = times[CLOCK_STEPS] ?? 1;
  return { clock: times.map((time) => time / total), pace: total / CLOCK_STEPS };
}

const BASE_PACE = clockOf([]).pace;

function timeOf(clock: readonly number[], progress: number) {
  const at = clamp(progress) * CLOCK_STEPS;
  const below = Math.min(Math.floor(at), CLOCK_STEPS - 1);
  const [from = 0, to = 1] = [clock[below], clock[below + 1]];
  return from + (to - from) * (at - below);
}

function knotStep(a: Vec3, b: Vec3) {
  return Math.max(distance(a, b) ** CURVE_TENSION, 1e-6);
}

function curvePoint(points: readonly Vec3[], segment: number, u: number): Vec3 {
  const p1 = points[segment] ?? ORIGIN;
  const p2 = points[segment + 1] ?? p1;
  const p0 = points[segment - 1] ?? plus(p1, relative(p1, p2));
  const p3 = points[segment + 2] ?? plus(p2, relative(p2, p1));
  const t1 = knotStep(p0, p1);
  const t2 = t1 + knotStep(p1, p2);
  const t3 = t2 + knotStep(p2, p3);
  const knot = t1 + (t2 - t1) * u;
  const lerp = (a: Vec3, b: Vec3, ta: number, tb: number) =>
    plus(a, relative(b, a), (knot - ta) / (tb - ta));
  const a2 = lerp(p1, p2, t1, t2);
  const b1 = lerp(lerp(p0, p1, 0, t1), a2, 0, t2);
  const b2 = lerp(a2, lerp(p2, p3, t2, t3), t1, t3);
  return lerp(b1, b2, t1, t2);
}

export function lateralRoute(
  direction: LateralRoute["direction"],
  spheres: readonly Vec3[],
  viewport: Viewport,
  seed = 0,
): LateralRoute {
  const offset = spheres.at(-1) ?? ORIGIN;
  const eye = pulledBackEye(viewport);
  const stride = sidewaysSpacing(viewport);
  const lift: Vec3 = [0, 0, REST_DEPTH - eye];
  const screen = 2 * eye * slopeOf(Math.max(viewport.width, viewport.height), viewport);
  const pulledPoints = [ORIGIN, ...spheres].map((sphere) => plus(sphere, lift));
  const points = [ORIGIN, ...pulledPoints, offset];
  const steps = pulledPoints.slice(1).map((point, i) => {
    const from = pulledPoints[i] ?? point;
    const move = relative(point, from);
    const depth = zoomLength(eye, eye + Math.abs(move[2]));
    const widths = Math.hypot(move[0], move[1]) / screen;
    return { move, depth, widths, linear: Math.hypot(depth, PAN_WEIGHT * widths) };
  });
  const turns = steps.slice(1).map(({ move }, i) => {
    const before = steps[i]?.move ?? move;
    const dot = before.reduce((sum, axis, j) => sum + axis * (move[j] ?? 0), 0);
    const cosine = dot / (Math.hypot(...before) * Math.hypot(...move) || 1);
    return Math.acos(Math.max(-1, Math.min(1, cosine)));
  });
  const runs = steps.reduce<(typeof steps)[]>((groups, step, i) => {
    const run = groups.at(-1);
    if (run && (turns[i - 1] ?? Math.PI) < STRAIGHT_TURN) run.push(step);
    else groups.push([step]);
    return groups;
  }, []);
  const across = runs.flatMap((run) => {
    const depth = run.reduce((sum, step) => sum + step.depth, 0);
    const widths = run.reduce((sum, step) => sum + step.widths, 0);
    const step = stride / screen;
    const beyond = Math.max(0, widths / step - 1) ** RUN_EXPONENT;
    const cost = Math.hypot(depth, PAN_WEIGHT * Math.min(widths, step) + RUN_EXTRA * beyond);
    const linear = run.reduce((sum, step) => sum + step.linear, 0);
    return run.map((step) => (cost * step.linear) / (linear || 1));
  });
  const legs = [zoomLength(REST_DEPTH, eye), ...across, zoomLength(REST_DEPTH, eye)];
  const total = legs.reduce((sum, leg) => sum + leg, 0);
  const marks = [0];
  for (const [i, leg] of legs.entries()) marks.push((marks[i] ?? 0) + leg / total);
  marks[marks.length - 1] = 1;
  const arcs = legs.map((_, segment) => {
    const lengths = [0];
    let previous = curvePoint(points, segment, 0);
    for (let i = 1; i <= ARC_SAMPLES; i++) {
      const next = curvePoint(points, segment, i / ARC_SAMPLES);
      lengths.push((lengths[i - 1] ?? 0) + distance(previous, next));
      previous = next;
    }
    return lengths;
  });
  const rates = arcs.map((arc, i) => (arc.at(-1) ?? 0) / ((marks[i + 1] ?? 1) - (marks[i] ?? 0)));
  const knots = marks.map((_, i) => {
    const [before = 0, after = 0] = [rates[i - 1] ?? rates[i], rates[i] ?? rates[i - 1]];
    return before + after > 0 ? (2 * before * after) / (before + after) : 0;
  });
  const routeLegs = arcs.map((arc, i): Leg => ({
    arc,
    rate: rates[i] ?? 1,
    start: knots[i] ?? 1,
    end: knots[i + 1] ?? 1,
  }));
  const corners = turns.map((turn, i): Corner => {
    const mark = marks[i + 2] ?? 0;
    const room = Math.min(mark - (marks[i + 1] ?? 0), (marks[i + 3] ?? 1) - mark) * CORNER_ROOM;
    const reach = Math.min(CORNER_REACH / total, room);
    return { mark, reach, dip: (1 - CORNER_SPEED) * clamp(turn / (Math.PI / 2)) };
  });
  const { clock, pace } = clockOf(corners);
  return {
    direction,
    offset,
    passing: spheres.slice(0, -1),
    eye,
    points,
    legs: routeLegs,
    marks,
    corners,
    clock,
    pulled: timeOf(clock, marks[1] ?? 0),
    passes: marks.slice(2, -2).map((mark) => timeOf(clock, mark)),
    pushing: timeOf(clock, marks.at(-2) ?? 1),
    seed,
    ms: msFor((total * pace) / BASE_PACE),
  };
}

const isLateral = (route: FlightRoute): route is LateralRoute => "points" in route;

function indexOf(table: readonly number[], value: number) {
  let [low, high] = [0, table.length - 1];
  while (high - low > 1) {
    const middle = Math.floor((low + high) / 2);
    if ((table[middle] ?? 0) <= value) low = middle;
    else high = middle;
  }
  const [from = 0, to = from] = [table[low], table[high]];
  return low + (to > from ? clamp((value - from) / (to - from)) : 0);
}

const progressOf = ({ clock }: LateralRoute, t: number) => indexOf(clock, clamp(t)) / CLOCK_STEPS;

function legAt(route: LateralRoute, t: number) {
  const { marks } = route;
  const progress = progressOf(route, t);
  const segment = Math.max(
    0,
    marks.findIndex((mark, i) => progress <= (marks[i + 1] ?? 1) && progress >= mark),
  );
  const start = marks[segment] ?? 0;
  const end = marks[segment + 1] ?? 1;
  return { segment, u: end > start ? clamp((progress - start) / (end - start)) : 1 };
}

const shallowerOf = ({ direction, offset }: DepthRoute) =>
  direction === "forward" ? ORIGIN : offset;

const DEPTH_PEAK_SPEED = 1.5;

function pathAt(route: FlightRoute, t: number): Vec3 {
  if (isLateral(route)) {
    if (t <= 0) return ORIGIN;
    if (t >= 1) return route.offset;
    const { segment, u: x } = legAt(route, t);
    const leg = route.legs[segment];
    if (!leg) return route.offset;
    const { arc, rate, start, end } = leg;
    const bend = 3 * start + 3 * end - 6 * rate;
    const fraction = (start * x + ((end - start - bend) * x * x) / 2 + (bend * x ** 3) / 3) / rate;
    const u = indexOf(arc, fraction * (arc.at(-1) ?? 1)) / ARC_SAMPLES;
    return curvePoint(route.points, segment, u);
  }
  const { direction, offset } = route;
  const deeper = direction === "forward" ? offset : relative(ORIGIN, offset);
  const [sx, sy, sz] = shallowerOf(route);
  const p = clamp(t);
  const eased = LAUNCH_SPEED * p * (1 - p) ** 2 + p ** 2 * (3 - 2 * p);
  const travelled = direction === "forward" ? eased : 1 - eased;
  // The sideways offset runs ahead of depth, so the camera flies in head-on.
  const swung = 1 - (1 - travelled) ** 2;
  return [sx + deeper[0] * swung, sy + deeper[1] * swung, sz + deeper[2] * travelled];
}

function jostled(route: FlightRoute, t: number, path: Vec3): Vec3 {
  const p = clamp(t);
  const depthSpeed = LAUNCH_SPEED * ((1 - p) ** 2 - 2 * p * (1 - p)) + 6 * p * (1 - p);
  const speed = isLateral(route)
    ? speedAt(route.corners, progressOf(route, t))
    : clamp(depthSpeed / DEPTH_PEAK_SPEED);
  const seconds = (t * route.ms) / 1000;
  const wave = (axis: number) =>
    JOSTLE_HERTZ.reduce((sum, hertz, i) => {
      const scatter = Math.sin((route.seed + 1) * (axis * 3 + i + 1) * 12.9898) * 43758.5453;
      return sum + Math.sin(TAU * (hertz * seconds + scatter - Math.floor(scatter)));
    }, 0) / JOSTLE_HERTZ.length;
  const ahead = [ORIGIN, route.offset, ...route.passing]
    .map((centre) => centre[2] - path[2] + REST_DEPTH)
    .filter((depth) => depth > 0);
  const reach = Math.max(REST_DEPTH, ahead.length > 0 ? Math.min(...ahead) : REST_DEPTH);
  const amplitude = JOSTLE_ANGLE * reach * Math.sin(Math.PI * p) * speed;
  return [path[0] + wave(0) * amplitude, path[1] + wave(1) * amplitude, path[2]];
}

const centreOf = (route: FlightRoute, role: FlightRole) =>
  role === "leaving" ? ORIGIN : route.offset;

const contentRatio = (centre: Vec3, camera: Vec3) =>
  (centre[2] - camera[2] + REST_DEPTH) / REST_DEPTH;

const nearFade = (centre: Vec3, camera: Vec3) =>
  clamp((contentRatio(centre, camera) - MIN_RATIO) / (FADE_RATIO - MIN_RATIO));

function outside(centre: Vec3, camera: Vec3) {
  const [x, y, z] = relative(camera, centre);
  return Math.hypot(x + REST_CAMERA[0], y + REST_CAMERA[1], z + REST_CAMERA[2]) - SPHERE_RADIUS;
}

function farFade(route: FlightRoute, centre: Vec3, camera: Vec3, near: number, far: number) {
  const away = distance(plus(camera, REST_CAMERA), centre) / route.eye;
  return clamp((far - away) / (far - near));
}

function pageOpacity(route: FlightRoute, role: FlightRole, camera: Vec3) {
  const centre = centreOf(route, role);
  if (isLateral(route))
    return nearFade(centre, camera) * farFade(route, centre, camera, PAGE_NEAR, PAGE_FAR);
  const shallower = shallowerOf(route);
  if ((route.direction === "forward") === (role === "leaving")) return nearFade(centre, camera);
  return route.direction === "forward"
    ? clamp(outside(shallower, camera) / ARRIVAL_SPAN)
    : clamp(outside(shallower, camera) / outside(shallower, centre));
}

export function frameAt(route: FlightRoute, t: number): FlightFrame {
  const camera = jostled(route, t, pathAt(route, t));
  const view = (role: FlightRole): SphereView => ({
    camera: relative(camera, centreOf(route, role)),
    opacity: pageOpacity(route, role, camera),
  });
  const between =
    clamp(outside(ORIGIN, camera) / ARRIVAL_SPAN) *
    clamp(outside(route.offset, camera) / ARRIVAL_SPAN);
  const { segment, u } = isLateral(route) ? legAt(route, t) : { segment: -1, u: 0 };
  const last = isLateral(route) ? route.marks.length - 2 : 0;
  const lateral = isLateral(route) && t > 0 && t < 1;
  const pulled = segment === 0 ? u : segment === last ? 1 - u : 1;
  return {
    leaving: view("leaving"),
    arriving: view("arriving"),
    fog: DEPTH_FOG + (1 - DEPTH_FOG) * (lateral ? pulled : 0),
    passing: route.passing.map((centre) => ({
      camera: relative(camera, centre),
      opacity:
        nearFade(centre, camera) *
        farFade(route, centre, camera, PASSING_NEAR, PASSING_FAR) *
        between,
    })),
  };
}

export const focalPixels = (width: number, height: number) =>
  (FOCAL * Math.max(width, height)) / VIEWBOX_SIZE;

export type CardPose = { x: number; y: number; scale: number; opacity: number };

export function cardPose(route: FlightRoute, role: FlightRole, t: number, focal: number): CardPose {
  const centre = centreOf(route, role);
  const camera = jostled(route, t, pathAt(route, t));
  const ratio = Math.max(contentRatio(centre, camera), MIN_RATIO);
  const perUnit = focal / (ratio * REST_DEPTH);
  return {
    x: (centre[0] - camera[0]) * perUnit,
    y: (camera[1] - centre[1]) * perUnit,
    scale: 1 / ratio,
    opacity: pageOpacity(route, role, camera),
  };
}

export function cardKeyframes(route: FlightRoute, role: FlightRole, focal: number): Keyframe[] {
  const samples = route.ms / SAMPLE_MS;
  return Array.from({ length: samples + 1 }, (_, i) => {
    const { x, y, scale, opacity } = cardPose(route, role, i / samples, focal);
    return { transform: `translate(${x}px, ${y}px) scale(${scale})`, opacity };
  });
}
