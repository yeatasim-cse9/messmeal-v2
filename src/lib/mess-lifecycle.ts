import { toBnDigits } from "./date";
import { AppError } from "./errors";
import type { MessRole } from "@/types/domain";

/**
 * Pure lifecycle guards for Task 23 (invite rotation, leave, archive,
 * creation cap). Kept DB-free so they are unit-testable; routes supply
 * the counts. Archive is a soft state (`Mess.archivedAt`): archived
 * messes vanish from lists/access/join but rows and audit history stay.
 */

/** Anti-spam cap: active (non-archived) messes one user may manage. */
export const MAX_MANAGED_MESSES = 10;

export function assertMessCreationCap(activeManagedCount: number): void {
  if (activeManagedCount >= MAX_MANAGED_MESSES) {
    throw new AppError(
      400,
      "MESS_LIMIT_REACHED",
      `আপনি ইতিমধ্যে ${toBnDigits(MAX_MANAGED_MESSES)}টি মেসের ম্যানেজার — নতুন মেস তৈরি করা যাবে না। আগে কোনো পুরোনো মেস আর্কাইভ করুন।`,
    );
  }
}

/**
 * A sole active manager cannot leave (the mess would be orphaned);
 * everyone else may soft-leave. `activeManagerCount` includes the caller.
 */
export function assertCanLeaveMess(
  role: MessRole,
  activeManagerCount: number,
): void {
  if (role === "manager" && activeManagerCount <= 1) {
    throw new AppError(
      409,
      "LAST_MANAGER",
      "আপনি এই মেসের একমাত্র ম্যানেজার — মেস ছাড়ার আগে অন্য কাউকে ম্যানেজার বানান",
    );
  }
}

/** Mongo filter fragment: mess is not archived (null also matches absent). */
export const NOT_ARCHIVED = { archivedAt: null } as const;

export function isArchived(mess: { archivedAt?: Date | null }): boolean {
  return mess.archivedAt != null;
}
