import {
  DEFAULT_PLACEMENT,
  hashSeed,
  planFragment,
  planFragments,
  seedFromHash,
  slotOrder,
  type FragmentBox,
  type FragmentSize,
  type PlacementOptions,
} from "@features/home/runtime/fragment-placement";
import { markGlyphs, resolveGlyphs, settleGlyphs, type ResolveHandle } from "@lib/glyph-resolve";
import { homeMotionDeclined } from "@lib/home-load";
import { TYPEWRITER_CHAR_CLASS, finishTypeText, typeText } from "@lib/typewriter";

type RuntimeConfig = {
  visible: number;
  hold: number;
  topicHold: number;
  fade: number;
  debounce: number;
};

export const DEFAULT_RUNTIME: RuntimeConfig = {
  visible: 3,
  hold: 6000,
  topicHold: 2000,
  fade: 700,
  debounce: 150,
};

const CURVE_RADIUS = 2000;
const CURVE_LIMIT = 12;

type VisibleFragment = {
  slot: number;
  box: FragmentBox;
};

type FragmentState = {
  seed: number;
  config: RuntimeConfig;
  placement: PlacementOptions;
  size: FragmentSize | null;
  reserved: FragmentBox[];
  slots: number[];
  visible: VisibleFragment[];
  retiring: number[];
  pending: FragmentBox[];
  topic: string | null;
  topicSlots: number[];
  topicIndex: number;
  tick: number;
  reduced: boolean;
  paused: boolean;
};

type FragmentEvent =
  | { type: "start"; size: FragmentSize; reserved: FragmentBox[] }
  | { type: "tick" }
  | { type: "resize"; size: FragmentSize; reserved: FragmentBox[] }
  | { type: "obstacles"; reserved: FragmentBox[] }
  | { type: "topic"; topic: string | null; slots: number[] }
  | { type: "reduced"; value: boolean }
  | { type: "visibility"; value: "hidden" | "visible" }
  | { type: "retired"; slot: number };

type FragmentEffect =
  | { type: "place"; slot: number; box: FragmentBox }
  | { type: "reveal"; slot: number }
  | { type: "retire"; slot: number }
  | { type: "hide"; slot: number }
  | { type: "schedule"; delay: number }
  | { type: "stop" };

type FragmentTransition = {
  state: FragmentState;
  effects: FragmentEffect[];
};

export function initialFragmentsState(
  seed: number,
  pool: number,
  config: RuntimeConfig = DEFAULT_RUNTIME,
  placement: PlacementOptions = DEFAULT_PLACEMENT,
): FragmentState {
  return {
    seed,
    config,
    placement,
    size: null,
    reserved: [],
    slots: slotOrder(seed, pool),
    visible: [],
    retiring: [],
    pending: [],
    topic: null,
    topicSlots: [],
    topicIndex: 0,
    tick: 0,
    reduced: false,
    paused: false,
  };
}

function visibleBoxes(state: FragmentState) {
  return state.visible.map((fragment) => fragment.box);
}

function placeAll(state: FragmentState, placed: FragmentBox[], effects: FragmentEffect[]) {
  const visible: VisibleFragment[] = [];
  for (const [index, box] of placed.entries()) {
    const slot = state.slots[index];
    if (slot === undefined) break;
    visible.push({ slot, box });
    effects.push({ type: "place", slot, box }, { type: "reveal", slot });
  }
  return visible;
}

function reset(
  state: FragmentState,
  size: FragmentSize,
  reserved: FragmentBox[],
  showCount: number,
): FragmentTransition {
  const effects: FragmentEffect[] = [{ type: "stop" }];
  for (const slot of state.slots) effects.push({ type: "hide", slot });

  const placed = planFragments(state.seed, size, reserved, Math.max(1, showCount), state.placement);
  const visible = placeAll(state, placed, effects);
  const next = {
    ...state,
    size,
    reserved,
    visible,
    retiring: [],
    pending: [],
    tick: 0,
  };
  if (visible.length > 0 && !state.reduced && !state.paused) {
    effects.push({ type: "schedule", delay: state.config.hold });
  }
  return { state: next, effects };
}

