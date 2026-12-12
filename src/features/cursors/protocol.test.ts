import {
  encodeMove,
  encodePage,
  GONE_FRAME,
  MAX_FRAME_BYTES,
  parseClientFrame,
  parseServerFrame,
  relayUrl,
  VIEWPORT_ANCHOR,
} from "@features/cursors/protocol";
import { readdirSync, readFileSync } from "node:fs";
import { describe, expect, it } from "vite-plus/test";

describe("parseClientFrame", () => {
  it("reads a move, a page and a gone frame", () => {
    expect(parseClientFrame("m3,0.25,0.5")).toEqual({
      kind: "move",
      position: { anchor: 3, x: 0.25, y: 0.5 },
    });
    expect(parseClientFrame("/blog")).toEqual({ kind: "page", page: "/blog" });
    expect(parseClientFrame(GONE_FRAME)).toEqual({ kind: "gone" });
  });

  it("rejects any frame over 64 bytes, counting bytes rather than characters", () => {
    const fits = `/${"a".repeat(MAX_FRAME_BYTES - 1)}`;
    expect(parseClientFrame(fits)).toEqual({ kind: "page", page: fits });
    expect(parseClientFrame(`${fits}a`)).toBeNull();
    expect(parseClientFrame(`/${"é".repeat(32)}`)).toBeNull();
  });

  it("clamps fractions to [0, 1] and the anchor index to its range", () => {
    expect(parseClientFrame("m5000,-2,7")).toEqual({
      kind: "move",
      position: { anchor: 999, x: 0, y: 1 },
    });
    expect(parseClientFrame("m-40,0.5,0.5")).toEqual({
      kind: "move",
      position: { anchor: VIEWPORT_ANCHOR, x: 0.5, y: 0.5 },
    });
    expect(parseClientFrame("m2.9,0.123456,1e-9")).toEqual({
      kind: "move",
      position: { anchor: 2, x: 0.123, y: 0 },
    });
  });

  it("rejects frames that do not parse to finite numbers or a known kind", () => {
    for (const raw of ["m1,2", "m1,2,3,4", "mNaN,0,0", "m1,Infinity,0", "m,,", "gx", "x", ""]) {
      expect(parseClientFrame(raw)).toBeNull();
    }
    expect(parseClientFrame(new ArrayBuffer(4))).toBeNull();
  });
});

describe("encoding", () => {
  it("round-trips a move with three decimals", () => {
    const frame = encodeMove({ anchor: 7, x: 0.123456, y: 0.98765 });
    expect(frame).toBe("m7,0.123,0.988");
    expect(parseClientFrame(frame)).toEqual({
      kind: "move",
      position: { anchor: 7, x: 0.123, y: 0.988 },
    });
  });

  it("fits every published post's page frame inside the cap", () => {
    const blog = "src/content/blog";
    const slugs = readdirSync(blog).flatMap((file) => {
      const match = /^slug:\s*"?([^"\n]+)"?$/m.exec(readFileSync(`${blog}/${file}`, "utf8"));
      return match?.[1] ? [match[1]] : [];
    });
    expect(slugs.length).toBeGreaterThan(0);
    for (const slug of slugs) {
      expect(parseClientFrame(encodePage(`/posts/${slug}`))).not.toBeNull();
    }
  });
});

describe("parseServerFrame", () => {
  it("reads a snapshot, a move, a leave, a departure and an arrival", () => {
    expect(parseServerFrame('["s","/",[["a1",2,0.5,0.5]]]')).toEqual([
      "s",
      "/",
      [["a1", 2, 0.5, 0.5]],
    ]);
    expect(parseServerFrame('["m","a1",-1,0.1,0.2]')).toEqual(["m", "a1", -1, 0.1, 0.2]);
    expect(parseServerFrame('["l","a1"]')).toEqual(["l", "a1"]);
    expect(parseServerFrame('["n","a1",["deeper",0,0.243]]')).toEqual([
      "n",
      "a1",
      ["deeper", 0, 0.243],
    ]);
    expect(parseServerFrame('["a","a1",["pan",-0.866,0.5]]')).toEqual([
      "a",
      "a1",
      ["pan", -0.866, 0.5],
    ]);
  });

  it("ignores anything else", () => {
    for (const raw of [
      "",
      "{",
      '{"m":1}',
      '["m","a1",40]',
      '["m","a1",40,-1,0.1,0.2]',
      '["x"]',
      '["l",4]',
      '["n"]',
      '["n","a1"]',
      '["n","a1","a2"]',
      '["a","a1",["sideways",1]]',
      '["a","a1",["up",1,0]]',
      '["n","a1",["back","0",0]]',
    ]) {
      expect(parseServerFrame(raw)).toBeNull();
    }
  });
});

describe("relayUrl", () => {
  it("points dev at 127.0.0.1, not localhost, and production at the cursors subdomain", () => {
    expect(relayUrl(true)).toBe("ws://127.0.0.1:8799");
    expect(relayUrl(false)).toBe("wss://cursors.m4t.tf");
  });
});
