import { dhakaMonthRangeUtc, formatMonthLabelBn, toBnDigits } from "./date";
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
  MEAL_SLOTS_UPDATED: { labelBn: "মিল স্লট বদলানো হয়েছে", category: "mess", tone: "neutral" },
  MEALS_BULK_UPDATED: { labelBn: "দৈনিক মিল আপডেট হয়েছে", category: "meal", tone: "neutral" },
  MEAL_SELF_UPDATED: { labelBn: "নিজের মিল বদলানো হয়েছে", category: "meal", tone: "neutral" },
  EXPENSE_CREATED: { labelBn: "খরচ যোগ করা হয়েছে", category: "expense", tone: "neutral" },
  EXPENSE_UPDATED: { labelBn: "খরচ বদলানো হয়েছে", category: "expense", tone: "warning" },
  EXPENSE_DELETED: { labelBn: "খরচ মুছে ফেলা হয়েছে", category: "expense", tone: "danger" },
  EXPENSE_SUBMITTED: { labelBn: "বাজার খরচ জমা দেওয়া হয়েছে (যাচাই বাকি)", category: "expense", tone: "warning" },
  EXPENSE_APPROVED: { labelBn: "বাজার খরচ অনুমোদন করা হয়েছে", category: "expense", tone: "positive" },
  EXPENSE_REJECTED: { labelBn: "বাজার খরচ বাতিল করা হয়েছে", category: "expense", tone: "danger" },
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

/** Internal/noise keys that must never render in the audit detail. */
const SKIP_KEYS = new Set([
  "id",
  "_id",
  "__v",
  "version",
  "messId",
  "monthId",
  "entityId",
  "expenseId",
  "actorUserId",
  "userId",
  "firebaseUid",
  "createdBy",
  "updatedBy",
  "updatedByEmail",
  "verifiedBy",
  "resolvedByUserId",
  "createdAt",
  "updatedAt",
  "isDeleted",
  "claimCode",
  "transferKey",
  // Receipt data URLs must never render in the audit diff.
  "receiptImage",
]);

/**
 * Secondary fields whose zero/false value carries no information on a
 * creation/deletion snapshot (e.g. a fresh expense always has ৳০ বাকি শোধ).
 * On an update they still show, because changing to/from zero is the change.
 */
const ZERO_ONLY_INTERNAL_KEYS = new Set([
  "bakiPaidPaisa",
  "bakiRemainingPaisa",
  "guest",
  "guestMeals",
  "hasReceipt",
]);

