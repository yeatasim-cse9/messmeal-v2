"use client";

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
    <main className="mx-auto flex min-h-screen w-full max-w-md flex-col justify-center px-5">
      <h1 className="text-2xl font-bold">মেসে যোগ দিন</h1>
      <p className="mt-1 text-sm text-muted-foreground">ইনভাইট বা ক্লেইম কোডটি বসান।</p>
      <form onSubmit={submit} className="mt-5 flex flex-col gap-3">
        <input aria-label="কোড" value={code} onChange={(e) => setCode(e.target.value.toUpperCase())}
          placeholder="কোড" minLength={6} maxLength={20} required
          className="rounded-md border bg-background px-3 py-2.5 uppercase outline-none focus:ring-2 focus:ring-ring" />
        <button type="submit" className="rounded-md bg-primary px-4 py-2.5 font-semibold text-primary-foreground">
          এগিয়ে যান
        </button>
      </form>
    </main>
  );
}
