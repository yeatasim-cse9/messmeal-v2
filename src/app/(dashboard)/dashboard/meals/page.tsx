"use client";

import { PageSkeleton } from "@/components/ui/Skeleton";

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useMemo, useState } from "react";
import { useMess } from "@/components/providers/MessProvider";
import { getDhakaTodayISO, toBnDigits } from "@/lib/date";
import {
  canMemberSelfEditMeal,
  defaultDateForMonth,
  type MealCounts,
} from "@/lib/validators/meal";

interface MealMember { id: string; displayName: string; role: string; status: string }
interface MealEntryRow extends MealCounts {
  id: string; memberId: string; date: string; totalMeals: number; runningTotalMeals: number;
}
interface MealsResponse {
  monthStatus: string;
  mealCutoffHour: number;
  myMembershipId: string;
  myRole: string;
  members: MealMember[];
  entries: MealEntryRow[];
  memberTotals: Record<string, MealCounts & { totalMeals: number }>;
  dateTotals: Array<{ date: string; totalMeals: number; runningTotalMeals: number }>;
}

const ZERO: MealCounts = { breakfast: 0, lunch: 0, dinner: 0, guestMeals: 0 };
const FIELDS: Array<{ key: keyof MealCounts; label: string; max: number }> = [
  { key: "breakfast", label: "সকাল", max: 5 },
  { key: "lunch", label: "দুপুর", max: 5 },
  { key: "dinner", label: "রাত", max: 5 },
  { key: "guestMeals", label: "গেস্ট", max: 20 },
];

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

const fmt = (n: number) => toBnDigits(Number(n.toFixed(2)));
const rowTotal = (c: MealCounts) =>
  Number((c.breakfast + c.lunch + c.dinner + c.guestMeals).toFixed(2));

function addDaysISO(iso: string, days: number): string {
  const [y = 0, m = 1, d = 1] = iso.split("-").map(Number);
  return new Date(Date.UTC(y, m - 1, d + days)).toISOString().slice(0, 10);
}
function lastDayOfMonth(monthKey: string): string {
  const [y = 0, m = 1] = monthKey.split("-").map(Number);
  return new Date(Date.UTC(y, m, 0)).toISOString().slice(0, 10);
}

function Stepper({ label, value, max, disabled, onChange }: {
  label: string; value: number; max: number; disabled?: boolean;
  onChange: (v: number) => void;
}) {
  const step = (delta: number) =>
    onChange(Math.min(max, Math.max(0, Number((value + delta).toFixed(1)))));
  return (
    <div className="flex items-center gap-2">
      <span className="w-12 text-xs font-medium text-muted-foreground">{label}</span>
      <div className="flex items-center rounded-full border bg-background p-1 shadow-xs">
        <button type="button" aria-label={`${label} কমান`} disabled={disabled || value <= 0}
          className="flex size-9 items-center justify-center rounded-full text-lg font-bold hover:bg-accent disabled:opacity-40" onClick={() => step(-0.5)}>−</button>
        <span className="w-9 text-center font-semibold tabular-nums">{fmt(value)}</span>
        <button type="button" aria-label={`${label} বাড়ান`} disabled={disabled || value >= max}
          className="flex size-9 items-center justify-center rounded-full bg-emerald-600 text-lg font-bold text-white disabled:opacity-40" onClick={() => step(0.5)}>+</button>
      </div>
    </div>
  );
}

function CountsEditor({ counts, disabled, onChange }: {
  counts: MealCounts; disabled?: boolean; onChange: (c: MealCounts) => void;
}) {
  return (
    <div className="grid grid-cols-1 gap-2 min-[420px]:grid-cols-2">
      {FIELDS.map((f) => (
        <Stepper key={f.key} label={f.label} value={counts[f.key]} max={f.max}
          disabled={disabled}
          onChange={(v) => onChange({ ...counts, [f.key]: v })} />
      ))}
    </div>
  );
}