/** Bengali label for every field that can appear in an audit payload. */
export const AUDIT_FIELD_LABELS_BN: Record<string, string> = {
  date: "তারিখ",
  desc: "বিবরণ",
  description: "বিবরণ",
  name: "নাম",
  displayName: "সদস্যের নাম",
  category: "ধরন",
  source: "উৎস",
  amountPaisa: "পরিমাণ",
  bakiPaidPaisa: "বাকি শোধ",
  bakiRemainingPaisa: "বাকি আছে",
  paidByMemberId: "পরিশোধকারী",
  approvalStatus: "যাচাইয়ের অবস্থা",
  submittedByMemberId: "জমা দিয়েছেন",
  rejectionReason: "বাতিলের কারণ",
  items: "বাজার লিস্ট",
  memberId: "সদস্য",
  status: "অবস্থা",
  role: "ভূমিকা",
  totalMeals: "মোট মিল",
  breakfast: "সকাল",
  mealSlots: "মিল স্লট",
  sehri: "সেহরি",
  iftar: "ইফতার",
  lunch: "দুপুর",
  dinner: "রাত",
  guest: "গেস্ট",
  guestMeals: "গেস্ট মিল",
  isPaid: "বিল পরিশোধ",
  trxId: "TrxID",
  method: "মাধ্যম",
  note: "নোট",
  carryForward: "জের স্থানান্তর",
  monthKey: "মাস",
  // Other plausible payload keys (serializers + inline audit payloads).
  paidFrom: "পরিশোধের উৎস",
  paidAt: "পরিশোধের সময়",
  assignedMemberId: "দায়িত্বপ্রাপ্ত সদস্য",
  assignedName: "দায়িত্বপ্রাপ্ত সদস্য",
  raisedByMemberId: "প্রশ্নকারী সদস্য",
  raisedByName: "প্রশ্নকারী",
  resolutionNote: "মীমাংসার নোট",
  resolvedAt: "মীমাংসার সময়",
  entityType: "এন্ট্রির ধরন",
  hasReceipt: "রসিদের ছবি",
  splitAmongMemberIds: "ভাগ হবে যাদের মধ্যে",
  memberIds: "সদস্যরা",
  previousManagerId: "আগের ম্যানেজার",
  phone: "মোবাইল নম্বর",
  senderPhone: "প্রেরকের মোবাইল নম্বর",
  claimStatus: "অ্যাকাউন্ট লিংক অবস্থা",
  joinedAt: "যোগ দেওয়ার তারিখ",
  leftAt: "বিদায়ের সময়",
  archivedAt: "আর্কাইভের সময়",
  mealCutoffHour: "মিল কাটঅফের সময়",
  inviteCodeRotated: "ইনভাইট লিংক নতুন করা",
  inviteCodeRegenerated: "ইনভাইট লিংক নতুন করা",
  currency: "মুদ্রা",
  plan: "প্ল্যান",
  gateway: "পেমেন্ট গেটওয়ে",
  billingCycle: "বিলিং চক্র",
  durationDays: "মেয়াদ (দিন)",
  validFrom: "মেয়াদ শুরু",
  validUntil: "মেয়াদ শেষ",
  requestedByName: "আবেদনকারী",
  requestedByEmail: "আবেদনকারীর ইমেইল",
  bkashNumber: "বিকাশ নম্বর",
  nagadNumber: "নগদ নম্বর",
  settled: "সেটেলমেন্ট সম্পন্ন",
  updatedCount: "আপডেট হওয়া এন্ট্রি",
  totalMealsForDate: "ওই দিনের মোট মিল",
  nextMonthKey: "পরের মাস",
  carryForwardSourceMonthKey: "জেরের উৎস মাস",
  carriedCount: "জের নেওয়া সদস্য",
  clearedNextMonthCarryForward: "পরের মাসের জের মোছা",
  mealRatePaisa: "প্রতি মিলের হার",
  cashInHandPaisa: "হাতে নগদ",
  bakiDuePaisa: "দোকানে বাকি",
  totalDepositsPaisa: "মোট জমা",
  expenseBakiPaidPaisa: "খরচের বাকি শোধ",
  totalAmountPaisa: "মোট পরিমাণ",
  openingBalancePaisa: "শুরুর জের",
  openingBalances: "শুরুর জের",
  balancePaisa: "ব্যালান্স",
  duePaisa: "বকেয়া",
  sharePaisa: "ভাগের পরিমাণ",
  mealCostPaisa: "মিলের খরচ",
  members: "সদস্য",
  meals: "মিল",
  expenses: "খরচ",
  bills: "বিল",
  deposits: "জমা",
  type: "ধরন",
  amount: "পরিমাণ",
  email: "ইমেইল",
  inviteCode: "ইনভাইট কোড",
  reason: "কারণ",
  approvedBy: "অনুমোদনকারী",
  rejectedBy: "বাতিলকারী",
  settledTransferKeys: "সেটেলমেন্ট চেক",
  title: "শিরোনাম",
  splitMemberIds: "ভাগ হবে যাদের মধ্যে",
  payerMemberId: "পরিশোধকারী",
};

/** Display order: identity first, money next, the rest as encountered. */
const FIELD_ORDER = [
  "date", "monthKey", "name", "desc", "description", "displayName",
  "memberId", "paidByMemberId", "assignedMemberId", "assignedName",
  "raisedByMemberId", "raisedByName", "previousManagerId",
  "category", "source", "paidFrom", "amountPaisa", "bakiPaidPaisa",
  "bakiRemainingPaisa", "method", "trxId", "isPaid", "paidAt",
  "breakfast", "lunch", "dinner", "guest", "guestMeals", "totalMeals",
  "role", "status", "claimStatus", "note",
];

