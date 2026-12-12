import { resources } from "@features/discovery/catalog";
import { buildOpenApiDocument } from "@features/discovery/documents/openapi";
import { validate } from "@readme/openapi-parser";
import { describe, expect, it, vi } from "vite-plus/test";

vi.mock("@lib/feature-flags", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@lib/feature-flags")>()),
  askEnabled: true,
}));

const ERROR_STATUSES = ["404", "405", "406", "500"] as const;
const PROBLEM_REF = "#/components/schemas/Problem";
const ASK_PATH = "/ask";
const MCP_PATH = "/mcp";
const JSON_RPC_REF = "#/components/schemas/JsonRpcResponse";
const RATE_LIMIT_HEADERS = [
  "RateLimit",
  "RateLimit-Policy",
  "RateLimit-Limit",
  "RateLimit-Remaining",
  "RateLimit-Reset",
];

type Operation = {
  operationId?: string;
  summary?: string;
  description?: string;
  tags?: string[];
  requestBody?: unknown;
  responses: Record<
    string,
    { content?: unknown; description?: string; headers?: Record<string, { $ref?: string }> }
  >;
};

type JsonSchema = {
  required?: string[];
  properties?: Record<string, { type?: string | string[]; const?: string }>;
};

const document = buildOpenApiDocument();
const paths = document.paths as unknown as Record<string, { get?: Operation; post?: Operation }>;
const operationFor = (path: string) => paths[path]?.get;

const schemaAt = (content: unknown, mediaType: string) =>
  (content as Record<string, { schema: unknown }> | undefined)?.[mediaType]?.schema as
    | Record<string, unknown>
    | undefined;

