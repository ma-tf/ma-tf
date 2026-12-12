import {
  parseClientFrame,
  type PeerEntry,
  type Position,
  RELAY_ROOM,
  type ServerFrame,
} from "@features/cursors/protocol";
import { pageOf } from "@lib/page-inventory";

export const SOCKETS_PER_IP = 4;
export const BUCKET_SIZE = 20;
// Covers 10 Hz moves plus page and gone frames, with room for a burst after a stall.
const BUCKET_REFILL_PER_SECOND = 15;
export const IP_HASH_HEADER = "x-cursor-ip-hash";

export type PeerState = {
  peer: string;
  hue: number;
  ip: string;
  page: string;
  position: Position | null;
  tokens: number;
  at: number;
};

type RelayConnection = {
  readonly state:
    | (Readonly<Omit<PeerState, "position">> & {
        readonly position: Readonly<Position> | null;
      })
    | null;
  setState(state: PeerState): unknown;
  send(text: string): void;
  close(code?: number, reason?: string): void;
};

type Opening = { page: string | null; ipHash: string | null; now: number };

const POLICY_VIOLATION = 1008;

export function isRoom(path: unknown): path is string {
  if (typeof path !== "string" || !path.startsWith("/")) return false;
  if (URL.parse(path, "https://m4t.tf")?.pathname !== path) return false;
  return pageOf(path) !== undefined;
}

export function originAllowed(origin: string | null, allowList: string): boolean {
  if (!origin) return false;
  return allowList
    .split(",")
    .map((rule) => rule.trim())
    .some((rule) =>
      rule.endsWith(":*")
        ? origin.startsWith(rule.slice(0, -1)) && /^\d+$/.test(origin.slice(rule.length - 1))
        : origin === rule,
    );
}

export function upgradeRefusal(
  { origin, room }: { origin: string | null; room: string },
  allowList: string,
): 403 | 404 | null {
  if (!originAllowed(origin, allowList)) return 403;
  return room === RELAY_ROOM ? null : 404;
}

export async function hashAddress(ip: string, salt: string): Promise<string> {
  const digest = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(`${salt}:${ip}`));
  return [...new Uint8Array(digest)]
    .slice(0, 16)
    .map((byte) => byte.toString(16).padStart(2, "0"))
    .join("");
}

function fanOut(from: RelayConnection, page: string, frame: ServerFrame, peers: RelayConnection[]) {
  const text = JSON.stringify(frame);
  const sender = from.state?.peer;
  for (const peer of peers) {
    if (peer.state && peer.state.peer !== sender && peer.state.page === page) peer.send(text);
  }
}

function sendSnapshot(connection: RelayConnection, peers: RelayConnection[]) {
  const state = connection.state;
  if (!state) return;
  const entries = peers.flatMap((peer): PeerEntry[] => {
    const other = peer.state;
    if (other?.page !== state.page || other.peer === state.peer || !other.position) return [];
    const { anchor, x, y } = other.position;
    return [[other.peer, other.hue, anchor, x, y]];
  });
  connection.send(JSON.stringify(["s", state.page, entries] satisfies ServerFrame));
}

export function openPeer(
  connection: RelayConnection,
  { page, ipHash, now }: Opening,
  peers: Iterable<RelayConnection>,
): void {
  if (!isRoom(page)) return connection.close(POLICY_VIOLATION, "unknown page");
  if (!ipHash) return connection.close(POLICY_VIOLATION, "no address");
  const all = [...peers];
  const sameAddress = all.filter((peer) => peer.state?.ip === ipHash).length;
  if (sameAddress >= SOCKETS_PER_IP) return connection.close(POLICY_VIOLATION, "too many sockets");

  const peer = crypto.randomUUID().replaceAll("-", "").slice(0, 8);
  connection.setState({
    peer,
    hue: Number.parseInt(peer.slice(0, 6), 16) % 360,
    ip: ipHash,
    page,
    position: null,
    tokens: BUCKET_SIZE,
    at: now,
  });
  sendSnapshot(connection, all);
}

export function receive(
  connection: RelayConnection,
  raw: unknown,
  now: number,
  peers: Iterable<RelayConnection>,
): void {
  const current = connection.state;
  if (!current) return;
  const refilled = current.tokens + ((now - current.at) / 1000) * BUCKET_REFILL_PER_SECOND;
  const tokens = Math.min(BUCKET_SIZE, refilled);
  const state: PeerState = { ...current, position: current.position, tokens, at: now };
  if (tokens < 1) {
    connection.setState(state);
    return;
  }
  state.tokens = tokens - 1;

  const frame = parseClientFrame(raw);
  const all = frame ? [...peers] : [];
  if (frame?.kind === "move") {
    state.position = frame.position;
    connection.setState(state);
    const { anchor, x, y } = frame.position;
    fanOut(connection, state.page, ["m", state.peer, state.hue, anchor, x, y], all);
    return;
  }
  if (frame?.kind === "gone") {
    state.position = null;
    fanOut(connection, state.page, ["l", state.peer], all);
  }
  if (frame?.kind === "page" && isRoom(frame.page)) {
    if (frame.page !== state.page) fanOut(connection, state.page, ["l", state.peer], all);
    connection.setState({ ...state, page: frame.page, position: null });
    sendSnapshot(connection, all);
    return;
  }
  connection.setState(state);
}

export function closePeer(connection: RelayConnection, peers: Iterable<RelayConnection>): void {
  const state = connection.state;
  if (state) fanOut(connection, state.page, ["l", state.peer], [...peers]);
}
