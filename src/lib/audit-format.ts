import { toBnDigits } from "./date";
import { formatBDT } from "./money";

export const AUDIT_CATEGORIES = [
  "all",
  "meal",
  "expense",
  "bill",
  "deposit",
  "member",
  "month",
  "mess",
] as const;

export type AuditCategory = (typeof AUDIT_CATEGORIES)[number];
export type AuditTone = "neutral" | "positive" | "warning" | "danger";

export interface AuditMeta {
  labelBn: string;
  category: Exclude<AuditCategory, "all">;
  tone: AuditTone;
}

const META: Record<string, AuditMeta> = {
  MESS_CREATED: { labelBn: "মেস তৈরি হয়েছে", category: "mess", tone: "positive" },
  MESS_UPDATED: { labelBn: "মেসের তথ্য বদলানো হয়েছে", category: "mess", tone: "neutral" },
  INVITE_CODE_ROTATED: { labelBn: "ইনভাইট লিংক নতুন করা হয়েছে", category: "mess", tone: "warning" },
  MESS_ARCHIVED: { labelBn: "মেস আর্কাইভ করা হয়েছে", category: "mess", tone: "danger" },
  MEMBER_ADDED: { labelBn: "সদস্য যোগ করা হয়েছে", category: "member", tone: "positive" },
  MEMBER_JOINED: { labelBn: "সদস্য মেসে যোগ দিয়েছেন", category: "member", tone: "positive" },
  MEMBERSHIP_CLAIMED: { labelBn: "সদস্যের অ্যাকাউন্ট লিংক হয়েছে", category: "member", tone: "positive" },
  MEMBER_UPDATED: { labelBn: "সদস্যের তথ্য বদলানো হয়েছে", category: "member", tone: "neutral" },
  MEMBER_LEFT: { labelBn: "সদস্য মেস থেকে বিদায় নিয়েছেন", category: "member", tone: "warning" },
  MEMBER_REACTIVATED: { labelBn: "সদস্য আবার সক্রিয় হয়েছেন", category: "member", tone: "positive" },
  MANAGER_TRANSFERRED: { labelBn: "ম্যানেজার বদলানো হয়েছে", category: "member", tone: "warning" },
  CLAIM_CODE_REGENERATED: { labelBn: "ক্লেইম কোড নতুন করা হয়েছে", category: "member", tone: "neutral" },
  MEALS_BULK_UPDATED: { labelBn: "দৈনিক মিল আপডেট হয়েছে", category: "meal", tone: "neutral" },
  MEAL_SELF_UPDATED: { labelBn: "নিজের মিল বদলানো হয়েছে", category: "meal", tone: "neutral" },
  EXPENSE_CREATED: { labelBn: "খরচ যোগ করা হয়েছে", category: "expense", tone: "neutral" },
  EXPENSE_UPDATED: { labelBn: "খরচ বদলানো হয়েছে", category: "expense", tone: "warning" },
  EXPENSE_DELETED: { labelBn: "খরচ মুছে ফেলা হয়েছে", category: "expense", tone: "danger" },
  BAKI_PAYMENT_RECORDED: { labelBn: "বাকি পরিশোধ করা হয়েছে", category: "expense", tone: "positive" },
  BAKI_PAYMENT_DELETED: { labelBn: "বাকি পরিশোধ মুছে ফেলা হয়েছে", category: "expense", tone: "danger" },
  BILL_CREATED: { labelBn: "Utility বিল যোগ করা হয়েছে", category: "bill", tone: "neutral" },
  BILL_UPDATED: { labelBn: "Utility বিল বদলানো হয়েছে", category: "bill", tone: "warning" },
  BILL_DELETED: { labelBn: "Utility বিল মুছে ফেলা হয়েছে", category: "bill", tone: "danger" },
  BILL_PAID_UPDATED: { labelBn: "বিলের পরিশোধ অবস্থা বদলানো হয়েছে", category: "bill", tone: "positive" },
  SETTLEMENT_CHECK_UPDATED: { labelBn: "সেটেলমেন্ট সম্পন্ন অবস্থা বদলানো হয়েছে", category: "month", tone: "positive" },
  DEPOSIT_CREATED: { labelBn: "জমা যোগ করা হয়েছে", category: "deposit", tone: "positive" },
  DEPOSIT_SUBMITTED_PENDING: { labelBn: "জমা সাবমিট হয়েছে (ভেরিফাই বাকি)", category: "deposit", tone: "warning" },
  DEPOSIT_VERIFIED: { labelBn: "জমা ভেরিফাই করা হয়েছে", category: "deposit", tone: "positive" },
  DEPOSIT_REJECTED: { labelBn: "জমা বাতিল করা হয়েছে", category: "deposit", tone: "danger" },
  DEPOSIT_UPDATED: { labelBn: "জমা বদলানো হয়েছে", category: "deposit", tone: "warning" },
  DEPOSIT_DELETED: { labelBn: "জমা মুছে ফেলা হয়েছে", category: "deposit", tone: "danger" },
  MONTH_CLOSED: { labelBn: "মাস ক্লোজ ও লক করা হয়েছে", category: "month", tone: "warning" },
  MONTH_REOPENED: { labelBn: "মাস আনলক করা হয়েছে", category: "month", tone: "danger" },
  PRO_UPGRADE_REQUESTED: { labelBn: "প্রো আপগ্রেডের পেমেন্ট রিকোয়েস্ট পাঠানো হয়েছে", category: "mess", tone: "warning" },
  PRO_PLAN_ACTIVATED: { labelBn: "প্রো প্ল্যান চালু হয়েছে", category: "mess", tone: "positive" },
  PRO_UPGRADE_REJECTED: { labelBn: "প্রো আপগ্রেড রিকোয়েস্ট বাতিল হয়েছে", category: "mess", tone: "danger" },
  ENTRY_FLAG_CREATED: { labelBn: "এন্ট্রি নিয়ে প্রশ্ন তোলা হয়েছে", category: "mess", tone: "warning" },
  ENTRY_FLAG_RESOLVED: { labelBn: "এন্ট্রির প্রশ্ন মীমাংসা হয়েছে", category: "mess", tone: "positive" },
  BAZAAR_DUTY_CREATED: { labelBn: "বাজার ডিউটি দেওয়া হয়েছে", category: "expense", tone: "neutral" },
  BAZAAR_DUTY_UPDATED: { labelBn: "বাজার ডিউটি বদলানো হয়েছে", category: "expense", tone: "warning" },
  BAZAAR_DUTY_DELETED: { labelBn: "বাজার ডিউটি মুছে ফেলা হয়েছে", category: "expense", tone: "danger" },
  LEGACY_V2_IMPORTED: { labelBn: "পুরোনো backup ইম্পোর্ট করা হয়েছে", category: "mess", tone: "positive" },
};

