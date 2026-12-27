"use client";

import { keepPreviousData, useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useMemo, useState } from "react";
import {
  ChevronLeft, ChevronRight, Clock, Lock, Search,
  UtensilsCrossed, X,
} from "lucide-react";
import { useMess } from "@/components/providers/MessProvider";
import { ToastBanner, useToast } from "@/components/ui/Feedback";
import { PageHeader, StatStrip } from "@/components/ui/Primitives";
import { MealsSkeleton } from "@/components/ui/Skeleton";
import {
  formatMonthLabelBn, getDhakaTodayISO, lastDayOfMonth, toBnDigits,
} from "@/lib/date";
import { cn } from "@/lib/utils";
import { canMemberSelfEditMeal, defaultDateForMonth } from "@/lib/validators/meal";
import {
  extractEntrySlots,
  resolveMessMealSlots,
  sumMealSlots,
  type MealSlotConfig,
} from "@/lib/meal-slots";

interface MealMember { id: string; displayName: string; role: string; status: string }
type SlotRecord = Record<string, number>;
interface MealEntryRow {
  id: string; memberId: string; date: string;
  breakfast: number; lunch: number; dinner: number; guestMeals: number;
  slots?: SlotRecord;
  totalMeals: number; runningTotalMeals: number;
}
interface MealsResponse {
  monthStatus: string; mealCutoffHour: number; mealSlots?: MealSlotConfig[];
  myMembershipId: string; myRole: string;
  members: MealMember[]; entries: MealEntryRow[];
  memberTotals: Record<string, { totalMeals: number; slots?: SlotRecord }>;
  dateTotals: Array<{ date: string; totalMeals: number; runningTotalMeals: number }>;
}

const zeroSlots = (slots: MealSlotConfig[]): SlotRecord =>
  Object.fromEntries(slots.map((s) => [s.key, 0]));
const defaultSlots = (slots: MealSlotConfig[], keep?: SlotRecord): SlotRecord =>
  Object.fromEntries(
    slots.map((s) => [
      s.key,
      s.key === "guestMeals" && keep ? (keep.guestMeals ?? 0) : s.defaultCount,
    ]),
  );
const ROLE_LABEL: Record<string, string> = {
  manager: "ম্যানেজার", co_manager: "কো-ম্যানেজার", member: "সদস্য",
};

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

const fmt = (n: number) => toBnDigits(Number(n.toFixed(2)));
const rowTotal = (c: SlotRecord) => sumMealSlots(c);

const MONTHS_BN_SHORT = ["জানু", "ফেব্রু", "মার্চ", "এপ্রিল", "মে", "জুন",
  "জুলাই", "আগস্ট", "সেপ্টে", "অক্টো", "নভে", "ডিসে"];
/** Short Bengali date for tight StatStrip subs, e.g. ২৭ ডিসে, ২০২৬. */
function formatShortDateBn(iso: string): string {
  const [year = "", month = "1", day = "1"] = iso.split("-");
  return `${toBnDigits(Number(day))} ${MONTHS_BN_SHORT[Number(month) - 1] ?? month}, ${toBnDigits(year)}`;
}

function addDaysISO(iso: string, days: number): string {
  const [y = 0, m = 1, d = 1] = iso.split("-").map(Number);
  return new Date(Date.UTC(y, m - 1, d + days)).toISOString().slice(0, 10);
}

function Avatar({ name }: { name: string }) {
  return (
    <span aria-hidden className="flex size-10 shrink-0 items-center justify-center rounded-full bg-emerald-500/10 text-sm font-bold text-emerald-700 dark:text-emerald-300">
      {name.trim().slice(0, 1).toUpperCase() || "স"}
    </span>
  );
}

function Stepper({ label, value, max, disabled, onChange }: {
  label: string; value: number; max: number; disabled?: boolean;
  onChange: (v: number) => void;
}) {
  const step = (delta: number) =>
    onChange(Math.min(max, Math.max(0, Number((value + delta).toFixed(1)))));
  return (
    <div className="flex w-full min-w-0 items-center justify-between gap-2">
      <span className="shrink-0 text-xs font-medium text-muted-foreground">{label}</span>
      <div className="flex shrink-0 items-center rounded-xl border bg-background p-0.5 shadow-xs">
        <button type="button" aria-label={`${label} কমান`} disabled={disabled || value <= 0}
          className="flex size-10 items-center justify-center rounded-xl text-lg font-bold transition-transform duration-100 hover:bg-accent active:scale-[0.97] disabled:opacity-40"
          onClick={() => step(-0.5)}>−</button>
        <span className="w-9 text-center font-semibold tabular-nums">{fmt(value)}</span>
        <button type="button" aria-label={`${label} বাড়ান`} disabled={disabled || value >= max}
          className="flex size-10 items-center justify-center rounded-xl bg-emerald-600 text-lg font-bold text-white transition-transform duration-100 active:scale-[0.97] disabled:opacity-40"
          onClick={() => step(0.5)}>+</button>
      </div>
    </div>
  );
}

