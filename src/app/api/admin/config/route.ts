import { NextResponse } from "next/server";
import { requireSuperAdmin } from "@/lib/admin";
import { connectDB } from "@/lib/db";
import { handleApiError } from "@/lib/errors";
import { takaToPaisa } from "@/lib/money";
import { PLAN_LIMITS, PRO_PRICING } from "@/lib/plans";
import {
  getPlatformConfig,
  mergePlatformConfig,
  platformConfigPatchSchema,
} from "@/lib/platform-config";
import { PlatformConfig } from "@/models/PlatformConfig";

export async function GET(req: Request) {
  try {
    await requireSuperAdmin(req);
    return NextResponse.json({ config: await getPlatformConfig() });
  } catch (err) {
    return handleApiError(err);
  }
}

export async function PATCH(req: Request) {
  try {
    const admin = await requireSuperAdmin(req);
    const body = platformConfigPatchSchema.parse(await req.json());

    const set: Record<string, number | string> = {
      updatedByEmail: admin.email ?? "",
    };
    if (body.freeMaxActiveMembers !== undefined) {
      set.freeMaxActiveMembers = body.freeMaxActiveMembers;
    }
    if (body.proMonthlyTaka !== undefined) {
      set.proMonthlyAmountPaisa = takaToPaisa(body.proMonthlyTaka);
    }
    if (body.proMonthlyDays !== undefined) {
      set.proMonthlyDays = body.proMonthlyDays;
    }
    if (body.proYearlyTaka !== undefined) {
      set.proYearlyAmountPaisa = takaToPaisa(body.proYearlyTaka);
    }
    if (body.proYearlyDays !== undefined) {
      set.proYearlyDays = body.proYearlyDays;
    }
    if (body.bkashNumber !== undefined) set.bkashNumber = body.bkashNumber;
    if (body.nagadNumber !== undefined) set.nagadNumber = body.nagadNumber;
    if (body.paymentNoteBn !== undefined) {
      set.paymentNoteBn = body.paymentNoteBn;
    }

    // Seed every untouched field with its default on first insert so the
    // singleton document is always complete.
    const defaults: Record<string, number | string> = {
      key: "default",
      freeMaxActiveMembers: PLAN_LIMITS.free.maxActiveMembers,
      proMonthlyAmountPaisa: PRO_PRICING.monthly.amountPaisa,
      proMonthlyDays: PRO_PRICING.monthly.durationDays,
      proYearlyAmountPaisa: PRO_PRICING.yearly.amountPaisa,
      proYearlyDays: PRO_PRICING.yearly.durationDays,
      bkashNumber: "",
      nagadNumber: "",
      paymentNoteBn: "",
    };
    const setOnInsert = Object.fromEntries(
      Object.entries(defaults).filter(([field]) => !(field in set)),
    );

    await connectDB();
    const doc = await PlatformConfig.findOneAndUpdate(
      { key: "default" },
      { $set: set, $setOnInsert: setOnInsert },
      { upsert: true, new: true, runValidators: true },
    ).lean();

    return NextResponse.json({ config: mergePlatformConfig(doc) });
  } catch (err) {
    return handleApiError(err);
  }
}
