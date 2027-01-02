"use client";

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useEffect, useId, useMemo, useRef, useState } from "react";
import {
  Lock, Pencil, Plus, Search, ShoppingBasket, Trash2, X,
} from "lucide-react";
import { useMess } from "@/components/providers/MessProvider";
import { keepPreviousMonthOnly } from "@/lib/perf";
import { ConfirmDialog, ToastBanner, useToast } from "@/components/ui/Feedback";
import { PageHeader, StatStrip } from "@/components/ui/Primitives";
import { ExpensesSkeleton } from "@/components/ui/Skeleton";
import { formatMonthLabelBn, lastDayOfMonth, toBnDigits } from "@/lib/date";
import { formatBDT, paisaToTaka } from "@/lib/money";
import { cn } from "@/lib/utils";
import { defaultDateForMonth } from "@/lib/validators/meal";
import { ReceiptChip, ReceiptPicker, fetchReceiptImage } from "@/components/transparency/ReceiptPicker";
import { EntryFlags } from "@/components/transparency/EntryFlags";
import { BazaarDutyTab } from "@/components/expenses/BazaarDutyTab";

interface Member { id: string; displayName: string; role: string; status: string }
interface ExpenseItem { name: string; qty?: string; amountPaisa?: number }
interface ExpenseRow {
  id: string; date: string; desc: string; category: "bazaar" | "other";
  source: "shared" | "personal" | "baki"; paidByMemberId: string | null;
  amountPaisa: number; bakiPaidPaisa: number; bakiRemainingPaisa: number;
  runningTotalPaisa: number; receiptImage?: string | null; hasReceipt?: boolean;
  approvalStatus?: "verified" | "pending" | "rejected";
  items?: ExpenseItem[]; submittedByMemberId?: string | null;
  rejectionReason?: string | null;
}
interface BakiPaymentRow {
  id: string; expenseId: string; date: string;
  paidFrom: "shared" | "personal"; paidByMemberId: string | null;
  amountPaisa: number; note: string;
}
interface ExpensesResponse {
  monthStatus: string; myRole: string; myMembershipId?: string; members: Member[];
  expenses: ExpenseRow[]; bakiPayments: BakiPaymentRow[];
  totals: {
    foodCostPaisa: number; otherCostPaisa: number;
    totalBakiCreatedPaisa: number; totalBakiPaidPaisa: number; bakiDuePaisa: number;
  };
}

async function api<T>(url: string, init?: RequestInit): Promise<T> {
  const res = await fetch(url, {
    credentials: "same-origin", cache: "no-store",
    headers: { "Content-Type": "application/json" },
    ...init,
  });
  const data = (await res.json().catch(() => ({}))) as T & { error?: { message?: string } };
  if (!res.ok) throw new Error(data.error?.message ?? "কিছু একটা ভুল হয়েছে");
  return data;
}

const ROLE_LABEL: Record<string, string> = {
  manager: "ম্যানেজার", co_manager: "কো-ম্যানেজার", member: "সদস্য",
};
const sourceLabel = (s: ExpenseRow["source"]) =>
  s === "shared" ? "মেস ফান্ড" : s === "personal" ? "ব্যক্তিগত" : "দোকানে বাকি";
const SOURCE_BADGE: Record<ExpenseRow["source"], string> = {
  shared: "border-emerald-500 bg-emerald-500/10 text-emerald-700 dark:text-emerald-300",
  personal: "border-sky-500 bg-sky-500/10 text-sky-700 dark:text-sky-300",
  baki: "border-amber-500 bg-amber-500/10 text-amber-700 dark:text-amber-300",
};
type Filter = "all" | "bazaar" | "other" | "baki";

