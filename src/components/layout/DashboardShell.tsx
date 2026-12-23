"use client";

import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useState, type ReactNode } from "react";
import {
  BarChart3, Ellipsis, Home, LogOut, Moon, Receipt, ShoppingBasket,
  Sun, UtensilsCrossed, X,
} from "lucide-react";
import { useAuth } from "@/components/providers/AppProviders";
import { useMess } from "@/components/providers/MessProvider";
import { formatMonthLabelBn } from "@/lib/date";
import { cn } from "@/lib/utils";
import type { MessRole } from "@/types/domain";

const ROLE_LABEL: Record<MessRole, string> = {
  manager: "ম্যানেজার", co_manager: "কো-ম্যানেজার", member: "সদস্য",
};

const NAV = [
  { href: "/dashboard", label: "ড্যাশবোর্ড", icon: Home },
  { href: "/dashboard/meals", label: "মিল", icon: UtensilsCrossed },
  { href: "/dashboard/expenses", label: "খরচ", icon: ShoppingBasket },
  { href: "/dashboard/summary", label: "সারাংশ", icon: BarChart3 },
];
const MORE = [
  { href: "/dashboard/members", label: "সদস্য" },
  { href: "/dashboard/bills", label: "বিল" },
  { href: "/dashboard/deposits", label: "জমা" },
  { href: "/dashboard/audit", label: "অডিট লগ" },
  { href: "/dashboard/billing", label: "প্ল্যান ও বিলিং" },
  { href: "/dashboard/settings", label: "সেটিংস" },
];

export default function DashboardShell({ children }: { children: ReactNode }) {
  const pathname = usePathname();
  const router = useRouter();
  const { user, logout } = useAuth();
  const { messes, activeMess, setActiveMessId, selectedMonth, setSelectedMonth } = useMess();
  const [moreOpen, setMoreOpen] = useState(false);
  const [dark, setDark] = useState(false);

  const toggleTheme = () => {
    const next = !dark;
    setDark(next);
    document.documentElement.classList.toggle("dark", next);
    try { localStorage.setItem("messmeal-theme", next ? "dark" : "light"); } catch { /* ignore */ }
  };

  const navLink = (href: string, label: string, Icon?: typeof Home) => (
    <Link
      key={href}
      href={href}
      className={cn(
        "flex items-center gap-3 rounded-md px-3 py-2 text-sm font-medium hover:bg-accent",
        pathname === href && "bg-accent text-accent-foreground",
      )}
    >
      {Icon ? <Icon className="size-4" /> : null}
      {label}
    </Link>
  );

  return (
    <div className="min-h-screen bg-background text-foreground">
      {/* Desktop sidebar */}
      <aside className="fixed inset-y-0 left-0 hidden w-60 flex-col border-r bg-card p-4 md:flex print:hidden">
        <div className="mb-6 text-xl font-bold">Messmeal</div>
        <nav className="flex flex-col gap-1">
          {NAV.map((n) => navLink(n.href, n.label, n.icon))}
          <div className="mt-4 px-3 text-xs font-semibold text-muted-foreground">আরও</div>
          {MORE.map((n) => navLink(n.href, n.label))}
        </nav>
      </aside>

      <div className="md:pl-60 print:pl-0">
        {/* Topbar */}
        <header className="sticky top-0 z-20 flex flex-wrap print:hidden items-center gap-2 border-b bg-background/95 px-4 py-3 backdrop-blur">
          <select
            aria-label="মেস বেছে নিন"
            value={activeMess?.id ?? ""}
            onChange={(e) => {
              if (e.target.value === "__new") router.push("/onboarding");
              else setActiveMessId(e.target.value || null);
            }}
            className="max-w-44 rounded-md border bg-card px-2 py-1.5 text-sm font-medium"
          >
            {messes.length === 0 && <option value="">কোনো মেস নেই</option>}
            {messes.map((m) => (
              <option key={m.id} value={m.id}>{m.name}</option>
            ))}
            <option value="__new">+ নতুন মেস</option>
          </select>

          {activeMess?.role && (
            <span className="rounded-full bg-accent px-2.5 py-1 text-xs font-semibold text-accent-foreground">
              {ROLE_LABEL[activeMess.role]}
            </span>
          )}

          <label className="ml-auto flex items-center gap-2 text-sm">
            <span className="hidden text-muted-foreground sm:inline">{formatMonthLabelBn(selectedMonth)}</span>
            <input
              type="month"
              aria-label="মাস বেছে নিন"
              value={selectedMonth}
              onChange={(e) => e.target.value && setSelectedMonth(e.target.value)}
              className="rounded-md border bg-card px-2 py-1.5 text-sm"
            />
          </label>

          <button type="button" onClick={toggleTheme} aria-label="থিম বদলান"
            className="rounded-md border p-2 hover:bg-accent">
            {dark ? <Sun className="size-4" /> : <Moon className="size-4" />}
          </button>

          <details className="relative">
            <summary className="cursor-pointer list-none rounded-md border px-3 py-1.5 text-sm font-medium hover:bg-accent">
              {user?.name ?? user?.email ?? "অ্যাকাউন্ট"}
            </summary>
            <div className="absolute right-0 z-30 mt-2 w-48 rounded-md border bg-popover p-2 text-popover-foreground shadow-md">
              {user?.email && <p className="px-2 py-1 text-xs text-muted-foreground">{user.email}</p>}
              <button
                type="button"
                onClick={async () => { await logout(); router.replace("/login"); router.refresh(); }}
                className="flex w-full items-center gap-2 rounded-md px-2 py-1.5 text-sm hover:bg-accent"
              >
                <LogOut className="size-4" /> লগআউট
              </button>
            </div>
          </details>
        </header>

        <main className="mx-auto w-full max-w-5xl px-4 pb-24 pt-6 md:pb-10 print:max-w-none print:pb-0">{children}</main>
      </div>

      {/* Mobile bottom navigation */}
      <nav className="fixed inset-x-0 bottom-0 z-20 grid grid-cols-5 border-t bg-card pb-[env(safe-area-inset-bottom)] md:hidden print:hidden">
        {NAV.map(({ href, label, icon: Icon }) => (
          <Link key={href} href={href}
            className={cn("flex flex-col items-center gap-0.5 py-2 text-[11px] font-medium",
              pathname === href ? "text-primary" : "text-muted-foreground")}>
            <Icon className="size-5" />{label}
          </Link>
        ))}
        <button type="button" onClick={() => setMoreOpen(true)}
          className="flex flex-col items-center gap-0.5 py-2 text-[11px] font-medium text-muted-foreground">
          <Ellipsis className="size-5" />আরও
        </button>
      </nav>

      {moreOpen && (
        <div className="fixed inset-0 z-30 bg-black/40 md:hidden" onClick={() => setMoreOpen(false)}>
          <div className="absolute inset-x-0 bottom-0 rounded-t-2xl bg-card p-4"
            onClick={(e) => e.stopPropagation()}>
            <div className="mb-2 flex items-center justify-between">
              <span className="font-semibold">আরও</span>
              <button type="button" aria-label="বন্ধ করুন" onClick={() => setMoreOpen(false)}
                className="rounded-md p-1 hover:bg-accent"><X className="size-5" /></button>
            </div>
            <div className="flex flex-col">
              {MORE.map((n) => (
                <Link key={n.href} href={n.href} onClick={() => setMoreOpen(false)}
                  className="flex items-center gap-3 rounded-md px-3 py-2.5 text-sm font-medium hover:bg-accent">
                  <Receipt className="size-4" />{n.label}
                </Link>
              ))}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
