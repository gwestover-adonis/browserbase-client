import { joinKeyPath, splitKeyPath } from "./key-path";

export interface MetadataCondition {
  id: string;
  keyPath: string;
  value: string;
}

export function createCondition(
  keyPath = "",
  value = "",
): MetadataCondition {
  return { id: crypto.randomUUID(), keyPath, value };
}

/**
 * Converts a dot-separated key path like "order.status" into
 * the Browserbase bracket notation: ['order']['status']
 */
function keyPathToBrackets(keyPath: string): string {
  return splitKeyPath(keyPath)
    .map((segment) => `['${segment}']`)
    .join("");
}

/**
 * Why a condition can't be sent, or null. Browserbase documents no way to escape
 * a quote inside a query, so one would end the string early.
 */
export function conditionError(c: MetadataCondition): string | null {
  return c.keyPath.includes("'") || c.value.includes("'")
    ? "Browserbase queries can't contain a single quote (')."
    : null;
}

/**
 * Builds a single condition string:
 *   user_metadata['order']['status']:'shipped'
 */
function conditionToQuery(c: MetadataCondition): string | null {
  const key = keyPathToBrackets(c.keyPath.trim());
  const val = c.value.trim();
  if (!key || !val) return null;
  return `user_metadata${key}:'${val}'`;
}

/**
 * Builds the full `q` parameter value from an array of conditions.
 * Multiple conditions are space-separated, meant as AND, but the live API does not
 * support that: it returns no sessions, even when each condition matches alone
 * (checked 2026-12-22). Nested keys are undocumented and not checked.
 */
export function conditionsToQuery(conditions: MetadataCondition[]): string {
  return conditions
    .map(conditionToQuery)
    .filter((s): s is string => s !== null)
    .join(" ");
}

/**
 * Best-effort parse of a raw query string back into structured conditions.
 * Handles the format: user_metadata['a']['b']:'value'
 * Returns null if the string doesn't match the expected pattern.
 */
export function queryToConditions(
  raw: string,
): MetadataCondition[] | null {
  const trimmed = raw.trim();
  if (!trimmed) return [];

  const pattern = /user_metadata((?:\['[^']*'\])+):'([^']*)'/g;
  const conditions: MetadataCondition[] = [];
  let lastIndex = 0;

  for (const match of trimmed.matchAll(pattern)) {
    if (match.index !== undefined && match.index > lastIndex) {
      const gap = trimmed.slice(lastIndex, match.index).trim();
      if (gap.length > 0) return null;
    }
    lastIndex = (match.index ?? 0) + match[0].length;

    const bracketStr = match[1];
    const value = match[2];
    const keyPath = joinKeyPath(
      [...bracketStr.matchAll(/\['([^']*)'\]/g)].map((m) => m[1]),
    );

    conditions.push(createCondition(keyPath, value));
  }

  if (conditions.length === 0) return null;

  const trailing = trimmed.slice(lastIndex).trim();
  if (trailing.length > 0) return null;

  return conditions;
}
