import { NextResponse } from "next/server";
import mongoose from "mongoose";
import { connectDB } from "@/lib/db";

export const dynamic = "force-dynamic";

/**
 * Health probe. Reports DB connectivity without leaking credentials:
 * "unconfigured" when MONGODB_URI is unset, "connected" after a live
 * ping, "error" when configured but unreachable.
 */
export async function GET(): Promise<NextResponse> {
  let db: "connected" | "unconfigured" | "error" = "unconfigured";
  if (process.env.MONGODB_URI) {
    try {
      await Promise.race([
        (async () => {
          await connectDB();
          await mongoose.connection.db?.admin().ping();
        })(),
        new Promise((_, reject) =>
          setTimeout(() => reject(new Error("health ping timeout")), 3000),
        ),
      ]);
      db = "connected";
    } catch {
      db = "error";
    }
  }
  const connected = db === "connected";
  return NextResponse.json(
    {
      status: connected ? "ok" : "degraded",
      db,
      timestamp: new Date().toISOString(),
    },
    { status: connected ? 200 : 503 },
  );
}
