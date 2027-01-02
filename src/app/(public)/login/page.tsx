"use client";

import {
  createUserWithEmailAndPassword,
  signInWithEmailAndPassword,
  signInWithPopup,
  updateProfile,
  type UserCredential,
} from "firebase/auth";
import { useRouter, useSearchParams } from "next/navigation";
import { Suspense, useState, type FormEvent } from "react";
import { z } from "zod";
import { getFirebaseAuth, getGoogleProvider } from "@/lib/firebase-client";
import { mapFirebaseAuthError } from "@/lib/firebase-errors";
import { sanitizeRedirectPath } from "@/lib/redirect";
import { useAuth } from "@/components/providers/AppProviders";

const loginSchema = z.object({
  email: z.string().email("সঠিক ইমেইল ঠিকানা দিন"),
  password: z.string().min(6, "পাসওয়ার্ড অন্তত ৬ অক্ষরের হতে হবে"),
});
const signupSchema = loginSchema.extend({
  name: z.string().min(2, "নাম অন্তত ২ অক্ষরের হতে হবে"),
});


/** Server session errors already carry a Bengali message; Firebase
 *  client errors carry a code that mapFirebaseAuthError translates. */
function displayLoginError(err: unknown): string {
  if (err instanceof Error && /[\u0980-\u09FF]/.test(err.message)) return err.message;
  return mapFirebaseAuthError(err);
}

