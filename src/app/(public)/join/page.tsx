"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useState, type FormEvent } from "react";
import { useAuth } from "@/components/providers/AppProviders";

export default function JoinPage() {
  const router = useRouter();
  const { user, isLoading } = useAuth();
  const [code, setCode] = useState("");

  useEffect(() => {
    if (!isLoading && !user) router.replace("/login?next=/join");
  }, [isLoading, user, router]);

  const submit = (e: FormEvent) => {
    e.preventDefault();
    if (code.trim()) router.push(`/join/${encodeURIComponent(code.trim().toUpperCase())}`);
  };

  if (isLoading || !user) {
    return <main className="flex min-h-screen items-center justify-center">লোড হচ্ছে…</main>;
  }
  return (
    <main className="mx-auto flex min-h-screen w-full max-w-md flex-col justify-center px-5"><div className="rounded-2xl border border-border/80 bg-card p-6 shadow-[0_1px_2px_rgba(0,0,0,0.03)]"><span className="mb-4 flex size-11 items-center justify-center rounded-xl bg-emerald-600 font-bold text-white">M</span><p className="mb-3 font-bold">Messmeal</p>
      <h1 className="text-2xl font-bold">মেসে যোগ দিন</h1>
      <p className="mt-1 text-sm text-muted-foreground">ইনভাইট বা ক্লেইম কোডটি বসান।</p>
      <form onSubmit={submit} className="mt-5 flex flex-col gap-3">
        <input aria-label="কোড" value={code} onChange={(e) => setCode(e.target.value.toUpperCase())}
          placeholder="কোড" minLength={6} maxLength={20} required
          className="min-h-11 rounded-xl border bg-background px-3 uppercase outline-none focus:border-emerald-500" />
        <button type="submit" className="flex min-h-11 w-full items-center justify-center rounded-xl bg-emerald-600 px-4 font-semibold text-white active:scale-[0.98] transition-all duration-150">
          এগিয়ে যান
        </button>
      </form>
      <div className="mt-4 flex items-center justify-center gap-4 text-sm font-medium text-muted-foreground">
        <Link href="/" className="hover:underline">হোমে ফিরুন</Link>
        <Link href="/login?next=/join" className="hover:underline">লগইন করুন</Link>
      </div></div>
    </main>
  );
}
