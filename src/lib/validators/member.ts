import { z } from "zod";

const BD_PHONE_REGEX = /^01[3-9]\d{8}$/;

/** Optional BD mobile: empty/undefined allowed, spaces & hyphens stripped. */
export const bdPhoneSchema = z
  .string()
  .trim()
  .transform((v) => v.replace(/[\s-]/g, ""))
  .refine((v) => v === "" || BD_PHONE_REGEX.test(v), {
    message: "সঠিক বাংলাদেশি মোবাইল নম্বর দিন (01XXXXXXXXX)",
  })
  .optional();

export const createMemberSchema = z.object({
  displayName: z.string().trim().min(2).max(50),
  phone: bdPhoneSchema,
  role: z.enum(["member", "co_manager"]).default("member"),
});

export const updateMemberSchema = z
  .object({
    displayName: z.string().trim().min(2).max(50).optional(),
    phone: bdPhoneSchema,
    role: z.enum(["member", "co_manager"]).optional(),
    action: z
      .enum(["regenerate_claim_code", "reactivate", "transfer_manager"])
      .optional(),
  })
  .refine(
    (b) =>
      b.action !== undefined ||
      b.displayName !== undefined ||
      b.phone !== undefined ||
      b.role !== undefined,
    { message: "কোনো পরিবর্তন দেওয়া হয়নি" },
  );

export type CreateMemberInput = z.infer<typeof createMemberSchema>;
export type UpdateMemberInput = z.infer<typeof updateMemberSchema>;
