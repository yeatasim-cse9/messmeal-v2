import { Schema, model, models, type Model, type Types } from "mongoose";
import {
  ENTRY_FLAG_ENTITY_TYPES,
  ENTRY_FLAG_STATUSES,
} from "@/lib/validators/transparency";

export type EntryFlagEntityType = (typeof ENTRY_FLAG_ENTITY_TYPES)[number];
export type EntryFlagStatus = (typeof ENTRY_FLAG_STATUSES)[number];

/**
 * A member's question/objection on a single expense or bill entry
 * (transparency). Any active member may raise; manager/co_manager
 * resolve. Flags never affect accounting math.
 */
export interface IEntryFlag {
  messId: Types.ObjectId;
  monthId: Types.ObjectId;
  entityType: EntryFlagEntityType;
  /** Expense or Bill _id, per entityType. */
  entityId: Types.ObjectId;
  raisedByMemberId: Types.ObjectId;
  note: string;
  status: EntryFlagStatus;
  resolutionNote: string | null;
  resolvedByUserId: Types.ObjectId | null;
  resolvedAt: Date | null;
  createdAt: Date;
  updatedAt: Date;
}

const entryFlagSchema = new Schema<IEntryFlag>(
  {
    messId: { type: Schema.Types.ObjectId, ref: "Mess", required: true },
    monthId: { type: Schema.Types.ObjectId, ref: "Month", required: true },
    entityType: {
      type: String,
      enum: ENTRY_FLAG_ENTITY_TYPES,
      required: true,
    },
    entityId: { type: Schema.Types.ObjectId, required: true },
    raisedByMemberId: {
      type: Schema.Types.ObjectId,
      ref: "MessMembership",
      required: true,
    },
    note: { type: String, required: true, trim: true, minlength: 3, maxlength: 300 },
    status: { type: String, enum: ENTRY_FLAG_STATUSES, default: "open" },
    resolutionNote: { type: String, trim: true, maxlength: 300, default: null },
    resolvedByUserId: {
      type: Schema.Types.ObjectId,
      ref: "User",
      default: null,
    },
    resolvedAt: { type: Date, default: null },
  },
  { timestamps: true },
);

entryFlagSchema.index({ messId: 1, monthId: 1, status: 1, createdAt: -1 });

export const EntryFlag: Model<IEntryFlag> =
  (models.EntryFlag as Model<IEntryFlag> | undefined) ??
  model<IEntryFlag>("EntryFlag", entryFlagSchema);
