"use client";

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import Link from "next/link";
import { useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import {
  Check, Crown, Link2, MessageCircle, Pencil, Plus, RefreshCw,
  Search, Undo2, UserCheck, UserMinus, Users, X,
} from "lucide-react";
import { useMess } from "@/components/providers/MessProvider";
import { keepPreviousMonthOnly } from "@/lib/perf";
import { ConfirmDialog, ToastBanner, useToast } from "@/components/ui/Feedback";
import { PageHeader, StatStrip } from "@/components/ui/Primitives";
import { MembersSkeleton } from "@/components/ui/Skeleton";
import { toBnDigits } from "@/lib/date";
import type { PublicMembership } from "@/lib/mess-types";
import { cn } from "@/lib/utils";

const ROLE_LABEL: Record<string, string> = {
  manager: "ম্যানেজার", co_manager: "কো-ম্যানেজার", member: "সদস্য",
};

interface MembersResponse { members: PublicMembership[]; messInviteCode: string | null }

async function api<T>(url: string, init?: RequestInit): Promise<T> {
  const res = await fetch(url, {
    credentials: "same-origin", cache: "no-store",
    headers: { "Content-Type": "application/json" },
    ...init,
  });
  const data = (await res.json().catch(() => ({}))) as T & {
    error?: { code?: string; message?: string };
  };
  if (!res.ok) {
    const err = new Error(data.error?.message ?? "কিছু একটা ভুল হয়েছে") as Error & { code?: string };
    err.code = data.error?.code;
    throw err;
  }
  return data;
}

const inputCls =
  "mt-1 block min-h-11 w-full min-w-0 max-w-full rounded-xl border bg-background px-3 text-sm";
const actionCls =
  "inline-flex min-h-11 min-w-0 items-center justify-center gap-1.5 whitespace-nowrap rounded-xl border bg-background px-3 text-xs font-semibold transition-transform duration-100 hover:bg-accent active:scale-[0.97]";

function RoleSegmented({ value, onChange, idPrefix }: {
  value: "member" | "co_manager";
  onChange: (v: "member" | "co_manager") => void;
  idPrefix: string;
}) {
  return (
    <div role="radiogroup" aria-label="ভূমিকা"
      className="mt-1 grid grid-cols-2 gap-1 rounded-xl bg-muted/70 p-1">
      {([["member", "সদস্য"], ["co_manager", "কো-ম্যানেজার"]] as const).map(([v, label]) => (
        <button key={v} type="button" role="radio" aria-checked={value === v}
          id={`${idPrefix}-role-${v}`} onClick={() => onChange(v)}
          className={cn("min-h-10 rounded-lg text-sm font-semibold",
            value === v ? "bg-emerald-600 text-white shadow-xs" : "text-foreground hover:bg-card/80")}>
          {label}
        </button>
      ))}
    </div>
  );
}

/** WhatsApp deep link for an unclaimed member's claim link. BD numbers are
 *  normalised to international form (01… -> 8801…); without a usable number
 *  the generic share link lets the sender pick the contact. */
function whatsappClaimUrl(
  m: PublicMembership,
  origin: string,
  messName: string | undefined,
): string {
  const joinUrl = `${origin}/join/${m.claimCode}`;
  const message =
    `আসসালামু আলাইকুম ${m.displayName}, আপনাকে ${messName ? `“${messName}” ` : ""}` +
    `মেসে Messmeal-এ যোগ করা হয়েছে। এই লিংকে গিয়ে লগইন করে যোগ দিন: ${joinUrl}`;
  const digits = (m.phone ?? "").replace(/\D/g, "");
  const international = digits.startsWith("01") ? `88${digits}` : digits;
  const target = /^8801[3-9]\d{8}$/.test(international) ? international : "";
  return `https://wa.me/${target}?text=${encodeURIComponent(message)}`;
}

function memberDisplayName(name: string): string {
  const trimmed = name.trim();
  return trimmed.includes("@") ? (trimmed.split("@")[0] || trimmed) : trimmed;
}

export default function MembersPage() {
  const { activeMess, activeMessId } = useMess();
  const queryClient = useQueryClient();
  const { toast, showToast } = useToast();
  const [tab, setTab] = useState<"active" | "left">("active");
  const [search, setSearch] = useState("");
  const [name, setName] = useState("");
  const [phone, setPhone] = useState("");
  const [role, setRole] = useState<"member" | "co_manager">("member");
  const [touched, setTouched] = useState(false);
  const [planError, setPlanError] = useState<string | null>(null);
  const [formOpen, setFormOpen] = useState(false);
  const [inviteCopied, setInviteCopied] = useState(false);
  const [confirm, setConfirm] = useState<{ kind: "transfer" | "remove"; member: PublicMembership } | null>(null);
  const [rotateConfirm, setRotateConfirm] = useState(false);
  const [editing, setEditing] = useState<PublicMembership | null>(null);
  const formRef = useRef<HTMLDivElement>(null);

  const myRole = activeMess?.role;
  const privileged = myRole === "manager" || myRole === "co_manager";

  const { data, isLoading } = useQuery({
    queryKey: ["members", activeMessId],
    enabled: !!activeMessId,
    queryFn: () => api<MembersResponse>(`/api/messes/${activeMessId}/members?includeLeft=true`),
    placeholderData: keepPreviousMonthOnly(activeMessId),
  });

  const invalidate = async () => {
    await queryClient.invalidateQueries({ queryKey: ["members", activeMessId], refetchType: "active" });
    await queryClient.invalidateQueries({ queryKey: ["messes"], refetchType: "active" });
  };
  const copy = async (text: string, msg: string) => {
    try {
      await navigator.clipboard.writeText(text);
      showToast(msg);
    } catch { showToast("কপি করা যায়নি, আবার চেষ্টা করুন", "error"); }
  };

  const addMember = useMutation({
    mutationFn: () =>
      api(`/api/messes/${activeMessId}/members`, {
        method: "POST", body: JSON.stringify({ displayName: name.trim(), phone: phone.trim(), role }),
      }),
    // Reset ONLY on success — API errors preserve typed inputs.
    onSuccess: () => {
      setName(""); setPhone(""); setRole("member"); setTouched(false);
      setPlanError(null); void invalidate(); showToast("সদস্য যোগ হয়েছে");
    },
    onError: (e: Error & { code?: string }) => {
      if (e.code === "PLAN_LIMIT_REACHED") {
        setPlanError("ফ্রি প্ল্যানে সর্বোচ্চ ৫ জন সক্রিয় সদস্য রাখা যায়। আরও সদস্যের জন্য প্রো প্ল্যানে আপগ্রেড করুন।");
      } else showToast(e.message, "error");
    },
  });

  const patchMember = useMutation({
    mutationFn: (vars: { id: string; body: Record<string, unknown> }) =>
      api(`/api/messes/${activeMessId}/members/${vars.id}`, {
        method: "PATCH", body: JSON.stringify(vars.body),
      }),
    onSuccess: () => { void invalidate(); setConfirm(null); setEditing(null); showToast("সংরক্ষিত হয়েছে"); },
    onError: (e: Error) => showToast(e.message, "error"),
  });

  const rotateInvite = useMutation({
    mutationFn: () =>
      api<{ inviteCode: string }>(`/api/messes/${activeMessId}/invite/rotate`, {
        method: "POST",
      }),
    onSuccess: () => {
      setRotateConfirm(false);
      setInviteCopied(false);
      void invalidate();
      showToast("নতুন ইনভাইট লিংক তৈরি হয়েছে — পুরোনো লিংক আর কাজ করবে না");
    },
    onError: (e: Error) => showToast(e.message, "error"),
  });

  const removeMember = useMutation({
    mutationFn: (id: string) =>
      api(`/api/messes/${activeMessId}/members/${id}`, { method: "DELETE" }),
    onSuccess: () => { void invalidate(); setConfirm(null); showToast("সদস্য বিদায় নিয়েছেন — আগের হিসাব অক্ষত আছে"); },
    onError: (e: Error) => showToast(e.message, "error"),
  });

  const all = useMemo(() => data?.members ?? [], [data]);
  const activeCount = all.filter((m) => m.status === "active").length;
  const leftCount = all.filter((m) => m.status === "left").length;
  const claimedCount = all.filter((m) => m.status === "active" && m.claimStatus === "claimed").length;

  const members = useMemo(() => {
    const q = search.trim().toLowerCase();
    return all.filter(
      (m) => m.status === tab &&
        (m.displayName.toLowerCase().includes(q) || (m.phone ?? "").includes(q)),
    );
  }, [all, tab, search]);

  if (!activeMessId) return <p>আগে একটি মেস বেছে নিন।</p>;
  if (isLoading && !data) return <MembersSkeleton />;
  const origin = typeof window !== "undefined" ? window.location.origin : "";
  const inviteUrl = data?.messInviteCode ? `${origin}/join/${data.messInviteCode}` : "";

  const nameError = touched && name.trim().length < 2 ? "নাম কমপক্ষে ২ অক্ষরের হতে হবে" : null;
  const phoneDigits = phone.replace(/[\s-]/g, "");
  const phoneError = touched && phoneDigits && !/^01[3-9]\d{8}$/.test(phoneDigits)
    ? "সঠিক ১১ অঙ্কের মোবাইল নম্বর দিন" : null;

  const openForm = () => {
    setFormOpen(true);
    requestAnimationFrame(() =>
      formRef.current?.scrollIntoView({ behavior: "smooth", block: "start" }));
  };

  const actions = (m: PublicMembership, variant: "card" | "table" = "card") => {
    const items: ReactNode[] = [];
    if (privileged && m.claimStatus === "unclaimed" && m.claimCode) {
      items.push(
        <button key="claim" type="button" className={actionCls}
          onClick={() => void copy(`${origin}/join/${m.claimCode}`, "ক্লেইম লিংক কপি হয়েছে")}>
          <Link2 aria-hidden className="size-3.5 shrink-0" /> ক্লেইম লিংক কপি
        </button>,
        <a key="wa" href={whatsappClaimUrl(m, origin, activeMess?.name)}
          target="_blank" rel="noreferrer" className={actionCls}>
          <MessageCircle aria-hidden className="size-3.5 shrink-0" /> WhatsApp-এ পাঠান
        </a>,
      );
    }
    if (privileged && tab === "active") {
      items.push(
        <button key="edit" type="button" className={actionCls} onClick={() => setEditing(m)}>
          <Pencil aria-hidden className="size-3.5 shrink-0" /> সম্পাদনা
        </button>,
      );
    }
    if (myRole === "manager" && tab === "active" && m.role !== "manager" && m.claimStatus === "claimed") {
      items.push(
        <button key="transfer" type="button" className={actionCls}
          onClick={() => setConfirm({ kind: "transfer", member: m })}>
          <Crown aria-hidden className="size-3.5 shrink-0" /> ম্যানেজার বানান
        </button>,
      );
    }
    if (myRole === "manager" && tab === "active") {
      items.push(
        <button key="remove" type="button"
          className={cn(actionCls, "border-destructive/40 text-destructive hover:bg-destructive/10")}
          onClick={() => setConfirm({ kind: "remove", member: m })}>
          <UserMinus aria-hidden className="size-3.5 shrink-0" /> মেস থেকে বিদায়
        </button>,
      );
    }
    if (myRole === "manager" && tab === "left") {
      items.push(
        <button key="restore" type="button" className={actionCls}
          onClick={() => patchMember.mutate({ id: m.id, body: { action: "reactivate" } })}>
          <Undo2 aria-hidden className="size-3.5 shrink-0" /> ফিরিয়ে আনুন
        </button>,
      );
    }
    if (items.length === 0) return null;
    if (variant === "table") {
      return <div className="flex min-w-0 flex-wrap gap-2">{items}</div>;
    }
    // Card: structured 2-col icon-button grid; an odd last action spans both.
    return (
      <div className="mt-3 grid grid-cols-2 gap-2 border-t border-border/60 pt-3">
        {items.map((item, i) =>
          items.length % 2 === 1 && i === items.length - 1 ? (
            <div key={i} className="col-span-2 grid">{item}</div>
          ) : item)}
      </div>
    );
  };

  const badges = (m: PublicMembership) => (
    <span className="flex flex-wrap gap-1.5">
      <span className="rounded-full bg-emerald-500/10 px-2.5 py-1 text-xs font-semibold text-emerald-700 dark:text-emerald-400">
        {ROLE_LABEL[m.role] ?? m.role}
      </span>
      <span className={cn("rounded-full border px-2.5 py-1 text-xs font-medium",
        m.claimStatus !== "claimed" && "border-amber-500/40 text-amber-700 dark:text-amber-400")}>
        {m.claimStatus === "claimed" ? "লিংকড" : "লিংক বাকি"}
      </span>
    </span>
  );

  const kpis = [
    { label: "সক্রিয় সদস্য", icon: Users, value: toBnDigits(activeCount),
      sub: "মেসে আছেন", tone: "bg-emerald-500/10 text-emerald-600 dark:text-emerald-400" },
    { label: "লিংকড", icon: UserCheck,
      value: `${toBnDigits(claimedCount)} / ${toBnDigits(activeCount)} জন`,
      sub: "যুক্ত আছেন", tone: "bg-sky-500/10 text-sky-600 dark:text-sky-400" },
    { label: "বিদায়ী সদস্য", icon: UserMinus, value: `${toBnDigits(leftCount)} জন`,
      sub: "হিসাব অক্ষত", tone: "bg-amber-500/10 text-amber-600 dark:text-amber-400" },
  ];

  return (
    <div className="space-y-4">
      <PageHeader
        title="সদস্য"
        subtitle="মেসের সক্রিয় ও বিদায়ী সদস্য, ইনভাইট লিংক ও দায়িত্ব হস্তান্তর"
        badges={myRole ? (
          <span className="rounded-full bg-emerald-500/10 px-2.5 py-1 text-xs font-semibold text-emerald-700 dark:text-emerald-400">
            {ROLE_LABEL[myRole]}
          </span>
        ) : undefined}
        action={privileged ? (
          <button type="button" onClick={openForm}
            className="inline-flex min-h-11 items-center gap-1 whitespace-nowrap rounded-xl bg-emerald-600 px-4 text-sm font-semibold active:scale-[0.98] transition-all duration-150 text-white shadow-xs" aria-expanded={formOpen}>
            <Plus aria-hidden className="size-4" /> নতুন সদস্য
          </button>
        ) : undefined}
      />

      <StatStrip items={kpis.map((k) => ({ label: k.label, value: k.value, sub: k.sub }))} />

      {privileged && data?.messInviteCode && (
        <div className="min-w-0 rounded-2xl border bg-card p-4 shadow-xs">
          <div className="flex items-center gap-2">
            <span className="flex size-9 shrink-0 items-center justify-center rounded-full bg-emerald-500/10 text-emerald-600 dark:text-emerald-400">
              <Link2 aria-hidden className="size-4" />
            </span>
            <h2 className="font-semibold">মেস ইনভাইট লিংক</h2>
          </div>
          <p title={inviteUrl} className="mt-2 truncate rounded-xl border border-border/70 bg-muted/40 px-3 py-2.5 font-mono text-xs sm:text-sm">{inviteUrl}</p>
          <div className="mt-3 grid grid-cols-2 gap-2">
            <button type="button"
              className="inline-flex min-h-11 min-w-0 items-center justify-center gap-1.5 whitespace-nowrap rounded-xl bg-emerald-600 px-3 text-sm font-semibold active:scale-[0.98] transition-all duration-150 text-white shadow-xs"
              onClick={async () => {
                await copy(inviteUrl, "ইনভাইট লিংক কপি হয়েছে");
                setInviteCopied(true);
                setTimeout(() => setInviteCopied(false), 2000);
              }}>
              {inviteCopied ? <Check aria-hidden className="size-4" /> : <Link2 aria-hidden className="size-4" />}
              {inviteCopied ? "কপি হয়েছে" : "কপি করুন"}
            </button>
            <a href={`https://wa.me/?text=${encodeURIComponent(`আমাদের মেসে যোগ দিন: ${inviteUrl}`)}`}
              target="_blank" rel="noreferrer"
              className="inline-flex min-h-11 min-w-0 items-center justify-center gap-1.5 whitespace-nowrap rounded-xl border px-3 text-sm font-semibold active:scale-[0.98] transition-all duration-150 hover:bg-accent">
              <MessageCircle aria-hidden className="size-4 shrink-0" /> WhatsApp-এ পাঠান
            </a>
            <button type="button" onClick={() => setRotateConfirm(true)}
              disabled={rotateInvite.isPending}
              className="col-span-2 inline-flex min-h-11 w-full min-w-0 items-center justify-center gap-1.5 whitespace-nowrap rounded-xl border border-destructive/40 px-3 text-sm font-semibold active:scale-[0.98] transition-all duration-150 text-destructive hover:bg-destructive/10 disabled:opacity-50">
              <RefreshCw aria-hidden className="size-4" /> নতুন লিংক তৈরি করুন
            </button>
          </div>
        </div>
      )}

      <div className={cn("grid gap-6 lg:items-start", privileged && formOpen && "lg:grid-cols-[380px_1fr]")}>
        {privileged ? (
          <div ref={formRef} className="min-w-0 scroll-mt-20 lg:sticky lg:top-20">
            <form
              className={cn("mt-3 min-w-0 overflow-hidden rounded-2xl border bg-card p-4 shadow-xs lg:mt-0",
                formOpen ? "block" : "hidden")}
              onSubmit={(e) => {
                e.preventDefault(); setTouched(true);
                if (name.trim().length < 2 || phoneError) return;
                addMember.mutate();
              }}
            >
              <h2 className="font-semibold">নতুন সদস্য যোগ করুন</h2>
              <div className="mt-3 min-w-0">
                <label htmlFor="member-name" className="text-sm font-medium">নাম</label>
                <input id="member-name" className={inputCls} value={name} maxLength={50}
                  aria-invalid={!!nameError} aria-describedby={nameError ? "member-name-error" : undefined}
                  onChange={(e) => setName(e.target.value)} onBlur={() => setTouched(true)} />
                {nameError && <p id="member-name-error" className="mt-1 text-xs font-medium text-destructive">{nameError}</p>}
              </div>
              <div className="mt-3 min-w-0">
                <label htmlFor="member-phone" className="text-sm font-medium">মোবাইল (ঐচ্ছিক)</label>
                <input id="member-phone" className={inputCls} value={phone} inputMode="tel"
                  placeholder="01XXXXXXXXX"
                  aria-invalid={!!phoneError} aria-describedby={phoneError ? "member-phone-error" : undefined}
                  onChange={(e) => setPhone(e.target.value)} onBlur={() => setTouched(true)} />
                {phoneError && <p id="member-phone-error" className="mt-1 text-xs font-medium text-destructive">{phoneError}</p>}
              </div>
              {myRole === "manager" && (
                <div className="mt-3 min-w-0">
                  <span className="text-sm font-medium">ভূমিকা</span>
                  <RoleSegmented value={role} onChange={setRole} idPrefix="add" />
                </div>
              )}
              {planError && (
                <div className="mt-3 rounded-2xl border border-amber-500/40 bg-amber-500/10 p-3.5 text-sm">
                  <p>{planError}</p>
                  <Link href="/dashboard/billing"
                    className="mt-2 inline-flex min-h-10 items-center rounded-xl bg-emerald-600 px-4 font-semibold active:scale-[0.98] transition-all duration-150 text-white shadow-xs">
                    প্রো প্ল্যান দেখুন
                  </Link>
                </div>
              )}
              <button type="submit" disabled={addMember.isPending}
                className="mt-4 min-h-11 w-full rounded-xl bg-emerald-600 font-semibold active:scale-[0.98] transition-all duration-150 text-white shadow-xs disabled:opacity-50">
                {addMember.isPending ? "যোগ হচ্ছে…" : "সদস্য যোগ করুন"}
              </button>
            </form>
          </div>
        ) : <div className="hidden lg:block" />}

        <section aria-label="সদস্যদের তালিকা" className="min-w-0 space-y-3">
          <div className="grid grid-cols-2 gap-1 rounded-xl bg-muted/70 p-1" role="tablist" aria-label="সদস্যের অবস্থা">
            {([["active", `সক্রিয় (${toBnDigits(activeCount)})`], ["left", `বিদায়ী (${toBnDigits(leftCount)})`]] as const).map(([v, label]) => (
              <button key={v} type="button" role="tab" aria-selected={tab === v} onClick={() => setTab(v)}
                className={cn("min-h-10 rounded-lg text-sm font-semibold",
                  tab === v ? "bg-emerald-600 text-white shadow-xs" : "text-foreground hover:bg-card/80")}>
                {label}
              </button>
            ))}
          </div>
          <div className="relative min-w-0">
            <Search aria-hidden className="pointer-events-none absolute left-3.5 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" />
            <input value={search} onChange={(e) => setSearch(e.target.value)}
              placeholder="নাম বা মোবাইল খুঁজুন…" aria-label="সদস্য খুঁজুন"
              className="min-h-11 w-full min-w-0 rounded-xl border bg-card pl-10 pr-11 text-sm shadow-xs" />
            {search && (
              <button type="button" aria-label="খোঁজা মুছুন" onClick={() => setSearch("")}
                className="absolute right-1 top-1/2 flex min-h-10 min-w-10 -translate-y-1/2 items-center justify-center rounded-xl hover:bg-accent">
                <X aria-hidden className="size-4" />
              </button>
            )}
          </div>

          {members.length === 0 ? (
            <div className="rounded-2xl border border-dashed bg-card/50 p-8 text-center">
              <span className="mx-auto flex size-12 items-center justify-center rounded-full bg-emerald-500/10 text-emerald-600 dark:text-emerald-400">
                <Users aria-hidden className="size-6" />
              </span>
              <p className="mt-3 font-semibold">
                {search ? "খোঁজার সাথে মিলে এমন সদস্য নেই" : tab === "active" ? "কোনো সক্রিয় সদস্য নেই" : "কোনো বিদায়ী সদস্য নেই"}
              </p>
              <p className="mt-1 text-sm text-muted-foreground">
                {search ? "অন্য নাম বা নম্বর দিয়ে খুঁজে দেখুন।" : "নতুন সদস্য যোগ করলে এখানে দেখা যাবে।"}
              </p>
              {search && (
                <button type="button" onClick={() => setSearch("")}
                  className="mt-4 min-h-10 rounded-xl border px-4 text-sm font-semibold active:scale-[0.98] transition-all duration-150 hover:bg-accent">
                  ফিল্টার রিসেট করুন
                </button>
              )}
            </div>
          ) : (
            <>
              <div className="hidden min-w-0 overflow-x-auto rounded-2xl border bg-card shadow-xs lg:block">
                <table className="w-full min-w-[640px] text-sm">
                  <thead>
                    <tr className="border-b text-left text-muted-foreground">
                      <th className="px-4 py-3 font-medium">সদস্য</th>
                      <th className="px-4 py-3 font-medium">মোবাইল</th>
                      <th className="px-4 py-3 font-medium">ভূমিকা ও অবস্থা</th>
                      <th className="px-4 py-3 font-medium">কাজ</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y">
                    {members.map((m) => (
                      <tr key={m.id}>
                        <td className="px-4 py-3">
                          <span className="flex items-center gap-2.5">
                            <span className="flex size-9 shrink-0 items-center justify-center rounded-full bg-emerald-500/10 font-bold text-emerald-700 dark:text-emerald-400">
                              {memberDisplayName(m.displayName).slice(0, 1)}
                            </span>
                            <span className="font-medium">{memberDisplayName(m.displayName)}</span>
                          </span>
                        </td>
                        <td className="px-4 py-3 tabular-nums">{m.phone ?? "—"}</td>
                        <td className="px-4 py-3">{badges(m)}</td>
                        <td className="px-4 py-3">{actions(m, "table")}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
              <div className="space-y-3 lg:hidden">
                {members.map((m) => (
                  <article key={m.id} className="min-w-0 rounded-2xl border bg-card p-4 shadow-xs">
                    <div className="flex items-center gap-3">
                      <span className="flex size-11 shrink-0 items-center justify-center rounded-full bg-emerald-500/10 font-bold text-emerald-700 dark:text-emerald-400">
                        {memberDisplayName(m.displayName).slice(0, 1)}
                      </span>
                      <div className="min-w-0 flex-1">
                        <p className="truncate font-semibold">{memberDisplayName(m.displayName)}</p>
                        {m.phone && <p className="text-xs tabular-nums text-muted-foreground">{m.phone}</p>}
                        <div className="mt-1.5">{badges(m)}</div>
                      </div>
                    </div>
                    {actions(m)}
                  </article>
                ))}
              </div>
            </>
          )}
        </section>
      </div>

      {editing && (
        <EditDialog member={editing} isManager={myRole === "manager"}
          busy={patchMember.isPending}
          onClose={() => setEditing(null)}
          onSave={(body) => patchMember.mutate({ id: editing.id, body })} />
      )}

      {confirm && (
        <ConfirmDialog
          title={confirm.kind === "transfer" ? "ম্যানেজার বদলি" : "মেস থেকে বিদায়"}
          body={confirm.kind === "transfer"
            ? `${confirm.member.displayName}-কে ম্যানেজার বানাবেন? আপনি সদস্য হয়ে যাবেন।`
            : `${confirm.member.displayName}-কে বিদায় দেবেন? আগের মাসগুলোর হিসাব পুরোপুরি অক্ষত থাকবে, শুধু তিনি আর সক্রিয় সদস্য থাকবেন না।`}
          confirmLabel={confirm.kind === "transfer" ? "ম্যানেজার বানান" : "বিদায় দিন"}
          busy={patchMember.isPending || removeMember.isPending}
          onCancel={() => setConfirm(null)}
          onConfirm={() =>
            confirm.kind === "transfer"
              ? patchMember.mutate({ id: confirm.member.id, body: { action: "transfer_manager" } })
              : removeMember.mutate(confirm.member.id)}
        />
      )}

      {rotateConfirm && (
        <ConfirmDialog
          title="নতুন ইনভাইট লিংক তৈরি করবেন?"
          body="নতুন লিংক তৈরি হলে পুরোনো ইনভাইট লিংক সাথে সাথে কাজ করা বন্ধ করে দেবে। যাদের পুরোনো লিংক দিয়েছেন, তাদের নতুন লিংকটি পাঠাতে হবে।"
          confirmLabel="হ্যাঁ, নতুন লিংক তৈরি করুন"
          busy={rotateInvite.isPending}
          onCancel={() => setRotateConfirm(false)}
          onConfirm={() => rotateInvite.mutate()}
        />
      )}

      <ToastBanner toast={toast} />
    </div>
  );
}

function EditDialog({ member, isManager, busy, onClose, onSave }: {
  member: PublicMembership;
  isManager: boolean;
  busy: boolean;
  onClose: () => void;
  onSave: (body: Record<string, unknown>) => void;
}) {
  const [displayName, setDisplayName] = useState(member.displayName);
  const [phone, setPhone] = useState(member.phone ?? "");
  const [role, setRole] = useState<"member" | "co_manager">(
    member.role === "co_manager" ? "co_manager" : "member");
  const [touched, setTouched] = useState(false);
  const nameError = touched && displayName.trim().length < 2
    ? "নাম কমপক্ষে ২ অক্ষরের হতে হবে" : null;

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => { if (e.key === "Escape" && !busy) onClose(); };
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [busy, onClose]);

  return (
    <div className="fixed inset-0 z-50 flex items-end justify-center bg-black/40 backdrop-blur-sm sm:items-center"
      onClick={() => !busy && onClose()}>
      <form role="dialog" aria-modal="true" aria-label="সদস্য সম্পাদনা"
        className="w-full min-w-0 max-w-sm overflow-hidden rounded-t-3xl bg-card p-5 pb-[calc(1.25rem+env(safe-area-inset-bottom))] shadow-xl sm:rounded-3xl sm:pb-5"
        onClick={(e) => e.stopPropagation()}
        onSubmit={(e) => {
          e.preventDefault(); setTouched(true);
          if (displayName.trim().length < 2) return;
          onSave({ displayName: displayName.trim(), phone: phone.trim(),
            ...(isManager && member.role !== "manager" ? { role } : {}) });
        }}>
        <div className="flex items-center justify-between">
          <h2 className="text-lg font-bold">সদস্য সম্পাদনা</h2>
          <button type="button" aria-label="বন্ধ করুন" onClick={onClose} disabled={busy}
            className="flex min-h-10 min-w-10 items-center justify-center rounded-xl hover:bg-accent disabled:opacity-50">
            <X aria-hidden className="size-5" />
          </button>
        </div>
        <div className="mt-3 min-w-0">
          <label htmlFor="edit-member-name" className="text-sm font-medium">নাম</label>
          <input id="edit-member-name" className={inputCls} value={displayName} maxLength={50}
            aria-invalid={!!nameError} aria-describedby={nameError ? "edit-member-name-error" : undefined}
            onChange={(e) => setDisplayName(e.target.value)} onBlur={() => setTouched(true)} />
          {nameError && <p id="edit-member-name-error" className="mt-1 text-xs font-medium text-destructive">{nameError}</p>}
        </div>
        <div className="mt-3 min-w-0">
          <label htmlFor="edit-member-phone" className="text-sm font-medium">মোবাইল</label>
          <input id="edit-member-phone" className={inputCls} value={phone} inputMode="tel"
            placeholder="01XXXXXXXXX" onChange={(e) => setPhone(e.target.value)} />
        </div>
        {isManager && member.role !== "manager" && (
          <div className="mt-3 min-w-0">
            <span className="text-sm font-medium">ভূমিকা</span>
            <RoleSegmented value={role} onChange={setRole} idPrefix="edit" />
          </div>
        )}
        <div className="mt-5 grid grid-cols-2 gap-2">
          <button type="button" onClick={onClose} disabled={busy}
            className="min-h-11 rounded-xl border font-semibold active:scale-[0.98] transition-all duration-150 hover:bg-accent disabled:opacity-50">
            ফিরে যান
          </button>
          <button type="submit" disabled={busy}
            className="min-h-11 rounded-xl bg-emerald-600 font-semibold active:scale-[0.98] transition-all duration-150 text-white shadow-xs disabled:opacity-50">
            {busy ? "সংরক্ষণ হচ্ছে…" : "সংরক্ষণ করুন"}
          </button>
        </div>
      </form>
    </div>
  );
}
