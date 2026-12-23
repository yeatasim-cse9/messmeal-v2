"use client";

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import Link from "next/link";
import { useState } from "react";
import { useMess } from "@/components/providers/MessProvider";
import { formatMonthLabelBn } from "@/lib/date";
import { buildWhatsAppShareUrl } from "@/lib/export";
import { buildSettlementShareText } from "@/lib/summary-format";
import type { MonthSummary } from "@/services/month-summary.service";

const card =
  "rounded-xl border bg-card p-4 text-card-foreground shadow-sm tabular-nums";
const input =
  "w-full rounded-lg border bg-background px-3 py-2 text-sm outline-none focus:ring-2 focus:ring-ring disabled:opacity-60";
const btn =
  "inline-flex items-center justify-center rounded-lg bg-primary px-4 py-2 text-sm font-medium text-primary-foreground disabled:opacity-50";
const btnGhost =
  "inline-flex items-center justify-center rounded-lg border px-4 py-2 text-sm font-medium disabled:opacity-50";

interface ImportPreview {
  membersToAdd: number;
  existingMembersMatched: number;
  monthsCount: number;
  mealsCount: number;
  expensesCount: number;
  billsCount: number;
  depositsCount: number;
}

async function apiError(res: Response, fallback: string): Promise<Error> {
  const data = (await res.json().catch(() => ({}))) as {
    error?: { message?: string };
  };
  return new Error(data.error?.message ?? fallback);
}

