"use client";

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useMemo, useRef, useState } from "react";
import {
  Check, ChevronDown, FileText, Lock, Plus, Search, Users, X, Zap,
} from "lucide-react";
import { useMess } from "@/components/providers/MessProvider";
import { ConfirmDialog, ToastBanner, useToast } from "@/components/ui/Feedback";
import { BillsSkeleton } from "@/components/ui/Skeleton";
import { formatMonthLabelBn, lastDayOfMonth, toBnDigits } from "@/lib/date";
import { formatBDT, paisaToTaka, takaToPaisa } from "@/lib/money";
import { cn } from "@/lib/utils";
import { defaultDateForMonth } from "@/lib/validators/meal";
import { ReceiptChip, ReceiptPicker } from "@/components/transparency/ReceiptPicker";
import { EntryFlags } from "@/components/transparency/EntryFlags";

interface Member { id: string; displayName: string; role: string; status: string }
interface BillRow {
  id: string; date: string; name: string; amountPaisa: number;
  paidByMemberId: string | null; splitAmongMemberIds: string[];
  isPaid: boolean; paidAt: string | null;
  runningTotalPaisa: number; receiptImage?: string | null;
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

const CHIPS = ["বাসা ভাড়া", "বুয়া", "বিদ্যুৎ", "গ্যাস", "পানি", "ইন্টারনেট", "সার্ভিস চার্জ"];
const ROLE_LABEL: Record<string, string> = {
  manager: "ম্যানেজার", co_manager: "কো-ম্যানেজার", member: "সদস্য",
};
const inputCls =
  "mt-1 min-h-11 w-full min-w-0 max-w-full rounded-xl border bg-background px-3 shadow-xs outline-none focus:border-emerald-500";
const errCls = "mt-1 text-xs font-medium text-destructive";

export default function BillsPage() {
  const { activeMessId, selectedMonth } = useMess();
  const queryClient = useQueryClient();
  const { toast, showToast } = useToast();
  const [search, setSearch] = useState("");
  const [editing, setEditing] = useState<BillRow | null>(null);
  const [formExpanded, setFormExpanded] = useState(false);
  const [formResetKey, setFormResetKey] = useState(0);
  const [confirm, setConfirm] = useState<BillRow | null>(null);
  const formRef = useRef<HTMLDivElement>(null);

  const base = `/api/messes/${activeMessId}/months/${selectedMonth}`;
  const { data, isLoading } = useQuery({
    queryKey: ["bills", activeMessId, selectedMonth],
    enabled: !!activeMessId,
    queryFn: () => api<BillsResponse>(`${base}/bills`),
  });

  const invalidate = () => {
    void queryClient.invalidateQueries({ queryKey: ["bills"] });
    void queryClient.invalidateQueries({ queryKey: ["summary"] });
  };
  const scrollToForm = () =>
    requestAnimationFrame(() =>
      formRef.current?.scrollIntoView({ behavior: "smooth", block: "start" }));

  const saveBill = useMutation({
    mutationFn: (vars: { id?: string; body: Record<string, unknown> }) =>
      api(vars.id ? `${base}/bills/${vars.id}` : `${base}/bills`, {
        method: vars.id ? "PATCH" : "POST",
        body: JSON.stringify(vars.body),
      }),
    onSuccess: (_d, vars) => {
      invalidate(); setEditing(null);
      if (!vars.id) setFormResetKey((k) => k + 1);
      showToast(vars.id ? "বিল হালনাগাদ হয়েছে" : "বিল সংরক্ষণ হয়েছে");
    },
    onError: (e: Error) => showToast(e.message, "error"),
  });
  const togglePaid = useMutation({
    mutationFn: (b: BillRow) =>
      api(`${base}/bills/${b.id}`, {
        method: "PATCH",
        body: JSON.stringify({ isPaid: !b.isPaid }),
      }),
    onSuccess: (_d, b) => {
      invalidate();
      showToast(b.isPaid ? "বিল বাকি হিসেবে চিহ্নিত হয়েছে" : "বিল পরিশোধিত ✓");
    },
    onError: (e: Error) => showToast(e.message, "error"),
  });
  const deleteBill = useMutation({
    mutationFn: (id: string) => api(`${base}/bills/${id}`, { method: "DELETE" }),
    onSuccess: () => { invalidate(); setConfirm(null); showToast("বিল মুছে ফেলা হয়েছে"); },
    onError: (e: Error) => showToast(e.message, "error"),
  });

  const memberName = useMemo(() => {
    const map = new Map((data?.members ?? []).map((m) => [m.id, m.displayName]));
    return (id: string | null) => (id ? (map.get(id) ?? "সদস্য") : "মেস ফান্ড");
  }, [data]);

  if (!activeMessId) return <p>আগে একটি মেস বেছে নিন।</p>;
  if (isLoading || !data) return <BillsSkeleton />;

  const privileged = data.myRole === "manager" || data.myRole === "co_manager";
  const locked = data.monthStatus === "locked";
  const activeMembers = data.members.filter((m) => m.status === "active");
  const formVisible = formExpanded || editing !== null || data.bills.length === 0;
  const q = search.trim().toLowerCase();
  const visible = data.bills.filter(
    (b) => !q || `${b.name} ${b.date} ${memberName(b.paidByMemberId)}`.toLowerCase().includes(q),
  );
  const paidCount = data.bills.filter((b) => b.isPaid).length;
  const avgPerMember = activeMembers.length > 0
    ? Math.round(data.utilityTotalPaisa / activeMembers.length)
    : 0;

  const openForm = () => { setFormExpanded(true); scrollToForm(); };
  const startEdit = (b: BillRow) => { setEditing(b); setFormExpanded(true); scrollToForm(); };

  const formCard = privileged && !locked && (
    <div ref={formRef}
      className={cn("order-1 min-w-0 scroll-mt-20 lg:order-none", !formVisible && "hidden lg:block")}>
      <BillForm
        key={editing?.id ?? `new-${selectedMonth}-${formResetKey}`}
        monthKey={selectedMonth}
        members={activeMembers}
        editing={editing}
        saving={saveBill.isPending}
        onCancel={() => setEditing(null)}
        onSave={(body) => saveBill.mutate({ id: editing?.id, body })}
      />
    </div>
  );

  const list = (
    <div className="order-2 min-w-0 space-y-3 lg:order-none">
      <div className="relative min-w-0">
        <Search aria-hidden className="absolute left-3.5 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" />
        <input value={search} onChange={(e) => setSearch(e.target.value)}
          placeholder="বিল খুঁজুন…" aria-label="বিল খুঁজুন"
          className="min-h-11 w-full min-w-0 rounded-full border bg-card pl-10 pr-11 shadow-xs outline-none focus:border-emerald-500" />
        {search && (
          <button type="button" aria-label="খোঁজা মুছুন" onClick={() => setSearch("")}
            className="absolute right-1 top-1/2 flex min-h-10 min-w-10 -translate-y-1/2 items-center justify-center rounded-full hover:bg-accent">
            <X className="size-4" />
          </button>
        )}
      </div>

      {visible.map((b) => {
        const splitCount = b.splitAmongMemberIds.length || activeMembers.length;
        const perHead = splitCount > 0 ? Math.round(b.amountPaisa / splitCount) : 0;
        return (
          <article key={b.id} className="min-w-0 rounded-2xl border bg-card p-4 shadow-xs">
            <div className="flex items-start gap-3">
              <span className="flex size-10 shrink-0 items-center justify-center rounded-full bg-amber-500/10 text-amber-600 dark:text-amber-400">
                <Zap className="size-5" />
              </span>
              <div className="min-w-0 flex-1">
                <p className="truncate font-semibold">{b.name}</p>
                <p className="text-xs text-muted-foreground tabular-nums">{toBnDigits(b.date)}</p>
              </div>
              <p className="shrink-0 text-lg font-bold tabular-nums">{formatBDT(b.amountPaisa)}</p>
            </div>
            <div className="mt-3 flex flex-wrap items-center gap-2">
              <span className="rounded-full border border-sky-500 bg-sky-500/10 px-2.5 py-1 text-xs font-semibold text-sky-700 dark:text-sky-300">
                {b.splitAmongMemberIds.length === 0
                  ? "সব সদস্যের মধ্যে"
                  : `${toBnDigits(b.splitAmongMemberIds.length)} জনের মধ্যে`}
              </span>
              <span className="rounded-full bg-muted px-2.5 py-1 text-xs font-semibold tabular-nums">
                মাথাপিছু ≈ {formatBDT(perHead)}
              </span>
              <span className="rounded-full border border-emerald-500 bg-emerald-500/10 px-2.5 py-1 text-xs font-semibold text-emerald-700 dark:text-emerald-300">
                {memberName(b.paidByMemberId)}
              </span>
              {privileged && !locked ? (
                <button type="button" onClick={() => togglePaid.mutate(b)}
                  disabled={togglePaid.isPending}
                  aria-pressed={b.isPaid}
                  aria-label={`${b.name} ${b.isPaid ? "বাকি করুন" : "পরিশোধিত করুন"}`}
                  className={`min-h-10 rounded-full px-3 text-xs font-semibold ${b.isPaid ? "bg-emerald-600 text-white" : "bg-amber-500/15 text-amber-700 dark:text-amber-400"}`}>
                  {b.isPaid ? "পরিশোধিত ✓" : "বাকি"}
                </button>
              ) : (
                <span className={`rounded-full px-2.5 py-1 text-xs font-semibold ${b.isPaid ? "bg-emerald-500/10 text-emerald-700 dark:text-emerald-300" : "bg-amber-500/15 text-amber-700 dark:text-amber-400"}`}>
                  {b.isPaid ? "পরিশোধিত ✓" : "বাকি"}
                </span>
              )}
              {b.receiptImage && (
                <ReceiptChip src={b.receiptImage} title={`${b.name} — মেমো`} />
              )}
            </div>
            {b.splitAmongMemberIds.length > 0 && (
              <p className="mt-2 text-xs text-muted-foreground">
                {b.splitAmongMemberIds.map((id) => memberName(id)).join(", ")}
              </p>
            )}
            {privileged && !locked && (
              <div className="mt-3 flex flex-wrap gap-2">
                <button type="button" onClick={() => startEdit(b)}
                  className="min-h-10 rounded-full border px-4 text-sm font-semibold hover:bg-accent">
                  সম্পাদনা
                </button>
                <button type="button" onClick={() => setConfirm(b)}
                  className="min-h-10 rounded-full border border-destructive/50 px-4 text-sm font-semibold text-destructive hover:bg-destructive/10">
                  মুছুন
                </button>
              </div>
            )}
            <EntryFlags base={base} entityType="bill" entityId={b.id}
              canResolve={privileged} showToast={showToast} />
          </article>
        );
      })}

      {visible.length === 0 && (
        <div className="rounded-2xl border border-dashed bg-card/50 p-8 text-center">
          <span className="mx-auto flex size-14 items-center justify-center rounded-full bg-amber-500/10 text-amber-600 dark:text-amber-400">
            <Zap className="size-7" />
          </span>
          {data.bills.length === 0 ? (
            <>
              <p className="mt-3 font-semibold">এই মাসে এখনো কোনো বিল নেই</p>
              <p className="mt-1 text-sm text-muted-foreground">প্রথম বিলটি যোগ করলেই এখানে দেখা যাবে।</p>
              {privileged && !locked && (
                <button type="button" onClick={openForm}
                  className="mt-4 min-h-11 rounded-full bg-emerald-600 px-5 font-semibold text-white">
                  প্রথম বিল যোগ করুন
                </button>
              )}
            </>
          ) : (
            <>
              <p className="mt-3 font-semibold">খোঁজায় কিছু মেলেনি</p>
              <p className="mt-1 text-sm text-muted-foreground">অন্য নাম দিয়ে চেষ্টা করুন।</p>
              <button type="button" onClick={() => setSearch("")}
                className="mt-4 min-h-11 rounded-full border bg-card px-5 font-semibold shadow-xs">
                ফিল্টার রিসেট করুন
              </button>
            </>
          )}
        </div>
      )}
    </div>
  );

  return (
    <div className="min-w-0 space-y-4 pb-8">
      <header className="flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0">
          <h1 className="text-2xl font-bold">ইউটিলিটি বিল</h1>
          <p className="mt-0.5 text-sm text-muted-foreground">
            বিদ্যুৎ, গ্যাস, পানি, ইন্টারনেট ও কাস্টম স্প্লিট হিসাব
          </p>
          <div className="mt-2 flex flex-wrap gap-2">
            <span className="rounded-full bg-emerald-500/10 px-3 py-1 text-xs font-semibold text-emerald-700 dark:text-emerald-300">
              {formatMonthLabelBn(selectedMonth)}
            </span>
            <span className="rounded-full bg-muted px-3 py-1 text-xs font-semibold">
              {ROLE_LABEL[data.myRole] ?? data.myRole}
            </span>
            <span className="rounded-full bg-emerald-500/10 px-3 py-1 text-xs font-semibold text-emerald-700 dark:text-emerald-300 tabular-nums">
              পরিশোধিত {toBnDigits(paidCount)}/{toBnDigits(data.bills.length)}
            </span>
          </div>
        </div>
        {privileged && !locked && (
          <button type="button" onClick={openForm}
            className="flex min-h-11 items-center gap-1.5 rounded-full bg-emerald-600 px-4 font-semibold text-white shadow-xs lg:hidden">
            <Plus className="size-5" /> নতুন বিল
          </button>
        )}
      </header>

      {locked && (
        <div className="flex items-start gap-3 rounded-2xl border border-destructive/30 bg-destructive/10 p-4 text-destructive">
          <Lock aria-hidden className="mt-0.5 size-5 shrink-0" />
          <p className="text-sm font-medium">
            এই মাসের হিসাব লক করা আছে — বিল পরিবর্তন করা যাবে না।
          </p>
        </div>
      )}

      <div className="grid min-w-0 grid-cols-2 gap-3 lg:grid-cols-3">
        <div className="min-w-0 rounded-2xl border bg-card p-4 shadow-xs">
          <span className="flex size-10 items-center justify-center rounded-full bg-amber-500/10 text-amber-600 dark:text-amber-400">
            <Zap className="size-5" />
          </span>
          <p className="mt-2 text-xs font-medium text-muted-foreground">মোট ইউটিলিটি বিল</p>
          <p className="text-2xl font-bold tabular-nums sm:text-3xl">{formatBDT(data.utilityTotalPaisa)}</p>
          <p className="text-xs text-muted-foreground">{formatMonthLabelBn(selectedMonth)}</p>
        </div>
        <div className="min-w-0 rounded-2xl border bg-card p-4 shadow-xs">
          <span className="flex size-10 items-center justify-center rounded-full bg-sky-500/10 text-sky-600 dark:text-sky-400">
            <FileText className="size-5" />
          </span>
          <p className="mt-2 text-xs font-medium text-muted-foreground">মোট বিলের সংখ্যা</p>
          <p className="text-2xl font-bold tabular-nums sm:text-3xl">{toBnDigits(data.bills.length)}টি</p>
          <p className="text-xs text-muted-foreground">এই মাসের বিল</p>
        </div>
        <div className="col-span-2 min-w-0 rounded-2xl border bg-card p-4 shadow-xs lg:col-span-1">
          <span className="flex size-10 items-center justify-center rounded-full bg-emerald-500/10 text-emerald-600 dark:text-emerald-400">
            <Users className="size-5" />
          </span>
          <p className="mt-2 text-xs font-medium text-muted-foreground">সদস্যপ্রতি গড় বিল</p>
          <p className="text-2xl font-bold tabular-nums sm:text-3xl">{formatBDT(avgPerMember)}</p>
          <p className="text-xs text-muted-foreground tabular-nums">
            {toBnDigits(activeMembers.length)} জন সক্রিয় সদস্য
          </p>
        </div>
      </div>

      <div className="flex min-w-0 flex-col gap-4 lg:grid lg:grid-cols-[400px_1fr] lg:items-start lg:gap-6">
        {privileged && !locked && !formVisible && (
          <button type="button" onClick={openForm} aria-expanded={false}
            className="order-1 flex min-h-12 w-full items-center justify-between rounded-2xl border bg-card px-4 font-semibold shadow-xs lg:hidden">
            নতুন বিল যোগ করুন
            <ChevronDown className="size-5 text-muted-foreground" />
          </button>
        )}
        <div className="contents lg:block lg:min-w-0 lg:sticky lg:top-20">{formCard}</div>
        <div className="contents lg:block lg:min-w-0">{list}</div>
      </div>

      {confirm && (
        <ConfirmDialog
          title="বিল মুছে ফেলবেন?"
          body={`${confirm.name} · ${formatBDT(confirm.amountPaisa)} — এই কাজটি ফেরানো যাবে না।`}
          confirmLabel="মুছুন"
          busy={deleteBill.isPending}
          onCancel={() => setConfirm(null)}
          onConfirm={() => deleteBill.mutate(confirm.id)}
        />
      )}

      <ToastBanner toast={toast} />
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
  const [receiptImage, setReceiptImage] = useState<string | null>(
    editing?.receiptImage ?? null,
  );
  const [touched, setTouched] = useState<Record<string, boolean>>({});
  const [submitted, setSubmitted] = useState(false);

  const amountNum = Number(amount);
  const splitCount = customSplit ? splitIds.length : members.length;
  const perHeadPaisa = splitCount > 0 && Number.isFinite(amountNum) && amountNum > 0
    ? Math.round(takaToPaisa(amountNum) / splitCount)
    : 0;
  const errors = {
    name: name.trim().length < 2 ? "বিলের নাম কমপক্ষে ২ অক্ষরের হতে হবে" : "",
    amount: !(Number.isFinite(amountNum) && amountNum > 0)
      ? "টাকার পরিমাণ ০-এর বেশি হতে হবে" : "",
    split: customSplit && splitIds.length === 0
      ? "কমপক্ষে ১ জন সদস্য বেছে নিন" : "",
    date: !date ? "তারিখ বেছে নিন" : "",
  };
  const valid = !errors.name && !errors.amount && !errors.split && !errors.date;
  const show = (f: keyof typeof errors) =>
    (submitted || touched[f]) && errors[f] ? errors[f] : "";
  const blur = (f: string) => setTouched((t) => ({ ...t, [f]: true }));

  const toggleSplit = (id: string) =>
    setSplitIds((prev) => (prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]));

  return (
    <form noValidate className="min-w-0 overflow-hidden rounded-2xl border bg-card p-4 shadow-xs"
      onSubmit={(ev) => {
        ev.preventDefault();
        setSubmitted(true);
        if (!valid) return;
        onSave({
          date, name: name.trim(), amountTaka: amountNum,
          paidByMemberId: paidBy || null,
          splitAmongMemberIds: customSplit ? splitIds : [],
          receiptImage,
        });
        // No synchronous reset: parent resets via formResetKey on success only.
      }}>
      <h2 className="font-bold">{editing ? "বিল সম্পাদনা করুন" : "নতুন বিল যোগ করুন"}</h2>
      <div className="mt-3 grid min-w-0 gap-3 sm:grid-cols-2 lg:grid-cols-1 xl:grid-cols-2">
        <div className="min-w-0">
          <label htmlFor="bill-date" className="text-sm font-medium">তারিখ</label>
          <input id="bill-date" type="date" value={date}
            min={`${monthKey}-01`} max={lastDayOfMonth(monthKey)}
            aria-invalid={!!show("date")} aria-describedby={show("date") ? "bill-date-err" : undefined}
            onChange={(e) => setDate(e.target.value)} onBlur={() => blur("date")}
            className={inputCls} />
          {show("date") && <p id="bill-date-err" className={errCls}>{show("date")}</p>}
        </div>
        <div className="min-w-0">
          <label htmlFor="bill-name" className="text-sm font-medium">বিলের নাম</label>
          <input id="bill-name" value={name} placeholder="যেমন: ইন্টারনেট বিল"
            aria-invalid={!!show("name")} aria-describedby={show("name") ? "bill-name-err" : undefined}
            onChange={(e) => setName(e.target.value)} onBlur={() => blur("name")}
            className={inputCls} />
          {show("name") && <p id="bill-name-err" className={errCls}>{show("name")}</p>}
        </div>
        <div className="min-w-0 sm:col-span-2 lg:col-span-1 xl:col-span-2">
          <div className="flex w-full min-w-0 flex-wrap gap-2">
            {CHIPS.map((chip) => (
              <button key={chip} type="button" onClick={() => setName(chip)}
                aria-pressed={name === chip}
                className={cn(
                  "min-h-10 shrink-0 rounded-full border bg-background px-4 text-sm font-semibold shadow-xs",
                  name === chip && "border-emerald-600 bg-emerald-600 text-white",
                )}>
                {chip}
              </button>
            ))}
          </div>
        </div>
        <div className="min-w-0">
          <label htmlFor="bill-amount" className="text-sm font-medium">টাকা (৳)</label>
          <input id="bill-amount" type="number" inputMode="decimal" min="0" step="0.01"
            value={amount} placeholder="যেমন: ১২০০"
            aria-invalid={!!show("amount")} aria-describedby={show("amount") ? "bill-amount-err" : undefined}
            onChange={(e) => setAmount(e.target.value)} onBlur={() => blur("amount")}
            className={cn(inputCls, "tabular-nums")} />
          {show("amount") && <p id="bill-amount-err" className={errCls}>{show("amount")}</p>}
        </div>
        <div className="min-w-0">
          <label htmlFor="bill-paidby" className="text-sm font-medium">কে পরিশোধ করেছেন</label>
          <select id="bill-paidby" value={paidBy}
            onChange={(e) => setPaidBy(e.target.value)}
            className={inputCls}>
            <option value="">মেস ফান্ড</option>
            {members.map((m) => (
              <option key={m.id} value={m.id}>{m.displayName}</option>
            ))}
          </select>
        </div>
        <div className="min-w-0 sm:col-span-2 lg:col-span-1 xl:col-span-2">
          <span id="bill-split-label" className="text-sm font-medium">কার মধ্যে ভাগ হবে</span>
          <div role="radiogroup" aria-labelledby="bill-split-label"
            className="mt-1.5 grid w-full min-w-0 grid-cols-2 gap-1 rounded-xl bg-muted/70 p-1">
            {([
              [false, "সব সদস্য"],
              [true, "নির্দিষ্ট সদস্য বেছে নিন"],
            ] as const).map(([v, label]) => (
              <button key={label} type="button" role="radio" aria-checked={customSplit === v}
                onClick={() => setCustomSplit(v)}
                className={cn(
                  "min-h-10 min-w-0 rounded-lg px-2 text-xs font-semibold text-foreground hover:bg-card/80 sm:text-sm",
                  customSplit === v && "bg-emerald-600 text-white shadow-xs hover:bg-emerald-600",
                )}>
                {label}
              </button>
            ))}
          </div>
          {customSplit && (
            <div className="mt-3 min-w-0">
              <div className="flex flex-wrap gap-2">
                <button type="button" onClick={() => setSplitIds(members.map((m) => m.id))}
                  className="min-h-10 rounded-full border bg-background px-4 text-sm font-semibold shadow-xs">
                  সবাই বাছুন
                </button>
                <button type="button" onClick={() => setSplitIds([])}
                  className="min-h-10 rounded-full border bg-background px-4 text-sm font-semibold shadow-xs">
                  সব মুছুন
                </button>
              </div>
              <div className="mt-2 grid min-w-0 gap-2 sm:grid-cols-2">
                {members.map((m) => {
                  const selected = splitIds.includes(m.id);
                  return (
                    <button key={m.id} type="button" aria-pressed={selected}
                      onClick={() => toggleSplit(m.id)}
                      className={cn(
                        "flex min-h-11 min-w-0 items-center gap-2 rounded-xl border bg-background px-3 text-left text-sm font-medium shadow-xs",
                        selected && "border-emerald-600 bg-emerald-500/10 text-emerald-700 dark:text-emerald-300",
                      )}>
                      <span aria-hidden className={cn(
                        "flex size-5 shrink-0 items-center justify-center rounded-md border",
                        selected && "border-emerald-600 bg-emerald-600 text-white",
                      )}>
                        {selected && <Check className="size-3.5" />}
                      </span>
                      <span className="min-w-0 truncate">{m.displayName}</span>
                    </button>
                  );
                })}
              </div>
              {show("split") && <p className={errCls}>{show("split")}</p>}
            </div>
          )}
          {perHeadPaisa > 0 && (
            <p className="mt-3 inline-flex rounded-full bg-emerald-500/10 px-3.5 py-2 text-sm font-semibold tabular-nums text-emerald-700 dark:text-emerald-300">
              প্রতি সদস্য ≈ {formatBDT(perHeadPaisa)}
              <span className="ml-1 font-medium text-muted-foreground">
                ({toBnDigits(splitCount)} জন)
              </span>
            </p>
          )}
        </div>
      </div>
      <div className="mt-3 min-w-0">
        <ReceiptPicker value={receiptImage} onChange={setReceiptImage} disabled={saving} />
      </div>
      <div className="mt-4 flex gap-2">
        <button type="submit" disabled={saving}
          className="min-h-11 min-w-0 flex-1 rounded-full bg-emerald-600 px-4 font-semibold text-white disabled:opacity-50">
          {saving ? "সংরক্ষণ হচ্ছে…" : editing ? "পরিবর্তন সংরক্ষণ করুন" : "বিল সংরক্ষণ করুন"}
        </button>
        {editing && (
          <button type="button" onClick={onCancel}
            className="min-h-11 rounded-full border px-4 font-semibold hover:bg-accent">
            বাতিল
          </button>
        )}
      </div>
    </form>
  );
}
