import { positionAt } from "@features/cursors/anchors";
import { createCursorLayer } from "@features/cursors/cursor-layer";
import {
  encodeMove,
  encodePage,
  GONE_FRAME,
  parseServerFrame,
  RELAY_PARTY,
  RELAY_ROOM,
  relayUrl,
} from "@features/cursors/protocol";
import { REDUCED_MOTION_QUERY } from "@lib/client/reduced-motion";
import { onEveryPage } from "@lib/page-lifecycle";
import PartySocket from "partysocket";

const SEND_INTERVAL_MS = 100;
const NO_HOVER_QUERY = "(hover: none), (pointer: coarse)";
const POLICY_VIOLATION = 1008;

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
    url: relayUrl(import.meta.env.DEV),
    page: () => location.pathname,
    startClosed: document.visibilityState === "hidden",
  });

  let ready = false;
  let pointer: { x: number; y: number } | null = null;
  let dirty = false;
  let lastSent = -Infinity;
  let timer: ReturnType<typeof setTimeout> | undefined;

  const send = (text: string) => {
    if (socket.readyState === WebSocket.OPEN) socket.send(text);
  };

  const flush = () => {
    timer = undefined;
    if (!pointer || !dirty) return;
    dirty = false;
    lastSent = Date.now();
    send(encodeMove(positionAt(pointer.x, pointer.y)));
  };

  const schedule = () => {
    if (!pointer) return;
    dirty = true;
    if (timer !== undefined) return;
    const wait = lastSent + SEND_INTERVAL_MS - Date.now();
    if (wait <= 0) flush();
    else timer = setTimeout(flush, wait);
  };

  const forget = () => {
    ready = false;
    layer?.clear();
  };

  const onMessage = (event: Event) => {
    const frame = parseServerFrame((event as MessageEvent).data);
    if (!frame || !layer) return;
    if (frame[0] === "l") return layer.remove(frame[1]);
    if (frame[0] === "m") {
      const [, id, hue, anchor, x, y] = frame;
      if (ready) layer.show(id, hue, { anchor, x, y });
      return;
    }
    if (frame[1] !== location.pathname) return send(encodePage(location.pathname));
    forget();
    ready = true;
    for (const [id, hue, anchor, x, y] of frame[2]) layer.show(id, hue, { anchor, x, y });
  };

  const onOpen = () => {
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

  const onPointerOut = (event: PointerEvent) => {
    if (event.relatedTarget) return;
    pointer = null;
    send(GONE_FRAME);
  };

  socket.addEventListener("message", onMessage);
  socket.addEventListener("open", onOpen);
  socket.addEventListener("close", onClose);
  document.addEventListener("visibilitychange", onVisibility);
  document.addEventListener("pointermove", onPointerMove, { passive: true });
  window.addEventListener("pointerout", onPointerOut);
  window.addEventListener("scroll", schedule, { passive: true });

  const stopPages = onEveryPage(() => {
    send(encodePage(location.pathname));
    schedule();
    return forget;
  });

  return () => {
    stopPages();
    clearTimeout(timer);
    socket.removeEventListener("message", onMessage);
    socket.removeEventListener("open", onOpen);
    socket.removeEventListener("close", onClose);
    document.removeEventListener("visibilitychange", onVisibility);
    document.removeEventListener("pointermove", onPointerMove);
    window.removeEventListener("pointerout", onPointerOut);
    window.removeEventListener("scroll", schedule);
    socket.close();
    layer?.dispose();
    started = false;
  };
}
