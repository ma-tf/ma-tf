import {
  aiCatalogPath,
  apiHref,
  askPath,
  mcpPath,
  registryServerPath,
  resources,
  siteUrl,
} from "@features/discovery/catalog";
import { problemSchema } from "@features/discovery/problems";
import { apiOrigin, askEnabled } from "@lib/feature-flags";
import { askRateLimit, rateLimitPolicyValue } from "@lib/server/rate-limits";

const linksetReferenceSchema = {
  type: "object",
  required: ["href", "type"],
  properties: {
    href: { type: "string", format: "uri" },
    type: { type: "string" },
  },
};

const linksetSchema = {
  type: "object",
  required: ["linkset"],
  properties: {
    linkset: {
      type: "array",
      items: {
        type: "object",
        required: ["anchor", "describedby", "item"],
        properties: {
          anchor: {
            type: "string",
            format: "uri",
            description: "The resource the linkset describes.",
          },
          describedby: {
            type: "array",
            description: "Documents that describe the anchor resource.",
            items: { $ref: "#/components/schemas/LinksetReference" },
          },
          item: {
            type: "array",
            description: "The resources published for the anchor.",
            items: { $ref: "#/components/schemas/LinksetReference" },
          },
        },
      },
    },
  },
};

const ardSchema = {
  type: "object",
  required: ["specVersion", "host", "entries"],
  properties: {
    specVersion: { type: "string", description: "The ARD specification version." },
    host: {
      type: "object",
      required: ["displayName", "identifier", "documentationUrl"],
      properties: {
        displayName: { type: "string" },
        identifier: { type: "string", description: "A DID identifying the host." },
        documentationUrl: { type: "string", format: "uri" },
      },
    },
    entries: {
      type: "array",
      items: {
        type: "object",
        required: [
          "identifier",
          "type",
          "url",
          "displayName",
          "description",
          "tags",
          "representativeQueries",
        ],
        properties: {
          identifier: { type: "string" },
          type: { type: "string" },
          url: { type: "string", format: "uri" },
          displayName: { type: "string" },
          description: { type: "string" },
          tags: { type: "array", items: { type: "string" } },
          representativeQueries: { type: "array", items: { type: "string" } },
        },
      },
    },
  },
};

const mcpServerSchema = {
  type: "object",
  required: ["name", "description", "version", "remotes"],
  properties: {
    $schema: { type: "string", format: "uri" },
    name: {
      type: "string",
      pattern: "^[a-zA-Z0-9.-]+/[a-zA-Z0-9._-]+$",
      description: "The reverse-DNS server name.",
    },
    title: { type: "string" },
    description: { type: "string" },
    version: { type: "string" },
    websiteUrl: { type: "string", format: "uri" },
    remotes: {
      type: "array",
      items: {
        type: "object",
        required: ["type", "url"],
        properties: {
          type: { type: "string", enum: ["streamable-http", "sse"] },
          url: { type: "string", format: "uri" },
        },
      },
    },
  },
};

const agentSkillsIndexSchema = {
  type: "object",
  required: ["$schema", "skills"],
  properties: {
    $schema: {
      type: "string",
      format: "uri",
      description: "The Agent Skills discovery schema the index conforms to.",
    },
    skills: {
      type: "array",
      items: {
        type: "object",
        required: ["name", "type", "description", "url", "digest"],
        properties: {
          name: { type: "string", description: "The skill name." },
          type: { type: "string", enum: ["skill-md", "archive"] },
          description: { type: "string", description: "What the skill does and when to use it." },
          url: { type: "string", description: "Where the skill artifact is served." },
          digest: {
            type: "string",
            pattern: "^sha256:[a-f0-9]{64}$",
            description: "The sha256 digest of the artifact's raw bytes.",
          },
        },
      },
    },
  },
};

const specialPathSchemas: Record<string, Record<string, unknown>> = {
  [registryServerPath]: { $ref: "#/components/schemas/McpServer" },
  [aiCatalogPath]: { $ref: "#/components/schemas/Ard" },
};

const mediaTypeSchemas: Record<string, Record<string, unknown>> = {
  "text/plain": { type: "string" },
  "application/rss+xml": { type: "string" },
  "application/xml": { type: "string" },
  "application/linkset+json": { $ref: "#/components/schemas/Linkset" },
  "application/ard+json": { $ref: "#/components/schemas/Ard" },
  "application/json": { $ref: "#/components/schemas/AgentSkillsIndex" },
  "application/vnd.oai.openapi+json;version=3.1": { type: "object", additionalProperties: true },
};

function jsonRpcContent() {
  return {
    "application/json": { schema: { $ref: "#/components/schemas/JsonRpcResponse" } },
  };
}

