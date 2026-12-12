import { createHash } from "node:crypto";
import { readdir, readFile } from "node:fs/promises";
import { basename, join, relative, resolve, sep } from "node:path";
import { setTimeout as sleep } from "node:timers/promises";
import { fileURLToPath } from "node:url";

import { argvIfRunDirectly, formatHelp, parseArgs, readValue } from "@/scripts/argv.mts";

export type LocalFile = { path: string; size: number; sha1: string };

export type RemoteEntry = {
  path: string;
  is_directory: boolean;
  size?: number;
  sha1_hash?: string;
  updated_at?: string;
};

export type Plan = {
  uploads: LocalFile[];
  deletes: string[];
  unchanged: number;
};

type ApiResponse = {
  result?: string;
  error_type?: string;
  message?: string;
  files?: RemoteEntry[];
};

export type BatchLimits = { maxFiles: number; maxBytes: number };

const API = "https://neocities.org/api";
const root = fileURLToPath(new URL("../", import.meta.url));

export const UPDATE_INTERVAL_MS = 10 * 60 * 1000;
// One request with ~180 files got HTTP 500 on 2026-12-12; batches of 45 succeeded.
export const BATCH_LIMITS: BatchLimits = { maxFiles: 40, maxBytes: 20 * 1024 * 1024 };
const BATCH_PAUSE_MS = 5000;

export const FORBIDDEN_FILES = new Set(["_headers", "_redirects"]);

export const ALLOWED_EXTENSIONS = new Set(
  [
    "apng asc atom avif bin cjs css csv dae eot epub geojson gif glb glsl gltf gpg htm html ico",
    "jpeg jpg js json jxl key kml knowl less manifest map markdown md mf mid midi mjs mtl obj",
    "opml osdx otf pdf pgp pls png py rdf resolvehandle rss sass scss sf2 svg text toml ts tsv",
    "ttf txt webapp webmanifest webp woff woff2 xcf xml xsl xslt yaml yml",
  ]
    .join(" ")
    .split(" "),
);

const OPTIONS = [
  { name: "--dry-run", description: "Print the plan without writing to Neocities" },
  {
    name: "--wait",
    description: "Wait out the 10-minute update interval instead of failing",
  },
  {
    name: "--dir",
    placeholder: "<path>",
    description: "Directory to deploy (default dist-neocities)",
  },
];

const HELP = formatHelp(
  "NEOCITIES_API_KEY=... node --import ./scripts/alias-loader.mjs scripts/deploy-neocities.mts [--dry-run] [--wait] [--dir=<path>]",
  OPTIONS,
);

export function findRejectedPaths(paths: readonly string[]): string[] {
  return paths.filter((path) => {
    const name = basename(path);
    const dot = name.lastIndexOf(".");
    const extension = dot > 0 ? name.slice(dot + 1).toLowerCase() : "";

    return FORBIDDEN_FILES.has(name) || !ALLOWED_EXTENSIONS.has(extension) || path.includes("..");
  });
}

function ancestors(path: string): string[] {
  const parts = path.split("/").slice(0, -1);

  return parts.map((_, index) => parts.slice(0, index + 1).join("/"));
}

export function planDeploy(local: readonly LocalFile[], remote: readonly RemoteEntry[]): Plan {
  const localFiles = new Set(local.map((file) => file.path));
  const localDirs = new Set(local.flatMap((file) => ancestors(file.path)));
  const remoteHashes = new Map(
    remote.filter((entry) => !entry.is_directory).map((entry) => [entry.path, entry.sha1_hash]),
  );
  const staleDirs = new Set(
    remote
      .filter((entry) => entry.is_directory && !localDirs.has(entry.path))
      .map((entry) => entry.path),
  );

  const uploads = local.filter((file) => remoteHashes.get(file.path) !== file.sha1);
  const deletes = remote
    .filter((entry) => !localFiles.has(entry.path) && !localDirs.has(entry.path))
    .filter((entry) => !ancestors(entry.path).some((dir) => staleDirs.has(dir)))
    .map((entry) => entry.path)
    .sort();

  return { uploads, deletes, unchanged: local.length - uploads.length };
}

export function batchUploads(
  files: readonly LocalFile[],
  limits: BatchLimits = BATCH_LIMITS,
): LocalFile[][] {
  const batches: LocalFile[][] = [];
  let current: LocalFile[] = [];
  let bytes = 0;

  for (const file of files) {
    if (
      current.length > 0 &&
      (current.length >= limits.maxFiles || bytes + file.size > limits.maxBytes)
    ) {
      batches.push(current);
      current = [];
      bytes = 0;
    }
    current.push(file);
    bytes += file.size;
  }
  if (current.length > 0) batches.push(current);

  return batches;
}

export function msUntilUpdateAllowed(remote: readonly RemoteEntry[], now: number): number {
  const latest = Math.max(
    0,
    ...remote.map((entry) => Date.parse(entry.updated_at ?? "")).filter(Number.isFinite),
  );

  return Math.max(0, latest + UPDATE_INTERVAL_MS - now);
}

