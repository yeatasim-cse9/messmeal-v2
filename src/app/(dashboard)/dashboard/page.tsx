"use client";

import { useQuery } from "@tanstack/react-query";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import {
  DailyMealsBarChart,
  DailyMealsSparkline,
  ExpenseBreakdownBar,
} from "@/components/charts/MessCharts";
import { useMess } from "@/components/providers/MessProvider";
import { keepPreviousMonthOnly } from "@/lib/perf";
import { formatMonthLabelBn, getDhakaTodayISO, getPrevMonthKey, toBnDigits } from "@/lib/date";
import { calculateMemberMonthProjection } from "@/lib/projection";
import { DashboardSkeleton } from "@/components/ui/Skeleton";
import { BarChart3, Lock, ShoppingBasket, Users, UtensilsCrossed, Wallet, Zap } from "lucide-react";
import { formatBDT } from "@/lib/money";
import type { MonthSummary } from "@/services/month-summary.service";
import { MemberBreakdownModal } from "@/components/summary/MemberBreakdownModal";
import type { MemberLedgerRow } from "@/services/accounting";
import { ReceiptText } from "lucide-react";

async function fetchSummary(
  messId: string,
  monthKey: string,
): Promise<MonthSummary> {
  const res = await fetch(
    `/api/messes/${messId}/months/${monthKey}/summary`,
    { credentials: "same-origin", cache: "no-store" },
  );
  const data = (await res.json().catch(() => ({}))) as MonthSummary & {
    error?: { message?: string };
  };
  if (!res.ok) throw new Error(data.error?.message ?? "হিসাব লোড হয়নি");
  return data;
}

const card =
  "rounded-2xl border bg-card p-4 text-card-foreground shadow-xs tabular-nums";

