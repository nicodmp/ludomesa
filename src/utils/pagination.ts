export const DEFAULT_COLLECTION_PAGE_SIZE = 20;

export type PaginationToken = number | 'ellipsis';

export function resolvePageSize(
  currentPage: number,
  itemsLength: number,
  totalCount: number,
  previousPageSize: number,
): number {
  if (currentPage === 1 && itemsLength > 0 && totalCount > itemsLength) {
    return itemsLength;
  }
  return previousPageSize > 0 ? previousPageSize : DEFAULT_COLLECTION_PAGE_SIZE;
}

export function computeTotalPages(
  totalCount: number,
  itemsLength: number,
  currentPage: number,
  pageSize: number,
): number {
  const safePageSize = Math.max(1, pageSize);
  const safeTotal = Number.isFinite(totalCount) && totalCount > 0 ? totalCount : 0;

  if (currentPage === 1 && itemsLength > 0 && safeTotal <= itemsLength) {
    return 1;
  }

  const effectiveTotal = Math.max(safeTotal, (Math.max(1, currentPage) - 1) * safePageSize + itemsLength);
  if (effectiveTotal <= 0) return 1;
  return Math.max(1, Math.ceil(effectiveTotal / safePageSize));
}

export function getPageRange(
  currentPage: number,
  itemsLength: number,
  totalCount: number,
  pageSize: number,
): { start: number; end: number; total: number } {
  if (itemsLength <= 0) {
    return { start: 0, end: 0, total: Math.max(0, totalCount || 0) };
  }
  const safePage = Math.max(1, currentPage);
  const safePageSize = Math.max(1, pageSize);
  const start = (safePage - 1) * safePageSize + 1;
  const end = start + itemsLength - 1;
  const total = Math.max(totalCount || 0, end);
  return { start, end, total };
}

export function getVisiblePageNumbers(currentPage: number, totalPages: number): PaginationToken[] {
  if (totalPages <= 1) return [1];
  if (totalPages <= 7) {
    return Array.from({ length: totalPages }, (_, idx) => idx + 1);
  }

  const safeCurrent = Math.min(Math.max(1, currentPage), totalPages);
  const pages = new Set<number>([1, totalPages]);

  const start = Math.max(2, safeCurrent - 1);
  const end = Math.min(totalPages - 1, safeCurrent + 1);

  if (safeCurrent <= 3) {
    pages.add(2);
    pages.add(3);
    pages.add(4);
  } else if (safeCurrent >= totalPages - 2) {
    pages.add(totalPages - 3);
    pages.add(totalPages - 2);
    pages.add(totalPages - 1);
  } else {
    for (let p = start; p <= end; p++) {
      pages.add(p);
    }
  }

  const sorted = Array.from(pages).sort((a, b) => a - b);
  const result: PaginationToken[] = [];

  for (let i = 0; i < sorted.length; i++) {
    const pageNum = sorted[i];
    if (i > 0 && pageNum - sorted[i - 1] > 1) {
      result.push('ellipsis');
    }
    result.push(pageNum);
  }

  return result;
}
