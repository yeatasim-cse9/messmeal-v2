"use client";

import { useQueryClient } from "@tanstack/react-query";
import { useParams, useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { useAuth } from "@/components/providers/AppProviders";

export default function JoinCodePage() {
  const router = useRouter();
  const params = useParams<{ code: string }>();
  const code = decodeURIComponent(params.code ?? "").toUpperCase();
  const { user, isLoading } = useAuth();
  const queryClient = useQueryClient();
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (!isLoading && !user) {
      router.replace(`/login?next=${encodeURIComponent(`/join/${code}`)}`);
    }
  }, [isLoading, user, router, code]);

  const join = async () => {
    setBusy(true); setError(null);
    try {
      const res = await fetch("/api/messes/join", {
        method: "POST", credentials: "same-origin",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ code, mode: "auto" }),
      });
      if (!res.ok) {
        const data = (await res.json().catch(() => null)) as { error?: { message?: string } } | null;
        throw new Error(data?.error?.message ?? "কোডটি সঠিক নয় বা মেয়াদ শেষ হয়ে গেছে");
      }
      await queryClient.invalidateQueries({ queryKey: ["messes"] });
      router.replace("/dashboard");
      router.refresh();
    } catch (err) {
      setError(err instanceof Error ? err.message : "কিছু ভুল হয়েছে");
    } finally { setBusy(false); }
  };

  if (isLoading || !user) {
    return <main className="flex min-h-screen items-center justify-center">লোড হচ্ছে…</main>;
  }
  return (
    <main className="mx-auto flex min-h-screen w-full max-w-md flex-col justify-center px-5">
      <h1 className="text-2xl font-bold">মেসে যোগ দেবেন?</h1>
      <p className="mt-2 text-sm text-muted-foreground">
        কোড: <span className="font-mono font-semibold text-foreground">{code}</span>
      </p>
      {error && <p role="alert" className="mt-4 rounded-md bg-destructive/10 px-3 py-2 text-sm text-destructive">{error}</p>}
      <button type="button" onClick={join} disabled={busy}
        className="mt-5 rounded-md bg-primary px-4 py-2.5 font-semibold text-primary-foreground disabled:opacity-60">
        হ্যাঁ, যোগ দিন
      </button>
      <button type="button" onClick={() => router.replace("/dashboard")}
        className="mt-2 rounded-md border px-4 py-2.5 font-medium hover:bg-accent">
        এখন না
      </button>
    </main>
  );
}
