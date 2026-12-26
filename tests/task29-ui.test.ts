import { describe, expect, it } from "vitest";
import {
  buildMemberBreakdownLines,
  formatMemberBreakdownText,
  type MemberBreakdownInput,
} from "@/lib/breakdown";
import {
  RECEIPT_MAX_BYTES,
  RECEIPT_MAX_DIMENSION,
  RECEIPT_QUALITY,
  computeResizedDimensions,
  estimateDataUrlBytes,
  isReceiptTooLarge,
  validateReceiptDataUrl,
} from "@/lib/image-compress";
import { buildAutoRotation, upcomingDutyDates } from "@/lib/bazaar-duty";

const member: MemberBreakdownInput = {
  displayName: "রাহিম",
  messName: "চা মেস",
  monthLabel: "ডিসেম্বর ২০২৬",
  meals: 45,
  mealRatePaisa: 6250,
  openingBalancePaisa: 20000,
  depositPaisa: 400000,
  pendingDepositPaisa: 50000,
  personalPaidPaisa: 30000,
  billPaidPaisa: 0,
  foodCostPaisa: 281250,
  utilitySharePaisa: 60000,
  otherSharePaisa: 10000,
  totalCreditPaisa: 450000,
  totalDebitPaisa: 351250,
  balancePaisa: 98750,
};

describe("formatMemberBreakdownText", () => {
  it("renders Bengali formula receipt with পাবেন verdict", () => {
    const text = formatMemberBreakdownText(member);
    expect(text).toContain("চা মেস · ডিসেম্বর ২০২৬");
    expect(text).toContain("রাহিম — হিসাবের বিস্তারিত রসিদ");
    expect(text).toContain("আগের মাসের জের (ওপেনিং): ৳200");
    expect(text).toContain("জমা দিয়েছেন: ৳4,000");
    expect(text).toContain("নিজের পকেট থেকে বাজার/বাকি শোধ: ৳300");
    expect(text).toContain("= মোট জমা পক্ষ (ক্রেডিট): ৳4,500");
    expect(text).toContain("খাবারের ভাগ (৪৫ মিল × ৳62.50/মিল): ৳2,812.50");
    expect(text).toContain("ইউটিলিটি বিলের ভাগ: ৳600");
    expect(text).toContain("= মোট খরচ পক্ষ (ডেবিট): ৳3,512.50");
    expect(text).toContain("পেন্ডিং জমা (যাচাই বাকি, হিসাবে যোগ হয়নি): ৳500");
    expect(text).toContain("নিট ব্যালেন্স: ৳987.50 পাবেন");
  });

  it("negative balance says দেবেন, zero says মিলে গেছে", () => {
    expect(
      formatMemberBreakdownText({ ...member, balancePaisa: -12300 }),
    ).toContain("নিট ব্যালেন্স: ৳123 দেবেন");
    expect(
      formatMemberBreakdownText({ ...member, balancePaisa: 0 }),
    ).toContain("নিট ব্যালেন্স: ৳0 মিলে গেছে");
  });

  it("omits zero personal/bill/other/pending lines", () => {
    const keys = buildMemberBreakdownLines({
      ...member,
      personalPaidPaisa: 0,
      otherSharePaisa: 0,
      pendingDepositPaisa: 0,
    }).map((l) => l.key);
    expect(keys).toEqual([
      "opening",
      "deposit",
      "totalCredit",
      "food",
      "utility",
      "totalDebit",
    ]);
  });
});

describe("receipt image helpers", () => {
  it("constants match the contract (900px, q0.62, 180KB)", () => {
    expect(RECEIPT_MAX_DIMENSION).toBe(900);
    expect(RECEIPT_QUALITY).toBe(0.62);
    expect(RECEIPT_MAX_BYTES).toBe(180 * 1024);
  });

  it("resizes longest side to max, keeps aspect, never upscales", () => {
    expect(computeResizedDimensions(1800, 1200)).toEqual({
      width: 900,
      height: 600,
    });
    expect(computeResizedDimensions(600, 2400)).toEqual({
      width: 225,
      height: 900,
    });
    expect(computeResizedDimensions(800, 600)).toEqual({
      width: 800,
      height: 600,
    });
    expect(computeResizedDimensions(0, 0)).toEqual({ width: 1, height: 1 });
  });

  it("estimates data URL bytes and enforces the 180KB cap", () => {
    const small = `data:image/webp;base64,${"A".repeat(400)}`;
    expect(estimateDataUrlBytes(small)).toBe(300);
    expect(validateReceiptDataUrl(small)).toBeNull();
    expect(validateReceiptDataUrl(null)).toBeNull();
    expect(validateReceiptDataUrl(undefined)).toBeNull();

    const big = `data:image/jpeg;base64,${"A".repeat(300_000)}`;
    expect(isReceiptTooLarge(estimateDataUrlBytes(big))).toBe(true);
    expect(validateReceiptDataUrl(big)).toContain("১৮০ কেবি");
    expect(validateReceiptDataUrl("https://example.com/x.jpg")).toContain(
      "শুধু ছবি",
    );
  });
});

describe("bazaar duty auto-rotation", () => {
  it("current month: from today, skipping assigned dates", () => {
    const dates = upcomingDutyDates("2026-12", "2026-12-28", ["2026-12-29"]);
    expect(dates).toEqual(["2026-12-28", "2026-12-30", "2026-12-31"]);
  });

  it("future month starts at the 1st; past month has none", () => {
    expect(upcomingDutyDates("2027-01", "2026-12-28", [])).toHaveLength(31);
    expect(upcomingDutyDates("2026-11", "2026-12-28", [])).toEqual([]);
  });

  it("distributes evenly, counting existing duties", () => {
    const rotation = buildAutoRotation({
      monthKey: "2026-12",
      todayIso: "2026-12-26",
      memberIds: ["a", "b"],
      existingDuties: [
        { date: "2026-12-26", assignedMemberId: "a" },
        { date: "2026-12-27", assignedMemberId: "a" },
      ],
    });
    // Free dates 28..31; a already has 2, so b catches up first.
    expect(rotation).toEqual([
      { date: "2026-12-28", assignedMemberId: "b" },
      { date: "2026-12-29", assignedMemberId: "b" },
      { date: "2026-12-30", assignedMemberId: "a" },
      { date: "2026-12-31", assignedMemberId: "b" },
    ]);
  });

  it("no members -> no rotation", () => {
    expect(
      buildAutoRotation({
        monthKey: "2026-12",
        todayIso: "2026-12-26",
        memberIds: [],
        existingDuties: [],
      }),
    ).toEqual([]);
  });
});
