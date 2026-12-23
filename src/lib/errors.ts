import { NextResponse } from "next/server";
import { ZodError } from "zod";

export class AppError extends Error {
  readonly statusCode: number;
  readonly code: string;
  readonly details?: unknown;

  constructor(statusCode: number, code: string, message: string, details?: unknown) {
    super(message);
    this.name = "AppError";
    this.statusCode = statusCode;
    this.code = code;
    this.details = details;
  }
}

interface ErrorBody {
  error: { code: string; message: string; details?: unknown };
}

function json(status: number, code: string, message: string, details?: unknown) {
  const body: ErrorBody = { error: { code, message, ...(details !== undefined ? { details } : {}) } };
  return NextResponse.json(body, { status });
}

/** Convert known errors to clean JSON; never leak stack traces. */
export function handleApiError(err: unknown): NextResponse {
  if (err instanceof AppError) {
    if (err.statusCode >= 500) console.error("[api] AppError", err.code, err);
    return json(err.statusCode, err.code, err.message, err.details);
  }
  if (err instanceof ZodError) {
    return json(400, "VALIDATION_ERROR", "তথ্য সঠিক নয়", err.issues.map((i) => ({ path: i.path.join("."), message: i.message })));
  }
  if (err instanceof Error && err.name === "ValidationError") {
    return json(400, "VALIDATION_ERROR", "তথ্য সঠিক নয়");
  }
  if (typeof err === "object" && err !== null && (err as { code?: unknown }).code === 11000) {
    return json(409, "DUPLICATE_KEY", "এই তথ্য আগেই আছে");
  }
  // Server-side only: full error goes to Vercel runtime logs so root
  // causes are visible; the client still gets a clean generic message.
  console.error("[api] Unhandled error", err);
  return json(500, "INTERNAL_ERROR", "সার্ভারে সমস্যা হয়েছে, আবার চেষ্টা করুন");
}
