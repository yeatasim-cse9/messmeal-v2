"use client";

import { WifiOff } from "lucide-react";

export default function OfflinePage() {
  return (
    <main className="flex min-h-screen flex-col items-center justify-center gap-4 bg-background px-6 text-center">
      <span className="flex size-16 items-center justify-center rounded-full bg-accent text-primary">
        <WifiOff className="size-8" />
      </span>
      <h1 className="text-2xl font-bold text-foreground">ইন্টারনেট সংযোগ নেই</h1>
      <p className="max-w-sm text-muted-foreground">
        আপনি এখন অফলাইনে আছেন। সংযোগ ফিরলে হিসাব আবার সিঙ্ক হবে — আপনার
        ডেটা সার্ভারে সুরক্ষিত আছে।
      </p>
      <button
        type="button"
        onClick={() => window.location.reload()}
        className="min-h-11 w-full max-w-sm rounded-xl bg-primary px-5 py-2.5 font-semibold text-primary-foreground transition active:scale-[0.98] hover:opacity-90 sm:w-auto"
      >
        আবার চেষ্টা করুন
      </button>
    </main>
  );
}
