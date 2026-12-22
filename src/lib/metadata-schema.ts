import { useMemo } from "react";
import type { Session } from "./types";
import { joinKeyPath } from "./key-path";

export interface MetadataSchema {
  /** Every key path seen, sorted. */
  keyPaths: string[];
  /** Observed string values, sorted. Browserbase can only query string values. */
  valuesForKey: (keyPath: string) => string[];
  /** True when the key was seen, but never with a string value. */
  isUnqueryable: (keyPath: string) => boolean;
}

const MAX_DEPTH = 5;

function walkObject(
  obj: Record<string, unknown>,
  schema: Map<string, Set<string>>,
  prefix: string[],
) {
  if (prefix.length > MAX_DEPTH) return;

  for (const [key, value] of Object.entries(obj)) {
    const segments = [...prefix, key];

    if (value !== null && typeof value === "object" && !Array.isArray(value)) {
      walkObject(value as Record<string, unknown>, schema, segments);
      continue;
    }
    const path = joinKeyPath(segments);
    let strings = schema.get(path);
    if (!strings) {
      strings = new Set();
      schema.set(path, strings);
    }
    if (typeof value === "string") strings.add(value);
  }
}

export function buildMetadataSchema(sessions: Session[]): MetadataSchema {
  const schema = new Map<string, Set<string>>();
  for (const session of sessions) {
    if (session.userMetadata) walkObject(session.userMetadata, schema, []);
  }
  return {
    keyPaths: [...schema.keys()].sort(),
    valuesForKey: (keyPath) => [...(schema.get(keyPath) ?? [])].sort(),
    isUnqueryable: (keyPath) => schema.get(keyPath)?.size === 0,
  };
}

export function useMetadataSchema(sessions: Session[]): MetadataSchema {
  return useMemo(() => buildMetadataSchema(sessions), [sessions]);
}