function problemContent() {
  return {
    "application/problem+json": {
      schema: { $ref: "#/components/schemas/Problem" },
    },
  };
}

function markdownProblemContent() {
  return {
    ...problemContent(),
    "text/markdown": {
      schema: {
        type: "string",
        description: "The problem rendered as markdown for markdown-preferring clients.",
      },
    },
  };
}

const nlWebAskRequestSchema = {
  type: "object",
  required: ["query"],
  properties: {
    query: {
      type: "object",
      required: ["text"],
      properties: {
        text: { type: "string" },
        site: { type: "string" },
      },
      additionalProperties: true,
    },
    context: { type: "object", additionalProperties: true },
    prefer: {
      type: "object",
      properties: {
        streaming: { type: "boolean" },
        response_format: { type: "string", examples: ["conversational_search"] },
        mode: { type: "string", examples: ["list", "summarize"] },
        "accept-language": { type: "string" },
        "user-agent": { type: "string" },
      },
      additionalProperties: true,
    },
    meta: { type: "object", additionalProperties: true },
  },
  additionalProperties: true,
};

const nlWebAnswerSchema = {
  type: "object",
  required: ["_meta", "results"],
  properties: {
    _meta: {
      type: "object",
      required: ["response_type", "version"],
      properties: {
        response_type: { type: "string", examples: ["answer"] },
        response_format: { type: "string", examples: ["conversational_search"] },
        version: { type: "string", examples: ["0.55"] },
      },
    },
    results: {
      type: "array",
      items: {
        oneOf: [
          {
            type: "object",
            required: ["@type", "text"],
            properties: {
              "@type": { type: "string", examples: ["SearchSummary"] },
              text: { type: "string" },
            },
          },
          {
            type: "object",
            required: ["@type", "name", "url"],
            properties: {
              "@type": { type: "string", examples: ["WebPage"] },
              name: { type: "string" },
              url: { type: "string", format: "uri" },
            },
          },
        ],
      },
    },
  },
};

const nlWebFailureSchema = {
  type: "object",
  required: ["_meta", "error"],
  properties: {
    _meta: {
      type: "object",
      required: ["response_type", "version"],
      properties: {
        response_type: { type: "string", examples: ["failure"] },
        version: { type: "string", examples: ["0.55"] },
      },
    },
    error: {
      type: "object",
      required: ["code"],
      properties: {
        code: {
          type: "string",
          enum: ["NO_RESULTS", "UNSUPPORTED_FORMAT", "UNSUPPORTED_MODE", "INTERNAL_ERROR"],
        },
        message: { type: "string" },
      },
    },
  },
};

const askRateLimitHeaders = {
  RateLimit: { $ref: "#/components/headers/AskRateLimit" },
  "RateLimit-Policy": { $ref: "#/components/headers/AskRateLimitPolicy" },
  "RateLimit-Limit": { $ref: "#/components/headers/AskRateLimitLimit" },
  "RateLimit-Remaining": { $ref: "#/components/headers/AskRateLimitRemaining" },
  "RateLimit-Reset": { $ref: "#/components/headers/AskRateLimitReset" },
};

const askRateLimitedHeaders = {
  "Retry-After": { $ref: "#/components/headers/RetryAfter" },
  ...askRateLimitHeaders,
};

const askOperation = {
  operationId: "ask",
  summary: "Ask a question about the published content.",
  description: `Answers a question from the content published on ${siteUrl}, linking the pages used as sources. The request body carries the preferences, and the Accept header picks the transport: application/json for a single response, or text/event-stream for server-sent events. POST /ask and the ask_site tool on POST /mcp share one budget, metered at ${askRateLimit.quota} requests per minute per client.`,
  requestBody: {
    required: true,
    content: {
      "application/json": { schema: { $ref: "#/components/schemas/NLWebAskRequest" } },
    },
  },
  responses: {
    "200": {
      description: "A conversational search answer, or an application-level failure.",
      headers: askRateLimitHeaders,
      content: {
        "application/json": {
          schema: {
            oneOf: [
              { $ref: "#/components/schemas/NLWebAnswer" },
              { $ref: "#/components/schemas/NLWebFailure" },
            ],
          },
        },
        "text/event-stream": {
          schema: {
            type: "string",
            description:
              "Server-sent events in the NLWeb 0.55 order: start, one result per item, an optional error, then complete.",
          },
        },
      },
    },
    "400": {
      description: "The request body is not valid JSON, or not a valid NLWeb ask request.",
    },
    "429": {
      description: "The client exceeded the ask rate limit. The response has no body.",
      headers: askRateLimitedHeaders,
    },
  },
};

