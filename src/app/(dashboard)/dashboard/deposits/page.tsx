"use client";

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useMemo, useRef, useState } from "react";
import {
  AlertCircle, Check, CheckCircle2, ChevronDown, Clock, Copy, Lock,
  Plus, Search, Users, Wallet, X,
} from "lucide-react";
import { useMess } from "@/components/providers/MessProvider";
import { DepositsSkeleton } from "@/components/ui/Skeleton";
import { formatMonthLabelBn, lastDayOfMonth, toBnDigits } from "@/lib/date";
import { formatBDT, paisaToTaka } from "@/lib/money";
import { cn } from "@/lib/utils";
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
type Toast = { message: string; tone: "success" | "error" };
type StatusFilter = "all" | DepositRow["status"];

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

const METHOD_LABEL: Record<Method, string> = {
  bKash: "bKash", Nagad: "Nagad", Rocket: "Rocket", cash: "নগদ", bank: "ব্যাংক",
};
const METHOD_RING: Record<Method, string> = {
  bKash: "border-pink-500 bg-pink-500/10 text-pink-700 dark:text-pink-300",
  Nagad: "border-orange-500 bg-orange-500/10 text-orange-700 dark:text-orange-300",
  Rocket: "border-violet-500 bg-violet-500/10 text-violet-700 dark:text-violet-300",
  cash: "border-emerald-500 bg-emerald-500/10 text-emerald-700 dark:text-emerald-300",
  bank: "border-sky-500 bg-sky-500/10 text-sky-700 dark:text-sky-300",
};
const statusLabel = (s: DepositRow["status"]) =>
  s === "verified" ? "ভেরিফায়েড" : s === "pending" ? "পেন্ডিং" : "বাতিল";
const ROLE_LABEL: Record<string, string> = {
  manager: "ম্যানেজার", co_manager: "কো-ম্যানেজার", member: "সদস্য",
};
const bnDate = (iso: string) => toBnDigits(iso);

function Avatar({ name }: { name: string }) {
  return (
    <span aria-hidden className="flex size-10 shrink-0 items-center justify-center rounded-full bg-emerald-500/10 text-sm font-bold text-emerald-700 dark:text-emerald-300">
      {name.trim().slice(0, 1).toUpperCase() || "স"}
    </span>
  );
}

function MethodBadge({ method }: { method: Method }) {
  return (
    <span className={cn("rounded-full border px-2.5 py-1 text-xs font-semibold", METHOD_RING[method])}>
      {METHOD_LABEL[method]}
    </span>
  );
}

function StatusBadge({ status }: { status: DepositRow["status"] }) {
  return (
    <span className={cn(
      "rounded-full border px-2.5 py-1 text-xs font-semibold",
      status === "verified" && "border-emerald-500 bg-emerald-500/10 text-emerald-700 dark:text-emerald-300",
      status === "pending" && "border-amber-500 bg-amber-500/10 text-amber-700 dark:text-amber-300",
      status === "rejected" && "border-destructive/50 bg-destructive/10 text-destructive",
    )}>
      {statusLabel(status)}
    </span>
  );
}

function TrxPill({ trxId }: { trxId: string }) {
  const [copied, setCopied] = useState(false);
  if (!trxId) return null;
  return (
    <span className="inline-flex items-center gap-1 rounded-full bg-muted py-0.5 pl-2.5 pr-0.5 font-mono text-xs">
      {trxId}
      <button type="button" aria-label="TrxID কপি করুন"
        className="flex min-h-9 min-w-9 items-center justify-center rounded-full hover:bg-accent"
        onClick={async () => {
          try { await navigator.clipboard.writeText(trxId); } catch { /* ignore */ }
          setCopied(true);
          setTimeout(() => setCopied(false), 1600);
        }}>
        {copied ? <Check className="size-4 text-emerald-600" /> : <Copy className="size-4" />}
      </button>
      {copied && <span className="pr-2 font-sans text-xs font-medium text-emerald-700 dark:text-emerald-300">কপি হয়েছে</span>}
    </span>
  );
}

