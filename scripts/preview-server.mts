import type { IncomingHttpHeaders } from "node:http";
import type { Readable } from "node:stream";

import { readFile, stat } from "node:fs/promises";
import { createServer } from "node:http";
import { extname, join, normalize, sep } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

import {
  formatHelp,
  parseArgs,
  parseNumericFlag,
  printHelpAndExit,
  readValue,
} from "@/scripts/argv.mts";

const root = fileURLToPath(new URL("../", import.meta.url));
const distDir = join(root, "dist");
const serverEntry = join(root, ".netlify", "build", "entry.mjs");

const OPTIONS = [
  { name: "--port", placeholder: "<port>", description: "Port to listen on (default 4321)" },
  { name: "--host", placeholder: "<host>", description: "Host to listen on (default 127.0.0.1)" },
];

const HELP = formatHelp(
  "node --import ./scripts/alias-loader.mjs scripts/preview-server.mts [--port=<port>] [--host=<host>]",
  OPTIONS,
);

const CONTENT_TYPES: Record<string, string> = {
  ".css": "text/css; charset=utf-8",
  ".js": "text/javascript; charset=utf-8",
  ".mjs": "text/javascript; charset=utf-8",
  ".json": "application/json; charset=utf-8",
  ".map": "application/json; charset=utf-8",
  ".html": "text/html; charset=utf-8",
  ".txt": "text/plain; charset=utf-8",
  ".xml": "application/xml; charset=utf-8",
  ".svg": "image/svg+xml",
  ".png": "image/png",
  ".jpg": "image/jpeg",
  ".jpeg": "image/jpeg",
  ".webp": "image/webp",
  ".avif": "image/avif",
  ".gif": "image/gif",
  ".ico": "image/x-icon",
  ".pdf": "application/pdf",
  ".woff": "font/woff",
  ".woff2": "font/woff2",
  ".ttf": "font/ttf",
};

for (const [name, value] of Object.entries({
  TYPESAFE_API_KEY: "render-only",
  OPENAI_API_KEY: "render-only",
})) {
  process.env[name] ??= value;
}

async function isFile(path: string): Promise<boolean> {
  try {
    return (await stat(path)).isFile();
  } catch {
    return false;
  }
}

export function staticCandidates(pathname: string): string[] {
  const relative = normalize(decodeURIComponent(pathname)).replace(/^([/\\])+/, "");
  if (relative === "" || relative === ".") return ["index.html"];
  if (relative.startsWith("..") || relative.includes(`..${sep}`)) return [];
  return [relative, `${relative}.html`];
}

export async function findStatic(pathname: string, directory = distDir): Promise<string | null> {
  for (const candidate of staticCandidates(pathname)) {
    const file = join(directory, candidate);
    if (file.startsWith(directory) && (await isFile(file))) return file;
  }
  return null;
}

export function readBody(
  req: Readable & { method?: string | undefined },
): Promise<Buffer | undefined> {
  if (req.method === "GET" || req.method === "HEAD" || req.method === undefined) {
    return Promise.resolve(undefined);
  }
  return new Promise((resolve, reject) => {
    const chunks: Buffer[] = [];
    req.on("data", (chunk: Buffer) => chunks.push(chunk));
    req.on("end", () => resolve(chunks.length > 0 ? Buffer.concat(chunks) : undefined));
    req.on("error", reject);
  });
}

export function toHeaders(incoming: IncomingHttpHeaders): Headers {
  const headers = new Headers();
  for (const [name, value] of Object.entries(incoming)) {
    if (value === undefined) continue;
    if (Array.isArray(value)) {
      for (const entry of value) headers.append(name, entry);
    } else {
      headers.set(name, value);
    }
  }
  return headers;
}

function logPreview(status: number, pathname: string, started: number): void {
  console.log(`[${status}] ${pathname} ${Date.now() - started}ms`);
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const argv = process.argv.slice(2);
  if (argv.includes("--help")) printHelpAndExit(HELP);
  const normalized: string[] = [];
  for (let index = 0; index < argv.length; index += 1) {
    const arg = argv[index];
    if (arg === undefined) continue;
    const next = argv[index + 1];
    if ((arg === "--port" || arg === "--host") && next !== undefined) {
      normalized.push(`${arg}=${next}`);
      index += 1;
    } else {
      normalized.push(arg);
    }
  }
  const args = parseArgs(normalized, OPTIONS, HELP);
  if (args.positionals.length > 0)
    throw new Error(`Unexpected argument ${args.positionals[0]}\n\n${HELP}`);
  const port = parseNumericFlag(readValue(args, "--port") ?? process.env.PORT, "--port", {
    fallback: 4321,
    minimum: 1,
    whole: true,
  });
  const host = readValue(args, "--host") ?? process.env.HOST ?? "127.0.0.1";

  if (!(await isFile(serverEntry))) {
    throw new Error(
      `Production server entry not found at ${serverEntry}. Run \`vp run build\` first.`,
    );
  }

  const { createHandler } = (await import(pathToFileURL(serverEntry).href)) as {
    createHandler: (options: {
      notFoundContent?: string;
    }) => (request: Request, context: { ip: string }) => Promise<Response>;
  };

  let notFoundContent: string | undefined;
  try {
    notFoundContent = await readFile(join(distDir, "404.html"), "utf8");
  } catch {
    notFoundContent = undefined;
  }

  const handler =
    notFoundContent === undefined ? createHandler({}) : createHandler({ notFoundContent });

  const server = createServer(async (req, res) => {
    const started = Date.now();
    try {
      const url = new URL(req.url ?? "/", `http://${host}:${port}`);
      const staticFile = await findStatic(url.pathname);
      if (staticFile !== null) {
        const content = await readFile(staticFile);
        res.writeHead(200, {
          "content-type":
            CONTENT_TYPES[extname(staticFile).toLowerCase()] ?? "application/octet-stream",
          "content-length": content.length,
        });
        res.end(content);
        logPreview(res.statusCode, url.pathname, started);
        return;
      }

      const body = await readBody(req);
      const init: RequestInit = { method: req.method ?? "GET", headers: toHeaders(req.headers) };
      if (body !== undefined) init.body = new Uint8Array(body);
      const request = new Request(url.href, init);

      const response = await handler(request, { ip: req.socket.remoteAddress ?? "127.0.0.1" });
      const payload = Buffer.from(await response.arrayBuffer());
      const responseHeaders: Record<string, string> = {};
      response.headers.forEach((value, key) => {
        responseHeaders[key] = value;
      });
      res.writeHead(response.status, responseHeaders);
      res.end(payload);
      logPreview(response.status, url.pathname, started);
    } catch (error) {
      console.error(error);
      if (!res.headersSent) res.writeHead(500, { "content-type": "text/plain; charset=utf-8" });
      res.end("Preview server error");
    }
  });

  await new Promise<void>((resolve, reject) => {
    server.once("error", (error: NodeJS.ErrnoException) => {
      if (error.code === "EADDRINUSE") {
        reject(
          new Error(
            `Port ${port} is already in use. Stop the server there or rerun with --port=<port>.`,
          ),
        );
        return;
      }
      reject(error);
    });
    server.listen(port, host, () => {
      console.log(`Preview server running at http://${host}:${port}`);
      resolve();
    });
  });
}
