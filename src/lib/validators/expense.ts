import { z } from "zod";
import { AppError } from "@/lib/errors";
import { ISO_DATE_REGEX } from "@/types/domain";
import { receiptImageSchema } from "./transparency";

const amountTaka = z.number().finite().positive().max(10_000_000);
const date = z.string().regex(ISO_DATE_REGEX, "তারিখের ফরম্যাট YYYY-MM-DD হতে হবে");

export const expenseItemSchema = z.object({
  name: z.string().trim().min(1).max(80),
  qty: z.string().trim().max(30).optional(),
  amountPaisa: z.number().int().nonnegative().max(1_000_000_000).optional(),
});

export const reviewExpenseSchema = z.object({
  action: z.enum(["approve", "reject"]),
  reason: z.string().trim().max(200).optional(),
});

export const createExpenseSchema = z
  .object({
    date,
    desc: z.string().trim().min(2).max(120),
    category: z.enum(["bazaar", "other"]),
    source: z.enum(["shared", "personal", "baki"]),
    paidByMemberId: z.string().optional().nullable(),
    amountTaka,
    items: z.array(expenseItemSchema).max(40).optional(),
    receiptImage: receiptImageSchema,
  })
  .refine((v) => v.source !== "personal" || !!v.paidByMemberId?.trim(), {
    message: "Personal খরচে কে দিয়েছেন তা বেছে নিন",
    path: ["paidByMemberId"],
  });

export const updateExpenseSchema = createExpenseSchema;

export const createBakiPaymentSchema = z
  .object({
    expenseId: z.string().min(1),
    date,
    paidFrom: z.enum(["shared", "personal"]),
    paidByMemberId: z.string().optional().nullable(),
    amountTaka,
    note: z.string().trim().max(120).optional(),
  })
  .refine((v) => v.paidFrom !== "personal" || !!v.paidByMemberId?.trim(), {
    message: "Personal থেকে শোধ করলে কে দিয়েছেন তা বেছে নিন",
    path: ["paidByMemberId"],
  });

export type CreateExpenseInput = z.infer<typeof createExpenseSchema>;
export type CreateBakiPaymentInput = z.infer<typeof createBakiPaymentSchema>;

/** Once baki repayments exist, source/amount cannot undercut what was paid. */
export function assertBakiEditAllowed(
  existing: { source: string; bakiPaidPaisa: number },
  next: { source: string; amountPaisa: number },
): void {
  if (
    existing.bakiPaidPaisa > 0 &&
    (next.source !== "baki" || next.amountPaisa < existing.bakiPaidPaisa)
  ) {
    throw new AppError(
      409,
      "BAKI_LOCKED",
      "এই বাকির আংশিক পরিশোধ হয়ে গেছে — উৎস বদলানো বা পরিশোধিত টাকার নিচে নামানো যাবে না",
    );
  }
}

export function assertBakiPaymentWithinRemaining(
  expenseAmountPaisa: number,
  alreadyPaidPaisa: number,
  payPaisa: number,
): void {
  if (payPaisa > expenseAmountPaisa - alreadyPaidPaisa) {
    throw new AppError(
      400,
      "OVERPAYMENT",
      "বাকির চেয়ে বেশি টাকা পরিশোধ করা যাবে না",
    );
  }
}
