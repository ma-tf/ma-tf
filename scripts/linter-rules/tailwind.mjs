import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { MessageChannel, Worker, receiveMessageOnPort } from "node:worker_threads";

const WORKER = fileURLToPath(new URL("./tailwind-worker.mjs", import.meta.url));

let bridge;
let restarts = 0;

function stop() {
  bridge?.worker.terminate();
  bridge = undefined;
}

function transportFailed() {
  stop();
  if (restarts++ >= 1) bridge = false;
  return null;
}

function start() {
  if (bridge) return bridge;
  if (bridge === false) return null;
  try {
    const channel = new MessageChannel();
    const worker = new Worker(WORKER, {
      workerData: { port: channel.port2 },
      transferList: [channel.port2],
    });
    worker.on("error", () => {
      if (bridge && bridge.worker === worker) transportFailed();
    });
    worker.on("exit", () => {
      if (bridge && bridge.worker === worker) stop();
    });
    worker.unref();
    channel.port1.unref();
    bridge = { worker, port: channel.port1, nextId: 1, cold: true };
    return bridge;
  } catch {
    return transportFailed();
  }
}

function post(live, cssFile, candidates) {
  const id = live.nextId++;
  const shared = new SharedArrayBuffer(4);
  live.port.postMessage({ id, cssFile, candidates, shared });
  return { id, shared };
}

const prefetched = new Set();

function prefetch(cssFile) {
  if (!cssFile || prefetched.has(cssFile)) return;
  prefetched.add(cssFile);
  const live = start();
  if (!live) return;
  post(live, cssFile, []);
}

const verdicts = new Map();

function takeAnswer(port, id) {
  const received = receiveMessageOnPort(port);
  if (!received) return null;
  if (received.message.id === id) return received.message.answer;
  return takeAnswer(port, id);
}

function unknownClasses(cssFile, tokens) {
  if (bridge === false) return null;
  const memo = verdicts.get(cssFile) ?? new Map();
  verdicts.set(cssFile, memo);
  const unseen = tokens.filter((token) => !memo.has(token));
  if (unseen.length > 0) {
    const live = start();
    if (!live) return null;
    const { id, shared } = post(live, cssFile, unseen);
    const waited = Atomics.wait(new Int32Array(shared), 0, 0, live.cold ? 15000 : 5000);
    live.cold = false;
    const answer = waited === "timed-out" ? null : takeAnswer(live.port, id);
    if (answer === null) return transportFailed();
    restarts = 0;
    const unknown = new Set(answer);
    for (const token of unseen) memo.set(token, unknown.has(token));
  }
  return tokens.filter((token) => memo.get(token) === true);
}

const reported = new Map();

function reportedTokens(filename) {
  let seen = reported.get(filename);
  if (!seen) {
    seen = new Set();
    reported.set(filename, seen);
  }
  return seen;
}

const projectFiles = new Map();

function projectAt(dir) {
  if (projectFiles.has(dir)) return projectFiles.get(dir);
  const marker = path.join(dir, "components.json");
  const parent = path.dirname(dir);
  let found = null;
  if (fs.existsSync(marker)) {
    let tailwind;
    try {
      tailwind = JSON.parse(fs.readFileSync(marker, "utf-8"))?.tailwind;
    } catch {
      tailwind = undefined;
    }
    const declared = tailwind?.css ?? tailwind?.config;
    found = typeof declared === "string" && declared ? path.resolve(dir, declared) : null;
  } else if (parent !== dir) {
    found = projectAt(parent);
  }
  projectFiles.set(dir, found);
  return found;
}

function projectFor(filename) {
  return projectAt(path.dirname(path.resolve(filename)));
}

function templateStart(source) {
  const frontmatter = source.match(/^---[^\S\n]*\r?\n/);
  if (!frontmatter) return 0;
  const close = source.indexOf("\n---", frontmatter[0].length);
  if (close === -1) return 0;
  const after = source.indexOf("\n", close + 1);
  return after === -1 ? source.length : after + 1;
}

const clusterRoot = /^(group|peer)(\/|$)/;