export default function MealsPage() {
  const { activeMessId, selectedMonth } = useMess();
  const queryClient = useQueryClient();
  const [tabChoice, setTabChoice] = useState<"matrix" | "self" | "log" | null>(null);
  const [toast, setToast] = useState<string | null>(null);
  const [matrixDateChoice, setMatrixDateChoice] = useState<{ month: string; date: string } | null>(null);
  const matrixDate =
    matrixDateChoice?.month === selectedMonth
      ? matrixDateChoice.date
      : defaultDateForMonth(selectedMonth);
  const setMatrixDate = (date: string) => setMatrixDateChoice({ month: selectedMonth, date });

  const { data, isLoading } = useQuery({
    queryKey: ["meals", activeMessId, selectedMonth],
    enabled: !!activeMessId,
    queryFn: () =>
      api<MealsResponse>(`/api/messes/${activeMessId}/months/${selectedMonth}/meals`),
  });

  const showToast = (msg: string) => {
    setToast(msg);
    setTimeout(() => setToast(null), 2500);
  };
  const invalidate = () => {
    void queryClient.invalidateQueries({ queryKey: ["meals"] });
    void queryClient.invalidateQueries({ queryKey: ["summary"] });
  };

  const bulkSave = useMutation({
    mutationFn: (vars: { date: string; entries: Array<MealCounts & { memberId: string }> }) =>
      api(`/api/messes/${activeMessId}/months/${selectedMonth}/meals/bulk`, {
        method: "PUT", body: JSON.stringify(vars),
      }),
    onSuccess: () => { invalidate(); showToast("মিল Save হয়েছে"); },
    onError: (e: Error) => showToast(e.message),
  });
  const selfSave = useMutation({
    mutationFn: (vars: MealCounts & { date: string }) =>
      api(`/api/messes/${activeMessId}/months/${vars.date.slice(0, 7)}/meals/self`, {
        method: "PUT", body: JSON.stringify(vars),
      }),
    onSuccess: () => { invalidate(); showToast("আপনার মিল Save হয়েছে"); },
    onError: (e: Error) => showToast(e.message),
  });

  if (!activeMessId) return <p>আগে একটি মেস বেছে নিন।</p>;
  if (isLoading || !data) return <PageSkeleton />;

  const privileged = data.myRole === "manager" || data.myRole === "co_manager";
  const locked = data.monthStatus === "locked";
  const tab = tabChoice ?? (privileged ? "matrix" : "self");
  const activeMembers = data.members.filter((m) => m.status === "active");

  return (
    <div className="space-y-4 pb-24">
      <h1 className="text-2xl font-bold">মিল</h1>

      {locked && (
        <div className="rounded-md border border-destructive bg-card px-4 py-3 text-sm text-destructive">
          এই মাসের হিসাব লক করা আছে — মিল পরিবর্তন করা যাবে না।
        </div>
      )}

      <div className="flex flex-wrap gap-2">
        {privileged && (
          <button className={`rounded px-3 py-1 ${tab === "matrix" ? "bg-primary text-primary-foreground" : "border"}`}
            onClick={() => setTabChoice("matrix")}>দৈনিক ম্যাট্রিক্স</button>
        )}
        <button className={`rounded px-3 py-1 ${tab === "self" ? "bg-primary text-primary-foreground" : "border"}`}
          onClick={() => setTabChoice("self")}>আমার মিল</button>
        <button className={`rounded px-3 py-1 ${tab === "log" ? "bg-primary text-primary-foreground" : "border"}`}
          onClick={() => setTabChoice("log")}>মাসিক তালিকা</button>
      </div>

      {tab === "matrix" && privileged && (
        <MatrixTab
          key={`${selectedMonth}-${matrixDate}`}
          date={matrixDate}
          monthKey={selectedMonth}
          members={activeMembers}
          entries={data.entries.filter((e) => e.date === matrixDate)}
          locked={locked}
          saving={bulkSave.isPending}
          onDateChange={setMatrixDate}
          onSave={(entries) => bulkSave.mutate({ date: matrixDate, entries })}
        />
      )}

      {tab === "self" && (
        <SelfTab
          cutoffHour={data.mealCutoffHour}
          myRole={data.myRole}
          locked={locked}
          myEntries={data.entries.filter((e) => e.memberId === data.myMembershipId)}
          saving={selfSave.isPending}
          onSave={(vars) => selfSave.mutate(vars)}
        />
      )}

      {tab === "log" && <LogTab data={data} />}

      {toast && (
        <div className="fixed bottom-20 left-1/2 z-50 -translate-x-1/2 rounded bg-foreground px-4 py-2 text-sm text-background md:bottom-6">
          {toast}
        </div>
      )}
    </div>
  );
}