function ConfirmDialog({ title, body, confirmLabel, busy, onCancel, onConfirm }: {
  title: string; body: string; confirmLabel: string; busy: boolean;
  onCancel: () => void; onConfirm: () => void;
}) {
  return (
    <div className="fixed inset-0 z-50 flex items-end justify-center bg-black/40 backdrop-blur-sm sm:items-center" onClick={onCancel}>
      <div role="alertdialog" aria-modal="true" aria-label={title}
        className="w-full max-w-sm rounded-t-3xl bg-card p-5 pb-[calc(1.25rem+env(safe-area-inset-bottom))] shadow-xl sm:rounded-3xl sm:pb-5"
        onClick={(e) => e.stopPropagation()}>
        <h2 className="text-lg font-bold">{title}</h2>
        <p className="mt-2 text-sm text-muted-foreground">{body}</p>
        <div className="mt-5 grid grid-cols-2 gap-2">
          <button type="button" onClick={onCancel}
            className="min-h-11 rounded-full border font-semibold hover:bg-accent">ফিরে যান</button>
          <button type="button" onClick={onConfirm} disabled={busy}
            className="min-h-11 rounded-full bg-destructive font-semibold text-white disabled:opacity-50">
            {confirmLabel}
          </button>
        </div>
      </div>
    </div>
  );
}