export default function SettingsPage() {
  const { activeMess, activeMessId, selectedMonth } = useMess();
  const queryClient = useQueryClient();
  const isManager = activeMess?.role === "manager";
  const [toast, setToast] = useState<string | null>(null);
  const [nameEdit, setNameEdit] = useState<{ id: string; value: string } | null>(null);
  const [cutoffEdit, setCutoffEdit] = useState<{ id: string; value: number } | null>(null);
  const name = nameEdit?.id === activeMessId ? nameEdit.value : (activeMess?.name ?? "");
  const cutoff =
    cutoffEdit?.id === activeMessId ? cutoffEdit.value : (activeMess?.mealCutoffHour ?? 22);
  const setName = (value: string) => setNameEdit({ id: activeMessId ?? "", value });
  const setCutoff = (value: number) => setCutoffEdit({ id: activeMessId ?? "", value });
  const [confirmRegen, setConfirmRegen] = useState(false);
  const [importText, setImportText] = useState<string | null>(null);
  const [preview, setPreview] = useState<ImportPreview | null>(null);

  const showToast = (msg: string) => {
    setToast(msg);
    setTimeout(() => setToast(null), 3200);
  };

  const { data: summary } = useQuery({
    queryKey: ["summary", activeMessId, selectedMonth],
    enabled: !!activeMessId,
    queryFn: async (): Promise<MonthSummary> => {
      const res = await fetch(
        `/api/messes/${activeMessId}/months/${selectedMonth}/summary`,
        { credentials: "same-origin" },
      );
      if (!res.ok) throw await apiError(res, "হিসাব লোড হয়নি");
      return (await res.json()) as MonthSummary;
    },
  });

  const shareText =
    activeMess && summary
      ? buildSettlementShareText({
          messName: activeMess.name,
          monthLabel: formatMonthLabelBn(selectedMonth),
          mealRatePaisa: summary.ledger.mealRatePaisa,
          totalMeals: summary.ledger.totalMeals,
          cashInHandPaisa: summary.ledger.cashInHandPaisa,
          bakiDuePaisa: summary.ledger.bakiDuePaisa,
          transfers: summary.fundSettlement.map((t) => ({
            from: t.fromLabel,
            to: t.toLabel,
            amountPaisa: t.amountPaisa,
          })),
          mode: "fund",
        })
      : "";

  const settingsMutation = useMutation({
    mutationFn: async (body: Record<string, unknown>) => {
      const res = await fetch(`/api/messes/${activeMessId}`, {
        method: "PATCH",
        credentials: "same-origin",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(body),
      });
      if (!res.ok) throw await apiError(res, "সেটিংস সেভ হয়নি");
      return res.json();
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["messes"] });
      setConfirmRegen(false);
      showToast("সেটিংস সেভ হয়েছে");
    },
    onError: (e: Error) => showToast(e.message),
  });

  const importMutation = useMutation({
    mutationFn: async ({ dryRun, text }: { dryRun: boolean; text: string }) => {
      const res = await fetch(
        `/api/messes/${activeMessId}/import/legacy-v2${dryRun ? "?dryRun=true" : ""}`,
        {
          method: "POST",
          credentials: "same-origin",
          headers: { "Content-Type": "application/json" },
          body: text,
        },
      );
      if (!res.ok) throw await apiError(res, "ইম্পোর্ট হয়নি");
      return (await res.json()) as {
        preview: ImportPreview;
        result?: { skippedMonths?: string[] };
      };
    },
    onSuccess: (data, { dryRun }) => {
      if (dryRun) {
        setPreview(data.preview);
      } else {
        setPreview(null);
        setImportText(null);
        queryClient.invalidateQueries();
        const skipped = data.result?.skippedMonths ?? [];
        showToast(
          skipped.length
            ? `ইম্পোর্ট হয়েছে। লক করা মাস বাদ গেছে: ${skipped.join(", ")}`
            : "ইম্পোর্ট সফল হয়েছে",
        );
      }
    },
    onError: (e: Error) => showToast(e.message),
  });

  if (!activeMess) {
    return <p className="text-sm text-muted-foreground">মেস লোড হচ্ছে…</p>;
  }

  return (
    <div className="mx-auto flex w-full max-w-3xl flex-col gap-4">
      <h1 className="text-xl font-semibold">সেটিংস ও ডেটা</h1>
      {toast && (
        <div className="rounded-lg border border-emerald-300 bg-emerald-50 px-3 py-2 text-sm text-emerald-900 dark:bg-emerald-950 dark:text-emerald-100">
          {toast}
        </div>
      )}

      <section className={card}>
        <h2 className="mb-3 font-semibold">মেস সেটিংস</h2>
        <div className="grid gap-3 sm:grid-cols-2">
          <label className="text-sm">
            মেসের নাম
            <input
              className={input}
              value={name}
              disabled={!isManager}
              onChange={(e) => setName(e.target.value)}
            />
          </label>
          <label className="text-sm">
            মিল Cutoff Hour (০–২৩)
            <input
              className={input}
              type="number"
              min={0}
              max={23}
              value={cutoff}
              disabled={!isManager}
              onChange={(e) => setCutoff(Number(e.target.value))}
            />
          </label>
        </div>
        {isManager ? (
          <div className="mt-3 flex flex-wrap gap-2">
            <button
              className={btn}
              disabled={settingsMutation.isPending}
              onClick={() =>
                settingsMutation.mutate({ name, mealCutoffHour: cutoff })
              }
            >
              সেভ করুন
            </button>
            {confirmRegen ? (
              <>
                <span className="self-center text-sm">
                  পুরোনো ইনভাইট কোড আর কাজ করবে না। নিশ্চিত?
                </span>
                <button
                  className={btn}
                  disabled={settingsMutation.isPending}
                  onClick={() =>
                    settingsMutation.mutate({ regenerateInviteCode: true })
                  }
                >
                  হ্যাঁ, নতুন কোড তৈরি করুন
                </button>
                <button
                  className={btnGhost}
                  onClick={() => setConfirmRegen(false)}
                >
                  বাতিল
                </button>
              </>
            ) : (
              <button
                className={btnGhost}
                onClick={() => setConfirmRegen(true)}
              >
                নতুন ইনভাইট কোড তৈরি করুন
              </button>
            )}
          </div>
        ) : (
          <p className="mt-2 text-sm text-muted-foreground">
            শুধু ম্যানেজার সেটিংস বদলাতে পারবেন।
          </p>
        )}
      </section>

      <section className={card}>
        <h2 className="mb-1 font-semibold">Export ও Share</h2>
        <p className="mb-3 text-sm text-muted-foreground">
          {formatMonthLabelBn(selectedMonth)} মাসের হিসাব
        </p>
        <div className="flex flex-wrap gap-2">
          <a
            className={btn}
            href={`/api/messes/${activeMessId}/months/${selectedMonth}/export/csv`}
          >
            মাসিক CSV ডাউনলোড
          </a>
          <Link className={btnGhost} href="/dashboard/summary">
            Print / PDF রিপোর্ট
          </Link>
          <a
            className={btnGhost}
            href={shareText ? buildWhatsAppShareUrl(shareText) : undefined}
            target="_blank"
            rel="noreferrer"
            aria-disabled={!shareText}
          >
            WhatsApp-এ মাসিক হিসাব শেয়ার করুন
          </a>
          <button
            className={btnGhost}
            disabled={!shareText}
            onClick={async () => {
              await navigator.clipboard.writeText(shareText);
              showToast("শেয়ার টেক্সট কপি হয়েছে");
            }}
          >
            শেয়ার টেক্সট কপি করুন
          </button>
          {isManager && (
            <a
              className={btnGhost}
              href={`/api/messes/${activeMessId}/export/json`}
            >
              Full JSON Backup ডাউনলোড
            </a>
          )}
        </div>
      </section>

      {isManager && (
        <section className={card}>
          <h2 className="mb-1 font-semibold">
            পুরোনো Messmeal (v2) Backup ইম্পোর্ট
          </h2>
          <p className="mb-3 text-sm text-muted-foreground">
            আগের single-file অ্যাপের JSON backup (.json, সর্বোচ্চ ২ MB) বেছে
            নিন। আগে preview দেখানো হবে, তারপর নিশ্চিত করলেই ইম্পোর্ট হবে।
          </p>
          <input
            type="file"
            accept=".json,application/json"
            className="text-sm"
            onChange={async (e) => {
              const file = e.target.files?.[0];
              setPreview(null);
              if (!file) return;
              if (file.size > 2 * 1024 * 1024) {
                showToast("ফাইলটি ২ MB-এর বেশি বড়");
                return;
              }
              const text = await file.text();
              setImportText(text);
              importMutation.mutate({ dryRun: true, text });
            }}
          />
          {importMutation.isPending && (
            <p className="mt-2 text-sm text-muted-foreground">যাচাই হচ্ছে…</p>
          )}
          {preview && (
            <div className="mt-3 rounded-lg border p-3 text-sm">
              <p className="mb-2 font-medium">ইম্পোর্ট Preview</p>
              <ul className="grid gap-1 sm:grid-cols-2">
                <li>নতুন সদস্য যোগ হবে: {preview.membersToAdd} জন</li>
                <li>আগের সদস্যের সাথে মিলেছে: {preview.existingMembersMatched} জন</li>
                <li>মাস: {preview.monthsCount}টি</li>
                <li>মিল এন্ট্রি: {preview.mealsCount}টি</li>
                <li>খরচ: {preview.expensesCount}টি</li>
                <li>বিল: {preview.billsCount}টি</li>
                <li>জমা: {preview.depositsCount}টি</li>
              </ul>
              <button
                className={`${btn} mt-3`}
                disabled={importMutation.isPending}
                onClick={() => importText && importMutation.mutate({ dryRun: false, text: importText })}
              >
                নিশ্চিত করে ইম্পোর্ট করুন
              </button>
            </div>
          )}
        </section>
      )}

      <section className={card}>
        <h2 className="mb-1 font-semibold">ডেটা সুরক্ষা</h2>
        <p className="text-sm text-muted-foreground">
          সব হিসাব এখন সার্ভারের MongoDB ডেটাবেসে সংরক্ষিত থাকে — ফোন বদলালে
          বা browser clear করলেও data হারাবে না। প্রতিটি পরিবর্তন Audit
          Log-এ লেখা থাকে এবং কেউ তা মুছতে বা বদলাতে পারে না। তবুও নিয়মিত
          JSON Backup ডাউনলোড করে রাখা ভালো।
        </p>
      </section>
    </div>
  );
}
