"use client";

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import { useMess } from "@/components/providers/MessProvider";
import { toBnDigits } from "@/lib/date";
import { formatBDT } from "@/lib/money";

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
}
interface BillingResponse {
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
    credentials: "same-origin",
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
  s === "pending" ? "যাচাই চলছে" : s === "active" ? "অ্যাক্টিভ" : "বাতিল";

export default function BillingPage() {
  const { activeMessId } = useMess();
  const queryClient = useQueryClient();
  const [toast, setToast] = useState<string | null>(null);
  const [cycle, setCycle] = useState<"monthly" | "yearly">("monthly");
  const [method, setMethod] = useState<"bKash" | "Nagad">("bKash");
  const [senderPhone, setSenderPhone] = useState("");
  const [trxId, setTrxId] = useState("");

  const { data, isLoading } = useQuery({
    queryKey: ["billing", activeMessId],
    enabled: !!activeMessId,
    queryFn: () => api<BillingResponse>(`/api/messes/${activeMessId}/billing`),
  });

  const showToast = (msg: string) => {
    setToast(msg);
    setTimeout(() => setToast(null), 3200);
  };

  const submit = useMutation({
    mutationFn: () =>
      api(`/api/messes/${activeMessId}/billing/request`, {
        method: "POST",
        body: JSON.stringify({ billingCycle: cycle, method, senderPhone, trxId }),
      }),
    onSuccess: () => {
      setTrxId("");
      showToast("রিকোয়েস্ট পাঠানো হয়েছে — যাচাই শেষে প্রো চালু হবে");
      void queryClient.invalidateQueries({ queryKey: ["billing"] });
    },
    onError: (e: Error) => showToast(e.message),
  });

  const copy = async (text: string) => {
    try {
      await navigator.clipboard.writeText(text);
      showToast("নম্বর কপি হয়েছে");
    } catch {
      showToast("কপি করা যায়নি");
    }
  };

  if (!activeMessId) return <p className="text-sm text-muted-foreground">আগে একটি মেস বেছে নিন।</p>;
  if (isLoading || !data) return <p className="text-sm text-muted-foreground">লোড হচ্ছে…</p>;

  const isPro = data.effectivePlan.plan === "pro";
  const isManager = data.myRole === "manager";
  const usagePct = Math.min(100, (data.activeMemberCount / data.freeMemberLimit) * 100);
  const number = method === "bKash" ? data.paymentNumbers.bkash : data.paymentNumbers.nagad;

  return (
    <div className="mx-auto flex w-full max-w-3xl flex-col gap-4">
      <h1 className="text-xl font-bold">প্ল্যান ও বিলিং</h1>

      <section className="rounded-lg border bg-card p-4">
        <div className="flex items-center gap-2">
          <h2 className="font-semibold">বর্তমান প্ল্যান</h2>
          <span className={`rounded-full px-2 py-0.5 text-xs font-semibold ${isPro ? "bg-emerald-100 text-emerald-800 dark:bg-emerald-950 dark:text-emerald-200" : "bg-muted text-muted-foreground"}`}>
            {isPro ? "প্রো" : "ফ্রি"}
          </span>
          {data.effectivePlan.isExpired && (
            <span className="rounded-full bg-rose-100 px-2 py-0.5 text-xs font-semibold text-rose-800">মেয়াদ শেষ</span>
          )}
        </div>
        {isPro ? (
          <p className="mt-2 text-sm text-muted-foreground">
            আরও {toBnDigits(data.effectivePlan.daysRemaining)} দিন বাকি
            {data.planExpiresAt ? ` (${new Date(data.planExpiresAt).toLocaleDateString("bn-BD")})` : ""}
            {" "}· সদস্য সীমা নেই
          </p>
        ) : (
          <>
            <p className="mt-2 text-sm text-muted-foreground">
              সক্রিয় সদস্য: {toBnDigits(data.activeMemberCount)} / {toBnDigits(data.freeMemberLimit)} জন
            </p>
            <div className="mt-2 h-2 overflow-hidden rounded-full bg-muted">
              <div className="h-full bg-emerald-500" style={{ width: `${usagePct}%` }} />
            </div>
          </>
        )}
      </section>

      <section className="grid gap-3 sm:grid-cols-2">
        {(
          [
            { key: "monthly" as const, title: "প্রো মাসিক — ৳৯৯/মাস", sub: "৩০ দিন · সীমাহীন সদস্য" },
            { key: "yearly" as const, title: "প্রো বার্ষিক — ৳৯৯৯/বছর (২ মাস ফ্রি)", sub: "৩৬৫ দিন · সীমাহীন সদস্য" },
          ]
        ).map((p) => (
          <button
            key={p.key}
            type="button"
            onClick={() => setCycle(p.key)}
            className={`rounded-lg border p-4 text-left ${cycle === p.key ? "border-emerald-500 ring-1 ring-emerald-500" : "bg-card"}`}
          >
            <p className="font-semibold">{p.title}</p>
            <p className="mt-1 text-sm text-muted-foreground">{p.sub}</p>
          </button>
        ))}
      </section>

      {isManager ? (
        <section className="rounded-lg border bg-card p-4">
          <h2 className="font-semibold">bKash / Nagad Send Money করে আপগ্রেড করুন</h2>
          <ol className="mt-2 list-decimal space-y-1 pl-5 text-sm text-muted-foreground">
            <li>নিচের নম্বরে {cycle === "monthly" ? "৳৯৯" : "৳৯৯৯"} Send Money করুন।</li>
            <li>পেমেন্টের TrxID টি সংরক্ষণ করুন।</li>
            <li>নিচের ফর্মে আপনার নম্বর ও TrxID দিয়ে রিকোয়েস্ট পাঠান — যাচাই শেষে প্রো চালু হবে।</li>
          </ol>
          <div className="mt-3 flex flex-wrap gap-2">
            {(["bKash", "Nagad"] as const).map((m) => {
              const num = m === "bKash" ? data.paymentNumbers.bkash : data.paymentNumbers.nagad;
              return (
                <div key={m} className="flex items-center gap-2 rounded-md border px-3 py-2 text-sm">
                  <span className="font-semibold">{m}:</span>
                  <span className="font-mono tabular-nums">{num || "নম্বর সেট করা হয়নি"}</span>
                  {num && (
                    <button type="button" onClick={() => void copy(num)} className="rounded bg-muted px-2 py-1 text-xs font-medium">
                      কপি করুন
                    </button>
                  )}
                </div>
              );
            })}
          </div>
          <form
            className="mt-4 grid gap-3 sm:grid-cols-3"
            onSubmit={(e) => {
              e.preventDefault();
              submit.mutate();
            }}
          >
            <label className="flex flex-col gap-1 text-sm">
              মাধ্যম
              <select value={method} onChange={(e) => setMethod(e.target.value as "bKash" | "Nagad")} className="rounded-md border bg-background px-2 py-2">
                <option value="bKash">bKash</option>
                <option value="Nagad">Nagad</option>
              </select>
            </label>
            <label className="flex flex-col gap-1 text-sm">
              আপনার মোবাইল নম্বর
              <input value={senderPhone} onChange={(e) => setSenderPhone(e.target.value)} placeholder="01XXXXXXXXX" className="rounded-md border bg-background px-2 py-2" required />
            </label>
            <label className="flex flex-col gap-1 text-sm">
              TrxID
              <input value={trxId} onChange={(e) => setTrxId(e.target.value)} placeholder="যেমন: 9HX7K2LMNP" className="rounded-md border bg-background px-2 py-2 font-mono" required />
            </label>
            <button
              type="submit"
              disabled={submit.isPending || !number}
              className="rounded-md bg-emerald-600 px-4 py-2 font-semibold text-white disabled:opacity-50 sm:col-span-3"
            >
              {submit.isPending ? "পাঠানো হচ্ছে…" : "আপগ্রেড রিকোয়েস্ট পাঠান"}
            </button>
          </form>
        </section>
      ) : (
        <p className="rounded-lg border bg-card p-4 text-sm text-muted-foreground">
          প্রো আপগ্রেডের রিকোয়েস্ট শুধু মেস ম্যানেজার পাঠাতে পারবেন।
        </p>
      )}

      <section className="rounded-lg border bg-card p-4">
        <h2 className="font-semibold">রিকোয়েস্ট ইতিহাস</h2>
        {data.history.length === 0 ? (
          <p className="mt-2 text-sm text-muted-foreground">এখনো কোনো রিকোয়েস্ট নেই।</p>
        ) : (
          <div className="mt-3 overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b text-left text-muted-foreground">
                  <th className="py-2 pr-2">অবস্থা</th>
                  <th className="py-2 pr-2">TrxID</th>
                  <th className="py-2 pr-2">টাকা</th>
                  <th className="py-2">মেয়াদ</th>
                </tr>
              </thead>
              <tbody>
                {data.history.map((h) => (
                  <tr key={h.id} className="border-b last:border-0">
                    <td className="py-2 pr-2">
                      <span className={`rounded-full px-2 py-0.5 text-xs font-semibold ${h.status === "active" ? "bg-emerald-100 text-emerald-800" : h.status === "pending" ? "bg-amber-100 text-amber-800" : "bg-rose-100 text-rose-800"}`}>
                        {statusLabel(h.status)}
                      </span>
                    </td>
                    <td className="py-2 pr-2 font-mono">{h.trxId}</td>
                    <td className="py-2 pr-2 tabular-nums">{formatBDT(h.amountPaisa)}</td>
                    <td className="py-2 text-muted-foreground">
                      {h.status === "active" && h.validUntil
                        ? new Date(h.validUntil).toLocaleDateString("bn-BD")
                        : "—"}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>

      {toast && (
        <div className="fixed bottom-20 left-1/2 z-30 -translate-x-1/2 rounded-md bg-foreground px-4 py-2 text-sm text-background shadow md:bottom-6">
          {toast}
        </div>
      )}
    </div>
  );
}
