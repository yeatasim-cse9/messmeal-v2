import { beforeEach, describe, expect, it, vi } from "vitest";
import mongoose from "mongoose";

const state = vi.hoisted(() => ({
  membership: null as null | { role: string },
  mess: null as null | { _id: string },
}));

vi.mock("server-only", () => ({}));
vi.mock("@/lib/db", () => ({ connectDB: vi.fn(async () => {}) }));
vi.mock("@/lib/auth", () => ({
  requireAuth: vi.fn(async () => ({ _id: new mongoose.Types.ObjectId() })),
}));
vi.mock("@/models/MessMembership", () => ({
  MessMembership: { findOne: vi.fn(() => ({ lean: async () => state.membership })), find: vi.fn(() => ({ select: () => ({ session: async () => [] }) })) },
}));
vi.mock("@/models/Mess", () => ({
  Mess: { findOne: vi.fn(() => ({ lean: async () => state.mess })) },
}));
vi.mock("@/models/Month", () => ({
  Month: { findOne: vi.fn(() => ({ session: async () => null })), findOneAndUpdate: vi.fn(async () => null) },
}));

import { assertMonthOpen, generateCode, requireMessAccess } from "@/lib/rbac";
import { assertCanAddMember } from "@/lib/plans";
import { formatMonthLabelBn, getPrevMonthKey } from "@/lib/date";
import { AppError } from "@/lib/errors";

const messId = new mongoose.Types.ObjectId().toString();

async function expectAppError(p: Promise<unknown>, status: number, code: string) {
  await expect(p).rejects.toMatchObject({ statusCode: status, code });
  await expect(p).rejects.toBeInstanceOf(AppError);
}

describe("requireMessAccess", () => {
  beforeEach(() => { state.membership = null; state.mess = null; });

  it("rejects invalid ObjectId with 400", async () => {
    await expectAppError(requireMessAccess("not-an-id"), 400, "INVALID_MESS_ID");
  });

  it("rejects non-member with 403 without leaking existence", async () => {
    state.mess = { _id: messId };
    await expectAppError(requireMessAccess(messId), 403, "FORBIDDEN");
  });

  it("rejects insufficient role with 403", async () => {
    state.membership = { role: "member" };
    state.mess = { _id: messId };
    await expectAppError(requireMessAccess(messId, ["manager"]), 403, "INSUFFICIENT_ROLE");
  });

  it("succeeds when role matches", async () => {
    state.membership = { role: "manager" };
    state.mess = { _id: messId };
    const access = await requireMessAccess(messId, ["manager", "co_manager"]);
    expect(access.membership.role).toBe("manager");
    expect(access.mess).toBe(state.mess);
    expect(access.user).toBeTruthy();
  });
});

describe("assertMonthOpen", () => {
  it("throws 409 for locked, passes open", () => {
    expect(() => assertMonthOpen({ status: "locked" })).toThrowError(
      expect.objectContaining({ statusCode: 409, code: "MONTH_LOCKED" }),
    );
    expect(() => assertMonthOpen({ status: "open" })).not.toThrow();
  });
});

describe("assertCanAddMember", () => {
  it("blocks 6th member on free plan with 402", () => {
    expect(() => assertCanAddMember({ plan: "free" }, 5)).toThrowError(
      expect.objectContaining({ statusCode: 402, code: "PLAN_LIMIT_REACHED" }),
    );
    expect(() => assertCanAddMember({ plan: "free" }, 4)).not.toThrow();
  });

  it("allows on active pro plan", () => {
    const future = new Date(Date.now() + 86_400_000);
    expect(() => assertCanAddMember({ plan: "pro", planExpiresAt: future }, 50)).not.toThrow();
    expect(() => assertCanAddMember({ plan: "pro", planExpiresAt: null }, 50)).not.toThrow();
  });

  it("blocks on expired pro plan", () => {
    const past = new Date(Date.now() - 86_400_000);
    expect(() => assertCanAddMember({ plan: "pro", planExpiresAt: past }, 5)).toThrowError(
      expect.objectContaining({ statusCode: 402, code: "PLAN_LIMIT_REACHED" }),
    );
  });
});

describe("generateCode", () => {
  it("exact length, unambiguous alphabet", () => {
    for (const len of [6, 8, 10, 20]) {
      const code = generateCode(len);
      expect(code).toHaveLength(len);
      expect(code).toMatch(/^[ABCDEFGHJKLMNPQRSTUVWXYZ23456789]+$/);
      expect(code).not.toMatch(/[0O1I]/);
    }
    expect(generateCode()).toHaveLength(8);
  });
});

describe("date helpers", () => {
  it("getPrevMonthKey handles year rollover", () => {
    expect(getPrevMonthKey("2026-01")).toBe("2025-12");
    expect(getPrevMonthKey("2026-12")).toBe("2026-11");
  });
  it("formatMonthLabelBn", () => {
    expect(formatMonthLabelBn("2026-12")).toBe("ডিসেম্বর ২০২৬");
  });
});
