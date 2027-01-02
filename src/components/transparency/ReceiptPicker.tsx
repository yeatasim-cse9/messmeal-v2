"use client";

import { useEffect, useId, useRef, useState } from "react";
import { ImagePlus, ReceiptText, X } from "lucide-react";
import {
  RECEIPT_ACCEPT,
  compressReceiptImage,
} from "@/lib/image-compress";
import { cn } from "@/lib/utils";

/** Optional মেমো photo picker: compresses client-side, shows thumbnail. */
export function ReceiptPicker({
  value,
  onChange,
  disabled = false,
}: {
  value: string | null;
  onChange: (value: string | null) => void;
  disabled?: boolean;
}) {
  const inputId = useId();
  const inputRef = useRef<HTMLInputElement>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  const pick = async (file: File | undefined) => {
    if (!file) return;
    setBusy(true);
    setError("");
    try {
      onChange(await compressReceiptImage(file));
    } catch (e) {
      setError(e instanceof Error ? e.message : "ছবিটি পড়া যায়নি — আবার চেষ্টা করুন।");
    } finally {
      setBusy(false);
      if (inputRef.current) inputRef.current.value = "";
    }
  };

  return (
    <div className="min-w-0">
      <span className="text-sm font-medium">মেমোর ছবি (ঐচ্ছিক)</span>
      <input
        ref={inputRef}
        id={inputId}
        type="file"
        accept={RECEIPT_ACCEPT}
        className="sr-only"
        disabled={disabled || busy}
        aria-describedby={error ? `${inputId}-err` : undefined}
        onChange={(e) => void pick(e.target.files?.[0])}
      />
      {value ? (
        <div className="mt-1.5 flex min-w-0 items-center gap-3">
          {/* eslint-disable-next-line @next/next/no-img-element -- data URL thumbnail */}
          <img
            src={value}
            alt="মেমোর ছবি"
            className="size-14 shrink-0 rounded-xl border object-cover"
          />
          <div className="grid min-w-0 flex-1 grid-cols-2 gap-2">
            <label
              htmlFor={inputId}
              className={cn(
                "flex min-h-11 w-full cursor-pointer items-center justify-center rounded-xl border px-2 text-sm font-semibold active:scale-[0.98] transition-all duration-150 hover:bg-accent",
                (disabled || busy) && "pointer-events-none opacity-50",
              )}
            >
              {busy ? "ছবি তৈরি হচ্ছে…" : "ছবি বদলান"}
            </label>
            <button
              type="button"
              disabled={disabled || busy}
              onClick={() => onChange(null)}
              className="min-h-11 w-full rounded-xl border border-destructive/50 px-2 text-sm font-semibold active:scale-[0.98] transition-all duration-150 text-destructive hover:bg-destructive/10 disabled:opacity-50"
            >
              মেমো সরান
            </button>
          </div>
        </div>
      ) : (
        <label
          htmlFor={inputId}
          className={cn(
            "mt-1.5 flex min-h-11 w-full cursor-pointer items-center justify-center gap-2 rounded-xl border border-dashed border-border bg-muted/30 px-4 py-3 text-sm font-medium active:scale-[0.98] transition-all duration-150 text-muted-foreground hover:bg-accent",
            (disabled || busy) && "pointer-events-none opacity-50",
          )}
        >
          <ImagePlus aria-hidden className="size-4" />
          {busy ? "ছবি তৈরি হচ্ছে…" : "মেমোর ছবি যোগ করুন"}
        </label>
      )}
      {error && (
        <p id={`${inputId}-err`} role="alert" className="mt-1 text-xs font-medium text-destructive">
          {error}
        </p>
      )}
    </div>
  );
}

/** Full-screen মেমো viewer: Escape / backdrop / close button. */
export function ReceiptLightbox({
  src,
  title = "মেমো",
  onClose,
}: {
  src: string;
  title?: string;
  onClose: () => void;
}) {
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [onClose]);

  return (
    <div
      className="animate-backdrop-in fixed inset-0 z-50 flex items-center justify-center bg-black/80 p-4"
      onClick={onClose}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-label={title}
        className="animate-slide-in-bottom min-w-0 max-w-full"
        onClick={(e) => e.stopPropagation()}
      >
        {/* eslint-disable-next-line @next/next/no-img-element -- data URL receipt */}
        <img
          src={src}
          alt={title}
          className="max-h-[85dvh] w-auto max-w-full rounded-2xl object-contain"
        />
        <button
          type="button"
          onClick={onClose}
          className="mx-auto mt-3 flex min-h-11 w-full items-center justify-center gap-1.5 rounded-xl bg-white px-5 font-semibold sm:w-auto active:scale-[0.98] transition-all duration-150 text-black"
        >
          <X aria-hidden className="size-4" /> বন্ধ করুন
        </button>
      </div>
    </div>
  );
}

/** Fetch a receipt on demand (list payloads carry only hasReceipt). */
export async function fetchReceiptImage(url: string): Promise<string | null> {
  const res = await fetch(url, { credentials: "same-origin", cache: "no-store" });
  if (!res.ok) throw new Error("মেমো লোড হয়নি");
  const data = (await res.json()) as { receiptImage: string | null };
  return data.receiptImage;
}

/** "মেমো দেখুন" chip; lazy-fetches via fetchUrl when src isn't in payload. */
export function ReceiptChip({
  src, fetchUrl, title,
}: {
  src?: string | null; fetchUrl?: string; title?: string;
}) {
  const [open, setOpen] = useState(false);
  const [loaded, setLoaded] = useState<string | null>(src ?? null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const onClick = async () => {
    if (loaded) { setOpen(true); return; }
    if (!fetchUrl || busy) return;
    setBusy(true); setError("");
    try {
      const img = await fetchReceiptImage(fetchUrl);
      if (img) { setLoaded(img); setOpen(true); }
      else setError("মেমো পাওয়া যায়নি");
    } catch { setError("মেমো লোড হয়নি — আবার চেষ্টা করুন"); }
    finally { setBusy(false); }
  };
  return (
    <>
      <button
        type="button"
        onClick={() => void onClick()}
        disabled={busy}
        className="flex h-8 items-center gap-1.5 whitespace-nowrap rounded-lg px-2.5 text-xs font-semibold text-sky-700 transition-transform duration-100 hover:bg-sky-500/10 active:scale-[0.97] disabled:opacity-60 dark:text-sky-300"
      >
        <ReceiptText aria-hidden className="size-3.5" />
        {busy ? "লোড হচ্ছে…" : "মেমো দেখুন"}
      </button>
      {error && <span role="alert" className="text-xs font-medium text-destructive">{error}</span>}
      {open && loaded && (
        <ReceiptLightbox src={loaded} title={title} onClose={() => setOpen(false)} />
      )}
    </>
  );
}