function MatrixTab({ date, monthKey, members, entries, locked, saving, onDateChange, onSave }: {
  date: string; monthKey: string; members: MealMember[]; entries: MealEntryRow[];
  locked: boolean; saving: boolean;
  onDateChange: (d: string) => void;
  onSave: (entries: Array<MealCounts & { memberId: string }>) => void;
}) {
  const [rows, setRows] = useState<Record<string, MealCounts>>(() => {
    const init: Record<string, MealCounts> = {};
    for (const m of members) {
      const e = entries.find((x) => x.memberId === m.id);
      init[m.id] = e
        ? { breakfast: e.breakfast, lunch: e.lunch, dinner: e.dinner, guestMeals: e.guestMeals }
        : { ...ZERO };
    }
    return init;
  });
  const dailyTotal = members.reduce((s, m) => s + rowTotal(rows[m.id] ?? ZERO), 0);
  const min = `${monthKey}-01`;
  const max = lastDayOfMonth(monthKey);

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center gap-2">
        <button className="min-h-10 rounded-full border bg-card px-3 text-sm font-medium shadow-xs disabled:opacity-40" disabled={date <= min}
          onClick={() => onDateChange(addDaysISO(date, -1))}>← আগের দিন</button>
        <input type="date" className="min-h-10 rounded-full border bg-card px-3 text-sm shadow-xs"
          value={date} min={min} max={max}
          onChange={(e) => e.target.value && onDateChange(e.target.value)} />
        <button className="min-h-10 rounded-full border bg-card px-3 text-sm font-medium shadow-xs disabled:opacity-40" disabled={date >= max}
          onClick={() => onDateChange(addDaysISO(date, 1))}>পরের দিন →</button>
        <button className="min-h-10 rounded-full border bg-card px-3 text-sm font-medium shadow-xs disabled:opacity-40" disabled={locked}
          onClick={() => setRows(Object.fromEntries(members.map((m) => [m.id,
            { breakfast: 0.5, lunch: 1, dinner: 1, guestMeals: rows[m.id]?.guestMeals ?? 0 }])) )}>
          সবাইকে ডিফল্ট (০.৫ / ১ / ১)
        </button>
        <button className="min-h-10 rounded-full border bg-card px-3 text-sm font-medium shadow-xs disabled:opacity-40" disabled={locked}
          onClick={() => setRows(Object.fromEntries(members.map((m) => [m.id, { ...ZERO }])) )}>
          সব ০ করুন
        </button>
      </div>

      <div className="space-y-2">
        {members.map((m) => (
          <div key={m.id} className="rounded-2xl border bg-card p-4 shadow-xs">
            <div className="mb-1 flex items-center justify-between">
              <span className="font-medium">{m.displayName}</span>
              <span className="text-sm tabular-nums">মোট: {fmt(rowTotal(rows[m.id] ?? ZERO))}</span>
            </div>
            <CountsEditor counts={rows[m.id] ?? ZERO} disabled={locked}
              onChange={(c) => setRows((r) => ({ ...r, [m.id]: c }))} />
          </div>
        ))}
        {members.length === 0 && <p className="text-muted-foreground">কোনো সক্রিয় সদস্য নেই।</p>}
      </div>

      <div className="fixed inset-x-3 bottom-20 z-40 rounded-2xl border bg-card/95 px-4 py-3 shadow-lg backdrop-blur md:inset-x-0 md:bottom-4 md:mx-auto md:max-w-3xl">
        <div className="mx-auto flex max-w-3xl items-center justify-between">
          <span className="tabular-nums">দিনের মোট মিল: <strong>{fmt(dailyTotal)}</strong></span>
          <button className="min-h-11 rounded-full bg-emerald-600 px-5 font-semibold text-white shadow-xs disabled:opacity-40"
            disabled={locked || saving || members.length === 0}
            onClick={() => onSave(members.map((m) => ({ memberId: m.id, ...(rows[m.id] ?? ZERO) })))}>
            মিল Save করুন
          </button>
        </div>
      </div>
    </div>
  );
}

