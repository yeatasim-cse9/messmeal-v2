"use client";

import { useState, type ReactNode } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { CheckCircle2, ChevronDown, HelpCircle } from "lucide-react";
import { toBnDigits } from "@/lib/date";
import { cn } from "@/lib/utils";

export type FlagEntityType = "expense" | "bill";

export interface EntryFlag {
  id: string;
  entityType: string;
  entityId: string;
  raisedByMemberId: string;
  raisedByName?: string | null;
  note: string;
  status: string; // "open" | "resolved"
  resolutionNote?: string | null;
  resolvedAt?: string | null;
  createdAt?: string;
}

interface FlagsResponse {
  flags: EntryFlag[];
  myRole?: string;
  myMembershipId?: string;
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

/**
 * প্রশ্ন করুন (entry flags) for one expense/bill row. All rows share one
 * cached GET `${base}/flags` query; mutations invalidate it.
 */
export function EntryFlags({
  base,
  entityType,
  entityId,
  canResolve,
  showToast,
  leading,
  trailing,
}: {
  /** `/api/messes/{messId}/months/{monthKey}` */
  base: string;
  entityType: FlagEntityType;
  entityId: string;
  canResolve: boolean;
  showToast: (message: string, tone?: "success" | "error") => void;
  /** Left of the single footer bar, before প্রশ্ন (e.g. মেমো chip). */
  leading?: ReactNode;
  /** Right of the single footer bar (e.g. সম্পাদনা / মুছুন). */
  trailing?: ReactNode;
}) {
  const queryClient = useQueryClient();
  const [expanded, setExpanded] = useState(false);
  const [asking, setAsking] = useState(false);
  const [note, setNote] = useState("");
  const [replyDrafts, setReplyDrafts] = useState<Record<string, string>>({});

  const queryKey = ["entry-flags", base];
  const { data } = useQuery({
    queryKey,
    queryFn: () => api<FlagsResponse>(`${base}/flags`),
  });

  const invalidate = () =>
    void queryClient.invalidateQueries({ queryKey: ["entry-flags", base] });
  const onErr = (e: Error) => showToast(e.message, "error");

  const ask = useMutation({
    mutationFn: () =>
      api(`${base}/flags`, {
        method: "POST",
        body: JSON.stringify({ entityType, entityId, note: note.trim() }),
      }),
    onSuccess: () => {
      invalidate();
      setNote(""); // reset only on success
      setAsking(false);
      setExpanded(true);
      showToast("প্রশ্ন পাঠানো হয়েছে");
    },
    onError: onErr,
  });

  const resolve = useMutation({
    mutationFn: (flag: EntryFlag) =>
      api(`${base}/flags/${flag.id}`, {
        method: "PATCH",
        body: JSON.stringify({
          status: "resolved",
          resolutionNote: replyDrafts[flag.id]?.trim() || undefined,
        }),
      }),
    onSuccess: (_d, flag) => {
      invalidate();
      setReplyDrafts((prev) => {
        const next = { ...prev };
        delete next[flag.id];
        return next;
      });
      showToast("সমাধান হয়েছে ✓");
    },
    onError: onErr,
  });

  const flags = (data?.flags ?? []).filter(
    (f) => f.entityType === entityType && f.entityId === entityId,
  );
  const openFlags = flags.filter((f) => f.status !== "resolved");
  const resolvedFlags = flags.filter((f) => f.status === "resolved");
  const privileged =
    canResolve ||
    data?.myRole === "manager" ||
    data?.myRole === "co_manager";

  return (
    <div className="mt-3 min-w-0 border-t border-border/60 pt-2.5">
      {/* Single footer bar: মেমো/প্রশ্ন left, সম্পাদনা/মুছুন right — the
          ask/expanded panels below share this one divider, never a second. */}
      <div className="flex flex-wrap items-center gap-x-1 gap-y-1.5">
        {leading}
        {openFlags.length > 0 && (
          <button
            type="button"
            onClick={() => setExpanded((v) => !v)}
            aria-expanded={expanded}
            className="flex h-8 items-center gap-1.5 whitespace-nowrap rounded-lg bg-amber-500/15 px-2.5 text-xs font-semibold text-amber-700 transition-transform duration-100 active:scale-[0.97] dark:text-amber-400"
          >
            <HelpCircle aria-hidden className="size-3.5" />
            {toBnDigits(openFlags.length)}টি প্রশ্ন
            <ChevronDown
              aria-hidden
              className={cn("size-3.5 transition-transform", expanded && "rotate-180")}
            />
          </button>
        )}
        {openFlags.length === 0 && resolvedFlags.length > 0 && (
          <button
            type="button"
            onClick={() => setExpanded((v) => !v)}
            aria-expanded={expanded}
            className="flex h-8 items-center gap-1.5 whitespace-nowrap rounded-lg bg-emerald-500/10 px-2.5 text-xs font-semibold text-emerald-700 transition-transform duration-100 active:scale-[0.97] dark:text-emerald-300"
          >
            <CheckCircle2 aria-hidden className="size-3.5" />
            সমাধান ✓
            <ChevronDown
              aria-hidden
              className={cn("size-3.5 transition-transform", expanded && "rotate-180")}
            />
          </button>
        )}
        <button
          type="button"
          onClick={() => setAsking((v) => !v)}
          aria-expanded={asking}
          className="flex h-8 items-center gap-1.5 whitespace-nowrap rounded-lg px-2.5 text-xs font-semibold transition-transform duration-100 hover:bg-accent active:scale-[0.97]"
        >
          <HelpCircle aria-hidden className="size-3.5" /> প্রশ্ন করুন
        </button>
        {trailing && (
          <div className="ml-auto flex flex-wrap items-center justify-end gap-1">
            {trailing}
          </div>
        )}
      </div>

      {asking && (
        <form
          className="mt-3 min-w-0 space-y-2"
          onSubmit={(ev) => {
            ev.preventDefault();
            if (note.trim().length >= 3) ask.mutate();
          }}
        >
          <label className="sr-only" htmlFor={`flag-note-${entityId}`}>
            আপনার প্রশ্ন
          </label>
          <textarea
            id={`flag-note-${entityId}`}
            value={note}
            onChange={(e) => setNote(e.target.value)}
            rows={2}
            maxLength={300}
            placeholder="এই এন্ট্রি নিয়ে আপনার প্রশ্ন লিখুন…"
            className="w-full min-w-0 max-w-full rounded-xl border bg-background px-3 py-2 text-sm shadow-xs outline-none focus:border-emerald-500"
          />
          <div className="grid grid-cols-2 gap-2">
            <button
              type="submit"
              disabled={ask.isPending || note.trim().length < 3}
              className="min-h-11 w-full whitespace-nowrap rounded-xl bg-emerald-600 px-2 text-sm font-semibold active:scale-[0.98] transition-all duration-150 text-white disabled:opacity-50"
            >
              {ask.isPending ? "পাঠানো হচ্ছে…" : "প্রশ্ন পাঠান"}
            </button>
            <button
              type="button"
              onClick={() => setAsking(false)}
              className="min-h-11 w-full whitespace-nowrap rounded-xl border px-2 text-sm font-semibold active:scale-[0.98] transition-all duration-150 hover:bg-accent"
            >
              বাতিল
            </button>
          </div>
        </form>
      )}

      {expanded && flags.length > 0 && (
        <ul className="mt-3 min-w-0 space-y-2">
          {flags.map((flag) => {
            const resolved = flag.status === "resolved";
            return (
              <li
                key={flag.id}
                className={cn(
                  "min-w-0 rounded-xl border p-3 text-sm",
                  resolved
                    ? "border-emerald-500/30 bg-emerald-500/5"
                    : "border-amber-500/40 bg-amber-500/5",
                )}
              >
                <p className="flex flex-wrap items-center gap-2">
                  <span className="font-semibold">
                    {flag.raisedByName?.trim() || "সদস্য"}
                  </span>
                  <span
                    className={cn(
                      "rounded-xl px-2 py-0.5 text-[11px] font-semibold",
                      resolved
                        ? "bg-emerald-500/10 text-emerald-700 dark:text-emerald-300"
                        : "bg-amber-500/15 text-amber-700 dark:text-amber-400",
                    )}
                  >
                    {resolved ? "সমাধান ✓" : "উত্তর বাকি"}
                  </span>
                </p>
                <p className="mt-1 whitespace-pre-wrap break-words">{flag.note}</p>
                {resolved && flag.resolutionNote && (
                  <p className="mt-2 whitespace-pre-wrap break-words rounded-lg bg-card px-3 py-2">
                    <span className="font-semibold">উত্তর: </span>
                    {flag.resolutionNote}
                  </p>
                )}
                {!resolved && privileged && (
                  <div className="mt-2 min-w-0 space-y-2">
                    <label className="sr-only" htmlFor={`flag-reply-${flag.id}`}>
                      উত্তরে কিছু লিখুন (ঐচ্ছিক)
                    </label>
                    <textarea
                      id={`flag-reply-${flag.id}`}
                      value={replyDrafts[flag.id] ?? ""}
                      onChange={(e) =>
                        setReplyDrafts((prev) => ({
                          ...prev,
                          [flag.id]: e.target.value,
                        }))
                      }
                      rows={2}
                      maxLength={300}
                      placeholder="উত্তরে কিছু লিখুন (ঐচ্ছিক)…"
                      className="w-full min-w-0 max-w-full rounded-xl border bg-background px-3 py-2 text-sm shadow-xs outline-none focus:border-emerald-500"
                    />
                    <button
                      type="button"
                      disabled={resolve.isPending}
                      onClick={() => resolve.mutate(flag)}
                      className="min-h-11 w-full rounded-xl bg-emerald-600 px-4 text-sm font-semibold active:scale-[0.98] transition-all duration-150 text-white disabled:opacity-50"
                    >
                      সমাধান হয়েছে ✓
                    </button>
                  </div>
                )}
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}
