import { describe, expect, it } from "vitest";
import {
  bdPhoneSchema,
  createMemberSchema,
  updateMemberSchema,
} from "@/lib/validators/member";

describe("bdPhoneSchema", () => {
  it("accepts valid BD numbers, hyphenated, and empty", () => {
    expect(bdPhoneSchema.parse("01712345678")).toBe("01712345678");
    expect(bdPhoneSchema.parse("018-1234-5678")).toBe("01812345678");
    expect(bdPhoneSchema.parse("")).toBe("");
    expect(bdPhoneSchema.parse(undefined)).toBeUndefined();
  });
  it("rejects invalid numbers", () => {
    expect(() => bdPhoneSchema.parse("01212345678")).toThrow();
    expect(() => bdPhoneSchema.parse("12345")).toThrow();
  });
});

describe("createMemberSchema", () => {
  it("validates min length, defaults role, allows co_manager", () => {
    expect(createMemberSchema.parse({ displayName: "রাহিম" }).role).toBe("member");
    expect(
      createMemberSchema.parse({ displayName: "করিম", role: "co_manager" }).role,
    ).toBe("co_manager");
    expect(() => createMemberSchema.parse({ displayName: "ক" })).toThrow();
    expect(() =>
      createMemberSchema.parse({ displayName: "করিম", role: "manager" }),
    ).toThrow();
  });
});

describe("updateMemberSchema", () => {
  it("validates actions and profile updates", () => {
    for (const action of ["regenerate_claim_code", "reactivate", "transfer_manager"] as const) {
      expect(updateMemberSchema.parse({ action }).action).toBe(action);
    }
    expect(updateMemberSchema.parse({ displayName: "নতুন নাম" }).displayName).toBe("নতুন নাম");
    expect(updateMemberSchema.parse({ role: "co_manager" }).role).toBe("co_manager");
    expect(() => updateMemberSchema.parse({})).toThrow();
    expect(() => updateMemberSchema.parse({ action: "delete" })).toThrow();
  });
});