function SelfTab({ cutoffHour, myRole, locked, myEntries, saving, onSave }: {
  cutoffHour: number; myRole: string; locked: boolean;
  myEntries: MealEntryRow[]; saving: boolean;
  onSave: (vars: MealCounts & { date: string }) => void;
}) {
  const today = getDhakaTodayISO();
  const tomorrow = addDaysISO(today, 1);
  const dayAfter = addDaysISO(today, 2);
  const [date, setDate] = useState(tomorrow);
  const existing = myEntries.find((e) => e.date === date);
  const [countsState, setCountsState] = useState<{ date: string; counts: MealCounts } | null>(null);
  const counts =
    countsState?.date === date
      ? countsState.counts
      : existing
        ? { breakfast: existing.breakfast, lunch: existing.lunch, dinner: existing.dinner, guestMeals: existing.guestMeals }
        : { breakfast: 0.5, lunch: 1, dinner: 1, guestMeals: 0 };
  const check = myRole === "member"
    ? canMemberSelfEditMeal(date, cutoffHour)
    : { allowed: true as const };
  const disabled = locked || !check.allowed;

  return (
    <div className="space-y-3">
      <p className="rounded-md border bg-card px-4 py-3 text-sm">
        আগামীকালের মিল রাত {toBnDigits(cutoffHour)}:00 টার আগে পরিবর্তন করতে পারবেন।
        আজকের বা আগের তারিখের মিল শুধু ম্যানেজার পরিবর্তন করতে পারবেন।
      </p>
      <div className="flex flex-wrap items-center gap-2">
        <button className={`rounded px-3 py-1 ${date === tomorrow ? "bg-primary text-primary-foreground" : "border"}`}
          onClick={() => setDate(tomorrow)}>আগামীকাল ({toBnDigits(tomorrow)})</button>
        <button className={`rounded px-3 py-1 ${date === dayAfter ? "bg-primary text-primary-foreground" : "border"}`}
          onClick={() => setDate(dayAfter)}>পরশু ({toBnDigits(dayAfter)})</button>
        <input type="date" className="min-h-10 rounded-full border bg-card px-3 text-sm shadow-xs" value={date}
          onChange={(e) => e.target.value && setDate(e.target.value)} />
      </div>
      <div className="rounded-md border bg-card px-3 py-3">
        <CountsEditor counts={counts} disabled={disabled}
          onChange={(c) => setCountsState({ date, counts: c })} />
        <p className="mt-2 text-sm tabular-nums">মোট: {fmt(rowTotal(counts))} মিল</p>
      </div>
      {!check.allowed && <p className="text-sm text-destructive">{check.reason}</p>}
      {locked && <p className="text-sm text-destructive">এই মাসের হিসাব লক করা আছে।</p>}
      <button className="min-h-11 rounded-full bg-emerald-600 px-5 font-semibold text-white shadow-xs disabled:opacity-40"
        disabled={disabled || saving}
        onClick={() => onSave({ date, ...counts })}>
        আমার মিল Save করুন
      </button>
    </div>
  );
}

function LogTab({ data }: { data: MealsResponse }) {
  const [search, setSearch] = useState("");
  const nameOf = useMemo(
    () => new Map(data.members.map((m) => [m.id, m.displayName])),
    [data.members],
  );
  const filtered = data.entries.filter(
    (e) =>
      (nameOf.get(e.memberId) ?? "").toLowerCase().includes(search.toLowerCase()) ||
      e.date.includes(search),
  );
  const byDate = useMemo(() => {
    const map = new Map<string, MealEntryRow[]>();
    for (const e of filtered) {
      const arr = map.get(e.date) ?? [];
      arr.push(e);
      map.set(e.date, arr);
    }
    return [...map.entries()].sort(([a], [b]) => a.localeCompare(b));
  }, [filtered]);
  const dateTotalOf = new Map(data.dateTotals.map((d) => [d.date, d]));

  return (
    <div className="space-y-3">
      <input className="min-h-10 rounded-full border bg-card px-3 text-sm shadow-xs" placeholder="নাম বা তারিখ খুঁজুন…"
        value={search} onChange={(e) => setSearch(e.target.value)} />
      <div className="flex flex-wrap gap-2">
        {data.members.map((m) => (
          <span key={m.id} className="rounded-full border px-3 py-1 text-sm tabular-nums">
            {m.displayName}: {fmt(data.memberTotals[m.id]?.totalMeals ?? 0)}
          </span>
        ))}
      </div>
      {byDate.length === 0 ? (
        <p className="text-muted-foreground">কোনো মিলের তথ্য নেই।</p>
      ) : (
        byDate.map(([date, rows]) => (
          <div key={date} className="rounded-md border bg-card px-3 py-2">
            <div className="mb-1 flex flex-wrap justify-between text-sm">
              <strong>{toBnDigits(date)}</strong>
              <span className="tabular-nums">
                দিনের মোট: {fmt(dateTotalOf.get(date)?.totalMeals ?? 0)} ·
                ক্রমিক মোট: {fmt(dateTotalOf.get(date)?.runningTotalMeals ?? 0)}
              </span>
            </div>
            <table className="w-full text-sm">
              <thead><tr className="border-b text-left">
                <th className="py-1">সদস্য</th><th>সকাল</th><th>দুপুর</th>
                <th>রাত</th><th>গেস্ট</th><th>মোট</th>
              </tr></thead>
              <tbody>
                {rows.map((e) => (
                  <tr key={e.id} className="border-b last:border-0 tabular-nums">
                    <td className="py-1">{nameOf.get(e.memberId) ?? "—"}</td>
                    <td>{fmt(e.breakfast)}</td><td>{fmt(e.lunch)}</td>
                    <td>{fmt(e.dinner)}</td><td>{fmt(e.guestMeals)}</td>
                    <td>{fmt(e.totalMeals)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ))
      )}
    </div>
  );
}
