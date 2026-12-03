import { flightFrame } from "@features/home/runtime/flight";
import { DEPTH_FOG, type FlightFrame } from "@features/home/runtime/flight-path";
import {
  REST_CAMERA,
  SPHERE_START_ANGLE,
  VIEWBOX_SIZE,
  swayCamera,
  traceSphere,
  type Pen,
  type Vec3,
} from "@features/home/runtime/sphere-geometry";

type Surface = {
  canvas: HTMLCanvasElement;
  context: CanvasRenderingContext2D;
  colour: string;
};
type Scene = { theta: number; sway: Vec3; frame?: FlightFrame | undefined };
type Run = number[];
type Sketch = { circles: Run[][]; opacity: number };
type Wireframe = { circles: Path2D[]; opacity: number };

const SELECTOR = "canvas[data-sphere-grid]";
const REDUCED_MOTION_QUERY = "(prefers-reduced-motion: reduce)";
const ROTATION_PERIOD_MS = 960_000;
const FRAME_MS = 1000 / 15;
const MAX_DELTA_MS = 250;
const TAU = Math.PI * 2;
const STROKE_WIDTH = 0.75;
const FOG_INNER = 0.25;
const FOG_OUTER = 0.7;
const AT_CENTRE: Vec3 = [0, 0, 0];

let elapsed = 0;

const colourOf = (canvas: HTMLCanvasElement) => getComputedStyle(canvas).color;

function findSurfaces(): Surface[] {
  return Array.from(document.querySelectorAll<HTMLCanvasElement>(SELECTOR)).flatMap((canvas) => {
    const context = canvas.getContext("2d");
    return context ? [{ canvas, context, colour: colourOf(canvas) }] : [];
  });
}

const shift = ([x, y, z]: Vec3, [dx, dy, dz]: Vec3): Vec3 => [x + dx, y + dy, z + dz];

function sketches({ theta, sway, frame }: Scene): Sketch[] {
  const views = frame ? [frame.leaving, frame.arriving] : [{ camera: AT_CENTRE, opacity: 1 }];
  return views
    .filter(({ opacity }) => opacity > 0)
    .map(({ camera, opacity }) => {
      const circles: Run[][] = [];
      let runs: Run[] = [];
      let run: Run = [];
      const pen: Pen = {
        moveTo(x, y) {
          run = [x, y];
          runs.push(run);
        },
        lineTo(x, y) {
          run.push(x, y);
        },
      };
      const penFor = () => {
        runs = [];
        circles.push(runs);
        return pen;
      };
      traceSphere(penFor, theta, shift(sway, camera));
      return { circles, opacity };
    });
}

function strand(path: Path2D, run: Run, offset: number) {
  const last = run.length / 2 - 1;
  const at = (point: number, axis: number) =>
    run[Math.min(Math.max(point, 0), last) * 2 + axis] ?? 0;
  for (let point = 0; point <= last; point++) {
    const dx = at(point + 1, 0) - at(point - 1, 0);
    const dy = at(point + 1, 1) - at(point - 1, 1);
    const length = Math.hypot(dx, dy) || 1;
    const x = at(point, 0) - (dy / length) * offset;
    const y = at(point, 1) + (dx / length) * offset;
    if (point === 0) path.moveTo(x, y);
    else path.lineTo(x, y);
  }
}

function toWireframe({ circles, opacity }: Sketch, strands: number): Wireframe {
  const spacing = STROKE_WIDTH / strands;
  return {
    opacity,
    circles: circles.map((runs) => {
      const path = new Path2D();
      for (let index = 0; index < strands; index++) {
        const offset = (index - (strands - 1) / 2) * spacing;
        for (const run of runs) strand(path, run, offset);
      }
      return path;
    }),
  };
}

const scaleOf = ({ width, height }: HTMLCanvasElement) => Math.max(width, height) / VIEWBOX_SIZE;

const strandsFor = (canvas: HTMLCanvasElement) =>
  Math.max(1, Math.ceil(STROKE_WIDTH * scaleOf(canvas)));

function veil(context: CanvasRenderingContext2D, width: number, height: number, fog: number) {
  const reach = Math.SQRT2 / 2;
  context.setTransform(width * reach, 0, 0, height * reach, width / 2, height / 2);
  const gradient = context.createRadialGradient(0, 0, 0, 0, 0, 1);
  gradient.addColorStop(FOG_INNER, `rgba(0, 0, 0, ${fog})`);
  gradient.addColorStop(FOG_OUTER, "rgba(0, 0, 0, 1)");
  context.globalAlpha = 1;
  context.globalCompositeOperation = "destination-in";
  context.fillStyle = gradient;
  context.fillRect(-1, -1, 2, 2);
  context.globalCompositeOperation = "source-over";
}

