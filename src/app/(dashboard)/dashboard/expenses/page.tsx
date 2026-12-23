"use client";

import { PageSkeleton } from "@/components/ui/Skeleton";

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useMemo, useState } from "react";
import { useMess } from "@/components/providers/MessProvider";
import { toBnDigits } from "@/lib/date";
import { formatBDT, paisaToTaka } from "@/lib/money";
import { defaultDateForMonth } from "@/lib/validators/meal";

interface Member { id: string; displayName: string; role: string; status: string }
interface ExpenseRow {
  id: string; date: string; desc: string; category: "bazaar" | "other";
  source: "shared" | "personal" | "baki"; paidByMemberId: string | null;
  amountPaisa: number; bakiPaidPaisa: number; bakiRemainingPaisa: number;
  runningTotalPaisa: number;
}
interface BakiPaymentRow {
  id: string; expenseId: string; date: string;
  paidFrom: "shared" | "personal"; paidByMemberId: string | null;
  amountPaisa: number; note: string;
}
interface ExpensesResponse {
  monthStatus: string; myRole: string; members: Member[];
  expenses: ExpenseRow[]; bakiPayments: BakiPaymentRow[];
  totals: {
    foodCostPaisa: number; otherCostPaisa: number;
    totalBakiCreatedPaisa: number; totalBakiPaidPaisa: number; bakiDuePaisa: number;
  };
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

const sourceLabel = (s: ExpenseRow["source"]) =>
  s === "shared" ? "Shared Fund" : s === "personal" ? "Personal" : "দোকানে বাকি";

type Filter = "all" | "bazaar" | "other" | "baki";

export default function ExpensesPage() {
  const { activeMessId, selectedMonth } = useMess();
  const queryClient = useQueryClient();
  const [toast, setToast] = useState<string | null>(null);
  const [filter, setFilter] = useState<Filter>("all");
  const [search, setSearch] = useState("");
  const [editing, setEditing] = useState<ExpenseRow | null>(null);
  const [paying, setPaying] = useState<ExpenseRow | null>(null);

  const base = `/api/messes/${activeMessId}/months/${selectedMonth}`;
  const { data, isLoading } = useQuery({
    queryKey: ["expenses", activeMessId, selectedMonth],
    enabled: !!activeMessId,
    queryFn: () => api<ExpensesResponse>(`${base}/expenses`),
  });

  const showToast = (msg: string) => {
    setToast(msg);
    setTimeout(() => setToast(null), 2800);
  };
  const invalidate = () => {
    void queryClient.invalidateQueries({ queryKey: ["expenses"] });
    void queryClient.invalidateQueries({ queryKey: ["summary"] });
  };
  const onErr = (e: Error) => showToast(e.message);

  const saveExpense = useMutation({
    mutationFn: (vars: { id?: string; body: Record<string, unknown> }) =>
      api(vars.id ? `${base}/expenses/${vars.id}` : `${base}/expenses`, {
        method: vars.id ? "PATCH" : "POST",
        body: JSON.stringify(vars.body),
      }),
    onSuccess: () => { invalidate(); setEditing(null); showToast("খরচ Save হয়েছে"); },
    onError: onErr,
  });
  const deleteExpense = useMutation({
    mutationFn: (id: string) => api(`${base}/expenses/${id}`, { method: "DELETE" }),
    onSuccess: () => { invalidate(); showToast("খরচ মুছে ফেলা হয়েছে"); },
    onError: onErr,
  });
  const payBaki = useMutation({
    mutationFn: (body: Record<string, unknown>) =>
      api(`${base}/baki-payments`, { method: "POST", body: JSON.stringify(body) }),
    onSuccess: () => { invalidate(); setPaying(null); showToast("বাকি পরিশোধ Save হয়েছে"); },
    onError: onErr,
  });
  const deletePayment = useMutation({
    mutationFn: (id: string) => api(`${base}/baki-payments/${id}`, { method: "DELETE" }),
    onSuccess: () => { invalidate(); showToast("পরিশোধ এন্ট্রি মুছে ফেলা হয়েছে"); },
    onError: onErr,
  });

  const memberName = useMemo(() => {
    const map = new Map((data?.members ?? []).map((m) => [m.id, m.displayName]));
    return (id: string | null) => (id ? (map.get(id) ?? "সদস্য") : "");
  }, [data]);

  if (!activeMessId) return <p>আগে একটি মেস বেছে নিন।</p>;
  if (isLoading || !data) return <PageSkeleton />;

  const privileged = data.myRole === "manager" || data.myRole === "co_manager";
  const locked = data.monthStatus === "locked";
  const activeMembers = data.members.filter((m) => m.status === "active");

  const visible = data.expenses.filter((e) => {
    if (filter === "bazaar" && e.category !== "bazaar") return false;
    if (filter === "other" && e.category !== "other") return false;
    if (filter === "baki" && e.source !== "baki") return false;
    if (search && !`${e.desc} ${e.date} ${memberName(e.paidByMemberId)}`.includes(search))
      return false;
    return true;
  });
  const grouped = new Map<string, ExpenseRow[]>();
  for (const e of visible) {
    const arr = grouped.get(e.date) ?? [];
    arr.push(e);
    grouped.set(e.date, arr);
  }
  const expenseDesc = new Map(data.expenses.map((e) => [e.id, e.desc]));

  return (
    <div className="space-y-4 pb-24">
      <h1 className="text-2xl font-bold">খরচ ও বাকি</h1>
      {locked && (
        <div className="rounded-md border border-destructive bg-card px-4 py-3 text-sm text-destructive">
          এই মাসের হিসাব লক করা আছে — খরচ পরিবর্তন করা যাবে না।
        </div>
      )}

      <div className="grid grid-cols-3 gap-2">
        <div className="rounded-md border bg-card p-3">
          <p className="text-xs text-muted-foreground">বাজার খরচ</p>
          <p className="text-lg font-semibold tabular-nums">{formatBDT(data.totals.foodCostPaisa)}</p>
        </div>
        <div className="rounded-md border bg-card p-3">
          <p className="text-xs text-muted-foreground">অন্যান্য খরচ</p>
          <p className="text-lg font-semibold tabular-nums">{formatBDT(data.totals.otherCostPaisa)}</p>
        </div>
        <div className={`rounded-md border p-3 ${data.totals.bakiDuePaisa > 0 ? "border-amber-500 bg-amber-50 text-amber-900 dark:bg-amber-950 dark:text-amber-100" : "border-emerald-500 bg-emerald-50 text-emerald-900 dark:bg-emerald-950 dark:text-emerald-100"}`}>
          <p className="text-xs">দোকানে বাকি</p>
          <p className="text-lg font-semibold tabular-nums">{formatBDT(data.totals.bakiDuePaisa)}</p>
        </div>
      </div>

      {privileged && !locked && (
        <ExpenseForm
          key={editing?.id ?? `new-${selectedMonth}`}
          monthKey={selectedMonth}
          members={activeMembers}
          editing={editing}
          saving={saveExpense.isPending}
          onCancel={() => setEditing(null)}
          onSave={(body) => saveExpense.mutate({ id: editing?.id, body })}
        />
      )}

      <div className="flex flex-wrap items-center gap-2">
        {(
          [
            ["all", "সব"],
            ["bazaar", "বাজার"],
            ["other", "অন্যান্য"],
            ["baki", "শুধু বাকি"],
          ] as Array<[Filter, string]>
        ).map(([key, label]) => (
          <button
            key={key}
            className={`rounded px-3 py-1 ${filter === key ? "bg-primary text-primary-foreground" : "border"}`}
            onClick={() => setFilter(key)}
          >
            {label}
          </button>
        ))}
        <input
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          placeholder="খুঁজুন…"
          className="min-w-40 flex-1 rounded border bg-background px-3 py-1.5"
        />
      </div>

      {[...grouped.entries()].map(([date, rows]) => (
        <section key={date} className="space-y-2">
          <h2 className="text-sm font-semibold text-muted-foreground">
            {toBnDigits(date)} · চলমান মোট{" "}
            {formatBDT(rows[rows.length - 1]?.runningTotalPaisa ?? 0)}
          </h2>
          {rows.map((e) => (
            <article key={e.id} className="rounded-md border bg-card p-3">
              <div className="flex flex-wrap items-center gap-2">
                <span className="font-medium">{e.desc}</span>
                <span className="rounded-full border px-2 py-0.5 text-xs">
                  {e.category === "bazaar" ? "বাজার" : "অন্যান্য"}
                </span>
                <span className="rounded-full border px-2 py-0.5 text-xs">
                  {sourceLabel(e.source)}
                  {e.source === "personal" ? ` · ${memberName(e.paidByMemberId)}` : ""}
                </span>
                <span className="ml-auto font-semibold tabular-nums">{formatBDT(e.amountPaisa)}</span>
              </div>
              {e.source === "baki" && (
                <p className="mt-1 text-sm text-muted-foreground">
                  পরিশোধিত {formatBDT(e.bakiPaidPaisa)} / বাকি{" "}
                  {formatBDT(e.bakiRemainingPaisa)}
                </p>
              )}
              {privileged && !locked && (
                <div className="mt-2 flex flex-wrap gap-2 text-sm">
                  {e.source === "baki" && e.bakiRemainingPaisa > 0 && (
                    <button className="rounded bg-primary px-3 py-1 text-primary-foreground" onClick={() => setPaying(e)}>
                      বাকি শোধ করুন
                    </button>
                  )}
                  <button className="rounded border px-3 py-1" onClick={() => setEditing(e)}>
                    Edit
                  </button>
                  <button
                    className="rounded border px-3 py-1 text-destructive"
                    onClick={() => {
                      if (window.confirm("এই খরচ মুছে ফেলবেন?")) deleteExpense.mutate(e.id);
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
      {visible.length === 0 && <p className="text-muted-foreground">কোনো খরচ নেই।</p>}

      <section className="space-y-2">
        <h2 className="text-lg font-semibold">বাকি পরিশোধ</h2>
        {data.bakiPayments.length === 0 && (
          <p className="text-muted-foreground">এই মাসে কোনো বাকি পরিশোধ নেই।</p>
        )}
        {data.bakiPayments.map((p) => (
          <article key={p.id} className="flex flex-wrap items-center gap-2 rounded-md border bg-card p-3 text-sm">
            <span>{toBnDigits(p.date)}</span>
            <span className="font-medium">{expenseDesc.get(p.expenseId) ?? "বাকি"}</span>
            <span className="rounded-full border px-2 py-0.5 text-xs">
              {p.paidFrom === "shared" ? "Mess Fund" : memberName(p.paidByMemberId)}
            </span>
            {p.note && <span className="text-muted-foreground">{p.note}</span>}
            <span className="ml-auto font-semibold tabular-nums">{formatBDT(p.amountPaisa)}</span>
            {privileged && !locked && (
              <button
                className="rounded border px-2 py-1 text-destructive"
                onClick={() => {
                  if (window.confirm("এই পরিশোধ এন্ট্রি মুছে ফেলবেন?")) deletePayment.mutate(p.id);
                }}
              >
                Undo
              </button>
            )}
          </article>
        ))}
      </section>

      {paying && (
        <BakiPayModal
          key={paying.id}
          expense={paying}
          monthKey={selectedMonth}
          members={activeMembers}
          saving={payBaki.isPending}
          onClose={() => setPaying(null)}
          onSave={(body) => payBaki.mutate(body)}
        />
      )}

      {toast && (
        <div className="fixed bottom-20 left-1/2 z-50 -translate-x-1/2 rounded bg-foreground px-4 py-2 text-sm text-background md:bottom-6">
          {toast}
        </div>
      )}
    </div>
  );
}

function ExpenseForm({ monthKey, members, editing, saving, onCancel, onSave }: {
  monthKey: string; members: Member[]; editing: ExpenseRow | null;
  saving: boolean; onCancel: () => void;
  onSave: (body: Record<string, unknown>) => void;
}) {
  const [date, setDate] = useState(editing?.date ?? defaultDateForMonth(monthKey));
  const [desc, setDesc] = useState(editing?.desc ?? "");
  const [category, setCategory] = useState<"bazaar" | "other">(editing?.category ?? "bazaar");
  const [source, setSource] = useState<ExpenseRow["source"]>(editing?.source ?? "shared");
  const [paidBy, setPaidBy] = useState(editing?.paidByMemberId ?? "");
  const [amount, setAmount] = useState(
    editing ? String(paisaToTaka(editing.amountPaisa)) : "",
  );
  const amountNum = Number(amount);
  const valid =
    desc.trim().length >= 2 &&
    Number.isFinite(amountNum) && amountNum > 0 &&
    (source !== "personal" || !!paidBy);

  return (
    <form
      className="grid gap-2 rounded-md border bg-card p-3 sm:grid-cols-2"
      onSubmit={(ev) => {
        ev.preventDefault();
        if (!valid) return;
        onSave({
          date, desc: desc.trim(), category, source,
          paidByMemberId: source === "personal" ? paidBy : null,
          amountTaka: amountNum,
        });
        if (!editing) { setDesc(""); setAmount(""); }
      }}
    >
      <h2 className="font-semibold sm:col-span-2">
        {editing ? "খরচ Edit করুন" : "নতুন খরচ যোগ করুন"}
      </h2>
      <label className="text-sm">তারিখ
        <input type="date" value={date} min={`${monthKey}-01`}
          onChange={(e) => setDate(e.target.value)}
          className="mt-1 w-full rounded border bg-background px-3 py-2" />
      </label>
      <label className="text-sm">বিবরণ
        <input value={desc} onChange={(e) => setDesc(e.target.value)}
          placeholder="যেমন: চাল, ডাল, তেল"
          className="mt-1 w-full rounded border bg-background px-3 py-2" />
      </label>
      <label className="text-sm">ধরন
        <select value={category} onChange={(e) => setCategory(e.target.value as "bazaar" | "other")}
          className="mt-1 w-full rounded border bg-background px-3 py-2">
          <option value="bazaar">বাজার</option>
          <option value="other">অন্যান্য</option>
        </select>
      </label>
      <label className="text-sm">উৎস
        <select value={source} onChange={(e) => setSource(e.target.value as ExpenseRow["source"])}
          className="mt-1 w-full rounded border bg-background px-3 py-2">
          <option value="shared">Shared Fund</option>
          <option value="personal">Personal</option>
          <option value="baki">দোকানে বাকি</option>
        </select>
      </label>
      <label className={`text-sm ${source === "personal" ? "font-semibold text-primary" : ""}`}>
        কে দিয়েছেন{source === "personal" ? " (অবশ্যই)" : ""}
        <select value={paidBy} disabled={source !== "personal"}
          onChange={(e) => setPaidBy(e.target.value)}
          className="mt-1 w-full rounded border bg-background px-3 py-2 disabled:opacity-50">
          <option value="">বেছে নিন</option>
          {members.map((m) => (
            <option key={m.id} value={m.id}>{m.displayName}</option>
          ))}
        </select>
      </label>
      <label className="text-sm">টাকা (৳)
        <input type="number" inputMode="decimal" min="0" step="0.01" value={amount}
          onChange={(e) => setAmount(e.target.value)}
          className="mt-1 w-full rounded border bg-background px-3 py-2 tabular-nums" />
      </label>
      <div className="flex gap-2 sm:col-span-2">
        <button type="submit" disabled={!valid || saving}
          className="rounded bg-primary px-4 py-2 text-primary-foreground disabled:opacity-50">
          {editing ? "Update করুন" : "খরচ যোগ করুন"}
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

function BakiPayModal({ expense, monthKey, members, saving, onClose, onSave }: {
  expense: ExpenseRow; monthKey: string; members: Member[];
  saving: boolean; onClose: () => void;
  onSave: (body: Record<string, unknown>) => void;
}) {
  const [date, setDate] = useState(defaultDateForMonth(monthKey));
  const [paidFrom, setPaidFrom] = useState<"shared" | "personal">("shared");
  const [paidBy, setPaidBy] = useState("");
  const [amount, setAmount] = useState(String(paisaToTaka(expense.bakiRemainingPaisa)));
  const [note, setNote] = useState("");
  const amountNum = Number(amount);
  const valid =
    Number.isFinite(amountNum) && amountNum > 0 &&
    amountNum <= paisaToTaka(expense.bakiRemainingPaisa) &&
    (paidFrom !== "personal" || !!paidBy);

  return (
    <div className="fixed inset-0 z-50 flex items-end justify-center bg-black/50 p-3 sm:items-center">
      <form
        className="w-full max-w-md space-y-3 rounded-md bg-card p-4"
        onSubmit={(ev) => {
          ev.preventDefault();
          if (!valid) return;
          onSave({
            expenseId: expense.id, date, paidFrom,
            paidByMemberId: paidFrom === "personal" ? paidBy : null,
            amountTaka: amountNum, note: note.trim() || undefined,
          });
        }}
      >
        <h2 className="text-lg font-semibold">বাকি শোধ করুন — {expense.desc}</h2>
        <p className="text-sm text-muted-foreground">
          বাকি আছে {formatBDT(expense.bakiRemainingPaisa)} (পরিশোধিত{" "}
          {formatBDT(expense.bakiPaidPaisa)})
        </p>
        <label className="block text-sm">তারিখ
          <input type="date" value={date} min={`${monthKey}-01`}
            onChange={(e) => setDate(e.target.value)}
            className="mt-1 w-full rounded border bg-background px-3 py-2" />
        </label>
        <label className="block text-sm">কোথা থেকে শোধ করবেন
          <select value={paidFrom} onChange={(e) => setPaidFrom(e.target.value as "shared" | "personal")}
            className="mt-1 w-full rounded border bg-background px-3 py-2">
            <option value="shared">Mess Fund</option>
            <option value="personal">Personal (কোনো সদস্য)</option>
          </select>
        </label>
        {paidFrom === "personal" && (
          <label className="block text-sm font-semibold text-primary">কে দিয়েছেন (অবশ্যই)
            <select value={paidBy} onChange={(e) => setPaidBy(e.target.value)}
              className="mt-1 w-full rounded border bg-background px-3 py-2">
              <option value="">বেছে নিন</option>
              {members.map((m) => (
                <option key={m.id} value={m.id}>{m.displayName}</option>
              ))}
            </select>
          </label>
        )}
        <label className="block text-sm">টাকা (৳)
          <input type="number" inputMode="decimal" min="0" step="0.01" value={amount}
            onChange={(e) => setAmount(e.target.value)}
            className="mt-1 w-full rounded border bg-background px-3 py-2 tabular-nums" />
        </label>
        <label className="block text-sm">নোট (ঐচ্ছিক)
          <input value={note} onChange={(e) => setNote(e.target.value)}
            className="mt-1 w-full rounded border bg-background px-3 py-2" />
        </label>
        <div className="flex gap-2">
          <button type="submit" disabled={!valid || saving}
            className="rounded bg-primary px-4 py-2 text-primary-foreground disabled:opacity-50">
            পরিশোধ Save করুন
          </button>
          <button type="button" className="rounded border px-4 py-2" onClick={onClose}>
            বাতিল
          </button>
        </div>
      </form>
    </div>
  );
}
