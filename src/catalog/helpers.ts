export interface CategoryNode {
  id: number;
  name: string;
  category_id?: number | null;
  slug?: string | null;
}

/** Normalizes API list responses across `[...]`, `{ items: [...] }`, and `{ data: [...] }`. */
export function toItems<T = any>(res: unknown): T[] {
  if (Array.isArray(res)) return res as T[];
  if (res && typeof res === 'object') {
    const rec = res as Record<string, unknown>;
    if (Array.isArray(rec['items'])) return rec['items'] as T[];
    if (Array.isArray(rec['data'])) return rec['data'] as T[];
  }
  return [];
}

/** Extracts a single saved entity from `{ item }`, `{ data }`, or a plain object response. */
export function unwrapEntity<T = Record<string, any>>(res: unknown): T {
  if (res && typeof res === 'object') {
    const rec = res as Record<string, unknown>;
    if (rec['item'] && typeof rec['item'] === 'object') return rec['item'] as T;
    if (rec['data'] && typeof rec['data'] === 'object' && !Array.isArray(rec['data'])) {
      return rec['data'] as T;
    }
  }
  return (res ?? {}) as T;
}

/** Converts a display name into a lowercase URL-friendly slug. */
export function slugify(text: string): string {
  return text
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');
}

/** Parses either a JSON string array or a comma-separated list into unique non-empty tokens. */
export function parseChipTokens(raw: string | null | undefined): string[] {
  if (!raw) return [];
  const trimmed = raw.trim();
  if (!trimmed) return [];
  let parts: string[];
  if (trimmed.startsWith('[')) {
    try {
      const parsed = JSON.parse(trimmed);
      parts = Array.isArray(parsed) ? parsed.map((v) => String(v)) : trimmed.split(',');
    } catch {
      parts = trimmed.split(',');
    }
  } else {
    parts = trimmed.split(',');
  }
  const seen = new Set<string>();
  const out: string[] = [];
  for (const part of parts) {
    const token = part.trim();
    if (token && !seen.has(token)) {
      seen.add(token);
      out.push(token);
    }
  }
  return out;
}

/** Merges comma-separated draft text into an existing chip list without duplicates. */
export function mergeChips(existing: string[], incoming: string): string[] {
  const tokens = parseChipTokens(incoming);
  if (!tokens.length) return existing;
  const seen = new Set(existing);
  const next = [...existing];
  for (const token of tokens) {
    if (!seen.has(token)) {
      seen.add(token);
      next.push(token);
    }
  }
  return next;
}

/** Builds sorted `"Parent › Child"` category options, excluding an edited item and its descendants. */
export function buildCategoryTreeOptions(
  categories: CategoryNode[],
  excludeId?: number,
): Array<{ value: string; label: string }> {
  const byId = new Map<number, CategoryNode>();
  for (const cat of categories) {
    if (cat && typeof cat.id === 'number') byId.set(cat.id, cat);
  }

  const blocked = new Set<number>();
  if (excludeId && excludeId > 0) {
    blocked.add(excludeId);
    let added = true;
    while (added) {
      added = false;
      for (const cat of categories) {
        if (!blocked.has(cat.id) && cat.category_id && blocked.has(Number(cat.category_id))) {
          blocked.add(cat.id);
          added = true;
        }
      }
    }
  }

  const fullPath = (node: CategoryNode): string => {
    const parts: string[] = [node.name];
    const visited = new Set<number>([node.id]);
    let parentId = node.category_id ? Number(node.category_id) : 0;
    while (parentId > 0 && !visited.has(parentId)) {
      visited.add(parentId);
      const parent = byId.get(parentId);
      if (!parent) break;
      parts.unshift(parent.name);
      parentId = parent.category_id ? Number(parent.category_id) : 0;
    }
    return parts.join(' › ');
  };

  return categories
    .filter((c) => !blocked.has(c.id))
    .map((c) => ({ value: String(c.id), label: fullPath(c) }))
    .sort((a, b) => a.label.localeCompare(b.label));
}
