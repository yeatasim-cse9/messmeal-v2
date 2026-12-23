import { Schema, model, models, type Model, type Types } from "mongoose";

export interface IAuditLog {
  messId: Types.ObjectId;
  monthId: Types.ObjectId | null;
  actorUserId: Types.ObjectId;
  action: string;
  entityType: string;
  entityId: Types.ObjectId;
  before?: unknown;
  after?: unknown;
  createdAt: Date;
}

const auditLogSchema = new Schema<IAuditLog>(
  {
    messId: { type: Schema.Types.ObjectId, ref: "Mess", required: true },
    monthId: { type: Schema.Types.ObjectId, ref: "Month", default: null },
    actorUserId: { type: Schema.Types.ObjectId, ref: "User", required: true },
    action: { type: String, required: true, trim: true },
    entityType: { type: String, required: true, trim: true },
    entityId: { type: Schema.Types.ObjectId, required: true },
    before: { type: Schema.Types.Mixed },
    after: { type: Schema.Types.Mixed },
  },
  { timestamps: { createdAt: true, updatedAt: false } },
);

// Append-only: block every update/delete query path.
const immutable = function (): never {
  throw new Error("AuditLog is immutable");
};
auditLogSchema.pre("updateOne", immutable);
auditLogSchema.pre("updateMany", immutable);
auditLogSchema.pre("findOneAndUpdate", immutable);
auditLogSchema.pre("deleteOne", { document: false, query: true }, immutable);
auditLogSchema.pre("deleteMany", immutable);
auditLogSchema.pre("findOneAndDelete", immutable);

auditLogSchema.index({ messId: 1, createdAt: -1 });

export const AuditLog: Model<IAuditLog> =
  (models.AuditLog as Model<IAuditLog> | undefined) ??
  model<IAuditLog>("AuditLog", auditLogSchema);
