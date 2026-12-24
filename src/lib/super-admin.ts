/** Pure super-admin email check (no server-only deps, safe to import anywhere). */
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