/** Enum value -> Bengali, keyed by field where the meaning differs. */
const ENUM_LABELS_BN: Record<string, Record<string, string>> = {
  category: {
    bazaar: "বাজার", other: "অন্যান্য", electricity: "বিদ্যুৎ",
    gas: "গ্যাস", water: "পানি", internet: "ইন্টারনেট",
    rent: "বাসা ভাড়া", utility: "ইউটিলিটি", maid: "কাজের লোক",
  },
  source: { shared: "মেস ফান্ড", mess_fund: "মেস ফান্ড", personal: "ব্যক্তিগত", baki: "দোকানে বাকি", shop_baki: "দোকানে বাকি" },
  paidFrom: { shared: "মেস ফান্ড", mess_fund: "মেস ফান্ড", personal: "ব্যক্তিগত", baki: "দোকানে বাকি", shop_baki: "দোকানে বাকি" },
  status: {
    active: "সক্রিয়", left: "বিদায় নিয়েছেন", open: "খোলা",
    locked: "লকড", pending: "পেন্ডিং", verified: "ভেরিফায়েড",
    rejected: "বাতিল", scheduled: "নির্ধারিত", done: "সম্পন্ন",
    completed: "সম্পন্ন", resolved: "মীমাংসা হয়েছে",
    expired: "মেয়াদ শেষ", failed: "ব্যর্থ", archived: "আর্কাইভ করা",
  },
  approvalStatus: { verified: "ভেরিফায়েড", pending: "যাচাইয়ের অপেক্ষায়", rejected: "বাতিল" },
  role: { manager: "ম্যানেজার", co_manager: "কো-ম্যানেজার", member: "সদস্য" },
  method: {
    bkash: "বিকাশ", nagad: "নগদ", rocket: "রকেট",
    cash: "নগদ টাকা", bank: "ব্যাংক", manual: "ম্যানুয়াল",
  },
  gateway: { bkash: "বিকাশ", sslcommerz: "SSLCommerz", manual: "ম্যানুয়াল" },
  claimStatus: { claimed: "লিংক করা", unclaimed: "লিংক করা হয়নি" },
  plan: { free: "ফ্রি", pro: "প্রো" },
  billingCycle: { monthly: "মাসিক", yearly: "বার্ষিক" },
  currency: { BDT: "টাকা" },
  entityType: {
    Expense: "খরচ", Bill: "বিল", Deposit: "জমা", MealEntry: "মিল",
    Member: "সদস্য", MessMembership: "সদস্য", Mess: "মেস", Month: "মাস",
    BakiPayment: "বাকি পরিশোধ", BazaarDuty: "বাজার ডিউটি",
    EntryFlag: "প্রশ্ন", Subscription: "সাবস্ক্রিপশন",
  },
};

const OBJECT_ID_RE = /^[a-f0-9]{24}$/i;
const OBJECT_ID_ANYWHERE_RE = /[a-f0-9]{24}/gi;
const ISO_DATE_RE = /^\d{4}-\d{2}-\d{2}$/;
const MONTH_KEY_RE = /^\d{4}-(0[1-9]|1[0-2])$/;
const ISO_DATETIME_RE = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}/;

export type AuditMemberNames = ReadonlyMap<string, string> | Record<string, string>;

export interface AuditFormatOptions {
  /** Membership id -> display name, used to hide raw ObjectIds. */
  memberNames?: AuditMemberNames;
}

function resolveMemberName(
  id: string,
  memberNames?: AuditMemberNames,
): string | null {
  if (!memberNames) return null;
  const name =
    memberNames instanceof Map
      ? memberNames.get(id)
      : (memberNames as Record<string, string>)[id];
  return name?.trim() ? name : null;
}

export function auditFieldLabelBn(field: string): string {
  return AUDIT_FIELD_LABELS_BN[field] ?? field;
}

function isPlainObject(v: unknown): v is Record<string, unknown> {
  return typeof v === "object" && v !== null && !Array.isArray(v);
}

function isEmptyValue(value: unknown): boolean {
  return value === null || value === undefined || value === "";
}

/**
 * Format one audit value in Bengali. Returns null when the value is an
 * unresolved ObjectId that must be hidden rather than shown as hex.
 */
