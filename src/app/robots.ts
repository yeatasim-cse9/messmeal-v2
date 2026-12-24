import type { MetadataRoute } from "next";

const APP_URL =
  process.env.NEXT_PUBLIC_APP_URL ?? "https://messmeal-v2.vercel.app";

export default function robots(): MetadataRoute.Robots {
  return {
    rules: {
      userAgent: "*",
      allow: ["/", "/privacy", "/terms", "/login"],
      disallow: ["/dashboard", "/admin", "/api", "/onboarding", "/join"],
    },
    sitemap: `${APP_URL}/sitemap.xml`,
  };
}
