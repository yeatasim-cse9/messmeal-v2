"use client";

import { useEffect } from "react";
import { Copy, MessageCircle, X } from "lucide-react";
import { ToastBanner, useToast } from "@/components/ui/Feedback";
import {
  balanceVerdictBn,
  buildMemberBreakdownLines,
  formatMemberBreakdownText,
  type MemberBreakdownInput,
} from "@/lib/breakdown";
import { formatBDT } from "@/lib/money";
import { cn } from "@/lib/utils";

/** বিস্তারিত রসিদ: formula lines for one member + WhatsApp / copy share. */
export function MemberBreakdownModal({
  member,
  onClose,
}: {
  member: MemberBreakdownInput;
  onClose: () => void;
}) {
  const { toast, showToast } = useToast();
  const lines = buildMemberBreakdownLines(member);
  const name = member.displayName?.trim() || "সদস্য";
  const text = formatMemberBreakdownText(member);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [onClose]);

  const copy = async () => {
    try {
      await navigator.clipboard.writeText(text);
      showToast("রসিদ কপি হয়েছে — যেখানে খুশি পেস্ট করুন");
    } catch {
      showToast("কপি করা যায়নি, আবার চেষ্টা করুন", "error");
    }
  };

  return (
    <div
      className="animate-backdrop-in fixed inset-0 z-50 flex items-end justify-center bg-black/40 backdrop-blur-sm sm:items-center sm:p-3"
      onClick={onClose}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-label={`${name} — হিসাবের বিস্তারিত রসিদ`}
        onClick={(e) => e.stopPropagation()}
        className="animate-slide-in-bottom max-h-[92dvh] w-full min-w-0 max-w-md overflow-y-auto overflow-x-hidden rounded-t-3xl bg-card p-5 pb-[calc(1.25rem+env(safe-area-inset-bottom))] text-card-foreground shadow-xl tabular-nums sm:rounded-3xl sm:pb-5"
      >
        <div className="flex items-start justify-between gap-3">
          <div className="min-w-0">
            <h2 className="truncate text-lg font-bold">{name}</h2>
            <p className="text-sm text-muted-foreground">
              হিসাবের বিস্তারিত রসিদ
              {member.monthLabel ? ` · ${member.monthLabel}` : ""}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="বন্ধ করুন"
            className="flex min-h-10 min-w-10 shrink-0 items-center justify-center rounded-xl border hover:bg-accent"
          >
            <X aria-hidden className="size-4" />
          </button>
        </div>

        <div
          className={cn(
            "mt-4 rounded-2xl p-4 text-center",
            member.balancePaisa > 0
              ? "bg-emerald-500/10"
              : member.balancePaisa < 0
                ? "bg-rose-500/10"
                : "bg-muted/60",
          )}
        >
          <p className="text-xs font-medium text-muted-foreground">নিট ব্যালেন্স</p>
          <p
            className={cn(
              "mt-0.5 text-3xl font-bold",
              member.balancePaisa > 0
                ? "text-emerald-600 dark:text-emerald-400"
                : member.balancePaisa < 0
                  ? "text-rose-600 dark:text-rose-400"
                  : "",
            )}
          >
            {formatBDT(Math.abs(member.balancePaisa))}{" "}
            <span className="text-base font-semibold">
              {balanceVerdictBn(member.balancePaisa)}
            </span>
          </p>
          <p className="mt-1 text-xs text-muted-foreground">
            মোট জমা পক্ষ − মোট খরচ পক্ষ
          </p>
        </div>

        <ul className="mt-4 min-w-0 divide-y text-sm">
          {lines.map((line) => (
            <li
              key={line.key}
              className={cn(
                "flex min-w-0 items-baseline justify-between gap-3 py-2.5",
                line.kind === "total" && "font-bold",
                line.kind === "info" && "text-muted-foreground",
              )}
            >
              <span className="min-w-0">
                <span aria-hidden className="mr-1 text-muted-foreground">
                  {line.kind === "debit" ? "−" : line.kind === "credit" ? "+" : "="}
                </span>
                {line.label}
                {line.detail && (
                  <span className="block text-xs font-normal text-muted-foreground">
                    {line.detail}
                  </span>
                )}
              </span>
              <span
                className={cn(
                  "shrink-0 font-semibold",
                  line.kind === "credit" &&
                    "text-emerald-600 dark:text-emerald-400",
                  line.kind === "debit" && "text-rose-600 dark:text-rose-400",
                )}
              >
                {formatBDT(line.amountPaisa)}
              </span>
            </li>
          ))}
        </ul>

        <div className="mt-4 grid grid-cols-2 gap-2">
          <a
            href={`https://wa.me/?text=${encodeURIComponent(text)}`}
            target="_blank"
            rel="noreferrer"
            className="flex min-h-11 items-center justify-center gap-1.5 rounded-xl bg-emerald-600 px-4 text-sm font-semibold active:scale-[0.98] transition-all duration-150 text-white"
          >
            <MessageCircle aria-hidden className="size-4" /> WhatsApp-এ পাঠান
          </a>
          <button
            type="button"
            onClick={() => void copy()}
            className="flex min-h-11 items-center justify-center gap-1.5 rounded-xl border px-4 text-sm font-semibold active:scale-[0.98] transition-all duration-150 hover:bg-accent"
          >
            <Copy aria-hidden className="size-4" /> কপি করুন
          </button>
        </div>
      </div>
      <ToastBanner toast={toast} />
    </div>
  );
}
