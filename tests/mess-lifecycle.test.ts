import { beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));
vi.mock("@/lib/db", () => ({
  connectDB: vi.fn(async () => {}),
  withMongoTransaction: vi.fn(async (fn: (s: unknown) => unknown) => fn({})),
}));

const requireMessAccess = vi.fn();
const generateCode = vi.fn(() => "NEWCODE123");
const getOrCreateMonth = vi.fn(async () => ({ _id: "month1" }));
vi.mock("@/lib/rbac", () => ({
  requireMessAccess: (...a: unknown[]) => requireMessAccess(...a),
  generateCode: (...a: unknown[]) => generateCode(...(a as [])),
  getOrCreateMonth: (...a: unknown[]) => getOrCreateMonth(...(a as [])),
}));

const writeAuditLog = vi.fn(async () => ({}));
vi.mock("@/lib/audit", () => ({
  writeAuditLog: (...a: unknown[]) => writeAuditLog(...(a as [])),
}));

const requireAuth = vi.fn();
vi.mock("@/lib/auth", () => ({
  requireAuth: (...a: unknown[]) => requireAuth(...a),
}));

const messExists = vi.fn();
const messFindByIdAndUpdate = vi.fn();
const messCountDocuments = vi.fn();
const messCreate = vi.fn();
vi.mock("@/models/Mess", () => ({
  Mess: {
    exists: (...a: unknown[]) => messExists(...a),
    findByIdAndUpdate: (...a: unknown[]) => messFindByIdAndUpdate(...a),
    countDocuments: (...a: unknown[]) => messCountDocuments(...a),
    create: (...a: unknown[]) => messCreate(...a),
    find: vi.fn(),
  },
}));

const membershipCountDocuments = vi.fn();
const membershipFind = vi.fn();
const membershipCreate = vi.fn();
vi.mock("@/models/MessMembership", () => ({
  MessMembership: {
    countDocuments: (...a: unknown[]) => membershipCountDocuments(...a),
    find: (...a: unknown[]) => membershipFind(...a),
    create: (...a: unknown[]) => membershipCreate(...a),
    aggregate: vi.fn(),
  },
}));

import {
  MAX_MANAGED_MESSES,
  assertCanLeaveMess,
  assertMessCreationCap,
  isArchived,
} from "@/lib/mess-lifecycle";
import { POST as rotatePOST } from "@/app/api/messes/[messId]/invite/rotate/route";
import { POST as leavePOST } from "@/app/api/messes/[messId]/leave/route";
import { DELETE as messDELETE } from "@/app/api/messes/[messId]/route";
import { POST as messesPOST } from "@/app/api/messes/route";
import robots from "@/app/robots";
import sitemap from "@/app/sitemap";

/** Chainable, awaitable query stub (.session/.select/.lean + then). */
function q<T>(value: T) {
  const self = {
    session: () => self,
    select: () => self,
    lean: async () => value,
    then: (
      resolve: (v: T) => unknown,
      reject?: (e: unknown) => unknown,
    ) => Promise.resolve(value).then(resolve, reject),
  };
  return self;
}

const req = (url: string, init?: RequestInit) =>
  new Request(url, {
    headers: {
      "x-forwarded-for": `10.1.0.${Math.floor(Math.random() * 200) + 1}`,
      "Content-Type": "application/json",
    },
    ...init,
  });
const ctx = { params: Promise.resolve({ messId: "m1" }) };

function access(role: string) {
  const membership = {
    _id: "mb1",
    role,
    status: "active",
    leftAt: null as Date | null,
    save: vi.fn(async () => {}),
  };
  requireMessAccess.mockResolvedValue({
    user: { _id: "u1" },
    mess: { _id: "m1", inviteCode: "OLDCODE123" },
    membership,
  });
  return membership;
}

beforeEach(() => {
  vi.clearAllMocks();
  generateCode.mockReturnValue("NEWCODE123");
});

