"use client";

import { useInfiniteQuery, useQuery } from "@tanstack/react-query";
import { useMemo, useState } from "react";
import {
  AlertCircle,
  CalendarClock,
  ChevronDown,
  Clock,
  HandCoins,
  History,
  Receipt,
  RefreshCw,
  Search,
  ShieldCheck,
  ShoppingBasket,
  Store,
  Users,
  UtensilsCrossed,
  X,
} from "lucide-react";
import { useMess } from "@/components/providers/MessProvider";
import { PageHeader } from "@/components/ui/Primitives";
import { AuditSkeleton } from "@/components/ui/Skeleton";
import {
  extractChangedFields,
  formatDhakaDateTime,
  getAuditDiffKind,
  type AuditCategory,
  type AuditTone,
} from "@/lib/audit-format";
import { formatMonthLabelBn, toBnDigits } from "@/lib/date";
import type { PublicMembership } from "@/lib/mess-types";
import { cn } from "@/lib/utils";

interface AuditItem {
  id: string;
  action: string;
  labelBn: string;
  category: Exclude<AuditCategory, "all">;
  tone: AuditTone;
  entityType: string;
  actor: { id: string | null; name: string; email: string } | null;
  before: unknown;
  after: unknown;
  createdAt: string;
}
interface AuditPage {
  items: AuditItem[];
  nextCursor: string | null;
  hasMore: boolean;
}

async function api<T>(url: string): Promise<T> {
  const res = await fetch(url, { credentials: "same-origin", cache: "no-store" });
  const data = (await res.json().catch(() => ({}))) as T & {
    error?: { message?: string };
  };
  if (!res.ok) throw new Error(data.error?.message ?? "কিছু একটা ভুল হয়েছে");
  return data;
}

const PILLS: Array<{ key: AuditCategory | "month_mess"; label: string }> = [
  { key: "all", label: "সব" },
  { key: "meal", label: "মিল" },
  { key: "expense", label: "খরচ ও বাকি" },
  { key: "bill", label: "বিল" },
  { key: "deposit", label: "জমা" },
  { key: "member", label: "সদস্য" },
  { key: "month_mess", label: "মাস ও মেস" },
];

const CATEGORY_ICON: Record<string, typeof Receipt> = {
  meal: UtensilsCrossed,
  expense: ShoppingBasket,
  bill: Receipt,
  deposit: HandCoins,
  member: Users,
  month: CalendarClock,
  mess: Store,
};

const CATEGORY_LABEL: Record<string, string> = {
  meal: "মিল",
  expense: "খরচ ও বাকি",
  bill: "বিল",
  deposit: "জমা",
  member: "সদস্য",
  month: "মাস",
  mess: "মেস",
};

const TONE_TEXT: Record<AuditTone, string> = {
  neutral: "text-foreground",
  positive: "text-emerald-600 dark:text-emerald-400",
  warning: "text-amber-600 dark:text-amber-400",
  danger: "text-rose-600 dark:text-rose-400",
};

const TONE_ICON: Record<AuditTone, string> = {
  neutral: "bg-muted text-muted-foreground",
  positive: "bg-emerald-500/10 text-emerald-600 dark:text-emerald-400",
  warning: "bg-amber-500/10 text-amber-600 dark:text-amber-400",
  danger: "bg-rose-500/10 text-rose-600 dark:text-rose-400",
};