function hideAll(state: FragmentState, effects: FragmentEffect[]) {
  for (const slot of state.slots) effects.push({ type: "hide", slot });
}

function showTopic(state: FragmentState): FragmentTransition {
  const effects: FragmentEffect[] = [{ type: "stop" }];
  hideAll(state, effects);

  const base: FragmentState = {
    ...state,
    visible: [],
    retiring: [],
    pending: [],
    tick: 0,
    topicIndex: 0,
  };

  if (!state.size) return { state: base, effects };

  const slots = state.reduced || state.paused ? state.topicSlots : state.topicSlots.slice(0, 1);
  const visible: VisibleFragment[] = [];
  for (const [index, slot] of slots.entries()) {
    const box = planFragment(
      hashSeed(`${state.seed}:topic:${state.tick + index}`),
      state.size,
      state.reserved,
      visible.map((fragment) => fragment.box),
      state.placement,
    );
    if (!box) break;
    visible.push({ slot, box });
    effects.push({ type: "place", slot, box }, { type: "reveal", slot });
  }
  if (visible.length === 0) return { state: base, effects };

  const next = { ...base, visible, topicIndex: visible.length - 1, tick: visible.length };
  if (!state.reduced && !state.paused) {
    effects.push({ type: "schedule", delay: state.config.topicHold });
  }
  return { state: next, effects };
}

function stopped(state: FragmentState): FragmentTransition {
  return { state, effects: [{ type: "stop" }] };
}

function planReplacement(
  state: FragmentState,
  size: FragmentSize,
  seed: number,
  remaining: VisibleFragment[],
  outgoing: VisibleFragment,
): FragmentBox | undefined {
  const blockers = remaining.map((fragment) => fragment.box);
  return (
    planFragment(seed, size, state.reserved, [...blockers, outgoing.box], state.placement) ??
    planFragment(seed, size, state.reserved, blockers, state.placement)
  );
}

function scheduleHold(state: FragmentState): FragmentTransition {
  return {
    state,
    effects: [{ type: "schedule", delay: state.config.hold }],
  };
}

type TickPhase = "growTopic" | "rotateTopic" | "grow" | "churn";
type TickTransition = (state: FragmentState, size: FragmentSize) => FragmentTransition;

