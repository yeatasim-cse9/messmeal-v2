import "server-only";
import { requireAuth, type UserDocument } from "./auth";
import { AppError } from "./errors";

export function isSuperAdminEmail(
  email?: string | null,
  envList?: string,
): boolean {
  if (!email) return false;
  const list = envList ?? process.env.SUPER_ADMIN_EMAILS ?? "";
  const target = email.trim().toLowerCase();
  if (!target) return false;
  return list
    .split(",")
    .map((e) => e.trim().toLowerCase())
    .filter(Boolean)
    .includes(target);
}

export async function requireSuperAdmin(req?: Request): Promise<UserDocument> {
  const user = await requireAuth(req);
  if (!isSuperAdminEmail(user.email)) {
    throw new AppError(
      403,
      "ADMIN_ONLY",
      "শুধু সুপার অ্যাডমিন এই পেজে ঢুকতে পারবেন",
    );
  }
  return user;
}