export function getAuditMeta(action: string): AuditMeta {
  return (
    META[action] ?? {
      labelBn: action || "অজানা পরিবর্তন",
      category: "mess",
      tone: "neutral",
    }
  );
}

/** Actions belonging to a category (for API filtering). */
export function auditActionsForCategory(
  category: Exclude<AuditCategory, "all">,
): string[] {
  return Object.entries(META)
    .filter(([, meta]) => meta.category === category)
    .map(([action]) => action);
}

const SKIP_KEYS = new Set([
  "_id",
  "__v",
  "updatedAt",
  "createdAt",
  "messId",
  "monthId",
  // Receipt data URLs must never render in the audit diff.
  "receiptImage",
]);

function isPlainObject(v: unknown): v is Record<string, unknown> {
  return typeof v === "object" && v !== null && !Array.isArray(v);
}

function formatValue(field: string, value: unknown): string {
  if (value === null || value === undefined || value === "") return "—";
  if (field.endsWith("Paisa") && typeof value === "number") {
    return formatBDT(value);
  }
  if (typeof value === "boolean") return value ? "হ্যাঁ" : "না";
  if (Array.isArray(value)) return `${toBnDigits(value.length)}টি`;
  if (isPlainObject(value)) return JSON.stringify(value);
  return String(value);
}

export interface ChangedField {
  field: string;
  beforeText: string;
  afterText: string;
}

export function extractChangedFields(
  before: unknown,
  after: unknown,
): ChangedField[] {
  const afterObj = isPlainObject(after) ? after : {};
  const beforeObj = isPlainObject(before) ? before : null;
  const keys = new Set([
    ...Object.keys(beforeObj ?? {}),
    ...Object.keys(afterObj),
  ]);
  const out: ChangedField[] = [];
  for (const field of keys) {
    if (SKIP_KEYS.has(field)) continue;
    const b = beforeObj?.[field];
    const a = afterObj[field];
    if (beforeObj && JSON.stringify(b) === JSON.stringify(a)) continue;
    out.push({
      field,
      beforeText: formatValue(field, b),
      afterText: formatValue(field, a),
    });
  }
  return out;
}

/** e.g. "২৪ ডিসেম্বর ২০২৬, রাত ১:০৪" — always Asia/Dhaka. */
export function formatDhakaDateTime(iso: string | Date): string {
  const date = iso instanceof Date ? iso : new Date(iso);
  if (Number.isNaN(date.getTime())) return "—";
  const formatted = new Intl.DateTimeFormat("bn-BD", {
    timeZone: "Asia/Dhaka",
    day: "numeric",
    month: "long",
    year: "numeric",
    hour: "numeric",
    minute: "2-digit",
    hour12: true,
  }).format(date);
  return formatted;
}