function skipQuoted(source, index, quote) {
  for (let i = index; i < source.length; i++) {
    if (source[i] === "\\") {
      i++;
      continue;
    }
    if (source[i] === quote) return i + 1;
  }
  return source.length;
}

function skipComment(source, index) {
  if (source[index + 1] === "/") {
    const newline = source.indexOf("\n", index + 2);
    return newline === -1 ? source.length : newline + 1;
  }
  const close = source.indexOf("*/", index + 2);
  return close === -1 ? source.length : close + 2;
}

function maskedChars(source) {
  const chars = [...source];
  for (let i = 0; i < chars.length; i++) {
    if (chars[i] !== '"' && chars[i] !== "'" && chars[i] !== "`") continue;
    const next = skipQuoted(source, i + 1, chars[i]);
    for (let j = i; j < next; j++) chars[j] = " ";
    i = next - 1;
  }
  return chars;
}

function matchBrace(chars, start) {
  let depth = 0;
  for (let i = start; i < chars.length; i++) {
    if (chars[i] === "{") depth++;
    if (chars[i] !== "}") continue;
    depth--;
    if (depth === 0) return i;
  }
  return -1;
}

function staticTokensIn(text, base) {
  const results = [];
  const re = /\S+/g;
  let match;
  while ((match = re.exec(text))) {
    const token = match[0];
    if (clusterRoot.test(token) || /[{}$<>]/.test(token)) continue;
    results.push({ token, index: base + match.index });
  }
  return results;
}

function templateEnd(source, index) {
  for (let i = index + 1; i < source.length; i++) {
    if (source[i] === "\\") {
      i++;
      continue;
    }
    if (source[i] === "`") return i + 1;
    if (source[i] === "$" && source[i + 1] === "{") {
      const close = expressionEnd(source, i + 1);
      if (close === -1) return source.length;
      i = close;
    }
  }
  return source.length;
}

const segmentEnds = {
  '"': (source, index) => skipQuoted(source, index + 1, '"'),
  "'": (source, index) => skipQuoted(source, index + 1, "'"),
  "`": templateEnd,
  "/": (source, index) =>
    source[index + 1] === "/" || source[index + 1] === "*" ? skipComment(source, index) : index + 1,
};

function segmentEnd(source, index) {
  return segmentEnds[source[index]]?.(source, index) ?? index + 1;
}

function expressionEnd(source, index) {
  let depth = 1;
  for (let i = index + 1; i < source.length; i = segmentEnd(source, i)) {
    if (source[i] === "{") depth++;
    if (source[i] === "}") depth--;
    if (depth === 0) return i;
  }
  return -1;
}

function classAttributes(source) {
  const results = [];
  const re = /\b(class(?::list)?)\s*=\s*/g;
  let match;
  while ((match = re.exec(source))) {
    const cursor = match.index + match[0].length;
    const char = source[cursor];
    let kind = "expression";
    let close = -1;
    if (char === '"' || char === "'") {
      kind = "quoted";
      close = source.indexOf(char, cursor + 1);
    } else if (char === "{") {
      close = expressionEnd(source, cursor);
    }
    if (close === -1) continue;
    results.push({
      name: match[1],
      kind,
      value: source.slice(cursor + 1, close),
      start: cursor + 1,
      next: close + 1,
    });
    re.lastIndex = close + 1;
  }
  return results;
}

function classCandidates(source) {
  const results = [];
  for (const attribute of classAttributes(source)) {
    if (attribute.kind === "quoted") {
      results.push(...staticTokensIn(attribute.value, attribute.start));
      continue;
    }
    const re = /"((?:[^"\\]|\\.)*)"|'((?:[^'\\]|\\.)*)'|`((?:[^`\\]|\\.)*)`/g;
    let match;
    while ((match = re.exec(attribute.value))) {
      const value = match[1] ?? match[2] ?? match[3] ?? "";
      const at = match.index + (match[0].indexOf(value || match[0][0]) || 0);
      const offset = match[0][0] === value ? match.index : at;
      results.push(...staticTokensIn(value, attribute.start + offset));
    }
  }
  return results;
}

