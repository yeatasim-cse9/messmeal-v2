"use client";

import { LayoutDashboard, RefreshCw, TriangleAlert } from "lucide-react";
import Link from "next/link";
import { useEffect } from "react";

export default function ErrorPage({
  error,
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  useEffect(() => {
    // Server-side logs carry the details; the client only notes the digest.
    console.error("[messmeal] page error", error.digest ?? error.message);
  }, [error]);

  return (
    <main className="flex min-h-[70vh] items-center justify-center px-4 py-10">
      <div className="w-full max-w-md min-w-0 rounded-2xl border bg-card p-6 text-center shadow-xs">
        <span className="mx-auto flex size-12 items-center justify-center rounded-full bg-amber-500/10 text-amber-600 dark:text-amber-400">
          <TriangleAlert aria-hidden className="size-6" />
        </span>
        <h1 className="mt-4 text-xl font-bold">কিছু একটা সমস্যা হয়েছে</h1>
        <p className="mt-2 text-sm text-muted-foreground">
          চিন্তা করবেন না — আপনার হিসাব সার্ভারে নিরাপদে আছে। আবার চেষ্টা করুন,
          অথবা ড্যাশবোর্ডে ফিরে যান।
        </p>
        <div className="mt-5 flex flex-wrap justify-center gap-2">
          <button
            type="button"
            onClick={reset}
            className="inline-flex min-h-11 items-center gap-1.5 rounded-xl bg-emerald-600 px-5 text-sm font-semibold active:scale-[0.98] transition-all duration-150 text-white shadow-xs hover:bg-emerald-700"
          >
            <RefreshCw aria-hidden className="size-4" />
            আবার চেষ্টা করুন
          </button>
          <Link
            href="/dashboard"
            className="inline-flex min-h-11 items-center gap-1.5 rounded-xl border bg-card px-5 text-sm font-semibold active:scale-[0.98] transition-all duration-150 hover:bg-accent"
          >
            <LayoutDashboard aria-hidden className="size-4" />
            ড্যাশবোর্ডে ফিরুন
          </Link>
        </div>
      </div>
    </main>
  );
}