const TICKS: Readonly<Record<TickPhase, TickTransition>> = {
  growTopic: (state, size) => {
    const nextIndex = state.topicIndex + 1;
    const slot = state.topicSlots[nextIndex];
    if (slot === undefined) return stopped(state);

    const box = planFragment(
      hashSeed(`${state.seed}:topic:${state.tick}`),
      size,
      state.reserved,
      visibleBoxes(state),
      state.placement,
    );
    if (!box) return stopped(state);

    return {
      state: {
        ...state,
        tick: state.tick + 1,
        topicIndex: nextIndex,
        visible: [...state.visible, { slot, box }],
      },
      effects: [
        { type: "place", slot, box },
        { type: "reveal", slot },
        { type: "schedule", delay: state.config.topicHold },
      ],
    };
  },
  rotateTopic: (state, size) => {
    const outgoing = state.visible[0];
    if (state.topicSlots.length < 2 || !outgoing) return stopped(state);

    const remaining = state.visible.slice(1);
    const box = planReplacement(
      state,
      size,
      hashSeed(`${state.seed}:topic:${state.tick}`),
      remaining,
      outgoing,
    );
    if (!box) return stopped(state);

    const cycledIndex = (state.topicIndex + 1) % state.topicSlots.length;
    const cycledSlot = state.topicSlots[cycledIndex];
    if (
      cycledSlot === undefined ||
      state.visible.some((fragment) => fragment.slot === cycledSlot)
    ) {
      return {
        state: {
          ...state,
          tick: state.tick + 1,
          visible: [...remaining, { slot: outgoing.slot, box }],
        },
        effects: [
          { type: "place", slot: outgoing.slot, box },
          { type: "reveal", slot: outgoing.slot },
          { type: "schedule", delay: state.config.topicHold },
        ],
      };
    }
    return {
      state: {
        ...state,
        tick: state.tick + 1,
        topicIndex: cycledIndex,
        visible: [...remaining, { slot: cycledSlot, box }],
        retiring: [...state.retiring, outgoing.slot],
      },
      effects: [
        { type: "retire", slot: outgoing.slot },
        { type: "place", slot: cycledSlot, box },
        { type: "reveal", slot: cycledSlot },
        { type: "schedule", delay: state.config.topicHold },
      ],
    };
  },
  grow: (state, size) => {
    const slot = state.slots.find(
      (candidate) =>
        !state.visible.some((fragment) => fragment.slot === candidate) &&
        !state.retiring.includes(candidate),
    );
    if (slot === undefined) return TICKS.churn(state, size);

    const pendingBox = state.pending[0];
    if (pendingBox) {
      return {
        state: {
          ...state,
          pending: state.pending.slice(1),
          visible: [...state.visible, { slot, box: pendingBox }],
        },
        effects: [
          { type: "place", slot, box: pendingBox },
          { type: "reveal", slot },
          { type: "schedule", delay: state.config.hold },
        ],
      };
    }

    const box = planFragment(
      hashSeed(`${state.seed}:${state.tick}`),
      size,
      state.reserved,
      visibleBoxes(state),
      state.placement,
    );
    if (!box) return TICKS.churn(state, size);

    return {
      state: {
        ...state,
        tick: state.tick + 1,
        visible: [...state.visible, { slot, box }],
      },
      effects: [
        { type: "place", slot, box },
        { type: "reveal", slot },
        { type: "schedule", delay: state.config.hold },
      ],
    };
  },
  churn: (state, size) => {
    const outgoing = state.visible[0];
    if (!outgoing) return scheduleHold(state);

    const remaining = state.visible.slice(1);
    const box = planReplacement(
      state,
      size,
      hashSeed(`${state.seed}:${state.tick}`),
      remaining,
      outgoing,
    );
    if (!box) return scheduleHold(state);

    const occupied = new Set([
      outgoing.slot,
      ...remaining.map((fragment) => fragment.slot),
      ...state.retiring,
    ]);
    const slot = state.slots.find((candidate) => !occupied.has(candidate));
    if (slot === undefined) return scheduleHold(state);

    return {
      state: {
        ...state,
        tick: state.tick + 1,
        visible: [...remaining, { slot, box }],
        retiring: [...state.retiring, outgoing.slot],
      },
      effects: [
        { type: "retire", slot: outgoing.slot },
        { type: "place", slot, box },
        { type: "reveal", slot },
        { type: "schedule", delay: state.config.hold },
      ],
    };
  },
};

function reshow(state: FragmentState, size: FragmentSize, showAll: boolean) {
  return reset(
    state,
    size,
    state.reserved,
    showAll ? state.config.visible : Math.max(1, state.visible.length),
  );
}

type EventTransition<K extends FragmentEvent["type"]> = (
  state: FragmentState,
  event: Extract<FragmentEvent, { type: K }>,
) => FragmentTransition;

