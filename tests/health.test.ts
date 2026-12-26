import { afterEach, describe, expect, it, vi } from "vitest";

const connectDB = vi.fn(async () => {});
const ping = vi.fn(async () => ({ ok: 1 }));

vi.mock("@/lib/db", () => ({ connectDB: (...a: unknown[]) => connectDB(...(a as [])) }));
vi.mock("mongoose", () => ({
  default: { connection: { db: { admin: () => ({ ping: () => ping() }) } } },
}));

import { GET } from "@/app/api/health/route";

const original = process.env.MONGODB_URI;
afterEach(() => {
  vi.clearAllMocks();
  if (original === undefined) delete process.env.MONGODB_URI;
  else process.env.MONGODB_URI = original;
});

describe("GET /api/health", () => {
  it("200 ok when DB connected", async () => {
    process.env.MONGODB_URI = "mongodb://example.invalid/db";
    connectDB.mockResolvedValue(undefined);
    ping.mockResolvedValue({ ok: 1 });
    const res = await GET();
    expect(res.status).toBe(200);
    await expect(res.json()).resolves.toMatchObject({ status: "ok", db: "connected" });
  });

  it("503 degraded when DB errors", async () => {
    process.env.MONGODB_URI = "mongodb://example.invalid/db";
    connectDB.mockRejectedValue(new Error("down"));
    const res = await GET();
    expect(res.status).toBe(503);
    await expect(res.json()).resolves.toMatchObject({ status: "degraded", db: "error" });
  });

  it("503 degraded when unconfigured", async () => {
    delete process.env.MONGODB_URI;
    const res = await GET();
    expect(res.status).toBe(503);
    await expect(res.json()).resolves.toMatchObject({
      status: "degraded",
      db: "unconfigured",
    });
    expect(connectDB).not.toHaveBeenCalled();
  });
});
