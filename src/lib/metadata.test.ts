import { describe, expect, it } from "vitest";
import { joinKeyPath, splitKeyPath } from "./key-path";
import { conditionError, conditionsToQuery, createCondition, queryToConditions } from "./metadata-query";
import { buildMetadataSchema } from "./metadata-schema";
import { logTimestamp, summarizeLog } from "./session-logs";
import { makeSession } from "./test-session";

describe("key paths", () => {
  it.each([[["a"]], [["a", "b"]], [["app.name"]], [["a\\b", "c.d"]]])("round-trips %j", (segments) => {
    expect(splitKeyPath(joinKeyPath(segments))).toEqual(segments);
  });
});

describe("metadata queries", () => {
  it.each([
    ["order.status", "user_metadata['order']['status']:'x'"],
    ["app\\.name", "user_metadata['app.name']:'x'"],
  ])("builds and re-parses %s", (keyPath, query) => {
    expect(conditionsToQuery([createCondition(keyPath, "x")])).toBe(query);
    expect(queryToConditions(query)).toMatchObject([{ keyPath, value: "x" }]);
  });

  it("skips incomplete conditions", () => {
    expect(conditionsToQuery([createCondition("a", ""), createCondition(".", "x")])).toBe("");
  });

  it("flags quotes, which Browserbase can't escape", () => {
    expect(conditionError(createCondition("name", "O'Brien"))).toMatch(/quote/);
    expect(conditionError(createCondition("name", "Brien"))).toBeNull();
  });

  it("returns null for queries the builder can't show", () => {
    expect(queryToConditions("status:'x'")).toBeNull();
    expect(queryToConditions("user_metadata['a']:'b' OR x")).toBeNull();
  });
});

it("suggests only string values and marks keys without any", () => {
  const schema = buildMetadataSchema([
    makeSession({ userMetadata: { env: "prod", attempt: 3, mixed: 1, "app.name": "web" } }),
    makeSession({ userMetadata: { mixed: "one" } }),
  ]);
  expect(schema.keyPaths).toEqual(["app\\.name", "attempt", "env", "mixed"]);
  expect(schema.valuesForKey("mixed")).toEqual(["one"]);
  expect(schema.isUnqueryable("attempt")).toBe(true);
  expect(schema.isUnqueryable("mixed")).toBe(false);
  expect(schema.isUnqueryable("never-seen")).toBe(false);
});

describe("session logs", () => {
  it("reads the documented nested fields", () => {
    expect(summarizeLog({ method: "Page.navigate", request: { params: { url: "https://a.b" } } })).toBe("https://a.b");
    expect(summarizeLog({ method: "X", request: { params: { frameId: "f" } }, response: { result: { ok: true } } })).toBe("ok: true");
    expect(summarizeLog({ method: "X" })).toBe("");
  });

  it("falls back to the request, then response, timestamp", () => {
    expect(logTimestamp({ method: "X", request: { timestamp: 5 } })).toBe(5);
    expect(logTimestamp({ method: "X", response: { timestamp: 6 } })).toBe(6);
  });
});
