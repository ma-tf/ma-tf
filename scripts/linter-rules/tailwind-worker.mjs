import fs from "node:fs";
import { createRequire } from "node:module";
import path from "node:path";
import { pathToFileURL } from "node:url";
import { workerData } from "node:worker_threads";

function existingFile(candidate) {
  if (!candidate) return null;
  try {
    return fs.statSync(candidate).isFile() ? candidate : null;
  } catch {
    return null;
  }
}

function stylesheetAt(dir, name) {
  const base = path.join(dir, name);
  return (
    existingFile(base) ?? existingFile(`${base}.css`) ?? existingFile(path.join(base, "index.css"))
  );
}

function isRecord(value) {
  return typeof value === "object" && value !== null;
}

function styleTarget(entry) {
  if (typeof entry === "string") return entry;
  if (!isRecord(entry)) return null;
  for (const key of ["style", "default"]) {
    const target = styleTarget(entry[key]);
    if (target) return target;
  }
  return null;
}

function exportedStyle(exports, subpath) {
  if (!isRecord(exports)) return null;
  const exact = styleTarget(exports[`./${subpath}`]);
  if (exact) return exact;
  const wildcards = Object.keys(exports)
    .filter((key) => key.startsWith("./") && key.includes("*"))
    .sort((a, b) => b.length - a.length);
  for (const key of wildcards) {
    const star = key.indexOf("*");
    const prefix = key.slice(2, star);
    const suffix = key.slice(star + 1);
    if (subpath.length < prefix.length + suffix.length) continue;
    if (!subpath.startsWith(prefix) || !subpath.endsWith(suffix)) continue;
    const pattern = styleTarget(exports[key]);
    if (pattern)
      return pattern.replace("*", subpath.slice(prefix.length, subpath.length - suffix.length));
  }
  return null;
}

function packageDirectory(dir, name, depth = 0) {
  const candidate = path.join(dir, "node_modules", name);
  if (existingFile(path.join(candidate, "package.json"))) return candidate;
  const parent = path.dirname(dir);
  if (parent === dir || depth >= 31) return null;
  return packageDirectory(parent, name, depth + 1);
}

function resolveStylesheet(from, id) {
  if (id === "tailwindcss") return resolveStylesheet(from, "tailwindcss/index.css");
  if (id.startsWith(".") || path.isAbsolute(id)) {
    return stylesheetAt(path.dirname(path.resolve(from, id)), path.basename(id));
  }
  const match = id.match(/^(@[^/]+\/[^/]+|[^/]+)(?:\/(.*))?$/);
  const pkgDir = match && packageDirectory(from, match[1]);
  if (!pkgDir) return null;
  let pkg;
  try {
    pkg = JSON.parse(fs.readFileSync(path.join(pkgDir, "package.json"), "utf-8"));
  } catch {
    pkg = {};
  }
  const subpath = match[2];
  if (subpath) {
    const exported = exportedStyle(pkg.exports, subpath);
    if (exported) return existingFile(path.join(pkgDir, exported));
    return stylesheetAt(path.dirname(path.join(pkgDir, subpath)), path.basename(subpath));
  }
  const rootExport = styleTarget(
    isRecord(pkg.exports) ? (pkg.exports["."] ?? pkg.exports) : pkg.exports,
  );
  for (const entry of [rootExport, pkg.style, pkg.main]) {
    const file = typeof entry === "string" && existingFile(path.join(pkgDir, entry));
    if (file) return file;
  }
  return stylesheetAt(pkgDir, "index");
}

const systems = new Map();

const port = workerData?.port;

port?.on("message", async (message) => {
  const { id, cssFile, candidates, shared } = message;
  let answer = null;
  try {
    const resolved = path.resolve(cssFile);
    const cached = systems.get(resolved);
    const pending =
      cached ??
      (async () => {
        const require = createRequire(path.join(path.dirname(resolved), "noop.js"));
        const twPath = require.resolve("tailwindcss");
        const twMod = await import(pathToFileURL(twPath).href);
        const tw = twMod.__unstable__loadDesignSystem ? twMod : twMod.default;
        const css = fs.readFileSync(resolved, "utf-8");
        return tw.__unstable__loadDesignSystem(css, {
          base: path.dirname(resolved),
          async loadStylesheet(importId, from) {
            const found = resolveStylesheet(from, importId);
            if (!found) throw new Error(`@import "${importId}" unresolved from ${from}`);
            return {
              base: path.dirname(found),
              content: fs.readFileSync(found, "utf-8"),
            };
          },
        });
      })();
    if (!cached) systems.set(resolved, pending);
    let ds;
    try {
      ds = await pending;
    } catch (error) {
      if (!cached) systems.delete(resolved);
      throw error;
    }
    const css = ds.candidatesToCss(candidates);
    answer = candidates.filter((_, index) => css[index] === null);
  } catch {
    answer = null;
  }
  port.postMessage({ id, answer });
  const flag = new Int32Array(shared);
  Atomics.store(flag, 0, 1);
  Atomics.notify(flag, 0);
});

export { exportedStyle, resolveStylesheet };
