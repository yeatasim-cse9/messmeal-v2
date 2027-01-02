"use client";

import { useMemo, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { CalendarDays, Plus, RefreshCw, ShoppingBasket, Trash2 } from "lucide-react";
import { ConfirmDialog } from "@/components/ui/Feedback";
import { buildAutoRotation } from "@/lib/bazaar-duty";
import { getDhakaTodayISO, lastDayOfMonth, toBnDigits } from "@/lib/date";
import { cn } from "@/lib/utils";

export interface BazaarDuty {
  id: string;
  date: string;
  assignedMemberId: string;
  assignedName?: string | null;
  status: string; // "scheduled" | "completed" | "missed"
  note?: string | null;
}

interface DutyMember {
  id: string;
  displayName: string;
  status?: string;
}

interface DutiesResponse {
  duties: BazaarDuty[];
  members: Array<Partial<DutyMember> & { _id?: string; name?: string }>;
  myRole?: string;
  myMembershipId?: string;
  monthStatus?: string;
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

const inputCls =
  "mt-1 min-h-11 w-full min-w-0 max-w-full rounded-xl border bg-background px-3 shadow-xs outline-none focus:border-emerald-500";

/** বাজার ডিউটি tab: roster, today/upcoming, counts, assign + auto-rotation. */
export function BazaarDutyTab({
  base,
  monthKey,
  showToast,
  onSubmitBazaar,
}: {
  /** `/api/messes/{messId}/months/{monthKey}` */
  base: string;
  monthKey: string;
  showToast: (message: string, tone?: "success" | "error") => void;
  /** Opens the expense form pre-filled with the duty date (Task 37). */
  onSubmitBazaar?: (date: string) => void;
}) {
  const queryClient = useQueryClient();
  const today = getDhakaTodayISO();
  const [assignDate, setAssignDate] = useState(
    monthKey === today.slice(0, 7) ? today : `${monthKey}-01`,
  );
  const [assignMember, setAssignMember] = useState("");
  const [assignNote, setAssignNote] = useState("");
  const [confirmRotation, setConfirmRotation] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState<BazaarDuty | null>(null);

  const queryKey = ["bazaar-duties", base];
  const { data, isLoading, isError, error, refetch } = useQuery({
    queryKey,
    queryFn: () => api<DutiesResponse>(`${base}/duties`),
  });

  const invalidate = () =>
    void queryClient.invalidateQueries({ queryKey: ["bazaar-duties", base] });
  const onErr = (e: Error) => showToast(e.message, "error");

  const createDuty = useMutation({
    mutationFn: (body: Record<string, unknown>) =>
      api(`${base}/duties`, { method: "POST", body: JSON.stringify(body) }),
    onSuccess: () => {
      invalidate();
      setAssignNote(""); // reset only on success
      showToast("ডিউটি দেওয়া হয়েছে");
    },
    onError: onErr,
  });
  const createRotation = useMutation({
    mutationFn: (duties: Array<{ date: string; assignedMemberId: string }>) =>
      api(`${base}/duties`, {
        method: "POST",
        body: JSON.stringify({ duties }),
      }),
    onSuccess: (_d, duties) => {
      invalidate();
      setConfirmRotation(false);
      showToast(`${toBnDigits(duties.length)} দিনের অটো-রোটেশন তৈরি হয়েছে`);
    },
    onError: onErr,
  });
  const setStatus = useMutation({
    mutationFn: (vars: { duty: BazaarDuty; status: string }) =>
      api(`${base}/duties/${vars.duty.id}`, {
        method: "PATCH",
        body: JSON.stringify({ status: vars.status }),
      }),
    onSuccess: (_d, vars) => {
      invalidate();
      showToast(
        vars.status === "completed"
          ? "সম্পন্ন ✓ হিসেবে চিহ্নিত হয়েছে"
          : vars.status === "missed"
            ? "মিস হিসেবে চিহ্নিত হয়েছে"
            : "বাকি হিসেবে চিহ্নিত হয়েছে",
      );
    },
    onError: onErr,
  });
  const deleteDuty = useMutation({
    mutationFn: (id: string) =>
      api(`${base}/duties/${id}`, { method: "DELETE" }),
    onSuccess: () => {
      invalidate();
      setConfirmDelete(null);
      showToast("ডিউটি মুছে ফেলা হয়েছে");
    },
    onError: onErr,
  });

  const members: DutyMember[] = useMemo(
    () =>
      (data?.members ?? [])
        .map((m) => ({
          id: m.id ?? m._id ?? "",
          displayName: m.displayName ?? m.name ?? "সদস্য",
          status: m.status,
        }))
        .filter((m) => m.id),
    [data],
  );
  const activeMembers = members.filter((m) => !m.status || m.status === "active");
  const memberName = useMemo(() => {
    const map = new Map(members.map((m) => [m.id, m.displayName]));
    return (duty: BazaarDuty) =>
      duty.assignedName?.trim() || map.get(duty.assignedMemberId) || "সদস্য";
  }, [members]);

  if (isLoading) {
    return (
      <div className="min-w-0 space-y-3" aria-busy="true">
        {[0, 1, 2].map((i) => (
          <div key={i} className="h-20 animate-pulse rounded-2xl border bg-card" />
        ))}
      </div>
    );
  }
  if (isError || !data) {
    return (
      <div className="rounded-2xl border border-destructive/40 bg-destructive/10 p-5 text-center">
        <p className="text-sm font-medium">
          {(error as Error | null)?.message ?? "বাজার ডিউটি লোড হয়নি"}
        </p>
        <button
          type="button"
          onClick={() => void refetch()}
          className="mt-3 min-h-10 rounded-xl border bg-card px-4 text-sm font-semibold active:scale-[0.98] transition-all duration-150 shadow-xs"
        >
          আবার চেষ্টা করুন
        </button>
      </div>
    );
  }

  const privileged = data.myRole === "manager" || data.myRole === "co_manager";
  const locked = data.monthStatus === "locked";
  const canManage = privileged && !locked;
  const duties = [...data.duties].sort((a, b) => a.date.localeCompare(b.date));
  const todayDuties = duties.filter((d) => d.date === today);
  const upcoming = duties.filter((d) => d.date > today);
  const past = duties.filter((d) => d.date < today);

  const counts = new Map<string, { completed: number; missed: number; total: number }>();
  for (const duty of duties) {
    const c = counts.get(duty.assignedMemberId) ?? { completed: 0, missed: 0, total: 0 };
    c.total += 1;
    if (duty.status === "completed") c.completed += 1;
    if (duty.status === "missed") c.missed += 1;
    counts.set(duty.assignedMemberId, c);
  }

  const rotation = buildAutoRotation({
    monthKey,
    todayIso: today,
    memberIds: activeMembers.map((m) => m.id),
    existingDuties: duties,
  });

  const dutyRow = (duty: BazaarDuty) => (
    <article
      key={duty.id}
      className={cn(
        "min-w-0 rounded-2xl border bg-card p-4 shadow-xs",
        duty.date === today && "border-emerald-500/50 bg-emerald-500/5",
      )}
    >
      <div className="flex min-w-0 flex-wrap items-center gap-2">
        <span className="flex size-10 shrink-0 items-center justify-center rounded-full bg-amber-500/10 text-amber-600 dark:text-amber-400">
          <ShoppingBasket aria-hidden className="size-5" />
        </span>
        <div className="min-w-0 flex-1">
          <p className="truncate font-semibold">{memberName(duty)}</p>
          <p className="text-xs text-muted-foreground tabular-nums">
            {toBnDigits(duty.date)}
            {duty.date === today ? " · আজ" : ""}
            {duty.note ? ` · ${duty.note}` : ""}
          </p>
        </div>
        <span
          className={cn(
            "rounded-full px-2.5 py-1 text-xs font-semibold",
            duty.status === "completed"
              ? "bg-emerald-500/10 text-emerald-700 dark:text-emerald-300"
              : duty.status === "missed"
                ? "bg-rose-500/10 text-rose-700 dark:text-rose-300"
                : "bg-amber-500/15 text-amber-700 dark:text-amber-400",
          )}
        >
          {duty.status === "completed"
            ? "সম্পন্ন ✓"
            : duty.status === "missed"
              ? "মিস"
              : "বাকি"}
        </span>
      </div>
      {onSubmitBazaar &&
        duty.date === today &&
        duty.status === "scheduled" &&
        data.myMembershipId === duty.assignedMemberId && (
          <button
            type="button"
            onClick={() => onSubmitBazaar(duty.date)}
            className="mt-3 flex min-h-11 w-full items-center justify-center rounded-xl bg-emerald-600 px-4 font-semibold text-white shadow-xs transition-all duration-150 active:scale-[0.98]"
          >
            বাজার জমা দিন
          </button>
        )}
      {canManage && (
        <div className="mt-3 flex flex-wrap items-center gap-1 border-t border-border/60 pt-2.5">
          <div className="flex flex-wrap items-center gap-1">
          <button
            type="button"
            disabled={setStatus.isPending}
            aria-pressed={duty.status === "completed"}
            onClick={() =>
              setStatus.mutate({
                duty,
                status: duty.status === "completed" ? "scheduled" : "completed",
              })
            }
            className={cn(
              "h-8 rounded-lg px-2.5 text-xs font-semibold transition-transform duration-100 active:scale-[0.97] disabled:opacity-50",
              duty.status === "completed"
                ? "bg-emerald-600 text-white"
                : "hover:bg-accent",
            )}
          >
            সম্পন্ন ✓
          </button>
          <button
            type="button"
            disabled={setStatus.isPending}
            aria-pressed={duty.status === "missed"}
            onClick={() =>
              setStatus.mutate({
                duty,
                status: duty.status === "missed" ? "scheduled" : "missed",
              })
            }
            className={cn(
              "h-8 rounded-lg px-2.5 text-xs font-semibold transition-transform duration-100 active:scale-[0.97] disabled:opacity-50",
              duty.status === "missed"
                ? "bg-rose-600 text-white"
                : "hover:bg-accent",
            )}
          >
            মিস
          </button>
          </div>
          <button
            type="button"
            onClick={() => setConfirmDelete(duty)}
            aria-label={`${memberName(duty)}-এর ডিউটি মুছুন`}
            className="ml-auto flex h-8 items-center gap-1 whitespace-nowrap rounded-lg px-2.5 text-xs font-semibold text-destructive transition-transform duration-100 hover:bg-destructive/10 active:scale-[0.97]"
          >
            <Trash2 aria-hidden className="size-3.5 shrink-0" /> মুছুন
          </button>
        </div>
      )}
    </article>
  );

  return (
    <div className="min-w-0 space-y-4">
      {activeMembers.length > 0 && (
        <section aria-label="সদস্যদের ডিউটি হিসাব" className="min-w-0 rounded-2xl border bg-card p-4 shadow-xs">
          <h2 className="font-bold">কে কতবার বাজার করেছেন</h2>
          <ul className="mt-3 min-w-0 divide-y">
            {activeMembers.map((m) => {
              const c = counts.get(m.id) ?? { completed: 0, missed: 0, total: 0 };
              return (
                <li key={m.id} className="flex min-w-0 flex-wrap items-center gap-2 py-2.5">
                  <span className="min-w-0 flex-1 truncate font-medium">{m.displayName}</span>
                  <span className="rounded-full bg-emerald-500/10 px-2.5 py-1 text-xs font-semibold text-emerald-700 dark:text-emerald-300 tabular-nums">
                    সম্পন্ন {toBnDigits(c.completed)}
                  </span>
                  <span className="rounded-full bg-rose-500/10 px-2.5 py-1 text-xs font-semibold text-rose-700 dark:text-rose-300 tabular-nums">
                    মিস {toBnDigits(c.missed)}
                  </span>
                  <span className="rounded-full bg-muted px-2.5 py-1 text-xs font-semibold tabular-nums">
                    মোট ডিউটি {toBnDigits(c.total)}
                  </span>
                </li>
              );
            })}
          </ul>
        </section>
      )}

      {canManage && (
        <section aria-label="ডিউটি দিন" className="min-w-0 overflow-hidden rounded-2xl border bg-card p-4 shadow-xs">
          <h2 className="font-bold">ডিউটি দিন</h2>
          <form
            className="mt-3 grid min-w-0 gap-3 sm:grid-cols-3"
            onSubmit={(ev) => {
              ev.preventDefault();
              if (!assignDate || !assignMember) return;
              createDuty.mutate({
                date: assignDate,
                assignedMemberId: assignMember,
                note: assignNote.trim() || undefined,
              });
            }}
          >
            <div className="min-w-0">
              <label htmlFor="duty-date" className="text-sm font-medium">তারিখ</label>
              <input
                id="duty-date"
                type="date"
                value={assignDate}
                min={`${monthKey}-01`}
                max={lastDayOfMonth(monthKey)}
                onChange={(e) => setAssignDate(e.target.value)}
                className={inputCls}
              />
            </div>
            <div className="min-w-0">
              <label htmlFor="duty-member" className="text-sm font-medium">সদস্য</label>
              <select
                id="duty-member"
                value={assignMember}
                onChange={(e) => setAssignMember(e.target.value)}
                className={inputCls}
              >
                <option value="">বেছে নিন</option>
                {activeMembers.map((m) => (
                  <option key={m.id} value={m.id}>{m.displayName}</option>
                ))}
              </select>
            </div>
            <div className="min-w-0">
              <label htmlFor="duty-note" className="text-sm font-medium">নোট (ঐচ্ছিক)</label>
              <input
                id="duty-note"
                value={assignNote}
                onChange={(e) => setAssignNote(e.target.value)}
                placeholder="যেমন: মাছ-মাংসের বাজার"
                className={inputCls}
              />
            </div>
            <div className="grid min-w-0 grid-cols-2 gap-2 sm:col-span-3">
              <button
                type="submit"
                disabled={createDuty.isPending || !assignDate || !assignMember}
                className="flex min-h-11 w-full min-w-0 items-center justify-center gap-1.5 whitespace-nowrap rounded-xl bg-emerald-600 px-2 font-semibold active:scale-[0.98] transition-all duration-150 text-white disabled:opacity-50"
              >
                <Plus aria-hidden className="size-4" />
                {createDuty.isPending ? "দেওয়া হচ্ছে…" : "ডিউটি দিন"}
              </button>
              <button
                type="button"
                disabled={rotation.length === 0 || createRotation.isPending}
                onClick={() => setConfirmRotation(true)}
                className="flex min-h-11 w-full min-w-0 items-center justify-center gap-1.5 whitespace-nowrap rounded-xl border px-2 font-semibold active:scale-[0.98] transition-all duration-150 hover:bg-accent disabled:opacity-50"
              >
                <RefreshCw aria-hidden className="size-4" />
                অটো-রোটেশন
                {rotation.length > 0 ? ` (${toBnDigits(rotation.length)} দিন)` : ""}
              </button>
            </div>
          </form>
          <p className="mt-2 text-xs text-muted-foreground">
            অটো-রোটেশন মাসের বাকি দিনগুলো সক্রিয় সদস্যদের মধ্যে সমানভাবে ভাগ করে দেয়; যেসব দিনে ডিউটি দেওয়া আছে সেগুলো বাদ থাকে।
          </p>
        </section>
      )}

      {duties.length === 0 ? (
        <div className="rounded-2xl border border-dashed bg-card/50 p-8 text-center">
          <span className="mx-auto flex size-14 items-center justify-center rounded-full bg-amber-500/10 text-amber-600 dark:text-amber-400">
            <CalendarDays aria-hidden className="size-7" />
          </span>
          <p className="mt-3 font-semibold">এই মাসে এখনো কোনো বাজার ডিউটি নেই</p>
          <p className="mt-1 text-sm text-muted-foreground">
            {canManage
              ? "উপরে থেকে ডিউটি দিন, অথবা অটো-রোটেশন চালান।"
              : "ম্যানেজার ডিউটি দিলে এখানে দেখা যাবে।"}
          </p>
        </div>
      ) : (
        <>
          {todayDuties.length > 0 && (
            <section aria-label="আজকের ডিউটি" className="min-w-0 space-y-2">
              <h2 className="font-bold">আজকের বাজার</h2>
              {todayDuties.map(dutyRow)}
            </section>
          )}
          {upcoming.length > 0 && (
            <section aria-label="সামনের ডিউটি" className="min-w-0 space-y-2">
              <h2 className="font-bold">সামনের ডিউটি</h2>
              {upcoming.map(dutyRow)}
            </section>
          )}
          {past.length > 0 && (
            <section aria-label="আগের ডিউটি" className="min-w-0 space-y-2">
              <h2 className="font-bold">আগের ডিউটি</h2>
              {past.map(dutyRow)}
            </section>
          )}
        </>
      )}

      {confirmRotation && (
        <ConfirmDialog
          title="অটো-রোটেশন চালাবেন?"
          body={`মাসের বাকি ${toBnDigits(rotation.length)} দিনের ডিউটি ${toBnDigits(activeMembers.length)} জন সক্রিয় সদস্যের মধ্যে সমানভাবে ভাগ করে দেওয়া হবে।`}
          confirmLabel="রোটেশন তৈরি করুন"
          busy={createRotation.isPending}
          onCancel={() => setConfirmRotation(false)}
          onConfirm={() => createRotation.mutate(rotation)}
        />
      )}
      {confirmDelete && (
        <ConfirmDialog
          title="ডিউটি মুছে ফেলবেন?"
          body={`${memberName(confirmDelete)} · ${toBnDigits(confirmDelete.date)} — এই ডিউটিটি মুছে যাবে।`}
          confirmLabel="মুছুন"
          busy={deleteDuty.isPending}
          onCancel={() => setConfirmDelete(null)}
          onConfirm={() => deleteDuty.mutate(confirmDelete.id)}
        />
      )}
    </div>
  );
}
