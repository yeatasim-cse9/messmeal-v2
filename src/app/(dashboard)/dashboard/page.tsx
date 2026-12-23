"use client";

import { useRouter } from "next/navigation";
import { useEffect } from "react";
import { useAuth } from "@/components/providers/AppProviders";
import { useMess } from "@/components/providers/MessProvider";
import { formatMonthLabelBn } from "@/lib/date";

export default function DashboardPage() {
  const router = useRouter();
  const { user } = useAuth();
  const { messes, activeMess, selectedMonth, isLoading } = useMess();

  useEffect(() => {
    if (!isLoading && messes.length === 0) router.replace("/onboarding");
  }, [isLoading, messes.length, router]);

  if (isLoading) return <p>লোড হচ্ছে…</p>;
  if (messes.length === 0) return <p>অনবোর্ডিংয়ে নেওয়া হচ্ছে…</p>;

  return (
    <div>
      <h1 className="text-2xl font-bold">স্বাগতম{user?.name ? `, ${user.name}` : ""}</h1>
      <p className="mt-1 text-sm text-muted-foreground">
        {activeMess?.name} · {formatMonthLabelBn(selectedMonth)} · সদস্য {activeMess?.activeMemberCount ?? "—"} জন
      </p>
      {activeMess?.inviteCode && (
        <p className="mt-4 rounded-md border bg-card px-4 py-3 text-sm">
          ইনভাইট কোড: <span className="font-mono font-bold">{activeMess.inviteCode}</span>
          <span className="text-muted-foreground"> — সদস্যদের এই কোড দিয়ে যোগ দিতে বলুন।</span>
        </p>
      )}
    </div>
  );
}
