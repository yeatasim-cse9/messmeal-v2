"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { AlertCircle, CheckCircle2 } from "lucide-react";
import { cn } from "@/lib/utils";

export type ToastTone = "success" | "error";
export interface ToastState {
  message: string;
  tone: ToastTone;
}

/** Shared toast state: timer ref cleared on every new toast so rapid
 *  toasts never auto-dismiss early. */
export function useToast(durationMs = 3200) {
  const [toast, setToast] = useState<ToastState | null>(null);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);

  const showToast = useCallback(
    (message: string, tone: ToastTone = "success") => {
      if (timer.current) clearTimeout(timer.current);
      setToast({ message, tone });
      timer.current = setTimeout(() => setToast(null), durationMs);
    },
    [durationMs],
  );

  useEffect(
    () => () => {
      if (timer.current) clearTimeout(timer.current);
    },
    [],
  );

  return { toast, showToast };
}

export function ToastBanner({ toast }: { toast: ToastState | null }) {
  if (!toast) return null;
  return (
    <div
      role="status"
      aria-live="polite"
      className={cn(
        "fixed bottom-4 left-1/2 z-50 flex max-w-[calc(100vw-2rem)] -translate-x-1/2 items-center gap-2 rounded-xl px-4 py-2.5 text-sm font-medium text-white shadow-lg md:bottom-6",
        toast.tone === "success" ? "bg-emerald-700" : "bg-destructive",
      )}
    >
      {toast.tone === "success" ? (
        <CheckCircle2 aria-hidden className="size-4 shrink-0" />
      ) : (
        <AlertCircle aria-hidden className="size-4 shrink-0" />
      )}
      <span>{toast.message}</span>
    </div>
  );
}

/** Accessible destructive-action confirmation: bottom sheet on mobile,
 *  centered dialog on sm+, Escape + backdrop click to close. */
export function ConfirmDialog({
  title,
  body,
  confirmLabel,
  busy = false,
  tone = "danger",
  onCancel,
  onConfirm,
}: {
  title: string;
  body: string;
  confirmLabel: string;
  busy?: boolean;
  tone?: "primary" | "danger";
  onCancel: () => void;
  onConfirm: () => void;
}) {
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape" && !busy) onCancel();
    };
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [busy, onCancel]);

  return (
    <div
      className="animate-backdrop-in fixed inset-0 z-50 flex items-end justify-center bg-black/40 backdrop-blur-sm sm:items-center"
      onClick={() => !busy && onCancel()}
    >
      <div
        role="alertdialog"
        aria-modal="true"
        aria-label={title}
        className="animate-slide-in-bottom w-full max-w-sm rounded-t-3xl bg-card p-5 pb-[calc(1.25rem+env(safe-area-inset-bottom))] shadow-xl sm:rounded-3xl sm:pb-5"
        onClick={(e) => e.stopPropagation()}
      >
        <h2 className="text-lg font-bold">{title}</h2>
        <p className="mt-2 text-sm text-muted-foreground">{body}</p>
        <div className="mt-5 grid grid-cols-2 gap-2">
          <button
            type="button"
            onClick={onCancel}
            disabled={busy}
            className="min-h-11 rounded-xl border font-semibold active:scale-[0.98] transition-all duration-150 hover:bg-accent disabled:opacity-50"
          >
            ফিরে যান
          </button>
          <button
            type="button"
            onClick={onConfirm}
            disabled={busy}
            className={`min-h-11 rounded-xl font-semibold active:scale-[0.98] transition-all duration-150 text-white disabled:opacity-50 ${tone === "primary" ? "bg-emerald-600" : "bg-destructive"}`}
          >
            {busy ? "অপেক্ষা করুন…" : confirmLabel}
          </button>
        </div>
      </div>
    </div>
  );
}
