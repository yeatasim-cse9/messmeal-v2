/** Only same-site relative paths; blocks //host, protocols, backslashes. */
export function sanitizeRedirectPath(path?: string | null): string {
  if (!path) return "/dashboard";
  const trimmed = path.trim();
  if (
    !trimmed.startsWith("/") ||
    trimmed.startsWith("//") ||
    trimmed.startsWith("/\\") ||
    trimmed.includes("\\") ||
    /[\u0000-\u001f]/.test(trimmed)
  ) {
    return "/dashboard";
  }
  return trimmed;
}
