"use client";

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import {
  AlertCircle,
  CalendarDays,
  Check,
  Copy,
  Crown,
  History,
  Lock,
  Receipt,
  RefreshCw,
  ShieldCheck,
} from "lucide-react";
import { useMess } from "@/components/providers/MessProvider";
import { keepPreviousMonthOnly } from "@/lib/perf";
import { ToastBanner, useToast } from "@/components/ui/Feedback";
import { PageHeader } from "@/components/ui/Primitives";
import { BillingSkeleton } from "@/components/ui/Skeleton";
import { toBnDigits } from "@/lib/date";
import { formatBDT } from "@/lib/money";
import { cn } from "@/lib/utils";

interface HistoryRow {
  id: string;
  trxId: string;
  amountPaisa: number;
  status: "pending" | "active" | "failed" | "expired";
  billingCycle: string | null;
  method: string | null;
  validFrom: string | null;
  validUntil: string | null;
  createdAt: string | null;
  note?: string;
}
interface BillingConfig {
  freeMaxActiveMembers: number;
  monthly: { amountPaisa: number; durationDays: number; labelBn: string };
  yearly: { amountPaisa: number; durationDays: number; labelBn: string };
  bkashNumber: string;
  nagadNumber: string;
  paymentNoteBn: string;
}
interface BillingResponse {
  config?: BillingConfig;
  effectivePlan: { plan: "free" | "pro"; isExpired: boolean; daysRemaining: number };
  planExpiresAt: string | null;
  myRole: string;
  activeMemberCount: number;
  freeMemberLimit: number;
  paymentNumbers: { bkash: string; nagad: string };
  history: HistoryRow[];
}

async function api<T>(url: string, init?: RequestInit): Promise<T> {
  const res = await fetch(url, {
    credentials: "same-origin", cache: "no-store",
    headers: { "Content-Type": "application/json" },
    ...init,
  });
  const data = (await res.json().catch(() => ({}))) as T & {
    error?: { message?: string };
  };
  if (!res.ok) throw new Error(data.error?.message ?? "কিছু একটা ভুল হয়েছে");
  return data;
}

const statusLabel = (s: HistoryRow["status"]) =>
  s === "pending"
    ? "যাচাই চলছে"
    : s === "active"
      ? "অ্যাক্টিভ"
      : s === "expired"
        ? "মেয়াদ শেষ"
        : "বাতিল";

const STATUS_CLASS: Record<HistoryRow["status"], string> = {
  pending:
    "bg-amber-500/10 text-amber-700 dark:text-amber-400",
  active:
    "bg-emerald-500/10 text-emerald-700 dark:text-emerald-400",
  failed: "bg-rose-500/10 text-rose-700 dark:text-rose-400",
  expired: "bg-rose-500/10 text-rose-700 dark:text-rose-400",
};

const cycleLabel = (c: string | null) =>
  c === "monthly" ? "মাসিক" : c === "yearly" ? "বার্ষিক" : null;

function formatDateBn(iso: string | null): string {
  if (!iso) return "—";
  return toBnDigits(
    new Date(iso).toLocaleDateString("bn-BD", {
      day: "numeric",
      month: "long",
      year: "numeric",
    }),
  );
}

const inputCls =
  "mt-1 block min-h-11 w-full min-w-0 max-w-full rounded-xl border bg-background px-3 text-sm";