function LoginForm() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const { refreshUser } = useAuth();
  const [tab, setTab] = useState<"login" | "signup">("login");
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  async function exchangeSession(credential: UserCredential) {
    const idToken = await credential.user.getIdToken();
    const res = await fetch("/api/auth/session", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      credentials: "same-origin", cache: "no-store",
      body: JSON.stringify({ idToken }),
    });
    if (!res.ok) {
      // Surface the server's Bengali error message instead of hiding it.
      let message = "লগইনে সমস্যা হয়েছে, আবার চেষ্টা করুন";
      try {
        const data = (await res.json()) as { error?: { message?: string } };
        if (data.error?.message) message = data.error.message;
      } catch {
        // Non-JSON error body: keep the generic Bengali fallback.
      }
      throw new Error(message);
    }
    await refreshUser();
    router.replace(sanitizeRedirectPath(searchParams.get("next")));
    router.refresh();
  }

  async function handleGoogle() {
    setError(null);
    setBusy(true);
    try {
      const credential = await signInWithPopup(getFirebaseAuth(), getGoogleProvider());
      await exchangeSession(credential);
    } catch (err) {
      setError(displayLoginError(err));
    } finally {
      setBusy(false);
    }
  }

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    setError(null);
    const parsed =
      tab === "signup"
        ? signupSchema.safeParse({ name, email, password })
        : loginSchema.safeParse({ email, password });
    if (!parsed.success) {
      setError(parsed.error.issues[0]?.message ?? "তথ্য সঠিক নয়");
      return;
    }
    setBusy(true);
    try {
      const auth = getFirebaseAuth();
      const credential =
        tab === "signup"
          ? await createUserWithEmailAndPassword(auth, email, password)
          : await signInWithEmailAndPassword(auth, email, password);
      if (tab === "signup" && name.trim()) {
        await updateProfile(credential.user, { displayName: name.trim() });
      }
      await exchangeSession(credential);
    } catch (err) {
      setError(displayLoginError(err));
    } finally {
      setBusy(false);
    }
  }

  const inputClass =
    "min-h-11 w-full rounded-xl border border-input bg-background px-3.5 text-base outline-none focus:ring-2 focus:ring-ring";

  return (
    <main className="mx-auto flex min-h-dvh w-full max-w-md flex-col overflow-y-auto px-4 py-4">
      <div className="my-auto rounded-2xl border bg-card px-5 py-6 shadow-md sm:p-8">
        <div className="flex flex-col items-center">
          <span aria-hidden className="flex size-14 items-center justify-center rounded-2xl bg-emerald-600 text-2xl font-bold text-white shadow-md shadow-emerald-600/25">M</span>
          <h1 className="mt-4 text-center text-3xl font-bold">Messmeal</h1>
          <p className="mt-1 text-center text-muted-foreground">মেসের মিল ও খরচের হিসাব</p>
        </div>

        <button type="button" onClick={handleGoogle} disabled={busy}
          className="mt-8 flex min-h-11 w-full items-center justify-center gap-3 rounded-xl border bg-card px-4 font-semibold active:scale-[0.98] transition-all duration-150 shadow-xs hover:bg-accent disabled:opacity-60">
          <svg aria-hidden viewBox="0 0 24 24" className="size-5">
            <path fill="#4285F4" d="M23.5 12.3c0-.9-.1-1.5-.3-2.2H12v4.3h6.5c-.1 1.1-.8 2.7-2.4 3.8l3.7 2.9c2.3-2.1 3.7-5.1 3.7-8.8z"/>
            <path fill="#34A853" d="M12 24c3.2 0 5.9-1.1 7.9-2.9l-3.7-2.9c-1 .7-2.4 1.2-4.2 1.2-3.2 0-5.9-2.1-6.8-5L1.3 17.3C3.3 21.3 7.3 24 12 24z"/>
            <path fill="#FBBC05" d="M5.2 14.4c-.2-.7-.4-1.5-.4-2.4s.1-1.7.4-2.4L1.3 6.7C.5 8.3 0 10.1 0 12s.5 3.7 1.3 5.3l3.9-2.9z"/>
            <path fill="#EA4335" d="M12 4.7c1.8 0 3 .8 3.7 1.4l3.3-3.2C17.9 1.1 15.2 0 12 0 7.3 0 3.3 2.7 1.3 6.7l3.9 2.9c.9-2.8 3.6-4.9 6.8-4.9z"/>
          </svg>
          Google দিয়ে লগইন করুন
        </button>

        <div className="my-6 flex items-center gap-3 text-sm text-muted-foreground">
          <span className="h-px flex-1 bg-border" /> অথবা ইমেইল দিয়ে <span className="h-px flex-1 bg-border" />
        </div>

        <div className="mb-4 grid grid-cols-2 rounded-xl bg-muted p-1" role="tablist">
          {(["login", "signup"] as const).map((t) => (
            <button key={t} type="button" role="tab" aria-selected={tab === t} onClick={() => setTab(t)}
              className={`min-h-10 rounded-xl px-3 font-medium ${tab === t ? "bg-card shadow-xs" : "text-muted-foreground"}`}>
              {t === "login" ? "লগইন" : "নতুন অ্যাকাউন্ট"}
            </button>
          ))}
        </div>

        <form onSubmit={handleSubmit} className="flex flex-col gap-3">
          {tab === "signup" && (
            <label className="flex flex-col gap-1 text-sm font-medium">নাম
              <input className={inputClass} value={name} onChange={(e) => setName(e.target.value)} autoComplete="name" />
            </label>
          )}
          <label className="flex flex-col gap-1 text-sm font-medium">ইমেইল
            <input className={inputClass} type="email" value={email} onChange={(e) => setEmail(e.target.value)} autoComplete="email" />
          </label>
          <label className="flex flex-col gap-1 text-sm font-medium">পাসওয়ার্ড
            <input className={inputClass} type="password" value={password} onChange={(e) => setPassword(e.target.value)}
              autoComplete={tab === "signup" ? "new-password" : "current-password"} />
          </label>
          {error && <p role="alert" className="rounded-xl bg-destructive/10 px-3 py-2 text-sm text-destructive">{error}</p>}
          <button type="submit" disabled={busy}
            className="mt-1 min-h-11 w-full rounded-xl bg-emerald-600 px-4 font-semibold active:scale-[0.98] transition-all duration-150 text-white shadow-xs hover:bg-emerald-700 disabled:opacity-60">
            {busy ? "অপেক্ষা করুন…" : tab === "login" ? "লগইন করুন" : "অ্যাকাউন্ট তৈরি করুন"}
          </button>
        </form>
      </div>
    </main>
  );
}

export default function LoginPage() {
  return (
    <Suspense>
      <LoginForm />
    </Suspense>
  );
}
