import { NextResponse } from "next/server";
import { connectDB } from "@/lib/db";
import { AppError, handleApiError } from "@/lib/errors";
import { getCurrentUser } from "@/lib/auth";
import { rateLimitResponse } from "@/lib/rate-limit";
import { Mess } from "@/models/Mess";
import { MessMembership } from "@/models/MessMembership";

const INVALID_CODE_MESSAGE =
  "কোডটি সঠিক নয় বা ইতিমধ্যেই ব্যবহৃত হয়ে গেছে";

/**
 * Public join-code preview (no auth): tells the join screen which mess a
 * code belongs to before signup. Claim codes are checked first, then
 * mess invite codes. Only mess/member display names and role are
 * returned — no phone, email or ids.
 */
export async function GET(req: Request) {
  try {
    const limited = rateLimitResponse(req, "messes/join/preview", 20);
    if (limited) return limited;

    const code = (new URL(req.url).searchParams.get("code") ?? "")
      .trim()
      .toUpperCase();
    if (code.length < 6 || code.length > 20) {
      throw new AppError(404, "INVALID_CODE", INVALID_CODE_MESSAGE);
    }

    await connectDB();

    // 1) Claim code for a pre-added member.
    const claim = await MessMembership.findOne({
      claimCode: code,
      status: "active",
      claimStatus: "unclaimed",
    })
      .select("messId displayName role")
      .lean();
    if (claim) {
      const mess = await Mess.findOne({ _id: claim.messId, archivedAt: null })
        .select("name")
        .lean();
      if (!mess) {
        throw new AppError(404, "INVALID_CODE", INVALID_CODE_MESSAGE);
      }
      const user = await getCurrentUser(req).catch(() => null);
      const alreadyMember = user
        ? !!(await MessMembership.findOne({
            messId: claim.messId,
            userId: user._id,
            status: "active",
          })
            .select("_id")
            .lean())
        : false;
      return NextResponse.json({
        kind: "claim",
        messName: mess.name,
        memberName: claim.displayName,
        role: claim.role,
        ...(alreadyMember ? { alreadyMember: true } : {}),
      });
    }

    // 2) Mess invite code.
    const mess = await Mess.findOne({ inviteCode: code, archivedAt: null })
      .select("name")
      .lean();
    if (mess) {
      const user = await getCurrentUser(req).catch(() => null);
      const alreadyMember = user
        ? !!(await MessMembership.findOne({
            messId: mess._id,
            userId: user._id,
            status: "active",
          })
            .select("_id")
            .lean())
        : false;
      return NextResponse.json({
        kind: "invite",
        messName: mess.name,
        ...(alreadyMember ? { alreadyMember: true } : {}),
      });
    }

    throw new AppError(404, "INVALID_CODE", INVALID_CODE_MESSAGE);
  } catch (err) {
    return handleApiError(err);
  }
}
