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
      credentials: "same-origin",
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
    "w-full rounded-md border border-input bg-background px-3 py-2.5 text-base outline-none focus:ring-2 focus:ring-ring";

  return (
    <main className="mx-auto flex min-h-screen w-full max-w-sm flex-col justify-center px-5 py-10">
      <h1 className="text-center text-3xl font-bold">Messmeal</h1>
      <p className="mt-1 text-center text-muted-foreground">
        মেসের মিল ও খরচের হিসাব
      </p>

      <button
        type="button"
        onClick={handleGoogle}
        disabled={busy}
        className="mt-8 w-full rounded-md bg-primary px-4 py-3 font-semibold text-primary-foreground disabled:opacity-60"
      >
        Google দিয়ে লগইন করুন
      </button>

      <div className="my-6 flex items-center gap-3 text-sm text-muted-foreground">
        <span className="h-px flex-1 bg-border" />
        অথবা ইমেইল দিয়ে
        <span className="h-px flex-1 bg-border" />
      </div>

      <div className="mb-4 grid grid-cols-2 rounded-md bg-muted p-1" role="tablist">
        {(["login", "signup"] as const).map((t) => (
          <button
            key={t}
            type="button"
            role="tab"
            aria-selected={tab === t}
            onClick={() => setTab(t)}
            className={`rounded px-3 py-2 font-medium ${tab === t ? "bg-background shadow-sm" : "text-muted-foreground"}`}
          >
            {t === "login" ? "লগইন" : "নতুন অ্যাকাউন্ট"}
          </button>
        ))}
      </div>

      <form onSubmit={handleSubmit} className="flex flex-col gap-3">
        {tab === "signup" && (
          <label className="flex flex-col gap-1 text-sm font-medium">
            নাম
            <input className={inputClass} value={name} onChange={(e) => setName(e.target.value)} autoComplete="name" />
          </label>
        )}
        <label className="flex flex-col gap-1 text-sm font-medium">
          ইমেইল
          <input className={inputClass} type="email" value={email} onChange={(e) => setEmail(e.target.value)} autoComplete="email" />
        </label>
        <label className="flex flex-col gap-1 text-sm font-medium">
          পাসওয়ার্ড
          <input
            className={inputClass}
            type="password"
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            autoComplete={tab === "signup" ? "new-password" : "current-password"}
          />
        </label>
        {error && (
          <p role="alert" className="rounded-md bg-destructive/10 px-3 py-2 text-sm text-destructive">
            {error}
          </p>
        )}
        <button
          type="submit"
          disabled={busy}
          className="mt-1 w-full rounded-md bg-primary px-4 py-3 font-semibold text-primary-foreground disabled:opacity-60"
        >
          {busy ? "অপেক্ষা করুন…" : tab === "login" ? "লগইন করুন" : "অ্যাকাউন্ট তৈরি করুন"}
        </button>
      </form>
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