function CountsEditor({ slots, counts, disabled, onChange }: {
  slots: MealSlotConfig[]; counts: SlotRecord; disabled?: boolean;
  onChange: (c: SlotRecord) => void;
}) {
  return (
    <div className="grid grid-cols-1 gap-2 min-[420px]:grid-cols-2">
      {slots.map((f) => (
        <Stepper key={f.key} label={f.label} value={counts[f.key] ?? 0}
          max={f.max ?? 5} disabled={disabled}
          onChange={(v) => onChange({ ...counts, [f.key]: v })} />
      ))}
    </div>
  );
}

export default function MealsPage() {
  const { activeMessId, selectedMonth } = useMess();
  const queryClient = useQueryClient();
  const { toast, showToast } = useToast();
  const [tabChoice, setTabChoice] = useState<"matrix" | "self" | "log" | null>(null);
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
    placeholderData: keepPreviousData,
  });

  const invalidate = () => {
    void queryClient.invalidateQueries({ queryKey: ["meals"] });
    void queryClient.invalidateQueries({ queryKey: ["summary"] });
  };

  const bulkSave = useMutation({
    mutationFn: (vars: { date: string; entries: Array<{ memberId: string; slots: SlotRecord }> }) =>
      api(`/api/messes/${activeMessId}/months/${selectedMonth}/meals/bulk`, {
        method: "PUT", body: JSON.stringify(vars),
      }),
    onSuccess: () => { invalidate(); showToast("মিল সংরক্ষণ হয়েছে"); },
    onError: (e: Error) => showToast(e.message, "error"),
  });
  const selfSave = useMutation({
    mutationFn: (vars: { date: string; slots: SlotRecord }) =>
      api(`/api/messes/${activeMessId}/months/${vars.date.slice(0, 7)}/meals/self`, {
        method: "PUT", body: JSON.stringify(vars),
      }),
    onSuccess: () => { invalidate(); showToast("আপনার মিল সংরক্ষণ হয়েছে"); },
    onError: (e: Error) => showToast(e.message, "error"),
  });

  if (!activeMessId) return <p>আগে একটি মেস বেছে নিন।</p>;
  if (isLoading || !data) return <MealsSkeleton />;

  const mealSlots = resolveMessMealSlots(data.mealSlots);
  const privileged = data.myRole === "manager" || data.myRole === "co_manager";
  const locked = data.monthStatus === "locked";
  const tab = tabChoice ?? (privileged ? "matrix" : "self");
  const activeMembers = data.members.filter((m) => m.status === "active");
  const totalMonthlyMeals = Object.values(data.memberTotals)
    .reduce((s, t) => s + t.totalMeals, 0);
  const activeDays = data.dateTotals.filter((d) => d.totalMeals > 0).length;
  const selectedDayTotal =
    data.dateTotals.find((d) => d.date === matrixDate)?.totalMeals ?? 0;
  const myTotal = data.memberTotals[data.myMembershipId]?.totalMeals ?? 0;

  const tabs: Array<{ key: "matrix" | "self" | "log"; label: string }> = [
    ...(privileged ? [{ key: "matrix" as const, label: "ম্যাট্রিক্স" }] : []),
    { key: "self", label: "আমার মিল" },
    { key: "log", label: "তালিকা" },
  ];

  return (
    <div className="min-w-0 space-y-4 pb-24">
      <PageHeader
        title="মিল"
        subtitle="দৈনিক মিল এন্ট্রি, নিজের মিল অন/অফ ও মাসিক তালিকা"
        badges={<>
          <span className="rounded-full bg-emerald-500/10 px-2.5 py-1 text-xs font-semibold text-emerald-700 dark:text-emerald-300">
            {formatMonthLabelBn(selectedMonth)}
          </span>
          <span className="rounded-full bg-muted px-2.5 py-1 text-xs font-semibold">
            {ROLE_LABEL[data.myRole] ?? data.myRole}
          </span>
        </>}
      />

      {locked && (
        <div className="flex items-start gap-3 rounded-2xl border border-destructive/30 bg-destructive/10 p-4 text-destructive">
          <Lock aria-hidden className="mt-0.5 size-5 shrink-0" />
          <p className="text-sm font-medium">
            এই মাসের হিসাব লক করা আছে — মিল পরিবর্তন করা যাবে না।
          </p>
        </div>
      )}

      <StatStrip items={[
        { label: "মোট মাসিক মিল", value: fmt(totalMonthlyMeals), sub: `${toBnDigits(activeDays)} দিনে মিল` },
        { label: "নির্বাচিত দিন", value: fmt(selectedDayTotal), sub: formatShortDateBn(matrixDate) },
        { label: "আমার মোট মিল", value: fmt(myTotal), sub: `কাটঅফ রাত ${toBnDigits(data.mealCutoffHour)}টা` },
      ]} />

      <div role="tablist" aria-label="মিলের দৃশ্য"
        className="flex min-w-0 gap-1 rounded-xl border bg-card p-1 shadow-xs">
        {tabs.map((t) => (
          <button key={t.key} type="button" role="tab" aria-selected={tab === t.key}
            onClick={() => setTabChoice(t.key)}
            className={cn(
              "min-h-11 min-w-0 flex-1 truncate whitespace-nowrap rounded-xl px-2 text-sm font-semibold active:scale-[0.98] transition-all duration-150",
              tab === t.key
                ? "bg-emerald-600 text-white"
                : "text-muted-foreground hover:bg-accent",
            )}>
            {t.label}
          </button>
        ))}
      </div>

      {tab === "matrix" && privileged && (
        <MatrixTab
          key={`${selectedMonth}-${matrixDate}-${mealSlots.map((s) => s.key).join(",")}`}
          mealSlots={mealSlots}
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
          mealSlots={mealSlots}
          cutoffHour={data.mealCutoffHour}
          myRole={data.myRole}
          locked={locked}
          myEntries={data.entries.filter((e) => e.memberId === data.myMembershipId)}
          saving={selfSave.isPending}
          onSave={(vars) => selfSave.mutate(vars)}
        />
      )}

      {tab === "log" && <LogTab data={data} mealSlots={mealSlots} />}

      <ToastBanner toast={toast} />
    </div>
  );
}

