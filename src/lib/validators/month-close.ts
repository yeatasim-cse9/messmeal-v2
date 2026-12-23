import { z } from "zod";

export const closeMonthSchema = z.object({
  carryForward: z.boolean().default(true),
  acknowledgeBaki: z.boolean().default(false),
});

export const reopenMonthSchema = z.object({
  reason: z
    .string()
    .trim()
    .min(5, "কারণ কমপক্ষে ৫ অক্ষরের হতে হবে")
    .max(200),
});

export type CloseMonthInput = z.infer<typeof closeMonthSchema>;
export type ReopenMonthInput = z.infer<typeof reopenMonthSchema>;
