import "server-only";

import { cert, getApp, getApps, initializeApp, type App } from "firebase-admin/app";
import { getAuth, type Auth } from "firebase-admin/auth";
import { getFirebaseAdminEnv } from "./env";

let adminApp: App | null = null;

/**
 * Env dashboards variously store the PEM with literal \n escapes, real
 * newlines, or accidental surrounding quotes. Normalise all three.
 */
export function normalizeFirebasePrivateKey(raw: string): string {
  return raw
    .trim()
    .replace(/^"|"$/g, "")
    .replace(/\\n/g, "\n");
}

function getAdminApp(): App {
  if (adminApp) return adminApp;
  if (getApps().length > 0) {
    adminApp = getApp();
    return adminApp;
  }
  const env = getFirebaseAdminEnv();
  adminApp = initializeApp({
    credential: cert({
      projectId: env.FIREBASE_PROJECT_ID,
      clientEmail: env.FIREBASE_CLIENT_EMAIL,
      privateKey: normalizeFirebasePrivateKey(env.FIREBASE_PRIVATE_KEY),
    }),
  });
  return adminApp;
}

export function getAdminAuth(): Auth {
  return getAuth(getAdminApp());
}
