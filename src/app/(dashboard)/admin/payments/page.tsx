"use client";

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import Link from "next/link";
import { useState } from "react";
import {
  CheckCircle2,
  Clock,
  Copy,
  Inbox,
  ShieldAlert,
  XCircle,
} from "lucide-react";
import { ConfirmDialog, ToastBanner, useToast } from "@/components/ui/Feedback";
import { PageHeader } from "@/components/ui/Primitives";
import { AdminSkeleton, Skeleton } from "@/components/ui/Skeleton";
import { toBnDigits } from "@/lib/date";
import { formatBDT } from "@/lib/money";
import { cn } from "@/lib/utils";

type StatusFilter = "pending" | "active" | "failed" | "all";
interface PaymentItem {
  id: string;
  trxId: string;
  amountPaisa: number;
  status: string;
  billingCycle: string | null;
  method: string | null;
  senderPhone: string | null;
  requestedByName: string | null;
  requestedByEmail: string | null;
  validUntil: string | null;
  createdAt: string | null;
  mess: { id: string; name: string; plan: string; planExpiresAt: string | null } | null;
}

async function api<T>(url: string, init?: RequestInit): Promise<T> {
  const res = await fetch(url, {
    credentials: "same-origin", cache: "no-store",
    headers: { "Content-Type": "application/json" },
    ...init,
  });
  const data = (await res.json().catch(() => ({}))) as T & {
    error?: { message?: string; code?: string };
  };
  if (!res.ok) {
    const err = new Error(data.error?.message ?? "কিছু একটা ভুল হয়েছে") as Error & {
      status?: number;
    };
    err.status = res.status;
    throw err;
  }
  return data;
}

interface PlanConfig {
  freeMaxActiveMembers: number;
  monthly: { amountPaisa: number; durationDays: number; labelBn: string };
  yearly: { amountPaisa: number; durationDays: number; labelBn: string };
  bkashNumber: string;
  nagadNumber: string;
  paymentNoteBn: string;
}

/** GET/PATCH /api/admin/config — accept the config bare or wrapped in
 *  `{ config }` so the form works with either envelope. */
function normalizeConfig(data: unknown): PlanConfig {
  const raw = (data as { config?: unknown })?.config ?? data;
  return raw as PlanConfig;
}

const settingsInputCls =
  "mt-1 block min-h-11 w-full min-w-0 max-w-full rounded-xl border bg-background px-3 text-sm outline-none focus:ring-2 focus:ring-ring";

function normalizeBdPhone(value: string): string {
  const digits = value.replace(/\D/g, "");
  if (digits.startsWith("880")) return `0${digits.slice(3)}`;
  return digits;
}
function bdPhoneError(value: string, label: string): string | null {
  if (!value.trim()) return null; // empty = number not set (billing handles it)
  return /^01[3-9]\d{8}$/.test(normalizeBdPhone(value))
    ? null
    : `সঠিক ১১ অঙ্কের ${label} নম্বর দিন (01 দিয়ে শুরু)`;
}
function intError(value: string, min: number, max: number, message: string): string | null {
  const n = Number(value);
  return value.trim() !== "" && Number.isInteger(n) && n >= min && n <= max
    ? null
    : message;
}
function takaError(value: string, label: string, max: number): string | null {
  const n = Number(value);
  return value.trim() !== "" && Number.isFinite(n) && n >= 1 && n <= max
    ? null
    : `${label} কমপক্ষে ১ টাকা হতে হবে`;
}

function SettingsField({
  id, label, error, children, hint,
}: {
  id: string;
  label: string;
  error: string | null;
  hint?: string;
  children: React.ReactNode;
}) {
  return (
    <div className="min-w-0">
      <label htmlFor={id} className="text-sm font-medium">{label}</label>
      {children}
      {hint && !error && <p className="mt-1 text-xs text-muted-foreground">{hint}</p>}
      {error && (
        <p id={`${id}-error`} className="mt-1 text-xs font-medium text-destructive">
          {error}
        </p>
      )}
    </div>
  );
}

