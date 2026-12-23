import type { Metadata } from "next";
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

export const metadata: Metadata = {
  title: "Messmeal",
  description: "Bachelor mess meal & expense management for Bangladesh",
};

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html lang="bn" className={`${hindSiliguri.variable} ${inter.variable}`}>
      <body><AppProviders>{children}</AppProviders></body>
    </html>
  );
}