export default function AuditPage() {
  const { activeMessId, selectedMonth } = useMess();
  const [pill, setPill] = useState<AuditCategory | "month_mess">("all");
  const [scopeMonth, setScopeMonth] = useState(true);
  const [search, setSearch] = useState("");
  const [openId, setOpenId] = useState<string | null>(null);

  // "মাস ও মেস" pill covers two API categories; fetch all and narrow client-side.
  const apiCategory = pill === "month_mess" ? "all" : pill;
  const query = useInfiniteQuery({
    queryKey: ["audit", activeMessId, apiCategory, scopeMonth ? selectedMonth : "all", search],
    enabled: !!activeMessId,
    initialPageParam: null as string | null,
    queryFn: ({ pageParam }) => {
      const p = new URLSearchParams({ category: apiCategory, limit: "30" });
      if (scopeMonth) p.set("monthKey", selectedMonth);
      if (search.trim()) p.set("q", search.trim());
      if (pageParam) p.set("cursor", pageParam);
      return api<AuditPage>(`/api/messes/${activeMessId}/audit?${p}`);
    },
    getNextPageParam: (last) => last.nextCursor ?? undefined,
  });

  // Member names resolve paidByMemberId/memberId etc. so raw ObjectIds
  // never render; unresolved ids are omitted by extractChangedFields.
  const membersQuery = useQuery({
    queryKey: ["members", activeMessId],
    enabled: !!activeMessId,
    queryFn: () =>
      api<{ members: PublicMembership[] }>(
        `/api/messes/${activeMessId}/members?includeLeft=true`,
      ),
    staleTime: 30_000,
  });
  const memberNames = useMemo(
    () =>
      new Map(
        (membersQuery.data?.members ?? []).map((m) => [m.id, m.displayName]),
      ),
    [membersQuery.data],
  );

  // Server `q` already matches action/entityType case-insensitively; this
  // client pass (same fields plus Bengali label and actor) keeps the visible
  // list consistent with the typed query without changing the API contract.
  const q = search.trim().toLowerCase();
  const items = (query.data?.pages.flatMap((p) => p.items) ?? [])
    .filter(
      (i) => pill !== "month_mess" || i.category === "month" || i.category === "mess",
    )
    .filter(
      (i) =>
        !q ||
        [i.labelBn, i.action, i.entityType, i.actor?.name ?? "", i.actor?.email ?? ""].some(
          (v) => v.toLowerCase().includes(q),
        ),
    );

  const hasFilters = pill !== "all" || q !== "" || !scopeMonth;
  const clearFilters = () => {
    setPill("all");
    setSearch("");
    setScopeMonth(true);
  };

  return (
    <div className="w-full min-w-0 space-y-4">
      <PageHeader
        title="অডিট লগ"
        subtitle="প্রতিটি পরিবর্তন, সময় ও আগে-পরের পার্থক্য — অপরিবর্তনীয় রেকর্ড"
        badges={
          <span className="rounded-full bg-emerald-500/10 px-2.5 py-1 text-xs font-semibold text-emerald-700 dark:text-emerald-300">
            {formatMonthLabelBn(selectedMonth)}
          </span>
        }
      />

      <div className="flex min-w-0 items-start gap-3 rounded-2xl border border-emerald-500/40 bg-emerald-500/10 p-4 shadow-xs">
        <span className="flex size-9 shrink-0 items-center justify-center rounded-full bg-emerald-500/15 text-emerald-600 dark:text-emerald-400">
          <ShieldCheck aria-hidden className="size-4" />
        </span>
        <p className="min-w-0 text-sm">
          সার্ভার-সুরক্ষিত রেকর্ড — কোনো সদস্য বা ম্যানেজার এই ইতিহাস মুছতে বা
          বদলাতে পারবেন না।
        </p>
      </div>

      <div className="relative min-w-0">
        <Search
          aria-hidden
          className="pointer-events-none absolute left-3.5 top-1/2 size-4 -translate-y-1/2 text-muted-foreground"
        />
        <input
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          placeholder="পরিবর্তন বা সদস্যের নাম খুঁজুন…"
          aria-label="অডিট লগ খুঁজুন"
          className="min-h-11 w-full min-w-0 rounded-xl border bg-card pl-10 pr-11 text-sm shadow-xs"
        />
        {search && (
          <button
            type="button"
            aria-label="খোঁজা মুছুন"
            onClick={() => setSearch("")}
            className="absolute right-1 top-1/2 flex min-h-10 min-w-10 -translate-y-1/2 items-center justify-center rounded-xl hover:bg-accent"
          >
            <X aria-hidden className="size-4" />
          </button>
        )}
      </div>

      <div
        className="flex min-w-0 flex-nowrap gap-2 overflow-x-auto no-scrollbar"
        role="group"
        aria-label="পরিবর্তনের ধরন"
      >
        {PILLS.map((p) => (
          <button
            key={p.key}
            type="button"
            aria-pressed={pill === p.key}
            onClick={() => setPill(p.key)}
            className={cn(
              "h-8 shrink-0 whitespace-nowrap rounded-xl px-2.5 text-xs font-semibold active:scale-[0.97] transition-transform duration-100 shadow-xs",
              pill === p.key
                ? "bg-emerald-600 text-white"
                : "border bg-card hover:bg-accent",
            )}
          >
            {p.label}
          </button>
        ))}
      </div>

      <div
        className="grid grid-cols-2 gap-1 rounded-xl bg-muted/70 p-1 sm:max-w-md"
        role="radiogroup"
        aria-label="সময়ের পরিধি"
      >
        {(
          [
            { value: true, label: `শুধু ${formatMonthLabelBn(selectedMonth)}` },
            { value: false, label: "সব সময়ের ইতিহাস" },
          ] as const
        ).map((option) => (
          <button
            key={String(option.value)}
            type="button"
            role="radio"
            aria-checked={scopeMonth === option.value}
            onClick={() => setScopeMonth(option.value)}
            className={cn(
              "min-h-10 min-w-0 truncate rounded-lg px-2 text-sm font-semibold",
              scopeMonth === option.value
                ? "bg-emerald-600 text-white shadow-xs"
                : "text-foreground hover:bg-card/80",
            )}
          >
            {option.label}
          </button>
        ))}
      </div>

      {query.isLoading ? (
        <AuditSkeleton />
      ) : query.isError ? (
        <div className="min-w-0 rounded-2xl border border-rose-500/40 bg-rose-500/10 p-5 text-center shadow-xs">
          <span className="mx-auto flex size-11 items-center justify-center rounded-full bg-rose-500/15 text-rose-600 dark:text-rose-400">
            <AlertCircle aria-hidden className="size-5" />
          </span>
          <p className="mt-3 font-semibold">ইতিহাস আনা যায়নি</p>
          <p className="mt-1 text-sm text-muted-foreground">
            {(query.error as Error).message}
          </p>
          <button
            type="button"
            onClick={() => void query.refetch()}
            className="mt-4 inline-flex min-h-11 items-center gap-1.5 rounded-xl bg-emerald-600 px-5 text-sm font-semibold active:scale-[0.98] transition-all duration-150 text-white shadow-xs"
          >
            <RefreshCw aria-hidden className="size-4" />
            আবার চেষ্টা করুন
          </button>
        </div>
      ) : items.length === 0 ? (
        <div className="min-w-0 rounded-2xl border border-dashed bg-card p-8 text-center shadow-xs">
          <span className="mx-auto flex size-12 items-center justify-center rounded-full bg-emerald-500/10 text-emerald-600 dark:text-emerald-400">
            <History aria-hidden className="size-6" />
          </span>
          <p className="mt-3 font-semibold">কোনো ইতিহাস পাওয়া যায়নি</p>
          <p className="mx-auto mt-1 max-w-sm text-sm text-muted-foreground">
            {q
              ? "খোঁজার সঙ্গে মিলিয়ে কোনো রেকর্ড নেই। অন্য শব্দে খুঁজে দেখুন বা ফিল্টার মুছে ফেলুন।"
              : scopeMonth
                ? "এই মাসে এখনো কোনো পরিবর্তন রেকর্ড হয়নি। মিল, খরচ বা জমায় পরিবর্তন হলেই এখানে দেখা যাবে।"
                : "এখনো কোনো পরিবর্তন রেকর্ড হয়নি। মেসে কোনো পরিবর্তন হলেই এখানে দেখা যাবে।"}
          </p>
          {hasFilters && (
            <button
              type="button"
              onClick={clearFilters}
              className="mt-4 min-h-11 rounded-xl border bg-card px-5 text-sm font-semibold active:scale-[0.98] transition-all duration-150 shadow-xs hover:bg-accent"
            >
              ফিল্টার মুছুন
            </button>
          )}
        </div>
      ) : (
        <>
          <p className="text-xs font-medium text-muted-foreground">
            {toBnDigits(items.length)}টি রেকর্ড দেখানো হচ্ছে
            {scopeMonth
              ? ` · ${formatMonthLabelBn(selectedMonth)}`
              : " · সব সময়ের ইতিহাস"}
          </p>
          <ol className="min-w-0 space-y-3">
            {items.map((item) => {
              const Icon = CATEGORY_ICON[item.category] ?? Receipt;
              const diffs = extractChangedFields(item.before, item.after, {
                memberNames,
              });
              const diffKind = getAuditDiffKind(item.before, item.after);
              const open = openId === item.id;
              return (
                <li
                  key={item.id}
                  className="min-w-0 rounded-2xl border bg-card p-4 shadow-xs"
                >
                  <div className="flex min-w-0 items-start gap-3">
                    <span
                      className={cn(
                        "flex size-10 shrink-0 items-center justify-center rounded-full",
                        TONE_ICON[item.tone],
                      )}
                    >
                      <Icon aria-hidden className="size-4" />
                    </span>
                    <div className="min-w-0 flex-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <p className={cn("min-w-0 font-semibold", TONE_TEXT[item.tone])}>
                          {item.labelBn}
                        </p>
                        <span className="inline-flex min-h-6 shrink-0 items-center rounded-xl bg-muted px-2.5 text-xs font-semibold text-muted-foreground">
                          {CATEGORY_LABEL[item.category] ?? item.category}
                        </span>
                      </div>
                      <p className="mt-2 flex flex-wrap items-center gap-x-3 gap-y-1.5 text-xs text-muted-foreground">
                        <span className="inline-flex min-h-6 items-center rounded-xl bg-muted/70 px-2.5 font-medium">
                          কে করেছেন: {item.actor?.name ?? "অজানা"}
                        </span>
                        <span className="inline-flex items-center gap-1 tabular-nums">
                          <Clock aria-hidden className="size-3.5" />
                          {formatDhakaDateTime(item.createdAt)}
                        </span>
                      </p>
                      {diffs.length > 0 && (
                        <button
                          type="button"
                          aria-expanded={open}
                          onClick={() => setOpenId(open ? null : item.id)}
                          className="mt-3 inline-flex min-h-10 max-w-full flex-nowrap items-center gap-1.5 whitespace-nowrap rounded-xl border px-3 text-[13px] font-semibold sm:px-3.5 sm:text-sm active:scale-[0.98] transition-all duration-150 hover:bg-accent"
                        >
                          {open
                            ? "বিস্তারিত লুকান"
                            : diffKind === "create"
                              ? "বিস্তারিত দেখুন"
                              : diffKind === "delete"
                                ? "মুছে ফেলা তথ্য দেখুন"
                                : "আগে-পরের পার্থক্য দেখুন"}
                          <span className="inline-flex min-h-6 shrink-0 items-center whitespace-nowrap rounded-xl bg-emerald-500/10 px-2 text-xs font-semibold text-emerald-700 dark:text-emerald-400">
                            {toBnDigits(diffs.length)}টি ক্ষেত্র
                          </span>
                          <ChevronDown
                            aria-hidden
                            className={cn("size-4 transition-transform", open && "rotate-180")}
                          />
                        </button>
                      )}
                      {open && diffs.length > 0 && (
                        <div className="mt-3 min-w-0 rounded-xl border bg-muted/30 px-3.5 py-1">
                          {diffKind === "update" ? (
                            <ul className="min-w-0 divide-y">
                              {diffs.map((d) => (
                                <li key={d.field} className="min-w-0 py-3">
                                  <p className="text-xs font-semibold text-muted-foreground">
                                    {d.labelBn}
                                  </p>
                                  <div className="mt-2 min-w-0 space-y-1.5">
                                    <p className="flex min-w-0 items-start gap-2">
                                      <span className="inline-flex min-h-6 w-12 shrink-0 items-center justify-center rounded-xl bg-muted px-2 text-xs font-semibold text-muted-foreground">
                                        আগে
                                      </span>
                                      <span className="min-w-0 flex-1 break-words pt-0.5 text-sm tabular-nums text-rose-600 line-through decoration-rose-400/70 [overflow-wrap:anywhere] dark:text-rose-400">
                                        {d.beforeText}
                                      </span>
                                    </p>
                                    <p className="flex min-w-0 items-start gap-2">
                                      <span className="inline-flex min-h-6 w-12 shrink-0 items-center justify-center rounded-xl bg-muted px-2 text-xs font-semibold text-muted-foreground">
                                        পরে
                                      </span>
                                      <span className="min-w-0 max-w-full whitespace-normal break-words rounded-full bg-emerald-500/10 px-2.5 py-1 text-sm font-semibold tabular-nums text-emerald-700 [overflow-wrap:anywhere] dark:text-emerald-400">
                                        {d.afterText}
                                      </span>
                                    </p>
                                  </div>
                                </li>
                              ))}
                            </ul>
                          ) : (
                            <dl className="min-w-0 divide-y">
                              {diffs.map((d) => (
                                <div
                                  key={d.field}
                                  className="grid min-w-0 grid-cols-1 gap-0.5 py-2.5 sm:grid-cols-[10rem_minmax(0,1fr)] sm:gap-3"
                                >
                                  <dt className="min-w-0 break-words text-xs font-semibold text-muted-foreground sm:pt-0.5 sm:text-sm">
                                    {d.labelBn}
                                  </dt>
                                  <dd className="min-w-0 break-words text-sm font-medium tabular-nums [overflow-wrap:anywhere]">
                                    {diffKind === "delete"
                                      ? d.beforeText
                                      : d.afterText}
                                  </dd>
                                </div>
                              ))}
                            </dl>
                          )}
                        </div>
                      )}
                    </div>
                  </div>
                </li>
              );
            })}
          </ol>
        </>
      )}

      {query.hasNextPage && !query.isLoading && (
        <button
          type="button"
          onClick={() => void query.fetchNextPage()}
          disabled={query.isFetchingNextPage}
          className="min-h-11 w-full rounded-xl border bg-card text-sm font-semibold active:scale-[0.98] transition-all duration-150 shadow-xs hover:bg-accent disabled:opacity-50"
        >
          {query.isFetchingNextPage ? "অপেক্ষা করুন…" : "আরও লোড করুন"}
        </button>
      )}
    </div>
  );
}
