"use client";

import { useQuery, useQueryClient } from "@tanstack/react-query";
import Link from "next/link";
import { useParams, useRouter } from "next/navigation";
import { useState } from "react";
import { AlertCircle, CheckCircle2, Home, LayoutDashboard, LogIn, Users } from "lucide-react";
import { useAuth } from "@/components/providers/AppProviders";
import { Skeleton } from "@/components/ui/Skeleton";

interface JoinPreview {
  kind: "claim" | "invite";
  messName: string;
  memberName?: string | null;
  role?: string | null;
  alreadyMember?: boolean;
}

const ROLE_LABEL: Record<string, string> = {
  manager: "ম্যানেজার",
  co_manager: "কো-ম্যানেজার",
  member: "সদস্য",
};

async function fetchPreview(code: string): Promise<JoinPreview> {
  const res = await fetch(
    `/api/messes/join/preview?code=${encodeURIComponent(code)}`,
    { credentials: "same-origin", cache: "no-store" },
  );
  const data = (await res.json().catch(() => null)) as
    | (JoinPreview & { preview?: JoinPreview; error?: { message?: string } })
    | null;
  if (!res.ok) {
    throw new Error(
      data?.error?.message ?? "কোডটি সঠিক নয় বা মেয়াদ শেষ হয়ে গেছে",
    );
  }
  // Contract is the preview bare; tolerate a `{ preview }` envelope too.
  return data?.preview ?? (data as JoinPreview);
}

function Brand() {
  return (
    <div className="flex min-w-0 items-center justify-center gap-2.5">
      <span
        aria-hidden
        className="flex size-11 shrink-0 items-center justify-center rounded-2xl bg-emerald-600 text-xl font-bold text-white shadow-md shadow-emerald-600/25"
      >
        M
      </span>
      <span className="min-w-0 text-left">
        <span className="block truncate text-lg font-bold leading-tight">Messmeal</span>
        <span className="block text-xs text-muted-foreground">
          মেসের হিসাব, গরমিল ছাড়া
        </span>
      </span>
    </div>
  );
}

function JoinSkeleton() {
  return (
    <main className="mx-auto flex min-h-screen w-full min-w-0 max-w-md flex-col justify-center px-4 py-8">
      <div
        className="min-w-0 rounded-2xl border bg-card p-6 shadow-xs"
        role="status"
        aria-label="লোড হচ্ছে"
      >
        <div className="flex items-center justify-center gap-2.5">
          <Skeleton className="size-11 rounded-2xl" />
          <div className="space-y-1.5">
            <Skeleton className="h-5 w-28" />
            <Skeleton className="h-3 w-36" />
          </div>
        </div>
        <Skeleton className="mx-auto mt-6 h-7 w-44 max-w-full rounded-xl" />
        <Skeleton className="mx-auto mt-5 h-6 w-56 max-w-full" />
        <Skeleton className="mt-3 h-4 w-full" />
        <Skeleton className="mt-2 h-4 w-5/6" />
        <Skeleton className="mt-2 h-4 w-2/3" />
        <Skeleton className="mt-6 h-11 w-full rounded-xl" />
        <Skeleton className="mt-2 h-11 w-full rounded-xl" />
      </div>
    </main>
  );
}

