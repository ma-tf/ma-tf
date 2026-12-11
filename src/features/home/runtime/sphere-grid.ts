import { flightFrame } from "@features/home/runtime/flight";
import { DEPTH_FOG, type FlightFrame } from "@features/home/runtime/flight-path";
import {
  REST_CAMERA,
  SPHERE_START_ANGLE,
  VIEWBOX_SIZE,
  offsetStrand,
  sketchSphere,
  swayCamera,
  type Vec3,
} from "@features/home/runtime/sphere-geometry";
import { REDUCED_MOTION_QUERY } from "@lib/client/reduced-motion";

type Surface = {
  canvas: HTMLCanvasElement;
  context: CanvasRenderingContext2D;
  colour: string;
};
type Scene = { theta: number; sway: Vec3; frame?: FlightFrame | undefined };
type Sketch = { circles: number[][][]; opacity: number };
type Wireframe = { circles: Path2D[]; opacity: number };

const SELECTOR = "canvas[data-sphere-grid]";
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

export function startSphereGrid() {
  const surfaces: Surface[] = Array.from(
    document.querySelectorAll<HTMLCanvasElement>(SELECTOR),
  ).flatMap((canvas) => {
    const context = canvas.getContext("2d");
    return context ? [{ canvas, context, colour: colourOf(canvas) }] : [];
  });
  if (surfaces.length === 0) return;
  const reducedMotion = window.matchMedia(REDUCED_MOTION_QUERY);

  let raf = 0;
  let previous = 0;
  let pending = 0;
  let flying = false;
  let drawn: Scene | undefined;

  const render = (scene: Scene) => {
    drawn = scene;
    const { theta, sway, frame } = scene;
    const fog = frame?.fog ?? DEPTH_FOG;
    const views = frame
      ? [frame.leaving, frame.arriving, ...frame.passing]
      : [{ camera: AT_CENTRE, opacity: 1 }];

    const sketches: Sketch[] = views
      .filter(({ opacity }) => opacity > 0)
      .map(({ camera, opacity }) => {
        const eye: Vec3 = [sway[0] + camera[0], sway[1] + camera[1], sway[2] + camera[2]];
        return { circles: sketchSphere(theta, eye), opacity };
      });

    const wireframesByStrands = new Map<number, Wireframe[]>();
    for (const { canvas, context, colour } of surfaces) {
      const { width, height } = canvas;
      const scale = Math.max(width, height) / VIEWBOX_SIZE;
      // Strands of at most one device pixel keep Chromium's accelerated canvas on its fast path;
      // one wide `lineWidth` silently costs about three quarters of a flight's frames. Re-measure.
      const strands = Math.max(1, Math.ceil(STROKE_WIDTH * scale));
      const spacing = STROKE_WIDTH / strands;

      const wireframes =
        wireframesByStrands.get(strands) ??
        sketches.map(({ circles, opacity }) => ({
          opacity,
          circles: circles.map((runs) => {
            const path = new Path2D();
            for (let index = 0; index < strands; index++) {
              const offset = (index - (strands - 1) / 2) * spacing;
              for (const run of runs) offsetStrand(path, run, offset);
            }
            return path;
          }),
        }));
      wireframesByStrands.set(strands, wireframes);

      const side = VIEWBOX_SIZE * scale;
      context.setTransform(1, 0, 0, 1, 0, 0);
      context.clearRect(0, 0, width, height);
      context.setTransform(scale, 0, 0, scale, (width - side) / 2, (height - side) / 2);
      context.lineWidth = spacing;
      context.strokeStyle = colour;
      for (const { circles, opacity } of wireframes) {
        context.globalAlpha = opacity;
        for (const circle of circles) context.stroke(circle);
      }

      if (fog < 1) {
        const reach = Math.SQRT2 / 2;
        context.setTransform(width * reach, 0, 0, height * reach, width / 2, height / 2);
        const fogGradient = context.createRadialGradient(0, 0, 0, 0, 0, 1);
        fogGradient.addColorStop(FOG_INNER, `rgba(0, 0, 0, ${fog})`);
        fogGradient.addColorStop(FOG_OUTER, "rgba(0, 0, 0, 1)");
        context.globalAlpha = 1;
        context.globalCompositeOperation = "destination-in";
        context.fillStyle = fogGradient;
        context.fillRect(-1, -1, 2, 2);
        context.globalCompositeOperation = "source-over";
      }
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
    const frame = flightFrame(now);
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