function PlanSettingsForm({
  config, showToast,
}: {
  config: PlanConfig;
  showToast: (message: string, tone?: "success" | "error") => void;
}) {
  const queryClient = useQueryClient();
  // Initialised from the loaded config; the parent remounts this form (via
  // key) only when a fresh config loads or a save succeeds, so typed values
  // are never reset by a failed save or a background refetch of same data.
  const [freeLimit, setFreeLimit] = useState(String(config.freeMaxActiveMembers));
  const [monthlyTaka, setMonthlyTaka] = useState(String(config.monthly.amountPaisa / 100));
  const [monthlyDays, setMonthlyDays] = useState(String(config.monthly.durationDays));
  const [yearlyTaka, setYearlyTaka] = useState(String(config.yearly.amountPaisa / 100));
  const [yearlyDays, setYearlyDays] = useState(String(config.yearly.durationDays));
  const [bkashNumber, setBkashNumber] = useState(config.bkashNumber ?? "");
  const [nagadNumber, setNagadNumber] = useState(config.nagadNumber ?? "");
  const [paymentNoteBn, setPaymentNoteBn] = useState(config.paymentNoteBn ?? "");
  const [touched, setTouched] = useState<Record<string, boolean>>({});
  const [submitted, setSubmitted] = useState(false);
  const mark = (key: string) => setTouched((t) => ({ ...t, [key]: true }));
  const show = (key: string, error: string | null) =>
    submitted || touched[key] ? error : null;

  const errors = {
    freeLimit: intError(freeLimit, 1, 100, "ফ্রি প্ল্যানে সক্রিয় সদস্যের সীমা ১ থেকে ১০০-এর মধ্যে পূর্ণ সংখ্যা দিন"),
    monthlyTaka: takaError(monthlyTaka, "প্রো মাসিক মূল্য", 100000),
    monthlyDays: intError(monthlyDays, 1, 366, "প্রো মাসিক মেয়াদ ১ থেকে ৩৬৬ দিনের মধ্যে পূর্ণ সংখ্যা দিন"),
    yearlyTaka: takaError(yearlyTaka, "প্রো বার্ষিক মূল্য", 1000000),
    yearlyDays: intError(yearlyDays, 1, 3650, "প্রো বার্ষিক মেয়াদ ১ থেকে ৩,৬৫০ দিনের মধ্যে পূর্ণ সংখ্যা দিন"),
    bkashNumber: bdPhoneError(bkashNumber, "bKash"),
    nagadNumber: bdPhoneError(nagadNumber, "Nagad"),
    paymentNoteBn: paymentNoteBn.length > 500 ? "পেমেন্ট নির্দেশনা সর্বোচ্চ ৫০০ অক্ষরের হতে পারে" : null,
  };
  const hasError = Object.values(errors).some(Boolean);

  const save = useMutation({
    mutationFn: () =>
      api<unknown>("/api/admin/config", {
        method: "PATCH",
        body: JSON.stringify({
          freeMaxActiveMembers: Number(freeLimit),
          proMonthlyTaka: Number(monthlyTaka),
          proMonthlyDays: Number(monthlyDays),
          proYearlyTaka: Number(yearlyTaka),
          proYearlyDays: Number(yearlyDays),
          bkashNumber: normalizeBdPhone(bkashNumber),
          nagadNumber: normalizeBdPhone(nagadNumber),
          paymentNoteBn: paymentNoteBn.trim(),
        }),
      }),
    onSuccess: (data) => {
      // Reset ONLY on success: adopt the saved config as the new form state.
      const saved = normalizeConfig(data);
      if (saved && typeof saved.freeMaxActiveMembers === "number") {
        queryClient.setQueryData(["admin-config"], saved);
      }
      setSubmitted(false);
      setTouched({});
      showToast("প্ল্যান ও পেমেন্ট সেটিংস সংরক্ষিত হয়েছে");
      void queryClient.invalidateQueries({ queryKey: ["admin-config"] });
      void queryClient.invalidateQueries({ queryKey: ["billing"] });
    },
    onError: (e: Error) => showToast(e.message, "error"),
  });

  const numberField = (
    key: keyof typeof errors, id: string, label: string, value: string,
    setValue: (v: string) => void, inputMode: "numeric" | "decimal", hint?: string,
  ) => (
    <SettingsField id={id} label={label} error={show(key, errors[key])} hint={hint}>
      <input
        id={id} value={toBnDigits(value)} inputMode={inputMode} autoComplete="off"
        onChange={(e) => setValue(e.target.value.replace(/[০-৯]/g, (d) => String("০১২৩৪৫৬৭৮৯".indexOf(d))))} onBlur={() => mark(key)}
        aria-invalid={!!show(key, errors[key])}
        aria-describedby={show(key, errors[key]) ? `${id}-error` : undefined}
        className={`${settingsInputCls} tabular-nums`}
      />
    </SettingsField>
  );

  return (
    <form
      noValidate
      className="min-w-0 rounded-2xl border bg-card p-4 shadow-xs sm:p-5"
      onSubmit={(e) => {
        e.preventDefault();
        setSubmitted(true);
        if (hasError) return;
        save.mutate();
      }}
    >
      <h2 className="font-bold">প্ল্যান ও পেমেন্ট সেটিংস</h2>
      <p className="mt-1 text-sm text-muted-foreground">
        এখানে বদলালে বিলিং পেজে ফ্রি সীমা, প্রো মূল্য ও মেয়াদ, পেমেন্ট নম্বর
        আর নির্দেশনা সঙ্গে সঙ্গে নতুন মান দেখাবে।
      </p>

      <div className="mt-4 grid min-w-0 gap-3 sm:grid-cols-2">
        {numberField("freeLimit", "admin-free-limit", "ফ্রি প্ল্যানে সক্রিয় সদস্যের সীমা",
          freeLimit, setFreeLimit, "numeric", "ফ্রি মেসে সর্বোচ্চ কতজন সক্রিয় সদস্য থাকতে পারবেন")}
        <div className="hidden sm:block" aria-hidden />
        {numberField("monthlyTaka", "admin-monthly-taka", "প্রো মাসিক মূল্য (টাকা)",
          monthlyTaka, setMonthlyTaka, "decimal")}
        {numberField("monthlyDays", "admin-monthly-days", "প্রো মাসিক মেয়াদ (দিন)",
          monthlyDays, setMonthlyDays, "numeric")}
        {numberField("yearlyTaka", "admin-yearly-taka", "প্রো বার্ষিক মূল্য (টাকা)",
          yearlyTaka, setYearlyTaka, "decimal")}
        {numberField("yearlyDays", "admin-yearly-days", "প্রো বার্ষিক মেয়াদ (দিন)",
          yearlyDays, setYearlyDays, "numeric")}
        <SettingsField id="admin-bkash-number" label="bKash নম্বর"
          error={show("bkashNumber", errors.bkashNumber)}
          hint="খালি রাখলে বিলিং পেজে এই মাধ্যমের নম্বর দেখাবে না">
          <input
            id="admin-bkash-number" value={bkashNumber} inputMode="tel" autoComplete="tel"
            placeholder="01XXXXXXXXX"
            onChange={(e) => setBkashNumber(e.target.value)}
            onBlur={() => mark("bkashNumber")}
            aria-invalid={!!show("bkashNumber", errors.bkashNumber)}
            aria-describedby={show("bkashNumber", errors.bkashNumber) ? "admin-bkash-number-error" : undefined}
            className={`${settingsInputCls} tabular-nums`}
          />
        </SettingsField>
        <SettingsField id="admin-nagad-number" label="Nagad নম্বর"
          error={show("nagadNumber", errors.nagadNumber)}
          hint="খালি রাখলে বিলিং পেজে এই মাধ্যমের নম্বর দেখাবে না">
          <input
            id="admin-nagad-number" value={nagadNumber} inputMode="tel" autoComplete="tel"
            placeholder="01XXXXXXXXX"
            onChange={(e) => setNagadNumber(e.target.value)}
            onBlur={() => mark("nagadNumber")}
            aria-invalid={!!show("nagadNumber", errors.nagadNumber)}
            aria-describedby={show("nagadNumber", errors.nagadNumber) ? "admin-nagad-number-error" : undefined}
            className={`${settingsInputCls} tabular-nums`}
          />
        </SettingsField>
        <div className="min-w-0 sm:col-span-2">
          <SettingsField id="admin-payment-note" label="পেমেন্ট নির্দেশনা (ঐচ্ছিক)"
            error={show("paymentNoteBn", errors.paymentNoteBn)}
            hint="বিলিং পেজে পেমেন্টের আগে এই নির্দেশনা দেখা যাবে">
            <textarea
              id="admin-payment-note" value={paymentNoteBn} rows={3} maxLength={500}
              placeholder="যেমন: পেমেন্টের সময় রেফারেন্সে মেসের নাম লিখুন"
              onChange={(e) => setPaymentNoteBn(e.target.value)}
              onBlur={() => mark("paymentNoteBn")}
              aria-invalid={!!show("paymentNoteBn", errors.paymentNoteBn)}
              aria-describedby={show("paymentNoteBn", errors.paymentNoteBn) ? "admin-payment-note-error" : undefined}
              className="mt-1 block min-h-11 w-full min-w-0 max-w-full rounded-xl border bg-background px-3 py-2.5 text-sm outline-none focus:ring-2 focus:ring-ring"
            />
          </SettingsField>
        </div>
      </div>

      <button
        type="submit"
        disabled={save.isPending}
        className="mt-4 min-h-11 w-full rounded-xl bg-emerald-600 px-5 font-semibold active:scale-[0.98] transition-all duration-150 text-white shadow-xs disabled:opacity-50"
      >
        {save.isPending ? "সংরক্ষণ হচ্ছে…" : "সংরক্ষণ করুন"}
      </button>
    </form>
  );
}