function paint(
  { canvas, context, colour }: Surface,
  spheres: readonly Wireframe[],
  strands: number,
  fog: number,
) {
  const { width, height } = canvas;
  const scale = scaleOf(canvas);
  const side = VIEWBOX_SIZE * scale;
  context.setTransform(1, 0, 0, 1, 0, 0);
  context.clearRect(0, 0, width, height);
  context.setTransform(scale, 0, 0, scale, (width - side) / 2, (height - side) / 2);
  context.lineWidth = STROKE_WIDTH / strands;
  context.strokeStyle = colour;
  for (const { circles, opacity } of spheres) {
    context.globalAlpha = opacity;
    for (const circle of circles) context.stroke(circle);
  }
  if (fog < 1) veil(context, width, height, fog);
}

export function startSphereGrid() {
  const surfaces = findSurfaces();
  if (surfaces.length === 0) return;
  const reducedMotion = window.matchMedia(REDUCED_MOTION_QUERY);

  let raf = 0;
  let previous = 0;
  let pending = 0;
  let flying = false;
  let drawn: Scene | undefined;

  const render = (scene: Scene) => {
    drawn = scene;
    const spheres = sketches(scene);
    const fog = scene.frame?.fog ?? DEPTH_FOG;
    const traced = new Map<number, Wireframe[]>();
    for (const surface of surfaces) {
      const strands = strandsFor(surface.canvas);
      const wireframes =
        traced.get(strands) ?? spheres.map((sphere) => toWireframe(sphere, strands));
      traced.set(strands, wireframes);
      paint(surface, wireframes, strands, fog);
    }
  };

  const redraw = () => {
    if (drawn) render(drawn);
  };

  const fit = ({ canvas }: Surface, cssWidth: number, cssHeight: number) => {
    const pixelRatio = window.devicePixelRatio || 1;
    const width = Math.round(cssWidth * pixelRatio);
    const height = Math.round(cssHeight * pixelRatio);
    if (width === 0 || height === 0) return false;
    if (canvas.width === width && canvas.height === height) return false;
    canvas.width = width;
    canvas.height = height;
    return true;
  };

  const sizes = new ResizeObserver((entries) => {
    const resized = entries.filter(({ target, contentRect }) => {
      const surface = surfaces.find(({ canvas }) => canvas === target);
      return surface ? fit(surface, contentRect.width, contentRect.height) : false;
    });
    if (resized.length > 0) redraw();
  });
  for (const { canvas } of surfaces) sizes.observe(canvas);

  const ratioQuery = () => window.matchMedia(`(resolution: ${window.devicePixelRatio || 1}dppx)`);
  let ratio = ratioQuery();
  const rescale = () => {
    ratio.removeEventListener("change", rescale);
    ratio = ratioQuery();
    ratio.addEventListener("change", rescale);
    const resized = surfaces.filter((surface) =>
      fit(surface, surface.canvas.clientWidth, surface.canvas.clientHeight),
    );
    if (resized.length > 0) redraw();
  };
  ratio.addEventListener("change", rescale);

  const theme = new MutationObserver(() => {
    const stale = surfaces.filter((surface) => {
      const colour = colourOf(surface.canvas);
      if (colour === surface.colour) return false;
      surface.colour = colour;
      return true;
    });
    if (stale.length > 0) redraw();
  });
  theme.observe(document.documentElement, { attributes: true, attributeFilter: ["class"] });

  const stop = () => {
    if (raf) cancelAnimationFrame(raf);
    raf = 0;
  };

  const tick = (now: number) => {
    const delta = Math.min(now - previous, MAX_DELTA_MS);
    previous = now;
    elapsed += delta;
    pending += delta;
    const frame = flightFrame();
    const landed = flying && !frame;
    flying = Boolean(frame);
    if (flying || landed || pending >= FRAME_MS) {
      pending = 0;
      const theta = (SPHERE_START_ANGLE + (elapsed / ROTATION_PERIOD_MS) * TAU) % TAU;
      render({ theta, sway: swayCamera(elapsed), frame });
    }
    raf = requestAnimationFrame(tick);
  };

  const sync = () => {
    stop();
    if (reducedMotion.matches) {
      elapsed = 0;
      pending = 0;
      render({ theta: SPHERE_START_ANGLE, sway: REST_CAMERA });
      return;
    }
    previous = performance.now();
    pending = FRAME_MS;
    raf = requestAnimationFrame(tick);
  };

  sync();
  reducedMotion.addEventListener("change", sync);
  return () => {
    stop();
    sizes.disconnect();
    theme.disconnect();
    ratio.removeEventListener("change", rescale);
    reducedMotion.removeEventListener("change", sync);
  };
}
