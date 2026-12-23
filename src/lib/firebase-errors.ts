const MESSAGES: Record<string, string> = {
  "auth/invalid-credential": "ইমেইল বা পাসওয়ার্ড ভুল হয়েছে",
  "auth/invalid-email": "সঠিক ইমেইল ঠিকানা দিন",
  "auth/user-not-found": "এই ইমেইলে কোনো অ্যাকাউন্ট নেই",
  "auth/wrong-password": "পাসওয়ার্ড ভুল হয়েছে",
  "auth/email-already-in-use": "এই ইমেইলে আগেই অ্যাকাউন্ট আছে, লগইন করুন",
  "auth/weak-password": "পাসওয়ার্ড অন্তত ৬ অক্ষরের হতে হবে",
  "auth/too-many-requests": "অনেকবার চেষ্টা হয়েছে, কিছুক্ষণ পরে আবার চেষ্টা করুন",
  "auth/popup-closed-by-user": "লগইন উইন্ডো বন্ধ করে দেওয়া হয়েছে",
  "auth/popup-blocked": "ব্রাউজার লগইন উইন্ডো আটকে দিয়েছে, popup অনুমতি দিন",
  "auth/network-request-failed": "ইন্টারনেট সংযোগে সমস্যা, আবার চেষ্টা করুন",
  "auth/user-disabled": "এই অ্যাকাউন্ট বন্ধ করা হয়েছে",
  "auth/operation-not-allowed": "এই লগইন পদ্ধতি এখন চালু নেই",
  "auth/unauthorized-domain":
    "এই ওয়েবসাইটের ঠিকানা থেকে লগইন অনুমোদিত নয়, অ্যাডমিনকে জানান",
  "auth/account-exists-with-different-credential":
    "এই ইমেইলে অন্য পদ্ধতিতে অ্যাকাউন্ট আছে, সেই পদ্ধতিতে লগইন করুন",
};

export function mapFirebaseAuthError(err: unknown): string {
  const code =
    typeof err === "object" && err !== null && "code" in err
      ? String((err as { code: unknown }).code)
      : "";
  return MESSAGES[code] ?? "লগইনে সমস্যা হয়েছে, আবার চেষ্টা করুন";
}
