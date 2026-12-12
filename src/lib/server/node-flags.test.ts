import { flagAtSetup, flagIn } from "@lib/server/node-flags";
import { mkdtemp, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { pathToFileURL } from "node:url";
import { afterEach, beforeEach, describe, expect, it, vi } from "vite-plus/test";

let root: string;

beforeEach(async () => {
  root = await mkdtemp(join(tmpdir(), "node-flags-"));
  vi.stubEnv("PUBLIC_EXAMPLE_FLAG", undefined);
});

afterEach(async () => {
  vi.unstubAllEnvs();
  await rm(root, { recursive: true, force: true });
});

const setup = (command: "dev" | "build") =>
  ({ command, config: { root: pathToFileURL(`${root}/`) } }) as Parameters<typeof flagAtSetup>[1];

describe("flagIn", () => {
  it("is on only when the value is exactly true", () => {
    for (const [value, on] of [
      ["true", true],
      ["TRUE", false],
      ["1", false],
      ["", false],
    ] as const) {
      vi.stubEnv("PUBLIC_EXAMPLE_FLAG", value);
      expect(flagIn("PUBLIC_EXAMPLE_FLAG", "production", root)).toBe(on);
    }
  });

  it("is off when the flag is unset", () => {
    expect(flagIn("PUBLIC_EXAMPLE_FLAG", "production", root)).toBe(false);
  });

  it("reads the env file for the mode it is given", async () => {
    await writeFile(join(root, ".env.development"), "PUBLIC_EXAMPLE_FLAG=true\n");

    expect(flagIn("PUBLIC_EXAMPLE_FLAG", "development", root)).toBe(true);
    expect(flagIn("PUBLIC_EXAMPLE_FLAG", "production", root)).toBe(false);
  });
});

describe("flagAtSetup", () => {
  it("reads the development env for astro dev and the production env otherwise", async () => {
    await writeFile(join(root, ".env.development"), "PUBLIC_EXAMPLE_FLAG=true\n");

    expect(flagAtSetup("PUBLIC_EXAMPLE_FLAG", setup("dev"))).toBe(true);
    expect(flagAtSetup("PUBLIC_EXAMPLE_FLAG", setup("build"))).toBe(false);
  });
});
