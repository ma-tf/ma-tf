import type { APIContext, MiddlewareHandler, MiddlewareNext } from "astro";

import { applyCacheHeaders } from "@features/discovery/cache";
import { linkHeader } from "@features/discovery/catalog";
import { isAgentSkillArtifactPath } from "@features/discovery/documents/agent-skills";
import { formatMarkdownResponse } from "@features/discovery/markdown";
import { appendVaryValue, selectRepresentation } from "@features/discovery/negotiation";
import { preflightResponse, problemResponse } from "@features/discovery/problems";
import { resourceJson } from "@features/discovery/resource-json";
import { resourceMarkdownResponse } from "@features/discovery/resource-markdown";
import { requestPipeline } from "@lib/server/request-pipeline";

function jsonResponse(response: Response): Response {
  const headers = new Headers(response.headers);
  headers.set("Content-Type", "application/json; charset=utf-8");
  appendVaryValue(headers, "Accept");

  return new Response(response.body, {
    status: response.status,
    statusText: response.statusText,
    headers,
  });
}

function finalise(response: Response, request: Request): Response {
  response.headers.set("Link", linkHeader);

  return applyCacheHeaders(response, request);
}

function notFoundIfPrerendered(error: unknown): Response {
  if (
    error instanceof Error &&
    error.message.startsWith("Unexpectedly unable to find a component instance for route ")
  ) {
    return new Response(null, { status: 404 });
  }
  throw error;
}

type Representation = ReturnType<typeof selectRepresentation>;

const representationResponses = {
  "markdown-suffix": async (
    next: MiddlewareNext,
    representation: Extract<Representation, { kind: "markdown-suffix" }>,
  ) =>
    resourceMarkdownResponse(representation.target.pathname) ??
    formatMarkdownResponse(await next(representation.target).catch(notFoundIfPrerendered), false),
  "markdown-accept": async (next: MiddlewareNext) => formatMarkdownResponse(await next(), true),
  "json-document": async (next: MiddlewareNext) => jsonResponse(await next()),
  "json-descriptor": async (
    _next: MiddlewareNext,
    representation: Extract<Representation, { kind: "json-descriptor" }>,
  ) => jsonResponse(resourceJson(representation.resource)),
  html: (next: MiddlewareNext) => next(),
} as Record<
  Representation["kind"],
  (next: MiddlewareNext, representation: Representation) => Promise<Response>
>;

const discoveryMiddleware: MiddlewareHandler = async (context, next) => {
  if (context.isPrerendered) return finalise(await next(), context.request);

  const accept = context.request.headers.get("Accept");
  const { pathname } = context.url;
  let response = preflightResponse(context.request, accept, pathname);

  if (!response) {
    const representation: Representation = isAgentSkillArtifactPath(pathname)
      ? { kind: "html" }
      : selectRepresentation(context.url, accept);
    const resolved = await representationResponses[representation.kind](next, representation);
    response = resolved.status >= 400 ? problemResponse(resolved, accept, pathname) : resolved;
  }

  return finalise(response, context.request);
};

type ResponseMiddleware = (context: APIContext, next: MiddlewareNext) => Promise<Response>;

export const onRequest = requestPipeline(discoveryMiddleware) as ResponseMiddleware;
