"use client";

import { PageSkeleton } from "@/components/ui/Skeleton";

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useMemo, useState } from "react";
import { useMess } from "@/components/providers/MessProvider";
import { toBnDigits } from "@/lib/date";
import { formatBDT, paisaToTaka } from "@/lib/money";
import { defaultDateForMonth } from "@/lib/validators/meal";

interface Member { id: string; displayName: string; role: string; status: string }
interface BillRow {
  id: string; date: string; name: string; amountPaisa: number;
  paidByMemberId: string | null; splitAmongMemberIds: string[];
  runningTotalPaisa: number;
}
interface BillsResponse {
  monthStatus: string; myRole: string; members: Member[];
  bills: BillRow[]; utilityTotalPaisa: number;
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

const CHIPS = ["ইন্টারনেট", "বিদ্যুৎ", "পানি", "গ্যাস", "বুয়া"];

export default function BillsPage() {
  const { activeMessId, selectedMonth } = useMess();
  const queryClient = useQueryClient();
  const [toast, setToast] = useState<string | null>(null);
  const [search, setSearch] = useState("");
  const [editing, setEditing] = useState<BillRow | null>(null);

  const base = `/api/messes/${activeMessId}/months/${selectedMonth}`;
  const { data, isLoading } = useQuery({
    queryKey: ["bills", activeMessId, selectedMonth],
    enabled: !!activeMessId,
    queryFn: () => api<BillsResponse>(`${base}/bills`),
  });

  const showToast = (msg: string) => {
    setToast(msg);
    setTimeout(() => setToast(null), 2800);
  };
  const invalidate = () => {
    void queryClient.invalidateQueries({ queryKey: ["bills"] });
    void queryClient.invalidateQueries({ queryKey: ["summary"] });
  };
  const saveBill = useMutation({
    mutationFn: (vars: { id?: string; body: Record<string, unknown> }) =>
      api(vars.id ? `${base}/bills/${vars.id}` : `${base}/bills`, {
        method: vars.id ? "PATCH" : "POST",
        body: JSON.stringify(vars.body),
      }),
    onSuccess: () => { invalidate(); setEditing(null); showToast("বিল Save হয়েছে"); },
    onError: (e: Error) => showToast(e.message),
  });
  const deleteBill = useMutation({
    mutationFn: (id: string) => api(`${base}/bills/${id}`, { method: "DELETE" }),
    onSuccess: () => { invalidate(); showToast("বিল মুছে ফেলা হয়েছে"); },
    onError: (e: Error) => showToast(e.message),
  });

  const memberName = useMemo(() => {
    const map = new Map((data?.members ?? []).map((m) => [m.id, m.displayName]));
    return (id: string | null) => (id ? (map.get(id) ?? "সদস্য") : "Mess Fund");
  }, [data]);

  if (!activeMessId) return <p>আগে একটি মেস বেছে নিন।</p>;
  if (isLoading || !data) return <PageSkeleton />;

  const privileged = data.myRole === "manager" || data.myRole === "co_manager";
  const locked = data.monthStatus === "locked";
  const activeMembers = data.members.filter((m) => m.status === "active");
  const visible = data.bills.filter(
    (b) => !search || `${b.name} ${b.date} ${memberName(b.paidByMemberId)}`.includes(search),
  );

  return (
    <div className="space-y-4 pb-24">
      <h1 className="text-2xl font-bold">ইউটিলিটি বিল</h1>
      {locked && (
        <div className="rounded-md border border-destructive bg-card px-4 py-3 text-sm text-destructive">
          এই মাসের হিসাব লক করা আছে — বিল পরিবর্তন করা যাবে না।
        </div>
      )}
      <div className="rounded-md border bg-card p-3">
        <p className="text-xs text-muted-foreground">মোট ইউটিলিটি বিল</p>
        <p className="text-lg font-semibold tabular-nums">{formatBDT(data.utilityTotalPaisa)}</p>
      </div>

      {privileged && !locked && (
        <BillForm
          key={editing?.id ?? `new-${selectedMonth}`}
          monthKey={selectedMonth}
          members={activeMembers}
          editing={editing}
          saving={saveBill.isPending}
          onCancel={() => setEditing(null)}
          onSave={(body) => saveBill.mutate({ id: editing?.id, body })}
        />
      )}

      <input
        value={search}
        onChange={(e) => setSearch(e.target.value)}
        placeholder="বিল খুঁজুন…"
        className="w-full rounded border bg-background px-3 py-2"
      />

      <div className="space-y-2">
        {visible.map((b) => {
          const splitCount = b.splitAmongMemberIds.length || activeMembers.length;
          const perHead = splitCount > 0 ? Math.round(b.amountPaisa / splitCount) : 0;
          return (
            <article key={b.id} className="rounded-md border bg-card p-3">
              <div className="flex flex-wrap items-center gap-2">
                <span className="font-medium">{b.name}</span>
                <span className="rounded-full border px-2 py-0.5 text-xs">
                  {b.splitAmongMemberIds.length === 0
                    ? "সবার মধ্যে"
                    : `${toBnDigits(String(b.splitAmongMemberIds.length))} জনের মধ্যে`}
                </span>
                <span className="text-sm text-muted-foreground">{toBnDigits(b.date)}</span>
                <span className="ml-auto font-semibold tabular-nums">{formatBDT(b.amountPaisa)}</span>
              </div>
              <p className="mt-1 text-sm text-muted-foreground">
                পরিশোধ করেছেন: {memberName(b.paidByMemberId)} · মাথাপিছু প্রায় {formatBDT(perHead)}
                {b.splitAmongMemberIds.length > 0 &&
                  ` (${b.splitAmongMemberIds.map((id) => memberName(id)).join(", ")})`}
              </p>
              {privileged && !locked && (
                <div className="mt-2 flex gap-2 text-sm">
                  <button className="rounded border px-3 py-1" onClick={() => setEditing(b)}>Edit</button>
                  <button
                    className="rounded border px-3 py-1 text-destructive"
                    onClick={() => {
                      if (window.confirm("এই বিল মুছে ফেলবেন?")) deleteBill.mutate(b.id);
                    }}
                  >
                    মুছুন
                  </button>
                </div>
              )}
            </article>
          );
        })}
        {visible.length === 0 && <p className="text-muted-foreground">কোনো বিল নেই।</p>}
      </div>

      {toast && (
        <div className="fixed bottom-20 left-1/2 z-50 -translate-x-1/2 rounded bg-foreground px-4 py-2 text-sm text-background md:bottom-6">
          {toast}
        </div>
      )}
    </div>
  );
}

function BillForm({ monthKey, members, editing, saving, onCancel, onSave }: {
  monthKey: string; members: Member[]; editing: BillRow | null;
  saving: boolean; onCancel: () => void;
  onSave: (body: Record<string, unknown>) => void;
}) {
  const [date, setDate] = useState(editing?.date ?? defaultDateForMonth(monthKey));
  const [name, setName] = useState(editing?.name ?? "");
  const [amount, setAmount] = useState(editing ? String(paisaToTaka(editing.amountPaisa)) : "");
  const [paidBy, setPaidBy] = useState(editing?.paidByMemberId ?? "");
  const [customSplit, setCustomSplit] = useState((editing?.splitAmongMemberIds.length ?? 0) > 0);
  const [splitIds, setSplitIds] = useState<string[]>(editing?.splitAmongMemberIds ?? []);
  const amountNum = Number(amount);
  const valid =
    name.trim().length >= 2 &&
    Number.isFinite(amountNum) && amountNum > 0 &&
    (!customSplit || splitIds.length > 0);

  const toggleSplit = (id: string) =>
    setSplitIds((prev) => (prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]));

