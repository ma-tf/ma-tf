export const MAX_FRAME_BYTES = 64;
export const MAX_ANCHOR = 999;
export const VIEWPORT_ANCHOR = -1;
export const GONE_FRAME = "g";
export const RELAY_PARTY = "cursor-room";
export const RELAY_ROOM = "site";

export type Position = { anchor: number; x: number; y: number };

type ClientFrame =
  | { kind: "page"; page: string }
  | { kind: "move"; position: Position }
  | { kind: "gone" };

export type PeerEntry = [id: string, anchor: number, x: number, y: number];

export type Passage = [kind: "deeper" | "back" | "sideways" | "pan", x: number, y: number];

export type ServerFrame =
  | ["s", string, PeerEntry[]]
  | ["m", ...PeerEntry]
  | ["l", string]
  | ["n", string, Passage]
  | ["a", string, Passage];

const encoder = new TextEncoder();

type PageAddress = Pick<Location, "protocol" | "host" | "hostname">;

const LOOPBACK = new Set(["localhost", "127.0.0.1", "[::1]"]);

export function relayUrl(dev: boolean, page?: PageAddress): string {
  if (!dev) return "wss://cursors.m4t.tf";
  // Behind a tunnel such as `tailscale serve`, the dev relay is mounted beside the page at /parties.
  if (page && !LOOPBACK.has(page.hostname)) {
    return `${page.protocol === "https:" ? "wss" : "ws"}://${page.host}`;
  }
  // wrangler dev listens on IPv4 only, so `localhost` tries ::1 first and burns a reconnect.
  return "ws://127.0.0.1:8799";
}

const clamp = (value: number, min: number, max: number) => Math.min(max, Math.max(min, value));

const round = (value: number) => Math.round(value * 1000) / 1000;

export function encodeMove({ anchor, x, y }: Position): string {
  return `m${anchor},${round(x)},${round(y)}`;
}

// A page frame is the bare path: the longest post path fills the 64-byte cap on its own.
export function encodePage(path: string): string {
  return path;
}

export function parseClientFrame(raw: unknown): ClientFrame | null {
  if (typeof raw !== "string" || raw === "") return null;
  if (encoder.encode(raw).length > MAX_FRAME_BYTES) return null;
  if (raw.startsWith("/")) return { kind: "page", page: raw };
  if (raw === GONE_FRAME) return { kind: "gone" };
  if (!raw.startsWith("m")) return null;

  const parts = raw.slice(1).split(",");
  if (parts.length !== 3 || parts.some((part) => part.trim() === "")) return null;
  const [anchor = NaN, x = NaN, y = NaN] = parts.map(Number);
  if (![anchor, x, y].every(Number.isFinite)) return null;
  return {
    kind: "move",
    position: {
      anchor: Math.trunc(clamp(anchor, VIEWPORT_ANCHOR, MAX_ANCHOR)),
      x: round(clamp(x, 0, 1)),
      y: round(clamp(y, 0, 1)),
    },
  };
}

const PASSAGE_KINDS = new Set(["deeper", "back", "sideways", "pan"]);

const isEntry = (value: unknown): value is PeerEntry =>
  Array.isArray(value) &&
  value.length === 4 &&
  typeof value[0] === "string" &&
  value.slice(1).every((item) => typeof item === "number");

function passageFrame(tag: "n" | "a", [id, passage, ...extra]: unknown[]): ServerFrame | null {
  const valid =
    typeof id === "string" &&
    extra.length === 0 &&
    Array.isArray(passage) &&
    passage.length === 3 &&
    PASSAGE_KINDS.has(passage[0]) &&
    passage.slice(1).every(Number.isFinite);
  if (!valid) return null;
  const route = passage as Passage;
  return tag === "n" ? ["n", id, route] : ["a", id, route];
}

const FRAME_READERS = new Map<unknown, (rest: unknown[]) => ServerFrame | null>([
  [
    "s",
    ([page, entries, ...extra]) =>
      typeof page === "string" && Array.isArray(entries) && extra.length === 0
        ? entries.every(isEntry)
          ? ["s", page, entries]
          : null
        : null,
  ],
  ["m", (rest) => (isEntry(rest) ? ["m", ...rest] : null)],
  ["l", (rest) => (rest.length === 1 && typeof rest[0] === "string" ? ["l", rest[0]] : null)],
  ["n", (rest) => passageFrame("n", rest)],
  ["a", (rest) => passageFrame("a", rest)],
]);

export function parseServerFrame(raw: unknown): ServerFrame | null {
  if (typeof raw !== "string") return null;
  let frame: unknown;
  try {
    frame = JSON.parse(raw);
  } catch {
    return null;
  }
  if (!Array.isArray(frame)) return null;
  const [tag, ...rest] = frame as unknown[];
  return FRAME_READERS.get(tag)?.(rest) ?? null;
}
