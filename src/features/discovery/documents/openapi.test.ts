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

type Operation = {
  operationId?: string;
  summary?: string;
  description?: string;
  tags?: string[];
  requestBody?: unknown;
  responses: Record<string, { content?: unknown; description?: string }>;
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

  it("documents the ask endpoint with its rate limit", () => {
    const post = paths[ASK_PATH]?.post;

    expect(post?.operationId).toBe("ask");
    expect(Object.keys(post?.responses ?? {})).toEqual(["200", "400", "429"]);
  });

  it("documents the MCP endpoint with the JSON-RPC envelope but no method schemas", () => {
    const post = paths[MCP_PATH]?.post;
    const envelope = { $ref: "#/components/schemas/JsonRpcResponse" };
    const ok = post?.responses["200"]?.content;

    expect(post?.operationId).toBe("mcp");
    expect(post?.description).toContain("2026-07-28");
    expect(post?.description).toContain("urn:air:m4t.tf:server:mcp");
    expect(post?.requestBody).toBeUndefined();
    expect(Object.keys(post?.responses ?? {})).toEqual(["200", "400"]);
    expect(schemaAt(ok, "application/json")).toEqual(envelope);
    expect(schemaAt(ok, "text/event-stream")).toMatchObject({ type: "string" });
    expect(schemaAt(post?.responses["400"]?.content, "application/json")).toEqual(envelope);
    expect(document.components.schemas.JsonRpcResponse.oneOf).toHaveLength(2);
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