const mcpOperation = {
  operationId: "mcp",
  summary: "Invoke the m4t.tf MCP server.",
  description: `The MCP Streamable HTTP endpoint, advertised as the ARD entry urn:air:m4t.tf:server:mcp and served at protocol revision 2026-07-28, with a stateless fallback for 2025-era clients that open with the initialize handshake. The server describes its own tools and resources over the protocol, so only the JSON-RPC envelope is pinned here, not each method's request or result. Calls to the ask_site tool share the POST /ask budget of ${askRateLimit.quota} requests per minute per client; other calls are not metered and carry no rate-limit headers.`,
  responses: {
    "200": {
      description:
        "The JSON-RPC response to the request, which may itself be a JSON-RPC error raised by the method. Requests at protocol revision 2026-07-28 are answered with application/json, except subscriptions/listen, which streams server-sent events. Requests on the 2025-era stateless fallback are answered with server-sent events. The rate-limit headers appear only on ask_site calls.",
      headers: askRateLimitHeaders,
      content: {
        ...jsonRpcContent(),
        "text/event-stream": {
          schema: {
            type: "string",
            description:
              "Server-sent events whose data fields each carry one JSON-RPC message. Served for subscriptions/listen, and for requests on the 2025-era stateless fallback, where the stream ends with the JsonRpcResponse to each request.",
          },
        },
      },
    },
    "202": {
      description: "A JSON-RPC notification or response was accepted. The response has no body.",
    },
    "400": {
      description:
        "The request was rejected before dispatch, answered with a JSON-RPC error: a body that is not valid JSON or JSON-RPC, a missing or invalid per-request _meta envelope, an unsupported protocol version, MCP headers that are missing or disagree with the body, or a client capability the method requires but the request did not declare.",
      content: jsonRpcContent(),
    },
    "403": {
      description:
        "The Host or Origin header names a host the server does not allow, answered with a JSON-RPC error.",
      content: jsonRpcContent(),
    },
    "404": {
      description: "The method does not exist, answered with a JSON-RPC method-not-found error.",
      content: jsonRpcContent(),
    },
    "406": {
      description:
        "A request on the 2025-era stateless fallback did not accept both application/json and text/event-stream, answered with a JSON-RPC error.",
      content: jsonRpcContent(),
    },
    "413": {
      description: "The request body exceeds the size limit, answered with a JSON-RPC error.",
      content: jsonRpcContent(),
    },
    "415": {
      description: "The request body is not application/json, answered with a JSON-RPC error.",
      content: jsonRpcContent(),
    },
    "429": {
      description:
        "The client exceeded the ask rate limit on an ask_site call. The response has no body.",
      headers: askRateLimitedHeaders,
    },
    "500": {
      description: "The server failed while handling the request, answered with a JSON-RPC error.",
      content: jsonRpcContent(),
    },
  },
};

const jsonRpcResponseSchema = {
  description:
    "A JSON-RPC 2.0 response. The result's shape depends on the MCP method, which the server describes over the protocol. Only an error response may carry a null id, when the request id could not be read.",
  oneOf: [
    {
      type: "object",
      required: ["jsonrpc", "id", "result"],
      properties: {
        jsonrpc: { const: "2.0" },
        id: { type: ["string", "number"] },
        result: { type: "object", additionalProperties: true },
      },
    },
    {
      type: "object",
      required: ["jsonrpc", "id", "error"],
      properties: {
        jsonrpc: { const: "2.0" },
        id: { type: ["string", "number", "null"] },
        error: {
          type: "object",
          required: ["code", "message"],
          properties: {
            code: { type: "integer" },
            message: { type: "string" },
            data: {},
          },
        },
      },
    },
  ],
};

const apiServers = apiOrigin ? { servers: [{ url: apiOrigin }] } : {};