export function formatAuditValue(
  field: string,
  value: unknown,
  options: AuditFormatOptions = {},
): string | null {
  const { memberNames } = options;
  if (isEmptyValue(value)) return "—";
  if (typeof value === "boolean") {
    if (field === "isPaid") return value ? "পরিশোধ হয়েছে" : "পরিশোধ হয়নি";
    if (field === "hasReceipt") return value ? "আছে" : "নেই";
    if (field === "settled") return value ? "সম্পন্ন" : "বাকি";
    return value ? "হ্যাঁ" : "না";
  }
  if (typeof value === "number") {
    if (field.endsWith("Paisa")) return formatBDT(value);
    if (field === "mealCutoffHour") {
      return `${toBnDigits(String(value).padStart(2, "0"))}:০০`;
    }
    return toBnDigits(value);
  }
  if (Array.isArray(value)) {
    if (value.length === 0) return "—";
    const parts = value
      .map((item) => formatAuditValue(field, item, options))
      .filter((part): part is string => part !== null && part !== "—");
    // e.g. splitAmongMemberIds with no resolvable names: hide, never hex.
    if (parts.length === 0) return null;
    const allPrimitive = value.every(
      (item) => typeof item === "string" || typeof item === "number",
    );
    return allPrimitive ? parts.join(", ") : `${toBnDigits(value.length)}টি`;
  }
  if (isPlainObject(value)) {
    // Never JSON.stringify: nested payloads can embed ObjectIds.
    const parts = Object.entries(value)
      .filter(([key, v]) => !SKIP_KEYS.has(key) && !isEmptyValue(v))
      .map(([key, v]) => {
        const text = formatAuditValue(key, v, options);
        return text === null ? null : `${auditFieldLabelBn(key)}: ${text}`;
      })
      .filter((part): part is string => part !== null);
    return parts.length > 0 ? parts.join(" · ") : null;
  }
  const text = String(value);
  if (OBJECT_ID_RE.test(text)) return resolveMemberName(text, memberNames);
  const enumLabel = ENUM_LABELS_BN[field]?.[text] ?? ENUM_LABELS_BN[field]?.[text.toLowerCase()];
  if (enumLabel) return enumLabel;
  if (MONTH_KEY_RE.test(text) && field.toLowerCase().includes("month")) {
    return formatMonthLabelBn(text);
  }
  if (ISO_DATE_RE.test(text)) {
    const [y, m, d] = text.split("-").map(Number);
    return new Intl.DateTimeFormat("bn-BD", {
      timeZone: "UTC", day: "numeric", month: "long", year: "numeric",
    })
      .format(new Date(Date.UTC(y!, m! - 1, d!)))
      .replace(",", "");
  }
  if (ISO_DATETIME_RE.test(text)) return formatDhakaDateTime(text);
  // Scrub any embedded ObjectId hex from free-form strings.
  const scrubbed = text.replace(
    OBJECT_ID_ANYWHERE_RE,
    (hex) => resolveMemberName(hex, memberNames) ?? "•••",
  );
  // Displayed numbers in Bengali digits (identifiers stay as-is).
  if (["email", "trxId", "inviteCode", "phone", "senderPhone"].includes(field)) {
    return scrubbed;
  }
  return toBnDigits(scrubbed);
}

export interface ChangedField {
  field: string;
  labelBn: string;
  beforeText: string;
  afterText: string;
}

export type AuditDiffKind = "create" | "update" | "delete" | "none";

/** Creation/deletion snapshots render as key-value lists, updates as diffs. */
export function getAuditDiffKind(before: unknown, after: unknown): AuditDiffKind {
  const hasBefore = isPlainObject(before);
  const hasAfter = isPlainObject(after);
  if (hasBefore && hasAfter) return "update";
  if (hasAfter) return "create";
  if (hasBefore) return "delete";
  return "none";
}

