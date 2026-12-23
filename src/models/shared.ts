import { isIntegerPaisa, isSignedIntegerPaisa } from "@/types/domain";

/** Integer paisa, strictly greater than zero (amounts actually paid). */
export const positivePaisa = {
  type: Number,
  required: true,
  validate: {
    validator: (v: number) => isIntegerPaisa(v) && v > 0,
    message: "amountPaisa must be a positive integer (paisa)",
  },
};

/** Integer paisa, zero or more. */
export const nonNegativePaisa = {
  type: Number,
  required: true,
  validate: {
    validator: (v: number) => isIntegerPaisa(v),
    message: "amountPaisa must be a non-negative integer (paisa)",
  },
};

/** Signed integer paisa (opening balances may be negative). */
export const signedPaisa = {
  type: Number,
  required: true,
  validate: {
    validator: (v: number) => isSignedIntegerPaisa(v),
    message: "amountPaisa must be an integer (paisa)",
  },
};
