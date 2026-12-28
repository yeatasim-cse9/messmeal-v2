export const MESS_ROLES = ["manager", "co_manager", "member"] as const;
export type MessRole = (typeof MESS_ROLES)[number];

export const MEMBERSHIP_STATUSES = ["active", "left"] as const;
export type MembershipStatus = (typeof MEMBERSHIP_STATUSES)[number];

export const CLAIM_STATUSES = ["claimed", "unclaimed"] as const;
export type ClaimStatus = (typeof CLAIM_STATUSES)[number];

export const MONTH_STATUSES = ["open", "locked"] as const;
export type MonthStatus = (typeof MONTH_STATUSES)[number];

export const EXPENSE_CATEGORIES = ["bazaar", "other"] as const;
export type ExpenseCategory = (typeof EXPENSE_CATEGORIES)[number];

export const EXPENSE_SOURCES = ["shared", "personal", "baki"] as const;
export type ExpenseSource = (typeof EXPENSE_SOURCES)[number];

/** Shopper submissions wait as "pending"; legacy/manager rows are "verified". */
export const EXPENSE_APPROVAL_STATUSES = ["verified", "pending", "rejected"] as const;
export type ExpenseApprovalStatus = (typeof EXPENSE_APPROVAL_STATUSES)[number];

export const BAKI_PAY_SOURCES = ["shared", "personal"] as const;
export type BakiPaySource = (typeof BAKI_PAY_SOURCES)[number];

export const DEPOSIT_METHODS = ["bKash", "Nagad", "Rocket", "cash", "bank"] as const;
export type DepositMethod = (typeof DEPOSIT_METHODS)[number];

export const DEPOSIT_STATUSES = ["pending", "verified", "rejected"] as const;
export type DepositStatus = (typeof DEPOSIT_STATUSES)[number];

export const SUBSCRIPTION_PLANS = ["free", "pro"] as const;
export type SubscriptionPlan = (typeof SUBSCRIPTION_PLANS)[number];

export const PAYMENT_GATEWAYS = ["bkash", "sslcommerz", "manual"] as const;
export type PaymentGateway = (typeof PAYMENT_GATEWAYS)[number];

export const SUBSCRIPTION_STATUSES = ["pending", "active", "expired", "failed"] as const;
export type SubscriptionStatus = (typeof SUBSCRIPTION_STATUSES)[number];

/** Money is always stored as integer paisa (1 BDT = 100 paisa). */
export function isIntegerPaisa(n: unknown): n is number {
  return typeof n === "number" && Number.isInteger(n) && n >= 0;
}

/** Signed variant, e.g. opening balances that may be negative. */
export function isSignedIntegerPaisa(n: unknown): n is number {
  return typeof n === "number" && Number.isInteger(n);
}

export const MONTH_KEY_REGEX = /^\d{4}-(0[1-9]|1[0-2])$/;
export const ISO_DATE_REGEX = /^\d{4}-(0[1-9]|1[0-2])-(0[1-9]|[12]\d|3[01])$/;