const EVENTS: { readonly [K in FragmentEvent["type"]]: EventTransition<K> } = {
  start: (state, event) => {
    const base = {
      ...state,
      size: event.size,
      reserved: event.reserved,
      visible: [],
      retiring: [],
      pending: [],
      tick: 0,
    };
    const placed = planFragments(
      state.seed,
      event.size,
      event.reserved,
      state.config.visible,
      state.placement,
    );
    const effects: FragmentEffect[] = [{ type: "stop" }];
    if (placed.length === 0) return { state: base, effects };

    if (state.reduced || state.paused) {
      const visible = placeAll(base, placed, effects);
      return { state: { ...base, visible, pending: [] }, effects };
    }

    const visible = placeAll(base, placed.slice(0, 1), effects);
    if (!visible[0]) return { state: base, effects };

    effects.push({ type: "schedule", delay: state.config.hold });
    return { state: { ...base, visible, pending: placed.slice(1) }, effects };
  },
  tick: (state) => {
    if (!state.size || state.reduced || state.paused) return stopped(state);
    if (state.topic === null) {
      return TICKS[state.visible.length < state.config.visible ? "grow" : "churn"](
        state,
        state.size,
      );
    }
    const target = Math.min(state.config.visible, state.topicSlots.length);
    const phase = state.visible.length < target ? "growTopic" : "rotateTopic";
    return TICKS[phase](state, state.size);
  },
  resize: (state, event) => {
    const next = { ...state, reserved: event.reserved };
    if (state.topic !== null) return showTopic({ ...next, size: event.size });
    return reshow(next, event.size, state.reduced);
  },
  obstacles: (state, event) => ({ state: { ...state, reserved: event.reserved }, effects: [] }),
  topic: (state, event) => {
    const next = {
      ...state,
      topic: event.topic,
      topicSlots: event.slots,
      topicIndex: 0,
      tick: 0,
    };
    if (event.topic !== null) return showTopic(next);
    const seeded = { ...next, topic: null, topicSlots: [], topicIndex: 0 };
    if (next.size) return reset(seeded, next.size, next.reserved, 1);
    const effects: FragmentEffect[] = [{ type: "stop" }];
    hideAll(next, effects);
    return { state: { ...seeded, visible: [], retiring: [], pending: [] }, effects };
  },
  reduced: (state, event) => {
    if (event.value === state.reduced) return { state, effects: [] };
    const next = { ...state, reduced: event.value };
    if (state.topic !== null) return showTopic(next);
    if (!state.size) return { state: next, effects: [] };
    return reshow(next, state.size, event.value);
  },
  visibility: (state, event) => {
    const paused = event.value === "hidden";
    if (paused === state.paused) return { state, effects: [] };
    const next = { ...state, paused };
    if (paused) return { state: next, effects: [{ type: "stop" }] };
    if (state.reduced || state.visible.length === 0) return { state: next, effects: [] };
    const delay = state.topic !== null ? state.config.topicHold : state.config.hold;
    return { state: next, effects: [{ type: "schedule", delay }] };
  },
  retired: (state, event) => ({
    state: { ...state, retiring: state.retiring.filter((slot) => slot !== event.slot) },
    effects: [],
  }),
};

export function reduceFragments(state: FragmentState, event: FragmentEvent): FragmentTransition {
  const transition = EVENTS[event.type] as EventTransition<FragmentEvent["type"]>;
  return transition(state, event);
}

export function createFragmentsRuntime(
  seed: number,
  config: RuntimeConfig = DEFAULT_RUNTIME,
  placement: PlacementOptions = DEFAULT_PLACEMENT,
  pool = 6,
) {
  let state = initialFragmentsState(seed, pool, config, placement);
  return {
    state: () => state,
    dispatch(event: FragmentEvent) {
      const transition = reduceFragments(state, event);
      state = transition.state;
      return transition.effects;
    },
  };
}

const LAYER_SELECTOR = "[data-home-fragments]";
const FRAGMENT_SELECTOR = "[data-home-fragment]";
const OBSTACLE_SELECTOR = "[data-fragments-avoid]";
const TITLE_SELECTOR = "[data-title][data-wash]";
const REDUCED_MOTION_QUERY = "(prefers-reduced-motion: reduce)";
const startedLayers = new WeakSet<Element>();

type RevealToken = {
  cancelled: boolean;
  cancel: () => void;
};

type EffectHandler<K extends FragmentEffect["type"]> = (
  effect: Extract<FragmentEffect, { type: K }>,
  element: HTMLElement,
) => void;

