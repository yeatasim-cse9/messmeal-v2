"use client";

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import { formatBDT } from "@/lib/money";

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
  { key: "pending", label: "পেন্ডিং" },
  { key: "active", label: "অ্যাক্টিভ" },
  { key: "failed", label: "বাতিল" },
  { key: "all", label: "সব" },
];

export default function AdminPaymentsPage() {
  const queryClient = useQueryClient();
  const [status, setStatus] = useState<StatusFilter>("pending");
  const [notes, setNotes] = useState<Record<string, string>>({});
  const [toast, setToast] = useState<string | null>(null);

  const { data, isLoading, error } = useQuery({
    queryKey: ["admin-payments", status],
    queryFn: () => api<{ items: PaymentItem[] }>(`/api/admin/payments?status=${status}`),
    retry: false,
  });

  const showToast = (msg: string) => {
    setToast(msg);
    setTimeout(() => setToast(null), 3200);
  };

  const decide = useMutation({
    mutationFn: ({ id, decision }: { id: string; decision: "approve" | "reject" }) =>
      api(`/api/admin/payments/${id}/decision`, {
        method: "POST",
        body: JSON.stringify({ decision, note: notes[id] ?? "" }),
      }),
    onSuccess: (_d, vars) => {
      showToast(vars.decision === "approve" ? "প্রো চালু হয়েছে" : "রিকোয়েস্ট বাতিল হয়েছে");
      void queryClient.invalidateQueries({ queryKey: ["admin-payments"] });
      void queryClient.invalidateQueries({ queryKey: ["billing"] });
      void queryClient.invalidateQueries({ queryKey: ["messes"] });
    },
    onError: (e: Error) => showToast(e.message),
  });

  const copy = async (text: string) => {
    try {
      await navigator.clipboard.writeText(text);
      showToast("TrxID কপি হয়েছে");
    } catch {
      showToast("কপি করা যায়নি");
    }
  };

  if (error && (error as Error & { status?: number }).status === 403) {
    return (
      <div className="mx-auto w-full max-w-3xl rounded-lg border bg-card p-6 text-center">
        <h1 className="text-lg font-bold">অনুমতি নেই</h1>
        <p className="mt-2 text-sm text-muted-foreground">
          শুধু সুপার অ্যাডমিন এই পেজে ঢুকতে পারবেন।
        </p>
      </div>
    );
  }

  return (
    <div className="mx-auto flex w-full max-w-3xl flex-col gap-4">
      <h1 className="text-xl font-bold">পেমেন্ট যাচাই (সুপার অ্যাডমিন)</h1>
      <div className="flex flex-wrap gap-2">
        {TABS.map((t) => (
          <button
            key={t.key}
            type="button"
            onClick={() => setStatus(t.key)}
            className={`rounded-full border px-3 py-1.5 text-sm font-medium ${status === t.key ? "bg-emerald-600 text-white" : "bg-card"}`}
          >
            {t.label}
          </button>
        ))}
      </div>

      {isLoading ? (
        <p className="text-sm text-muted-foreground">লোড হচ্ছে…</p>
      ) : error ? (
        <p className="text-sm text-rose-600">{(error as Error).message}</p>
      ) : !data || data.items.length === 0 ? (
        <p className="rounded-lg border bg-card p-4 text-sm text-muted-foreground">
          এই তালিকায় কোনো রিকোয়েস্ট নেই।
        </p>
      ) : (
        data.items.map((item) => (
          <section key={item.id} className="rounded-lg border bg-card p-4">
            <div className="flex flex-wrap items-center gap-2">
              <h2 className="font-semibold">{item.mess?.name ?? "অজানা মেস"}</h2>
              <span className="rounded-full bg-muted px-2 py-0.5 text-xs font-semibold">
                {item.billingCycle === "yearly" ? "প্রো বার্ষিক" : "প্রো মাসিক"}
              </span>
              <span className="text-sm font-bold tabular-nums">{formatBDT(item.amountPaisa)}</span>
            </div>
            <dl className="mt-3 grid gap-1 text-sm sm:grid-cols-2">
              <div>মাধ্যম: <span className="font-medium">{item.method ?? "—"}</span></div>
              <div>প্রেরকের নম্বর: <span className="font-mono tabular-nums">{item.senderPhone ?? "—"}</span></div>
              <div className="flex items-center gap-2">
                TrxID: <span className="font-mono font-semibold">{item.trxId}</span>
                <button type="button" onClick={() => void copy(item.trxId)} className="rounded bg-muted px-2 py-1 text-xs font-medium">
                  কপি করুন
                </button>
              </div>
              <div>
                রিকোয়েস্টকারী: {item.requestedByName ?? "—"}
                {item.requestedByEmail ? ` (${item.requestedByEmail})` : ""}
              </div>
            </dl>
            {item.status === "pending" && (
              <div className="mt-3 flex flex-col gap-2 sm:flex-row">
                <input
                  value={notes[item.id] ?? ""}
                  onChange={(e) => setNotes((n) => ({ ...n, [item.id]: e.target.value }))}
                  placeholder="নোট (ঐচ্ছিক)"
                  className="flex-1 rounded-md border bg-background px-2 py-2 text-sm"
                />
                <button
                  type="button"
                  disabled={decide.isPending}
                  onClick={() => decide.mutate({ id: item.id, decision: "approve" })}
                  className="rounded-md bg-emerald-600 px-4 py-2 font-semibold text-white disabled:opacity-50"
                >
                  Approve (Pro চালু করুন)
                </button>
                <button
                  type="button"
                  disabled={decide.isPending}
                  onClick={() => decide.mutate({ id: item.id, decision: "reject" })}
                  className="rounded-md bg-rose-600 px-4 py-2 font-semibold text-white disabled:opacity-50"
                >
                  Reject
                </button>
              </div>
            )}
          </section>
        ))
      )}

      {toast && (
        <div className="fixed bottom-20 left-1/2 z-30 -translate-x-1/2 rounded-md bg-foreground px-4 py-2 text-sm text-background shadow md:bottom-6">
          {toast}
        </div>
      )}
    </div>
  );
}
