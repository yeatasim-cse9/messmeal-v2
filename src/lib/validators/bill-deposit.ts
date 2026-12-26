import { z } from "zod";
import { ISO_DATE_REGEX } from "@/types/domain";
import { receiptImageSchema } from "./transparency";

const amountTaka = z.number().finite().positive().max(10_000_000);
const date = z.string().regex(ISO_DATE_REGEX, "তারিখের ফরম্যাট YYYY-MM-DD হতে হবে");
export const depositMethodSchema = z.enum(["bKash", "Nagad", "Rocket", "cash", "bank"]);

export const createBillSchema = z.object({
  date,
  name: z.string().trim().min(2).max(80),
  amountTaka,
  paidByMemberId: z.string().optional().nullable(),
  splitAmongMemberIds: z.array(z.string().min(1)).default([]),
  receiptImage: receiptImageSchema,
});
export const updateBillSchema = createBillSchema;
export const toggleBillPaidSchema = z.object({ isPaid: z.boolean() });

export const createDepositSchema = z.object({
  date,
  memberId: z.string().min(1),
  amountTaka,
  method: depositMethodSchema,
  trxId: z.string().trim().max(60).optional().default(""),
});

export const selfDepositSchema = z
  .object({
    date,
    amountTaka,
    method: depositMethodSchema,
    trxId: z.string().trim().max(60).optional().default(""),
  })
  .refine((v) => v.method === "cash" || (v.trxId?.trim().length ?? 0) >= 4, {
    message: "bKash/Nagad/Rocket/Bank জমায় TrxID (কমপক্ষে ৪ অক্ষর) দিন",
    path: ["trxId"],
  });

export const updateDepositSchema = z.union([
  z.object({ action: z.enum(["verify", "reject"]) }),
  z.object({
    date,
    memberId: z.string().min(1),
    amountTaka,
    method: depositMethodSchema,
    trxId: z.string().trim().max(60).optional().default(""),
  }),
]);

export type CreateBillInput = z.infer<typeof createBillSchema>;
export type CreateDepositInput = z.infer<typeof createDepositSchema>;
export type SelfDepositInput = z.infer<typeof selfDepositSchema>;
export type UpdateDepositInput = z.infer<typeof updateDepositSchema>;