export function startHomeFragments(): () => void {
  const root = document.querySelector<HTMLElement>(LAYER_SELECTOR);
  if (!root || startedLayers.has(root)) return () => {};

  const elements = Array.from(root.querySelectorAll<HTMLElement>(FRAGMENT_SELECTOR));
  if (elements.length === 0) return () => {};
  startedLayers.add(root);
  const listeners = new AbortController();
  const { signal } = listeners;
  const observers: ResizeObserver[] = [];

  const topicSlots = new Map<string, number[]>();
  elements.forEach((element, index) => {
    const topic = element.dataset.fragmentTopic;
    if (!topic) return;
    const slots = topicSlots.get(topic) ?? [];
    slots.push(index);
    topicSlots.set(topic, slots);
  });

  const obstacles = Array.from(document.querySelectorAll<Element>(OBSTACLE_SELECTOR));
  const reduced = window.matchMedia(REDUCED_MOTION_QUERY);
  const seed = seedFromHash(window.location.hash, Date.now());
  const config = DEFAULT_RUNTIME;
  const runtime = createFragmentsRuntime(seed, config, DEFAULT_PLACEMENT, elements.length);
  const fadeTimers = new Map<number, number>();
  const reveals = new Map<number, { cancel: () => void }>();
  let holdTimer: number | undefined;
  let resizeTimer: number | undefined;

  root.dataset.seed = String(seed);
  for (const element of elements) element.style.transitionDuration = `${config.fade}ms`;

  const measureBounds = () => root.getBoundingClientRect();
  const measureSize = (): FragmentSize => {
    const bounds = measureBounds();
    return { width: bounds.width, height: bounds.height };
  };
  const measureReserved = (): FragmentBox[] => {
    const bounds = measureBounds();
    return obstacles
      .map((element): FragmentBox => {
        const rect = element.getBoundingClientRect();
        return {
          x: rect.left - bounds.left,
          y: rect.top - bounds.top,
          width: rect.width,
          height: rect.height,
        };
      })
      .filter((rect) => rect.width > 0 && rect.height > 0);
  };

  const clearHold = () => {
    if (holdTimer === undefined) return;
    window.clearTimeout(holdTimer);
    holdTimer = undefined;
  };

  const clearFade = (slot: number) => {
    const timer = fadeTimers.get(slot);
    if (timer === undefined) return;
    window.clearTimeout(timer);
    fadeTimers.delete(slot);
  };

  const clearReveal = (slot: number) => {
    const current = reveals.get(slot);
    if (!current) return;
    current.cancel();
    reveals.delete(slot);
  };

  const applyEffect: { readonly [K in FragmentEffect["type"]]: EffectHandler<K> } = {
    stop: clearHold,
    schedule: ({ delay }) => {
      clearHold();
      holdTimer = window.setTimeout(() => dispatch({ type: "tick" }), delay);
    },
    hide: ({ slot }, element) => {
      clearFade(slot);
      clearReveal(slot);
      element.hidden = true;
      element.style.opacity = "0";
    },
    place: ({ slot, box }, element) => {
      clearFade(slot);
      clearReveal(slot);
      element.style.left = `${box.x}px`;
      element.style.top = `${box.y}px`;
      const size = runtime.state().size;
      if (size) {
        const offset = box.y + box.height / 2 - size.height / 2;
        const ratio = Math.max(-1, Math.min(1, offset / CURVE_RADIUS));
        const angle = Math.max(
          -CURVE_LIMIT,
          Math.min(CURVE_LIMIT, (Math.asin(ratio) * 180) / Math.PI),
        );
        const depth = CURVE_RADIUS * (1 - Math.cos((angle * Math.PI) / 180));
        element.style.transform = `translateZ(${depth.toFixed(2)}px) rotateX(${angle.toFixed(2)}deg)`;
      }
      element.hidden = false;
      element.classList.remove("invisible");
      element.style.transitionDuration = "0s";
      element.style.opacity = "1";
    },
    reveal: ({ slot }, element) => {
      clearReveal(slot);
      const token: RevealToken = {
        cancelled: false,
        cancel: () => {
          token.cancelled = true;
        },
      };
      reveals.set(slot, token);
      window.requestAnimationFrame(() => {
        if (token.cancelled) return;
        element.style.transitionDuration = `${config.fade}ms`;
        if (runtime.state().reduced) {
          finishTypeText(element);
          settleGlyphs(element);
          return;
        }
        const resolving = !homeMotionDeclined();
        let marked: HTMLElement[] = [];
        let resolve: ResolveHandle | undefined;
        const typing = typeText(element, {
          caret: false,
          onFinish: () => {
            if (resolving) resolve = resolveGlyphs(marked);
          },
        });
        if (resolving) {
          marked = markGlyphs(element.querySelectorAll<HTMLElement>(`.${TYPEWRITER_CHAR_CLASS}`));
        } else {
          settleGlyphs(element);
        }
        reveals.set(slot, {
          cancel: () => {
            typing.cancel();
            resolve?.cancel();
          },
        });
      });
    },
    retire: ({ slot }, element) => {
      clearFade(slot);
      clearReveal(slot);
      element.style.transitionDuration = `${config.fade}ms`;
      element.style.opacity = "0";
      const timer = window.setTimeout(() => {
        fadeTimers.delete(slot);
        element.hidden = true;
        dispatch({ type: "retired", slot });
      }, config.fade);
      fadeTimers.set(slot, timer);
    },
  };

  const dispatch = (event: FragmentEvent) => {
    for (const effect of runtime.dispatch(event)) {
      const element = "slot" in effect ? elements[effect.slot] : root;
      const apply = applyEffect[effect.type] as EffectHandler<FragmentEffect["type"]>;
      if (element) apply(effect, element);
    }
  };

  const scheduleResize = () => {
    if (resizeTimer !== undefined) window.clearTimeout(resizeTimer);
    resizeTimer = window.setTimeout(() => {
      resizeTimer = undefined;
      const size = measureSize();
      const current = runtime.state().size;
      if (current && size.width === current.width && size.height === current.height) return;
      dispatch({ type: "resize", size, reserved: measureReserved() });
    }, config.debounce);
  };

  if (typeof ResizeObserver !== "undefined") {
    const layerObserver = new ResizeObserver(scheduleResize);
    layerObserver.observe(root);
    observers.push(layerObserver);
    if (obstacles.length > 0) {
      const obstacleObserver = new ResizeObserver(() => {
        dispatch({ type: "obstacles", reserved: measureReserved() });
      });
      for (const element of obstacles) obstacleObserver.observe(element);
      observers.push(obstacleObserver);
    }
  }

  window.addEventListener("resize", scheduleResize, { passive: true, signal });
  reduced.addEventListener(
    "change",
    () => {
      dispatch({ type: "reduced", value: reduced.matches });
    },
    { signal },
  );
  document.addEventListener(
    "visibilitychange",
    () => {
      dispatch({
        type: "visibility",
        value: document.hidden ? "hidden" : "visible",
      });
    },
    { signal },
  );

  const enterTitle = (event: Event) => {
    const title = event.currentTarget as HTMLElement;
    const active = document.activeElement;
    if (
      event.type === "pointerenter" &&
      active instanceof HTMLElement &&
      active.closest(TITLE_SELECTOR) &&
      !title.contains(active)
    ) {
      active.blur();
    }
    const topic = title.dataset.wash;
    if (!topic) return;
    dispatch({ type: "topic", topic, slots: topicSlots.get(topic) ?? [] });
  };

  const leaveTitle = (event: Event) => {
    const title = event.currentTarget as HTMLElement;
    const next =
      event instanceof FocusEvent || event instanceof MouseEvent ? event.relatedTarget : null;
    if (next instanceof Node && title.contains(next)) return;
    dispatch({ type: "topic", topic: null, slots: [] });
  };

  for (const title of document.querySelectorAll<HTMLElement>(TITLE_SELECTOR)) {
    title.addEventListener("pointerenter", enterTitle);
    title.addEventListener("pointerleave", leaveTitle);
    title.addEventListener("focusin", enterTitle);
    title.addEventListener("focusout", leaveTitle);
  }

  if (reduced.matches) dispatch({ type: "reduced", value: true });
  dispatch({
    type: "start",
    size: measureSize(),
    reserved: measureReserved(),
  });

  return () => {
    listeners.abort();
    for (const observer of observers) observer.disconnect();
    clearHold();
    window.clearTimeout(resizeTimer);
    for (const slot of fadeTimers.keys()) clearFade(slot);
    for (const slot of reveals.keys()) clearReveal(slot);
  };
}
