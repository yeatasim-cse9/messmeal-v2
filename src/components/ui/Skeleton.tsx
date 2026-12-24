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

/** Deposits page skeleton: header + 3 KPI cards + form/ledger columns. */
export function DepositsSkeleton() {
  return (
    <div className="space-y-4" role="status" aria-label="লোড হচ্ছে">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="space-y-2">
          <Skeleton className="h-8 w-32" />
          <Skeleton className="h-4 w-72 max-w-full" />
        </div>
        <Skeleton className="h-10 w-36 rounded-full" />
      </div>
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-3">
        <Skeleton className="h-28 rounded-2xl" />
        <Skeleton className="h-28 rounded-2xl" />
        <Skeleton className="col-span-2 h-28 rounded-2xl lg:col-span-1" />
      </div>
      <div className="grid gap-6 lg:grid-cols-[400px_1fr] lg:items-start">
        <Skeleton className="h-96 rounded-2xl" />
        <div className="space-y-3">
          <Skeleton className="h-11 rounded-full" />
          <Skeleton className="h-32 rounded-2xl" />
          <Skeleton className="h-32 rounded-2xl" />
        </div>
      </div>
    </div>
  );
}

function HeaderKpiSkeleton() {
  return (
    <>
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="space-y-2">
          <Skeleton className="h-8 w-40" />
          <Skeleton className="h-4 w-72 max-w-full" />
          <div className="flex gap-2">
            <Skeleton className="h-6 w-24 rounded-full" />
            <Skeleton className="h-6 w-20 rounded-full" />
          </div>
        </div>
        <Skeleton className="h-11 w-36 rounded-full" />
      </div>
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-3">
        <Skeleton className="h-28 rounded-2xl" />
        <Skeleton className="h-28 rounded-2xl" />
        <Skeleton className="col-span-2 h-28 rounded-2xl lg:col-span-1" />
      </div>
    </>
  );
}

/** Meals page skeleton: header + 3 KPI + tab bar + member grid. */
export function MealsSkeleton() {
  return (
    <div className="space-y-4" role="status" aria-label="লোড হচ্ছে">
      <HeaderKpiSkeleton />
      <Skeleton className="h-11 rounded-full" />
      <div className="grid grid-cols-1 gap-3 xl:grid-cols-2">
        {Array.from({ length: 4 }).map((_, i) => (
          <Skeleton key={i} className="h-36 rounded-2xl" />
        ))}
      </div>
    </div>
  );
}

/** Expenses page skeleton: header + 3 KPI + sticky form/ledger columns. */
export function ExpensesSkeleton() {
  return (
    <div className="space-y-4" role="status" aria-label="লোড হচ্ছে">
      <HeaderKpiSkeleton />
      <div className="grid gap-6 lg:grid-cols-[400px_1fr] lg:items-start">
        <Skeleton className="h-[28rem] rounded-2xl" />
        <div className="space-y-3">
          <Skeleton className="h-11 rounded-full" />
          <Skeleton className="h-32 rounded-2xl" />
          <Skeleton className="h-32 rounded-2xl" />
          <Skeleton className="h-32 rounded-2xl" />
        </div>
      </div>
    </div>
  );
}

/** Bills page skeleton: header + 3 KPI + sticky form/cards columns. */
export function BillsSkeleton() {
  return (
    <div className="space-y-4" role="status" aria-label="লোড হচ্ছে">
      <HeaderKpiSkeleton />
      <div className="grid gap-6 lg:grid-cols-[400px_1fr] lg:items-start">
        <Skeleton className="h-96 rounded-2xl" />
        <div className="space-y-3">
          <Skeleton className="h-11 rounded-full" />
          <Skeleton className="h-32 rounded-2xl" />
          <Skeleton className="h-32 rounded-2xl" />
        </div>
      </div>
    </div>
  );
}