export default function BillingPage() {
  const { activeMessId } = useMess();
  const queryClient = useQueryClient();
  const { toast, showToast } = useToast();
  const [cycle, setCycle] = useState<"monthly" | "yearly">("monthly");
  const [method, setMethod] = useState<"bKash" | "Nagad">("bKash");
  const [senderPhone, setSenderPhone] = useState("");
  const [trxId, setTrxId] = useState("");
  const [touched, setTouched] = useState(false);
  const [formResetKey, setFormResetKey] = useState(0);
  const [copied, setCopied] = useState<"bKash" | "Nagad" | null>(null);

  const { data, isLoading, isError, error, refetch } = useQuery({
    queryKey: ["billing", activeMessId],
    enabled: !!activeMessId,
    queryFn: () => api<BillingResponse>(`/api/messes/${activeMessId}/billing`),
    placeholderData: keepPreviousMonthOnly(activeMessId),
  });

  const submit = useMutation({
    mutationFn: () =>
      api(`/api/messes/${activeMessId}/billing/request`, {
        method: "POST",
        body: JSON.stringify({ billingCycle: cycle, method, senderPhone, trxId }),
      }),
    // Reset ONLY on success — API errors preserve all typed inputs.
    onSuccess: async () => {
      setSenderPhone("");
      setTrxId("");
      setTouched(false);
      setFormResetKey((k) => k + 1);
      showToast("রিকোয়েস্ট পাঠানো হয়েছে — যাচাই শেষে প্রো চালু হবে");
      await queryClient.invalidateQueries({ queryKey: ["billing"], refetchType: "active" });
    },
    onError: (e: Error) => showToast(e.message, "error"),
  });

  const copy = async (text: string, m: "bKash" | "Nagad") => {
    try {
      await navigator.clipboard.writeText(text);
      setCopied(m);
      setTimeout(() => setCopied(null), 2000);
      showToast("নম্বর কপি হয়েছে");
    } catch {
      showToast("কপি করা যায়নি, আবার চেষ্টা করুন", "error");
    }
  };

  // Client validation mirrors the server schema (BD mobile, TrxID ৫–৪০ অক্ষর).
  const senderValid = /^01[3-9]\d{8}$/.test(senderPhone.replace(/[\s-]/g, ""));
  const trxValid = trxId.trim().length >= 5 && trxId.trim().length <= 40;
  const senderError =
    touched && !senderValid ? "সঠিক ১১ অঙ্কের মোবাইল নম্বর দিন (01 দিয়ে শুরু)" : null;
  const trxError =
    touched && !trxValid ? "সঠিক TrxID দিন (কমপক্ষে ৫ অক্ষর)" : null;

  if (!activeMessId) {
    return (
      <div className="min-w-0 rounded-2xl border border-dashed bg-card p-8 text-center shadow-xs">
        <span className="mx-auto flex size-12 items-center justify-center rounded-full bg-emerald-500/10 text-emerald-600 dark:text-emerald-400">
          <Crown aria-hidden className="size-6" />
        </span>
        <p className="mt-3 font-semibold">আগে একটি মেস বেছে নিন</p>
        <p className="mt-1 text-sm text-muted-foreground">
          মেস বেছে নিলেই সেই মেসের প্ল্যান ও বিলিং এখানে দেখা যাবে।
        </p>
      </div>
    );
  }
  if (isLoading || (!data && !isError)) return <BillingSkeleton />;
  if (isError || !data) {
    return (
      <div className="min-w-0 rounded-2xl border border-rose-500/40 bg-rose-500/10 p-5 text-center shadow-xs">
        <span className="mx-auto flex size-11 items-center justify-center rounded-full bg-rose-500/15 text-rose-600 dark:text-rose-400">
          <AlertCircle aria-hidden className="size-5" />
        </span>
        <p className="mt-3 font-semibold">বিলিংয়ের তথ্য আনা যায়নি</p>
        <p className="mt-1 text-sm text-muted-foreground">
          {(error as Error | null)?.message ?? "কিছু একটা ভুল হয়েছে"}
        </p>
        <button
          type="button"
          onClick={() => void refetch()}
          className="mt-4 inline-flex min-h-11 w-full items-center justify-center gap-1.5 rounded-xl bg-emerald-600 px-5 text-sm font-semibold active:scale-[0.98] transition-all duration-150 text-white shadow-xs"
        >
          <RefreshCw aria-hidden className="size-4" />
          আবার চেষ্টা করুন
        </button>
      </div>
    );
  }

  const isPro = data.effectivePlan.plan === "pro";
  const isExpired = data.effectivePlan.isExpired;
  const isManager = data.myRole === "manager";
  // Live plan/payment config (Task 22) with the pre-config fields as fallback.
  const config = data.config;
  const freeLimit = config?.freeMaxActiveMembers ?? data.freeMemberLimit;
  const monthlyPlan = config?.monthly ?? { amountPaisa: 9900, durationDays: 30, labelBn: "প্রো মাসিক" };
  const yearlyPlan = config?.yearly ?? { amountPaisa: 99900, durationDays: 365, labelBn: "প্রো বার্ষিক" };
  const selectedPlan = cycle === "monthly" ? monthlyPlan : yearlyPlan;
  const bkashNumber = config?.bkashNumber ?? data.paymentNumbers.bkash;
  const nagadNumber = config?.nagadNumber ?? data.paymentNumbers.nagad;
  const paymentNoteBn = config?.paymentNoteBn?.trim() ?? "";
  const usagePct = freeLimit > 0
    ? Math.min(100, (data.activeMemberCount / freeLimit) * 100)
    : 100;
  const number = method === "bKash" ? bkashNumber : nagadNumber;
  const amountLabel = toBnDigits(formatBDT(selectedPlan.amountPaisa));
  const durationLabel = `${toBnDigits(selectedPlan.durationDays)} দিন`;

  const methodRows = [
    {
      key: "bKash" as const,
      number: bkashNumber,
      activeSegment: "bg-pink-600 text-white shadow-xs",
      rowSelected: "border-pink-500 bg-pink-500/5",
      copyBtn: "bg-pink-600 text-white",
      label: "text-pink-600 dark:text-pink-400",
    },
    {
      key: "Nagad" as const,
      number: nagadNumber,
      activeSegment: "bg-orange-500 text-white shadow-xs",
      rowSelected: "border-orange-500 bg-orange-500/5",
      copyBtn: "bg-orange-500 text-white",
      label: "text-orange-600 dark:text-orange-400",
    },
  ];

  const heroStats = [
    {
      label: "সক্রিয় সদস্য",
      value: `${toBnDigits(data.activeMemberCount)} জন`,
    },
    {
      label: "সদস্য সীমা",
      value: isPro ? "সীমাহীন" : `${toBnDigits(freeLimit)} জন`,
    },
    {
      label: "বাকি মেয়াদ",
      value: isPro
        ? data.planExpiresAt
          ? `${toBnDigits(data.effectivePlan.daysRemaining)} দিন`
          : "—"
        : isExpired
          ? "শেষ"
          : "—",
    },
  ];

  const freeFeatures = [
    `সর্বোচ্চ ${toBnDigits(freeLimit)} জন সক্রিয় সদস্য`,
    "শেষ ৩ মাসের ইতিহাস",
    "মিল, খরচ, বিল ও জমার সম্পূর্ণ হিসাব",
  ];
  const proFeatures = [
    "সীমাহীন সক্রিয় সদস্য",
    "সীমাহীন ইতিহাস সংরক্ষণ",
    "মিল, খরচ, বিল ও জমার সম্পূর্ণ হিসাব",
  ];

  return (
    <div className="w-full min-w-0 space-y-4">
      <PageHeader
        title="প্ল্যান ও বিলিং"
        subtitle="মেসের বর্তমান প্ল্যান, সদস্য সীমা ও bKash/Nagad দিয়ে প্রো আপগ্রেড"
        badges={(
          <span className="rounded-full bg-emerald-500/10 px-2.5 py-1 text-xs font-semibold text-emerald-700 dark:text-emerald-400">
            {isManager ? "ম্যানেজার" : "সদস্য"}
          </span>
        )}
      />

      {/* Current-plan hero */}
      <section
        aria-label="বর্তমান প্ল্যান"
        className="min-w-0 overflow-hidden rounded-2xl bg-gradient-to-br from-emerald-700 via-emerald-800 to-emerald-950 p-5 text-white shadow-xs"
      >
        <div className="flex flex-wrap items-center gap-2">
          <p className="text-sm font-medium text-emerald-100/90">বর্তমান প্ল্যান</p>
          <span
            className={cn(
              "inline-flex min-h-6 items-center gap-1 rounded-xl px-2.5 text-xs font-bold",
              isPro
                ? "bg-emerald-400/25 text-emerald-50"
                : "bg-amber-400/25 text-amber-50",
            )}
          >
            {isPro && <Crown aria-hidden className="size-3.5" />}
            {isPro ? "প্রো" : "ফ্রি"}
          </span>
          {isExpired && (
            <span className="inline-flex min-h-6 items-center rounded-xl bg-amber-400 px-2.5 text-xs font-bold text-amber-950">
              মেয়াদ শেষ
            </span>
          )}
        </div>
        <p className="mt-2 text-3xl font-bold">
          {isPro ? "প্রো প্ল্যান চালু আছে" : "ফ্রি প্ল্যানে আছেন"}
        </p>
        {isPro ? (
          <p className="mt-1.5 flex flex-wrap items-center gap-x-2 gap-y-1 text-sm text-emerald-100/90">
            <CalendarDays aria-hidden className="size-4 shrink-0" />
            {data.planExpiresAt ? (
              <span className="tabular-nums">
                মেয়াদ শেষ হবে {formatDateBn(data.planExpiresAt)} · আরও{" "}
                {toBnDigits(data.effectivePlan.daysRemaining)} দিন বাকি
              </span>
            ) : (
              <span>সদস্য সীমা নেই, ইতিহাস সীমাহীন</span>
            )}
          </p>
        ) : (
          <>
            <p className="mt-1.5 text-sm text-emerald-100/90">
              {isExpired
                ? "প্রো প্ল্যানের মেয়াদ শেষ হয়ে গেছে — আবার আপগ্রেড করলেই সীমাহীন সদস্য ফিরে পাবেন।"
                : `সক্রিয় সদস্য ${toBnDigits(data.activeMemberCount)} / ${toBnDigits(freeLimit)} জন — সীমা পেরোলেই প্রো লাগবে।`}
            </p>
            <div
              className="mt-3 h-2 overflow-hidden rounded-full bg-white/20"
              role="progressbar"
              aria-label="ফ্রি প্ল্যানের সদস্য ব্যবহার"
              aria-valuenow={data.activeMemberCount}
              aria-valuemin={0}
              aria-valuemax={freeLimit}
            >
              <div
                className={cn(
                  "h-full rounded-full",
                  usagePct >= 100 ? "bg-amber-400" : "bg-emerald-300",
                )}
                style={{ width: `${usagePct}%` }}
              />
            </div>
          </>
        )}
        <div className="mt-5 grid grid-cols-3 gap-2">
          {heroStats.map((s) => (
            <div
              key={s.label}
              className="min-w-0 rounded-xl bg-white/10 px-3 py-2.5 backdrop-blur-sm"
            >
              <p className="truncate text-xs text-emerald-100/80">{s.label}</p>
              <p className="mt-0.5 truncate font-bold tabular-nums">{s.value}</p>
            </div>
          ))}
        </div>
      </section>

      {/* Plan comparison */}
      <section aria-label="প্ল্যান তুলনা" className="min-w-0 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h2 className="text-lg font-bold">প্ল্যান তুলনা</h2>
          <div
            className="grid w-full max-w-xs grid-cols-2 gap-1 rounded-xl bg-muted/70 p-1"
            role="radiogroup"
            aria-label="বিলিংয়ের মেয়াদ"
          >
            {(
              [
                { value: "monthly" as const, label: "মাসিক" },
                { value: "yearly" as const, label: "বার্ষিক" },
              ]
            ).map((option) => (
              <button
                key={option.value}
                type="button"
                role="radio"
                aria-checked={cycle === option.value}
                onClick={() => setCycle(option.value)}
                className={cn(
                  "min-h-10 rounded-lg text-sm font-semibold",
                  cycle === option.value
                    ? "bg-emerald-600 text-white shadow-xs"
                    : "text-foreground hover:bg-card/80",
                )}
              >
                {option.label}
              </button>
            ))}
          </div>
        </div>

        <div className="grid min-w-0 gap-3 sm:grid-cols-2">
          <div className="min-w-0 rounded-2xl border bg-card p-5 shadow-xs">
            <div className="flex flex-wrap items-center gap-2">
              <h3 className="font-bold">ফ্রি</h3>
              {!isPro && (
                <span className="inline-flex min-h-6 items-center rounded-xl bg-amber-500/10 px-2.5 text-xs font-bold text-amber-700 dark:text-amber-400">
                  বর্তমান প্ল্যান
                </span>
              )}
            </div>
            <p className="mt-2 text-3xl font-bold tabular-nums">
              ৳০
              <span className="text-sm font-medium text-muted-foreground"> / সবসময়</span>
            </p>
            <ul className="mt-4 space-y-2.5 text-sm">
              {freeFeatures.map((f) => (
                <li key={f} className="flex min-w-0 items-start gap-2">
                  <Check
                    aria-hidden
                    className="mt-0.5 size-4 shrink-0 text-emerald-600 dark:text-emerald-400"
                  />
                  <span className="min-w-0">{f}</span>
                </li>
              ))}
            </ul>
          </div>

          <div className="min-w-0 rounded-2xl border-2 border-emerald-600 bg-card p-5 shadow-xs">
            <div className="flex flex-wrap items-center gap-2">
              <h3 className="flex items-center gap-1.5 font-bold">
                <Crown aria-hidden className="size-4 text-emerald-600 dark:text-emerald-400" />
                প্রো
              </h3>
              {isPro ? (
                <span className="inline-flex min-h-6 items-center rounded-xl bg-emerald-500/10 px-2.5 text-xs font-bold text-emerald-700 dark:text-emerald-400">
                  বর্তমান প্ল্যান
                </span>
              ) : (
                <span className="inline-flex min-h-6 items-center rounded-xl bg-emerald-600 px-2.5 text-xs font-bold text-white">
                  সুপারিশকৃত
                </span>
              )}
              {selectedPlan.labelBn && (
                <span className="inline-flex min-h-6 items-center rounded-xl bg-muted px-2.5 text-xs font-bold text-muted-foreground">
                  {selectedPlan.labelBn}
                </span>
              )}
              {cycle === "yearly" && yearlyPlan.amountPaisa < monthlyPlan.amountPaisa * 12 && (
                <span className="inline-flex min-h-6 items-center rounded-xl bg-amber-500/10 px-2.5 text-xs font-bold text-amber-700 dark:text-amber-400">
                  সাশ্রয়ী
                </span>
              )}
            </div>
            <p className="mt-2 text-3xl font-bold tabular-nums">
              {amountLabel}
              <span className="text-sm font-medium text-muted-foreground">
                {" "}
                / {cycle === "monthly" ? "মাস" : "বছর"} · {durationLabel}
              </span>
            </p>
            <ul className="mt-4 space-y-2.5 text-sm">
              {proFeatures.map((f) => (
                <li key={f} className="flex min-w-0 items-start gap-2">
                  <Check
                    aria-hidden
                    className="mt-0.5 size-4 shrink-0 text-emerald-600 dark:text-emerald-400"
                  />
                  <span className="min-w-0">{f}</span>
                </li>
              ))}
            </ul>
          </div>
        </div>
      </section>

      {paymentNoteBn && (
        <section
          aria-label="পেমেন্ট নির্দেশনা"
          className="flex min-w-0 items-start gap-3 rounded-2xl border border-amber-500/40 bg-amber-500/10 p-4 shadow-xs"
        >
          <span className="flex size-9 shrink-0 items-center justify-center rounded-full bg-amber-500/15 text-amber-700 dark:text-amber-400">
            <Receipt aria-hidden className="size-4" />
          </span>
          <div className="min-w-0">
            <h2 className="font-bold">পেমেন্ট নির্দেশনা</h2>
            <p className="mt-1 whitespace-pre-wrap break-words text-sm text-muted-foreground">
              {paymentNoteBn}
            </p>
          </div>
        </section>
      )}

      {/* Manual payment */}
      {isManager ? (
        <section
          aria-label="ম্যানুয়াল পেমেন্টে আপগ্রেড"
          className="min-w-0 rounded-2xl border bg-card p-5 shadow-xs"
        >
          <div className="flex min-w-0 items-center gap-2.5">
            <span className="flex size-9 shrink-0 items-center justify-center rounded-full bg-emerald-500/10 text-emerald-600 dark:text-emerald-400">
              <ShieldCheck aria-hidden className="size-4" />
            </span>
            <h2 className="min-w-0 font-bold">ম্যানুয়াল পেমেন্টে আপগ্রেড করুন</h2>
          </div>
          {isPro && data.planExpiresAt && (
            <p className="mt-3 rounded-xl border border-emerald-500/40 bg-emerald-500/10 px-3.5 py-2.5 text-sm">
              আপনার প্রো প্ল্যান {formatDateBn(data.planExpiresAt)} পর্যন্ত চালু আছে — নতুন পেমেন্ট অনুমোদিত হলে বর্তমান মেয়াদের সাথে আরও মেয়াদ যুক্ত হবে।
            </p>
          )}

          <ol className="mt-4 space-y-2.5 text-sm text-muted-foreground">
            {[
              `নিচের ${method} নম্বরে ${amountLabel} পাঠান (${durationLabel} প্রো)।`,
              "পেমেন্টের TrxID টি সংরক্ষণ করুন।",
              "নিচের ফর্মে আপনার নম্বর ও TrxID দিয়ে রিকোয়েস্ট পাঠান — যাচাই শেষে প্রো চালু হবে।",
            ].map((step, i) => (
              <li key={step} className="flex min-w-0 items-start gap-2.5">
                <span className="flex size-6 shrink-0 items-center justify-center rounded-full bg-emerald-600 text-xs font-bold text-white">
                  {toBnDigits(i + 1)}
                </span>
                <span className="min-w-0 pt-0.5">{step}</span>
              </li>
            ))}
          </ol>

          <div
            className="mt-5 grid grid-cols-2 gap-1 rounded-xl bg-muted/70 p-1"
            role="radiogroup"
            aria-label="পেমেন্টের মাধ্যম"
          >
            {methodRows.map((m) => (
              <button
                key={m.key}
                type="button"
                role="radio"
                aria-checked={method === m.key}
                onClick={() => setMethod(m.key)}
                className={cn(
                  "min-h-11 rounded-lg text-sm font-bold",
                  method === m.key
                    ? m.activeSegment
                    : "text-foreground hover:bg-card/80",
                )}
              >
                {m.key}
              </button>
            ))}
          </div>

          <div className="mt-3 grid min-w-0 gap-3">
            {methodRows.filter((m) => m.key === method).map((m) => (
              <div
                key={m.key}
                className={cn(
                  "min-w-0 rounded-2xl border p-4",
                  method === m.key ? m.rowSelected : "bg-card",
                )}
              >
                <p className={cn("text-sm font-bold", m.label)}>{m.key} নম্বর</p>
                <p className="mt-1 break-all font-mono text-lg font-semibold tabular-nums tracking-wide">
                  {m.number || "নম্বর সেট করা হয়নি"}
                </p>
                {m.number ? (
                  <button
                    type="button"
                    onClick={() => void copy(m.number, m.key)}
                    className={cn(
                      "mt-3 inline-flex min-h-11 w-full items-center justify-center gap-1.5 rounded-xl px-4 text-sm font-semibold active:scale-[0.98] transition-all duration-150 shadow-xs",
                      m.copyBtn,
                    )}
                  >
                    {copied === m.key ? (
                      <Check aria-hidden className="size-4" />
                    ) : (
                      <Copy aria-hidden className="size-4" />
                    )}
                    {copied === m.key ? "কপি হয়েছে" : "নম্বর কপি করুন"}
                  </button>
                ) : (
                  <p className="mt-3 text-xs text-muted-foreground">
                    এই মাধ্যমের নম্বর এখনো সেট করা হয়নি।
                  </p>
                )}
              </div>
            ))}
          </div>

          {!number && (
            <p className="mt-3 rounded-xl border border-amber-500/40 bg-amber-500/10 px-3.5 py-2.5 text-sm">
              {method} নম্বর সেট করা হয়নি বলে এই মাধ্যমে রিকোয়েস্ট পাঠানো যাবে না।
              অন্য মাধ্যম বেছে নিন।
            </p>
          )}

          <form
            key={formResetKey}
            noValidate
            className="mt-5 grid min-w-0 gap-3 sm:grid-cols-2"
            onSubmit={(e) => {
              e.preventDefault();
              setTouched(true);
              if (!senderValid || !trxValid) return;
              submit.mutate();
            }}
          >
            <div className="min-w-0">
              <label htmlFor="billing-sender-phone" className="text-sm font-medium">
                আপনার মোবাইল নম্বর
              </label>
              <input
                id="billing-sender-phone"
                value={senderPhone}
                onChange={(e) => setSenderPhone(e.target.value)}
                onBlur={() => setTouched(true)}
                placeholder="01XXXXXXXXX"
                inputMode="tel"
                autoComplete="tel"
                required
                aria-invalid={!!senderError}
                aria-describedby={senderError ? "billing-sender-phone-error" : undefined}
                className={cn(inputCls, "tabular-nums")}
              />
              {senderError && (
                <p
                  id="billing-sender-phone-error"
                  className="mt-1 text-xs font-medium text-destructive"
                >
                  {senderError}
                </p>
              )}
            </div>
            <div className="min-w-0">
              <label htmlFor="billing-trx-id" className="text-sm font-medium">
                TrxID
              </label>
              <input
                id="billing-trx-id"
                value={trxId}
                onChange={(e) => setTrxId(e.target.value)}
                onBlur={() => setTouched(true)}
                placeholder="যেমন: 9HX7K2LMNP"
                autoComplete="off"
                required
                aria-invalid={!!trxError}
                aria-describedby={trxError ? "billing-trx-id-error" : undefined}
                className={cn(inputCls, "font-mono")}
              />
              {trxError && (
                <p
                  id="billing-trx-id-error"
                  className="mt-1 text-xs font-medium text-destructive"
                >
                  {trxError}
                </p>
              )}
            </div>
            <button
              type="submit"
              disabled={submit.isPending || !number}
              className="min-h-11 w-full rounded-xl bg-emerald-600 px-5 font-semibold active:scale-[0.98] transition-all duration-150 text-white shadow-xs disabled:opacity-50 sm:col-span-2"
            >
              {submit.isPending
                ? "পাঠানো হচ্ছে…"
                : `${amountLabel} পেমেন্টের রিকোয়েস্ট পাঠান`}
            </button>
          </form>
        </section>
      ) : (
        <section className="flex min-w-0 items-start gap-3 rounded-2xl border bg-card p-5 shadow-xs">
          <span className="flex size-9 shrink-0 items-center justify-center rounded-full bg-amber-500/10 text-amber-600 dark:text-amber-400">
            <Lock aria-hidden className="size-4" />
          </span>
          <div className="min-w-0">
            <h2 className="font-bold">আপগ্রেড শুধু ম্যানেজারের জন্য</h2>
            <p className="mt-1 text-sm text-muted-foreground">
              প্রো আপগ্রেডের রিকোয়েস্ট শুধু মেস ম্যানেজার পাঠাতে পারবেন। প্রো দরকার
              হলে ম্যানেজারকে এই পেজ থেকে রিকোয়েস্ট পাঠাতে বলুন।
            </p>
          </div>
        </section>
      )}

      {/* Request history */}
      <section aria-label="রিকোয়েস্ট ইতিহাস" className="min-w-0 space-y-3">
        <div className="flex flex-wrap items-center gap-2">
          <h2 className="text-lg font-bold">রিকোয়েস্ট ইতিহাস</h2>
          {data.history.length > 0 && (
            <span className="inline-flex min-h-6 items-center rounded-xl bg-muted px-2.5 text-xs font-semibold text-muted-foreground">
              {toBnDigits(data.history.length)}টি
            </span>
          )}
        </div>
        {data.history.length === 0 ? (
          <div className="min-w-0 rounded-2xl border border-dashed bg-card p-8 text-center shadow-xs">
            <span className="mx-auto flex size-12 items-center justify-center rounded-full bg-emerald-500/10 text-emerald-600 dark:text-emerald-400">
              <History aria-hidden className="size-6" />
            </span>
            <p className="mt-3 font-semibold">এখনো কোনো রিকোয়েস্ট নেই</p>
            <p className="mx-auto mt-1 max-w-sm text-sm text-muted-foreground">
              প্রো আপগ্রেডের রিকোয়েস্ট পাঠালে তার অবস্থা ও মেয়াদ এখানে দেখা যাবে।
            </p>
          </div>
        ) : (
          <ul className="min-w-0 space-y-3">
            {data.history.map((h) => (
              <li
                key={h.id}
                className="min-w-0 rounded-2xl border bg-card p-4 shadow-xs"
              >
                <div className="flex min-w-0 flex-wrap items-start justify-between gap-3">
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-2">
                      <span
                        className={cn(
                          "inline-flex min-h-6 items-center rounded-xl px-2.5 text-xs font-bold",
                          STATUS_CLASS[h.status],
                        )}
                      >
                        {statusLabel(h.status)}
                      </span>
                      {(h.method || cycleLabel(h.billingCycle)) && (
                        <span className="text-xs font-medium text-muted-foreground">
                          {[h.method, cycleLabel(h.billingCycle)]
                            .filter(Boolean)
                            .join(" · ")}
                        </span>
                      )}
                    </div>
                    <p className="mt-2 flex min-w-0 items-center gap-1.5 text-sm">
                      <Receipt
                        aria-hidden
                        className="size-4 shrink-0 text-muted-foreground"
                      />
                      <span className="text-muted-foreground">TrxID:</span>
                      <span className="break-all font-mono font-medium">{h.trxId}</span>
                    </p>
                  </div>
                  <p className="shrink-0 text-lg font-bold tabular-nums">
                    {toBnDigits(formatBDT(h.amountPaisa))}
                  </p>
                </div>
                <p className="mt-3 flex flex-wrap gap-x-4 gap-y-1 text-xs text-muted-foreground">
                  {h.createdAt && (
                    <span className="tabular-nums">
                      রিকোয়েস্ট: {formatDateBn(h.createdAt)}
                    </span>
                  )}
                  {h.status === "active" && h.validUntil && (
                    <span className="tabular-nums">
                      মেয়াদ শেষ: {formatDateBn(h.validUntil)}
                    </span>
                  )}
                  {h.status === "pending" && (
                    <span>যাচাই শেষ হলেই প্রো চালু হবে</span>
                  )}
                </p>
                {h.note?.trim() && (
                  <p className={`mt-2 break-words rounded-xl px-3 py-2 text-sm ${h.status === "failed" ? "bg-rose-500/10 text-rose-700 dark:text-rose-400" : "bg-muted/60 text-muted-foreground"}`}>
                    {h.status === "failed" ? "বাতিলের কারণ: " : "অ্যাডমিনের নোট: "}{h.note}
                  </p>
                )}
              </li>
            ))}
          </ul>
        )}
      </section>

      <ToastBanner toast={toast} />
    </div>
  );
}
