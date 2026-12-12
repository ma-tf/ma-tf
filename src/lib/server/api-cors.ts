export const crossOriginApiClients: readonly string[] = [
  "https://ma-tf.neocities.org",
  "https://xn--6t8h.neocities.org",
];

const corsMethods = new Map<string, string>([
  ["/ask", "POST"],
  ["/api/hits", "GET, POST"],
  ["/api/presence", "POST"],
]);

const loopbackOrigin = /^http:\/\/(?:localhost|127\.0\.0\.1)(?::\d+)?$/;

export function allowedApiOrigin(origin: string | null, dev: boolean): string | null {
  if (!origin) return null;
  if (crossOriginApiClients.includes(origin)) return origin;

  return dev && loopbackOrigin.test(origin) ? origin : null;
}

export function corsPreflightResponse(
  pathname: string,
  request: Request,
  dev: boolean,
): Response | null {
  const methods = corsMethods.get(pathname);
  if (!methods || request.method !== "OPTIONS") return null;

  const headers = new Headers({ Allow: `${methods}, OPTIONS`, Vary: "Origin" });
  const origin = allowedApiOrigin(request.headers.get("Origin"), dev);

  if (origin) {
    headers.set("Access-Control-Allow-Origin", origin);
    headers.set("Access-Control-Allow-Methods", methods);
    headers.set("Access-Control-Allow-Headers", "Content-Type, Accept");
    headers.set("Access-Control-Max-Age", "7200");
  }

  return new Response(null, { status: 204, headers });
}

export function withCors(
  pathname: string,
  request: Request,
  response: Response,
  dev: boolean,
): Response {
  if (!corsMethods.has(pathname)) return response;

  response.headers.append("Vary", "Origin");
  const origin = allowedApiOrigin(request.headers.get("Origin"), dev);
  if (origin) response.headers.set("Access-Control-Allow-Origin", origin);

  return response;
}
