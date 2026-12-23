"use client";

import { PageSkeleton } from "@/components/ui/Skeleton";

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useMemo, useState } from "react";
import { useMess } from "@/components/providers/MessProvider";
import { toBnDigits } from "@/lib/date";
import { formatBDT, paisaToTaka } from "@/lib/money";
import { defaultDateForMonth } from "@/lib/validators/meal";

interface Member { id: string; displayName: string; role: string; status: string }
type Method = "bKash" | "Nagad" | "Rocket" | "cash" | "bank";
interface DepositRow {
  id: string; date: string; memberId: string; amountPaisa: number;
  method: Method; trxId: string; status: "pending" | "verified" | "rejected";
  runningTotalPaisa: number;
}
interface DepositsResponse {
  monthStatus: string; myRole: string; myMembershipId: string;
  members: Member[]; deposits: DepositRow[];
  verifiedTotalPaisa: number; pendingTotalPaisa: number;
}

async function api<T>(url: string, init?: RequestInit): Promise<T> {
  const res = await fetch(url, {
    credentials: "same-origin",
    headers: { "Content-Type": "application/json" },
    ...init,
  });
  const data = (await res.json().catch(() => ({}))) as T & { error?: { message?: string } };
  if (!res.ok) throw new Error(data.error?.message ?? "কিছু একটা ভুল হয়েছে");
  return data;
}

const methodLabel = (m: Method) =>
  m === "cash" ? "Cash" : m === "bank" ? "Bank" : m;
const statusLabel = (s: DepositRow["status"]) =>
  s === "verified" ? "ভেরিফায়েড" : s === "pending" ? "পেন্ডিং" : "বাতিল";

