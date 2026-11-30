import type { MiddlewareHandler, MiddlewareNext } from "astro";

import { apiRateLimitForRequest, isApiPath } from "@lib/server/api-paths";
import { enforceRateLimit } from "@lib/server/rate-limit-middleware";
import { wideEventMiddleware } from "@lib/server/wide-event-middleware";
import { sequence } from "astro:middleware";

export const securityHeaders = {
  "X-Content-Type-Options": "nosniff",
  "X-Frame-Options": "DENY",
  "Referrer-Policy": "strict-origin-when-cross-origin",
  "Permissions-Policy": "camera=(), microphone=(), geolocation=()",
} as const;

export function applySecurityHeaders(response: Response): Response {
  const headers = new Headers(response.headers);
  for (const [name, value] of Object.entries(securityHeaders)) headers.set(name, value);

  return new Response(response.body, {
    status: response.status,
    statusText: response.statusText,
    headers,
  });
}

async function handleApiRequest(
  pathname: string,
  request: Request,
  next: MiddlewareNext,
): Promise<Response> {
  const limit = await apiRateLimitForRequest(pathname, request);
  if (!limit) return next();

  const { limited, headers } = await enforceRateLimit(request, limit);
  if (limited) return limited;

  const response = await next();
  headers.forEach((value, name) => response.headers.set(name, value));

  return response;
}

const securityMiddleware: MiddlewareHandler = async (_context, next) =>
  applySecurityHeaders(await next());

export function requestPipeline(pageMiddleware: MiddlewareHandler): MiddlewareHandler {
  const routeMiddleware: MiddlewareHandler = (context, next) =>
    isApiPath(context.url.pathname)
      ? handleApiRequest(context.url.pathname, context.request, next)
      : pageMiddleware(context, next);

  return sequence(wideEventMiddleware, securityMiddleware, routeMiddleware);
}