describe("lifecycle guards (pure)", () => {
  it("creation cap blocks at 10 with Bengali message", () => {
    expect(() => assertMessCreationCap(MAX_MANAGED_MESSES - 1)).not.toThrow();
    expect(() => assertMessCreationCap(MAX_MANAGED_MESSES)).toThrowError(
      /১০টি মেসের ম্যানেজার/,
    );
  });
  it("sole manager cannot leave; others can", () => {
    expect(() => assertCanLeaveMess("manager", 1)).toThrowError(
      /একমাত্র ম্যানেজার/,
    );
    expect(() => assertCanLeaveMess("manager", 2)).not.toThrow();
    expect(() => assertCanLeaveMess("member", 1)).not.toThrow();
    expect(() => assertCanLeaveMess("co_manager", 1)).not.toThrow();
  });
  it("isArchived", () => {
    expect(isArchived({})).toBe(false);
    expect(isArchived({ archivedAt: null })).toBe(false);
    expect(isArchived({ archivedAt: new Date() })).toBe(true);
  });
});

describe("invite rotation", () => {
  it("rotates code, audits, returns new code", async () => {
    access("co_manager");
    messExists.mockReturnValue(q(false));
    messFindByIdAndUpdate.mockReturnValue(
      q({ _id: "m1", inviteCode: "NEWCODE123" }),
    );
    const res = await rotatePOST(
      req("http://x/api/messes/m1/invite/rotate", { method: "POST" }),
      ctx,
    );
    expect(res.status).toBe(200);
    expect(await res.json()).toEqual({ inviteCode: "NEWCODE123" });
    expect(requireMessAccess).toHaveBeenCalledWith(
      "m1",
      ["manager", "co_manager"],
      expect.anything(),
    );
    expect(messFindByIdAndUpdate).toHaveBeenCalledWith(
      "m1",
      { $set: { inviteCode: "NEWCODE123" } },
      expect.objectContaining({ new: true }),
    );
    expect(writeAuditLog).toHaveBeenCalledWith(
      expect.objectContaining({ action: "INVITE_CODE_ROTATED" }),
      expect.anything(),
    );
  });

  it("retries on invite-code collision", async () => {
    access("manager");
    generateCode
      .mockReturnValueOnce("TAKEN12345")
      .mockReturnValueOnce("FRESH12345");
    messExists
      .mockReturnValueOnce(q(true))
      .mockReturnValueOnce(q(false));
    messFindByIdAndUpdate.mockReturnValue(
      q({ _id: "m1", inviteCode: "FRESH12345" }),
    );
    const res = await rotatePOST(
      req("http://x/api/messes/m1/invite/rotate", { method: "POST" }),
      ctx,
    );
    expect(await res.json()).toEqual({ inviteCode: "FRESH12345" });
  });
});

describe("leave mess", () => {
  it("member soft-leaves with audit", async () => {
    const membership = access("member");
    const res = await leavePOST(
      req("http://x/api/messes/m1/leave", { method: "POST" }),
      ctx,
    );
    expect(res.status).toBe(200);
    expect(await res.json()).toEqual({ ok: true });
    expect(membership.status).toBe("left");
    expect(membership.leftAt).toBeInstanceOf(Date);
    expect(membership.save).toHaveBeenCalled();
    expect(writeAuditLog).toHaveBeenCalledWith(
      expect.objectContaining({ action: "MEMBER_LEFT" }),
      expect.anything(),
    );
  });

  it("sole manager gets 409 LAST_MANAGER and stays active", async () => {
    const membership = access("manager");
    membershipCountDocuments.mockReturnValue(q(1));
    const res = await leavePOST(
      req("http://x/api/messes/m1/leave", { method: "POST" }),
      ctx,
    );
    expect(res.status).toBe(409);
    const body = await res.json();
    expect(body.error.code).toBe("LAST_MANAGER");
    expect(body.error.message).toContain("একমাত্র ম্যানেজার");
    expect(membership.status).toBe("active");
    expect(membership.save).not.toHaveBeenCalled();
  });

  it("manager may leave when another manager remains", async () => {
    const membership = access("manager");
    membershipCountDocuments.mockReturnValue(q(2));
    const res = await leavePOST(
      req("http://x/api/messes/m1/leave", { method: "POST" }),
      ctx,
    );
    expect(res.status).toBe(200);
    expect(membership.status).toBe("left");
  });
});

