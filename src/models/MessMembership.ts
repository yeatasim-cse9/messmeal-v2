import { Schema, model, models, type Model, type Types } from "mongoose";
import {
  CLAIM_STATUSES,
  MEMBERSHIP_STATUSES,
  MESS_ROLES,
  type ClaimStatus,
  type MembershipStatus,
  type MessRole,
} from "@/types/domain";

export interface IMessMembership {
  messId: Types.ObjectId;
  /** Null for pre-added members who have not signed up / claimed yet. */
  userId: Types.ObjectId | null;
  displayName: string;
  phone?: string;
  role: MessRole;
  /** Soft-delete only: "left" members are never hard-deleted. */
  status: MembershipStatus;
  claimStatus: ClaimStatus;
  claimCode?: string;
  joinedAt: Date;
  leftAt?: Date | null;
  createdAt: Date;
  updatedAt: Date;
}

const messMembershipSchema = new Schema<IMessMembership>(
  {
    messId: { type: Schema.Types.ObjectId, ref: "Mess", required: true },
    userId: { type: Schema.Types.ObjectId, ref: "User", default: null },
    displayName: { type: String, required: true, trim: true },
    phone: { type: String, trim: true },
    role: { type: String, enum: MESS_ROLES, default: "member" },
    status: { type: String, enum: MEMBERSHIP_STATUSES, default: "active" },
    claimStatus: { type: String, enum: CLAIM_STATUSES, default: "unclaimed" },
    claimCode: { type: String, unique: true, sparse: true, trim: true },
    joinedAt: { type: Date, default: Date.now },
    leftAt: { type: Date, default: null },
  },
  { timestamps: true },
);

// One membership per user per mess — but only once claimed (userId set);
// many unclaimed pre-added members (userId: null) may coexist.
messMembershipSchema.index(
  { messId: 1, userId: 1 },
  {
    unique: true,
    partialFilterExpression: { userId: { $type: "objectId" } },
  },
);
messMembershipSchema.index({ messId: 1, status: 1 });

export const MessMembership: Model<IMessMembership> =
  (models.MessMembership as Model<IMessMembership> | undefined) ??
  model<IMessMembership>("MessMembership", messMembershipSchema);
