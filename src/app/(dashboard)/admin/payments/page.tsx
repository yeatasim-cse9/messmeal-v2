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
import { AdminSkeleton } from "@/components/ui/Skeleton";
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
    credentials: "same-origin",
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
    onSuccess: (_d, vars) => {
      showToast(
        vars.decision === "approve" ? "প্রো চালু হয়েছে" : "রিকোয়েস্ট বাতিল হয়েছে",
      );
      setConfirm(null);
      setNotes((n) => {
        const next = { ...n };
        delete next[vars.id];
        return next;
      });
      void queryClient.invalidateQueries({ queryKey: ["admin-payments"] });
      void queryClient.invalidateQueries({ queryKey: ["billing"] });
      void queryClient.invalidateQueries({ queryKey: ["messes"] });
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
    <div className="min-w-0">
      <h1 className="text-2xl font-bold">সুপার অ্যাডমিন — পেমেন্ট যাচাই</h1>
      <p className="mt-1 text-sm text-muted-foreground">
        বকেয়া bKash/Nagad প্রো রিকোয়েস্ট অনুমোদন ও বাতিল
      </p>
    </div>
  );

  if (error && (error as Error & { status?: number }).status === 403) {
    return (
      <div className="mx-auto flex w-full min-w-0 max-w-3xl flex-col gap-4">
        {header}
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
            className="mt-4 inline-flex min-h-11 items-center justify-center rounded-full bg-emerald-600 px-4 text-sm font-semibold text-white shadow-xs"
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

      <div className="grid min-w-0 grid-cols-2 gap-3 lg:grid-cols-3">
        {kpis.map((k, i) => (
          <button
            key={k.key}
            type="button"
            onClick={() => setStatus(k.key)}
            aria-pressed={status === k.key}
            className={cn(
              "min-w-0 rounded-2xl border bg-card p-4 text-left shadow-xs",
              i === 2 && "col-span-2 lg:col-span-1",
              status === k.key && "border-emerald-600",
            )}
          >
            <span className={cn("flex size-9 items-center justify-center rounded-full", k.tone)}>
              {k.icon}
            </span>
            <span className="mt-2 block text-2xl font-bold tabular-nums">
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
              "inline-flex min-h-10 items-center gap-1.5 rounded-full px-4 text-sm font-semibold",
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
            className="mt-3 inline-flex min-h-11 items-center justify-center rounded-full border bg-card px-4 text-sm font-semibold hover:bg-accent"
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
                <div className="flex min-w-0 flex-wrap items-center gap-2">
                  <dt className="text-muted-foreground">TrxID:</dt>
                  <dd className="min-w-0 break-all font-mono font-semibold">
                    {item.trxId}
                  </dd>
                  <button
                    type="button"
                    onClick={() => void copy(item.trxId, "TrxID")}
                    className="inline-flex min-h-10 items-center gap-1 rounded-full border bg-card px-3 text-xs font-semibold hover:bg-accent"
                  >
                    <Copy aria-hidden className="size-3.5" /> কপি করুন
                  </button>
                </div>
                <div className="flex min-w-0 flex-wrap items-center gap-2">
                  <dt className="text-muted-foreground">প্রেরকের নম্বর:</dt>
                  <dd className="min-w-0 break-all font-mono font-semibold tabular-nums">
                    {item.senderPhone ?? "—"}
                  </dd>
                  {item.senderPhone && (
                    <button
                      type="button"
                      onClick={() => void copy(item.senderPhone!, "প্রেরকের নম্বর")}
                      className="inline-flex min-h-10 items-center gap-1 rounded-full border bg-card px-3 text-xs font-semibold hover:bg-accent"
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
                {validUntil && (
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
                  <div className="mt-3 flex flex-wrap gap-2">
                    <button
                      type="button"
                      disabled={decide.isPending}
                      onClick={() => setConfirm({ item, decision: "approve" })}
                      className="inline-flex min-h-11 flex-1 items-center justify-center gap-1.5 rounded-full bg-emerald-600 px-4 text-sm font-semibold text-white shadow-xs disabled:opacity-50"
                    >
                      <CheckCircle2 aria-hidden className="size-4" />
                      {busy ? "অপেক্ষা করুন…" : "অনুমোদন করুন"}
                    </button>
                    <button
                      type="button"
                      disabled={decide.isPending}
                      onClick={() => setConfirm({ item, decision: "reject" })}
                      className="inline-flex min-h-11 flex-1 items-center justify-center gap-1.5 rounded-full bg-rose-600 px-4 text-sm font-semibold text-white shadow-xs disabled:opacity-50"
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