describe("archive mess", () => {
  it("manager archives (soft) with audit", async () => {
    access("manager");
    messFindByIdAndUpdate.mockImplementation((_id, update) =>
      q({ _id: "m1", archivedAt: update.$set.archivedAt }),
    );
    const res = await messDELETE(
      req("http://x/api/messes/m1", { method: "DELETE" }),
      ctx,
    );
    expect(res.status).toBe(200);
    expect(await res.json()).toEqual({ ok: true });
    expect(requireMessAccess).toHaveBeenCalledWith(
      "m1",
      ["manager"],
      expect.anything(),
    );
    const update = messFindByIdAndUpdate.mock.calls[0]?.[1] as {
      $set: { archivedAt: unknown };
    };
    expect(update.$set.archivedAt).toBeInstanceOf(Date);
    expect(writeAuditLog).toHaveBeenCalledWith(
      expect.objectContaining({ action: "MESS_ARCHIVED" }),
      expect.anything(),
    );
  });
});

describe("mess creation cap", () => {
  const managed = (n: number) =>
    Array.from({ length: n }, (_, i) => ({ messId: `m${i}` }));

  it("blocks the 11th managed mess with 400 Bengali", async () => {
    requireAuth.mockResolvedValue({ _id: "u1", name: "রাহিম" });
    membershipFind.mockReturnValue(q(managed(10)));
    messCountDocuments.mockReturnValue(q(10));
    const res = await messesPOST(
      req("http://x/api/messes", {
        method: "POST",
        body: JSON.stringify({ name: "নতুন মেস" }),
      }),
    );
    expect(res.status).toBe(400);
    const body = await res.json();
    expect(body.error.code).toBe("MESS_LIMIT_REACHED");
    expect(body.error.message).toContain("১০টি");
    expect(messCreate).not.toHaveBeenCalled();
  });

  it("archived messes do not count toward the cap", async () => {
    requireAuth.mockResolvedValue({ _id: "u1", name: "রাহিম", phone: undefined });
    membershipFind.mockReturnValue(q(managed(10)));
    messCountDocuments.mockReturnValue(q(9)); // one of the 10 is archived
    messCreate.mockResolvedValue([
      {
        _id: "new1",
        name: "নতুন মেস",
        inviteCode: "NEWCODE123",
        currency: "BDT",
        plan: "free",
        planExpiresAt: null,
        mealCutoffHour: 22,
        createdBy: "u1",
        createdAt: new Date(),
        updatedAt: new Date(),
      },
    ]);
    membershipCreate.mockResolvedValue([
      {
        _id: "mb9",
        messId: "new1",
        userId: "u1",
        displayName: "রাহিম",
        role: "manager",
        status: "active",
        claimStatus: "claimed",
        joinedAt: new Date(),
        leftAt: null,
      },
    ]);
    const res = await messesPOST(
      req("http://x/api/messes", {
        method: "POST",
        body: JSON.stringify({ name: "নতুন মেস" }),
      }),
    );
    expect(res.status).toBe(201);
    expect(messCountDocuments).toHaveBeenCalledWith(
      expect.objectContaining({ archivedAt: null }),
    );
  });
});

describe("SEO robots/sitemap", () => {
  it("robots allows public, disallows private, points to sitemap", () => {
    const r = robots();
    const rules = Array.isArray(r.rules) ? r.rules[0] : r.rules;
    expect(rules?.allow).toContain("/");
    expect(rules?.allow).toContain("/privacy");
    expect(rules?.disallow).toContain("/dashboard");
    expect(rules?.disallow).toContain("/admin");
    expect(rules?.disallow).toContain("/api");
    expect(String(r.sitemap)).toMatch(/\/sitemap\.xml$/);
  });
  it("sitemap lists only public pages", () => {
    const urls = sitemap().map((e) => e.url);
    expect(urls).toHaveLength(4);
    expect(urls.some((u) => u.endsWith("/privacy"))).toBe(true);
    expect(urls.some((u) => u.endsWith("/terms"))).toBe(true);
    expect(urls.some((u) => u.includes("/dashboard"))).toBe(false);
  });
});