function contextFilename(context) {
  return context.filename ?? context.physicalFilename ?? "";
}

function readTemplate(filename) {
  try {
    return fs.readFileSync(path.resolve(filename), "utf-8");
  } catch {
    return null;
  }
}

const templates = new Map();

function templateCandidates(filename) {
  const resolved = path.resolve(filename);
  let stamp;
  try {
    const stats = fs.statSync(resolved);
    stamp = { mtimeMs: stats.mtimeMs, size: stats.size };
  } catch {
    return [];
  }
  const cached = templates.get(resolved);
  if (cached && cached.mtimeMs === stamp.mtimeMs && cached.size === stamp.size) {
    return cached.candidates;
  }
  const source = readTemplate(resolved);
  if (source === null) return [];
  const seen = new Set();
  const candidates = [];
  for (const candidate of classCandidates(source.slice(templateStart(source)))) {
    if (seen.has(candidate.token)) continue;
    seen.add(candidate.token);
    candidates.push(candidate);
  }
  templates.set(resolved, { mtimeMs: stamp.mtimeMs, size: stamp.size, candidates });
  return candidates;
}

function astroCss(filename) {
  if (!filename.endsWith(".astro")) return null;
  return projectFor(filename);
}

const noUnknownClasses = {
  meta: {
    type: "problem",
    docs: {
      description: "Disallow Tailwind utility classes in .astro markup that generate no CSS.",
    },
    messages: {
      unknownClass:
        '"{{className}}" is not a class this project\'s Tailwind knows, so no CSS is generated for it. Fix the spelling, or declare it with @utility in {{file}}.',
    },
  },
  createOnce(context) {
    prefetch(projectAt(process.cwd()));
    return {
      before() {
        prefetch(astroCss(contextFilename(context)));
      },
      Program(node) {
        const filename = contextFilename(context);
        const cssFile = astroCss(filename);
        if (!cssFile) return;
        prefetch(cssFile);
        const pending = templateCandidates(filename);
        if (pending.length === 0) return;
        const unknown = unknownClasses(
          cssFile,
          pending.map((candidate) => candidate.token),
        );
        if (!unknown) return;
        const bad = new Set(unknown);
        const seen = reportedTokens(filename);
        for (const candidate of pending) {
          if (!bad.has(candidate.token) || seen.has(candidate.token)) continue;
          seen.add(candidate.token);
          context.report({
            node,
            messageId: "unknownClass",
            data: {
              className: candidate.token,
              file: path.relative(context.cwd ?? process.cwd(), cssFile),
            },
          });
        }
      },
    };
  },
};

const SCRIPT_FILE = /\.(?:[cm]?[jt]sx?)$/;

const noMaxMd = {
  meta: {
    type: "problem",
    docs: {
      description: "Disallow max-md: variant classes in favour of mobile-first md: variants.",
    },
    messages: {
      maxMd:
        'Write mobile-first: use the base classes for the small-screen layout and layer "md:" variants over them, not "max-md:" (found {{variants}}). See docs/conventions.md.',
    },
  },
  createOnce(context) {
    return {
      Program(node) {
        const filename = contextFilename(context);
        const relative = path.relative(context.cwd ?? process.cwd(), path.resolve(filename));
        if (!relative.startsWith(`src${path.sep}`)) return;
        const text = SCRIPT_FILE.test(filename) ? context.sourceCode?.text : undefined;
        const source = typeof text === "string" ? text : readTemplate(filename);
        if (source === null) return;
        const found = source.match(/max-md:[^\s"'`]+/g);
        if (!found) return;
        context.report({
          node,
          messageId: "maxMd",
          data: { variants: [...new Set(found)].join(", ") },
        });
      },
    };
  },
};

export {
  classAttributes,
  classCandidates,
  maskedChars,
  matchBrace,
  projectAt,
  projectFor,
  reportedTokens,
  segmentEnd,
  skipComment,
  skipQuoted,
  templateCandidates,
  templateStart,
  unknownClasses,
};

export default {
  meta: { name: "tailwind" },
  rules: {
    "no-unknown-classes": noUnknownClasses,
    "no-max-md": noMaxMd,
  },
};
