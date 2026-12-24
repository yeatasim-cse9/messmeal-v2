import "server-only";
import { requireAuth, type UserDocument } from "./auth";
import { AppError } from "./errors";

export { isSuperAdminEmail } from "./super-admin";
import { isSuperAdminEmail } from "./super-admin";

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
