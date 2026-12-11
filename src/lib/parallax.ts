import { REDUCED_MOTION_QUERY } from "@lib/client/reduced-motion";
const INTENSITY = 40;
const EASING = 0.05;
const DEFAULT_FACTOR = 100;
const SCROLL_COUPLING = 0.3;
const MOBILE_QUERY = "(max-width: 767px)";
const LAYER_SELECTOR = "[data-parallax], [data-parallax-x], [data-parallax-y]";
const SCROLL_FRAME_SELECTOR = "[data-parallax-scroll]";
const ACTIVE_CLASS = "parallax-active";
const PUSH_SELECTOR = "[data-parallax-push]";
const PUSH_COUPLING = 0.3;

type Axis = "x" | "y";
type Factor = (element: HTMLElement, axis: Axis) => number;

type Layer = {
  element: HTMLElement;
  xFactor: number;
  yFactor: number;
  effect: KeyframeEffect | null;
};

const sharedFactor: Factor = (element, axis) => {
  const { parallax, parallaxX, parallaxY } = element.dataset;
  const raw = (axis === "x" ? parallaxX : parallaxY) ?? parallax;
  return raw ? Number(raw) / DEFAULT_FACTOR : 0;
};

const collect = (elements: Iterable<HTMLElement>): Layer[] =>
  Array.from(elements).map((element) => ({
    element,
    xFactor: sharedFactor(element, "x"),
    yFactor: sharedFactor(element, "y"),
    effect: null,
  }));

type PointerDriver = { held: number; freeze: () => void };

const movingAnimators = new Set<symbol>();
const pointerDrivers = new Set<PointerDriver>();

function setMoving(animator: symbol, moving: boolean) {
  if (moving) movingAnimators.add(animator);
  else movingAnimators.delete(animator);
  document.documentElement.classList.toggle(ACTIVE_CLASS, movingAnimators.size > 0);
}

function createAnimator(layers: Layer[], scale = 1, easing = EASING) {
  const animatorId = Symbol("parallax animator");
  const target = { x: 0, y: 0 };
  const current = { x: 0, y: 0 };
  const overscan = scale === 1 ? "" : ` scale(${scale})`;
  let raf = 0;
  let dirty = false;

  const reset = () => {
    if (raf) cancelAnimationFrame(raf);
    raf = 0;
    dirty = false;
    target.x = 0;
    target.y = 0;
    current.x = 0;
    current.y = 0;
    for (const layer of layers) {
      layer.effect?.setKeyframes([
        { transform: "translate(0px, 0px)" },
        { transform: "translate(0px, 0px)" },
      ]);
    }
    setMoving(animatorId, false);
  };

  const freeze = () => {
    if (raf) cancelAnimationFrame(raf);
    raf = 0;
    dirty = false;
    target.x = current.x;
    target.y = current.y;
    setMoving(animatorId, false);
  };

  const tick = () => {
    const dx = target.x - current.x;
    const dy = target.y - current.y;
    if (!dirty && Math.max(Math.abs(dx), Math.abs(dy)) < 0.01) {
      raf = 0;
      setMoving(animatorId, false);
      return;
    }
    dirty = false;
    current.x += dx * easing;
    current.y += dy * easing;
    for (const layer of layers) {
      const transform = `translate(${current.x * layer.xFactor}px, ${current.y * layer.yFactor}px)${overscan}`;
      const keyframes = [{ transform }, { transform }];
      if (layer.effect) layer.effect.setKeyframes(keyframes);
      else
        layer.effect = layer.element.animate(keyframes, { duration: 1, fill: "both" })
          .effect as KeyframeEffect;
    }
    raf = requestAnimationFrame(tick);
  };

  return {
    to: (x: number, y: number) => {
      target.x = x;
      target.y = y;
      dirty = true;
      if (raf) return;
      setMoving(animatorId, true);
      raf = requestAnimationFrame(tick);
    },
    reset,
    freeze,
  };
}

function whileMotionAllowed(onMobile: boolean, start: () => void, stop: () => void): () => void {
  const mobile = window.matchMedia(MOBILE_QUERY);
  const reducedMotion = window.matchMedia(REDUCED_MOTION_QUERY);
  const sync = () => (mobile.matches === onMobile && !reducedMotion.matches ? start() : stop());

  sync();
  mobile.addEventListener("change", sync);
  reducedMotion.addEventListener("change", sync);
  return () => {
    mobile.removeEventListener("change", sync);
    reducedMotion.removeEventListener("change", sync);
    stop();
  };
}

