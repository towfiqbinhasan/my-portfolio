// "1-3, 5" -> [0, 1, 2, 4] (0-based, in order, no repeats). Blank -> all pages. null = invalid or out of range.
export function parsePages(spec: string | null | undefined, count: number): number[] | null {
  const all = Array.from({ length: count }, (_, i) => i);
  if (!spec?.trim()) return all;
  const out = new Set<number>();
  for (const part of spec.split(",")) {
    const m = part.trim().match(/^(\d+)(?:\s*-\s*(\d+))?$/);
    if (!m) return null;
    const [a, b] = [Number(m[1]), Number(m[2] ?? m[1])];
    if (a < 1 || b < a || b > count) return null;
    for (let i = a; i <= b; i++) out.add(i - 1);
  }
  return [...out];
}
