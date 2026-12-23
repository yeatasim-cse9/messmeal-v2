import type { MetadataRoute } from "next";

export default function manifest(): MetadataRoute.Manifest {
  return {
    name: "Messmeal — মেস মিল ম্যানেজমেন্ট",
    short_name: "Messmeal",
    description:
      "মেসের মিল, বাজার আর মাসিক হিসাব — ১ পয়সারও গরমিল ছাড়া।",
    start_url: "/dashboard",
    display: "standalone",
    background_color: "#090d0b",
    theme_color: "#059669",
    lang: "bn",
    icons: [
      { src: "/icons/icon-192.png", sizes: "192x192", type: "image/png", purpose: "any" },
      { src: "/icons/icon-512.png", sizes: "512x512", type: "image/png", purpose: "any" },
      { src: "/icons/icon-512.png", sizes: "512x512", type: "image/png", purpose: "maskable" },
    ],
  };
}