const readScrollConfig = (frame: HTMLElement | null) => ({
  distance: Number(frame?.dataset.parallaxScrollDistance) || 1,
  drift: Number(frame?.dataset.parallaxScrollDrift) || SCROLL_COUPLING,
  scale: Number(frame?.dataset.parallaxScrollScale) || 1,
});

const createRunner = (frame: HTMLElement) => {
  const layers = collect(frame.querySelectorAll<HTMLElement>(LAYER_SELECTOR));
  const { distance, drift, scale } = readScrollConfig(frame);
  return {
    distance,
    drift,
    animator: layers.length > 0 ? createAnimator(layers, scale, 1) : null,
  };
};

// Only drivers running now, so the photography dialog holds the page's while its own,
// started later, stays free.
export function holdPointerParallax(): () => void {
  const held = Array.from(pointerDrivers);
  for (const driver of held) {
    driver.held += 1;
    driver.freeze();
  }
  let released = false;
  return () => {
    if (released) return;
    released = true;
    for (const driver of held) driver.held -= 1;
  };
}

export function startPointerParallax(scope: ParentNode): () => void {
  const layers = collect(scope.querySelectorAll<HTMLElement>(LAYER_SELECTOR));
  if (layers.length === 0) return () => {};
  const animator = createAnimator(layers);
  const driver: PointerDriver = { held: 0, freeze: animator.freeze };
  pointerDrivers.add(driver);

  const onMouseMove = (event: MouseEvent) => {
    if (driver.held > 0) return;
    animator.to(
      -(event.clientX / window.innerWidth - 0.5) * 2 * INTENSITY,
      -(event.clientY / window.innerHeight - 0.5) * 2 * INTENSITY,
    );
  };

  const stop = whileMotionAllowed(
    false,
    () => window.addEventListener("mousemove", onMouseMove, { passive: true }),
    () => {
      window.removeEventListener("mousemove", onMouseMove);
      animator.reset();
    },
  );
  return () => {
    pointerDrivers.delete(driver);
    stop();
  };
}

/**
 * Pointer-driven parallax on hover-capable layouts, and scroll-driven parallax
 * for the subtrees of every `[data-parallax-scroll]` frame on touch layouts;
 * each frame reads its own `data-parallax-scroll-*` config. Factors are
 * percentages (default 100), so `data-parallax={30}` moves at 30%;
 * `data-parallax-x` and `data-parallax-y` override a single axis, and an axis
 * with no value stays still. Disabled under `prefers-reduced-motion`. Scroll moves only y, and
 * only inside a frame, so a `data-parallax` outside one stays still on mobile.
 */
export function startParallax(): () => void {
  const stopPointer = startPointerParallax(document);

  let stopScroll: (() => void) | undefined;
  const frames = Array.from(document.querySelectorAll<HTMLElement>(SCROLL_FRAME_SELECTOR));
  const pushLayers: Layer[] = Array.from(document.querySelectorAll<HTMLElement>(PUSH_SELECTOR)).map(
    (element) => ({ element, xFactor: 0, yFactor: 1, effect: null }),
  );
  if (frames.length + pushLayers.length > 0) {
    const runners = frames.map(createRunner);
    const pushAnimator = pushLayers.length > 0 ? createAnimator(pushLayers, 1, 1) : null;
    const page = readScrollConfig(frames[0] ?? null);

    const onScroll = () => {
      for (const { distance, drift, animator } of runners) {
        if (!animator) continue;
        const progress = Math.min(window.scrollY / (distance * window.innerHeight), 1);
        animator.to(0, -progress * drift * window.innerHeight);
      }
      if (pushAnimator) {
        const progress = Math.min(window.scrollY / (page.distance * window.innerHeight), 1);
        pushAnimator.to(0, progress * PUSH_COUPLING * window.innerHeight);
      }
    };

    stopScroll = whileMotionAllowed(
      true,
      () => {
        window.addEventListener("scroll", onScroll, { passive: true });
        onScroll();
      },
      () => {
        window.removeEventListener("scroll", onScroll);
        for (const { animator } of runners) animator?.reset();
        pushAnimator?.reset();
      },
    );
  }

  return () => {
    stopPointer();
    stopScroll?.();
  };
}
