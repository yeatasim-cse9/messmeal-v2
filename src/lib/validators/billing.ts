import { z } from "zod";

const BD_PHONE_REGEX = /^01[3-9]\d{8}$/;

/** Required BD mobile (spaces/hyphens stripped), unlike optional bdPhoneSchema. */
export const requiredBdPhoneSchema = z
  .string()
  .trim()
  .transform((v) => v.replace(/[\s-]/g, ""))
  .refine((v) => BD_PHONE_REGEX.test(v), {
    message: "সঠিক বাংলাদেশি মোবাইল নম্বর দিন (01XXXXXXXXX)",
  });

export const upgradeRequestSchema = z.object({
  billingCycle: z.enum(["monthly", "yearly"]),
  method: z.enum(["bKash", "Nagad"]),
  senderPhone: requiredBdPhoneSchema,
  trxId: z.string().trim().min(5, "সঠিক TrxID দিন").max(40),
});

export const adminPaymentDecisionSchema = z.object({
  decision: z.enum(["approve", "reject"]),
  note: z.string().trim().max(200).optional().default(""),
});

export type UpgradeRequestInput = z.infer<typeof upgradeRequestSchema>;
export type AdminPaymentDecisionInput = z.infer<
  typeof adminPaymentDecisionSchema
>;