export default function JoinCodePage() {
  const router = useRouter();
  const params = useParams<{ code: string }>();
  const code = decodeURIComponent(params.code ?? "").toUpperCase();
  const { user, isLoading: authLoading } = useAuth();
  const queryClient = useQueryClient();
  const [joinError, setJoinError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  // Preview loads logged out too, so the invitee sees whose mess/profile
  // this is before being asked to log in.
  const {
    data: preview,
    isLoading: previewLoading,
    error: previewError,
    refetch,
  } = useQuery({
    queryKey: ["join-preview", code],
    enabled: !!code,
    queryFn: () => fetchPreview(code),
    retry: false,
  });

  const join = async () => {
    setBusy(true);
    setJoinError(null);
    try {
      const res = await fetch("/api/messes/join", {
        method: "POST",
        credentials: "same-origin", cache: "no-store",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ code, mode: "auto" }),
      });
      if (!res.ok) {
        const data = (await res.json().catch(() => null)) as {
          error?: { message?: string };
        } | null;
        throw new Error(
          data?.error?.message ?? "কোডটি সঠিক নয় বা মেয়াদ শেষ হয়ে গেছে",
        );
      }
      await queryClient.invalidateQueries({ queryKey: ["messes"] });
      router.replace("/dashboard");
      router.refresh();
    } catch (err) {
      setJoinError(err instanceof Error ? err.message : "কিছু একটা ভুল হয়েছে");
    } finally {
      setBusy(false);
    }
  };

  if (previewLoading || (authLoading && !previewError)) return <JoinSkeleton />;

  if (previewError || !preview) {
    return (
      <main className="mx-auto flex min-h-screen w-full min-w-0 max-w-md flex-col justify-center px-4 py-8">
        <div className="min-w-0 rounded-2xl border bg-card p-6 text-center shadow-xs">
          <Brand />
          <span className="mx-auto mt-6 flex size-12 items-center justify-center rounded-full bg-rose-500/10 text-rose-700 dark:text-rose-400">
            <AlertCircle aria-hidden className="size-6" />
          </span>
          <h1 className="mt-3 text-xl font-bold">লিংকটি কাজ করছে না</h1>
          <p className="mx-auto mt-2 max-w-sm break-words text-sm text-muted-foreground">
            {(previewError as Error | null)?.message ??
              "কোডটি সঠিক নয় বা মেয়াদ শেষ হয়ে গেছে। যিনি লিংকটি পাঠিয়েছেন, তাঁর কাছ থেকে নতুন লিংক নিন।"}
          </p>
          <div className="mt-5 grid min-w-0 gap-2">
            <button
              type="button"
              onClick={() => void refetch()}
              className="inline-flex min-h-11 items-center justify-center rounded-xl border px-4 text-sm font-semibold active:scale-[0.98] transition-all duration-150 hover:bg-accent"
            >
              আবার চেষ্টা করুন
            </button>
            <Link
              href="/dashboard"
              className="inline-flex min-h-11 items-center justify-center gap-1.5 rounded-xl bg-emerald-600 px-4 text-sm font-semibold active:scale-[0.98] transition-all duration-150 text-white shadow-xs"
            >
              <LayoutDashboard aria-hidden className="size-4" />
              ড্যাশবোর্ডে যান
            </Link>
            <Link
              href="/"
              className="inline-flex min-h-11 items-center justify-center gap-1.5 rounded-xl border px-4 text-sm font-semibold active:scale-[0.98] transition-all duration-150 hover:bg-accent"
            >
              <Home aria-hidden className="size-4" />
              হোমে যান
            </Link>
          </div>
        </div>
      </main>
    );
  }

  const isClaim = preview.kind === "claim";
  const memberName = preview.memberName?.trim() || null;
  const roleLabel = preview.role
    ? (ROLE_LABEL[preview.role] ?? preview.role)
    : null;
  const confirmLabel = busy
    ? "যোগ দেওয়া হচ্ছে…"
    : isClaim && memberName
      ? `হ্যাঁ আমিই ${memberName}—যোগ দিন`
      : "হ্যাঁ মেসে যোগ দিন";

  return (
    <main className="mx-auto flex min-h-screen w-full min-w-0 max-w-md flex-col justify-center px-4 py-8">
      <div className="min-w-0 rounded-2xl border bg-card p-6 shadow-xs">
        <Brand />

        <div className="mt-6 flex min-w-0 justify-center">
          <span className="inline-flex min-h-10 max-w-full items-center gap-1.5 rounded-xl bg-emerald-500/10 px-3.5 text-sm font-semibold active:scale-[0.98] transition-all duration-150 text-emerald-700 dark:text-emerald-400">
            <Users aria-hidden className="size-4 shrink-0" />
            <span className="min-w-0 truncate">{preview.messName}</span>
          </span>
        </div>

        <h1 className="mt-4 text-center text-2xl font-bold">
          {isClaim ? "মেসে স্বাগতম!" : "মেসে যোগ দেওয়ার আমন্ত্রণ"}
        </h1>
        <p className="mx-auto mt-2 max-w-sm text-center text-sm leading-relaxed text-muted-foreground">
          {isClaim ? (
            <>
              আপনাকে{" "}
              <strong className="font-semibold text-foreground">
                “{memberName ?? "সদস্য"}”
              </strong>
              {roleLabel ? ` (${roleLabel})` : ""} হিসেবে{" "}
              <strong className="font-semibold text-foreground">
                “{preview.messName}”
              </strong>{" "}
              মেসে যোগ করা হয়েছে। নিচে নিশ্চিত করলেই আপনার অ্যাকাউন্ট এই
              সদস্য প্রোফাইলের সঙ্গে যুক্ত হয়ে যাবে এবং মেসের হিসাব দেখতে
              পারবেন।
            </>
          ) : (
            <>
              আপনাকে{" "}
              <strong className="font-semibold text-foreground">
                “{preview.messName}”
              </strong>{" "}
              মেসে যোগ দেওয়ার আমন্ত্রণ জানানো হয়েছে। যোগ দিলে আপনি এই
              মেসের সদস্য হিসেবে যুক্ত হবেন এবং মিল, খরচ ও বিলের হিসাব
              দেখতে পারবেন।
            </>
          )}
        </p>

        {joinError && (
          <p
            role="alert"
            className="mt-4 break-words rounded-xl bg-destructive/10 px-3.5 py-2.5 text-sm font-medium text-destructive"
          >
            {joinError}
          </p>
        )}

        {preview.alreadyMember ? (
          <>
            <p className="mt-4 text-center text-sm font-semibold">
              আপনি ইতিমধ্যেই এই মেসের সদস্য
            </p>
            <Link
              href="/dashboard"
              className="mt-4 flex min-h-11 w-full min-w-0 items-center justify-center gap-1.5 rounded-xl bg-emerald-600 px-4 text-sm font-semibold active:scale-[0.98] transition-all duration-150 text-white shadow-xs"
            >
              <LayoutDashboard aria-hidden className="size-4 shrink-0" />
              ড্যাশবোর্ডে যান
            </Link>
          </>
        ) : user ? (
          <>
            <div className="mt-5 flex min-w-0 justify-center">
              <span className="inline-flex min-h-10 max-w-full items-center gap-2 rounded-xl border bg-muted/50 px-3.5 text-sm">
                <span
                  aria-hidden
                  className="flex size-6 shrink-0 items-center justify-center rounded-full bg-emerald-600 text-xs font-bold text-white"
                >
                  {(user.name ?? user.email ?? "?").slice(0, 1)}
                </span>
                <span className="min-w-0 truncate">
                  <span className="font-semibold">{user.name ?? user.email}</span>
                  {user.name && user.email ? (
                    <span className="text-muted-foreground"> · {user.email}</span>
                  ) : null}
                </span>
              </span>
            </div>
            <p className="mt-2 text-center text-xs text-muted-foreground">
              এই অ্যাকাউন্ট দিয়েই যোগ দেওয়া হবে
            </p>
            <button
              type="button"
              onClick={() => void join()}
              disabled={busy}
              className="mt-4 flex min-h-11 w-full min-w-0 items-center justify-center gap-1.5 rounded-xl bg-emerald-600 px-4 text-sm font-semibold active:scale-[0.98] transition-all duration-150 text-white shadow-xs disabled:opacity-50"
            >
              <CheckCircle2 aria-hidden className="size-4 shrink-0" />
              <span className="min-w-0 break-words">{confirmLabel}</span>
            </button>
          </>
        ) : (
          <>
            <Link
              href={`/login?next=${encodeURIComponent(`/join/${code}`)}`}
              className="mt-5 flex min-h-11 w-full min-w-0 items-center justify-center gap-1.5 rounded-xl bg-emerald-600 px-4 text-sm font-semibold active:scale-[0.98] transition-all duration-150 text-white shadow-xs"
            >
              <LogIn aria-hidden className="size-4 shrink-0" />
              লগইন করে যোগ দিন
            </Link>
            <p className="mt-2 text-center text-xs text-muted-foreground">
              লগইন শেষে আবার এই পেজেই ফিরে আসবেন
            </p>
          </>
        )}

        <button
          type="button"
          disabled={busy}
          onClick={() => router.replace(user ? "/dashboard" : "/")}
          className="mt-2 min-h-11 w-full rounded-xl border px-4 text-sm font-semibold active:scale-[0.98] transition-all duration-150 hover:bg-accent disabled:opacity-50"
        >
          এখন না
        </button>

        <p className="mt-4 text-center text-xs text-muted-foreground">
          কোড: <span className="break-all font-mono font-semibold">{code}</span>
        </p>
      </div>
    </main>
  );
}