function PlanSettingsSection({
  showToast,
}: {
  showToast: (message: string, tone?: "success" | "error") => void;
}) {
  const { data, isLoading, error, refetch } = useQuery({
    queryKey: ["admin-config"],
    queryFn: async () => normalizeConfig(await api<unknown>("/api/admin/config")),
    retry: false,
  });

  if (isLoading || (!data && !error)) {
    return (
      <div className="min-w-0 rounded-2xl border bg-card p-4 shadow-xs sm:p-5"
        role="status" aria-label="লোড হচ্ছে">
        <Skeleton className="h-6 w-52 max-w-full" />
        <Skeleton className="mt-2 h-4 w-80 max-w-full" />
        <div className="mt-4 grid gap-3 sm:grid-cols-2">
          {Array.from({ length: 7 }).map((_, i) => (
            <Skeleton key={i} className="h-16 rounded-xl" />
          ))}
        </div>
        <Skeleton className="mt-4 h-11 w-40 rounded-xl" />
      </div>
    );
  }
  if (error || !data) {
    const status = (error as (Error & { status?: number }) | null)?.status;
    return (
      <div className="min-w-0 rounded-2xl border bg-card p-6 text-center shadow-xs">
        <span className="mx-auto flex size-12 items-center justify-center rounded-full bg-rose-500/10 text-rose-700 dark:text-rose-400">
          <ShieldAlert aria-hidden className="size-6" />
        </span>
        <h2 className="mt-3 text-lg font-bold">
          {status === 403 ? "অনুমতি নেই" : "সেটিংস আনা যায়নি"}
        </h2>
        <p className="mx-auto mt-2 max-w-sm text-sm text-muted-foreground">
          {status === 403
            ? "এই সেটিংস শুধু সুপার অ্যাডমিন বদলাতে পারবেন। আপনার অ্যাকাউন্টে এই অনুমতি নেই।"
            : ((error as Error | null)?.message ?? "কিছু একটা ভুল হয়েছে")}
        </p>
        {status !== 403 && (
          <button
            type="button"
            onClick={() => void refetch()}
            className="mt-4 inline-flex min-h-11 w-full items-center justify-center rounded-xl border bg-card px-4 text-sm font-semibold active:scale-[0.98] transition-all duration-150 hover:bg-accent"
          >
            আবার চেষ্টা করুন
          </button>
        )}
      </div>
    );
  }
  // Remount (reset) only when the loaded/saved config itself changes.
  return (
    <PlanSettingsForm
      key={JSON.stringify(data)}
      config={data}
      showToast={showToast}
    />
  );
}


