// @vitest-environment happy-dom
import { type CursorSocket, startLiveCursors } from "@features/cursors/live-cursors";
import { relayUrl } from "@features/cursors/protocol";
import { BEFORE_SWAP_EVENT } from "@lib/page-lifecycle";
import { afterEach, beforeEach, describe, expect, it, vi } from "vite-plus/test";

class FakeSocket extends EventTarget implements CursorSocket {
  readyState: number = WebSocket.CONNECTING;
  sent: string[] = [];
  send = vi.fn((text: string) => {
    this.sent.push(text);
  });
  close = vi.fn(() => {
    this.readyState = WebSocket.CLOSED;
  });
  reconnect = vi.fn(() => {
    this.readyState = WebSocket.CONNECTING;
  });

  open() {
    this.readyState = WebSocket.OPEN;
    this.dispatchEvent(new Event("open"));
  }

  receive(frame: unknown) {
    this.dispatchEvent(new MessageEvent("message", { data: JSON.stringify(frame) }));
  }

  drop(code: number) {
    this.readyState = WebSocket.CLOSED;
    this.dispatchEvent(Object.assign(new Event("close"), { code }));
  }
}

let socket: FakeSocket;
let openSocket: ReturnType<typeof vi.fn>;
let stop: () => void;
let media: { coarse: boolean; reduced: boolean };

function start() {
  stop = startLiveCursors(openSocket as never);
}

function move(x: number, y: number) {
  document.dispatchEvent(new PointerEvent("pointermove", { clientX: x, clientY: y }));
}

function setVisibility(state: DocumentVisibilityState) {
  Object.defineProperty(document, "visibilityState", { configurable: true, value: state });
  document.dispatchEvent(new Event("visibilitychange"));
}

const FRAME_MS = 16;

const dots = () => document.querySelectorAll("[data-live-cursor]");

beforeEach(() => {
  vi.useFakeTimers();
  media = { coarse: false, reduced: false };
  vi.stubGlobal("matchMedia", (query: string) => ({
    matches: query.includes("pointer: coarse")
      ? media.coarse
      : query.includes("reduced-motion")
        ? media.reduced
        : false,
    addEventListener: () => {},
    removeEventListener: () => {},
  }));
  history.pushState({}, "", "/blog");
  document.body.innerHTML = `<p data-cursor-anchor>Prose</p><div data-live-cursors></div>`;
  document.elementFromPoint = vi.fn(() => null);
  socket = new FakeSocket();
  openSocket = vi.fn(() => socket);
  setVisibility("visible");
});