export default function ExpensesPage() {
  const { activeMessId, selectedMonth } = useMess();
  const queryClient = useQueryClient();
  const { toast, showToast } = useToast();
  const [filter, setFilter] = useState<Filter>("all");
  const [tab, setTab] = useState<"expenses" | "duties">("expenses");
  const [search, setSearch] = useState("");
  const [editing, setEditing] = useState<ExpenseRow | null>(null);
  const [paying, setPaying] = useState<ExpenseRow | null>(null);
  const [formExpanded, setFormExpanded] = useState(false);
  const [prefillDate, setPrefillDate] = useState<string | null>(null);
  const [formResetKey, setFormResetKey] = useState(0);
  const [confirm, setConfirm] = useState<
    | { type: "expense"; expense: ExpenseRow }
    | { type: "payment"; payment: BakiPaymentRow }
    | null
  >(null);
  const formRef = useRef<HTMLDivElement>(null);

  const base = `/api/messes/${activeMessId}/months/${selectedMonth}`;
  const { data, isLoading } = useQuery({
    queryKey: ["expenses", activeMessId, selectedMonth],
    enabled: !!activeMessId,
    queryFn: () => api<ExpensesResponse>(`${base}/expenses`),
    placeholderData: keepPreviousMonthOnly(activeMessId),
  });

  const invalidate = async () => {
    await queryClient.invalidateQueries({ queryKey: ["expenses"], refetchType: "active" });
    await queryClient.invalidateQueries({ queryKey: ["summary"], refetchType: "active" });
  };
  const onErr = (e: Error) => showToast(e.message, "error");
  const scrollToForm = () =>
    requestAnimationFrame(() =>
      formRef.current?.scrollIntoView({ behavior: "smooth", block: "start" }));

  const saveExpense = useMutation({
    mutationFn: (vars: { id?: string; body: Record<string, unknown> }) =>
      api(vars.id ? `${base}/expenses/${vars.id}` : `${base}/expenses`, {
        method: vars.id ? "PATCH" : "POST",
        body: JSON.stringify(vars.body),
      }),
    onSuccess: (_d, vars) => {
      void invalidate(); setEditing(null);
      if (!vars.id) setFormResetKey((k) => k + 1);
      showToast(vars.id ? "খরচ হালনাগাদ হয়েছে" : "খরচ জমা হয়েছে");
    },
    onError: onErr,
  });
  const deleteExpense = useMutation({
    mutationFn: (id: string) => api(`${base}/expenses/${id}`, { method: "DELETE" }),
    onSuccess: () => { void invalidate(); setConfirm(null); showToast("খরচ মুছে ফেলা হয়েছে"); },
    onError: onErr,
  });
  const reviewExpense = useMutation({
    mutationFn: (vars: { id: string; action: "approve" | "reject" }) =>
      api(`${base}/expenses/${vars.id}/review`, {
        method: "POST",
        body: JSON.stringify({ action: vars.action }),
      }),
    onSuccess: async (_d, vars) => {
      await invalidate();
      await queryClient.invalidateQueries({ queryKey: ["bazaar-duties"], refetchType: "active" });
      showToast(vars.action === "approve" ? "বাজার খরচ অনুমোদন হয়েছে" : "বাজার খরচ বাতিল হয়েছে");
    },
    onError: onErr,
  });
  const payBaki = useMutation({
    mutationFn: (body: Record<string, unknown>) =>
      api(`${base}/baki-payments`, { method: "POST", body: JSON.stringify(body) }),
    onSuccess: () => { void invalidate(); setPaying(null); showToast("বাকি পরিশোধ সংরক্ষণ হয়েছে"); },
    onError: onErr,
  });
  const deletePayment = useMutation({
    mutationFn: (id: string) => api(`${base}/baki-payments/${id}`, { method: "DELETE" }),
    onSuccess: () => { void invalidate(); setConfirm(null); showToast("পরিশোধ এন্ট্রি মুছে ফেলা হয়েছে"); },
    onError: onErr,
  });

  const memberName = useMemo(() => {
    const map = new Map((data?.members ?? []).map((m) => [m.id, m.displayName]));
    return (id: string | null) => (id ? (map.get(id) ?? "সদস্য") : "");
  }, [data]);

  if (!activeMessId) return <p>আগে একটি মেস বেছে নিন।</p>;
  if (isLoading || !data) return <ExpensesSkeleton />;

  const privileged = data.myRole === "manager" || data.myRole === "co_manager";
  const locked = data.monthStatus === "locked";
  const activeMembers = data.members.filter((m) => m.status === "active");
  const formVisible = formExpanded || editing !== null || data.expenses.length === 0;

  const counts: Record<Filter, number> = {
    all: data.expenses.length,
    bazaar: data.expenses.filter((e) => e.category === "bazaar").length,
    other: data.expenses.filter((e) => e.category === "other").length,
    baki: data.expenses.filter((e) => e.source === "baki").length,
  };
  const q = search.trim().toLowerCase();
  const visible = data.expenses.filter((e) => {
    if (filter === "bazaar" && e.category !== "bazaar") return false;
    if (filter === "other" && e.category !== "other") return false;
    if (filter === "baki" && e.source !== "baki") return false;
    if (q && !`${e.desc} ${e.date} ${memberName(e.paidByMemberId)}`.toLowerCase().includes(q))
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
  const bakiDue = data.totals.bakiDuePaisa;

  const openForm = () => { setFormExpanded(true); scrollToForm(); };
  const startEdit = (e: ExpenseRow) => { setEditing(e); setFormExpanded(true); scrollToForm(); };

  const formCard = !locked && (
    <div ref={formRef} className={cn("order-1 min-w-0 scroll-mt-20 lg:order-none", !formVisible && "hidden lg:block")}>
      <ExpenseForm
        key={editing?.id ?? `new-${selectedMonth}-${formResetKey}-${prefillDate ?? ""}`}
        monthKey={selectedMonth}
        members={activeMembers}
        editing={editing}
        isMember={!privileged}
        myMembershipId={data.myMembershipId}
        prefillDate={prefillDate}
        receiptBase={base}
        saving={saveExpense.isPending}
        onCancel={() => setEditing(null)}
        onSave={(body) => saveExpense.mutate({ id: editing?.id, body })}
      />
    </div>
  );

  const pendingExpenses = data.expenses.filter(
    (e) => e.approvalStatus === "pending",
  );
  const canEditRow = (e: ExpenseRow) =>
    !locked &&
    (privileged ||
      (e.approvalStatus === "pending" &&
        e.submittedByMemberId === data.myMembershipId));

  const ledger = (
    <div className="order-2 min-w-0 space-y-4 lg:order-none">
      {privileged && pendingExpenses.length > 0 && (
        <section aria-label="যাচাইয়ের অপেক্ষায়" className="space-y-2">
          <h2 className="font-bold tabular-nums">
            যাচাইয়ের অপেক্ষায় ({toBnDigits(pendingExpenses.length)})
          </h2>
          {pendingExpenses.map((e) => (
            <article key={e.id} className="rounded-2xl border border-amber-500/40 bg-amber-500/5 p-4 shadow-xs">
              <div className="flex items-start gap-3">
                <div className="min-w-0 flex-1">
                  <p className="line-clamp-2 break-words font-semibold">{e.desc}</p>
                  <p className="text-xs text-muted-foreground tabular-nums">
                    {memberName(e.submittedByMemberId ?? null)} · {toBnDigits(e.date)} · {sourceLabel(e.source)}
                  </p>
                </div>
                <p className="shrink-0 text-lg font-bold tabular-nums">{formatBDT(e.amountPaisa)}</p>
              </div>
              <ExpenseItems items={e.items} />
              {(e.hasReceipt || e.receiptImage) && (
                <div className="mt-2">
                  <ReceiptChip src={e.receiptImage} fetchUrl={`${base}/expenses/${e.id}?receipt=1`} title={`${e.desc} — মেমো`} />
                </div>
              )}
              {!locked && (
                <div className="mt-3 grid grid-cols-2 gap-2">
                  <button type="button" disabled={reviewExpense.isPending}
                    onClick={() => reviewExpense.mutate({ id: e.id, action: "approve" })}
                    className="min-h-11 w-full min-w-0 whitespace-nowrap rounded-xl bg-emerald-600 px-2 font-semibold text-white shadow-xs transition-all duration-150 active:scale-[0.98] disabled:opacity-50">
                    অনুমোদন করুন
                  </button>
                  <button type="button" disabled={reviewExpense.isPending}
                    onClick={() => reviewExpense.mutate({ id: e.id, action: "reject" })}
                    className="min-h-11 w-full min-w-0 whitespace-nowrap rounded-xl border border-rose-500/50 px-2 font-semibold text-rose-700 transition-all duration-150 hover:bg-rose-500/10 active:scale-[0.98] disabled:opacity-50 dark:text-rose-300">
                    বাতিল করুন
                  </button>
                </div>
              )}
            </article>
          ))}
        </section>
      )}
      <div className="flex flex-col gap-2">
        <div className="relative">
          <Search aria-hidden className="absolute left-3.5 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" />
          <input value={search} onChange={(e) => setSearch(e.target.value)}
            placeholder="বিবরণ, তারিখ বা সদস্য খুঁজুন…" aria-label="খরচ খুঁজুন"
            className="min-h-11 w-full rounded-xl border bg-card pl-10 pr-11 shadow-xs outline-none focus:border-emerald-500" />
          {search && (
            <button type="button" aria-label="খোঁজা মুছুন" onClick={() => setSearch("")}
              className="absolute right-1 top-1/2 flex min-h-10 min-w-10 -translate-y-1/2 items-center justify-center rounded-xl hover:bg-accent">
              <X className="size-4" />
            </button>
          )}
        </div>
        <div className="flex w-full min-w-0 flex-wrap gap-2 pb-1"
          role="tablist" aria-label="ধরন অনুযায়ী ছাঁকুন">
          {([
            ["all", "সব"], ["bazaar", "বাজার"],
            ["other", "অন্যান্য"], ["baki", "শুধু বাকি"],
          ] as [Filter, string][]).map(([key, label]) => (
            <button key={key} type="button" role="tab" aria-selected={filter === key}
              onClick={() => setFilter(key)}
              className={cn(
                "shrink-0 rounded-xl border bg-card px-2.5 py-1.5 text-xs font-semibold active:scale-[0.97] transition-transform duration-100 tabular-nums shadow-xs",
                filter === key && "border-emerald-600 bg-emerald-600 text-white",
              )}>
              {label} ({toBnDigits(counts[key])})
            </button>
          ))}
        </div>
      </div>

      {[...grouped.entries()].map(([date, rows]) => (
        <section key={date} className="space-y-2">
          <div className="flex items-center justify-between gap-2 px-1">
            <h3 className="text-sm font-semibold tabular-nums">{toBnDigits(date)}</h3>
            <p className="text-xs text-muted-foreground tabular-nums">
              চলমান মোট: {formatBDT(rows[rows.length - 1]?.runningTotalPaisa ?? 0)}
            </p>
          </div>
          {rows.map((e) => {
            const paidPct = e.amountPaisa > 0
              ? Math.min(100, Math.round((e.bakiPaidPaisa / e.amountPaisa) * 100))
              : 0;
            return (
              <article key={e.id} className="rounded-2xl border bg-card p-4 shadow-xs">
                <div className="flex items-start gap-3">
                  <div className="min-w-0 flex-1">
                    <p className="line-clamp-2 break-words font-semibold">{e.desc}</p>
                    <p className="text-xs text-muted-foreground tabular-nums">{toBnDigits(e.date)}</p>
                  </div>
                  <p className="shrink-0 text-lg font-bold tabular-nums">{formatBDT(e.amountPaisa)}</p>
                </div>
                <div className="mt-3 flex flex-wrap items-center gap-2">
                  <span className={cn(
                    "rounded-full border px-2.5 py-1 text-xs font-semibold",
                    e.category === "bazaar"
                      ? "border-emerald-500 bg-emerald-500/10 text-emerald-700 dark:text-emerald-300"
                      : "border-violet-500 bg-violet-500/10 text-violet-700 dark:text-violet-300",
                  )}>
                    {e.category === "bazaar" ? "বাজার" : "অন্যান্য"}
                  </span>
                  <span className={cn("rounded-full border px-2.5 py-1 text-xs font-semibold", SOURCE_BADGE[e.source])}>
                    {sourceLabel(e.source)}
                    {e.source === "personal" ? ` · ${memberName(e.paidByMemberId)}` : ""}
                  </span>
                  {e.approvalStatus === "pending" && (
                    <span className="rounded-full border border-amber-500 bg-amber-500/10 px-2.5 py-1 text-xs font-semibold text-amber-700 dark:text-amber-300">
                      যাচাইয়ের অপেক্ষায়
                    </span>
                  )}
                  {e.approvalStatus === "rejected" && (
                    <span className="rounded-full border border-rose-500 bg-rose-500/10 px-2.5 py-1 text-xs font-semibold text-rose-700 dark:text-rose-300">
                      বাতিল{e.rejectionReason ? ` · ${e.rejectionReason}` : ""}
                    </span>
                  )}
                </div>
                <ExpenseItems items={e.items} />
                {e.source === "baki" && (
                  <div className="mt-3">
                    <div className="h-2 overflow-hidden rounded-full bg-muted" role="progressbar"
                      aria-valuenow={paidPct} aria-valuemin={0} aria-valuemax={100}
                      aria-label="বাকি পরিশোধের অগ্রগতি">
                      <div className="h-full rounded-full bg-emerald-500" style={{ width: `${paidPct}%` }} />
                    </div>
                    <p className="mt-1.5 text-xs text-muted-foreground tabular-nums">
                      পরিশোধিত {formatBDT(e.bakiPaidPaisa)} · বাকি {formatBDT(e.bakiRemainingPaisa)}
                    </p>
                  </div>
                )}
                <EntryFlags base={base} entityType="expense" entityId={e.id}
                  canResolve={privileged} showToast={showToast}
                  leading={(e.hasReceipt || e.receiptImage) ? (
                    <ReceiptChip src={e.receiptImage} fetchUrl={`${base}/expenses/${e.id}?receipt=1`} title={`${e.desc} — মেমো`} />
                  ) : undefined}
                  trailing={canEditRow(e) ? (<>
                    {privileged && e.source === "baki" && e.bakiRemainingPaisa > 0 && e.approvalStatus !== "pending" && e.approvalStatus !== "rejected" && (
                      <button type="button" onClick={() => setPaying(e)}
                        className="h-8 whitespace-nowrap rounded-lg bg-emerald-600 px-2.5 text-xs font-semibold text-white transition-transform duration-100 active:scale-[0.97]">
                        বাকি শোধ করুন
                      </button>
                    )}
                    <button type="button" onClick={() => startEdit(e)}
                      className="inline-flex h-8 items-center gap-1 whitespace-nowrap rounded-lg px-2.5 text-xs font-semibold transition-transform duration-100 hover:bg-accent active:scale-[0.97]">
                      <Pencil aria-hidden className="size-3.5 shrink-0" /> সম্পাদনা
                    </button>
                    <button type="button" onClick={() => setConfirm({ type: "expense", expense: e })}
                      className="inline-flex h-8 items-center gap-1 whitespace-nowrap rounded-lg px-2.5 text-xs font-semibold text-destructive transition-transform duration-100 hover:bg-destructive/10 active:scale-[0.97]">
                      <Trash2 aria-hidden className="size-3.5 shrink-0" /> মুছুন
                    </button>
                  </>) : undefined} />
              </article>
            );
          })}
        </section>
      ))}

      {visible.length === 0 && (
        <div className="rounded-2xl border border-dashed bg-card/50 p-8 text-center">
          <span className="mx-auto flex size-14 items-center justify-center rounded-full bg-emerald-500/10 text-emerald-600 dark:text-emerald-400">
            <ShoppingBasket className="size-7" />
          </span>
          {data.expenses.length === 0 ? (
            <>
              <p className="mt-3 font-semibold">এই মাসে এখনো কোনো খরচ নেই</p>
              <p className="mt-1 text-sm text-muted-foreground">প্রথম খরচটি যোগ করলেই এখানে লেজার দেখা যাবে।</p>
              {!locked && (
                <button type="button" onClick={openForm}
                  className="mt-4 flex min-h-11 w-full items-center justify-center rounded-xl bg-emerald-600 px-5 font-semibold active:scale-[0.98] transition-all duration-150 text-white">
                  {privileged ? "প্রথম খরচ যোগ করুন" : "বাজার জমা দিন"}
                </button>
              )}
            </>
          ) : (
            <>
              <p className="mt-3 font-semibold">খোঁজা বা ছাঁকনিতে কিছু মেলেনি</p>
              <p className="mt-1 text-sm text-muted-foreground">অন্য শব্দ দিয়ে চেষ্টা করুন।</p>
              <button type="button" onClick={() => { setSearch(""); setFilter("all"); }}
                className="mt-4 min-h-11 rounded-xl border bg-card px-5 font-semibold active:scale-[0.98] transition-all duration-150 shadow-xs">
                ফিল্টার রিসেট করুন
              </button>
            </>
          )}
        </div>
      )}

      <section aria-label="বাকি পরিশোধ" className="space-y-2">
        <h2 className="font-bold">বাকি পরিশোধ</h2>
        {data.bakiPayments.length === 0 && (
          <p className="rounded-2xl border border-dashed bg-card/50 p-5 text-center text-sm text-muted-foreground">
            এই মাসে কোনো বাকি পরিশোধ নেই।
          </p>
        )}
        {data.bakiPayments.map((p) => (
          <article key={p.id} className="rounded-2xl border bg-card p-4 shadow-xs">
            <div className="flex items-start gap-3">
              <div className="min-w-0 flex-1">
                <p className="line-clamp-2 break-words font-semibold">{expenseDesc.get(p.expenseId) ?? "বাকি"}</p>
                <p className="text-xs text-muted-foreground tabular-nums">{toBnDigits(p.date)}</p>
              </div>
              <p className="shrink-0 text-lg font-bold tabular-nums">{formatBDT(p.amountPaisa)}</p>
            </div>
            <div className="mt-3 flex flex-wrap items-center gap-2">
              <span className={cn(
                "rounded-full border px-2.5 py-1 text-xs font-semibold",
                p.paidFrom === "shared"
                  ? "border-emerald-500 bg-emerald-500/10 text-emerald-700 dark:text-emerald-300"
                  : "border-sky-500 bg-sky-500/10 text-sky-700 dark:text-sky-300",
              )}>
                {p.paidFrom === "shared" ? "মেস ফান্ড" : `ব্যক্তিগত · ${memberName(p.paidByMemberId)}`}
              </span>
              {p.note && <span className="text-xs text-muted-foreground">{p.note}</span>}
            </div>
            {privileged && !locked && (
              <div className="mt-3 flex items-center justify-end border-t border-border/60 pt-2.5">
                <button type="button" onClick={() => setConfirm({ type: "payment", payment: p })}
                  className="h-8 whitespace-nowrap rounded-lg px-2.5 text-xs font-semibold text-destructive transition-transform duration-100 hover:bg-destructive/10 active:scale-[0.97]">
                  ফিরিয়ে নিন
                </button>
              </div>
            )}
          </article>
        ))}
      </section>
    </div>
  );

  return (
    <div className="min-w-0 space-y-4 pb-8">
      <PageHeader
        title="খরচ ও বাকি"
        subtitle="দৈনিক বাজার, অন্যান্য খরচ ও দোকানের বাকি হিসাব"
        badges={<>
          <span className="rounded-full bg-emerald-500/10 px-2.5 py-1 text-xs font-semibold text-emerald-700 dark:text-emerald-300">
            {formatMonthLabelBn(selectedMonth)}
          </span>
          <span className="rounded-full bg-muted px-2.5 py-1 text-xs font-semibold">
            {ROLE_LABEL[data.myRole] ?? data.myRole}
          </span>
        </>}
        action={!locked && tab === "expenses" ? (
          <button type="button" onClick={openForm}
            className="flex min-h-11 items-center gap-1.5 whitespace-nowrap rounded-xl bg-emerald-600 px-4 font-semibold active:scale-[0.98] transition-all duration-150 text-white shadow-xs lg:hidden">
            <Plus className="size-5" /> {privileged ? "নতুন খরচ" : "বাজার জমা দিন"}
          </button>
        ) : undefined}
      />

      {locked && (
        <div className="flex items-start gap-3 rounded-2xl border border-destructive/30 bg-destructive/10 p-4 text-destructive">
          <Lock aria-hidden className="mt-0.5 size-5 shrink-0" />
          <p className="text-sm font-medium">
            এই মাসের হিসাব লক করা আছে — খরচ পরিবর্তন করা যাবে না।
          </p>
        </div>
      )}

      <div className="grid w-full min-w-0 grid-cols-2 gap-1 rounded-xl bg-muted/70 p-1"
        role="tablist" aria-label="খরচ ও বাজার ডিউটি">
        {([
          ["expenses", "খরচ ও বাকি"],
          ["duties", "বাজার ডিউটি"],
        ] as const).map(([key, label]) => (
          <button key={key} type="button" role="tab" aria-selected={tab === key}
            onClick={() => setTab(key)}
            className={cn(
              "min-h-10 min-w-0 rounded-lg px-3 text-sm font-semibold text-foreground hover:bg-card/80",
              tab === key && "bg-emerald-600 text-white shadow-xs hover:bg-emerald-600",
            )}>
            {label}
          </button>
        ))}
      </div>

      {tab === "duties" ? (
        <BazaarDutyTab base={base} monthKey={selectedMonth} showToast={showToast}
          onSubmitBazaar={(date) => {
            setPrefillDate(date);
            setTab("expenses");
            setFormExpanded(true);
            scrollToForm();
          }} />
      ) : (
        <>
      <StatStrip items={[
        { label: "বাজার খরচ", value: formatBDT(data.totals.foodCostPaisa), sub: `${toBnDigits(counts.bazaar)}টি এন্ট্রি` },
        { label: "অন্যান্য খরচ", value: formatBDT(data.totals.otherCostPaisa), sub: `${toBnDigits(counts.other)}টি এন্ট্রি` },
        { label: "দোকানে বাকি", value: formatBDT(bakiDue), sub: `শোধ ${formatBDT(data.totals.totalBakiPaidPaisa)}` },
      ]} />

      <div className="flex min-w-0 flex-col gap-4 lg:grid lg:grid-cols-[400px_1fr] lg:items-start lg:gap-6">
        <div className="contents lg:block lg:min-w-0 lg:sticky lg:top-20">{formCard}</div>
        <div className="contents lg:block lg:min-w-0">{ledger}</div>
      </div>
        </>
      )}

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

      {confirm && (
        <ConfirmDialog
          title={confirm.type === "expense" ? "খরচ মুছে ফেলবেন?" : "পরিশোধ এন্ট্রি মুছে ফেলবেন?"}
          body={confirm.type === "expense"
            ? `${confirm.expense.desc} · ${formatBDT(confirm.expense.amountPaisa)} — এই কাজটি ফেরানো যাবে না।`
            : `${expenseDesc.get(confirm.payment.expenseId) ?? "বাকি"} · ${formatBDT(confirm.payment.amountPaisa)} — বাকির হিসাব আবার আগের মতো হয়ে যাবে।`}
          confirmLabel={confirm.type === "expense" ? "মুছুন" : "ফিরিয়ে নিন"}
          busy={deleteExpense.isPending || deletePayment.isPending}
          onCancel={() => setConfirm(null)}
          onConfirm={() =>
            confirm.type === "expense"
              ? deleteExpense.mutate(confirm.expense.id)
              : deletePayment.mutate(confirm.payment.id)}
        />
      )}

      <ToastBanner toast={toast} />
    </div>
  );
}

/** Collapsible itemized bazaar list on an expense card (Task 37). */
function ExpenseItems({ items }: { items?: ExpenseItem[] }) {
  const [open, setOpen] = useState(false);
  if (!items?.length) return null;
  return (
    <div className="mt-2 min-w-0">
      <button type="button" aria-expanded={open} onClick={() => setOpen((v) => !v)}
        className="min-h-10 rounded-xl px-2 text-xs font-semibold text-emerald-700 transition-transform duration-100 hover:bg-accent active:scale-[0.97] dark:text-emerald-300 tabular-nums">
        বাজার লিস্ট ({toBnDigits(items.length)}টি আইটেম) {open ? "⌃" : "⌄"}
      </button>
      {open && (
        <ul className="mt-1 min-w-0 divide-y rounded-xl border bg-background/60 px-3">
          {items.map((item, i) => (
            <li key={i} className="flex min-w-0 items-baseline justify-between gap-3 py-2 text-sm">
              <span className="min-w-0 break-words">
                {item.name}
                {item.qty ? <span className="text-muted-foreground"> · {toBnDigits(item.qty)}</span> : ""}
              </span>
              {item.amountPaisa !== undefined && (
                <span className="shrink-0 font-semibold tabular-nums">{formatBDT(item.amountPaisa)}</span>
              )}
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

const PRESETS = [200, 500, 1000, 2000, 5000];
const inputCls =
  "mt-1 min-h-11 w-full min-w-0 max-w-full rounded-xl border bg-background px-3 shadow-xs outline-none focus:border-emerald-500";
const errCls = "mt-1 text-xs font-medium text-destructive";

function ChipGroup<T extends string>({ label, value, options, onChange }: {
  label: string; value: T;
  options: Array<[T, string]>; onChange: (v: T) => void;
}) {
  const labelId = useId();
  return (
    <div className="min-w-0">
      <span id={labelId} className="text-sm font-medium">{label}</span>
      <div role="radiogroup" aria-labelledby={labelId}
        className={cn("mt-1.5 grid w-full min-w-0 gap-1 rounded-xl bg-muted/70 p-1",
          options.length === 3 ? "grid-cols-3" : "grid-cols-2")}>
        {options.map(([v, text]) => (
          <button key={v} type="button" role="radio" aria-checked={value === v}
            onClick={() => onChange(v)}
            className={cn(
              "min-h-10 min-w-0 rounded-lg px-2 text-xs font-semibold text-foreground hover:bg-card/80 sm:text-sm",
              value === v && "bg-emerald-600 text-white shadow-xs hover:bg-emerald-600",
            )}>
            {text}
          </button>
        ))}
      </div>
    </div>
  );
}

function ExpenseForm({ monthKey, members, editing, saving, onCancel, onSave, isMember, myMembershipId, prefillDate, receiptBase }: {
  monthKey: string; members: Member[]; editing: ExpenseRow | null;
  saving: boolean; onCancel: () => void;
  onSave: (body: Record<string, unknown>) => void;
  isMember?: boolean; myMembershipId?: string; prefillDate?: string | null; receiptBase?: string;
}) {
  const [date, setDate] = useState(editing?.date ?? prefillDate ?? defaultDateForMonth(monthKey));
  const [desc, setDesc] = useState(editing?.desc ?? "");
  const [category, setCategory] = useState<"bazaar" | "other">(editing?.category ?? "bazaar");
  const [source, setSource] = useState<ExpenseRow["source"]>(editing?.source ?? "shared");
  const [paidBy, setPaidBy] = useState(editing?.paidByMemberId ?? "");
  const [amount, setAmount] = useState(editing ? String(paisaToTaka(editing.amountPaisa)) : "");
  const [receiptImage, setReceiptImage] = useState<string | null>(
    editing?.receiptImage ?? null,
  );
  const [receiptTouched, setReceiptTouched] = useState(false);
  // List payload omits the blob: fetch existing receipt for the edit form.
  useEffect(() => {
    if (!editing?.hasReceipt || editing.receiptImage || !receiptBase) return;
    let live = true;
    fetchReceiptImage(`${receiptBase}/expenses/${editing.id}?receipt=1`)
      .then((img) => { if (live && img) setReceiptImage((cur) => cur ?? img); })
      .catch(() => { /* keep untouched: payload omits receiptImage */ });
    return () => { live = false; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  const [items, setItems] = useState<Array<{ name: string; qty: string; taka: string }>>(
    editing?.items?.map((i) => ({
      name: i.name,
      qty: i.qty ?? "",
      taka: i.amountPaisa !== undefined ? String(paisaToTaka(i.amountPaisa)) : "",
    })) ?? [],
  );
  const [touched, setTouched] = useState<Record<string, boolean>>({});
  const [submitted, setSubmitted] = useState(false);

  const amountNum = Number(amount);
  const itemsSum = items.reduce((s, i) => s + (Number(i.taka) || 0), 0);
  const errors = {
    desc: desc.trim().length < 2 ? "বিবরণ কমপক্ষে ২ অক্ষরের হতে হবে" : "",
    amount: !(Number.isFinite(amountNum) && amountNum > 0)
      ? "টাকার পরিমাণ ০-এর বেশি হতে হবে" : "",
    paidBy: source === "personal" && !isMember && !paidBy ? "কে দিয়েছেন তা বেছে নিন" : "",
    date: !date ? "তারিখ বেছে নিন" : "",
  };
  const valid = !errors.desc && !errors.amount && !errors.paidBy && !errors.date;
  const show = (f: keyof typeof errors) =>
    (submitted || touched[f]) && errors[f] ? errors[f] : "";
  const blur = (f: string) => setTouched((t) => ({ ...t, [f]: true }));

  return (
    <form noValidate className="min-w-0 overflow-hidden rounded-2xl border bg-card p-4 shadow-xs"
      onSubmit={(ev) => {
        ev.preventDefault();
        setSubmitted(true);
        if (!valid) return;
        onSave({
          date, desc: desc.trim(), category, source,
          paidByMemberId:
            source === "personal" ? (isMember ? (myMembershipId ?? paidBy) : paidBy) : null,
          amountTaka: amountNum,
          items: items
            .filter((i) => i.name.trim())
            .map((i) => ({
              name: i.name.trim(),
              ...(i.qty.trim() ? { qty: i.qty.trim() } : {}),
              ...(i.taka.trim() && Number.isFinite(Number(i.taka))
                ? { amountPaisa: Math.round(Number(i.taka) * 100) }
                : {}),
            })),
          // Untouched existing receipt: omit so server keeps it.
          ...(editing?.hasReceipt && !receiptTouched && !receiptImage
            ? {}
            : { receiptImage }),
        });
        // No synchronous reset: parent resets via formResetKey on success only.
      }}>
      <h2 className="font-bold">{editing ? "খরচ সম্পাদনা করুন" : isMember ? "বাজার জমা দিন" : "নতুন খরচ যোগ করুন"}</h2>
      {isMember && !editing && (
        <p className="mt-1 text-xs text-muted-foreground">
          জমা দিলে ম্যানেজার যাচাই করার পর হিসাবের খাতায় যোগ হবে।
        </p>
      )}
      <div className="mt-3 grid min-w-0 gap-3 sm:grid-cols-2 lg:grid-cols-1 xl:grid-cols-2">
        <div className="min-w-0">
          <label htmlFor="exp-date" className="text-sm font-medium">তারিখ</label>
          <input id="exp-date" type="date" value={date}
            min={`${monthKey}-01`} max={lastDayOfMonth(monthKey)}
            aria-invalid={!!show("date")} aria-describedby={show("date") ? "exp-date-err" : undefined}
            onChange={(e) => setDate(e.target.value)} onBlur={() => blur("date")}
            className={inputCls} />
          {show("date") && <p id="exp-date-err" className={errCls}>{show("date")}</p>}
        </div>
        <div className="min-w-0">
          <label htmlFor="exp-desc" className="text-sm font-medium">বিবরণ</label>
          <input id="exp-desc" value={desc} placeholder="যেমন: চাল, ডাল, তেল"
            aria-invalid={!!show("desc")} aria-describedby={show("desc") ? "exp-desc-err" : undefined}
            onChange={(e) => setDesc(e.target.value)} onBlur={() => blur("desc")}
            className={inputCls} />
          {show("desc") && <p id="exp-desc-err" className={errCls}>{show("desc")}</p>}
        </div>
        <ChipGroup label="ধরন" value={category} onChange={setCategory}
          options={[["bazaar", "বাজার"], ["other", "অন্যান্য"]]} />
        <ChipGroup label="উৎস" value={source} onChange={setSource}
          options={[["shared", "মেস ফান্ড"], ["personal", "ব্যক্তিগত"], ["baki", "দোকানে বাকি"]]} />
        {source === "personal" && !isMember && (
          <div className="min-w-0">
            <label htmlFor="exp-paidby" className="text-sm font-medium text-emerald-700 dark:text-emerald-300">
              কে দিয়েছেন (অবশ্যই)
            </label>
            <select id="exp-paidby" value={paidBy}
              aria-invalid={!!show("paidBy")} aria-describedby={show("paidBy") ? "exp-paidby-err" : undefined}
              onChange={(e) => setPaidBy(e.target.value)} onBlur={() => blur("paidBy")}
              className={inputCls}>
              <option value="">বেছে নিন</option>
              {members.map((m) => (
                <option key={m.id} value={m.id}>{m.displayName}</option>
              ))}
            </select>
            {show("paidBy") && <p id="exp-paidby-err" className={errCls}>{show("paidBy")}</p>}
          </div>
        )}
        <div className="min-w-0 sm:col-span-2 lg:col-span-1 xl:col-span-2">
          <label htmlFor="exp-amount" className="text-sm font-medium">টাকা (৳)</label>
          <input id="exp-amount" type="number" inputMode="decimal" min="0" step="0.01"
            value={amount} placeholder="যেমন: ১৫০০"
            aria-invalid={!!show("amount")} aria-describedby={show("amount") ? "exp-amount-err" : undefined}
            onChange={(e) => setAmount(e.target.value)} onBlur={() => blur("amount")}
            className={cn(inputCls, "tabular-nums")} />
          {show("amount") && <p id="exp-amount-err" className={errCls}>{show("amount")}</p>}
          <div className="mt-2 flex w-full min-w-0 flex-wrap gap-2">
            {PRESETS.map((v) => (
              <button key={v} type="button" onClick={() => setAmount(String(v))}
                className={cn(
                  "min-h-10 shrink-0 rounded-xl border bg-background px-3.5 text-sm font-semibold active:scale-[0.98] transition-all duration-150 tabular-nums shadow-xs",
                  amountNum === v && "border-emerald-600 bg-emerald-600 text-white",
                )}>
                ৳{toBnDigits(v.toLocaleString("en-IN"))}
              </button>
            ))}
          </div>
        </div>
      </div>
      <div className="mt-3 min-w-0">
        <span className="text-sm font-medium">আইটেম লিস্ট (ঐচ্ছিক)</span>
        <div className="mt-1.5 space-y-2">
          {items.map((item, idx) => (
            <div key={idx} className="grid min-w-0 grid-cols-[1fr_4.5rem_4.5rem_2.5rem] items-center gap-2">
              <input value={item.name} placeholder="নাম" aria-label={`আইটেম ${toBnDigits(idx + 1)}-এর নাম`}
                onChange={(e) => setItems((arr) => arr.map((x, j) => (j === idx ? { ...x, name: e.target.value } : x)))}
                className="min-h-11 w-full min-w-0 rounded-xl border bg-background px-3 shadow-xs outline-none focus:border-emerald-500" />
              <input value={item.qty} placeholder="পরিমাণ" aria-label={`আইটেম ${toBnDigits(idx + 1)}-এর পরিমাণ`}
                onChange={(e) => setItems((arr) => arr.map((x, j) => (j === idx ? { ...x, qty: e.target.value } : x)))}
                className="min-h-11 w-full min-w-0 rounded-xl border bg-background px-2 shadow-xs outline-none focus:border-emerald-500" />
              <input value={item.taka} placeholder="টাকা" type="number" inputMode="decimal" min="0" step="0.01"
                aria-label={`আইটেম ${toBnDigits(idx + 1)}-এর টাকা`}
                onChange={(e) => setItems((arr) => arr.map((x, j) => (j === idx ? { ...x, taka: e.target.value } : x)))}
                className="min-h-11 w-full min-w-0 rounded-xl border bg-background px-2 shadow-xs outline-none focus:border-emerald-500 tabular-nums" />
              <button type="button" aria-label={`আইটেম ${toBnDigits(idx + 1)} মুছুন`}
                onClick={() => setItems((arr) => arr.filter((_, j) => j !== idx))}
                className="flex min-h-11 w-full items-center justify-center rounded-xl text-destructive transition-transform duration-100 hover:bg-destructive/10 active:scale-[0.97]">
                <Trash2 aria-hidden className="size-4" />
              </button>
            </div>
          ))}
          <div className="grid grid-cols-2 gap-2">
            <button type="button" disabled={items.length >= 40}
              onClick={() => setItems((arr) => [...arr, { name: "", qty: "", taka: "" }])}
              className="min-h-11 w-full min-w-0 whitespace-nowrap rounded-xl border px-2 text-sm font-semibold shadow-xs transition-all duration-150 hover:bg-accent active:scale-[0.98] disabled:opacity-50">
              + আইটেম যোগ করুন
            </button>
            <button type="button" disabled={itemsSum <= 0}
              onClick={() => setAmount(String(Math.round(itemsSum * 100) / 100))}
              className="min-h-11 w-full min-w-0 whitespace-nowrap rounded-xl border px-2 text-sm font-semibold shadow-xs transition-all duration-150 hover:bg-accent active:scale-[0.98] disabled:opacity-50 tabular-nums">
              যোগফল বসান ({formatBDT(Math.round(itemsSum * 100))})
            </button>
          </div>
        </div>
      </div>
      <div className="mt-3 min-w-0">
        <ReceiptPicker value={receiptImage} onChange={(v) => { setReceiptTouched(true); setReceiptImage(v); }} disabled={saving} />
      </div>
      <div className={editing ? "mt-4 grid grid-cols-2 gap-2" : "mt-4 grid gap-2"}>
        <button type="submit" disabled={saving}
          className="min-h-11 w-full min-w-0 whitespace-nowrap rounded-xl bg-emerald-600 px-2 font-semibold active:scale-[0.98] transition-all duration-150 text-white disabled:opacity-50">
          {saving ? "সংরক্ষণ হচ্ছে…" : editing ? "পরিবর্তন সংরক্ষণ করুন" : isMember ? "বাজার জমা দিন" : "খরচ সংরক্ষণ করুন"}
        </button>
        {editing && (
          <button type="button" onClick={onCancel}
            className="min-h-11 w-full min-w-0 rounded-xl border px-2 font-semibold active:scale-[0.98] transition-all duration-150 hover:bg-accent">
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
  const [touched, setTouched] = useState<Record<string, boolean>>({});
  const [submitted, setSubmitted] = useState(false);
  const remainingTaka = paisaToTaka(expense.bakiRemainingPaisa);
  const amountNum = Number(amount);
  const errors = {
    amount: !(Number.isFinite(amountNum) && amountNum > 0)
      ? "টাকার পরিমাণ ০-এর বেশি হতে হবে"
      : amountNum > remainingTaka
        ? "বাকির বেশি টাকা দেওয়া যাবে না"
        : "",
    paidBy: paidFrom === "personal" && !paidBy ? "কে দিয়েছেন তা বেছে নিন" : "",
    date: !date ? "তারিখ বেছে নিন" : "",
  };
  const valid = !errors.amount && !errors.paidBy && !errors.date;
  const show = (f: keyof typeof errors) =>
    (submitted || touched[f]) && errors[f] ? errors[f] : "";
  const blur = (f: string) => setTouched((t) => ({ ...t, [f]: true }));

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape" && !saving) onClose();
    };
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [saving, onClose]);

  return (
    <div className="fixed inset-0 z-50 flex items-end justify-center bg-black/40 backdrop-blur-sm sm:items-center"
      onClick={() => !saving && onClose()}>
      <form noValidate role="dialog" aria-modal="true" aria-label="বাকি শোধ করুন"
        className="max-h-[92dvh] w-full min-w-0 max-w-md space-y-3 overflow-y-auto overflow-x-hidden rounded-t-3xl bg-card p-5 pb-[calc(1.25rem+env(safe-area-inset-bottom))] shadow-xl sm:rounded-3xl sm:pb-5"
        onClick={(e) => e.stopPropagation()}
        onSubmit={(ev) => {
          ev.preventDefault();
          setSubmitted(true);
          if (!valid) return;
          onSave({
            expenseId: expense.id, date, paidFrom,
            paidByMemberId: paidFrom === "personal" ? paidBy : null,
            amountTaka: amountNum, note: note.trim() || undefined,
          });
        }}>
        <h2 className="text-lg font-bold">বাকি শোধ করুন — {expense.desc}</h2>
        <p className="text-sm text-muted-foreground tabular-nums">
          বাকি আছে {formatBDT(expense.bakiRemainingPaisa)} (পরিশোধিত{" "}
          {formatBDT(expense.bakiPaidPaisa)})
        </p>
        <div>
          <label htmlFor="baki-date" className="text-sm font-medium">তারিখ</label>
          <input id="baki-date" type="date" value={date}
            min={`${monthKey}-01`} max={lastDayOfMonth(monthKey)}
            aria-invalid={!!show("date")} aria-describedby={show("date") ? "baki-date-err" : undefined}
            onChange={(e) => setDate(e.target.value)} onBlur={() => blur("date")}
            className={inputCls} />
          {show("date") && <p id="baki-date-err" className={errCls}>{show("date")}</p>}
        </div>
        <ChipGroup label="কোথা থেকে শোধ করবেন" value={paidFrom} onChange={setPaidFrom}
          options={[["shared", "মেস ফান্ড"], ["personal", "ব্যক্তিগত"]]} />
        {paidFrom === "personal" && (
          <div>
            <label htmlFor="baki-paidby" className="text-sm font-medium text-emerald-700 dark:text-emerald-300">
              কে দিয়েছেন (অবশ্যই)
            </label>
            <select id="baki-paidby" value={paidBy}
              aria-invalid={!!show("paidBy")} aria-describedby={show("paidBy") ? "baki-paidby-err" : undefined}
              onChange={(e) => setPaidBy(e.target.value)} onBlur={() => blur("paidBy")}
              className={inputCls}>
              <option value="">বেছে নিন</option>
              {members.map((m) => (
                <option key={m.id} value={m.id}>{m.displayName}</option>
              ))}
            </select>
            {show("paidBy") && <p id="baki-paidby-err" className={errCls}>{show("paidBy")}</p>}
          </div>
        )}
        <div>
          <label htmlFor="baki-amount" className="text-sm font-medium">টাকা (৳)</label>
          <input id="baki-amount" type="number" inputMode="decimal" min="0" step="0.01"
            value={amount}
            aria-invalid={!!show("amount")} aria-describedby={show("amount") ? "baki-amount-err" : undefined}
            onChange={(e) => setAmount(e.target.value)} onBlur={() => blur("amount")}
            className={cn(inputCls, "tabular-nums")} />
          {show("amount") && <p id="baki-amount-err" className={errCls}>{show("amount")}</p>}
          <div className="mt-2 grid grid-cols-2 gap-2">
            <button type="button" onClick={() => setAmount(String(remainingTaka))}
              className="min-h-10 w-full whitespace-nowrap rounded-xl border bg-background px-2 text-sm font-semibold active:scale-[0.98] transition-all duration-150 shadow-xs">
              সম্পূর্ণ বাকি
            </button>
            <button type="button"
              onClick={() => setAmount(String(Math.round((remainingTaka / 2) * 100) / 100))}
              className="min-h-10 w-full whitespace-nowrap rounded-xl border bg-background px-2 text-sm font-semibold active:scale-[0.98] transition-all duration-150 shadow-xs">
              অর্ধেক
            </button>
          </div>
        </div>
        <div>
          <label htmlFor="baki-note" className="text-sm font-medium">নোট (ঐচ্ছিক)</label>
          <input id="baki-note" value={note} onChange={(e) => setNote(e.target.value)}
            className={inputCls} />
        </div>
        <div className="grid grid-cols-2 gap-2 pt-1">
          <button type="submit" disabled={saving}
            className="min-h-11 w-full min-w-0 whitespace-nowrap rounded-xl bg-emerald-600 px-2 font-semibold active:scale-[0.98] transition-all duration-150 text-white disabled:opacity-50">
            {saving ? "সংরক্ষণ হচ্ছে…" : "পরিশোধ সংরক্ষণ করুন"}
          </button>
          <button type="button" onClick={onClose} disabled={saving}
            className="min-h-11 w-full min-w-0 rounded-xl border px-2 font-semibold active:scale-[0.98] transition-all duration-150 hover:bg-accent disabled:opacity-50">
            বাতিল
          </button>
        </div>
      </form>
    </div>
  );
}
