"use client";

import { RefreshCw } from "lucide-react";

/**
 * Root-level fallback: replaces the whole document when the root layout
 * itself fails, so it must render its own <html>/<body> and cannot rely
 * on app providers. Kept deliberately minimal.
 */
export default function GlobalError({
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  return (
    <html lang="bn">
      <body
        style={{
          fontFamily: "system-ui, sans-serif",
          margin: 0,
          minHeight: "100vh",
          display: "flex",
          alignItems: "center",
          justifyContent: "center",
          padding: "1rem",
          boxSizing: "border-box",
        }}
      >
        <div
          style={{
            maxWidth: "24rem",
            width: "100%",
            textAlign: "center",
            border: "1px solid #e2e8f0",
            borderRadius: "1rem",
            padding: "1.5rem",
          }}
        >
          <h1 style={{ fontSize: "1.25rem", margin: "0 0 0.5rem" }}>
            কিছু একটা সমস্যা হয়েছে
          </h1>
          <p style={{ color: "#64748b", fontSize: "0.875rem", margin: 0 }}>
            আপনার হিসাব সার্ভারে নিরাপদে আছে। অনুগ্রহ করে আবার চেষ্টা করুন।
          </p>
          <button
            type="button"
            onClick={reset}
            style={{
              marginTop: "1.25rem",
              minHeight: "2.75rem",
              padding: "0 1.25rem",
              borderRadius: "9999px",
              border: 0,
              background: "#059669",
              color: "#fff",
              fontWeight: 600,
              cursor: "pointer",
              display: "inline-flex",
              alignItems: "center",
              gap: "0.375rem",
            }}
          >
            <RefreshCw aria-hidden size={16} />
            আবার চেষ্টা করুন
          </button>
        </div>
      </body>
    </html>
  );
}
