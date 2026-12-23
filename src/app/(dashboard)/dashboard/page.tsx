"use client";

import { useRouter } from "next/navigation";
import { useAuth } from "@/components/providers/AppProviders";

export default function DashboardPage() {
  const { user, isLoading, logout } = useAuth();
  const router = useRouter();

  if (isLoading) {
    return <main className="flex min-h-screen items-center justify-center">লোড হচ্ছে…</main>;
  }

  return (
    <main className="mx-auto flex min-h-screen w-full max-w-2xl flex-col items-start gap-4 px-5 py-10">
      <h1 className="text-2xl font-bold">
        স্বাগতম{user?.name ? `, ${user.name}` : ""}
      </h1>
      {user?.email && <p className="text-muted-foreground">{user.email}</p>}
      <button
        type="button"
        onClick={async () => {
          await logout();
          router.replace("/login");
          router.refresh();
        }}
        className="rounded-md bg-primary px-4 py-2.5 font-semibold text-primary-foreground"
      >
        লগআউট
      </button>
    </main>
  );
}
