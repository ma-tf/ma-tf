export type Vec3 = readonly [number, number, number];
export type Pen = Pick<CanvasRenderingContext2D, "moveTo" | "lineTo">;

export const VIEWBOX_SIZE = 1000;
const VIEW = VIEWBOX_SIZE / 2;
export const FOCAL = 400;
export const SPHERE_RADIUS = 1;
const CAM_Y = -0.1;
const CAM_Z = -0.62;
export const REST_CAMERA: Vec3 = [0, CAM_Y, CAM_Z];
const NEAR = 0.08;
const CLAMP_MIN = -800;
const CLAMP_MAX = 1800;
const DEG_TO_RAD = Math.PI / 180;
const TAU = Math.PI * 2;
const TILT_DEGREES = -15;
const TILT = TILT_DEGREES * DEG_TO_RAD;
const SWAY_X_AMP = 0.03;
const SWAY_Y_AMP = 0.035;
const SWAY_X_PERIOD_MS = 176_000;
const SWAY_Y_PERIOD_MS = 120_000;

const SPHERE_START_DEGREES = 35;

export const SPHERE_START_ANGLE = SPHERE_START_DEGREES * DEG_TO_RAD;

const SAMPLE_STEP_DEGREES = 4;
const FULL_CIRCLE_DEGREES = 360;
const MERIDIANS_EACH_SIDE = 9;
const MERIDIAN_STEP_DEGREES = 10;
const MERIDIAN_CENTER_DEGREES = 90;
const PARALLEL_MIN_DEGREES = -75;
const PARALLEL_MAX_DEGREES = 75;
const PARALLEL_STEP_DEGREES = 10;
const COORDINATE_PRECISION = 10;

function clamp(v: number) {
  return Math.min(CLAMP_MAX, Math.max(CLAMP_MIN, v));
}

function quantize(v: number) {
  return Math.round(v * COORDINATE_PRECISION) / COORDINATE_PRECISION;
}

const TILT_COS = Math.cos(TILT);
const TILT_SIN = Math.sin(TILT);

function orienter(theta: number) {
  const cos = Math.cos(theta);
  const sin = Math.sin(theta);
  return ([x, y, z]: Vec3): Vec3 => {
    const yawed = x * cos + z * sin;
    return [yawed * TILT_COS - y * TILT_SIN, yawed * TILT_SIN + y * TILT_COS, z * cos - x * sin];
  };
}

export function orientPoint(point: Vec3, theta: number): Vec3 {
  return orienter(theta)(point);
}

export function projectPoint(
  [x, y, z]: Vec3,
  [camX, camY, camZ]: Vec3 = REST_CAMERA,
): readonly [number, number] | null {
  const depth = z - camZ;
  if (depth < NEAR) return null;
  return [
    quantize(clamp(VIEW + (FOCAL * (x - camX)) / depth)),
    quantize(clamp(VIEW - (FOCAL * (y - camY)) / depth)),
  ];
}

export function swayCamera(elapsedMs: number): Vec3 {
  return [
    SWAY_X_AMP * Math.sin((elapsedMs / SWAY_X_PERIOD_MS) * TAU),
    CAM_Y + SWAY_Y_AMP * Math.sin((elapsedMs / SWAY_Y_PERIOD_MS) * TAU),
    CAM_Z,
  ];
}

function meridianCircle(azimuth: number): Vec3[] {
  const points: Vec3[] = [];
  for (let a = 0; a <= FULL_CIRCLE_DEGREES; a += SAMPLE_STEP_DEGREES) {
    const rad = a * DEG_TO_RAD;
    points.push([
      SPHERE_RADIUS * Math.sin(rad) * Math.cos(azimuth),
      SPHERE_RADIUS * Math.cos(rad),
      SPHERE_RADIUS * Math.sin(rad) * Math.sin(azimuth),
    ]);
  }
  return points;
}

function parallelCircle(lat: number): Vec3[] {
  const rad = lat * DEG_TO_RAD;
  const r = SPHERE_RADIUS * Math.cos(rad);
  const h = SPHERE_RADIUS * Math.sin(rad);
  const points: Vec3[] = [];
  for (let t = 0; t <= FULL_CIRCLE_DEGREES; t += SAMPLE_STEP_DEGREES) {
    const angle = t * DEG_TO_RAD;
    points.push([r * Math.cos(angle), h, r * Math.sin(angle)]);
  }
  return points;
}

const CIRCLES: Vec3[][] = (() => {
  const circles: Vec3[][] = [];
  for (let k = -MERIDIANS_EACH_SIDE; k <= MERIDIANS_EACH_SIDE; k++) {
    circles.push(
      meridianCircle((MERIDIAN_CENTER_DEGREES + k * MERIDIAN_STEP_DEGREES) * DEG_TO_RAD),
    );
  }
  for (let lat = PARALLEL_MIN_DEGREES; lat <= PARALLEL_MAX_DEGREES; lat += PARALLEL_STEP_DEGREES) {
    circles.push(parallelCircle(lat));
  }
  return circles;
})();

export function traceSphere(penFor: () => Pen, theta: number, camera: Vec3 = REST_CAMERA) {
  const orient = orienter(theta);
  for (const circle of CIRCLES) {
    const pen = penFor();
    let drawing = false;
    for (const point of circle) {
      const projected = projectPoint(orient(point), camera);
      if (projected === null) {
        drawing = false;
        continue;
      }
      if (drawing) pen.lineTo(projected[0], projected[1]);
      else pen.moveTo(projected[0], projected[1]);
      drawing = true;
    }
  }
}
