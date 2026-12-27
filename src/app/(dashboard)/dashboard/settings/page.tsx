"use client";

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useRef, useState } from "react";
import {
  Copy,
  DatabaseBackup,
  Download,
  FileSpreadsheet,
  FileUp,
  MessageCircle,
  LogOut,
  Printer,
  RefreshCw,
  Settings2,
  ShieldCheck,
  Trash2,
  TriangleAlert,
  UtensilsCrossed,
  Plus,
  X,
} from "lucide-react";
import { useMess } from "@/components/providers/MessProvider";
import { ConfirmDialog, ToastBanner, useToast } from "@/components/ui/Feedback";
import { PageHeader } from "@/components/ui/Primitives";
import { SettingsSkeleton } from "@/components/ui/Skeleton";
import { formatMonthLabelBn, toBnDigits } from "@/lib/date";
import { buildWhatsAppShareUrl } from "@/lib/export";
import { buildSettlementShareText } from "@/lib/summary-format";
import { cn } from "@/lib/utils";
import type { MonthSummary } from "@/services/month-summary.service";
import {
  MEAL_SLOT_PRESETS,
  resolveMessMealSlots,
  type MealSlotConfig,
  type MealSlotPresetKey,
} from "@/lib/meal-slots";

const cardCls = "min-w-0 rounded-2xl border bg-card p-4 shadow-xs";
const inputCls =
  "mt-1 block min-h-11 w-full min-w-0 max-w-full rounded-xl border bg-background px-3 text-sm outline-none focus:ring-2 focus:ring-ring disabled:opacity-60";
const primaryBtn =
  "inline-flex min-h-11 items-center justify-center gap-1.5 rounded-xl bg-emerald-600 px-4 text-sm font-semibold active:scale-[0.98] transition-all duration-150 text-white shadow-xs disabled:opacity-50";
const ghostBtn =
  "inline-flex min-h-11 items-center justify-center gap-1.5 rounded-xl border bg-card px-4 text-sm font-semibold active:scale-[0.98] transition-all duration-150 hover:bg-accent disabled:opacity-50";

const ROLE_LABEL: Record<string, string> = {
  manager: "ম্যানেজার",
  co_manager: "কো-ম্যানেজার",
  member: "সদস্য",
};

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

function SectionTitle({
  icon,
  title,
  subtitle,
}: {
  icon: React.ReactNode;
  title: string;
  subtitle?: string;
}) {
  return (
    <div className="mb-3 flex min-w-0 items-start gap-3">
      <span className="flex size-9 shrink-0 items-center justify-center rounded-full bg-emerald-500/10 text-emerald-700 dark:text-emerald-400">
        {icon}
      </span>
      <div className="min-w-0">
        <h2 className="font-semibold">{title}</h2>
        {subtitle && (
          <p className="mt-0.5 text-sm text-muted-foreground">{subtitle}</p>
        )}
      </div>
    </div>
  );
}

