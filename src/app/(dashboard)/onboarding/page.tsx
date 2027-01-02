"use client";

import { useQueryClient } from "@tanstack/react-query";
import { useRouter } from "next/navigation";
import { useState, type FormEvent } from "react";
import { useMess } from "@/components/providers/MessProvider";
import type { PublicMess } from "@/lib/mess-types";

async function apiError(res: Response): Promise<string> {
  try {
    const data = (await res.json()) as { error?: { message?: string } };
    return data.error?.message ?? "কিছু ভুল হয়েছে, আবার চেষ্টা করুন";
  } catch {
    return "কিছু ভুল হয়েছে, আবার চেষ্টা করুন";
  }
}

export default function OnboardingPage() {
  const router = useRouter();
  const queryClient = useQueryClient();
  const { setActiveMessId } = useMess();
  const [name, setName] = useState("");
  const [code, setCode] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const finish = async (mess: PublicMess) => {
    await queryClient.invalidateQueries({ queryKey: ["messes"] });
    setActiveMessId(mess.id);
    router.replace("/dashboard");
    router.refresh();
  };

  const create = async (e: FormEvent) => {
    e.preventDefault();
    setBusy(true); setError(null);
    try {
      const res = await fetch("/api/messes", {
        method: "POST", credentials: "same-origin", cache: "no-store",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ name: name.trim() }),
      });
      if (!res.ok) throw new Error(await apiError(res));
      const data = (await res.json()) as { mess: PublicMess };
      await finish(data.mess);
    } catch (err) {
      setError(err instanceof Error ? err.message : "কিছু ভুল হয়েছে");
    } finally { setBusy(false); }
  };

  const join = async (e: FormEvent) => {
    e.preventDefault();
    setBusy(true); setError(null);
    try {
      const res = await fetch("/api/messes/join", {
        method: "POST", credentials: "same-origin", cache: "no-store",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ code: code.trim(), mode: "auto" }),
      });
      if (!res.ok) throw new Error(await apiError(res));
      const data = (await res.json()) as { mess: PublicMess };
      await finish(data.mess);
    } catch (err) {
      setError(err instanceof Error ? err.message : "কিছু ভুল হয়েছে");
    } finally { setBusy(false); }
  };

  const inputCls = "min-h-11 w-full min-w-0 max-w-full rounded-xl border bg-background px-3 py-2.5 text-sm outline-none focus:ring-2 focus:ring-ring";
  const btnCls = "flex min-h-11 w-full items-center justify-center rounded-xl bg-primary px-4 py-2.5 font-semibold text-primary-foreground transition-all duration-150 active:scale-[0.98] disabled:opacity-60";

  return (
    <div className="mx-auto max-w-3xl">
      <h1 className="text-2xl font-bold">শুরু করুন</h1>
      <p className="mt-1 text-sm text-muted-foreground">নতুন মেস তৈরি করুন, অথবা কোড দিয়ে আগের মেসে যোগ দিন।</p>
      {error && <p role="alert" className="mt-4 rounded-xl bg-destructive/10 px-3 py-2 text-sm text-destructive">{error}</p>}
      <div className="mt-6 grid gap-4 sm:grid-cols-2">
        <form onSubmit={create} className="rounded-2xl border bg-card p-5 text-card-foreground">
          <h2 className="font-semibold">নতুন মেস তৈরি করুন</h2>
          <p className="mt-1 text-sm text-muted-foreground">আপনি হবেন ম্যানেজার, ইনভাইট কোড পেয়ে যাবেন।</p>
          <input aria-label="মেসের নাম" value={name} onChange={(e) => setName(e.target.value)}
            placeholder="যেমন: বরিশাল ব্যাচেলর মেস" minLength={2} maxLength={60} required className={`${inputCls} mt-4`} />
          <button type="submit" disabled={busy} className={`${btnCls} mt-3`}>মেস তৈরি করুন</button>
        </form>
        <form onSubmit={join} className="rounded-2xl border bg-card p-5 text-card-foreground">
          <h2 className="font-semibold">ইনভাইট / ক্লেইম কোড দিয়ে যোগ দিন</h2>
          <p className="mt-1 text-sm text-muted-foreground">ম্যানেজারের দেওয়া কোডটি বসান।</p>
          <input aria-label="ইনভাইট বা ক্লেইম কোড" value={code} onChange={(e) => setCode(e.target.value.toUpperCase())}
            placeholder="কোড" minLength={6} maxLength={20} required className={`${inputCls} mt-4 uppercase`} />
          <button type="submit" disabled={busy} className={`${btnCls} mt-3`}>যোগ দিন</button>
        </form>
      </div>
    </div>
  );
}