afterEach(() => {
  stop?.();
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

describe("startLiveCursors", () => {
  it("opens no socket on a coarse or no-hover pointer", () => {
    media.coarse = true;
    start();
    expect(openSocket).not.toHaveBeenCalled();
  });

  it("opens one socket to the relay with the current page", () => {
    start();
    expect(openSocket).toHaveBeenCalledTimes(1);
    const [options] = openSocket.mock.calls[0] as [{ url: string; page: () => string }];
    expect(options.url).toBe(relayUrl(import.meta.env.DEV));
    expect(options.page()).toBe("/blog");
  });

  it("sends the pointer at most ten times a second, ending on its latest position", async () => {
    vi.stubGlobal("innerWidth", 1000);
    vi.stubGlobal("innerHeight", 1000);
    start();
    socket.open();

    move(100, 100);
    expect(socket.sent).toEqual(["m-1,0.1,0.1"]);

    move(200, 200);
    move(300, 300);
    await vi.advanceTimersByTimeAsync(50);
    expect(socket.sent).toHaveLength(1);

    await vi.advanceTimersByTimeAsync(50);
    expect(socket.sent).toEqual(["m-1,0.1,0.1", "m-1,0.3,0.3"]);

    await vi.advanceTimersByTimeAsync(500);
    expect(socket.sent).toHaveLength(2);
  });

  it("measures a still pointer again while its anchor moves, and stops once it settles", async () => {
    const prose = document.querySelector("p") as HTMLElement;
    let left = 100;
    vi.spyOn(prose, "getBoundingClientRect").mockImplementation(
      () => ({ left, top: 100, width: 100, height: 100 }) as DOMRect,
    );
    document.elementFromPoint = vi.fn(() => prose);
    start();
    socket.open();

    move(150, 150);
    expect(socket.sent).toEqual(["m0,0.5,0.5"]);

    left = 90;
    await vi.advanceTimersByTimeAsync(100 + FRAME_MS);
    expect(socket.sent).toEqual(["m0,0.5,0.5", "m0,0.6,0.5"]);

    await vi.advanceTimersByTimeAsync(1000);
    expect(socket.sent).toHaveLength(2);
  });

  it("keeps measuring an anchor that drifts too slowly to change one frame", async () => {
    const prose = document.querySelector("p") as HTMLElement;
    let left = 100;
    vi.spyOn(prose, "getBoundingClientRect").mockImplementation(
      () => ({ left, top: 100, width: 100, height: 100 }) as DOMRect,
    );
    document.elementFromPoint = vi.fn(() => prose);
    start();
    socket.open();

    move(150, 150);
    for (let check = 0; check < 5; check++) {
      left -= 0.04;
      await vi.advanceTimersByTimeAsync(100);
    }
    expect(socket.sent.at(-1)).toBe("m0,0.502,0.5");
  });

  it("tells the relay when the pointer leaves the window", () => {
    start();
    socket.open();
    window.dispatchEvent(new PointerEvent("pointerout", { relatedTarget: null }));
    expect(socket.sent).toContain("g");
  });

  it("keeps one socket across client-router navigation and sends a page frame instead", () => {
    start();
    socket.open();
    socket.receive(["s", "/blog", [["a1", -1, 0.5, 0.5]]]);
    expect(dots()).toHaveLength(1);

    document.dispatchEvent(new Event(BEFORE_SWAP_EVENT));
    history.pushState({}, "", "/about");
    document.dispatchEvent(new Event("astro:page-load"));

    expect(openSocket).toHaveBeenCalledTimes(1);
    expect(socket.sent).toContain("/about");
    expect(dots()).toHaveLength(0);

    socket.receive(["m", "a1", -1, 0.5, 0.5]);
    expect(dots()).toHaveLength(0);
    socket.receive(["s", "/about", []]);
    socket.receive(["m", "b2", -1, 0.5, 0.5]);
    expect(dots()).toHaveLength(1);
  });

  it("draws, moves and removes live cursors from the relay's frames", () => {
    start();
    socket.open();
    socket.receive(["s", "/blog", []]);
    socket.receive(["m", "a1", -1, 0.5, 0.5]);
    expect(dots()).toHaveLength(1);
    socket.receive(["l", "a1"]);
    expect(dots()).toHaveLength(1);
    for (const dot of dots()) for (const animation of dot.getAnimations()) animation.finish();
    expect(dots()).toHaveLength(0);
  });

  it("sends a cursor down its passage when its reader navigates away, then removes it", () => {
    start();
    socket.open();
    socket.receive(["s", "/blog", [["a1", -1, 0.5, 0.5]]]);
    socket.receive(["n", "a1", ["pan", 0.866, -0.5]]);
    const [leaving] = dots();
    const animations = leaving?.getAnimations() ?? [];
    expect(animations).toHaveLength(1);
    const effect = animations[0]?.effect as KeyframeEffect | undefined;
    expect(String(effect?.getKeyframes().at(-1)?.opacity)).toBe("1");
    for (const animation of animations) animation.finish();
    expect(dots()).toHaveLength(0);
  });

  it("brings an arriving reader in from its passage on its first move, and only then", () => {
    start();
    socket.open();
    socket.receive(["s", "/blog", []]);
    socket.receive(["a", "a1", ["back", 0, 0.243]]);
    expect(dots()).toHaveLength(0);

    socket.receive(["m", "a1", -1, 0.5, 0.5]);
    const [arrived] = dots();
    const effect = arrived?.getAnimations()[0]?.effect as KeyframeEffect | undefined;
    expect(String(effect?.getKeyframes()[0]?.opacity)).toBe("0");
    expect(String(effect?.getKeyframes()[0]?.transform)).toContain("scale(3)");

    socket.receive(["l", "a1"]);
    socket.receive(["a", "b2", ["deeper", 0, 0]]);
    socket.receive(["s", "/blog", []]);
    socket.receive(["m", "b2", -1, 0.5, 0.5]);
    const fade = dots()[0]?.getAnimations()[0]?.effect as KeyframeEffect | undefined;
    expect(fade?.getKeyframes().map(({ opacity }) => String(opacity))).toEqual(["0", "1"]);
  });

  it("leaves the cursors in place and moving when a navigation starts but never swaps", () => {
    start();
    socket.open();
    socket.receive(["s", "/blog", [["a1", -1, 0.5, 0.5]]]);
    document.dispatchEvent(new Event("astro:before-preparation"));
    document.documentElement.dataset.flight = "forward";
    delete document.documentElement.dataset.flight;
    socket.receive(["m", "a1", -1, 0.2, 0.2]);
    socket.receive(["m", "b2", -1, 0.4, 0.4]);
    expect(dots()).toHaveLength(2);
    expect(dots()[0]?.getAnimations()).toHaveLength(0);
  });

  it("rides the cursors left behind on its own flight and drops them when the flight ends", async () => {
    let flying = true;
    const card = vi.fn(() =>
      flying ? { x: 0, y: 0, scale: 1, opacity: 1, t: 0, origin: { x: 0, y: 0 } } : undefined,
    );
    stop = startLiveCursors(openSocket as never, card);
    socket.open();
    socket.receive(["s", "/blog", [["a1", -1, 0.5, 0.5]]]);
    const rider = document.querySelector<HTMLElement>('[data-live-cursor="a1"]');

    document.documentElement.dataset.flight = "forward";
    document.dispatchEvent(new Event(BEFORE_SWAP_EVENT));
    history.pushState({}, "", "/about");
    document.dispatchEvent(new Event("astro:page-load"));
    socket.receive(["s", "/about", [["b2", -1, 0.5, 0.5]]]);

    const ride = document.querySelector("[data-cursor-ride]");
    expect(ride?.contains(rider ?? null)).toBe(true);
    const held = document.querySelector<HTMLElement>('[data-live-cursor="b2"]');
    expect(held?.style.opacity).toBe("0");

    await vi.advanceTimersByTimeAsync(FRAME_MS * 2);
    expect(card).toHaveBeenCalled();
    expect(rider?.style.opacity).toBe("1");

    flying = false;
    delete document.documentElement.dataset.flight;
    await vi.advanceTimersByTimeAsync(FRAME_MS * 2);
    expect(document.querySelector("[data-cursor-ride]")).toBeNull();
    expect([...dots()]).toEqual([held]);
    expect(held?.style.opacity).toBe("");
  });

  it("fades in a cursor that arrives but not one from the snapshot", () => {
    start();
    socket.open();
    socket.receive(["s", "/blog", [["a1", -1, 0.5, 0.5]]]);
    socket.receive(["m", "b2", -1, 0.2, 0.2]);
    const [placed, arrived] = dots();
    expect(placed?.getAnimations()).toHaveLength(0);
    expect(arrived?.getAnimations()).toHaveLength(1);
  });

  it("hides remote cursors under reduced motion but still sends its own", () => {
    media.reduced = true;
    start();
    socket.open();
    socket.receive(["s", "/blog", [["a1", -1, 0.5, 0.5]]]);
    move(10, 10);
    expect(dots()).toHaveLength(0);
    expect(socket.sent).toHaveLength(1);
  });

  it("closes the socket when hidden and never reconnects one that is open", () => {
    start();
    socket.open();

    setVisibility("visible");
    expect(socket.reconnect).not.toHaveBeenCalled();

    setVisibility("hidden");
    expect(socket.close).toHaveBeenCalledTimes(1);

    setVisibility("visible");
    expect(socket.reconnect).toHaveBeenCalledTimes(1);

    setVisibility("visible");
    expect(socket.reconnect).toHaveBeenCalledTimes(1);
  });

  it("starts closed in a hidden tab", () => {
    setVisibility("hidden");
    start();
    const [options] = openSocket.mock.calls[0] as [{ startClosed: boolean }];
    expect(options.startClosed).toBe(true);
  });

  it("clears live cursors when the socket drops and stops retrying once refused", () => {
    start();
    socket.open();
    socket.receive(["s", "/blog", [["a1", -1, 0.5, 0.5]]]);

    socket.drop(1006);
    expect(dots()).toHaveLength(0);
    expect(socket.close).not.toHaveBeenCalled();

    socket.drop(1008);
    expect(socket.close).toHaveBeenCalledTimes(1);
  });

  it("starts only once per visit", () => {
    start();
    const first = stop;
    start();
    expect(openSocket).toHaveBeenCalledTimes(1);
    first();
  });
});
