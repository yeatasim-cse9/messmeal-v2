/** Bangladesh-anchored date helpers (Asia/Dhaka, UTC+6, no DST). */
const DHAKA = "Asia/Dhaka";

function dhakaParts(date: Date): { year: string; month: string; day: string } {
  const parts = new Intl.DateTimeFormat("en-CA", {
    timeZone: DHAKA, year: "numeric", month: "2-digit", day: "2-digit",
  }).formatToParts(date);
  const get = (t: string) => parts.find((p) => p.type === t)?.value ?? "";
  return { year: get("year"), month: get("month"), day: get("day") };
}

export function getDhakaTodayISO(now: Date = new Date()): string {
  const { year, month, day } = dhakaParts(now);
  return `${year}-${month}-${day}`;
}

export function getDhakaMonthKey(now: Date = new Date()): string {
  const { year, month } = dhakaParts(now);
  return `${year}-${month}`;
}

export function getPrevMonthKey(monthKey: string): string {
  const [y = 0, m = 1] = monthKey.split("-").map(Number);
  const prev = new Date(Date.UTC(y, m - 2, 1));
  return `${prev.getUTCFullYear()}-${String(prev.getUTCMonth() + 1).padStart(2, "0")}`;
}

export function getNextMonthKey(monthKey: string): string {
  const [y = 0, m = 1] = monthKey.split("-").map(Number);
  const next = new Date(Date.UTC(y, m, 1));
  return `${next.getUTCFullYear()}-${String(next.getUTCMonth() + 1).padStart(2, "0")}`;
}

const MONTHS_BN = ["জানুয়ারি","ফেব্রুয়ারি","মার্চ","এপ্রিল","মে","জুন","জুলাই","আগস্ট","সেপ্টেম্বর","অক্টোবর","নভেম্বর","ডিসেম্বর"];
const BN_DIGITS = "০১২৩৪৫৬৭৮৯";
export function toBnDigits(value: string | number): string {
  return String(value).replace(/\d/g, (d) => BN_DIGITS[Number(d)] ?? d);
}

export function formatMonthLabelBn(monthKey: string): string {
  const [year = "", month = "1"] = monthKey.split("-");
  const name = MONTHS_BN[Number(month) - 1] ?? month;
  return `${name} ${toBnDigits(year)}`;
}

/** Last calendar day of a YYYY-MM month key as YYYY-MM-DD (28/29/30/31 safe). */
export function lastDayOfMonth(monthKey: string): string {
  const [y = 0, m = 1] = monthKey.split("-").map(Number);
  const day = new Date(Date.UTC(y, m, 0)).getUTCDate();
  return `${monthKey}-${String(day).padStart(2, "0")}`;
}

/** UTC instants bounding a YYYY-MM month in Asia/Dhaka (UTC+6, no DST). */
export function dhakaMonthRangeUtc(monthKey: string): { startUtc: Date; nextStartUtc: Date } {
  const [y = 0, m = 1] = monthKey.split("-").map(Number);
  const startUtc = new Date(Date.UTC(y, m - 1, 1) - 6 * 60 * 60 * 1000);
  const nextStartUtc = new Date(Date.UTC(y, m, 1) - 6 * 60 * 60 * 1000);
  return { startUtc, nextStartUtc };
}
