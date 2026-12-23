"use client";

import { PageSkeleton } from "@/components/ui/Skeleton";

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import Link from "next/link";
import { useState } from "react";
import { useMess } from "@/components/providers/MessProvider";
import { formatMonthLabelBn, getNextMonthKey } from "@/lib/date";
import { formatBDT } from "@/lib/money";
import { buildSettlementShareText } from "@/lib/summary-format";
import { cn } from "@/lib/utils";
import type { MonthSummary } from "@/services/month-summary.service";

async function fetchSummary(
  messId: string,
  monthKey: string,
): Promise<MonthSummary> {
  const res = await fetch(`/api/messes/${messId}/months/${monthKey}/summary`, {
    credentials: "same-origin",
  });
  const data = (await res.json().catch(() => ({}))) as MonthSummary & {
    error?: { message?: string };
  };
  if (!res.ok) throw new Error(data.error?.message ?? "হিসাব লোড হয়নি");
  return data;
}

const card =
  "rounded-2xl border bg-card p-4 text-card-foreground shadow-xs tabular-nums print:shadow-none";

type Mode = "fund" | "p2p";

export default function SummaryPage() {
  const { activeMess, activeMessId, selectedMonth, setSelectedMonth } = useMess();
  const queryClient = useQueryClient();
  const [mode, setMode] = useState<Mode>("fund");
  const [toast, setToast] = useState<string | null>(null);
  const [closeOpen, setCloseOpen] = useState(false);
  const [reopenOpen, setReopenOpen] = useState(false);
  const [carryForward, setCarryForward] = useState(true);
  const [ackBaki, setAckBaki] = useState(false);
  const [reopenReason, setReopenReason] = useState("");
  const [nextMonthJump, setNextMonthJump] = useState<string | null>(null);

  const showToast = (msg: string) => {
    setToast(msg);
    setTimeout(() => setToast(null), 2800);
  };

  const invalidateAll = () =>
    queryClient.invalidateQueries({ queryKey: ["summary"] });

  const closeMutation = useMutation({
    mutationFn: async () => {
      const res = await fetch(
        `/api/messes/${activeMessId}/months/${selectedMonth}/close`,
        {
          method: "POST",
          credentials: "same-origin",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ carryForward, acknowledgeBaki: ackBaki }),
        },
      );
      const data = (await res.json().catch(() => ({}))) as {
        nextMonthKey?: string | null;
        error?: { message?: string };
      };
      if (!res.ok) throw new Error(data.error?.message ?? "মাস ক্লোজ হয়নি");
      return data;
    },
    onSuccess: async (data) => {
      setCloseOpen(false);
      await invalidateAll();
      setNextMonthJump(data.nextMonthKey ?? null);
      showToast(
        data.nextMonthKey
          ? `মাস ক্লোজ হয়েছে — ব্যালেন্স ${formatMonthLabelBn(data.nextMonthKey)} মাসে নেওয়া হয়েছে`
          : "মাস ক্লোজ ও লক হয়েছে",
      );
    },
    onError: (e: Error) => showToast(e.message),
  });

  const reopenMutation = useMutation({
    mutationFn: async () => {
      const res = await fetch(
        `/api/messes/${activeMessId}/months/${selectedMonth}/reopen`,
        {
          method: "POST",
          credentials: "same-origin",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ reason: reopenReason }),
        },
      );
      const data = (await res.json().catch(() => ({}))) as {
        error?: { message?: string };
      };
      if (!res.ok) throw new Error(data.error?.message ?? "মাস আনলক হয়নি");
      return data;
    },
    onSuccess: async () => {
      setReopenOpen(false);
      setReopenReason("");
      await invalidateAll();
      showToast("মাস আনলক হয়েছে — কারণ Audit Log-এ রেকর্ড হয়েছে");
    },
    onError: (e: Error) => showToast(e.message),
  });

  const { data, isLoading, isError, error } = useQuery({
    queryKey: ["summary", activeMessId, selectedMonth],
    enabled: !!activeMessId,
    queryFn: () => fetchSummary(activeMessId!, selectedMonth),
  });

  if (!activeMessId) return <p>আগে একটি মেস বেছে নিন।</p>;
  if (isLoading || !data) return <PageSkeleton />;
  if (isError)
    return (
      <p className="rounded-md border border-destructive/40 bg-destructive/10 px-4 py-3 text-sm">
        {(error as Error).message}
      </p>
    );

  const { ledger, month, fundSettlement, minCashFlowSettlement } = data;
  const transfers = mode === "fund" ? fundSettlement : minCashFlowSettlement;
  const monthLabel = formatMonthLabelBn(selectedMonth);

  const totals = ledger.members.reduce(
    (acc, m) => ({
      opening: acc.opening + m.openingBalancePaisa,
      meals: Math.round((acc.meals + m.meals) * 100) / 100,
      food: acc.food + m.foodCostPaisa,
      utility: acc.utility + m.utilitySharePaisa,
      other: acc.other + m.otherSharePaisa,
      credit: acc.credit + m.totalCreditPaisa,
      balance: acc.balance + m.balancePaisa,
    }),
    { opening: 0, meals: 0, food: 0, utility: 0, other: 0, credit: 0, balance: 0 },
  );

  const copyShareText = async () => {
    const text = buildSettlementShareText({
      messName: activeMess?.name ?? "মেস",
      monthLabel,
      mealRatePaisa: ledger.mealRatePaisa,
      totalMeals: ledger.totalMeals,
      cashInHandPaisa: ledger.cashInHandPaisa,
      bakiDuePaisa: ledger.bakiDuePaisa,
      transfers: transfers.map((t) => ({
        from: t.fromLabel,
        to: t.toLabel,
        amountPaisa: t.amountPaisa,
      })),
      mode,
    });
    try {
      await navigator.clipboard.writeText(text);
      showToast("শেয়ার টেক্সট কপি হয়েছে — গ্রুপে পেস্ট করুন");
    } catch {
      showToast("কপি করা যায়নি, আবার চেষ্টা করুন");
    }
  };

  const balanceCell = (balancePaisa: number) => (
    <span
      className={`font-bold ${
        balancePaisa > 0
          ? "text-emerald-600 dark:text-emerald-400"
          : balancePaisa < 0
            ? "text-rose-600 dark:text-rose-400"
            : "text-muted-foreground"
      }`}
    >
      {formatBDT(Math.abs(balancePaisa))}
      <span className="block text-xs font-medium">
        {balancePaisa > 0
          ? "ফেরত পাবেন"
          : balancePaisa < 0
            ? "দিতে হবে"
            : "মিলে গেছে"}
      </span>
    </span>
  );

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div>
          <h1 className="text-2xl font-bold">মাসিক সারাংশ</h1>
          <p className="mt-1 text-sm text-muted-foreground">
            {activeMess?.name} · {monthLabel} · Meal Rate{" "}
            {formatBDT(Math.round(ledger.mealRatePaisa), { decimals: 2 })}/মিল
            {month.status === "locked" && (
              <span className="ml-2 rounded-full bg-amber-500/15 px-2 py-0.5 text-xs font-semibold text-amber-700 dark:text-amber-400">
                লক করা মাস
              </span>
            )}
          </p>
        </div>
        <button
          type="button"
          onClick={() => window.print()}
          className="rounded-md border px-4 py-2 text-sm font-semibold hover:bg-accent print:hidden"
        >
          Print / PDF
        </button>
      </div>

      {toast && (
        <p className="flex flex-wrap items-center gap-3 rounded-md border bg-accent px-4 py-2.5 text-sm font-medium text-accent-foreground print:hidden">
          {toast}
          {nextMonthJump && (
            <button
              type="button"
              onClick={() => {
                setSelectedMonth(nextMonthJump);
                setNextMonthJump(null);
              }}
              className="rounded-md bg-primary px-3 py-1 text-xs font-semibold text-primary-foreground"
            >
              {formatMonthLabelBn(nextMonthJump)} মাসে যান
            </button>
          )}
        </p>
      )}

      {/* Full accounting table (desktop) */}
      <section className={`${card} hidden overflow-x-auto md:block`}>
        <table className="w-full text-sm">
          <thead>
            <tr className="border-b text-left text-muted-foreground">
              <th className="py-2 pr-2 font-medium">সদস্য</th>
              <th className="py-2 pr-2 text-right font-medium">ওপেনিং</th>
              <th className="py-2 pr-2 text-right font-medium">মিল</th>
              <th className="py-2 pr-2 text-right font-medium">খাবার</th>
              <th className="py-2 pr-2 text-right font-medium">ইউটিলিটি</th>
              <th className="py-2 pr-2 text-right font-medium">অন্যান্য</th>
              <th className="py-2 pr-2 text-right font-medium">মোট ক্রেডিট</th>
              <th className="py-2 text-right font-medium">নিট ব্যালেন্স</th>
            </tr>
          </thead>
          <tbody className="divide-y">
            {ledger.members.map((m) => (
              <tr key={m.memberId}>
                <td className="py-2.5 pr-2 font-medium">
                  {m.displayName ?? "সদস্য"}
                </td>
                <td className="py-2.5 pr-2 text-right">
                  {formatBDT(m.openingBalancePaisa)}
                </td>
                <td className="py-2.5 pr-2 text-right">{m.meals}</td>
                <td className="py-2.5 pr-2 text-right">
                  {formatBDT(m.foodCostPaisa)}
                </td>
                <td className="py-2.5 pr-2 text-right">
                  {formatBDT(m.utilitySharePaisa)}
                </td>
                <td className="py-2.5 pr-2 text-right">
                  {formatBDT(m.otherSharePaisa)}
                </td>
                <td className="py-2.5 pr-2 text-right">
                  {formatBDT(m.totalCreditPaisa)}
                </td>
                <td className="py-2.5 text-right">
                  {balanceCell(m.balancePaisa)}
                </td>
              </tr>
            ))}
          </tbody>
          <tfoot>
            <tr className="border-t-2 font-bold">
              <td className="py-2.5 pr-2">মোট</td>
              <td className="py-2.5 pr-2 text-right">
                {formatBDT(totals.opening)}
              </td>
              <td className="py-2.5 pr-2 text-right">{totals.meals}</td>
              <td className="py-2.5 pr-2 text-right">
                {formatBDT(totals.food)}
              </td>
              <td className="py-2.5 pr-2 text-right">
                {formatBDT(totals.utility)}
              </td>
              <td className="py-2.5 pr-2 text-right">
                {formatBDT(totals.other)}
              </td>
              <td className="py-2.5 pr-2 text-right">
                {formatBDT(totals.credit)}
              </td>
              <td className="py-2.5 text-right">
                {formatBDT(totals.balance)}
              </td>
            </tr>
          </tfoot>
        </table>
      </section>

      {/* Card list (mobile) */}
      <section className="space-y-3 md:hidden">
        {ledger.members.map((m) => (
          <article key={m.memberId} className={card}>
            <div className="flex items-start justify-between gap-2">
              <h2 className="font-semibold">{m.displayName ?? "সদস্য"}</h2>
              {balanceCell(m.balancePaisa)}
            </div>
            <dl className="mt-2 grid grid-cols-2 gap-x-3 gap-y-1 text-sm text-muted-foreground">
              <div className="flex justify-between">
                <dt>ওপেনিং</dt>
                <dd className="text-foreground">
                  {formatBDT(m.openingBalancePaisa)}
                </dd>
              </div>
              <div className="flex justify-between">
                <dt>মিল</dt>
                <dd className="text-foreground">{m.meals}</dd>
              </div>
              <div className="flex justify-between">
                <dt>খাবার</dt>
                <dd className="text-foreground">
                  {formatBDT(m.foodCostPaisa)}
                </dd>
              </div>
              <div className="flex justify-between">
                <dt>ইউটিলিটি</dt>
                <dd className="text-foreground">
                  {formatBDT(m.utilitySharePaisa)}
                </dd>
              </div>
              <div className="flex justify-between">
                <dt>অন্যান্য</dt>
                <dd className="text-foreground">
                  {formatBDT(m.otherSharePaisa)}
                </dd>
              </div>
              <div className="flex justify-between">
                <dt>মোট ক্রেডিট</dt>
                <dd className="text-foreground">
                  {formatBDT(m.totalCreditPaisa)}
                </dd>
              </div>
            </dl>
          </article>
        ))}
      </section>

      {/* Reconciliation proof */}
      <section
        className={`${card} ${
          ledger.reconciliationDeltaPaisa === 0
            ? "border-emerald-500/30 bg-emerald-500/5"
            : "border-rose-500/40 bg-rose-500/5"
        }`}
      >
        <h2 className="font-semibold">
          হিসাবের প্রমাণ{" "}
          {ledger.reconciliationDeltaPaisa === 0 ? (
            <span className="text-emerald-600 dark:text-emerald-400">
              — হিসাব যাচাইকৃত ✓
            </span>
          ) : (
            <span className="text-rose-600 dark:text-rose-400">
              — পার্থক্য {formatBDT(ledger.reconciliationDeltaPaisa)}
            </span>
          )}
        </h2>
        <p className="mt-2 text-sm">
          সবার ব্যালেন্সের যোগফল = হাতে নগদ − দোকানে বাকি
        </p>
        <p className="mt-1 text-lg font-bold">
          {formatBDT(ledger.totalMemberBalancePaisa)} ={" "}
          {formatBDT(ledger.cashInHandPaisa)} −{" "}
          {formatBDT(ledger.bakiDuePaisa)}
        </p>
      </section>

      {/* Dual settlement */}
      <section className={card}>
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="font-semibold">সেটেলমেন্ট</h2>
          <div
            className="flex rounded-md border p-0.5 print:hidden"
            role="tablist"
            aria-label="সেটেলমেন্ট পদ্ধতি"
          >
            <button
              type="button"
              role="tab"
              aria-selected={mode === "fund"}
              onClick={() => setMode("fund")}
              className={cn(
                "rounded px-3 py-1.5 text-sm font-medium",
                mode === "fund"
                  ? "bg-primary text-primary-foreground"
                  : "hover:bg-accent",
              )}
            >
              মেস ফান্ড ভিত্তিক
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={mode === "p2p"}
              onClick={() => setMode("p2p")}
              className={cn(
                "rounded px-3 py-1.5 text-sm font-medium",
                mode === "p2p"
                  ? "bg-primary text-primary-foreground"
                  : "hover:bg-accent",
              )}
            >
              সরাসরি P2P (ন্যূনতম লেনদেন)
            </button>
          </div>
        </div>

        {transfers.length === 0 ? (
          <p className="mt-3 text-sm text-muted-foreground">
            সবার হিসাব মিলে গেছে — কারো কিছু দেওয়ার নেই।
          </p>
        ) : (
          <ul className="mt-3 space-y-2">
            {transfers.map((t, i) => (
              <li
                key={`${t.fromId}-${t.toId}-${i}`}
                className="flex flex-wrap items-center justify-between gap-2 rounded-lg border px-3 py-2.5"
              >
                <span className="font-medium">
                  {t.fromLabel} <span aria-hidden>→</span> {t.toLabel}
                </span>
                <span className="font-bold">{formatBDT(t.amountPaisa)}</span>
              </li>
            ))}
          </ul>
        )}

        <button
          type="button"
          onClick={copyShareText}
          className="mt-4 rounded-md bg-primary px-4 py-2 text-sm font-semibold text-primary-foreground hover:opacity-90 print:hidden"
        >
          গ্রুপে শেয়ার টেক্সট কপি করুন
        </button>
      </section>

      {/* Month close / reopen */}
      <section className={`${card} print:hidden`}>
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="font-semibold">মাস ক্লোজ ও Carry-Forward</h2>
          <span
            className={`rounded-full px-2.5 py-0.5 text-xs font-semibold ${
              month.status === "locked"
                ? "bg-amber-500/15 text-amber-700 dark:text-amber-400"
                : "bg-emerald-500/15 text-emerald-700 dark:text-emerald-400"
            }`}
          >
            {month.status === "locked" ? "লক করা মাস" : "খোলা মাস"}
          </span>
        </div>
        {month.status === "locked" ? (
          <>
            <p className="mt-2 text-sm text-muted-foreground">
              এই মাসের হিসাব লক করা আছে — কোনো এন্ট্রি বদলানো যাবে না।
            </p>
            {activeMess?.role === "manager" && (
              <button
                type="button"
                onClick={() => setReopenOpen(true)}
                className="mt-3 rounded-md border px-4 py-2 text-sm font-semibold hover:bg-accent"
              >
                মাস আনলক করুন
              </button>
            )}
          </>
        ) : activeMess?.role === "manager" ? (
          <>
            <p className="mt-2 text-sm text-muted-foreground">
              মাস শেষে হিসাব লক করে সদস্যদের ব্যালেন্স পরবর্তী মাসে Opening
              Balance হিসেবে নেওয়া যায়।
            </p>
            <button
              type="button"
              onClick={() => setCloseOpen(true)}
              className="mt-3 rounded-md bg-primary px-4 py-2 text-sm font-semibold text-primary-foreground hover:opacity-90"
            >
              মাস ক্লোজ ও লক করুন
            </button>
          </>
        ) : (
          <p className="mt-2 text-sm text-muted-foreground">
            মাস ক্লোজ করা শুধু ম্যানেজারের কাজ।
          </p>
        )}
      </section>

      {closeOpen && (
        <div className="fixed inset-0 z-50 flex items-end justify-center bg-black/50 p-3 sm:items-center print:hidden">
          <div className="max-h-[90vh] w-full max-w-lg overflow-y-auto rounded-2xl border bg-card p-5 text-card-foreground shadow-lg">
            <h2 className="text-lg font-bold">
              {monthLabel} মাস ক্লোজ করবেন?
            </h2>
            <dl className="mt-3 grid grid-cols-3 gap-2 text-center text-sm">
              <div className="rounded-lg border p-2">
                <dt className="text-muted-foreground">Meal Rate</dt>
                <dd className="font-bold">
                  {formatBDT(Math.round(ledger.mealRatePaisa), { decimals: 2 })}
                </dd>
              </div>
              <div className="rounded-lg border p-2">
                <dt className="text-muted-foreground">হাতে নগদ</dt>
                <dd className="font-bold">{formatBDT(ledger.cashInHandPaisa)}</dd>
              </div>
              <div className="rounded-lg border p-2">
                <dt className="text-muted-foreground">দোকানে বাকি</dt>
                <dd className="font-bold">{formatBDT(ledger.bakiDuePaisa)}</dd>
              </div>
            </dl>

            {ledger.pendingDepositsPaisa > 0 && (
              <p className="mt-3 rounded-md border border-rose-500/40 bg-rose-500/10 px-3 py-2 text-sm">
                পেন্ডিং জমা আছে ({formatBDT(ledger.pendingDepositsPaisa)}) —{" "}
                <Link href="/dashboard/deposits" className="font-semibold underline">
                  আগে Verify বা Reject করুন
                </Link>
                ।
              </p>
            )}

            {ledger.bakiDuePaisa > 0 && (
              <label className="mt-3 flex items-start gap-2 text-sm">
                <input
                  type="checkbox"
                  checked={ackBaki}
                  onChange={(e) => setAckBaki(e.target.checked)}
                  className="mt-0.5"
                />
                আমি জানি দোকানে বাকি আছে, তবুও মাস ক্লোজ করতে চাই
              </label>
            )}

            <label className="mt-3 flex items-start gap-2 text-sm">
              <input
                type="checkbox"
                checked={carryForward}
                onChange={(e) => setCarryForward(e.target.checked)}
                className="mt-0.5"
              />
              সদস্যদের বাকি/পাওনা ব্যালেন্স পরবর্তী মাসে (
              {formatMonthLabelBn(getNextMonthKey(selectedMonth))}) Opening
              Balance হিসেবে নিন
            </label>

            {carryForward && (
              <ul className="mt-2 space-y-1 rounded-lg border p-3 text-sm">
                {ledger.members.filter((m) => m.balancePaisa !== 0).length ===
                0 ? (
                  <li className="text-muted-foreground">
                    কারো ব্যালেন্স বহন করার নেই।
                  </li>
                ) : (
                  ledger.members
                    .filter((m) => m.balancePaisa !== 0)
                    .map((m) => (
                      <li
                        key={m.memberId}
                        className="flex items-center justify-between"
                      >
                        <span>{m.displayName ?? "সদস্য"}</span>
                        <span
                          className={`font-bold ${
                            m.balancePaisa > 0
                              ? "text-emerald-600 dark:text-emerald-400"
                              : "text-rose-600 dark:text-rose-400"
                          }`}
                        >
                          {m.balancePaisa > 0 ? "+" : "−"}
                          {formatBDT(Math.abs(m.balancePaisa))}
                        </span>
                      </li>
                    ))
                )}
              </ul>
            )}

            <div className="mt-4 flex flex-wrap justify-end gap-2">
              <button
                type="button"
                onClick={() => setCloseOpen(false)}
                className="rounded-md border px-4 py-2 text-sm font-semibold hover:bg-accent"
              >
                বাতিল
              </button>
              {carryForward && (
                <button
                  type="button"
                  onClick={() => {
                    setCloseOpen(false);
                    setSelectedMonth(getNextMonthKey(selectedMonth));
                  }}
                  className="rounded-md border px-4 py-2 text-sm font-semibold hover:bg-accent"
                >
                  পরবর্তী মাস দেখুন
                </button>
              )}
              <button
                type="button"
                disabled={
                  closeMutation.isPending ||
                  ledger.pendingDepositsPaisa > 0 ||
                  (ledger.bakiDuePaisa > 0 && !ackBaki)
                }
                onClick={() => closeMutation.mutate()}
                className="rounded-md bg-primary px-4 py-2 text-sm font-semibold text-primary-foreground hover:opacity-90 disabled:cursor-not-allowed disabled:opacity-50"
              >
                {closeMutation.isPending ? "ক্লোজ হচ্ছে…" : "মাস ক্লোজ ও লক করুন"}
              </button>
            </div>
          </div>
        </div>
      )}

      {reopenOpen && (
        <div className="fixed inset-0 z-50 flex items-end justify-center bg-black/50 p-3 sm:items-center print:hidden">
          <div className="w-full max-w-lg rounded-2xl border bg-card p-5 text-card-foreground shadow-lg">
            <h2 className="text-lg font-bold">{monthLabel} মাস আনলক করবেন?</h2>
            <p className="mt-2 text-sm text-muted-foreground">
              কারণটি স্থায়ীভাবে Audit Log-এ রেকর্ড হবে, সব সদস্য দেখতে পারবেন।
            </p>
            <textarea
              value={reopenReason}
              onChange={(e) => setReopenReason(e.target.value)}
              rows={3}
              maxLength={200}
              placeholder="আনলক করার কারণ লিখুন (কমপক্ষে ৫ অক্ষর)"
              className="mt-3 w-full rounded-md border bg-background px-3 py-2 text-sm"
            />
            <div className="mt-4 flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setReopenOpen(false)}
                className="rounded-md border px-4 py-2 text-sm font-semibold hover:bg-accent"
              >
                বাতিল
              </button>
              <button
                type="button"
                disabled={reopenMutation.isPending || reopenReason.trim().length < 5}
                onClick={() => reopenMutation.mutate()}
                className="rounded-md bg-primary px-4 py-2 text-sm font-semibold text-primary-foreground hover:opacity-90 disabled:cursor-not-allowed disabled:opacity-50"
              >
                {reopenMutation.isPending ? "আনলক হচ্ছে…" : "মাস আনলক করুন"}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Formula transparency */}
      <section className={card}>
        <h2 className="font-semibold">হিসাবের নিয়ম</h2>
        <ul className="mt-2 list-disc space-y-1.5 pl-5 text-sm text-muted-foreground">
          <li>
            <strong className="text-foreground">Meal Rate</strong> = মোট বাজার
            খরচ ÷ মোট মিল। প্রত্যেকের খাবারের ভাগ = নিজের মিল × Meal Rate
            (পয়সা পর্যন্ত নিখুঁত ভাগ, কোনো পয়সা হারায় না)।
          </li>
          <li>
            <strong className="text-foreground">Utility বিল</strong> সবার মধ্যে
            সমান ভাগ হয়; নির্দিষ্ট সদস্য বেছে দিলে শুধু তাদের মধ্যে ভাগ হয়।
            অন্যান্য খরচও সবার মধ্যে সমান।
          </li>
          <li>
            <strong className="text-foreground">ওপেনিং ব্যালেন্স</strong> আগের
            মাস থেকে আসা জের — ধনাত্মক মানে ফেরত পাওনা, ঋণাত্মক মানে দেনা।
          </li>
          <li>
            <strong className="text-foreground">বাকি</strong> দোকান থেকে নেওয়া
            খরচ; ফান্ড বা কোনো সদস্য শোধ করলে বাকি কমে, ব্যক্তিগতভাবে শোধ
            করলে তিনি ক্রেডিট পান।
          </li>
          <li>
            <strong className="text-foreground">হাতে নগদ</strong> = ওপেনিং
            ফান্ড + ভেরিফায়েড জমা − ফান্ড থেকে খরচ − ফান্ডের বিল − ফান্ড থেকে
            বাকি শোধ।
          </li>
          <li>
            পেন্ডিং জমা ম্যানেজার Verify না করা পর্যন্ত ব্যালেন্সে যোগ হয় না।
          </li>
        </ul>
      </section>
    </div>
  );
}