/** Members page skeleton: header + 3 KPI + form/list columns. */
export function MembersSkeleton() {
  return (
    <div className="space-y-4" role="status" aria-label="লোড হচ্ছে">
      <HeaderKpiSkeleton />
      <Skeleton className="h-20 rounded-2xl" />
      <div className="grid gap-6 lg:grid-cols-[380px_1fr] lg:items-start">
        <Skeleton className="h-80 rounded-2xl" />
        <div className="space-y-3">
          <Skeleton className="h-11 rounded-full" />
          <Skeleton className="h-28 rounded-2xl" />
          <Skeleton className="h-28 rounded-2xl" />
          <Skeleton className="h-28 rounded-2xl" />
        </div>
      </div>
    </div>
  );
}

/** Summary page skeleton: header + 4 KPI + ledger + settlement. */
export function SummarySkeleton() {
  return (
    <div className="space-y-4" role="status" aria-label="লোড হচ্ছে">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="space-y-2">
          <Skeleton className="h-8 w-44" />
          <Skeleton className="h-4 w-64 max-w-full" />
        </div>
        <Skeleton className="h-11 w-36 rounded-full" />
      </div>
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        {Array.from({ length: 4 }).map((_, i) => (
          <Skeleton key={i} className="h-28 rounded-2xl" />
        ))}
      </div>
      <Skeleton className="h-64 rounded-2xl" />
      <Skeleton className="h-40 rounded-2xl" />
      <Skeleton className="h-32 rounded-2xl" />
    </div>
  );
}

/** Audit page skeleton: header + filter bar + timeline cards. */
export function AuditSkeleton() {
  return (
    <div className="space-y-4" role="status" aria-label="লোড হচ্ছে">
      <div className="space-y-2">
        <Skeleton className="h-8 w-36" />
        <Skeleton className="h-4 w-80 max-w-full" />
        <Skeleton className="h-6 w-28 rounded-full" />
      </div>
      <Skeleton className="h-24 rounded-2xl" />
      <Skeleton className="h-11 rounded-full" />
      {Array.from({ length: 4 }).map((_, i) => (
        <Skeleton key={i} className="h-28 rounded-2xl" />
      ))}
    </div>
  );
}

/** Billing page skeleton: header + hero + plan cards + payment form. */
export function BillingSkeleton() {
  return (
    <div className="space-y-4" role="status" aria-label="লোড হচ্ছে">
      <div className="space-y-2">
        <Skeleton className="h-8 w-44" />
        <Skeleton className="h-4 w-80 max-w-full" />
      </div>
      <Skeleton className="h-32 rounded-2xl" />
      <Skeleton className="h-11 rounded-xl" />
      <div className="grid gap-3 md:grid-cols-2">
        <Skeleton className="h-48 rounded-2xl" />
        <Skeleton className="h-48 rounded-2xl" />
      </div>
      <Skeleton className="h-72 rounded-2xl" />
      <Skeleton className="h-32 rounded-2xl" />
    </div>
  );
}

/** Settings page skeleton: header + section cards. */
export function SettingsSkeleton() {
  return (
    <div className="space-y-4" role="status" aria-label="লোড হচ্ছে">
      <div className="space-y-2">
        <Skeleton className="h-8 w-52" />
        <Skeleton className="h-4 w-80 max-w-full" />
      </div>
      {Array.from({ length: 4 }).map((_, i) => (
        <Skeleton key={i} className="h-44 rounded-2xl" />
      ))}
    </div>
  );
}

/** Admin payments skeleton: header + 3 KPI + tabs + request cards. */
export function AdminSkeleton() {
  return (
    <div className="space-y-4" role="status" aria-label="লোড হচ্ছে">
      <div className="space-y-2">
        <Skeleton className="h-8 w-64 max-w-full" />
        <Skeleton className="h-4 w-80 max-w-full" />
      </div>
      <div className="grid grid-cols-3 gap-3">
        {Array.from({ length: 3 }).map((_, i) => (
          <Skeleton key={i} className="h-24 rounded-2xl" />
        ))}
      </div>
      <Skeleton className="h-11 rounded-xl" />
      {Array.from({ length: 3 }).map((_, i) => (
        <Skeleton key={i} className="h-36 rounded-2xl" />
      ))}
    </div>
  );
}
