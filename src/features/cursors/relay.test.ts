import {
  BUCKET_SIZE,
  closePeer,
  hashAddress,
  isRoom,
  openPeer,
  originAllowed,
  type PeerState,
  receive,
  SOCKETS_PER_IP,
  upgradeRefusal,
} from "@features/cursors/relay";
import { describe, expect, it, vi } from "vite-plus/test";

type Fake = ReturnType<typeof fakeConnection>;

function fakeConnection() {
  let state: PeerState | null = null;
  const sent: unknown[] = [];
  return {
    get state() {
      return state;
    },
    setState(next: PeerState) {
      state = next;
      return next;
    },
    send(text: string) {
      sent.push(JSON.parse(text));
    },
    close: vi.fn(),
    sent,
  };
}

function room() {
  const peers: Fake[] = [];
  const join = (page: string, ip = "ip-a", now = 0) => {
    const connection = fakeConnection();
    peers.push(connection);
    openPeer(connection, { page, ipHash: ip, now }, peers);
    return connection;
  };
  return { peers, join };
}

const idOf = (connection: Fake) => connection.state?.peer ?? "";

describe("rooms", () => {
  it("accepts only paths in the page inventory", () => {
    for (const path of ["/", "/about", "/blog", "/blog/design", "/posts/hello", "/privacy"]) {
      expect(isRoom(path)).toBe(true);
    }
    for (const path of [
      "",
      "blog",
      "/nowhere",
      "/404",
      "/blogger",
      "/posts",
      "/blog?x=1",
      "/a#b",
    ]) {
      expect(isRoom(path)).toBe(false);
    }
    expect(isRoom(undefined)).toBe(false);
  });

  it("closes a socket that opens on a page outside the inventory", () => {
    const { join } = room();
    const stranger = join("/nowhere");
    expect(stranger.close).toHaveBeenCalledWith(1008, expect.any(String));
    expect(stranger.state).toBeNull();
  });

  it("ignores a page frame for a path outside the inventory", () => {
    const { join } = room();
    const reader = join("/blog");
    receive(reader, "/nowhere", 0, [reader]);
    expect(reader.state?.page).toBe("/blog");
  });
});

describe("per-page fan-out", () => {
  it("sends a position only to the other sockets on the same page", () => {
    const { peers, join } = room();
    const sender = join("/blog");
    const neighbour = join("/blog");
    const elsewhere = join("/about");
    for (const peer of peers) peer.sent.length = 0;

    receive(sender, "m2,0.5,0.25", 0, peers);

    expect(neighbour.sent).toEqual([["m", idOf(sender), 2, 0.5, 0.25]]);
    expect(sender.sent).toEqual([]);
    expect(elsewhere.sent).toEqual([]);
  });

  it("sends a joining socket a snapshot of the positions already on its page", () => {
    const { peers, join } = room();
    const first = join("/blog");
    receive(first, "m1,0.1,0.2", 0, peers);
    join("/about");

    const late = join("/blog");

    expect(late.sent).toEqual([["s", "/blog", [[idOf(first), 1, 0.1, 0.2]]]]);
  });

  it("leaves the old room on a page change and snapshots the new one", () => {
    const { peers, join } = room();
    const mover = join("/blog");
    receive(mover, "m1,0.1,0.2", 0, peers);
    const oldNeighbour = join("/blog");
    const newNeighbour = join("/about");
    for (const peer of peers) peer.sent.length = 0;

    receive(mover, "/about", 0, peers);
    receive(mover, "m0,0.3,0.3", 0, peers);

    expect(oldNeighbour.sent).toEqual([["l", idOf(mover)]]);
    expect(mover.sent).toEqual([["s", "/about", []]]);
    expect(newNeighbour.sent).toEqual([["m", idOf(mover), 0, 0.3, 0.3]]);
  });

  it("tells the page when a socket's pointer leaves or the socket closes", () => {
    const { peers, join } = room();
    const reader = join("/blog");
    const neighbour = join("/blog");
    neighbour.sent.length = 0;

    receive(reader, "g", 0, peers);
    closePeer(reader, peers);

    expect(neighbour.sent).toEqual([
      ["l", idOf(reader)],
      ["l", idOf(reader)],
    ]);
  });
});