  return (
    <form
      className="grid gap-2 rounded-md border bg-card p-3 sm:grid-cols-2"
      onSubmit={(ev) => {
        ev.preventDefault();
        if (!valid) return;
        onSave({
          date, name: name.trim(), amountTaka: amountNum,
          paidByMemberId: paidBy || null,
          splitAmongMemberIds: customSplit ? splitIds : [],
        });
        if (!editing) { setName(""); setAmount(""); setSplitIds([]); setCustomSplit(false); }
      }}
    >
      <h2 className="font-semibold sm:col-span-2">
        {editing ? "বিল Edit করুন" : "নতুন বিল যোগ করুন"}
      </h2>
      <label className="text-sm">তারিখ
        <input type="date" value={date} min={`${monthKey}-01`}
          onChange={(e) => setDate(e.target.value)}
          className="mt-1 w-full rounded border bg-background px-3 py-2" />
      </label>
      <label className="text-sm">বিলের নাম
        <input value={name} onChange={(e) => setName(e.target.value)}
          placeholder="যেমন: ইন্টারনেট বিল"
          className="mt-1 w-full rounded border bg-background px-3 py-2" />
      </label>
      <div className="flex flex-wrap gap-1.5 sm:col-span-2">
        {CHIPS.map((chip) => (
          <button key={chip} type="button" onClick={() => setName(chip)}
            className="rounded-full border px-3 py-1 text-sm">
            {chip}
          </button>
        ))}
      </div>
      <label className="text-sm">টাকা (৳)
        <input type="number" inputMode="decimal" min="0" step="0.01" value={amount}
          onChange={(e) => setAmount(e.target.value)}
          className="mt-1 w-full rounded border bg-background px-3 py-2 tabular-nums" />
      </label>
      <label className="text-sm">কে পরিশোধ করেছেন
        <select value={paidBy} onChange={(e) => setPaidBy(e.target.value)}
          className="mt-1 w-full rounded border bg-background px-3 py-2">
          <option value="">Mess Fund</option>
          {members.map((m) => (
            <option key={m.id} value={m.id}>{m.displayName}</option>
          ))}
        </select>
      </label>
      <fieldset className="sm:col-span-2">
        <legend className="text-sm font-medium">কার মধ্যে ভাগ হবে</legend>
        <div className="mt-1 flex gap-2">
          <button type="button" onClick={() => setCustomSplit(false)}
            className={`rounded px-3 py-1.5 text-sm ${!customSplit ? "bg-primary text-primary-foreground" : "border"}`}>
            সব সদস্য
          </button>
          <button type="button" onClick={() => setCustomSplit(true)}
            className={`rounded px-3 py-1.5 text-sm ${customSplit ? "bg-primary text-primary-foreground" : "border"}`}>
            নির্দিষ্ট সদস্য বেছে নিন
          </button>
        </div>
        {customSplit && (
          <div className="mt-2 grid gap-1.5 sm:grid-cols-2">
            {members.map((m) => (
              <label key={m.id} className="flex items-center gap-2 rounded border px-3 py-2 text-sm">
                <input type="checkbox" checked={splitIds.includes(m.id)}
                  onChange={() => toggleSplit(m.id)} />
                {m.displayName}
              </label>
            ))}
          </div>
        )}
      </fieldset>
      <div className="flex gap-2 sm:col-span-2">
        <button type="submit" disabled={!valid || saving}
          className="rounded bg-primary px-4 py-2 text-primary-foreground disabled:opacity-50">
          {editing ? "Update করুন" : "বিল যোগ করুন"}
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