export default function DepositsPage() {
  const { activeMessId, selectedMonth } = useMess();
  const queryClient = useQueryClient();
  const [toast, setToast] = useState<Toast | null>(null);
  const toastTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const [editing, setEditing] = useState<DepositRow | null>(null);
  const [formExpanded, setFormExpanded] = useState(false);
  const [formResetKey, setFormResetKey] = useState(0);
  const [search, setSearch] = useState("");
  const [filter, setFilter] = useState<StatusFilter>("all");
  const [confirm, setConfirm] = useState<
    { type: "reject" | "delete"; deposit: DepositRow } | null
  >(null);
  const formRef = useRef<HTMLDivElement>(null);

  const base = `/api/messes/${activeMessId}/months/${selectedMonth}`;
  const { data, isLoading } = useQuery({
    queryKey: ["deposits", activeMessId, selectedMonth],
    enabled: !!activeMessId,
    queryFn: () => api<DepositsResponse>(`${base}/deposits`),
  });

  const showToast = (message: string, tone: Toast["tone"] = "success") => {
    if (toastTimer.current) clearTimeout(toastTimer.current);
    setToast({ message, tone });
    toastTimer.current = setTimeout(() => setToast(null), 3200);
  };
  const invalidate = () => {
    void queryClient.invalidateQueries({ queryKey: ["deposits"] });
    void queryClient.invalidateQueries({ queryKey: ["summary"] });
  };
  const scrollToForm = () =>
    requestAnimationFrame(() =>
      formRef.current?.scrollIntoView({ behavior: "smooth", block: "start" }));

  const saveDeposit = useMutation({
    mutationFn: (vars: { id?: string; body: Record<string, unknown> }) =>
      api(vars.id ? `${base}/deposits/${vars.id}` : `${base}/deposits`, {
        method: vars.id ? "PATCH" : "POST",
        body: JSON.stringify(vars.body),
      }),
    onSuccess: (_d, vars) => {
      invalidate();
      setEditing(null);
      // Reset ONLY after a successful create — errors preserve all inputs.
      if (!vars.id) setFormResetKey((k) => k + 1);
      showToast(vars.id ? "জমা হালনাগাদ হয়েছে" : "জমা সংরক্ষণ হয়েছে");
    },
    onError: (e: Error) => showToast(e.message, "error"),
  });
  const actDeposit = useMutation({
    mutationFn: (vars: { id: string; action: "verify" | "reject" }) =>
      api(`${base}/deposits/${vars.id}`, {
        method: "PATCH",
        body: JSON.stringify({ action: vars.action }),
      }),
    onSuccess: (_d, vars) => {
      invalidate(); setConfirm(null);
      showToast(vars.action === "verify" ? "জমা যাচাই সম্পন্ন হয়েছে" : "জমা বাতিল করা হয়েছে");
    },
    onError: (e: Error) => showToast(e.message, "error"),
  });
  const deleteDeposit = useMutation({
    mutationFn: (id: string) => api(`${base}/deposits/${id}`, { method: "DELETE" }),
    onSuccess: () => { invalidate(); setConfirm(null); showToast("জমা মুছে ফেলা হয়েছে"); },
    onError: (e: Error) => showToast(e.message, "error"),
  });

  const memberName = useMemo(() => {
    const map = new Map((data?.members ?? []).map((m) => [m.id, m.displayName]));
    return (id: string) => map.get(id) ?? "সদস্য";
  }, [data]);

  if (!activeMessId) return <p>আগে একটি মেস বেছে নিন।</p>;
  if (isLoading || !data) return <DepositsSkeleton />;

  const privileged = data.myRole === "manager" || data.myRole === "co_manager";
  const locked = data.monthStatus === "locked";
  const activeMembers = data.members.filter((m) => m.status === "active");
  const pending = data.deposits.filter((d) => d.status === "pending");
  const verified = data.deposits.filter((d) => d.status === "verified");
  const myVerifiedPaisa = verified
    .filter((d) => d.memberId === data.myMembershipId)
    .reduce((s, d) => s + d.amountPaisa, 0);
  const myPendingCount = pending.filter((d) => d.memberId === data.myMembershipId).length;
  const uniqueDepositorCount = new Set(verified.map((d) => d.memberId)).size;
  const formVisible = formExpanded || editing !== null || data.deposits.length === 0;

  const counts: Record<StatusFilter, number> = {
    all: data.deposits.length,
    verified: verified.length,
    pending: pending.length,
    rejected: data.deposits.filter((d) => d.status === "rejected").length,
  };
  const q = search.trim().toLowerCase();
  const filtered = data.deposits.filter((d) =>
    (filter === "all" || d.status === filter) &&
    (!q || memberName(d.memberId).toLowerCase().includes(q) ||
      d.trxId.toLowerCase().includes(q)));
  const grouped = new Map<string, DepositRow[]>();
  for (const d of filtered) {
    const arr = grouped.get(d.date) ?? [];
    arr.push(d);
    grouped.set(d.date, arr);
  }

  const openForm = () => { setFormExpanded(true); scrollToForm(); };
  const startEdit = (d: DepositRow) => { setEditing(d); setFormExpanded(true); scrollToForm(); };

  const pendingQueue = privileged && !locked && pending.length > 0 && (
    <section aria-label="যাচাইয়ের অপেক্ষায়" className="order-1 space-y-3 lg:order-none">
      <h2 className="font-bold">যাচাইয়ের অপেক্ষায় ({toBnDigits(pending.length)})</h2>
      {pending.map((d) => (
        <article key={d.id} className="rounded-2xl border bg-card p-4 shadow-xs">
          <div className="flex items-start gap-3">
            <Avatar name={memberName(d.memberId)} />
            <div className="min-w-0 flex-1">
              <p className="truncate font-semibold">{memberName(d.memberId)}</p>
              <p className="text-xs text-muted-foreground">{bnDate(d.date)}</p>
            </div>
            <p className="shrink-0 text-lg font-bold tabular-nums">{formatBDT(d.amountPaisa)}</p>
          </div>
          <div className="mt-3 flex flex-wrap items-center gap-2">
            <MethodBadge method={d.method} />
            <TrxPill trxId={d.trxId} />
          </div>
          <div className="mt-3 grid grid-cols-2 gap-2">
            <button type="button" disabled={actDeposit.isPending}
              onClick={() => actDeposit.mutate({ id: d.id, action: "verify" })}
              className="min-h-11 rounded-full bg-emerald-600 font-semibold text-white disabled:opacity-50">
              যাচাই করুন
            </button>
            <button type="button" disabled={actDeposit.isPending}
              onClick={() => setConfirm({ type: "reject", deposit: d })}
              className="min-h-11 rounded-full border border-destructive/50 font-semibold text-destructive disabled:opacity-50">
              বাতিল করুন
            </button>
          </div>
        </article>
      ))}
    </section>
  );

  const formCard = !locked && (
    <div ref={formRef} className={cn("order-2 scroll-mt-20 lg:order-none", !formVisible && "hidden lg:block")}>
      <DepositForm
        key={editing?.id ?? `new-${selectedMonth}-${data.myRole}-${formResetKey}`}
        monthKey={selectedMonth}
        members={activeMembers}
        privileged={privileged}
        editing={editing}
        saving={saveDeposit.isPending}
        onCancel={() => setEditing(null)}
        onSave={(body) => saveDeposit.mutate({ id: editing?.id, body })}
      />
    </div>
  );

  const ledger = (
    <section aria-label="জমার লেজার" className="order-3 space-y-3 lg:order-none">
      <div className="flex flex-col gap-2">
        <div className="relative">
          <Search aria-hidden className="absolute left-3.5 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" />
          <input value={search} onChange={(e) => setSearch(e.target.value)}
            placeholder="সদস্য বা TrxID খুঁজুন…" aria-label="সদস্য বা TrxID খুঁজুন"
            className="min-h-11 w-full rounded-full border bg-card pl-10 pr-11 shadow-xs outline-none focus:border-emerald-500" />
          {search && (
            <button type="button" aria-label="খোঁজা মুছুন" onClick={() => setSearch("")}
              className="absolute right-1 top-1/2 flex min-h-10 min-w-10 -translate-y-1/2 items-center justify-center rounded-full hover:bg-accent">
              <X className="size-4" />
            </button>
          )}
        </div>
        <div className="no-scrollbar -mx-1 flex gap-2 overflow-x-auto px-1 pb-1" role="tablist" aria-label="অবস্থা অনুযায়ী ছাঁকুন">
          {([
            ["all", "সব"], ["verified", "ভেরিফায়েড"],
            ["pending", "পেন্ডিং"], ["rejected", "বাতিল"],
          ] as [StatusFilter, string][]).map(([value, label]) => (
            <button key={value} type="button" role="tab" aria-selected={filter === value}
              onClick={() => setFilter(value)}
              className={cn(
                "min-h-10 shrink-0 rounded-full border bg-card px-4 text-sm font-semibold shadow-xs",
                filter === value && "border-emerald-600 bg-emerald-600 text-white",
              )}>
              {label} ({toBnDigits(counts[value])})
            </button>
          ))}
        </div>
      </div>

      {[...grouped.entries()].map(([date, rows]) => (
        <div key={date} className="space-y-2">
          <div className="flex items-center justify-between gap-2 px-1">
            <h3 className="text-sm font-semibold">{bnDate(date)}</h3>
            <p className="text-xs text-muted-foreground tabular-nums">
              চলমান ভেরিফায়েড মোট: {formatBDT(rows[rows.length - 1]?.runningTotalPaisa ?? 0)}
            </p>
          </div>
          {rows.map((d) => (
            <article key={d.id} className="rounded-2xl border bg-card p-4 shadow-xs">
              <div className="flex items-start gap-3">
                <Avatar name={memberName(d.memberId)} />
                <div className="min-w-0 flex-1">
                  <p className="truncate font-semibold">{memberName(d.memberId)}</p>
                  <p className="text-xs text-muted-foreground">{bnDate(d.date)}</p>
                </div>
                <p className="shrink-0 text-lg font-bold tabular-nums">{formatBDT(d.amountPaisa)}</p>
              </div>
              <div className="mt-3 flex flex-wrap items-center gap-2">
                <StatusBadge status={d.status} />
                <MethodBadge method={d.method} />
                <TrxPill trxId={d.trxId} />
              </div>
              {privileged && !locked && (
                <div className="mt-3 flex gap-2">
                  <button type="button" onClick={() => startEdit(d)}
                    className="min-h-10 rounded-full border px-4 text-sm font-semibold hover:bg-accent">
                    সম্পাদনা
                  </button>
                  <button type="button" onClick={() => setConfirm({ type: "delete", deposit: d })}
                    className="min-h-10 rounded-full border border-destructive/50 px-4 text-sm font-semibold text-destructive hover:bg-destructive/10">
                    মুছুন
                  </button>
                </div>
              )}
            </article>
          ))}
        </div>
      ))}

      {filtered.length === 0 && (
        <div className="rounded-2xl border border-dashed bg-card/50 p-8 text-center">
          <span className="mx-auto flex size-14 items-center justify-center rounded-full bg-emerald-500/10 text-emerald-600 dark:text-emerald-400">
            <Wallet className="size-7" />
          </span>
          {data.deposits.length === 0 ? (
            <>
              <p className="mt-3 font-semibold">এই মাসে এখনো কোনো জমা নেই</p>
              <p className="mt-1 text-sm text-muted-foreground">প্রথম জমাটি যোগ করলেই এখানে লেজার দেখা যাবে।</p>
              {!locked && (
                <button type="button" onClick={openForm}
                  className="mt-4 min-h-11 rounded-full bg-emerald-600 px-5 font-semibold text-white">
                  প্রথম জমা যোগ করুন
                </button>
              )}
            </>
          ) : (
            <>
              <p className="mt-3 font-semibold">খোঁজা বা ছাঁকনিতে কিছু মেলেনি</p>
              <p className="mt-1 text-sm text-muted-foreground">অন্য নাম বা TrxID দিয়ে চেষ্টা করুন।</p>
              <button type="button" onClick={() => { setSearch(""); setFilter("all"); }}
                className="mt-4 min-h-11 rounded-full border bg-card px-5 font-semibold shadow-xs">
                ফিল্টার রিসেট করুন
              </button>
            </>
          )}
        </div>
      )}
    </section>
  );

  return (
    <div className="space-y-4 pb-24">
      <header className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold">জমা</h1>
          <p className="mt-0.5 text-sm text-muted-foreground">
            সদস্যদের জমা, bKash/Nagad যাচাই ও মাসিক লেজার
          </p>
          <div className="mt-2 flex flex-wrap gap-2">
            <span className="rounded-full bg-emerald-500/10 px-3 py-1 text-xs font-semibold text-emerald-700 dark:text-emerald-300">
              {formatMonthLabelBn(selectedMonth)}
            </span>
            <span className="rounded-full bg-muted px-3 py-1 text-xs font-semibold">
              {ROLE_LABEL[data.myRole] ?? data.myRole}
            </span>
          </div>
        </div>
        {!locked && (
          <button type="button" onClick={openForm}
            className="flex min-h-11 items-center gap-1.5 rounded-full bg-emerald-600 px-4 font-semibold text-white shadow-xs lg:hidden">
            <Plus className="size-5" /> {privileged ? "নতুন জমা" : "জমা সাবমিট"}
          </button>
        )}
      </header>

      {locked && (
        <div className="flex items-start gap-3 rounded-2xl border border-destructive/30 bg-destructive/10 p-4 text-destructive">
          <Lock aria-hidden className="mt-0.5 size-5 shrink-0" />
          <p className="text-sm font-medium">
            এই মাসের হিসাব লক করা আছে — জমা যোগ, সম্পাদনা বা মুছা যাবে না।
          </p>
        </div>
      )}

      <div className="grid grid-cols-2 gap-3 lg:grid-cols-3">
        <div className="rounded-2xl border bg-card p-4 shadow-xs">
          <span className="flex size-10 items-center justify-center rounded-full bg-emerald-500/10 text-emerald-600 dark:text-emerald-400">
            <CheckCircle2 className="size-5" />
          </span>
          <p className="mt-2 text-xs font-medium text-muted-foreground">ভেরিফায়েড জমা</p>
          <p className="text-2xl font-bold tabular-nums sm:text-3xl">{formatBDT(data.verifiedTotalPaisa)}</p>
          <p className="text-xs text-muted-foreground">{toBnDigits(verified.length)}টি জমা</p>
        </div>
        <div className="rounded-2xl border bg-card p-4 shadow-xs">
          <span className={cn("flex size-10 items-center justify-center rounded-full",
            pending.length > 0
              ? "bg-amber-500/10 text-amber-600 dark:text-amber-400"
              : "bg-muted text-muted-foreground")}>
            <Clock className="size-5" />
          </span>
          <p className="mt-2 text-xs font-medium text-muted-foreground">যাচাইয়ের অপেক্ষায়</p>
          <p className="text-2xl font-bold tabular-nums sm:text-3xl">{formatBDT(data.pendingTotalPaisa)}</p>
          <p className="text-xs text-muted-foreground">{toBnDigits(pending.length)}টি অপেক্ষমাণ</p>
        </div>
        <div className="col-span-2 rounded-2xl border bg-card p-4 shadow-xs lg:col-span-1">
          <span className="flex size-10 items-center justify-center rounded-full bg-sky-500/10 text-sky-600 dark:text-sky-400">
            {privileged ? <Users className="size-5" /> : <Wallet className="size-5" />}
          </span>
          {privileged ? (
            <>
              <p className="mt-2 text-xs font-medium text-muted-foreground">জমা দিয়েছেন</p>
              <p className="text-2xl font-bold tabular-nums sm:text-3xl">
                {toBnDigits(uniqueDepositorCount)} / {toBnDigits(activeMembers.length)} জন
              </p>
              <p className="text-xs text-muted-foreground">সক্রিয় সদস্য</p>
            </>
          ) : (
            <>
              <p className="mt-2 text-xs font-medium text-muted-foreground">আমার মোট জমা</p>
              <p className="text-2xl font-bold tabular-nums sm:text-3xl">{formatBDT(myVerifiedPaisa)}</p>
              <p className="text-xs text-muted-foreground">
                {myPendingCount > 0
                  ? `${toBnDigits(myPendingCount)}টি যাচাইয়ের অপেক্ষায়`
                  : "ভেরিফায়েড জমা"}
              </p>
            </>
          )}
        </div>
      </div>

      {/* One form instance: mobile order pending > form > ledger via
          flex order + `contents`; desktop sticky form left, ledger right. */}
      <div className="flex flex-col gap-4 lg:grid lg:grid-cols-[400px_1fr] lg:items-start lg:gap-6">
        {!locked && !formVisible && (
          <button type="button" onClick={openForm} aria-expanded={false}
            className="order-2 flex min-h-12 w-full items-center justify-between rounded-2xl border bg-card px-4 font-semibold shadow-xs lg:hidden">
            {privileged ? "নতুন জমা যোগ করুন" : "আমার জমা সাবমিট করুন"}
            <ChevronDown className="size-5 text-muted-foreground" />
          </button>
        )}
        <div className="contents lg:block lg:sticky lg:top-20">{formCard}</div>
        <div className="contents lg:block lg:space-y-4">
          {pendingQueue}
          {ledger}
        </div>
      </div>

      {confirm && (
        <ConfirmDialog
          title={confirm.type === "reject" ? "জমা বাতিল করবেন?" : "জমা মুছে ফেলবেন?"}
          body={`${memberName(confirm.deposit.memberId)} · ${formatBDT(confirm.deposit.amountPaisa)}${confirm.deposit.trxId ? ` · TrxID ${confirm.deposit.trxId}` : ""} — এই কাজটি ফেরানো যাবে না।`}
          confirmLabel={confirm.type === "reject" ? "বাতিল করুন" : "মুছুন"}
          busy={actDeposit.isPending || deleteDeposit.isPending}
          onCancel={() => setConfirm(null)}
          onConfirm={() =>
            confirm.type === "reject"
              ? actDeposit.mutate({ id: confirm.deposit.id, action: "reject" })
              : deleteDeposit.mutate(confirm.deposit.id)}
        />
      )}

      {toast && (
        <div role="status" aria-live="polite"
          className={cn(
            "fixed bottom-20 left-1/2 z-50 flex -translate-x-1/2 items-center gap-2 rounded-full px-4 py-2.5 text-sm font-medium text-white shadow-lg md:bottom-6",
            toast.tone === "success" ? "bg-emerald-700" : "bg-destructive",
          )}>
          {toast.tone === "success"
            ? <CheckCircle2 aria-hidden className="size-4 shrink-0" />
            : <AlertCircle aria-hidden className="size-4 shrink-0" />}
          {toast.message}
        </div>
      )}
    </div>
  );
}

