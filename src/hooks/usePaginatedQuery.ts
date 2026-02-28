import { useState } from "react";
import { useQuery } from "@tanstack/react-query";

interface UsePaginatedQueryOptions<T> {
  queryKey: string[];
  queryFn: (range: { from: number; to: number }) => Promise<{ data: T[]; count: number }>;
  pageSize?: number;
}

export function usePaginatedQuery<T>({ queryKey, queryFn, pageSize = 25 }: UsePaginatedQueryOptions<T>) {
  const [page, setPage] = useState(0);

  const from = page * pageSize;
  const to = from + pageSize - 1;

  const { data, isLoading, ...rest } = useQuery({
    queryKey: [...queryKey, page, pageSize],
    queryFn: () => queryFn({ from, to }),
  });

  const totalPages = Math.ceil((data?.count ?? 0) / pageSize);

  return {
    data: data?.data ?? [],
    count: data?.count ?? 0,
    page,
    setPage,
    pageSize,
    totalPages,
    isLoading,
    hasNext: page < totalPages - 1,
    hasPrev: page > 0,
    ...rest,
  };
}
