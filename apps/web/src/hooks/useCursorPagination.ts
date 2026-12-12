"use client";

import { useState } from "react";

interface UseCursorPaginationOptions<T> {
  items: T[];
  hasNextPage: boolean;
  isFetchingNextPage: boolean;
  fetchNextPage: () => Promise<unknown>;
  pageSize?: number;
}

/**
 * Chuyển danh sách tải theo cursor (`useInfiniteQuery`) thành phân trang theo số trang
 * cố định (`pageSize` mục/trang, mặc định 10) để dùng với component `Pagination`.
 */
export function useCursorPagination<T>({
  items,
  hasNextPage,
  isFetchingNextPage,
  fetchNextPage,
  pageSize = 10,
}: UseCursorPaginationOptions<T>) {
  const [page, setPage] = useState(1);

  const loadedPages = Math.max(1, Math.ceil(items.length / pageSize));
  const safePage = Math.min(page, loadedPages);
  const pageCount = hasNextPage ? loadedPages + 1 : loadedPages;
  const pagedItems = items.slice((safePage - 1) * pageSize, safePage * pageSize);

  async function goToPage(nextPage: number) {
    if (nextPage < 1) return;
    if (nextPage <= loadedPages) {
      setPage(nextPage);
      return;
    }
    if (hasNextPage && !isFetchingNextPage) {
      await fetchNextPage();
      setPage(nextPage);
    }
  }

  return {
    page: safePage,
    pageCount,
    pagedItems,
    setPage,
    goToPage,
  };
}
