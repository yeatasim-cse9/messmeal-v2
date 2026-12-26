import { z } from "zod";
import { ISO_DATE_REGEX } from "@/types/domain";

/**
 * Task 29 transparency validators: receipt photos, entry flags
 * (member questions on an expense/bill) and bazaar duty roster.
 *
 * Receipt images are client-compressed data URLs stored inline.
 * ~240k chars ≈ 180KB binary — enough for a readable receipt photo
 * while keeping Mongo documents and API payloads small.
 */
export const RECEIPT_IMAGE_MAX_LENGTH = 240_000;
export const RECEIPT_IMAGE_REGEX =
  /^data:image\/(jpeg|webp|png);base64,[A-Za-z0-9+/]+={0,2}$/;

export const receiptImageSchema = z
  .string()
  .max(RECEIPT_IMAGE_MAX_LENGTH, "রসিদের ছবি অনেক বড় — ছোট ছবি দিন")
  .regex(RECEIPT_IMAGE_REGEX, "রসিদের ছবি JPEG, WebP বা PNG হতে হবে")
  .nullable()
  .optional();

export type ReceiptImageInput = z.infer<typeof receiptImageSchema>;

const date = z
  .string()
  .regex(ISO_DATE_REGEX, "তারিখের ফরম্যাট YYYY-MM-DD হতে হবে");

/* ---------------- Entry flags ---------------- */

export const ENTRY_FLAG_ENTITY_TYPES = ["expense", "bill"] as const;
export const ENTRY_FLAG_STATUSES = ["open", "resolved"] as const;

export const createEntryFlagSchema = z.object({
  entityType: z.enum(ENTRY_FLAG_ENTITY_TYPES),
  entityId: z.string().min(1),
  note: z.string().trim().min(3).max(300),
});

export const resolveEntryFlagSchema = z.object({
  status: z.enum(["resolved"]).optional(),
  resolutionNote: z.string().trim().max(300).optional().nullable(),
});

export type CreateEntryFlagInput = z.infer<typeof createEntryFlagSchema>;
export type ResolveEntryFlagInput = z.infer<typeof resolveEntryFlagSchema>;

/* ---------------- Bazaar duties ---------------- */

export const BAZAAR_DUTY_STATUSES = [
  "scheduled",
  "completed",
  "missed",
] as const;

export const bazaarDutyItemSchema = z.object({
  date,
  assignedMemberId: z.string().min(1),
  status: z.enum(BAZAAR_DUTY_STATUSES).optional(),
  note: z.string().trim().max(300).optional().default(""),
});

/**
 * Accepts a single duty `{date, assignedMemberId, note?}` or a bulk
 * roster `{duties: [...]}` / `{assignments: [...]}`.
 */
export const createBazaarDutySchema = z
  .object({
    date: date.optional(),
    assignedMemberId: z.string().min(1).optional(),
    status: z.enum(BAZAAR_DUTY_STATUSES).optional(),
    note: z.string().trim().max(300).optional(),
    duties: z.array(bazaarDutyItemSchema).min(1).max(62).optional(),
    assignments: z.array(bazaarDutyItemSchema).min(1).max(62).optional(),
  })
  .refine(
    (v) =>
      (v.duties?.length ?? 0) > 0 ||
      (v.assignments?.length ?? 0) > 0 ||
      (!!v.date && !!v.assignedMemberId),
    { message: "ডিউটির তারিখ ও সদস্য দিন" },
  );

export type CreateBazaarDutyInput = z.infer<typeof createBazaarDutySchema>;
export type BazaarDutyItemInput = z.infer<typeof bazaarDutyItemSchema>;

/** Normalize single/bulk create payloads into a flat duty list. */
export function normalizeBazaarDutyCreate(
  input: CreateBazaarDutyInput,
): BazaarDutyItemInput[] {
  if (input.duties?.length) return input.duties;
  if (input.assignments?.length) return input.assignments;
  return [
    {
      date: input.date!,
      assignedMemberId: input.assignedMemberId!,
      status: input.status,
      note: input.note ?? "",
    },
  ];
}

export const updateBazaarDutySchema = z
  .object({
    status: z.enum(BAZAAR_DUTY_STATUSES).optional(),
    assignedMemberId: z.string().min(1).optional(),
    date: date.optional(),
    note: z.string().trim().max(300).optional(),
  })
  .refine((v) => Object.keys(v).length > 0, {
    message: "কিছু বদলানোর তথ্য দিন",
  });

export type UpdateBazaarDutyInput = z.infer<typeof updateBazaarDutySchema>;
