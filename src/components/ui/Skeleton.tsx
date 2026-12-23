"use client";

/** Shimmer skeleton placeholders (Task 17) — replace raw "লোড হচ্ছে…" text. */
export function Skeleton({ className = "" }: { className?: string }) {
  return (
    <div
      aria-hidden
      className={`animate-pulse rounded-xl bg-muted ${className}`}
    />
  );
}

/** Hero + 2x2 KPI skeleton matching the dashboard layout. */
export function DashboardSkeleton() {
  return (
    <div className="space-y-4" role="status" aria-label="লোড হচ্ছে">
      <Skeleton className="h-44 rounded-2xl bg-emerald-950/80 dark:bg-emerald-950" />
      <div className="flex gap-2 overflow-hidden">
        {Array.from({ length: 5 }).map((_, i) => (
          <Skeleton key={i} className="h-10 w-24 shrink-0 rounded-full" />
        ))}
      </div>
      <div className="grid grid-cols-2 gap-3">
        {Array.from({ length: 4 }).map((_, i) => (
          <Skeleton key={i} className="h-24" />
        ))}
      </div>
      <Skeleton className="h-48" />
    </div>
  );
}

/** Generic page skeleton: header + cards. */
export function PageSkeleton({ cards = 3 }: { cards?: number }) {
  return (
    <div className="space-y-4" role="status" aria-label="লোড হচ্ছে">
      <div className="space-y-2">
        <Skeleton className="h-8 w-44" />
        <Skeleton className="h-4 w-64 max-w-full" />
      </div>
      {Array.from({ length: cards }).map((_, i) => (
        <Skeleton key={i} className="h-28" />
      ))}
    </div>
  );
}