const PRESETS = [500, 1000, 2000, 3000, 5000];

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
  const [touched, setTouched] = useState<Record<string, boolean>>({});
  const [submitted, setSubmitted] = useState(false);

  const amountNum = Number(amount);
  const trxRequired = !privileged && method !== "cash";
  const errors = {
    amount: !(Number.isFinite(amountNum) && amountNum > 0)
      ? "টাকার পরিমাণ ০-এর বেশি হতে হবে" : "",
    member: privileged && !memberId ? "একজন সদস্য বেছে নিন" : "",
    trx: trxRequired && trxId.trim().length < 4
      ? "কমপক্ষে ৪ অক্ষরের TrxID লিখুন" : "",
    date: !date ? "তারিখ বেছে নিন" : "",
  };
  const valid = !errors.amount && !errors.member && !errors.trx && !errors.date;
  const show = (field: keyof typeof errors) =>
    (submitted || touched[field]) && errors[field] ? errors[field] : "";
  const blur = (field: string) => setTouched((t) => ({ ...t, [field]: true }));
  const inputCls = "mt-1 min-h-11 w-full rounded-xl border bg-background px-3 shadow-xs outline-none focus:border-emerald-500";
  const errCls = "mt-1 text-xs font-medium text-destructive";

  return (
    <form noValidate className="rounded-2xl border bg-card p-4 shadow-xs"
      onSubmit={(ev) => {
        ev.preventDefault();
        setSubmitted(true);
        if (!valid) return;
        onSave(
          privileged
            ? { date, memberId, amountTaka: amountNum, method, trxId: trxId.trim() }
            : { date, amountTaka: amountNum, method, trxId: trxId.trim() },
        );
        // No synchronous reset: parent resets via formResetKey on success only.
      }}>
      <h2 className="font-bold">
        {editing ? "জমা সম্পাদনা করুন" : privileged ? "নতুন জমা যোগ করুন" : "আমার জমা সাবমিট করুন"}
      </h2>
      {!privileged && (
        <p className="mt-1 text-sm text-muted-foreground">
          জমা সাবমিটের পর ম্যানেজার যাচাই করলেই টাকাটি আপনার ব্যালেন্সে যোগ হবে।
        </p>
      )}
      <div className="mt-3 grid gap-3 sm:grid-cols-2 lg:grid-cols-1 xl:grid-cols-2">
        <div>
          <label htmlFor="dep-date" className="text-sm font-medium">তারিখ</label>
          <input id="dep-date" type="date" value={date}
            min={`${monthKey}-01`} max={lastDayOfMonth(monthKey)}
            aria-invalid={!!show("date")} aria-describedby={show("date") ? "dep-date-err" : undefined}
            onChange={(e) => setDate(e.target.value)} onBlur={() => blur("date")}
            className={inputCls} />
          {show("date") && <p id="dep-date-err" className={errCls}>{show("date")}</p>}
        </div>
        {privileged && (
          <div>
            <label htmlFor="dep-member" className="text-sm font-medium">সদস্য</label>
            <select id="dep-member" value={memberId}
              aria-invalid={!!show("member")} aria-describedby={show("member") ? "dep-member-err" : undefined}
              onChange={(e) => setMemberId(e.target.value)} onBlur={() => blur("member")}
              className={inputCls}>
              <option value="">বেছে নিন</option>
              {members.map((m) => (
                <option key={m.id} value={m.id}>{m.displayName}</option>
              ))}
            </select>
            {show("member") && <p id="dep-member-err" className={errCls}>{show("member")}</p>}
          </div>
        )}
        <div className="sm:col-span-2 lg:col-span-1 xl:col-span-2">
          <label htmlFor="dep-amount" className="text-sm font-medium">টাকা (৳)</label>
          <input id="dep-amount" type="number" inputMode="decimal" min="0" step="0.01"
            value={amount} placeholder="যেমন: ২০০০"
            aria-invalid={!!show("amount")} aria-describedby={show("amount") ? "dep-amount-err" : undefined}
            onChange={(e) => setAmount(e.target.value)} onBlur={() => blur("amount")}
            className={cn(inputCls, "tabular-nums")} />
          {show("amount") && <p id="dep-amount-err" className={errCls}>{show("amount")}</p>}
          <div className="no-scrollbar -mx-1 mt-2 flex gap-2 overflow-x-auto px-1 pb-1">
            {PRESETS.map((v) => (
              <button key={v} type="button" onClick={() => setAmount(String(v))}
                className={cn(
                  "min-h-10 shrink-0 rounded-full border bg-background px-3.5 text-sm font-semibold tabular-nums shadow-xs",
                  amountNum === v && "border-emerald-600 bg-emerald-500/10 text-emerald-700 dark:text-emerald-300",
                )}>
                ৳{toBnDigits(v.toLocaleString("en-IN"))}
              </button>
            ))}
          </div>
        </div>
        <div className="sm:col-span-2 lg:col-span-1 xl:col-span-2">
          <span id="dep-method-label" className="text-sm font-medium">মাধ্যম</span>
          <div role="radiogroup" aria-labelledby="dep-method-label"
            className="no-scrollbar -mx-1 mt-1.5 flex gap-2 overflow-x-auto px-1 pb-1">
            {(Object.keys(METHOD_LABEL) as Method[]).map((m) => (
              <button key={m} type="button" role="radio" aria-checked={method === m}
                onClick={() => setMethod(m)}
                className={cn(
                  "min-h-10 shrink-0 rounded-full border bg-background px-4 text-sm font-semibold shadow-xs",
                  method === m && cn("ring-2 ring-offset-1 ring-offset-card", METHOD_RING[m]),
                )}>
                {METHOD_LABEL[m]}
              </button>
            ))}
          </div>
        </div>
        <div className="sm:col-span-2 lg:col-span-1 xl:col-span-2">
          <label htmlFor="dep-trx" className={cn("text-sm font-medium", trxRequired && "text-emerald-700 dark:text-emerald-300")}>
            TrxID{trxRequired ? " (অবশ্যই, কমপক্ষে ৪ অক্ষর)" : " (ঐচ্ছিক)"}
          </label>
          <input id="dep-trx" value={trxId} placeholder="যেমন: 9HX7K2LMNP"
            aria-invalid={!!show("trx")} aria-describedby={show("trx") ? "dep-trx-err" : undefined}
            onChange={(e) => setTrxId(e.target.value)} onBlur={() => blur("trx")}
            className={cn(inputCls, "font-mono")} />
          {show("trx") && <p id="dep-trx-err" className={errCls}>{show("trx")}</p>}
        </div>
      </div>
      <div className="mt-4 flex gap-2">
        <button type="submit" disabled={saving}
          className="min-h-11 flex-1 rounded-full bg-emerald-600 px-4 font-semibold text-white disabled:opacity-50">
          {saving ? "সংরক্ষণ হচ্ছে…" : editing ? "পরিবর্তন সংরক্ষণ করুন" : privileged ? "জমা যোগ করুন" : "জমা সাবমিট করুন"}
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
