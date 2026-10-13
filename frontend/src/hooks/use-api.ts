import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query"
import type { AxiosResponse } from "axios"

function isAxiosResponse<T>(value: AxiosResponse<T> | T): value is AxiosResponse<T> {
  return value !== null && typeof value === "object" && "data" in value && "status" in value
}

export function unwrapPaginated<T>(data: unknown): T[] {
  if (Array.isArray(data)) return data as T[]
  if (data && typeof data === "object" && Array.isArray((data as any).items)) return (data as any).items as T[]
  return []
}

/**
 * react-query's refetchInterval also accepts a function, which is how a caller
 * polls until a terminal state ("keep checking while the payment is pending,
 * stop once it settles") without managing its own setInterval.
 */
export type RefetchIntervalOption =
  | number
  | false
  | ((query: { state: { data: any } }) => number | false | undefined)

/**
 * Retry predicate that skips 4xx: a 404/403/400 is a definitive answer, so
 * retrying only delays the message the user needs (and the query spends that
 * window in a data-less `pending` state). Transport/5xx failures still retry.
 */
export function retryUnlessClientError(failureCount: number, error: unknown): boolean {
  const status = (error as { response?: { status?: number } } | undefined)?.response?.status
  if (typeof status === "number" && status >= 400 && status < 500) return false
  return failureCount < 2
}

export function useApiQuery<TData = unknown>(
  key: unknown[],
  fetcher: () => Promise<AxiosResponse<TData> | TData>,
  options?: {
    enabled?: boolean
    staleTime?: number
    refetchInterval?: RefetchIntervalOption
    retry?: number | boolean | ((failureCount: number, error: unknown) => boolean)
  },
) {
  return useQuery({
    queryKey: key,
    queryFn: async () => {
      const res = await fetcher()
      return (isAxiosResponse(res) ? res.data : res) as TData
    },
    enabled: options?.enabled,
    staleTime: options?.staleTime ?? 30 * 1000,
    refetchInterval: options?.refetchInterval,
    retry: options?.retry,
  })
}

export function useApiMutation<TVars = void, TData = unknown>(
  mutator: (vars: TVars) => Promise<AxiosResponse<TData>>,
  options?: {
    onSuccess?: (data: TData, vars: TVars) => void;
    onError?: (error: unknown, vars: TVars) => void;
    invalidate?: unknown[][];
  },
) {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: async (vars: TVars) => {
      const res = await mutator(vars)
      return res.data as TData
    },
    onSuccess: (data: TData, vars: TVars) => {
      if (options?.invalidate) {
        for (const key of options.invalidate) {
          queryClient.invalidateQueries({ queryKey: key })
        }
      }
      options?.onSuccess?.(data, vars)
    },
    onError: (error, vars: TVars) => {
      options?.onError?.(error, vars)
    },
  })
}
