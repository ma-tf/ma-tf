import { positionAt } from "@features/cursors/anchors";
import { createCursorLayer } from "@features/cursors/cursor-layer";
import {
  encodeMove,
  encodePage,
  GONE_FRAME,
  parseServerFrame,
  type Position,
  RELAY_PARTY,
  RELAY_ROOM,
  relayUrl,
} from "@features/cursors/protocol";
import { REDUCED_MOTION_QUERY } from "@lib/client/reduced-motion";
import { BEFORE_PREPARATION_EVENT, onEveryPage } from "@lib/page-lifecycle";
import PartySocket from "partysocket";

const SEND_INTERVAL_MS = 100;
const NO_HOVER_QUERY = "(hover: none), (pointer: coarse)";
const POLICY_VIOLATION = 1008;
const CLICK_LEADS_NAVIGATION_MS = 1000;

export type CursorSocket = EventTarget & {
  readonly readyState: number;
  send(text: string): void;
  close(): void;
  reconnect(): void;
};

type SocketOptions = { url: string; page: () => string; startClosed: boolean };

function openPartySocket({ url, page, startClosed }: SocketOptions): CursorSocket {
  const relay = new URL(url);
  return new PartySocket({
    host: relay.host,
    protocol: relay.protocol === "wss:" ? "wss" : "ws",
    party: RELAY_PARTY,
    room: RELAY_ROOM,
    query: () => ({ page: page() }),
    startClosed,
  });
}

let started = false;

export function startLiveCursors(openSocket = openPartySocket): () => void {
  if (started || matchMedia(NO_HOVER_QUERY).matches) return () => {};
  started = true;

  const host = document.querySelector<HTMLElement>("[data-live-cursors]");
  const layer = host && !matchMedia(REDUCED_MOTION_QUERY).matches ? createCursorLayer(host) : null;
  const socket = openSocket({
    url: relayUrl(import.meta.env.DEV, location),
    page: () => location.pathname,
    startClosed: document.visibilityState === "hidden",
  });

  let ready = false;
  let pointer: { x: number; y: number } | null = null;
  let dirty = false;
  let lastFrame: string | null = null;
  let measured: Position | null = null;
  let lastSent = -Infinity;
  let timer: ReturnType<typeof setTimeout> | undefined;
  let frame = 0;
  let click: { x: number; y: number; at: number } | null = null;

  const send = (text: string) => {
    if (socket.readyState === WebSocket.OPEN) socket.send(text);
  };

  const flush = () => {
    timer = undefined;
    frame = 0;
    dirty = false;
    if (!pointer || socket.readyState !== WebSocket.OPEN) return;
    const position = positionAt(pointer.x, pointer.y);
    const moving =
      position.anchor !== measured?.anchor ||
      position.x !== measured.x ||
      position.y !== measured.y;
    measured = position;
    const move = encodeMove(position);
    if (move !== lastFrame) {
      lastFrame = move;
      lastSent = Date.now();
      socket.send(move);
    }
    // Parallax keeps easing an anchor under a pointer that has stopped, so measure until it
    // settles. Measuring in a frame means a still anchor is not just a slow renderer's skipped one.
    if (moving) timer = setTimeout(followUp, SEND_INTERVAL_MS);
  };

  const followUp = () => {
    timer = undefined;
    if (dirty) flush();
    else frame = requestAnimationFrame(flush);
  };

  const schedule = () => {
    if (!pointer) return;
    dirty = true;
    if (timer !== undefined || frame) return;
    const wait = lastSent + SEND_INTERVAL_MS - Date.now();
    if (wait <= 0) flush();
    else timer = setTimeout(flush, wait);
  };

  const forget = () => {
    ready = false;
    lastFrame = null;
    layer?.clear();
  };

  const onMessage = (event: Event) => {
    const frame = parseServerFrame((event as MessageEvent).data);
    if (!frame || !layer) return;
    if (frame[0] === "l") return layer.remove(frame[1]);
    if (frame[0] === "n") return layer.flyOff(frame[1]);
    if (frame[0] === "m") {
      const [, id, anchor, x, y] = frame;
      if (ready) layer.show(id, { anchor, x, y });
      return;
    }
    if (frame[1] !== location.pathname) return send(encodePage(location.pathname));
    forget();
    ready = true;
    for (const [id, anchor, x, y] of frame[2]) layer.show(id, { anchor, x, y }, { fade: false });
  };

  const onOpen = () => {
    lastFrame = null;
    lastSent = -Infinity;
    schedule();
  };

  const onClose = (event: Event) => {
    forget();
    if ((event as CloseEvent).code === POLICY_VIOLATION) socket.close();
  };

  const onVisibility = () => {
    if (document.visibilityState === "hidden") {
      socket.close();
      return;
    }
    if (socket.readyState === WebSocket.OPEN || socket.readyState === WebSocket.CONNECTING) return;
    socket.reconnect();
  };

  const onPointerMove = (event: PointerEvent) => {
    pointer = { x: event.clientX, y: event.clientY };
    schedule();
  };

  const onClick = (event: MouseEvent) => {
    click = event.detail > 0 ? { x: event.clientX, y: event.clientY, at: Date.now() } : null;
  };

  const onNavigate = () => {
    const recent = click && Date.now() - click.at < CLICK_LEADS_NAVIGATION_MS ? click : null;
    click = null;
    ready = false;
    layer?.scatter(recent ?? { x: innerWidth / 2, y: innerHeight / 2 });
  };

  const onPointerOut = (event: PointerEvent) => {
    if (event.relatedTarget) return;
    pointer = null;
    lastFrame = null;
    send(GONE_FRAME);
  };

  socket.addEventListener("message", onMessage);
  socket.addEventListener("open", onOpen);
  socket.addEventListener("close", onClose);
  document.addEventListener("visibilitychange", onVisibility);
  document.addEventListener("pointermove", onPointerMove, { passive: true });
  window.addEventListener("pointerout", onPointerOut);
  window.addEventListener("scroll", schedule, { passive: true });
  document.addEventListener("click", onClick, { capture: true, passive: true });
  document.addEventListener(BEFORE_PREPARATION_EVENT, onNavigate);

  const stopPages = onEveryPage(() => {
    send(encodePage(location.pathname));
    schedule();
    return forget;
  });

  return () => {
    stopPages();
    clearTimeout(timer);
    cancelAnimationFrame(frame);
    socket.removeEventListener("message", onMessage);
    socket.removeEventListener("open", onOpen);
    socket.removeEventListener("close", onClose);
    document.removeEventListener("visibilitychange", onVisibility);
    document.removeEventListener("pointermove", onPointerMove);
    window.removeEventListener("pointerout", onPointerOut);
    window.removeEventListener("scroll", schedule);
    document.removeEventListener("click", onClick, { capture: true });
    document.removeEventListener(BEFORE_PREPARATION_EVENT, onNavigate);
    socket.close();
    layer?.dispose();
    started = false;
  };
}