export default function DepositsPage() {
  const { activeMessId, selectedMonth } = useMess();
  const queryClient = useQueryClient();
  const [toast, setToast] = useState<string | null>(null);
  const [editing, setEditing] = useState<DepositRow | null>(null);

  const base = `/api/messes/${activeMessId}/months/${selectedMonth}`;
  const { data, isLoading } = useQuery({
    queryKey: ["deposits", activeMessId, selectedMonth],
    enabled: !!activeMessId,
    queryFn: () => api<DepositsResponse>(`${base}/deposits`),
  });

  const showToast = (msg: string) => {
    setToast(msg);
    setTimeout(() => setToast(null), 2800);
  };
  const invalidate = () => {
    void queryClient.invalidateQueries({ queryKey: ["deposits"] });
    void queryClient.invalidateQueries({ queryKey: ["summary"] });
  };
  const saveDeposit = useMutation({
    mutationFn: (vars: { id?: string; body: Record<string, unknown> }) =>
      api(vars.id ? `${base}/deposits/${vars.id}` : `${base}/deposits`, {
        method: vars.id ? "PATCH" : "POST",
        body: JSON.stringify(vars.body),
      }),
    onSuccess: () => { invalidate(); setEditing(null); showToast("জমা Save হয়েছে"); },
    onError: (e: Error) => showToast(e.message),
  });
  const actDeposit = useMutation({
    mutationFn: (vars: { id: string; action: "verify" | "reject" }) =>
      api(`${base}/deposits/${vars.id}`, {
        method: "PATCH",
        body: JSON.stringify({ action: vars.action }),
      }),
    onSuccess: (_d, vars) => {
      invalidate();
      showToast(vars.action === "verify" ? "জমা Verify হয়েছে" : "জমা Reject হয়েছে");
    },
    onError: (e: Error) => showToast(e.message),
  });
  const deleteDeposit = useMutation({
    mutationFn: (id: string) => api(`${base}/deposits/${id}`, { method: "DELETE" }),
    onSuccess: () => { invalidate(); showToast("জমা মুছে ফেলা হয়েছে"); },
    onError: (e: Error) => showToast(e.message),
  });

  const memberName = useMemo(() => {
    const map = new Map((data?.members ?? []).map((m) => [m.id, m.displayName]));
    return (id: string) => map.get(id) ?? "সদস্য";
  }, [data]);

  if (!activeMessId) return <p>আগে একটি মেস বেছে নিন।</p>;
  if (isLoading || !data) return <PageSkeleton />;

  const privileged = data.myRole === "manager" || data.myRole === "co_manager";
  const locked = data.monthStatus === "locked";
  const activeMembers = data.members.filter((m) => m.status === "active");
  const pending = data.deposits.filter((d) => d.status === "pending");

  const grouped = new Map<string, DepositRow[]>();
  for (const d of data.deposits) {
    const arr = grouped.get(d.date) ?? [];
    arr.push(d);
    grouped.set(d.date, arr);
  }

  return (
    <div className="space-y-4 pb-24">
      <h1 className="text-2xl font-bold">জমা</h1>
      {locked && (
        <div className="rounded-md border border-destructive bg-card px-4 py-3 text-sm text-destructive">
          এই মাসের হিসাব লক করা আছে — জমা পরিবর্তন করা যাবে না।
        </div>
      )}

      <div className="grid grid-cols-2 gap-2">
        <div className="rounded-md border border-emerald-500 bg-emerald-50 p-3 text-emerald-900 dark:bg-emerald-950 dark:text-emerald-100">
          <p className="text-xs">ভেরিফায়েড জমা</p>
          <p className="text-lg font-semibold tabular-nums">{formatBDT(data.verifiedTotalPaisa)}</p>
        </div>
        <div className={`rounded-md border p-3 ${data.pendingTotalPaisa > 0 ? "border-amber-500 bg-amber-50 text-amber-900 dark:bg-amber-950 dark:text-amber-100" : "bg-card"}`}>
          <p className="text-xs">পেন্ডিং জমা</p>
          <p className="text-lg font-semibold tabular-nums">{formatBDT(data.pendingTotalPaisa)}</p>
        </div>
      </div>

      {privileged && !locked && pending.length > 0 && (
        <section className="space-y-2 rounded-md border border-amber-500 bg-amber-50 p-3 dark:bg-amber-950/40">
          <h2 className="font-semibold">Pending Approval ({toBnDigits(String(pending.length))})</h2>
          {pending.map((d) => (
            <article key={d.id} className="rounded-md border bg-card p-3 text-sm">
              <div className="flex flex-wrap items-center gap-2">
                <span className="font-medium">{memberName(d.memberId)}</span>
                <span className="rounded-full border px-2 py-0.5 text-xs">{methodLabel(d.method)}</span>
                {d.trxId && <span className="rounded bg-muted px-2 py-0.5 font-mono text-xs">{d.trxId}</span>}
                <span className="text-muted-foreground">{toBnDigits(d.date)}</span>
                <span className="ml-auto font-semibold tabular-nums">{formatBDT(d.amountPaisa)}</span>
              </div>
              <div className="mt-2 flex gap-2">
                <button
                  className="rounded bg-primary px-3 py-1 text-primary-foreground"
                  disabled={actDeposit.isPending}
                  onClick={() => actDeposit.mutate({ id: d.id, action: "verify" })}
                >
                  Verify করুন
                </button>
                <button
                  className="rounded border px-3 py-1 text-destructive"
                  disabled={actDeposit.isPending}
                  onClick={() => actDeposit.mutate({ id: d.id, action: "reject" })}
                >
                  Reject
                </button>
              </div>
            </article>
          ))}
        </section>
      )}

      {!locked && (
        <DepositForm
          key={editing?.id ?? `new-${selectedMonth}-${data.myRole}`}
          monthKey={selectedMonth}
          members={activeMembers}
          privileged={privileged}
          editing={editing}
          saving={saveDeposit.isPending}
          onCancel={() => setEditing(null)}
          onSave={(body) => saveDeposit.mutate({ id: editing?.id, body })}
        />
      )}

      {[...grouped.entries()].map(([date, rows]) => (
        <section key={date} className="space-y-2">
          <h2 className="text-sm font-semibold text-muted-foreground">
            {toBnDigits(date)} · চলমান ভেরিফায়েড মোট{" "}
            {formatBDT(rows[rows.length - 1]?.runningTotalPaisa ?? 0)}
          </h2>
          {rows.map((d) => (
            <article key={d.id} className="rounded-md border bg-card p-3">
              <div className="flex flex-wrap items-center gap-2">
                <span className="font-medium">{memberName(d.memberId)}</span>
                <span className={`rounded-full border px-2 py-0.5 text-xs ${
                  d.status === "verified"
                    ? "border-emerald-500 text-emerald-700 dark:text-emerald-300"
                    : d.status === "pending"
                      ? "border-amber-500 text-amber-700 dark:text-amber-300"
                      : "border-destructive text-destructive"
                }`}>
                  {statusLabel(d.status)}
                </span>
                <span className="rounded-full border px-2 py-0.5 text-xs">{methodLabel(d.method)}</span>
                {d.trxId && <span className="rounded bg-muted px-2 py-0.5 font-mono text-xs">{d.trxId}</span>}
                <span className="ml-auto font-semibold tabular-nums">{formatBDT(d.amountPaisa)}</span>
              </div>
              {privileged && !locked && (
                <div className="mt-2 flex gap-2 text-sm">
                  <button className="rounded border px-3 py-1" onClick={() => setEditing(d)}>Edit</button>
                  <button
                    className="rounded border px-3 py-1 text-destructive"
                    onClick={() => {
                      if (window.confirm("এই জমা মুছে ফেলবেন?")) deleteDeposit.mutate(d.id);
                    }}
                  >
                    মুছুন
                  </button>
                </div>
              )}
            </article>
          ))}
        </section>
      ))}
      {data.deposits.length === 0 && <p className="text-muted-foreground">কোনো জমা নেই।</p>}

      {toast && (
        <div className="fixed bottom-20 left-1/2 z-50 -translate-x-1/2 rounded bg-foreground px-4 py-2 text-sm text-background md:bottom-6">
          {toast}
        </div>
      )}
    </div>
  );
}

