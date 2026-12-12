import type { MiddlewareHandler } from "astro";

import { corsPreflightResponse, withCors } from "@lib/server/api-cors";
import { apiRateLimitForRequest } from "@lib/server/api-limits";
import { isApiPath } from "@lib/server/api-paths";
import { cspHeaderName, policyForPages } from "@lib/server/content-security-policy";
import { enforceRateLimit } from "@lib/server/rate-limit-middleware";
import { wideEventMiddleware } from "@lib/server/wide-event-middleware";
import { sequence } from "astro:middleware";

export const securityHeaders = {
  "X-Content-Type-Options": "nosniff",
  "X-Frame-Options": "DENY",
  "Referrer-Policy": "strict-origin-when-cross-origin",
  "Permissions-Policy": "camera=(), microphone=(), geolocation=()",
} as const;

export async function applyContentSecurityPolicy(response: Response): Promise<Response> {
  const contentType = response.headers.get("Content-Type")?.toLowerCase() ?? "";
  if (!contentType.startsWith("text/html") || !response.body) return response;

  const html = await response.text();
  const headers = new Headers(response.headers);
  headers.delete("Content-Length");
  headers.set(cspHeaderName, await policyForPages([html]));

  return new Response(html, {
    status: response.status,
    statusText: response.statusText,
    headers,
  });
}

export function applySecurityHeaders(response: Response): Response {
  const headers = new Headers(response.headers);
  for (const [name, value] of Object.entries(securityHeaders)) headers.set(name, value);

  return new Response(response.body, {
    status: response.status,
    statusText: response.statusText,
    headers,
  });
}

const securityMiddleware: MiddlewareHandler = async (context, next) => {
  const response = applySecurityHeaders(await next());

  return context.isPrerendered ? response : applyContentSecurityPolicy(response);
};

const apiMiddleware: MiddlewareHandler = async (context, next) => {
  const { request } = context;
  const { pathname } = context.url;
  const dev = import.meta.env.DEV;

  const preflight = corsPreflightResponse(pathname, request, dev);
  if (preflight) return preflight;

  const limit = await apiRateLimitForRequest(pathname, request);
  if (!limit) return withCors(pathname, request, await next(), dev);

  const { limited, headers } = await enforceRateLimit(request, limit);
  if (limited) return withCors(pathname, request, limited, dev);

  const response = await next();
  headers.forEach((value, name) => response.headers.set(name, value));

  return withCors(pathname, request, response, dev);
};

export function requestPipeline(pageMiddleware: MiddlewareHandler): MiddlewareHandler {
  const routeMiddleware: MiddlewareHandler = (context, next) => {
    const middleware = isApiPath(context.url.pathname) ? apiMiddleware : pageMiddleware;
    return middleware(context, next);
  };

  return sequence(wideEventMiddleware, securityMiddleware, routeMiddleware);
}
