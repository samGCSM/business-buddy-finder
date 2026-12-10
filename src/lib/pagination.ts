export const PAGE_SIZES = [25, 50, 100, "all"] as const;
export type PageSize = typeof PAGE_SIZES[number];
export const DEFAULT_PAGE_SIZE: PageSize = 50;
export const readPageSize = (value: string | null): PageSize =>
  value === "all" ? "all" : PAGE_SIZES.includes(Number(value) as PageSize) ? Number(value) as PageSize : DEFAULT_PAGE_SIZE;

export function paginate<T>(items: T[], requestedPage = 1, size: PageSize = DEFAULT_PAGE_SIZE) {
  const pageCount = size === "all" ? 1 : Math.max(1, Math.ceil(items.length / size));
  const page = Math.max(1, Math.min(pageCount, Number.isFinite(requestedPage) ? Math.floor(requestedPage) : 1));
  const start = size === "all" ? 0 : (page - 1) * size;
  const rows = size === "all" ? items : items.slice(start, start + size);
  return { rows, page, pageCount, total: items.length, from: items.length ? start + 1 : 0, to: start + rows.length };
}

export function togglePageSelection(selected: Set<string>, pageIds: string[]) {
  const next = new Set(selected);
  const remove = pageIds.length > 0 && pageIds.every(id => next.has(id));
  for (const id of pageIds) remove ? next.delete(id) : next.add(id);
  return next;
}

/** Stable ordered batches avoid the API's 1,000-row response cap. */
export async function loadAllPages<T>(fetchBatch: (from: number, to: number) => Promise<T[]>, batchSize = 1000): Promise<T[]> {
  const rows: T[] = [];
  for (let from = 0; ; from += batchSize) {
    const batch = await fetchBatch(from, from + batchSize - 1);
    rows.push(...batch);
    if (batch.length < batchSize) return rows;
  }
}
