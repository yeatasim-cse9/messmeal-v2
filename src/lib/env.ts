import { z } from "zod";

const serverEnvSchema = z.object({
  MONGODB_URI: z.string().url(),
  FIREBASE_PROJECT_ID: z.string().min(1),
  FIREBASE_CLIENT_EMAIL: z.string().email(),
  FIREBASE_PRIVATE_KEY: z.string().min(1),
  SUPER_ADMIN_EMAILS: z.string().optional(),
});

const publicEnvSchema = z.object({
  NEXT_PUBLIC_FIREBASE_API_KEY: z.string().min(1),
  NEXT_PUBLIC_FIREBASE_AUTH_DOMAIN: z.string().min(1),
  NEXT_PUBLIC_FIREBASE_PROJECT_ID: z.string().min(1),
  NEXT_PUBLIC_APP_URL: z.string().url(),
  NEXT_PUBLIC_PAYMENT_BKASH_NUMBER: z.string().optional(),
  NEXT_PUBLIC_PAYMENT_NAGAD_NUMBER: z.string().optional(),
});

export type ServerEnv = z.infer<typeof serverEnvSchema>;
export type PublicEnv = z.infer<typeof publicEnvSchema>;

/**
 * Lazy validation: parsing happens only when called (at runtime in
 * server code), never at import/build time, so `next build` and CI
 * succeed before `.env.local` is populated.
 */
export function getServerEnv(): ServerEnv {
  const parsed = serverEnvSchema.safeParse(process.env);
  if (!parsed.success) {
    throw new Error(
      `Invalid server environment variables: ${parsed.error.issues
        .map((issue) => issue.path.join("."))
        .join(", ")}`,
    );
  }
  return {
    ...parsed.data,
    FIREBASE_PRIVATE_KEY: parsed.data.FIREBASE_PRIVATE_KEY.replace(/\\n/g, "\n"),
  };
}

/** Lazy, single-variable validation for the MongoDB connection layer. */
export function getMongoUri(): string {
  const parsed = z.string().url().safeParse(process.env.MONGODB_URI);
  if (!parsed.success) {
    throw new Error("Invalid server environment variables: MONGODB_URI");
  }
  return parsed.data;
}

export function getPublicEnv(): PublicEnv {
  const parsed = publicEnvSchema.safeParse({
    NEXT_PUBLIC_FIREBASE_API_KEY: process.env.NEXT_PUBLIC_FIREBASE_API_KEY,
    NEXT_PUBLIC_FIREBASE_AUTH_DOMAIN: process.env.NEXT_PUBLIC_FIREBASE_AUTH_DOMAIN,
    NEXT_PUBLIC_FIREBASE_PROJECT_ID: process.env.NEXT_PUBLIC_FIREBASE_PROJECT_ID,
    NEXT_PUBLIC_APP_URL: process.env.NEXT_PUBLIC_APP_URL,
    NEXT_PUBLIC_PAYMENT_BKASH_NUMBER: process.env.NEXT_PUBLIC_PAYMENT_BKASH_NUMBER,
    NEXT_PUBLIC_PAYMENT_NAGAD_NUMBER: process.env.NEXT_PUBLIC_PAYMENT_NAGAD_NUMBER,
  });
  if (!parsed.success) {
    throw new Error(
      `Invalid public environment variables: ${parsed.error.issues
        .map((issue) => issue.path.join("."))
        .join(", ")}`,
    );
  }
  return parsed.data;
}

const firebaseAdminEnvSchema = z.object({
  FIREBASE_PROJECT_ID: z.string().min(1),
  FIREBASE_CLIENT_EMAIL: z.string().email(),
  FIREBASE_PRIVATE_KEY: z.string().min(1),
});

export type FirebaseAdminEnv = z.infer<typeof firebaseAdminEnvSchema>;

/** Lazy validation for Firebase Admin only (no MongoDB vars required). */
export function getFirebaseAdminEnv(): FirebaseAdminEnv {
  const parsed = firebaseAdminEnvSchema.safeParse(process.env);
  if (!parsed.success) {
    throw new Error(
      `Invalid server environment variables: ${parsed.error.issues
        .map((issue) => issue.path.join("."))
        .join(", ")}`,
    );
  }
  return {
    ...parsed.data,
    FIREBASE_PRIVATE_KEY: parsed.data.FIREBASE_PRIVATE_KEY.replace(/\\n/g, "\n"),
  };
}
