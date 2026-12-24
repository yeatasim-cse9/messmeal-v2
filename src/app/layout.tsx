import type { Metadata, Viewport } from "next";
import { Hind_Siliguri, Inter } from "next/font/google";
import type { ReactNode } from "react";
import "./globals.css";
import AppProviders from "@/components/providers/AppProviders";

const hindSiliguri = Hind_Siliguri({
  subsets: ["bengali", "latin"],
  weight: ["400", "500", "600", "700"],
  variable: "--font-hind-siliguri",
  display: "swap",
});

const inter = Inter({
  subsets: ["latin"],
  variable: "--font-inter",
  display: "swap",
});

const TITLE = "Messmeal — মেস মিল ম্যানেজমেন্ট";
const DESCRIPTION =
  "মেসের মিল, বাজার আর মাসিক হিসাব — ১ পয়সারও গরমিল ছাড়া। দৈনিক মিল ম্যাট্রিক্স, দোকানের বাকি লেজার, bKash/Nagad জমা যাচাই আর সার্ভার-সুরক্ষিত অডিট লগ।";

export const metadata: Metadata = {
  title: { default: TITLE, template: "%s | Messmeal" },
  description: DESCRIPTION,
  applicationName: "Messmeal",
  keywords: [
    "mess meal management",
    "মেস মিল হিসাব",
    "bachelor mess Bangladesh",
    "meal rate calculator",
    "মেস খরচ হিসাব",
  ],
  openGraph: {
    type: "website",
    locale: "bn_BD",
    siteName: "Messmeal",
    title: TITLE,
    description: DESCRIPTION,
    images: [{ url: "/icons/icon-512.png", width: 512, height: 512, alt: "Messmeal" }],
  },
  twitter: {
    card: "summary",
    title: TITLE,
    description: DESCRIPTION,
    images: ["/icons/icon-512.png"],
  },
  appleWebApp: {
    capable: true,
    title: "Messmeal",
    statusBarStyle: "default",
  },
  icons: {
    icon: [
      { url: "/icons/icon-192.png", sizes: "192x192", type: "image/png" },
      { url: "/icons/icon-512.png", sizes: "512x512", type: "image/png" },
    ],
    apple: [{ url: "/icons/apple-touch-icon.png", sizes: "180x180", type: "image/png" }],
  },
};

export const viewport: Viewport = {
  themeColor: "#059669",
  viewportFit: "cover",
  width: "device-width",
  initialScale: 1,
};

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html lang="bn" suppressHydrationWarning className={`${hindSiliguri.variable} ${inter.variable}`}>
      <body>
        <script dangerouslySetInnerHTML={{ __html: "try{if(localStorage.getItem('messmeal-theme')==='dark')document.documentElement.classList.add('dark')}catch(e){}" }} />
        <AppProviders>{children}</AppProviders>
      </body>
    </html>
  );
}