export function formatBytes(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KiB`;

  return `${(bytes / 1024 / 1024).toFixed(1)} MiB`;
}

export function formatPlan(plan: Plan, batches: readonly LocalFile[][]): string {
  const total = plan.uploads.reduce((sum, file) => sum + file.size, 0);

  return [
    `upload ${plan.uploads.length} file(s), ${formatBytes(total)}, in ${batches.length} request(s)`,
    ...plan.uploads.map((file) => `  + ${file.path} (${formatBytes(file.size)})`),
    `delete ${plan.deletes.length} path(s)`,
    ...plan.deletes.map((path) => `  - ${path}`),
    `unchanged ${plan.unchanged} file(s)`,
  ].join("\n");
}

async function callApi(
  key: string,
  endpoint: string,
  body: FormData | URLSearchParams | null = null,
): Promise<ApiResponse> {
  const response = await fetch(`${API}/${endpoint}`, {
    method: body ? "POST" : "GET",
    headers: { Authorization: `Bearer ${key}` },
    body,
  });
  const json = (await response.json().catch(() => ({}))) as ApiResponse;

  if (!response.ok || json.result !== "success") {
    const hint = response.status === 403 ? " (is NEOCITIES_API_KEY valid?)" : "";
    throw new Error(
      `Neocities /api/${endpoint} failed with HTTP ${response.status}${hint}: ` +
        `${json.error_type ?? "unknown"}: ${json.message ?? ""}`,
    );
  }

  return json;
}

async function listRemote(key: string): Promise<RemoteEntry[]> {
  const json = await callApi(key, "list");

  return json.files ?? [];
}

const argv = argvIfRunDirectly(import.meta.url, HELP);
if (argv) {
  const args = parseArgs(argv, OPTIONS, HELP);
  const dryRun = args.flags.has("--dry-run");
  const dir = resolve(root, readValue(args, "--dir") ?? "dist-neocities");
  const key = process.env.NEOCITIES_API_KEY?.trim() ?? "";

  const entries = await readdir(dir, { recursive: true, withFileTypes: true });
  const local: LocalFile[] = await Promise.all(
    entries
      .filter((entry) => entry.isFile())
      .map(async (entry) => {
        const absolute = join(entry.parentPath, entry.name);
        const body = await readFile(absolute);

        return {
          path: relative(dir, absolute).split(sep).join("/"),
          size: body.byteLength,
          sha1: createHash("sha1").update(body).digest("hex"),
        };
      }),
  );
  local.sort((a, b) => a.path.localeCompare(b.path));

  if (!local.some((file) => file.path === "index.html"))
    throw new Error(`${dir} has no index.html; build it with vp run build:neocities`);

  const rejected = findRejectedPaths(local.map((file) => file.path));
  if (rejected.length > 0)
    throw new Error(
      `Neocities would refuse these files (forbidden name or type not on the free list):\n` +
        rejected.map((path) => `  ${path}`).join("\n"),
    );

  if (!key && !dryRun) throw new Error("NEOCITIES_API_KEY is not set");
  if (!key)
    console.log("NEOCITIES_API_KEY is not set: planning against an empty site, not a real diff.");

  let remote = key ? await listRemote(key) : [];
  let plan = planDeploy(local, remote);
  const hasWork = plan.uploads.length > 0 || plan.deletes.length > 0;
  const waitMs = hasWork ? msUntilUpdateAllowed(remote, Date.now()) : 0;

  if (waitMs > 0 && !dryRun) {
    const minutes = Math.ceil(waitMs / 60_000);
    if (!args.flags.has("--wait"))
      throw new Error(`Neocities was updated under 10 minutes ago; retry in ${minutes} min`);
    console.log(`Neocities was updated recently; waiting ${minutes} min before deploying.`);
    await sleep(waitMs);
    remote = await listRemote(key);
    plan = planDeploy(local, remote);
  }

  const batches = batchUploads(plan.uploads);
  console.log(formatPlan(plan, batches));

  if (dryRun) {
    if (waitMs > 0) console.log("A real deploy would wait for the 10-minute update interval.");
    console.log("Dry run: nothing written.");
  } else if (plan.uploads.length === 0 && plan.deletes.length === 0) {
    console.log("Neocities is up to date.");
  } else {
    for (const [index, batch] of batches.entries()) {
      if (index > 0) await sleep(BATCH_PAUSE_MS);
      const form = new FormData();
      for (const file of batch)
        form.append(
          file.path,
          new Blob([await readFile(join(dir, file.path))]),
          basename(file.path),
        );
      await callApi(key, "upload", form);
      console.log(`uploaded request ${index + 1}/${batches.length} (${batch.length} file(s))`);
    }

    if (plan.deletes.length > 0) {
      if (batches.length > 0) await sleep(BATCH_PAUSE_MS);
      const form = new URLSearchParams(plan.deletes.map((path) => ["filenames[]", path]));
      await callApi(key, "delete", form);
      console.log(`deleted ${plan.deletes.length} path(s)`);
    }
  }
}