const TABS: Array<{ key: StatusFilter; label: string }> = [
  { key: "pending", label: "অপেক্ষমাণ" },
  { key: "active", label: "অনুমোদিত" },
  { key: "failed", label: "বাতিল" },
  { key: "all", label: "সব" },
];

const STATUS_LABEL: Record<string, string> = {
  pending: "অপেক্ষমাণ",
  active: "অনুমোদিত",
  failed: "বাতিল",
};

const STATUS_TONE: Record<string, string> = {
  pending:
    "bg-amber-500/10 text-amber-700 dark:text-amber-400",
  active:
    "bg-emerald-500/10 text-emerald-700 dark:text-emerald-400",
  failed: "bg-rose-500/10 text-rose-700 dark:text-rose-400",
};

const METHOD_LABEL: Record<string, string> = {
  bkash: "bKash",
  nagad: "Nagad",
  rocket: "Rocket",
};

const METHOD_TONE: Record<string, string> = {
  bkash: "bg-pink-600 text-white",
  nagad: "bg-orange-500 text-white",
  rocket: "bg-violet-600 text-white",
};

function formatDateBn(value: string | null): string | null {
  if (!value) return null;
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return null;
  return new Intl.DateTimeFormat("bn-BD", {
    day: "numeric",
    month: "long",
    year: "numeric",
  }).format(date);
}

function useStatusItems(status: StatusFilter) {
  return useQuery({
    queryKey: ["admin-payments", status],
    queryFn: () =>
      api<{ items: PaymentItem[] }>(`/api/admin/payments?status=${status}`),
    retry: false,
  });
}