export function extractChangedFields(
  before: unknown,
  after: unknown,
  options: AuditFormatOptions = {},
): ChangedField[] {
  const kind = getAuditDiffKind(before, after);
  if (kind === "none") return [];
  const beforeObj = isPlainObject(before) ? before : null;
  const afterObj = isPlainObject(after) ? after : null;
  const keys = [
    ...new Set([
      ...Object.keys(beforeObj ?? {}),
      ...Object.keys(afterObj ?? {}),
    ]),
  ];
  const out: ChangedField[] = [];
  for (const field of keys) {
    if (SKIP_KEYS.has(field)) continue;
    const b = beforeObj?.[field];
    const a = afterObj?.[field];
    if (kind === "update" && JSON.stringify(b) === JSON.stringify(a)) continue;
    if (kind !== "update") {
      // Snapshot: drop empty values and zero-only internal defaults.
      const snapshot = kind === "create" ? a : b;
      if (isEmptyValue(snapshot)) continue;
      if (
        ZERO_ONLY_INTERNAL_KEYS.has(field) &&
        (snapshot === 0 || snapshot === false)
      ) {
        continue;
      }
    }
    const beforeText = formatAuditValue(field, b, options);
    const afterText = formatAuditValue(field, a, options);
    // Unresolved ObjectId(s): omit the row instead of showing hex.
    // (On update, one resolved side still shows with a placeholder.)
    const unresolved =
      kind === "create"
        ? afterText === null
        : kind === "delete"
          ? beforeText === null
          : beforeText === null && afterText === null;
    if (unresolved) continue;
    out.push({
      field,
      labelBn: auditFieldLabelBn(field),
      beforeText: beforeText ?? "অজানা সদস্য",
      afterText: afterText ?? "অজানা সদস্য",
    });
  }
  const rank = (field: string) => {
    const i = FIELD_ORDER.indexOf(field);
    return i === -1 ? FIELD_ORDER.length : i;
  };
  return out
    .map((row, index) => ({ row, index }))
    .sort((x, y) => rank(x.row.field) - rank(y.row.field) || x.index - y.index)
    .map(({ row }) => row);
}

/** Bengali day-part for a 24h Dhaka hour: ভোর ৪–৬, সকাল ৬–১২, দুপুর ১২–৩,
 *  বিকাল ৩–৬, সন্ধ্যা ৬–৮, রাত ৮–৪. */
function dhakaTimePeriodBn(hour24: number): string {
  if (hour24 >= 4 && hour24 < 6) return "ভোর";
  if (hour24 >= 6 && hour24 < 12) return "সকাল";
  if (hour24 >= 12 && hour24 < 15) return "দুপুর";
  if (hour24 >= 15 && hour24 < 18) return "বিকাল";
  if (hour24 >= 18 && hour24 < 20) return "সন্ধ্যা";
  return "রাত";
}

/** e.g. "২৭ ডিসেম্বর, ২০২৬ · বিকাল ৪:০২" — always Asia/Dhaka. */
export function formatDhakaDateTime(iso: string | Date): string {
  const date = iso instanceof Date ? iso : new Date(iso);
  if (Number.isNaN(date.getTime())) return "—";
  const dateParts = new Intl.DateTimeFormat("bn-BD", {
    timeZone: "Asia/Dhaka",
    day: "numeric",
    month: "long",
    year: "numeric",
  }).formatToParts(date);
  const datePart = (type: string) =>
    dateParts.find((p) => p.type === type)?.value ?? "";
  const dateText = `${datePart("day")} ${datePart("month")}, ${datePart("year")}`;
  const timeParts = new Intl.DateTimeFormat("en-GB", {
    timeZone: "Asia/Dhaka",
    hour: "2-digit",
    minute: "2-digit",
    hourCycle: "h23",
  }).formatToParts(date);
  const part = (type: string) =>
    timeParts.find((p) => p.type === type)?.value ?? "0";
  const hour24 = Number(part("hour")) % 24;
  const hour12 = hour24 % 12 === 0 ? 12 : hour24 % 12;
  const timeText = `${dhakaTimePeriodBn(hour24)} ${toBnDigits(hour12)}:${toBnDigits(part("minute").padStart(2, "0"))}`;
  return `${dateText} · ${timeText}`;
}

/**
 * Month filter for the audit log: month-scoped events for that month PLUS
 * monthId:null events (MEMBER_ADDED, MEMBER_LEFT, MESS_CREATED,
 * INVITE_CODE_ROTATED, PRO_PLAN_ACTIVATED) created inside the Asia/Dhaka
 * month. Unknown month (monthId null) still matches the null-events leg.
 */
export function auditMonthFilter(
  monthId: unknown,
  monthKey: string,
): Record<string, unknown> {
  const { startUtc, nextStartUtc } = dhakaMonthRangeUtc(monthKey);
  return {
    $or: [
      ...(monthId ? [{ monthId }] : []),
      { monthId: null, createdAt: { $gte: startUtc, $lt: nextStartUtc } },
    ],
  };
}
