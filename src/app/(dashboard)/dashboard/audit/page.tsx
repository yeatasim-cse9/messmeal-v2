"use client";

import { useInfiniteQuery } from "@tanstack/react-query";
import { useState } from "react";
import {
  CalendarClock,
  HandCoins,
  Receipt,
  ShieldCheck,
  ShoppingBasket,
  Store,
  Users,
  UtensilsCrossed,
} from "lucide-react";
import { useMess } from "@/components/providers/MessProvider";
import {
  extractChangedFields,
  formatDhakaDateTime,
  type AuditCategory,
  type AuditTone,
} from "@/lib/audit-format";
import { formatMonthLabelBn } from "@/lib/date";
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
  const res = await fetch(url, { credentials: "same-origin" });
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

const TONE_CLASS: Record<AuditTone, string> = {
  neutral: "text-foreground",
  positive: "text-emerald-600 dark:text-emerald-400",
  warning: "text-amber-600 dark:text-amber-400",
  danger: "text-rose-600 dark:text-rose-400",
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

  const items = (query.data?.pages.flatMap((p) => p.items) ?? []).filter(
    (i) => pill !== "month_mess" || i.category === "month" || i.category === "mess",
  );

  return (
    <div className="mx-auto w-full max-w-3xl space-y-4 p-4">
      <h1 className="text-xl font-semibold">অডিট লগ</h1>

      <div className="flex items-start gap-3 rounded-xl border border-emerald-500/40 bg-emerald-500/10 p-4">
        <ShieldCheck className="mt-0.5 h-5 w-5 shrink-0 text-emerald-600 dark:text-emerald-400" />
        <p className="text-sm">
          সার্ভার-সুরক্ষিত Audit Log — কোনো সদস্য বা ম্যানেজার এই ইতিহাস মুছতে বা
          বদলাতে পারবেন না।
        </p>
      </div>

      <div className="flex flex-wrap gap-2">
        {PILLS.map((p) => (
          <button
            key={p.key}
            onClick={() => setPill(p.key)}
            className={cn(
              "rounded-full border px-3 py-1 text-sm",
              pill === p.key
                ? "bg-primary text-primary-foreground"
                : "bg-background hover:bg-muted",
            )}
          >
            {p.label}
          </button>
        ))}
      </div>

      <div className="flex flex-wrap items-center gap-2">
        <button
          onClick={() => setScopeMonth(true)}
          className={cn(
            "rounded-lg border px-3 py-1.5 text-sm",
            scopeMonth ? "bg-primary text-primary-foreground" : "hover:bg-muted",
          )}
        >
          শুধু {formatMonthLabelBn(selectedMonth)}
        </button>
        <button
          onClick={() => setScopeMonth(false)}
          className={cn(
            "rounded-lg border px-3 py-1.5 text-sm",
            !scopeMonth ? "bg-primary text-primary-foreground" : "hover:bg-muted",
          )}
        >
          সব সময়ের ইতিহাস
        </button>
        <input
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          placeholder="খুঁজুন…"
          className="min-w-40 flex-1 rounded-lg border bg-background px-3 py-1.5 text-sm"
        />
      </div>

      {query.isLoading ? (
        <p className="text-sm text-muted-foreground">লোড হচ্ছে…</p>
      ) : query.isError ? (
        <p className="text-sm text-rose-600">{(query.error as Error).message}</p>
      ) : items.length === 0 ? (
        <p className="text-sm text-muted-foreground">কোনো ইতিহাস পাওয়া যায়নি।</p>
      ) : (
        <ol className="space-y-3">
          {items.map((item) => {
            const Icon = CATEGORY_ICON[item.category] ?? Receipt;
            const diffs = extractChangedFields(item.before, item.after);
            const open = openId === item.id;
            return (
              <li key={item.id} className="rounded-xl border bg-card p-4">
                <div className="flex items-start gap-3">
                  <span className="rounded-lg bg-muted p-2">
                    <Icon className="h-4 w-4" />
                  </span>
                  <div className="min-w-0 flex-1">
                    <p className={cn("font-medium", TONE_CLASS[item.tone])}>
                      {item.labelBn}
                    </p>
                    <p className="mt-1 flex flex-wrap items-center gap-2 text-xs text-muted-foreground">
                      <span className="rounded-full bg-muted px-2 py-0.5">
                        কে করেছেন: {item.actor?.name ?? "অজানা"}
                      </span>
                      <span>{formatDhakaDateTime(item.createdAt)}</span>
                    </p>
                    {diffs.length > 0 && (
                      <button
                        onClick={() => setOpenId(open ? null : item.id)}
                        className="mt-2 text-sm text-primary underline-offset-2 hover:underline"
                      >
                        পরিবর্তন দেখুন {open ? "▲" : "▼"}
                      </button>
                    )}
                    {open && diffs.length > 0 && (
                      <table className="mt-2 w-full text-sm">
                        <thead>
                          <tr className="text-left text-xs text-muted-foreground">
                            <th className="py-1 pr-2">ক্ষেত্র</th>
                            <th className="py-1 pr-2">আগে</th>
                            <th className="py-1">পরে</th>
                          </tr>
                        </thead>
                        <tbody>
                          {diffs.map((d) => (
                            <tr key={d.field} className="border-t">
                              <td className="py-1 pr-2 font-mono text-xs">{d.field}</td>
                              <td className="py-1 pr-2 tabular-nums">{d.beforeText}</td>
                              <td className="py-1 tabular-nums">→ {d.afterText}</td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    )}
                  </div>
                </div>
              </li>
            );
          })}
        </ol>
      )}

      {query.hasNextPage && (
        <button
          onClick={() => void query.fetchNextPage()}
          disabled={query.isFetchingNextPage}
          className="w-full rounded-lg border py-2 text-sm hover:bg-muted disabled:opacity-50"
        >
          {query.isFetchingNextPage ? "লোড হচ্ছে…" : "আরও ইতিহাস দেখুন"}
        </button>
      )}
    </div>
  );
}
