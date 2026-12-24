import { beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));
vi.mock("@/lib/db", () => ({ connectDB: vi.fn(async () => {}) }));

const claimFindOne = vi.fn();
const messFindById = vi.fn();
const messFindOne = vi.fn();
vi.mock("@/models/MessMembership", () => ({
  MessMembership: { findOne: (...a: unknown[]) => claimFindOne(...a) },
}));
vi.mock("@/models/Mess", () => ({
  Mess: {
    findById: (...a: unknown[]) => messFindById(...a),
    findOne: (...a: unknown[]) => messFindOne(...a),
  },
}));

const requireSuperAdmin = vi.fn();
vi.mock("@/lib/admin", () => ({
  requireSuperAdmin: (...a: unknown[]) => requireSuperAdmin(...a),
}));
const configFindOne = vi.fn();
const configUpdate = vi.fn();
vi.mock("@/models/PlatformConfig", () => ({
  PlatformConfig: {
    findOne: (...a: unknown[]) => configFindOne(...a),
    findOneAndUpdate: (...a: unknown[]) => configUpdate(...a),
  },
}));

import { assertCanAddMember } from "@/lib/plans";
import {
  mergePlatformConfig,
  platformConfigPatchSchema,
} from "@/lib/platform-config";
import { GET as previewGET } from "@/app/api/messes/join/preview/route";
import { GET as configGET, PATCH as configPATCH } from "@/app/api/admin/config/route";
import { AppError } from "@/lib/errors";

const lean = (v: unknown) => ({ select: () => ({ lean: async () => v }) });
const req = (url: string, init?: RequestInit) =>
  new Request(url, { headers: { "x-forwarded-for": `10.0.0.${Math.floor(Math.random() * 200) + 1}` }, ...init });

beforeEach(() => vi.clearAllMocks());

describe("assertCanAddMember custom limit", () => {
  it("allows up to custom free limit, blocks at it with Bengali digits", () => {
    expect(() => assertCanAddMember({ plan: "free" }, 9, 10)).not.toThrow();
    expect(() => assertCanAddMember({ plan: "free" }, 10, 10)).toThrowError(/১০ জন/);
    expect(() => assertCanAddMember({ plan: "free" }, 2, 3)).not.toThrow();
  });
  it("pro stays unlimited regardless of custom limit", () => {
    expect(() =>
      assertCanAddMember({ plan: "pro", planExpiresAt: null }, 99, 3),
    ).not.toThrow();
  });
});

describe("mergePlatformConfig + patch schema", () => {
  it("defaults when no doc", () => {
    const c = mergePlatformConfig(null);
    expect(c.freeMaxActiveMembers).toBe(5);
    expect(c.monthly.amountPaisa).toBe(9900);
    expect(c.yearly.durationDays).toBe(365);
  });
  it("doc overrides defaults", () => {
    const c = mergePlatformConfig({ freeMaxActiveMembers: 8, proMonthlyAmountPaisa: 14900, bkashNumber: "01979985191" });
    expect(c.freeMaxActiveMembers).toBe(8);
    expect(c.monthly.amountPaisa).toBe(14900);
    expect(c.bkashNumber).toBe("01979985191");
  });
  it("schema rejects out-of-bounds and empty patch", () => {
    expect(platformConfigPatchSchema.safeParse({ freeMaxActiveMembers: 0 }).success).toBe(false);
    expect(platformConfigPatchSchema.safeParse({ proMonthlyTaka: 0 }).success).toBe(false);
    expect(platformConfigPatchSchema.safeParse({}).success).toBe(false);
    expect(platformConfigPatchSchema.safeParse({ proMonthlyTaka: 149 }).success).toBe(true);
  });
});

describe("join preview", () => {
  it("claim preview returns only safe fields", async () => {
    claimFindOne.mockReturnValue(lean({ messId: "m1", displayName: "রাহিম", role: "member", phone: "01x" }));
    messFindById.mockReturnValue(lean({ name: "আদর্শ মেস" }));
    const res = await previewGET(req("http://x/api/messes/join/preview?code=ABC123"));
    expect(res.status).toBe(200);
    const body = await res.json();
    expect(body).toEqual({ kind: "claim", messName: "আদর্শ মেস", memberName: "রাহিম", role: "member" });
    expect(JSON.stringify(body)).not.toMatch(/phone|email|01x/);
  });
  it("invite preview", async () => {
    claimFindOne.mockReturnValue(lean(null));
    messFindOne.mockReturnValue(lean({ name: "আদর্শ মেস" }));
    const res = await previewGET(req("http://x/api/messes/join/preview?code=INV123"));
    expect(await res.json()).toEqual({ kind: "invite", messName: "আদর্শ মেস" });
  });
  it("invalid code 404 Bengali", async () => {
    claimFindOne.mockReturnValue(lean(null));
    messFindOne.mockReturnValue(lean(null));
    const res = await previewGET(req("http://x/api/messes/join/preview?code=NOPE123"));
    expect(res.status).toBe(404);
    expect((await res.json()).error.message).toContain("কোডটি সঠিক নয়");
  });
});

describe("admin config", () => {
  it("non-admin gets 403", async () => {
    requireSuperAdmin.mockRejectedValue(new AppError(403, "ADMIN_ONLY", "শুধু সুপার অ্যাডমিন"));
    const res = await configGET(req("http://x/api/admin/config"));
    expect(res.status).toBe(403);
  });
  it("admin GET returns merged config; PATCH converts taka to paisa", async () => {
    requireSuperAdmin.mockResolvedValue({ email: "admin@example.com" });
    configFindOne.mockReturnValue({ lean: async () => null });
    const res = await configGET(req("http://x/api/admin/config"));
    expect(res.status).toBe(200);
    expect((await res.json()).config.monthly.amountPaisa).toBe(9900);

    configUpdate.mockReturnValue({ lean: async () => ({ freeMaxActiveMembers: 8, proMonthlyAmountPaisa: 14900 }) });
    const patch = await configPATCH(req("http://x/api/admin/config", {
      method: "PATCH",
      headers: { "content-type": "application/json", "x-forwarded-for": "10.0.0.9" },
      body: JSON.stringify({ freeMaxActiveMembers: 8, proMonthlyTaka: 149 }),
    }));
    expect(patch.status).toBe(200);
    const updateArg = configUpdate.mock.calls[0]?.[1] as { $set: Record<string, unknown> };
    expect(updateArg.$set.proMonthlyAmountPaisa).toBe(14900);
    expect(updateArg.$set.updatedByEmail).toBe("admin@example.com");
  });
  it("PATCH validation rejects bad limit", async () => {
    requireSuperAdmin.mockResolvedValue({ email: "admin@example.com" });
    const res = await configPATCH(req("http://x/api/admin/config", {
      method: "PATCH",
      headers: { "content-type": "application/json", "x-forwarded-for": "10.0.0.10" },
      body: JSON.stringify({ freeMaxActiveMembers: 500 }),
    }));
    expect(res.status).toBe(400);
  });
});
