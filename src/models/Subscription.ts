import { Schema, model, models, type Model, type Types } from "mongoose";
import {
  PAYMENT_GATEWAYS,
  SUBSCRIPTION_PLANS,
  SUBSCRIPTION_STATUSES,
  type PaymentGateway,
  type SubscriptionPlan,
  type SubscriptionStatus,
} from "@/types/domain";
import { nonNegativePaisa } from "./shared";

export interface ISubscription {
  messId: Types.ObjectId;
  plan: SubscriptionPlan;
  gateway: PaymentGateway;
  trxId?: string;
  amountPaisa: number;
  status: SubscriptionStatus;
  validFrom: Date;
  validUntil: Date;
  rawPayload?: unknown;
  createdAt: Date;
  updatedAt: Date;
}

const subscriptionSchema = new Schema<ISubscription>(
  {
    messId: { type: Schema.Types.ObjectId, ref: "Mess", required: true },
    plan: { type: String, enum: SUBSCRIPTION_PLANS, required: true },
    gateway: { type: String, enum: PAYMENT_GATEWAYS, required: true },
    trxId: { type: String, unique: true, sparse: true, trim: true },
    amountPaisa: nonNegativePaisa,
    status: { type: String, enum: SUBSCRIPTION_STATUSES, required: true },
    validFrom: { type: Date, required: true },
    validUntil: { type: Date, required: true },
    rawPayload: { type: Schema.Types.Mixed },
  },
  { timestamps: true },
);

subscriptionSchema.index({ messId: 1, validUntil: -1 });

export const Subscription: Model<ISubscription> =
  (models.Subscription as Model<ISubscription> | undefined) ??
  model<ISubscription>("Subscription", subscriptionSchema);
