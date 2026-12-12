/**
 * Case-insensitive, multi-token match used by searchable dropdowns.
 * Every whitespace-separated term in `query` must appear somewhere in `haystack`,
 * so "marc admin" matches "Marc Sarellano (admin) — marc@riseuprac.com".
 */
export function matchesSearch(haystack: string, query: string): boolean {
  const terms = query.trim().toLowerCase().split(/\s+/).filter(Boolean);
  if (terms.length === 0) return true;
  const text = haystack.toLowerCase();
  return terms.every((t) => text.includes(t));
}