export function buildOpenApiDocument() {
  return {
    openapi: "3.1.0",
    info: {
      title: "m4t.tf Site Resources",
      version: "0.1.0",
      description: `Machine-readable resources published by m4t.tf. Clients may send the API-Version header to declare the API compatibility version they expect. The current API version is 1. Deprecated resources return RFC 9745 Deprecation and RFC 8594 Sunset response headers and stay available for at least six months after the deprecation date. ${
        askEnabled
          ? `Requests are not metered, except POST ${apiHref(askPath)} and the ask_site tool on POST ${apiHref(mcpPath)}, which share one budget of ${askRateLimit.quota} requests per minute per client. Metered responses return the RateLimit, RateLimit-Policy, RateLimit-Limit, RateLimit-Remaining, and RateLimit-Reset headers, and a 429 adds Retry-After.`
          : "Requests are not metered."
      }`,
    },
    components: {
      parameters: {
        ApiVersion: {
          name: "API-Version",
          in: "header",
          required: false,
          description:
            "The API compatibility version the client expects. The current API version is 1; requests without this header receive the current version.",
          schema: { type: "integer", enum: [1] },
        },
        Accept: {
          name: "Accept",
          in: "header",
          required: false,
          description:
            "The representation the client accepts. Pages are available as text/html or text/markdown. Each discovery resource is served with the media type documented in its 200 response. Error responses follow the same negotiation, returning application/problem+json for JSON clients and text/markdown for markdown clients. Clients that state no preference, whether by a */* Accept header or no Accept header at all, receive application/problem+json for errors. A request whose Accept header matches none of these returns application/problem+json with status 406.",
          schema: { type: "string" },
        },
      },
      headers: {
        Deprecation: {
          description: "RFC 9745 deprecation date. Present only on deprecated resources.",
          schema: { type: "string", examples: ["@1688169599"] },
        },
        Sunset: {
          description:
            "RFC 8594 date after which the resource stops responding. Present only on deprecated resources.",
          schema: { type: "string", examples: ["Sat, 31 Dec 2026 23:59:59 GMT"] },
        },
        AskRateLimitPolicy: {
          description: "The published ask limit as an IETF RateLimit-Policy field.",
          schema: { type: "string", examples: [rateLimitPolicyValue(askRateLimit)] },
        },
        AskRateLimit: {
          description: "The remaining ask quota as an IETF RateLimit field.",
          schema: {
            type: "string",
            examples: [
              `"${askRateLimit.name}";r=${askRateLimit.quota - 1};t=${askRateLimit.windowSeconds}`,
            ],
          },
        },
        AskRateLimitRemaining: {
          description: "The ask requests remaining in the current window.",
          schema: { type: "integer", examples: [askRateLimit.quota - 1] },
        },
        AskRateLimitLimit: {
          description: "The published ask request limit per window.",
          schema: { type: "integer", examples: [askRateLimit.quota] },
        },
        AskRateLimitReset: {
          description: "Seconds until the ask rate-limit window resets.",
          schema: { type: "integer", examples: [askRateLimit.windowSeconds] },
        },
        RetryAfter: {
          description: "Seconds until the next request is allowed.",
          schema: { type: "integer" },
        },
      },
      schemas: {
        AgentSkillsIndex: agentSkillsIndexSchema,
        Ard: ardSchema,
        JsonRpcResponse: jsonRpcResponseSchema,
        Linkset: linksetSchema,
        LinksetReference: linksetReferenceSchema,
        McpServer: mcpServerSchema,
        NLWebAnswer: nlWebAnswerSchema,
        NLWebAskRequest: nlWebAskRequestSchema,
        NLWebFailure: nlWebFailureSchema,
        Problem: problemSchema,
      },
    },
    servers: [{ url: siteUrl }],
    paths: {
      ...Object.fromEntries(
        resources.map((resource) => {
          const pascalName = resource.identifier
            .split(":")
            .slice(-2)
            .join("-")
            .split("-")
            .map((part) => part.charAt(0).toUpperCase() + part.slice(1))
            .join("");
          const schema = specialPathSchemas[resource.path] ?? mediaTypeSchemas[resource.type];
          if (!schema) {
            throw new Error(
              `No OpenAPI response schema is defined for media type "${resource.type}"`,
            );
          }

          return [
            resource.path,
            {
              get: {
                operationId: `get${pascalName}`,
                summary: resource.title,
                description: resource.description,
                tags: [...resource.tags],
                parameters: [
                  { $ref: "#/components/parameters/ApiVersion" },
                  { $ref: "#/components/parameters/Accept" },
                ],
                responses: {
                  "200": {
                    description: resource.description,
                    headers: {
                      Deprecation: { $ref: "#/components/headers/Deprecation" },
                      Sunset: { $ref: "#/components/headers/Sunset" },
                    },
                    content: {
                      [resource.type]: { schema },
                    },
                  },
                  "404": {
                    description: "The requested resource does not exist.",
                    content: markdownProblemContent(),
                  },
                  "405": {
                    description: "The resource does not support the request method.",
                    headers: {
                      Allow: {
                        description: "The methods the resource supports.",
                        schema: { type: "string", examples: ["GET, HEAD"] },
                      },
                    },
                    content: problemContent(),
                  },
                  "406": {
                    description: "No representation matches the Accept header.",
                    content: problemContent(),
                  },
                  "500": {
                    description: "The server encountered an unexpected condition.",
                    content: markdownProblemContent(),
                  },
                },
              },
            },
          ];
        }),
      ),
      ...(askEnabled
        ? {
            [askPath]: { ...apiServers, post: askOperation },
            [mcpPath]: { ...apiServers, post: mcpOperation },
          }
        : {}),
    },
  };
}