function MatrixTab({ mealSlots, date, monthKey, members, entries, locked, saving, onDateChange, onSave }: {
  mealSlots: MealSlotConfig[];
  date: string; monthKey: string; members: MealMember[]; entries: MealEntryRow[];
  locked: boolean; saving: boolean;
  onDateChange: (d: string) => void;
  onSave: (entries: Array<{ memberId: string; slots: SlotRecord }>) => void;
}) {
  const initial = useMemo(() => {
    const init: Record<string, SlotRecord> = {};
    for (const m of members) {
      const e = entries.find((x) => x.memberId === m.id);
      init[m.id] = e
        ? { ...zeroSlots(mealSlots), ...extractEntrySlots(
            { ...e, customSlots: e.slots }, mealSlots) }
        : zeroSlots(mealSlots);
    }
    return init;
    // entries/members are fixed for this keyed tab instance
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  const [rows, setRows] = useState<Record<string, SlotRecord>>(initial);
  const dirty = JSON.stringify(rows) !== JSON.stringify(initial);
  const dailyTotal = members.reduce((s, m) => s + rowTotal(rows[m.id] ?? zeroSlots(mealSlots)), 0);
  const min = `${monthKey}-01`;
  const max = lastDayOfMonth(monthKey);

  return (
    <div className="space-y-3">
      <div className="grid w-full min-w-0 grid-cols-[2.5rem_minmax(0,1fr)_2.5rem] items-center gap-1 rounded-xl border bg-card p-1 shadow-xs">
        <button type="button" aria-label="আগের দিন" disabled={date <= min}
          className="flex min-h-10 min-w-10 shrink-0 items-center justify-center rounded-xl hover:bg-accent disabled:opacity-40"
          onClick={() => onDateChange(addDaysISO(date, -1))}>
          <ChevronLeft className="size-5" />
        </button>
        <input type="date" aria-label="তারিখ বেছে নিন"
          className="min-h-10 w-full min-w-0 justify-self-center rounded-xl bg-transparent px-1 text-center text-sm tabular-nums outline-none [&::-webkit-datetime-edit]:justify-center [&::-webkit-datetime-edit-fields-wrapper]:justify-center"
          value={date} min={min} max={max}
          onChange={(e) => e.target.value && onDateChange(e.target.value)} />
        <button type="button" aria-label="পরের দিন" disabled={date >= max}
          className="flex min-h-10 min-w-10 shrink-0 items-center justify-center rounded-xl hover:bg-accent disabled:opacity-40"
          onClick={() => onDateChange(addDaysISO(date, 1))}>
          <ChevronRight className="size-5" />
        </button>
      </div>
      <div className="grid grid-cols-2 gap-2">
        <button type="button" disabled={locked}
          className="min-h-11 min-w-0 truncate whitespace-nowrap rounded-xl border bg-card px-3 text-sm font-semibold active:scale-[0.98] transition-all duration-150 shadow-xs disabled:opacity-40"
          onClick={() => setRows(Object.fromEntries(members.map((m) => [m.id,
            defaultSlots(mealSlots, rows[m.id])])) )}>
          ডিফল্ট ({mealSlots.filter((x) => x.key !== "guestMeals")
            .map((x) => fmt(x.defaultCount)).join("/")})
        </button>
        <button type="button" disabled={locked}
          className="min-h-11 min-w-0 truncate whitespace-nowrap rounded-xl border bg-card px-3 text-sm font-semibold active:scale-[0.98] transition-all duration-150 shadow-xs disabled:opacity-40"
          onClick={() => setRows(Object.fromEntries(members.map((m) => [m.id, zeroSlots(mealSlots)])) )}>
          সব ০ করুন
        </button>
      </div>

      <div className="grid min-w-0 grid-cols-1 gap-3 xl:grid-cols-2">
        {members.map((m) => (
          <div key={m.id} className="rounded-2xl border bg-card p-4 shadow-xs">
            <div className="mb-3 flex items-center gap-3">
              <Avatar name={m.displayName} />
              <span className="min-w-0 flex-1 truncate font-semibold">{m.displayName}</span>
              <span className="shrink-0 rounded-full bg-emerald-500/10 px-3 py-1 text-sm font-bold tabular-nums text-emerald-700 dark:text-emerald-300">
                মোট: {fmt(rowTotal(rows[m.id] ?? zeroSlots(mealSlots)))}
              </span>
            </div>
            <CountsEditor slots={mealSlots} counts={rows[m.id] ?? zeroSlots(mealSlots)} disabled={locked}
              onChange={(c) => setRows((r) => ({ ...r, [m.id]: c }))} />
          </div>
        ))}
        {members.length === 0 && (
          <div className="rounded-2xl border border-dashed bg-card/50 p-8 text-center xl:col-span-2">
            <p className="font-semibold">কোনো সক্রিয় সদস্য নেই</p>
            <p className="mt-1 text-sm text-muted-foreground">সদস্য যোগ করলেই এখানে মিল এন্ট্রি করা যাবে।</p>
          </div>
        )}
      </div>

      <div className="sticky bottom-3 z-20">
        <div className="mx-auto flex max-w-4xl items-center justify-between gap-3 rounded-2xl border bg-card/95 px-4 py-3 shadow-lg backdrop-blur">
          <span className="flex min-w-0 flex-wrap items-center gap-2 tabular-nums">
            <span className="whitespace-nowrap">মোট মিল: <strong>{fmt(dailyTotal)}</strong></span>
            {dirty && !locked && (
              <span className="whitespace-nowrap rounded-full bg-amber-500/15 px-2.5 py-1 text-xs font-semibold text-amber-700 dark:text-amber-300">
                অসংরক্ষিত পরিবর্তন
              </span>
            )}
          </span>
          <button type="button"
            className="min-h-11 shrink-0 whitespace-nowrap rounded-xl bg-emerald-600 px-4 font-semibold active:scale-[0.98] transition-all duration-150 text-white shadow-xs disabled:opacity-40 sm:px-5"
            disabled={locked || saving || members.length === 0}
            onClick={() => onSave(members.map((m) => ({ memberId: m.id, slots: rows[m.id] ?? zeroSlots(mealSlots) })))}>
            {saving ? "সংরক্ষণ হচ্ছে…" : "মিল সংরক্ষণ করুন"}
          </button>
        </div>
      </div>
    </div>
  );
}

function SelfTab({ mealSlots, cutoffHour, myRole, locked, myEntries, saving, onSave }: {
  mealSlots: MealSlotConfig[];
  cutoffHour: number; myRole: string; locked: boolean;
  myEntries: MealEntryRow[]; saving: boolean;
  onSave: (vars: { date: string; slots: SlotRecord }) => void;
}) {
  const today = getDhakaTodayISO();
  const tomorrow = addDaysISO(today, 1);
  const dayAfter = addDaysISO(today, 2);
  const [date, setDate] = useState(tomorrow);
  const existing = myEntries.find((e) => e.date === date);
  const [countsState, setCountsState] = useState<{ date: string; counts: SlotRecord } | null>(null);
  const counts =
    countsState?.date === date
      ? countsState.counts
      : existing
        ? { ...zeroSlots(mealSlots), ...extractEntrySlots(
            { ...existing, customSlots: existing.slots }, mealSlots) }
        : defaultSlots(mealSlots);
  const check = myRole === "member"
    ? canMemberSelfEditMeal(date, cutoffHour)
    : { allowed: true as const };
  const disabled = locked || !check.allowed;

  return (
    <div className="space-y-3">
      <div className="flex items-start gap-3 rounded-2xl border border-sky-500/30 bg-sky-500/10 p-4">
        <Clock aria-hidden className="mt-0.5 size-5 shrink-0 text-sky-600 dark:text-sky-400" />
        <p className="text-sm tabular-nums">
          আগামীকালের মিল রাত {toBnDigits(cutoffHour)}:০০ টার আগে পরিবর্তন করতে পারবেন।
          আজকের বা আগের তারিখের মিল শুধু ম্যানেজার পরিবর্তন করতে পারবেন।
        </p>
      </div>
      <div className="grid grid-cols-2 gap-2">
        {([
          [tomorrow, "আগামীকাল"],
          [dayAfter, "পরশু"],
        ] as const).map(([d, label]) => (
          <button key={d} type="button" aria-pressed={date === d}
            onClick={() => setDate(d)}
            className={cn(
              "min-h-11 min-w-0 truncate whitespace-nowrap rounded-xl border bg-card px-3 text-sm font-semibold active:scale-[0.97] transition-transform duration-100 tabular-nums shadow-xs",
              date === d && "border-emerald-600 bg-emerald-600 text-white",
            )}>
            {label} ({toBnDigits(d)})
          </button>
        ))}
      </div>
      <input type="date" aria-label="তারিখ বেছে নিন" value={date}
        className="min-h-11 w-full min-w-0 max-w-full rounded-xl border bg-card px-3 text-center text-sm tabular-nums shadow-xs"
        onChange={(e) => e.target.value && setDate(e.target.value)} />
      <div className="rounded-2xl border bg-card p-5 shadow-xs">
        <CountsEditor slots={mealSlots} counts={counts} disabled={disabled}
          onChange={(c) => setCountsState({ date, counts: c })} />
        <p className="mt-3 text-sm tabular-nums">
          মোট: <strong>{fmt(rowTotal(counts))}</strong> মিল
        </p>
      </div>
      {!check.allowed && <p className="text-sm font-medium text-destructive">{check.reason}</p>}
      {locked && <p className="text-sm font-medium text-destructive">এই মাসের হিসাব লক করা আছে।</p>}
      <button type="button"
        className="min-h-11 rounded-xl bg-emerald-600 px-5 font-semibold active:scale-[0.98] transition-all duration-150 text-white shadow-xs disabled:opacity-40"
        disabled={disabled || saving}
        onClick={() => onSave({ date, slots: counts })}>
        {saving ? "সংরক্ষণ হচ্ছে…" : "আমার মিল সংরক্ষণ করুন"}
      </button>
    </div>
  );
}

function LogTab({ data, mealSlots }: { data: MealsResponse; mealSlots: MealSlotConfig[] }) {
  const [search, setSearch] = useState("");
  const nameOf = useMemo(
    () => new Map(data.members.map((m) => [m.id, m.displayName])),
    [data.members],
  );
  const q = search.trim().toLowerCase();
  const filtered = data.entries.filter(
    (e) =>
      !q ||
      (nameOf.get(e.memberId) ?? "").toLowerCase().includes(q) ||
      e.date.includes(q),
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
      <div className="relative">
        <Search aria-hidden className="absolute left-3.5 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" />
        <input value={search} onChange={(e) => setSearch(e.target.value)}
          placeholder="নাম বা তারিখ খুঁজুন…" aria-label="নাম বা তারিখ খুঁজুন"
          className="min-h-11 w-full rounded-xl border bg-card pl-10 pr-11 shadow-xs outline-none focus:border-emerald-500" />
        {search && (
          <button type="button" aria-label="খোঁজা মুছুন" onClick={() => setSearch("")}
            className="absolute right-1 top-1/2 flex min-h-10 min-w-10 -translate-y-1/2 items-center justify-center rounded-xl hover:bg-accent">
            <X className="size-4" />
          </button>
        )}
      </div>
      <div className="flex w-full min-w-0 flex-wrap gap-2 pb-1">
        {data.members.map((m) => (
          <span key={m.id}
            className="shrink-0 rounded-xl border bg-card px-3.5 py-2 text-sm font-medium tabular-nums shadow-xs">
            {m.displayName}: <strong>{fmt(data.memberTotals[m.id]?.totalMeals ?? 0)}</strong>
          </span>
        ))}
      </div>
      {byDate.length === 0 ? (
        <div className="rounded-2xl border border-dashed bg-card/50 p-8 text-center">
          <span className="mx-auto flex size-14 items-center justify-center rounded-full bg-emerald-500/10 text-emerald-600 dark:text-emerald-400">
            <UtensilsCrossed className="size-7" />
          </span>
          <p className="mt-3 font-semibold">
            {data.entries.length === 0 ? "এই মাসে কোনো মিলের তথ্য নেই" : "খোঁজায় কিছু মেলেনি"}
          </p>
          <p className="mt-1 text-sm text-muted-foreground">
            {data.entries.length === 0
              ? "মিল এন্ট্রি করলেই এখানে মাসিক তালিকা দেখা যাবে।"
              : "অন্য নাম বা তারিখ দিয়ে চেষ্টা করুন।"}
          </p>
          {search && (
            <button type="button" onClick={() => setSearch("")}
              className="mt-4 min-h-11 rounded-xl border bg-card px-5 font-semibold active:scale-[0.98] transition-all duration-150 shadow-xs">
              ফিল্টার রিসেট করুন
            </button>
          )}
        </div>
      ) : (
        byDate.map(([date, rows]) => (
          <div key={date} className="min-w-0 rounded-2xl border bg-card p-4 shadow-xs">
            <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
              <h3 className="font-semibold tabular-nums">{toBnDigits(date)}</h3>
              <span className="text-xs text-muted-foreground tabular-nums">
                দিনের মোট: {fmt(dateTotalOf.get(date)?.totalMeals ?? 0)} ·
                ক্রমিক মোট: {fmt(dateTotalOf.get(date)?.runningTotalMeals ?? 0)}
              </span>
            </div>
            <div className="w-full min-w-0 overflow-x-auto">
              <table className="w-full text-sm"
                style={{ minWidth: `${180 + mealSlots.length * 64}px` }}>
                <thead>
                  <tr className="border-b text-left text-muted-foreground">
                    <th className="py-2 pr-2 font-medium">সদস্য</th>
                    {mealSlots.map((slot) => (
                      <th key={slot.key} className="whitespace-nowrap py-2 pr-2 font-medium">
                        {slot.label}
                      </th>
                    ))}
                    <th className="py-2 font-medium">মোট</th>
                  </tr>
                </thead>
                <tbody>
                  {rows.map((e) => {
                    const values = extractEntrySlots(
                      { ...e, customSlots: e.slots }, mealSlots);
                    return (
                      <tr key={e.id} className="border-b tabular-nums last:border-0">
                        <td className="py-2 pr-2 font-medium">{nameOf.get(e.memberId) ?? "—"}</td>
                        {mealSlots.map((slot) => (
                          <td key={slot.key} className="py-2 pr-2">
                            {fmt(values[slot.key] ?? 0)}
                          </td>
                        ))}
                        <td className="py-2 font-semibold">{fmt(e.totalMeals)}</td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </div>
        ))
      )}
    </div>
  );
}
