"use client";

import { useQuery } from "@tanstack/react-query";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect } from "react";
import {
  DailyMealsBarChart,
  DailyMealsSparkline,
  ExpenseBreakdownBar,
} from "@/components/charts/MessCharts";
import { useMess } from "@/components/providers/MessProvider";
import { formatMonthLabelBn, getPrevMonthKey } from "@/lib/date";
import { formatBDT } from "@/lib/money";
import type { MonthSummary } from "@/services/month-summary.service";

async function fetchSummary(
  messId: string,
  monthKey: string,
): Promise<MonthSummary> {
  const res = await fetch(
    `/api/messes/${messId}/months/${monthKey}/summary`,
    { credentials: "same-origin" },
  );
  const data = (await res.json().catch(() => ({}))) as MonthSummary & {
    error?: { message?: string };
  };
  if (!res.ok) throw new Error(data.error?.message ?? "হিসাব লোড হয়নি");
  return data;
}

const card =
  "rounded-xl border bg-card p-4 text-card-foreground shadow-sm tabular-nums";

export default function DashboardPage() {
  const router = useRouter();
  const { messes, activeMess, activeMessId, selectedMonth, isLoading } =
    useMess();
  const prevMonth = getPrevMonthKey(selectedMonth);

  useEffect(() => {
    if (!isLoading && messes.length === 0) router.replace("/onboarding");
  }, [isLoading, messes.length, router]);

  const summaryQuery = useQuery({
    queryKey: ["summary", activeMessId, selectedMonth],
    enabled: !!activeMessId,
    queryFn: () => fetchSummary(activeMessId!, selectedMonth),
  });
  const prevQuery = useQuery({
    queryKey: ["summary", activeMessId, prevMonth],
    enabled: !!activeMessId,
    queryFn: () => fetchSummary(activeMessId!, prevMonth),
  });

  if (isLoading) return <p>লোড হচ্ছে…</p>;
  if (messes.length === 0) return <p>অনবোর্ডিংয়ে নেওয়া হচ্ছে…</p>;
  if (!activeMessId) return <p>আগে একটি মেস বেছে নিন।</p>;
  if (summaryQuery.isLoading || !summaryQuery.data)
    return <p>হিসাব লোড হচ্ছে…</p>;
  if (summaryQuery.isError)
    return (
      <p className="rounded-md border border-destructive/40 bg-destructive/10 px-4 py-3 text-sm">
        {(summaryQuery.error as Error).message}
      </p>
    );

  const { ledger, month } = summaryQuery.data;
  const locked = month.status === "locked";
  const privileged =
    activeMess?.role === "manager" || activeMess?.role === "co_manager";

  const prevRate = prevQuery.data?.ledger.mealRatePaisa ?? 0;
  const deltaPaisa =
    prevRate > 0 && ledger.mealRatePaisa > 0
      ? ledger.mealRatePaisa - prevRate
      : null;

  const quickActions = privileged
    ? [
        { href: "/dashboard/meals", label: "মিল এন্ট্রি" },
        { href: "/dashboard/expenses", label: "খরচ যোগ" },
        { href: "/dashboard/deposits", label: "জমা" },
        { href: "/dashboard/bills", label: "বিল" },
      ]
    : [
        { href: "/dashboard/meals", label: "আমার মিল" },
        { href: "/dashboard/deposits", label: "জমা সাবমিট" },
      ];

  return (
    <div className="space-y-4">
      <div>
        <h1 className="text-2xl font-bold">{activeMess?.name}</h1>
        <p className="mt-1 text-sm text-muted-foreground">
          {formatMonthLabelBn(selectedMonth)} · সদস্য{" "}
          {activeMess?.activeMemberCount ?? ledger.members.length} জন
          {locked && (
            <span className="ml-2 rounded-full bg-amber-500/15 px-2 py-0.5 text-xs font-semibold text-amber-700 dark:text-amber-400">
              মাস লক করা
            </span>
          )}
        </p>
      </div>

      {/* Mobile sticky verdict strip */}
      <div className="sticky top-[57px] z-10 grid grid-cols-3 gap-2 rounded-xl border bg-card/95 p-3 text-center shadow-sm backdrop-blur tabular-nums md:hidden">
        <div>
          <p className="text-[11px] text-muted-foreground">Meal Rate</p>
          <p className="font-bold">
            {formatBDT(Math.round(ledger.mealRatePaisa), { decimals: 2 })}
          </p>
        </div>
        <div>
          <p className="text-[11px] text-muted-foreground">নগদ</p>
          <p
            className={`font-bold ${ledger.cashInHandPaisa < 0 ? "text-rose-600 dark:text-rose-400" : ""}`}
          >
            {formatBDT(ledger.cashInHandPaisa)}
          </p>
        </div>
        <div>
          <p className="text-[11px] text-muted-foreground">বাকি</p>
          <p
            className={`font-bold ${ledger.bakiDuePaisa > 0 ? "text-amber-600 dark:text-amber-400" : "text-emerald-600 dark:text-emerald-400"}`}
          >
            {formatBDT(ledger.bakiDuePaisa)}
          </p>
        </div>
      </div>

      {/* Quick actions */}
      <div className="flex flex-wrap gap-2">
        {quickActions.map((a) => (
          <Link
            key={a.href + a.label}
            href={a.href}
            className="rounded-md bg-primary px-4 py-2 text-sm font-semibold text-primary-foreground hover:opacity-90"
          >
            {a.label}
          </Link>
        ))}
        <Link
          href="/dashboard/summary"
          className="rounded-md border px-4 py-2 text-sm font-semibold hover:bg-accent"
        >
          মাসিক সারাংশ
        </Link>
      </div>

      {/* Bento KPI grid */}
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <section className={`${card} col-span-2 row-span-2`}>
          <div className="flex flex-wrap items-start justify-between gap-2">
            <div>
              <p className="text-sm font-medium text-muted-foreground">
                Meal Rate
              </p>
              <p className="mt-1 text-3xl font-bold sm:text-4xl">
                {formatBDT(Math.round(ledger.mealRatePaisa), { decimals: 2 })}
                <span className="text-base font-medium text-muted-foreground">
                  {" "}
                  / মিল
                </span>
              </p>
              <p className="mt-1 text-xs text-muted-foreground">
                বাজার ÷ মোট মিল
              </p>
            </div>
            <div className="flex flex-col items-end gap-1">
              {locked && (
                <span className="rounded-full bg-amber-500/15 px-2 py-0.5 text-xs font-semibold text-amber-700 dark:text-amber-400">
                  লক করা মাস
                </span>
              )}
              {deltaPaisa !== null && (
                <span
                  className={`rounded-full px-2 py-0.5 text-xs font-semibold ${
                    deltaPaisa > 0
                      ? "bg-rose-500/10 text-rose-600 dark:text-rose-400"
                      : deltaPaisa < 0
                        ? "bg-emerald-500/10 text-emerald-600 dark:text-emerald-400"
                        : "bg-muted text-muted-foreground"
                  }`}
                >
                  গত মাসের চেয়ে {deltaPaisa > 0 ? "+" : deltaPaisa < 0 ? "−" : ""}
                  {formatBDT(Math.abs(Math.round(deltaPaisa)), { decimals: 2 })}
                  /মিল
                </span>
              )}
            </div>
          </div>
          <div className="mt-4">
            <DailyMealsSparkline dailyMeals={ledger.dailyMeals} />
          </div>
        </section>

        <section className={card}>
          <p className="text-sm text-muted-foreground">হাতে নগদ (Mess Fund)</p>
          <p
            className={`mt-1 text-2xl font-bold ${ledger.cashInHandPaisa < 0 ? "text-rose-600 dark:text-rose-400" : ""}`}
          >
            {formatBDT(ledger.cashInHandPaisa)}
          </p>
        </section>

        <section className={card}>
          <p className="text-sm text-muted-foreground">মোট জমা</p>
          <p className="mt-1 text-2xl font-bold">
            {formatBDT(ledger.totalDepositsPaisa)}
          </p>
          {ledger.pendingDepositsPaisa > 0 && (
            <Link
              href="/dashboard/deposits"
              className="mt-2 inline-block rounded-full bg-amber-500/15 px-2 py-0.5 text-xs font-semibold text-amber-700 dark:text-amber-400"
            >
              পেন্ডিং {formatBDT(ledger.pendingDepositsPaisa)} — যাচাই করুন
            </Link>
          )}
        </section>

        <section className={card}>
          <p className="text-sm text-muted-foreground">মোট মিল</p>
          <p className="mt-1 text-2xl font-bold">{ledger.totalMeals}</p>
        </section>

        <section className={card}>
          <p className="text-sm text-muted-foreground">বাজার খরচ</p>
          <p className="mt-1 text-2xl font-bold">
            {formatBDT(ledger.foodCostPaisa)}
          </p>
        </section>

        <section
          className={`${card} col-span-2 lg:col-span-4 ${
            ledger.bakiDuePaisa > 0
              ? "border-amber-500/40 bg-amber-500/5"
              : "border-emerald-500/30 bg-emerald-500/5"
          }`}
        >
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <p className="text-sm text-muted-foreground">দোকানে বাকি</p>
              <p
                className={`mt-1 text-2xl font-bold ${
                  ledger.bakiDuePaisa > 0
                    ? "text-amber-700 dark:text-amber-400"
                    : "text-emerald-600 dark:text-emerald-400"
                }`}
              >
                {formatBDT(ledger.bakiDuePaisa)}
                {ledger.bakiDuePaisa === 0 && (
                  <span className="ml-2 text-sm font-medium">
                    কোনো বাকি নেই ✓
                  </span>
                )}
              </p>
            </div>
            {ledger.bakiDuePaisa > 0 && (
              <Link
                href="/dashboard/expenses"
                className="rounded-md border px-3 py-1.5 text-sm font-semibold hover:bg-accent"
              >
                বাকি শোধ করুন
              </Link>
            )}
          </div>
        </section>
      </div>

      {ledger.cashInHandPaisa < 0 && (
        <p className="rounded-md border border-rose-500/40 bg-rose-500/10 px-4 py-3 text-sm font-medium text-rose-700 dark:text-rose-300">
          সতর্কতা: হাতে নগদ ঋণাত্মক ({formatBDT(ledger.cashInHandPaisa)}) —
          ফান্ডের চেয়ে বেশি খরচ হয়ে গেছে, জমা তোলা দরকার।
        </p>
      )}

      {/* Charts row */}
      <div className="grid gap-3 lg:grid-cols-2">
        <section className={card}>
          <h2 className="mb-3 font-semibold">খরচের ভাগ</h2>
          <ExpenseBreakdownBar
            foodCostPaisa={ledger.foodCostPaisa}
            utilityTotalPaisa={ledger.utilityTotalPaisa}
            otherCostPaisa={ledger.otherCostPaisa}
          />
        </section>
        <section className={card}>
          <h2 className="mb-3 font-semibold">দৈনিক মিল (সাম্প্রতিক ১৪ দিন)</h2>
          <DailyMealsBarChart dailyMeals={ledger.dailyMeals} />
        </section>
      </div>

      {/* Members at a glance */}
      <section className={card}>
        <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
          <h2 className="font-semibold">সদস্যদের অবস্থা এক নজরে</h2>
          {ledger.reconciliationDeltaPaisa === 0 ? (
            <span className="rounded-full bg-emerald-500/10 px-2.5 py-1 text-xs font-semibold text-emerald-700 dark:text-emerald-400">
              হিসাব যাচাইকৃত ✓
            </span>
          ) : (
            <span className="rounded-full bg-rose-500/10 px-2.5 py-1 text-xs font-semibold text-rose-700 dark:text-rose-400">
              হিসাব মিলছে না ({formatBDT(ledger.reconciliationDeltaPaisa)})
            </span>
          )}
        </div>
        {ledger.members.length === 0 ? (
          <p className="text-sm text-muted-foreground">
            এই মাসে এখনো কোনো সদস্য নেই।
          </p>
        ) : (
          <ul className="divide-y">
            {ledger.members.map((m) => (
              <li
                key={m.memberId}
                className="flex flex-wrap items-center gap-3 py-2.5"
              >
                <span
                  aria-hidden
                  className="flex size-9 shrink-0 items-center justify-center rounded-full bg-accent font-bold text-accent-foreground"
                >
                  {(m.displayName ?? "স").slice(0, 1)}
                </span>
                <span className="min-w-28 flex-1">
                  <span className="block font-medium">
                    {m.displayName ?? "সদস্য"}
                  </span>
                  <span className="block text-xs text-muted-foreground">
                    মিল {m.meals} · জমা {formatBDT(m.depositPaisa)} · খরচের
                    ভাগ {formatBDT(m.totalDebitPaisa)}
                  </span>
                </span>
                <span
                  className={`text-right font-bold ${
                    m.balancePaisa > 0
                      ? "text-emerald-600 dark:text-emerald-400"
                      : m.balancePaisa < 0
                        ? "text-rose-600 dark:text-rose-400"
                        : "text-muted-foreground"
                  }`}
                >
                  {formatBDT(Math.abs(m.balancePaisa))}
                  <span className="block text-xs font-medium">
                    {m.balancePaisa > 0
                      ? "ফেরত পাবেন"
                      : m.balancePaisa < 0
                        ? "দিতে হবে"
                        : "হিসাব মিলে গেছে"}
                  </span>
                </span>
              </li>
            ))}
          </ul>
        )}
      </section>
    </div>
  );
}