describe("buildOpenApiDocument", () => {
  it("validates as OpenAPI 3.1", async () => {
    const fresh = structuredClone(buildOpenApiDocument()) as unknown as Parameters<
      typeof validate
    >[0];

    await expect(validate(fresh)).resolves.toBeTruthy();
  });

  it("declares a path per discovery resource plus the ask and mcp endpoints", () => {
    expect(Object.keys(document.paths).sort()).toEqual(
      [...resources.map((resource) => resource.path), ASK_PATH, MCP_PATH].sort(),
    );
  });

  it("serves the ask and mcp endpoints from the document's own origin", () => {
    expect(document.paths[ASK_PATH]).not.toHaveProperty("servers");
    expect(document.paths[MCP_PATH]).not.toHaveProperty("servers");
  });

  it("documents the ask endpoint with its rate limit", () => {
    const post = paths[ASK_PATH]?.post;

    expect(post?.operationId).toBe("ask");
    expect(Object.keys(post?.responses ?? {})).toEqual(["200", "400", "429"]);
  });

  it("documents the MCP endpoint with the JSON-RPC envelope but no method schemas", () => {
    const post = paths[MCP_PATH]?.post;
    const envelope = { $ref: JSON_RPC_REF };
    const ok = post?.responses["200"]?.content;

    expect(post?.operationId).toBe("mcp");
    expect(post?.description).toContain("2026-07-28");
    expect(post?.description).toContain("urn:air:m4t.tf:server:mcp");
    expect(post?.requestBody).toBeUndefined();
    expect(schemaAt(ok, "application/json")).toEqual(envelope);
    expect(schemaAt(ok, "text/event-stream")).toMatchObject({ type: "string" });
    expect(post?.responses["200"]?.description).toContain("subscriptions/listen");
    expect(post?.responses["200"]?.description).toContain("2025-era");
  });

  it("documents every status the MCP endpoint answers a POST with", () => {
    const responses = paths[MCP_PATH]?.post?.responses ?? {};
    const table = Object.entries(responses).map(([status, response]) => [
      status,
      schemaAt(response.content, "application/json")?.$ref,
    ]);

    expect(table).toEqual([
      ["200", JSON_RPC_REF],
      ["202", undefined],
      ["400", JSON_RPC_REF],
      ["403", JSON_RPC_REF],
      ["404", JSON_RPC_REF],
      ["406", JSON_RPC_REF],
      ["413", JSON_RPC_REF],
      ["415", JSON_RPC_REF],
      ["429", undefined],
      ["500", JSON_RPC_REF],
    ]);
    expect(responses["202"]?.content).toBeUndefined();
    expect(responses["429"]?.content).toBeUndefined();
    expect(responses["400"]?.description).toMatch(/protocol version/);
    expect(responses["400"]?.description).toMatch(/disagree/);
    expect(responses["400"]?.description).toMatch(/capability/);
  });

  it("meters ask_site calls on the MCP endpoint with the ask rate-limit headers", () => {
    const metered = (path: string) =>
      Object.fromEntries(
        Object.entries(paths[path]?.post?.responses ?? {}).map(([status, response]) => [
          status,
          { headers: response.headers, names: Object.keys(response.headers ?? {}) },
        ]),
      );
    const ask = metered(ASK_PATH);

    expect(metered(MCP_PATH)).toMatchObject({
      200: { headers: ask["200"]?.headers, names: RATE_LIMIT_HEADERS },
      429: { headers: ask["429"]?.headers, names: ["Retry-After", ...RATE_LIMIT_HEADERS] },
    });
    expect(paths[MCP_PATH]?.post?.responses).toMatchObject({
      200: { description: expect.stringContaining("only on ask_site calls") },
      429: { description: expect.stringContaining("ask_site") },
    });
  });

  it("requires jsonrpc on every JSON-RPC response and a non-null id on success", () => {
    const [success, failure] = document.components.schemas.JsonRpcResponse.oneOf as JsonSchema[];

    expect(success?.required).toEqual(["jsonrpc", "id", "result"]);
    expect(failure?.required).toEqual(["jsonrpc", "id", "error"]);
    expect(success?.properties?.jsonrpc?.const).toBe("2.0");
    expect(failure?.properties?.jsonrpc?.const).toBe("2.0");
    expect(success?.properties?.id?.type).toEqual(["string", "number"]);
    expect(failure?.properties?.id?.type).toEqual(["string", "number", "null"]);
  });

  it("does not derive the MCP path from the resource catalogue", () => {
    expect(resources.some((resource) => resource.path === MCP_PATH)).toBe(false);
    expect(paths[MCP_PATH]?.get).toBeUndefined();
  });

  it("gives every operation a unique operationId", () => {
    const operationIds = Object.values(paths).flatMap((item) =>
      [item.get?.operationId, item.post?.operationId].filter((id) => id !== undefined),
    );

    expect(new Set(operationIds).size).toBe(operationIds.length);
  });

  it("documents operation metadata for every resource", () => {
    const table = resources.map((resource) => {
      const operation = operationFor(resource.path);

      return [
        resource.path,
        operation?.summary,
        operation?.tags,
        Boolean(operation?.operationId),
        Boolean(operation?.description),
      ];
    });

    expect(table).toEqual(
      resources.map((resource) => [resource.path, resource.title, [...resource.tags], true, true]),
    );
  });

  it("documents only the canonical typed schema for every 200 response", () => {
    const table = resources.map((resource) => {
      const content = operationFor(resource.path)?.responses["200"]?.content as
        | Record<string, unknown>
        | undefined;

      const schema = schemaAt(content, resource.type);

      return [resource.path, Object.keys(content ?? {}), Boolean(schema?.type ?? schema?.$ref)];
    });

    expect(table).toEqual(resources.map((resource) => [resource.path, [resource.type], true]));
  });

  it("offers application/json for no discovery resource that is not JSON", () => {
    const nonJson = resources.filter(
      (resource) => !/^application\/(?:[^;]*\+)?json\b/.test(resource.type),
    );
    const table = nonJson.map((resource) => [
      resource.path,
      Object.entries(operationFor(resource.path)?.responses ?? {})
        .filter(([, response]) => Object.hasOwn(response.content ?? {}, "application/json"))
        .map(([status]) => status),
    ]);
    const schemas = document.components.schemas as Record<string, unknown>;

    expect(nonJson.length).toBeGreaterThan(0);
    expect(table).toEqual(nonJson.map((resource) => [resource.path, []]));
    expect(schemas.DiscoveryResource).toBeUndefined();
  });

  it("types every 4xx and 5xx response with the Problem schema", () => {
    const table = resources.flatMap((resource) =>
      ERROR_STATUSES.map((status) => [
        resource.path,
        status,
        schemaAt(
          operationFor(resource.path)?.responses[status]?.content,
          "application/problem+json",
        )?.$ref,
      ]),
    );

    expect(table).toEqual(
      resources.flatMap((resource) =>
        ERROR_STATUSES.map((status) => [resource.path, status, PROBLEM_REF]),
      ),
    );
  });
});