export default function DashboardPage() {
  const router = useRouter();
  const { messes, activeMess, activeMessId, selectedMonth, isLoading } =
    useMess();
  const [breakdownMember, setBreakdownMember] =
    useState<MemberLedgerRow | null>(null);
  const prevMonth = getPrevMonthKey(selectedMonth);

  useEffect(() => {
    if (!isLoading && messes.length === 0) router.replace("/onboarding");
  }, [isLoading, messes.length, router]);

  const summaryQuery = useQuery({
    queryKey: ["summary", activeMessId, selectedMonth],
    enabled: !!activeMessId,
    queryFn: () => fetchSummary(activeMessId!, selectedMonth),
    placeholderData: keepPreviousMonthOnly(activeMessId),
  });
  const prevQuery = useQuery({
    queryKey: ["summary", activeMessId, prevMonth],
    enabled: !!activeMessId,
    queryFn: () => fetchSummary(activeMessId!, prevMonth),
    placeholderData: keepPreviousMonthOnly(activeMessId),
  });

  if (isLoading) return <DashboardSkeleton />;
  if (messes.length === 0) return <p>অনবোর্ডিংয়ে নেওয়া হচ্ছে…</p>;
  if (!activeMessId) return <p>আগে একটি মেস বেছে নিন।</p>;
  if (summaryQuery.isLoading || !summaryQuery.data)
    return <DashboardSkeleton />;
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

  const myRow = summaryQuery.data.myMembershipId
    ? ledger.members.find((m) => m.memberId === summaryQuery.data.myMembershipId)
    : undefined;
  const projection = myRow
    ? calculateMemberMonthProjection({
        monthKey: selectedMonth,
        monthStatus: month.status,
        todayIso: getDhakaTodayISO(),
        memberMeals: myRow.meals,
        mealRatePaisa: ledger.mealRatePaisa,
        memberCurrentBalancePaisa: myRow.balancePaisa,
      })
    : null;

  const prevRate = prevQuery.data?.ledger.mealRatePaisa ?? 0;
  const deltaPaisa =
    prevRate > 0 && ledger.mealRatePaisa > 0
      ? ledger.mealRatePaisa - prevRate
      : null;

  const quickActions = privileged
    ? [
        { href: "/dashboard/meals", label: "+ মিল", icon: UtensilsCrossed, chip: "bg-emerald-500/10 text-emerald-600 dark:text-emerald-400" },
        { href: "/dashboard/expenses", label: "+ বাজার", icon: ShoppingBasket, chip: "bg-amber-500/10 text-amber-600 dark:text-amber-400" },
        { href: "/dashboard/deposits", label: "+ জমা", icon: Wallet, chip: "bg-sky-500/10 text-sky-600 dark:text-sky-400" },
        { href: "/dashboard/bills", label: "+ বিল", icon: Zap, chip: "bg-violet-500/10 text-violet-600 dark:text-violet-400" },
      ]
    : [
        { href: "/dashboard/meals", label: "+ মিল", icon: UtensilsCrossed, chip: "bg-emerald-500/10 text-emerald-600 dark:text-emerald-400" },
        { href: "/dashboard/deposits", label: "+ জমা", icon: Wallet, chip: "bg-sky-500/10 text-sky-600 dark:text-sky-400" },
      ];

  return (
    <div className="space-y-4">
      <section className="relative overflow-hidden rounded-2xl bg-gradient-to-br from-emerald-950 via-emerald-900 to-teal-900 p-5 text-white shadow-md tabular-nums">
        <div aria-hidden className="pointer-events-none absolute -right-16 -top-20 size-56 rounded-xl bg-emerald-400/20 blur-3xl" />
        <div className="relative">
          <div className="flex flex-wrap items-start justify-between gap-2">
            <div className="min-w-0">
              <h1 className="truncate text-lg font-bold">{activeMess?.name}</h1>
              <p className="text-sm text-emerald-100/80">{formatMonthLabelBn(selectedMonth)}</p>
            </div>
            <div className="flex flex-col items-end gap-1">
              {locked && (
                <span className="inline-flex items-center gap-1 rounded-full bg-amber-400/20 px-2.5 py-1 text-xs font-semibold text-amber-200">
                  <Lock className="size-3" /> মাস লক করা
                </span>
              )}
              {deltaPaisa !== null && (
                <span className={`rounded-full px-2.5 py-1 text-xs font-semibold ${deltaPaisa > 0 ? "bg-rose-400/20 text-rose-200" : deltaPaisa < 0 ? "bg-emerald-400/20 text-emerald-200" : "bg-white/10 text-emerald-100"}`}>
                  গত মাসের চেয়ে {deltaPaisa > 0 ? "+" : deltaPaisa < 0 ? "−" : ""}
                  {formatBDT(Math.abs(Math.round(deltaPaisa)), { decimals: 2 })}/মিল
                </span>
              )}
            </div>
          </div>
          <p className="mt-4 text-sm font-medium text-emerald-100/80">মিল রেট · বাজার ÷ মোট মিল</p>
          <p className="mt-1 text-4xl font-bold tracking-tight">
            {formatBDT(Math.round(ledger.mealRatePaisa), { decimals: 2 })}
            <span className="text-base font-medium text-emerald-100/80"> / মিল</span>
          </p>
          <div className="mt-3">
            <DailyMealsSparkline dailyMeals={ledger.dailyMeals} variant="dark" />
          </div>
          <div className="mt-4 grid grid-cols-3 divide-x divide-white/10 rounded-2xl bg-white/10 backdrop-blur">
            <div className="p-3 text-center">
              <p className="text-[11px] text-emerald-100/80">হাতে নগদ</p>
              <p className={`mt-0.5 truncate font-bold ${ledger.cashInHandPaisa < 0 ? "text-rose-300" : ""}`}>{formatBDT(ledger.cashInHandPaisa)}</p>
            </div>
            <div className="p-3 text-center">
              <p className="text-[11px] text-emerald-100/80">দোকানে বাকি</p>
              <p className={`mt-0.5 truncate font-bold ${ledger.bakiDuePaisa > 0 ? "text-amber-300" : "text-emerald-300"}`}>{formatBDT(ledger.bakiDuePaisa)}</p>
            </div>
            <div className="p-3 text-center">
              <p className="text-[11px] text-emerald-100/80">মোট মিল</p>
              <p className="mt-0.5 truncate font-bold">{ledger.totalMeals}</p>
            </div>
          </div>
        </div>
      </section>

      {myRow && (
        <section className={card} aria-label="আমার হিসাব">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h2 className="font-semibold">আমার হিসাব</h2>
            <span className="flex flex-wrap items-center gap-2">
              <span className={`rounded-full px-2.5 py-1 text-xs font-semibold ${myRow.balancePaisa > 0 ? "bg-emerald-500/10 text-emerald-700 dark:text-emerald-400" : myRow.balancePaisa < 0 ? "bg-rose-500/10 text-rose-700 dark:text-rose-400" : "bg-muted text-muted-foreground"}`}>
                {myRow.balancePaisa > 0 ? "পাবেন" : myRow.balancePaisa < 0 ? "দেবেন" : "মিলে গেছে"}
              </span>
              <button type="button" onClick={() => setBreakdownMember(myRow)}
                className="flex min-h-10 items-center gap-1.5 rounded-xl border px-3.5 text-xs font-semibold active:scale-[0.98] transition-all duration-150 hover:bg-accent">
                <ReceiptText aria-hidden className="size-3.5" /> বিস্তারিত রসিদ
              </button>
            </span>
          </div>
          <div className="mt-3 grid grid-cols-3 gap-3 text-center">
            <div className="min-w-0">
              <p className="text-xs text-muted-foreground">মোট জমা</p>
              <p className="truncate font-bold">{formatBDT(myRow.depositPaisa)}</p>
            </div>
            <div className="min-w-0">
              <p className="text-xs text-muted-foreground">আজ পর্যন্ত খরচ</p>
              <p className="truncate font-bold">{formatBDT(myRow.totalDebitPaisa)}</p>
            </div>
            <div className="min-w-0">
              <p className="text-xs text-muted-foreground">আজকের ব্যালেন্স</p>
              <p className={`truncate font-bold ${myRow.balancePaisa > 0 ? "text-emerald-600 dark:text-emerald-400" : myRow.balancePaisa < 0 ? "text-rose-600 dark:text-rose-400" : ""}`}>{formatBDT(Math.abs(myRow.balancePaisa))}</p>
            </div>
          </div>
          {projection && (
            <div className="mt-3 flex flex-wrap items-center gap-2 rounded-xl bg-muted/60 px-3 py-2.5 text-sm tabular-nums">
              <span className="rounded-xl bg-amber-500/15 px-2 py-0.5 text-xs font-semibold text-amber-700 dark:text-amber-400">আনুমানিক</span>
              <span>
                মিলের হার {formatBDT(Math.round(ledger.mealRatePaisa), { decimals: 2 })}/মিল · দৈনিক গড় {toBnDigits(projection.dailyAvgMeals.toFixed(1))} মিল — মাস শেষে{" "}
                {projection.projectedEndBalancePaisa > 0
                  ? <>আরও প্রায় <span className="font-bold text-emerald-600 dark:text-emerald-400">{formatBDT(projection.projectedEndBalancePaisa)} পেতে পারেন</span></>
                  : projection.projectedEndBalancePaisa < 0
                    ? <>প্রায় <span className="font-bold text-rose-600 dark:text-rose-400">{formatBDT(Math.abs(projection.projectedEndBalancePaisa))} দিতে হতে পারে</span></>
                    : <span className="font-bold">হিসাব মিলে যেতে পারে</span>}
              </span>
            </div>
          )}
        </section>
      )}

      <div className="flex flex-wrap gap-2 pb-1">
        {quickActions.map(({ href, label, icon: Icon, chip }) => (
          <Link key={href + label} href={href}
            className="flex min-h-11 shrink-0 items-center gap-2 rounded-xl border bg-card py-1.5 pl-1.5 pr-4 text-sm font-semibold active:scale-[0.97] transition-transform duration-100 shadow-xs">
            <span className={`flex size-8 items-center justify-center rounded-full ${chip}`}><Icon className="size-4" /></span>
            {label}
          </Link>
        ))}
        <Link href="/dashboard/summary"
          className="flex min-h-11 shrink-0 items-center gap-2 rounded-xl border bg-card py-1.5 pl-1.5 pr-4 text-sm font-semibold active:scale-[0.97] transition-transform duration-100 shadow-xs">
          <span className="flex size-8 items-center justify-center rounded-full bg-violet-500/10 text-violet-600 dark:text-violet-400"><BarChart3 className="size-4" /></span>
          সারাংশ
        </Link>
      </div>

      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        {[
          { label: "মোট জমা", value: formatBDT(ledger.totalDepositsPaisa), icon: Wallet, chip: "bg-emerald-500/10 text-emerald-600 dark:text-emerald-400" },
          { label: "বাজার খরচ", value: formatBDT(ledger.foodCostPaisa), icon: ShoppingBasket, chip: "bg-amber-500/10 text-amber-600 dark:text-amber-400" },
          { label: "ইউটিলিটি ও অন্যান্য", value: formatBDT(ledger.utilityTotalPaisa + ledger.otherCostPaisa), icon: Zap, chip: "bg-sky-500/10 text-sky-600 dark:text-sky-400" },
          { label: "সদস্য", value: `${activeMess?.activeMemberCount ?? ledger.members.length} জন`, icon: Users, chip: "bg-violet-500/10 text-violet-600 dark:text-violet-400" },
        ].map(({ label, value, icon: Icon, chip }) => (
          <section key={label} className={card}>
            <span className={`flex size-9 items-center justify-center rounded-full ${chip}`}><Icon className="size-4" /></span>
            <p className="mt-2.5 text-sm text-muted-foreground">{label}</p>
            <p className="mt-0.5 truncate text-xl font-bold">{value}</p>
          </section>
        ))}
      </div>
      {summaryQuery.data.pendingExpensesCount > 0 && (
        <Link href="/dashboard/expenses" className="block rounded-2xl border border-amber-500/40 bg-amber-500/10 px-4 py-3 text-sm font-semibold text-amber-800 shadow-xs dark:text-amber-300">
          পেন্ডিং বাজার খরচ {formatBDT(summaryQuery.data.pendingExpensesPaisa)} — যাচাই করুন
        </Link>
      )}
      {ledger.pendingDepositsPaisa > 0 && (
        <Link href="/dashboard/deposits" className="block rounded-2xl border border-amber-500/40 bg-amber-500/10 px-4 py-3 text-sm font-semibold text-amber-800 shadow-xs dark:text-amber-300">
          পেন্ডিং জমা {formatBDT(ledger.pendingDepositsPaisa)} — যাচাই করুন
        </Link>
      )}
      {ledger.bakiDuePaisa > 0 && (
        <div className="flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-amber-500/40 bg-amber-500/5 px-4 py-3 shadow-xs tabular-nums">
          <p className="text-sm">দোকানে বাকি <span className="font-bold text-amber-700 dark:text-amber-400">{formatBDT(ledger.bakiDuePaisa)}</span></p>
          <Link href="/dashboard/expenses" className="flex min-h-10 items-center rounded-xl border bg-card px-4 text-sm font-semibold active:scale-[0.98] transition-all duration-150 shadow-xs">বাকি শোধ করুন</Link>
        </div>
      )}
      {ledger.cashInHandPaisa < 0 && (
        <p className="rounded-2xl border border-rose-500/40 bg-rose-500/10 px-4 py-3 text-sm font-medium text-rose-700 shadow-xs dark:text-rose-300">
          সতর্কতা: হাতে নগদ ঋণাত্মক ({formatBDT(ledger.cashInHandPaisa)}) — ফান্ডের চেয়ে বেশি খরচ হয়ে গেছে, জমা তোলা দরকার।
        </p>
      )}

      <div className="grid gap-3 lg:grid-cols-2">
        <section className={card}>
          <h2 className="mb-3 font-semibold">খরচের ভাগ</h2>
          <ExpenseBreakdownBar foodCostPaisa={ledger.foodCostPaisa} utilityTotalPaisa={ledger.utilityTotalPaisa} otherCostPaisa={ledger.otherCostPaisa} />
        </section>
        <section className={card}>
          <h2 className="mb-3 font-semibold">দৈনিক মিল (সাম্প্রতিক ১৪ দিন)</h2>
          <DailyMealsBarChart dailyMeals={ledger.dailyMeals} />
        </section>
      </div>

      <section className={card}>
        <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
          <h2 className="font-semibold">সদস্যদের অবস্থা এক নজরে</h2>
          {ledger.reconciliationDeltaPaisa === 0 ? (
            <span className="rounded-full bg-emerald-500/10 px-2.5 py-1 text-xs font-semibold text-emerald-700 dark:text-emerald-400">হিসাব যাচাইকৃত ✓</span>
          ) : (
            <span className="rounded-full bg-rose-500/10 px-2.5 py-1 text-xs font-semibold text-rose-700 dark:text-rose-400">হিসাব মিলছে না ({formatBDT(ledger.reconciliationDeltaPaisa)})</span>
          )}
        </div>
        {ledger.members.length === 0 ? (
          <p className="text-sm text-muted-foreground">এই মাসে এখনো কোনো সদস্য নেই।</p>
        ) : (
          <ul className="divide-y">
            {ledger.members.map((m, i) => {
              const tints = ["bg-emerald-500/10 text-emerald-700 dark:text-emerald-300", "bg-amber-500/10 text-amber-700 dark:text-amber-300", "bg-sky-500/10 text-sky-700 dark:text-sky-300", "bg-violet-500/10 text-violet-700 dark:text-violet-300", "bg-rose-500/10 text-rose-700 dark:text-rose-300"];
              return (
                <li key={m.memberId}>
                  <button type="button" onClick={() => setBreakdownMember(m)}
                    aria-label={`${m.displayName ?? "সদস্য"}-এর বিস্তারিত রসিদ দেখুন`}
                    className={`flex min-h-10 w-full min-w-0 items-center gap-3 rounded-xl py-3 text-left transition-transform duration-100 hover:bg-accent/60 active:scale-[0.97] ${m.memberId === summaryQuery.data.myMembershipId ? "bg-emerald-500/5 px-2" : ""}`}>
                  <span aria-hidden className={`flex size-10 shrink-0 items-center justify-center rounded-full font-bold ${tints[i % tints.length]}`}>
                    {(m.displayName ?? "স").slice(0, 1)}
                  </span>
                  <span className="min-w-0 flex-1">
                    <span className="block truncate font-medium">{m.displayName ?? "সদস্য"}</span>
                    <span className="block truncate text-xs text-muted-foreground">মিল {toBnDigits(m.meals)} · জমা {formatBDT(m.depositPaisa)}</span>
                  </span>
                  <span className="shrink-0 text-right">
                    <span className={`block font-bold ${m.balancePaisa > 0 ? "text-emerald-600 dark:text-emerald-400" : m.balancePaisa < 0 ? "text-rose-600 dark:text-rose-400" : "text-muted-foreground"}`}>
                      {formatBDT(Math.abs(m.balancePaisa))}
                    </span>
                    <span className={`mt-0.5 inline-block rounded-xl px-2 py-0.5 text-[11px] font-semibold ${m.balancePaisa > 0 ? "bg-emerald-500/10 text-emerald-700 dark:text-emerald-400" : m.balancePaisa < 0 ? "bg-rose-500/10 text-rose-700 dark:text-rose-400" : "bg-muted text-muted-foreground"}`}>
                      {m.balancePaisa > 0 ? "পাবেন" : m.balancePaisa < 0 ? "দেবেন" : "মিলে গেছে"}
                    </span>
                  </span>
                  </button>
                </li>
              );
            })}
          </ul>
        )}
      </section>

      {breakdownMember && (
        <MemberBreakdownModal
          member={{
            ...breakdownMember,
            mealRatePaisa: ledger.mealRatePaisa,
            monthLabel: formatMonthLabelBn(selectedMonth),
            messName: activeMess?.name,
          }}
          onClose={() => setBreakdownMember(null)}
        />
      )}
    </div>
  );
}
