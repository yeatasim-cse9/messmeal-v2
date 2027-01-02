/** Task 38 pure performance helpers (unit-tested, no server imports). */
export const ACTIVE_MESS_STORAGE_KEY = "messmeal-active-mess";
export const QUERY_DEFAULTS = {
  staleTime: 60_000,
  gcTime: 10 * 60_000,
  refetchOnWindowFocus: false,
  refetchOnReconnect: true,
  retry: 1,
} as const;

/** Read-only requests may verify the session locally (no revocation round-trip). */
export function isReadOnlyRequest(req?: { method?: string } | null): boolean {
  if (!req) return true;
  const m = (req.method ?? "GET").toUpperCase();
  return m === "GET" || m === "HEAD";
}
/** Mutations keep full revocation checking. */
export function checkRevokedFor(req?: { method?: string } | null): boolean {
  return !isReadOnlyRequest(req);
}

export interface PrefetchTarget { queryKey: unknown[]; url: string }
/** Primary API per nav route — keys MUST match the page useQuery keys. */
export function prefetchTargetFor(
  href: string, messId: string, monthKey: string,
): PrefetchTarget | null {
  const base = `/api/messes/${messId}/months/${monthKey}`;
  switch (href) {
    case "/dashboard":
    case "/dashboard/summary":
      return { queryKey: ["summary", messId, monthKey], url: `${base}/summary` };
    case "/dashboard/meals":
      return { queryKey: ["meals", messId, monthKey], url: `${base}/meals` };
    case "/dashboard/expenses":
      return { queryKey: ["expenses", messId, monthKey], url: `${base}/expenses` };
    case "/dashboard/bills":
      return { queryKey: ["bills", messId, monthKey], url: `${base}/bills` };
    case "/dashboard/deposits":
      return { queryKey: ["deposits", messId, monthKey], url: `${base}/deposits` };
    case "/dashboard/members":
      return { queryKey: ["members", messId], url: `/api/messes/${messId}/members?includeLeft=true` };
    default:
      return null;
  }
}

/** Bytes saved by stripping receiptImage from a list payload (measurement). */
export function receiptPayloadSaving(rows: Array<{ receiptImage?: string | null }>): {
  beforeBytes: number; afterBytes: number; savedPct: number;
} {
  const beforeBytes = JSON.stringify(rows).length;
  const afterBytes = JSON.stringify(
    rows.map((r) => ({ ...r, receiptImage: undefined, hasReceipt: !!r.receiptImage })),
  ).length;
  return {
    beforeBytes, afterBytes,
    savedPct: beforeBytes ? Math.round((1 - afterBytes / beforeBytes) * 1000) / 10 : 0,
  };
}

/**
 * placeholderData that keeps previous data only within the same mess
 * (month switch stays smooth) and never across messes — switching mess
 * must never show the old mess's numbers under the new mess's name.
 * Query keys are [name, messId, monthKey?], so index 1 is the messId.
 */
export function keepPreviousMonthOnly<T>(activeMessId: string | null) {
  return (
    prev: T | undefined,
    prevQuery?: { queryKey: readonly unknown[] },
  ): T | undefined =>
    prevQuery?.queryKey[1] === activeMessId ? prev : undefined;
}