export default function AdminPaymentsPage() {
  const queryClient = useQueryClient();
  const { toast, showToast } = useToast();
  const [view, setView] = useState<"payments" | "settings">("payments");
  const [status, setStatus] = useState<StatusFilter>("pending");
  const [notes, setNotes] = useState<Record<string, string>>({});
  const [confirm, setConfirm] = useState<{
    item: PaymentItem;
    decision: "approve" | "reject";
  } | null>(null);

  // KPI counts come from the same status queries the tabs use (React Query
  // dedupes the selected tab's query), so no API change is needed.
  const pendingQuery = useStatusItems("pending");
  const activeQuery = useStatusItems("active");
  const failedQuery = useStatusItems("failed");
  const listQuery = useStatusItems(status);
  const { data, isLoading, error } = listQuery;

  const counts: Partial<Record<StatusFilter, number>> = {
    pending: pendingQuery.data?.items.length,
    active: activeQuery.data?.items.length,
    failed: failedQuery.data?.items.length,
  };

  const kpis = [
    {
      key: "pending" as const,
      label: "অপেক্ষমাণ",
      value: counts.pending,
      icon: <Clock aria-hidden className="size-4" />,
      tone: "bg-amber-500/10 text-amber-700 dark:text-amber-400",
    },
    {
      key: "active" as const,
      label: "অনুমোদিত",
      value: counts.active,
      icon: <CheckCircle2 aria-hidden className="size-4" />,
      tone: "bg-emerald-500/10 text-emerald-700 dark:text-emerald-400",
    },
    {
      key: "failed" as const,
      label: "বাতিল",
      value: counts.failed,
      icon: <XCircle aria-hidden className="size-4" />,
      tone: "bg-rose-500/10 text-rose-700 dark:text-rose-400",
    },
  ];

  const decide = useMutation({
    mutationFn: ({ id, decision }: { id: string; decision: "approve" | "reject" }) =>
      api(`/api/admin/payments/${id}/decision`, {
        method: "POST",
        body: JSON.stringify({ decision, note: notes[id] ?? "" }),
      }),
    onSuccess: async (_d, vars) => {
      // Immediately drop the decided item from the pending queue so stale
      // approve/reject buttons can never double-approve, then refetch.
      queryClient.setQueryData<{ items: PaymentItem[] }>(
        ["admin-payments", "pending"],
        (old) => (old ? { items: old.items.filter((i) => i.id !== vars.id) } : old),
      );
      showToast(
        vars.decision === "approve" ? "প্রো চালু হয়েছে" : "রিকোয়েস্ট বাতিল হয়েছে",
      );
      setConfirm(null);
      setNotes((n) => {
        const next = { ...n };
        delete next[vars.id];
        return next;
      });
      await queryClient.refetchQueries({ queryKey: ["admin-payments"] });
      await queryClient.invalidateQueries({ queryKey: ["billing"], refetchType: "active" });
      await queryClient.invalidateQueries({ queryKey: ["messes"], refetchType: "active" });
    },
    onError: (e: Error) => showToast(e.message, "error"),
  });

  const copy = async (text: string, label: string) => {
    try {
      await navigator.clipboard.writeText(text);
      showToast(`${label} কপি হয়েছে`);
    } catch {
      showToast("কপি করা যায়নি", "error");
    }
  };

  const header = (
    <PageHeader
      title="সুপার অ্যাডমিন — পেমেন্ট যাচাই"
      subtitle="বকেয়া bKash/Nagad প্রো রিকোয়েস্ট অনুমোদন ও বাতিল"
    />
  );

  const segmented = (
    <div
      className="grid min-w-0 grid-cols-2 gap-1 rounded-xl bg-muted/70 p-1"
      role="tablist"
      aria-label="সুপার অ্যাডমিন বিভাগ"
    >
      {(
        [
          { key: "payments" as const, label: "পেমেন্ট যাচাই" },
          { key: "settings" as const, label: "প্ল্যান ও পেমেন্ট সেটিংস" },
        ]
      ).map((t) => (
        <button
          key={t.key}
          type="button"
          role="tab"
          aria-selected={view === t.key}
          onClick={() => setView(t.key)}
          className={cn(
            "min-h-11 min-w-0 whitespace-nowrap rounded-lg px-1 text-xs font-semibold sm:px-2 sm:text-sm",
            view === t.key
              ? "bg-emerald-600 text-white shadow-xs"
              : "text-foreground hover:bg-card/80",
          )}
        >
          {t.label}
        </button>
      ))}
    </div>
  );

  if (view === "settings") {
    return (
      <div className="mx-auto flex w-full min-w-0 max-w-3xl flex-col gap-4">
        {header}
        {segmented}
        <PlanSettingsSection showToast={showToast} />
        <ToastBanner toast={toast} />
      </div>
    );
  }

  if (error && (error as Error & { status?: number }).status === 403) {
    return (
      <div className="mx-auto flex w-full min-w-0 max-w-3xl flex-col gap-4">
        {header}
        {segmented}
        <div className="min-w-0 rounded-2xl border bg-card p-6 text-center shadow-xs">
          <span className="mx-auto flex size-12 items-center justify-center rounded-full bg-rose-500/10 text-rose-700 dark:text-rose-400">
            <ShieldAlert aria-hidden className="size-6" />
          </span>
          <h2 className="mt-3 text-lg font-bold">অনুমতি নেই</h2>
          <p className="mx-auto mt-2 max-w-sm text-sm text-muted-foreground">
            এই পেজটি শুধু সুপার অ্যাডমিনের জন্য। আপনার অ্যাকাউন্টে এই অনুমতি
            নেই, তাই পেমেন্ট রিকোয়েস্ট দেখা বা যাচাই করা যাবে না।
          </p>
          <Link
            href="/dashboard"
            className="mt-4 inline-flex min-h-11 w-full items-center justify-center rounded-xl bg-emerald-600 px-4 text-sm font-semibold active:scale-[0.98] transition-all duration-150 text-white shadow-xs"
          >
            ড্যাশবোর্ডে ফিরে যান
          </Link>
        </div>
        <ToastBanner toast={toast} />
      </div>
    );
  }

  return (
    <div className="mx-auto flex w-full min-w-0 max-w-3xl flex-col gap-4">
      {header}
      {segmented}

      <div className="grid min-w-0 grid-cols-3 divide-x divide-border/70 rounded-2xl border border-border/80 bg-card p-3 shadow-[0_1px_2px_rgba(0,0,0,0.03)]">
        {kpis.map((k) => (
          <button
            key={k.key}
            type="button"
            onClick={() => setStatus(k.key)}
            aria-pressed={status === k.key}
            className={cn(
              "min-w-0 px-2.5 py-1 text-left first:pl-1 last:pr-1 rounded-xl active:scale-[0.98] transition-all duration-150",
              
              status === k.key && "bg-emerald-500/10",
            )}
          >
            <span className={cn("flex size-9 items-center justify-center rounded-full", k.tone)}>
              {k.icon}
            </span>
            <span className="mt-1 block truncate text-lg font-bold tabular-nums sm:text-2xl">
              {k.value === undefined ? "—" : toBnDigits(k.value)}
            </span>
            <span className="block text-sm text-muted-foreground">{k.label}</span>
          </button>
        ))}
      </div>

      <div className="flex min-w-0 flex-wrap gap-2" role="tablist" aria-label="রিকোয়েস্টের অবস্থা">
        {TABS.map((t) => (
          <button
            key={t.key}
            type="button"
            role="tab"
            aria-selected={status === t.key}
            onClick={() => setStatus(t.key)}
            className={cn(
              "inline-flex items-center gap-1.5 rounded-xl px-2.5 py-1.5 text-xs font-semibold active:scale-[0.97] transition-transform duration-100",
              status === t.key
                ? "bg-emerald-600 text-white shadow-xs"
                : "border bg-card hover:bg-accent",
            )}
          >
            {t.label}
            {counts[t.key] !== undefined && (
              <span
                className={cn(
                  "rounded-full px-1.5 py-0.5 text-xs font-bold tabular-nums",
                  status === t.key
                    ? "bg-white/20 text-white"
                    : "bg-muted text-muted-foreground",
                )}
              >
                {toBnDigits(counts[t.key]!)}
              </span>
            )}
          </button>
        ))}
      </div>

      {isLoading ? (
        <AdminSkeleton />
      ) : error ? (
        <div className="min-w-0 rounded-2xl border bg-card p-6 text-center shadow-xs">
          <p className="text-sm font-medium text-destructive">
            {(error as Error).message}
          </p>
          <button
            type="button"
            onClick={() => void listQuery.refetch()}
            className="mt-3 inline-flex min-h-11 w-full items-center justify-center rounded-xl border bg-card px-4 text-sm font-semibold active:scale-[0.98] transition-all duration-150 hover:bg-accent"
          >
            আবার চেষ্টা করুন
          </button>
        </div>
      ) : !data || data.items.length === 0 ? (
        <div className="min-w-0 rounded-2xl border bg-card p-6 text-center shadow-xs">
          <span className="mx-auto flex size-12 items-center justify-center rounded-full bg-emerald-500/10 text-emerald-700 dark:text-emerald-400">
            <Inbox aria-hidden className="size-6" />
          </span>
          <p className="mt-3 font-semibold">
            {status === "pending"
              ? "অপেক্ষমাণ কোনো রিকোয়েস্ট নেই"
              : "এই তালিকায় কোনো রিকোয়েস্ট নেই"}
          </p>
          <p className="mt-1 text-sm text-muted-foreground">
            নতুন প্রো রিকোয়েস্ট এলে এখানে দেখা যাবে।
          </p>
        </div>
      ) : (
        data.items.map((item) => {
          const methodKey = item.method?.toLowerCase() ?? "";
          const created = formatDateBn(item.createdAt);
          const validUntil = formatDateBn(item.validUntil);
          const busy =
            decide.isPending && decide.variables?.id === item.id;
          return (
            <section
              key={item.id}
              className="min-w-0 rounded-2xl border bg-card p-4 shadow-xs"
            >
              <div className="flex min-w-0 flex-wrap items-start justify-between gap-2">
                <div className="min-w-0">
                  <h2 className="break-words font-semibold">
                    {item.mess?.name ?? "অজানা মেস"}
                  </h2>
                  <div className="mt-1.5 flex flex-wrap gap-1.5">
                    <span
                      className={cn(
                        "rounded-full px-2.5 py-1 text-xs font-semibold",
                        STATUS_TONE[item.status] ?? "bg-muted text-muted-foreground",
                      )}
                    >
                      {STATUS_LABEL[item.status] ?? "অজানা অবস্থা"}
                    </span>
                    <span className="rounded-full bg-muted px-2.5 py-1 text-xs font-semibold">
                      {item.billingCycle === "yearly"
                        ? "প্রো বার্ষিক"
                        : item.billingCycle === "monthly"
                          ? "প্রো মাসিক"
                          : "প্রো"}
                    </span>
                    {item.method && (
                      <span
                        className={cn(
                          "rounded-full px-2.5 py-1 text-xs font-semibold",
                          METHOD_TONE[methodKey] ?? "bg-muted",
                        )}
                      >
                        {METHOD_LABEL[methodKey] ?? item.method}
                      </span>
                    )}
                  </div>
                </div>
                <span className="shrink-0 text-lg font-bold tabular-nums">
                  {formatBDT(item.amountPaisa)}
                </span>
              </div>

              <dl className="mt-3 grid min-w-0 gap-2 rounded-2xl bg-muted/50 p-3 text-sm sm:grid-cols-2">
                <div className="flex min-w-0 items-center justify-between gap-2">
                  <div className="flex min-w-0 flex-wrap items-center gap-x-2">
                    <dt className="text-muted-foreground">TrxID:</dt>
                    <dd className="min-w-0 break-all font-mono font-semibold">
                      {item.trxId}
                    </dd>
                  </div>
                  <button
                    type="button"
                    onClick={() => void copy(item.trxId, "TrxID")}
                    className="inline-flex min-h-10 shrink-0 items-center gap-1 rounded-xl border bg-card px-3 text-xs font-semibold active:scale-[0.98] transition-all duration-150 hover:bg-accent"
                  >
                    <Copy aria-hidden className="size-3.5" /> কপি করুন
                  </button>
                </div>
                <div className="flex min-w-0 items-center justify-between gap-2">
                  <div className="flex min-w-0 flex-wrap items-center gap-x-2">
                    <dt className="text-muted-foreground">প্রেরকের নম্বর:</dt>
                    <dd className="min-w-0 break-all font-mono font-semibold tabular-nums">
                      {item.senderPhone ?? "—"}
                    </dd>
                  </div>
                  {item.senderPhone && (
                    <button
                      type="button"
                      onClick={() => void copy(item.senderPhone!, "প্রেরকের নম্বর")}
                      className="inline-flex min-h-10 shrink-0 items-center gap-1 rounded-xl border bg-card px-3 text-xs font-semibold active:scale-[0.98] transition-all duration-150 hover:bg-accent"
                    >
                      <Copy aria-hidden className="size-3.5" /> কপি করুন
                    </button>
                  )}
                </div>
                <div className="min-w-0">
                  <dt className="inline text-muted-foreground">রিকোয়েস্টকারী: </dt>
                  <dd className="inline break-words font-medium">
                    {item.requestedByName ?? "—"}
                    {item.requestedByEmail ? (
                      <span className="break-all text-muted-foreground">
                        {" "}
                        ({item.requestedByEmail})
                      </span>
                    ) : null}
                  </dd>
                </div>
                {created && (
                  <div className="min-w-0">
                    <dt className="inline text-muted-foreground">রিকোয়েস্টের তারিখ: </dt>
                    <dd className="inline font-medium">{created}</dd>
                  </div>
                )}
                {item.status === "active" && validUntil && (
                  <div className="min-w-0">
                    <dt className="inline text-muted-foreground">প্রো মেয়াদ শেষ: </dt>
                    <dd className="inline font-medium">{validUntil}</dd>
                  </div>
                )}
                {item.mess?.plan && (
                  <div className="min-w-0">
                    <dt className="inline text-muted-foreground">মেসের বর্তমান প্ল্যান: </dt>
                    <dd className="inline font-medium">
                      {item.mess.plan === "pro" ? "প্রো" : "ফ্রি"}
                    </dd>
                  </div>
                )}
              </dl>

              {item.status === "pending" && (
                <div className="mt-3 min-w-0">
                  <label
                    htmlFor={`admin-note-${item.id}`}
                    className="text-sm font-medium"
                  >
                    নোট (ঐচ্ছিক)
                  </label>
                  <input
                    id={`admin-note-${item.id}`}
                    value={notes[item.id] ?? ""}
                    onChange={(e) =>
                      setNotes((n) => ({ ...n, [item.id]: e.target.value }))
                    }
                    placeholder="যাচাইয়ের নোট লিখুন"
                    className="mt-1 block min-h-11 w-full min-w-0 max-w-full rounded-xl border bg-background px-3 text-sm outline-none focus:ring-2 focus:ring-ring"
                  />
                  <div className="mt-3 grid grid-cols-2 gap-2 border-t border-border/60 pt-3">
                    <button
                      type="button"
                      disabled={decide.isPending}
                      onClick={() => setConfirm({ item, decision: "approve" })}
                      className="inline-flex min-h-11 w-full min-w-0 items-center justify-center gap-1.5 whitespace-nowrap rounded-xl bg-emerald-600 px-2 text-sm font-semibold active:scale-[0.98] transition-all duration-150 text-white shadow-xs disabled:opacity-50"
                    >
                      <CheckCircle2 aria-hidden className="size-4" />
                      {busy ? "অপেক্ষা করুন…" : "অনুমোদন করুন"}
                    </button>
                    <button
                      type="button"
                      disabled={decide.isPending}
                      onClick={() => setConfirm({ item, decision: "reject" })}
                      className="inline-flex min-h-11 w-full min-w-0 items-center justify-center gap-1.5 whitespace-nowrap rounded-xl bg-rose-600 px-2 text-sm font-semibold active:scale-[0.98] transition-all duration-150 text-white shadow-xs disabled:opacity-50"
                    >
                      <XCircle aria-hidden className="size-4" />
                      বাতিল করুন
                    </button>
                  </div>
                </div>
              )}
            </section>
          );
        })
      )}

      {confirm && (
        <ConfirmDialog
          title={
            confirm.decision === "approve"
              ? "রিকোয়েস্ট অনুমোদন করবেন?"
              : "রিকোয়েস্ট বাতিল করবেন?"
          }
          body={
            confirm.decision === "approve"
              ? `${confirm.item.mess?.name ?? "অজানা মেস"} মেসের জন্য ${formatBDT(confirm.item.amountPaisa)} পেমেন্ট (TrxID: ${confirm.item.trxId}) অনুমোদন করলে প্রো প্ল্যান চালু হয়ে যাবে।`
              : `${confirm.item.mess?.name ?? "অজানা মেস"} মেসের ${formatBDT(confirm.item.amountPaisa)} পেমেন্ট রিকোয়েস্ট (TrxID: ${confirm.item.trxId}) বাতিল হয়ে যাবে এবং প্রো চালু হবে না।`
          }
          confirmLabel={
            confirm.decision === "approve" ? "হ্যাঁ, অনুমোদন করুন" : "হ্যাঁ, বাতিল করুন"
          }
          busy={decide.isPending}
          tone={confirm.decision === "approve" ? "primary" : "danger"}
          onCancel={() => setConfirm(null)}
          onConfirm={() =>
            decide.mutate({ id: confirm.item.id, decision: confirm.decision })
          }
        />
      )}
      <ToastBanner toast={toast} />
    </div>
  );
}