describe("clamping", () => {
  it("rebroadcasts only the server-built tuple of clamped numbers", () => {
    const { peers, join } = room();
    const sender = join("/blog");
    const neighbour = join("/blog");
    neighbour.sent.length = 0;

    receive(sender, "m12000,-3,4.5", 0, peers);

    expect(neighbour.sent).toEqual([["m", idOf(sender), 999, 0, 1]]);
  });

  it("drops a frame over 64 bytes without fanning anything out", () => {
    const { peers, join } = room();
    const sender = join("/blog");
    const neighbour = join("/blog");
    neighbour.sent.length = 0;

    receive(sender, `m1,0.5,0.5${" ".repeat(60)}`, 0, peers);
    receive(sender, new ArrayBuffer(8), 0, peers);

    expect(neighbour.sent).toEqual([]);
  });

  it("gives each socket a server-made id, whatever the client asked for", () => {
    const { join } = room();
    const first = join("/blog");
    const second = join("/blog");
    expect(idOf(first)).toMatch(/^[0-9a-f]{8}$/);
    expect(idOf(first)).not.toBe(idOf(second));
  });
});

describe("caps", () => {
  it("closes a socket past the cap for its IP hash, leaving other addresses alone", () => {
    const { join } = room();
    const admitted = Array.from({ length: SOCKETS_PER_IP }, () => join("/blog", "ip-a"));
    const excess = join("/blog", "ip-a");
    const other = join("/blog", "ip-b");

    for (const socket of admitted) expect(socket.close).not.toHaveBeenCalled();
    expect(excess.close).toHaveBeenCalledWith(1008, expect.any(String));
    expect(other.close).not.toHaveBeenCalled();
  });

  it("closes a socket that arrives without an IP hash", () => {
    const connection = fakeConnection();
    openPeer(connection, { page: "/blog", ipHash: null, now: 0 }, [connection]);
    expect(connection.close).toHaveBeenCalledWith(1008, expect.any(String));
  });

  it("drops a socket's messages once its bucket is empty, then refills it over time", () => {
    const { peers, join } = room();
    const sender = join("/blog");
    const neighbour = join("/blog");
    neighbour.sent.length = 0;

    for (let index = 0; index < BUCKET_SIZE + 5; index++) receive(sender, "m1,0.5,0.5", 0, peers);
    expect(neighbour.sent).toHaveLength(BUCKET_SIZE);

    receive(sender, "m1,0.5,0.5", 1000, peers);
    expect(neighbour.sent).toHaveLength(BUCKET_SIZE + 1);
  });

  it("charges oversized and malformed frames to the bucket too", () => {
    const { peers, join } = room();
    const sender = join("/blog");
    const neighbour = join("/blog");
    neighbour.sent.length = 0;

    for (let index = 0; index < BUCKET_SIZE; index++) receive(sender, "x".repeat(100), 0, peers);
    receive(sender, "m1,0.5,0.5", 0, peers);

    expect(neighbour.sent).toEqual([]);
  });
});

describe("upgrades", () => {
  const allowList = "https://m4t.tf, http://127.0.0.1:*";

  it("allows only origins on the allow-list", () => {
    expect(originAllowed("https://m4t.tf", allowList)).toBe(true);
    expect(originAllowed("http://127.0.0.1:4321", allowList)).toBe(true);
    for (const origin of [
      null,
      "",
      "https://evil.example",
      "https://m4t.tf.evil.example",
      "http://m4t.tf",
      "http://127.0.0.1",
      "http://127.0.0.1:4321.evil.example",
      "http://localhost:4321",
    ]) {
      expect(originAllowed(origin, allowList)).toBe(false);
    }
  });

  it("allows each of several exact origins, with or without spaces", () => {
    for (const list of [
      "https://m4t.tf,https://ma-tf.neocities.org",
      "https://m4t.tf , https://ma-tf.neocities.org",
    ]) {
      expect(originAllowed("https://m4t.tf", list)).toBe(true);
      expect(originAllowed("https://ma-tf.neocities.org", list)).toBe(true);
      expect(originAllowed("https://neocities.org", list)).toBe(false);
      expect(originAllowed("https://ma-tf.neocities.org.evil.example", list)).toBe(false);
    }
  });

  it("refuses a foreign origin and any room but the one site room", () => {
    expect(upgradeRefusal({ origin: "https://m4t.tf", room: "site" }, allowList)).toBeNull();
    expect(upgradeRefusal({ origin: "https://evil.example", room: "site" }, allowList)).toBe(403);
    expect(upgradeRefusal({ origin: "https://m4t.tf", room: "other" }, allowList)).toBe(404);
  });

  it("hashes an address with the salt, irreversibly and stably", async () => {
    const hash = await hashAddress("203.0.113.7", "salt");
    expect(hash).toMatch(/^[0-9a-f]{32}$/);
    expect(hash).not.toContain("203");
    expect(await hashAddress("203.0.113.7", "salt")).toBe(hash);
    expect(await hashAddress("203.0.113.7", "pepper")).not.toBe(hash);
  });
});
