import type { NextConfig } from "next";

// Firebase/Google Sign-In compatible CSP. Next.js needs 'unsafe-inline'
// for its inline bootstrap/styles; Google auth needs accounts.google.com
// frames + googleapis/firebaseapp connections.
const contentSecurityPolicy = [
  "default-src 'self'",
  "script-src 'self' 'unsafe-inline' 'unsafe-eval' https://apis.google.com https://accounts.google.com https://*.gstatic.com",
  "style-src 'self' 'unsafe-inline' https://fonts.googleapis.com",
  "font-src 'self' data: https://fonts.gstatic.com",
  "img-src 'self' data: blob: https://*.googleusercontent.com https://*.gstatic.com",
  "connect-src 'self' https://accounts.google.com https://apis.google.com https://*.firebaseapp.com https://*.googleapis.com https://*.gstatic.com",
  "frame-src 'self' https://accounts.google.com https://*.firebaseapp.com",
  "worker-src 'self' blob:",
  "manifest-src 'self'",
  "base-uri 'self'",
  "form-action 'self' https://accounts.google.com",
  "frame-ancestors 'none'",
  "object-src 'none'",
].join("; ");

const nextConfig: NextConfig = {
  // firebase-admin/mongoose use native/dynamic requires that Next.js
  // bundling breaks on Vercel serverless (empty-body 500 at import time).
  serverExternalPackages: ["firebase-admin", "mongoose"],
  async headers() {
    return [
      {
        // Auth/financial APIs: never shared-cache. Static assets keep
        // Next/Vercel aggressive immutable caching by default.
        source: "/api/:path*",
        headers: [{ key: "Cache-Control", value: "private, no-store" }],
      },
      {
        source: "/:path*",
        headers: [
          { key: "Content-Security-Policy", value: contentSecurityPolicy },
          { key: "X-Content-Type-Options", value: "nosniff" },
          { key: "X-Frame-Options", value: "DENY" },
          // Google Sign-In popup needs to talk back to the opener window.
          { key: "Cross-Origin-Opener-Policy", value: "same-origin-allow-popups" },
          { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
          {
            key: "Permissions-Policy",
            value: "camera=(), microphone=(), geolocation=(), payment=()",
          },
        ],
      },
    ];
  },
};

export default nextConfig;