function DepositForm({ monthKey, members, privileged, editing, saving, onCancel, onSave }: {
  monthKey: string; members: Member[]; privileged: boolean;
  editing: DepositRow | null; saving: boolean; onCancel: () => void;
  onSave: (body: Record<string, unknown>) => void;
}) {
  const [date, setDate] = useState(editing?.date ?? defaultDateForMonth(monthKey));
  const [memberId, setMemberId] = useState(editing?.memberId ?? members[0]?.id ?? "");
  const [amount, setAmount] = useState(editing ? String(paisaToTaka(editing.amountPaisa)) : "");
  const [method, setMethod] = useState<Method>(editing?.method ?? "bKash");
  const [trxId, setTrxId] = useState(editing?.trxId ?? "");
  const amountNum = Number(amount);
  const trxRequired = !privileged && method !== "cash";
  const valid =
    Number.isFinite(amountNum) && amountNum > 0 &&
    (!privileged || !!memberId) &&
    (!trxRequired || trxId.trim().length >= 4);

  return (
    <form
      className="grid gap-2 rounded-md border bg-card p-3 sm:grid-cols-2"
      onSubmit={(ev) => {
        ev.preventDefault();
        if (!valid) return;
        onSave(
          privileged
            ? { date, memberId, amountTaka: amountNum, method, trxId: trxId.trim() }
            : { date, amountTaka: amountNum, method, trxId: trxId.trim() },
        );
        if (!editing) { setAmount(""); setTrxId(""); }
      }}
    >
      <h2 className="font-semibold sm:col-span-2">
        {editing ? "জমা Edit করুন" : privileged ? "নতুন জমা যোগ করুন" : "আমার জমা সাবমিট করুন"}
      </h2>
      {!privileged && (
        <p className="text-sm text-muted-foreground sm:col-span-2">
          জমা সাবমিটের পর Manager Verify করলেই টাকাটি আপনার Balance-এ যোগ হবে।
        </p>
      )}
      <label className="text-sm">তারিখ
        <input type="date" value={date} min={`${monthKey}-01`}
          onChange={(e) => setDate(e.target.value)}
          className="mt-1 w-full rounded border bg-background px-3 py-2" />
      </label>
      {privileged && (
        <label className="text-sm">সদস্য
          <select value={memberId} onChange={(e) => setMemberId(e.target.value)}
            className="mt-1 w-full rounded border bg-background px-3 py-2">
            <option value="">বেছে নিন</option>
            {members.map((m) => (
              <option key={m.id} value={m.id}>{m.displayName}</option>
            ))}
          </select>
        </label>
      )}
      <label className="text-sm">টাকা (৳)
        <input type="number" inputMode="decimal" min="0" step="0.01" value={amount}
          onChange={(e) => setAmount(e.target.value)}
          className="mt-1 w-full rounded border bg-background px-3 py-2 tabular-nums" />
      </label>
      <label className="text-sm">মাধ্যম
        <select value={method} onChange={(e) => setMethod(e.target.value as Method)}
          className="mt-1 w-full rounded border bg-background px-3 py-2">
          <option value="bKash">bKash</option>
          <option value="Nagad">Nagad</option>
          <option value="Rocket">Rocket</option>
          <option value="cash">Cash</option>
          <option value="bank">Bank</option>
        </select>
      </label>
      <label className={`text-sm sm:col-span-2 ${trxRequired ? "font-semibold text-primary" : ""}`}>
        TrxID{trxRequired ? " (অবশ্যই, কমপক্ষে ৪ অক্ষর)" : " (ঐচ্ছিক)"}
        <input value={trxId} onChange={(e) => setTrxId(e.target.value)}
          placeholder="যেমন: 9HX7K2LMNP"
          className="mt-1 w-full rounded border bg-background px-3 py-2 font-mono" />
      </label>
      <div className="flex gap-2 sm:col-span-2">
        <button type="submit" disabled={!valid || saving}
          className="rounded bg-primary px-4 py-2 text-primary-foreground disabled:opacity-50">
          {editing ? "Update করুন" : privileged ? "জমা যোগ করুন" : "জমা সাবমিট করুন"}
        </button>
        {editing && (
          <button type="button" className="rounded border px-4 py-2" onClick={onCancel}>
            বাতিল
          </button>
        )}
      </div>
    </form>
  );
}