export default function SettingsPage() {
  const { activeMess, activeMessId, messes, setActiveMessId, selectedMonth } = useMess();
  const router = useRouter();
  const queryClient = useQueryClient();
  const { toast, showToast } = useToast();
  const isManager = activeMess?.role === "manager";
  const [nameEdit, setNameEdit] = useState<{ id: string; value: string } | null>(null);
  const [cutoffEdit, setCutoffEdit] = useState<{ id: string; value: number } | null>(null);
  const name = nameEdit?.id === activeMessId ? nameEdit.value : (activeMess?.name ?? "");
  const cutoff =
    cutoffEdit?.id === activeMessId ? cutoffEdit.value : (activeMess?.mealCutoffHour ?? 22);
  const setName = (value: string) => setNameEdit({ id: activeMessId ?? "", value });
  const setCutoff = (value: number) => setCutoffEdit({ id: activeMessId ?? "", value });
  const [submitted, setSubmitted] = useState(false);
  const [confirm, setConfirm] = useState<"regen" | "import" | "leave" | "archive" | null>(null);
  const [importText, setImportText] = useState<string | null>(null);
  const [preview, setPreview] = useState<ImportPreview | null>(null);
  const [importError, setImportError] = useState<string | null>(null);
  const fileRef = useRef<HTMLInputElement>(null);

  const nameError =
    submitted && !name.trim() ? "মেসের নাম লিখুন।" : null;
  const cutoffError =
    submitted &&
    (!Number.isInteger(cutoff) || cutoff < 0 || cutoff > 23)
      ? "কাটঅফ সময় ০ থেকে ২৩-এর মধ্যে পূর্ণ সংখ্যা হতে হবে।"
      : null;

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

  // Sole-manager detection for the danger zone (leave is blocked then).
  const { data: membersData } = useQuery({
    queryKey: ["members", activeMessId],
    enabled: !!activeMessId,
    queryFn: async (): Promise<{
      members: { role: string; status: string }[];
    }> => {
      const res = await fetch(
        `/api/messes/${activeMessId}/members?includeLeft=true`,
        { credentials: "same-origin" },
      );
      if (!res.ok) throw await apiError(res, "সদস্য তালিকা লোড হয়নি");
      return (await res.json()) as {
        members: { role: string; status: string }[];
      };
    },
  });
  const activeManagerCount = (membersData?.members ?? []).filter(
    (m) => m.role === "manager" && m.status === "active",
  ).length;
  const isSoleManager = isManager && activeManagerCount <= 1;

  const lifecycleMutation = useMutation({
    mutationFn: async (kind: "leave" | "archive") => {
      const res = await fetch(
        kind === "leave"
          ? `/api/messes/${activeMessId}/leave`
          : `/api/messes/${activeMessId}`,
        {
          method: kind === "leave" ? "POST" : "DELETE",
          credentials: "same-origin",
          headers: { "Content-Type": "application/json" },
        },
      );
      if (!res.ok) throw await apiError(res, "কাজটি করা যায়নি");
      return kind;
    },
    onSuccess: (kind) => {
      setConfirm(null);
      const remaining = messes.filter((m) => m.id !== activeMessId).length;
      setActiveMessId(null);
      void queryClient.invalidateQueries({ queryKey: ["messes"] });
      showToast(
        kind === "leave"
          ? "আপনি মেস ত্যাগ করেছেন — আগের হিসাব অক্ষত আছে"
          : "মেস আর্কাইভ হয়েছে — সব হিসাব ও ইতিহাস সংরক্ষিত আছে",
      );
      router.push(remaining > 0 ? "/dashboard" : "/onboarding");
    },
    onError: (e: Error) => showToast(e.message, "error"),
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
      if (!res.ok) throw await apiError(res, "সেটিংস সংরক্ষণ হয়নি");
      return res.json();
    },
    onSuccess: (_data, body) => {
      queryClient.invalidateQueries({ queryKey: ["messes"] });
      queryClient.invalidateQueries({ queryKey: ["meals"] });
      setConfirm(null);
      setSubmitted(false);
      if (body.mealSlots) setSlotDraft(null);
      showToast(
        body.regenerateInviteCode
          ? "নতুন ইনভাইট কোড তৈরি হয়েছে"
          : body.mealSlots
            ? "মিল স্লট সংরক্ষণ হয়েছে"
            : "সেটিংস সংরক্ষণ হয়েছে",
      );
    },
    onError: (e: Error) => showToast(e.message, "error"),
  });

  const [slotDraft, setSlotDraft] = useState<{
    messId: string;
    slots: MealSlotConfig[];
  } | null>(null);
  const mealSlots =
    slotDraft?.messId === activeMessId
      ? slotDraft.slots
      : resolveMessMealSlots(activeMess?.mealSlots);
  const setMealSlots = (slots: MealSlotConfig[]) =>
    setSlotDraft({ messId: activeMessId ?? "", slots });
  const applyPreset = (key: MealSlotPresetKey) =>
    setMealSlots(MEAL_SLOT_PRESETS[key].slots.map((slot) => ({ ...slot })));
  const addSlot = () => {
    if (mealSlots.length >= 6) return;
    let n = 1;
    while (mealSlots.some((slot) => slot.key === `slot_${n}`)) n += 1;
    setMealSlots([
      ...mealSlots,
      { key: `slot_${n}`, label: `নতুন স্লট ${toBnDigits(n)}`, defaultCount: 1, max: 5 },
    ]);
  };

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
      if (!res.ok) throw await apiError(res, "ইমপোর্ট হয়নি");
      return (await res.json()) as {
        preview: ImportPreview;
        result?: { skippedMonths?: string[] };
      };
    },
    onSuccess: (data, { dryRun }) => {
      setImportError(null);
      if (dryRun) {
        setPreview(data.preview);
      } else {
        setPreview(null);
        setImportText(null);
        setConfirm(null);
        if (fileRef.current) fileRef.current.value = "";
        queryClient.invalidateQueries();
        const skipped = data.result?.skippedMonths ?? [];
        showToast(
          skipped.length
            ? `ইমপোর্ট হয়েছে। লক করা মাস বাদ গেছে: ${skipped.join(", ")}`
            : "ইমপোর্ট সফল হয়েছে",
        );
      }
    },
    onError: (e: Error) => {
      setImportError(e.message);
      showToast(e.message, "error");
    },
  });

  const copyText = async (text: string, label: string) => {
    try {
      await navigator.clipboard.writeText(text);
      showToast(`${label} কপি হয়েছে`);
    } catch {
      showToast("কপি করা যায়নি", "error");
    }
  };

  if (!activeMess) return <SettingsSkeleton />;

  const previewStats = preview
    ? [
        { label: "নতুন সদস্য যোগ হবে", value: `${toBnDigits(preview.membersToAdd)} জন` },
        { label: "আগের সদস্যের সাথে মিলেছে", value: `${toBnDigits(preview.existingMembersMatched)} জন` },
        { label: "মাস", value: `${toBnDigits(preview.monthsCount)}টি` },
        { label: "মিল এন্ট্রি", value: `${toBnDigits(preview.mealsCount)}টি` },
        { label: "খরচ", value: `${toBnDigits(preview.expensesCount)}টি` },
        { label: "বিল", value: `${toBnDigits(preview.billsCount)}টি` },
        { label: "জমা", value: `${toBnDigits(preview.depositsCount)}টি` },
      ]
    : [];

  return (
    <div className="mx-auto flex w-full min-w-0 max-w-3xl flex-col gap-4">
      <PageHeader
        title="সেটিংস ও ডেটা হাব"
        subtitle="মেসের নিয়ম, কাটঅফ সময়, ব্যাকআপ, CSV এক্সপোর্ট ও ইমপোর্ট"
        badges={<>
          {activeMess.role && ROLE_LABEL[activeMess.role] && (
            <span className="rounded-full bg-emerald-500/10 px-2.5 py-1 text-xs font-semibold text-emerald-700 dark:text-emerald-400">
              {ROLE_LABEL[activeMess.role]}
            </span>
          )}
          <span className="rounded-full border bg-card px-2.5 py-1 text-xs font-semibold shadow-xs">
            {formatMonthLabelBn(selectedMonth)}
          </span>
        </>}
      />

      <section className={cardCls}>
        <SectionTitle
          icon={<Settings2 aria-hidden className="size-4" />}
          title="মেস সেটিংস"
          subtitle="মেসের নাম ও মিল বন্ধের কাটঅফ সময়"
        />
        <div className="grid min-w-0 gap-3 sm:grid-cols-2">
          <div className="min-w-0">
            <label htmlFor="settings-name" className="text-sm font-medium">
              মেসের নাম
            </label>
            <input
              id="settings-name"
              className={cn(inputCls, nameError && "border-destructive")}
              value={name}
              disabled={!isManager}
              aria-invalid={!!nameError}
              aria-describedby={nameError ? "settings-name-error" : undefined}
              onChange={(e) => setName(e.target.value)}
            />
            {nameError && (
              <p id="settings-name-error" className="mt-1 text-xs text-destructive">
                {nameError}
              </p>
            )}
          </div>
          <div className="min-w-0">
            <label htmlFor="settings-cutoff" className="text-sm font-medium">
              মিলের কাটঅফ সময় (ঘণ্টা, ০–২৩)
            </label>
            <input
              id="settings-cutoff"
              className={cn(inputCls, cutoffError && "border-destructive")}
              type="number"
              min={0}
              max={23}
              step={1}
              value={Number.isNaN(cutoff) ? "" : cutoff}
              disabled={!isManager}
              aria-invalid={!!cutoffError}
              aria-describedby={
                cutoffError ? "settings-cutoff-error" : "settings-cutoff-hint"
              }
              onChange={(e) =>
                setCutoff(e.target.value === "" ? NaN : Number(e.target.value))
              }
            />
            {cutoffError ? (
              <p id="settings-cutoff-error" className="mt-1 text-xs text-destructive">
                {cutoffError}
              </p>
            ) : (
              <p id="settings-cutoff-hint" className="mt-1 text-xs text-muted-foreground">
                এই সময়ের পর সদস্যরা নিজের মিল বদলাতে পারবেন না।
              </p>
            )}
          </div>
        </div>
        {activeMess.inviteCode && (
          <div className="mt-3 flex min-w-0 flex-wrap items-center gap-2 rounded-xl bg-muted/60 px-3 py-2 text-sm">
            <span className="text-muted-foreground">বর্তমান ইনভাইট কোড:</span>
            <span className="min-w-0 break-all font-mono font-semibold">
              {activeMess.inviteCode}
            </span>
            <button
              type="button"
              className="inline-flex min-h-10 items-center gap-1 rounded-xl border bg-card px-3 text-xs font-semibold active:scale-[0.98] transition-all duration-150 hover:bg-accent"
              onClick={() => void copyText(activeMess.inviteCode!, "ইনভাইট কোড")}
            >
              <Copy aria-hidden className="size-3.5" /> কপি করুন
            </button>
          </div>
        )}
        {isManager ? (
          <div className="mt-4 flex flex-wrap gap-2">
            <button
              type="button"
              className={primaryBtn}
              disabled={settingsMutation.isPending}
              onClick={() => {
                setSubmitted(true);
                if (!name.trim() || !Number.isInteger(cutoff) || cutoff < 0 || cutoff > 23)
                  return;
                settingsMutation.mutate({ name: name.trim(), mealCutoffHour: cutoff });
              }}
            >
              সংরক্ষণ করুন
            </button>
            <button
              type="button"
              className={ghostBtn}
              disabled={settingsMutation.isPending}
              onClick={() => setConfirm("regen")}
            >
              <RefreshCw aria-hidden className="size-4" />
              নতুন ইনভাইট কোড তৈরি করুন
            </button>
          </div>
        ) : (
          <p className="mt-3 text-sm text-muted-foreground">
            শুধু ম্যানেজার সেটিংস বদলাতে পারবেন।
          </p>
        )}
      </section>


      <section className={cardCls}>
        <SectionTitle
          icon={<UtensilsCrossed aria-hidden className="size-4" />}
          title="মিল স্লট কাস্টমাইজেশন"
          subtitle="রমজান বা নিজের মতো করে মিলের বেলা সাজান — আগের হিসাব বদলাবে না"
        />
        <div className="grid grid-cols-3 gap-2">
          {(Object.keys(MEAL_SLOT_PRESETS) as MealSlotPresetKey[]).map((key) => (
            <button
              key={key}
              type="button"
              disabled={!isManager}
              className="min-h-11 min-w-0 truncate whitespace-nowrap rounded-xl border bg-card px-2 text-xs font-semibold shadow-xs transition-all duration-150 active:scale-[0.98] hover:bg-accent disabled:opacity-50 sm:text-sm"
              onClick={() => applyPreset(key)}
            >
              {MEAL_SLOT_PRESETS[key].label}
            </button>
          ))}
        </div>
        <div className="mt-3 space-y-2">
          {mealSlots.map((slot, i) => (
            <div
              key={slot.key}
              className="grid min-w-0 grid-cols-[minmax(0,1fr)_7rem_2.75rem] items-end gap-2"
            >
              <div className="min-w-0">
                <label
                  htmlFor={`meal-slot-name-${slot.key}`}
                  className="text-xs font-medium text-muted-foreground"
                >
                  স্লটের নাম
                </label>
                <input
                  id={`meal-slot-name-${slot.key}`}
                  className={inputCls}
                  value={slot.label}
                  maxLength={24}
                  disabled={!isManager}
                  onChange={(e) =>
                    setMealSlots(
                      mealSlots.map((x, j) =>
                        j === i ? { ...x, label: e.target.value } : x,
                      ),
                    )
                  }
                />
              </div>
              <div className="min-w-0">
                <label
                  htmlFor={`meal-slot-default-${slot.key}`}
                  className="text-xs font-medium text-muted-foreground"
                >
                  ডিফল্ট মিল
                </label>
                <select
                  id={`meal-slot-default-${slot.key}`}
                  className={inputCls}
                  value={slot.defaultCount}
                  disabled={!isManager}
                  onChange={(e) =>
                    setMealSlots(
                      mealSlots.map((x, j) =>
                        j === i
                          ? { ...x, defaultCount: Number(e.target.value) }
                          : x,
                      ),
                    )
                  }
                >
                  {[0, 0.5, 1, 1.5, 2].map((v) => (
                    <option key={v} value={v}>
                      {toBnDigits(v)}
                    </option>
                  ))}
                </select>
              </div>
              <button
                type="button"
                aria-label={`${slot.label} স্লট সরান`}
                disabled={!isManager || mealSlots.length <= 1}
                className="flex min-h-11 items-center justify-center rounded-xl border bg-card text-destructive shadow-xs transition-all duration-150 active:scale-[0.98] hover:bg-destructive/10 disabled:opacity-40"
                onClick={() =>
                  setMealSlots(mealSlots.filter((_, j) => j !== i))
                }
              >
                <X aria-hidden className="size-4" />
              </button>
            </div>
          ))}
        </div>
        {isManager ? (
          <div className="mt-4 flex flex-wrap gap-2">
            <button
              type="button"
              className={ghostBtn}
              disabled={mealSlots.length >= 6}
              onClick={addSlot}
            >
              <Plus aria-hidden className="size-4" />
              নতুন স্লট যোগ করুন
            </button>
            <button
              type="button"
              className={primaryBtn}
              disabled={
                settingsMutation.isPending ||
                mealSlots.some((slot) => !slot.label.trim())
              }
              onClick={() =>
                settingsMutation.mutate({
                  mealSlots: mealSlots.map((slot) => ({
                    ...slot,
                    label: slot.label.trim(),
                    max: slot.max ?? 5,
                  })),
                })
              }
            >
              স্লট সংরক্ষণ করুন
            </button>
          </div>
        ) : (
          <p className="mt-3 text-sm text-muted-foreground">
            শুধু ম্যানেজার মিল স্লট বদলাতে পারবেন।
          </p>
        )}
      </section>

      <section className={cardCls}>
        <SectionTitle
          icon={<DatabaseBackup aria-hidden className="size-4" />}
          title="ব্যাকআপ ও এক্সপোর্ট"
          subtitle={`${formatMonthLabelBn(selectedMonth)} মাসের হিসাব ও পূর্ণ ব্যাকআপ`}
        />
        <div className="flex flex-wrap gap-2">
          <a
            className={primaryBtn}
            href={`/api/messes/${activeMessId}/months/${selectedMonth}/export/csv`}
          >
            <FileSpreadsheet aria-hidden className="size-4" />
            মাসিক CSV ডাউনলোড
          </a>
          <Link className={ghostBtn} href="/dashboard/summary">
            <Printer aria-hidden className="size-4" />
            ছাপা / পিডিএফ রিপোর্ট
          </Link>
          {isManager && (
            <a className={ghostBtn} href={`/api/messes/${activeMessId}/export/json`}>
              <Download aria-hidden className="size-4" />
              পূর্ণ JSON ব্যাকআপ ডাউনলোড
            </a>
          )}
        </div>
        <p className="mt-3 flex min-w-0 items-start gap-2 text-sm text-muted-foreground">
          <ShieldCheck aria-hidden className="mt-0.5 size-4 shrink-0 text-emerald-600" />
          <span className="min-w-0">
            সব হিসাব সার্ভারের ডেটাবেসে সংরক্ষিত থাকে — ফোন বদলালে বা ব্রাউজার
            পরিষ্কার করলেও ডেটা হারাবে না। প্রতিটি পরিবর্তন অডিট লগে লেখা থাকে
            এবং কেউ তা মুছতে বা বদলাতে পারে না। তবুও নিয়মিত JSON ব্যাকআপ
            ডাউনলোড করে রাখা ভালো।
          </span>
        </p>
      </section>

      {isManager && (
        <section className={cardCls}>
          <SectionTitle
            icon={<FileUp aria-hidden className="size-4" />}
            title="পুরনো ডেটা ইমপোর্ট"
            subtitle="আগের একক-ফাইল অ্যাপের JSON ব্যাকআপ (.json, সর্বোচ্চ ২ MB)"
          />
          <p className="mb-3 text-sm text-muted-foreground">
            ফাইল বেছে নিলে আগে প্রিভিউ দেখানো হবে; নিশ্চিত করলেই কেবল ইমপোর্ট
            হবে। লক করা মাসে কিছু লেখা হবে না।
          </p>
          <label htmlFor="settings-import-file" className="text-sm font-medium">
            ব্যাকআপ ফাইল বেছে নিন
          </label>
          <input
            ref={fileRef}
            id="settings-import-file"
            type="file"
            accept=".json,application/json"
            aria-invalid={!!importError}
            aria-describedby={importError ? "settings-import-error" : undefined}
            className="mt-1 block min-h-11 w-full min-w-0 max-w-full rounded-xl border bg-background px-3 py-2 text-sm file:mr-3 file:rounded-xl file:border-0 file:bg-emerald-600 file:px-3 file:py-1.5 file:text-sm file:font-semibold active:scale-[0.98] transition-all duration-150 file:text-white"
            onChange={async (e) => {
              const file = e.target.files?.[0];
              setPreview(null);
              setImportError(null);
              if (!file) return;
              if (file.size > 2 * 1024 * 1024) {
                setImportError("ফাইলটি ২ MB-এর বেশি বড়। ছোট ফাইল বেছে নিন।");
                e.target.value = "";
                return;
              }
              const text = await file.text();
              setImportText(text);
              importMutation.mutate({ dryRun: true, text });
            }}
          />
          {importError && (
            <p id="settings-import-error" className="mt-1 text-xs text-destructive">
              {importError}
            </p>
          )}
          {importMutation.isPending && !preview && (
            <p className="mt-2 text-sm text-muted-foreground" role="status">
              ফাইল যাচাই হচ্ছে…
            </p>
          )}
          {preview && (
            <div className="mt-3 min-w-0 rounded-2xl border bg-muted/40 p-3">
              <p className="mb-2 text-sm font-semibold">ইমপোর্ট প্রিভিউ</p>
              <ul className="grid min-w-0 grid-cols-2 gap-2 lg:grid-cols-3">
                {previewStats.map((s) => (
                  <li
                    key={s.label}
                    className="min-w-0 rounded-xl border bg-card px-3 py-2 shadow-xs"
                  >
                    <span className="block text-xs text-muted-foreground">{s.label}</span>
                    <span className="block text-base font-bold tabular-nums">{s.value}</span>
                  </li>
                ))}
              </ul>
              <button
                type="button"
                className={cn(primaryBtn, "mt-3")}
                disabled={importMutation.isPending}
                onClick={() => setConfirm("import")}
              >
                নিশ্চিত করে ইমপোর্ট করুন
              </button>
            </div>
          )}
        </section>
      )}

      <section className={cardCls}>
        <SectionTitle
          icon={<MessageCircle aria-hidden className="size-4" />}
          title="হোয়াটসঅ্যাপ শেয়ার"
          subtitle={`${formatMonthLabelBn(selectedMonth)} মাসের হিসাবের সারাংশ পাঠান`}
        />
        {shareText ? (
          <pre className="max-h-48 min-w-0 overflow-auto whitespace-pre-wrap break-words rounded-xl bg-muted/60 p-3 font-sans text-sm">
            {shareText}
          </pre>
        ) : (
          <p className="rounded-xl bg-muted/60 p-3 text-sm text-muted-foreground">
            এই মাসের হিসাব তৈরি হলে শেয়ার করা যাবে।
          </p>
        )}
        <div className="mt-3 grid grid-cols-1 gap-2 border-t border-border/60 pt-3 sm:grid-cols-2">
          {shareText ? (
            <a
              className={primaryBtn}
              href={buildWhatsAppShareUrl(shareText)}
              target="_blank"
              rel="noreferrer"
            >
              <MessageCircle aria-hidden className="size-4" />
              হোয়াটসঅ্যাপে মাসিক হিসাব শেয়ার করুন
            </a>
          ) : (
            <button type="button" className={primaryBtn} disabled>
              <MessageCircle aria-hidden className="size-4" />
              হোয়াটসঅ্যাপে মাসিক হিসাব শেয়ার করুন
            </button>
          )}
          <button
            type="button"
            className={ghostBtn}
            disabled={!shareText}
            onClick={() => void copyText(shareText, "শেয়ার টেক্সট")}
          >
            <Copy aria-hidden className="size-4" />
            শেয়ার টেক্সট কপি করুন
          </button>
        </div>
      </section>

      <section className="min-w-0 rounded-2xl border border-destructive/30 bg-card p-5 shadow-xs">
        <SectionTitle
          icon={<TriangleAlert aria-hidden className="size-4" />}
          title="ডেঞ্জার জোন"
          subtitle="মেস ত্যাগ বা আর্কাইভ — আগের হিসাব ও অডিট ইতিহাস কখনো মুছবে না"
        />
        <div className="flex flex-wrap gap-2">
          {!isSoleManager && (
            <button
              type="button"
              className="inline-flex min-h-11 items-center justify-center gap-1.5 rounded-xl border border-destructive/40 px-4 text-sm font-semibold active:scale-[0.98] transition-all duration-150 text-destructive hover:bg-destructive/10 disabled:opacity-50"
              disabled={lifecycleMutation.isPending}
              onClick={() => setConfirm("leave")}
            >
              <LogOut aria-hidden className="size-4" />
              মেস ত্যাগ করুন
            </button>
          )}
          {isManager && (
            <button
              type="button"
              className="inline-flex min-h-11 items-center justify-center gap-1.5 rounded-xl bg-destructive px-4 text-sm font-semibold active:scale-[0.98] transition-all duration-150 text-white shadow-xs hover:opacity-90 disabled:opacity-50"
              disabled={lifecycleMutation.isPending}
              onClick={() => setConfirm("archive")}
            >
              <Trash2 aria-hidden className="size-4" />
              মেস আর্কাইভ / মুছে ফেলুন
            </button>
          )}
        </div>
        {isSoleManager && (
          <p className="mt-3 text-sm text-muted-foreground">
            আপনি এই মেসের একমাত্র ম্যানেজার, তাই মেস ত্যাগ করা যাবে না — আগে
            অন্য কাউকে ম্যানেজার বানান, অথবা মেসটি আর্কাইভ করুন।
          </p>
        )}
      </section>

      {confirm === "regen" && (
        <ConfirmDialog
          title="নতুন ইনভাইট কোড তৈরি করবেন?"
          body="নতুন কোড তৈরি হলে পুরোনো ইনভাইট কোড আর কাজ করবে না। যাদের পুরোনো কোড দিয়েছেন, তাদের নতুন কোডটি জানাতে হবে।"
          confirmLabel="হ্যাঁ, নতুন কোড তৈরি করুন"
          busy={settingsMutation.isPending}
          onCancel={() => setConfirm(null)}
          onConfirm={() => settingsMutation.mutate({ regenerateInviteCode: true })}
        />
      )}
      {confirm === "import" && (
        <ConfirmDialog
          title="পুরনো ডেটা ইমপোর্ট করবেন?"
          body="প্রিভিউতে দেখানো সদস্য, মিল, খরচ, বিল ও জমা এই মেসে যোগ হবে। একই মাসের আগের হিসাবের সাথে মিলে যেতে পারে, তবে লক করা মাসে কিছু লেখা হবে না। এই কাজ ফিরিয়ে নেওয়া যাবে না।"
          confirmLabel="হ্যাঁ, ইমপোর্ট করুন"
          busy={importMutation.isPending}
          onCancel={() => setConfirm(null)}
          onConfirm={() =>
            importText && importMutation.mutate({ dryRun: false, text: importText })
          }
        />
      )}
      {confirm === "leave" && (
        <ConfirmDialog
          title="মেস ত্যাগ করবেন?"
          body="আপনি আর এই মেসের সক্রিয় সদস্য থাকবেন না এবং ড্যাশবোর্ডে মেসটি দেখতে পাবেন না। আগের মাসগুলোর হিসাব পুরোপুরি অক্ষত থাকবে। আবার যোগ দিতে ইনভাইট লিংক লাগবে।"
          confirmLabel="হ্যাঁ, মেস ত্যাগ করুন"
          busy={lifecycleMutation.isPending}
          onCancel={() => setConfirm(null)}
          onConfirm={() => lifecycleMutation.mutate("leave")}
        />
      )}
      {confirm === "archive" && (
        <ConfirmDialog
          title="মেস আর্কাইভ করবেন?"
          body="মেসটি সবার তালিকা থেকে সরে যাবে এবং ইনভাইট লিংক আর কাজ করবে না। সব হিসাব, সদস্য ও অডিট ইতিহাস ডেটাবেসে সংরক্ষিত থাকবে — কিছুই স্থায়ীভাবে মুছবে না।"
          confirmLabel="হ্যাঁ, আর্কাইভ করুন"
          busy={lifecycleMutation.isPending}
          onCancel={() => setConfirm(null)}
          onConfirm={() => lifecycleMutation.mutate("archive")}
        />
      )}
      <ToastBanner toast={toast} />
    </div>
  );
}
