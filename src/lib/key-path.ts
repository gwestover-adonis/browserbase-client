/**
 * Metadata key paths as text: "order.status" is nested, while a key that itself
 * contains a dot is escaped, so { "app.name": … } becomes "app\.name".
 */

export function joinKeyPath(segments: string[]): string {
  return segments.map((s) => s.replace(/[\\.]/g, "\\$&")).join(".");
}

export function splitKeyPath(path: string): string[] {
  const segments: string[] = [];
  let current = "";
  for (let i = 0; i < path.length; i++) {
    const ch = path[i];
    if (ch === "\\" && i + 1 < path.length) current += path[++i];
    else if (ch === ".") {
      segments.push(current);
      current = "";
    } else current += ch;
  }
  segments.push(current);
  return segments.filter(Boolean);
}
