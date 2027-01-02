"use client";

import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useEffect, useState, type ReactNode } from "react";
import {
  BarChart3, CalendarDays, ChevronDown, ChevronLeft, ChevronRight, Crown, History, Home,
  LogOut, Menu, Moon, PanelLeftClose, PanelLeftOpen, Plus, Settings, ShieldCheck, ShoppingBasket, Sun,
  Users, UtensilsCrossed, Wallet, X, Zap,
} from "lucide-react";
import { useAuth } from "@/components/providers/AppProviders";
import { useMess } from "@/components/providers/MessProvider";
import {
  formatMonthLabelBn, getNextMonthKey, getPrevMonthKey, toBnDigits,
} from "@/lib/date";
import { cn } from "@/lib/utils";
import type { MessRole } from "@/types/domain";
import { RouteProgressBar } from "./RouteProgressBar";
import { useQueryClient } from "@tanstack/react-query";
import { prefetchTargetFor } from "@/lib/perf";

const ROLE_LABEL: Record<MessRole, string> = {
  manager: "ম্যানেজার", co_manager: "কো-ম্যানেজার", member: "সদস্য",
};
const MONTH_SHORT = ["জানু", "ফেব্রু", "মার্চ", "এপ্রি", "মে", "জুন", "জুলা", "আগ", "সেপ্টে", "অক্টো", "নভে", "ডিসে"];
function monthShortBn(monthKey: string): string {
  const [y = "", m = "1"] = monthKey.split("-");
  return `${MONTH_SHORT[Number(m) - 1] ?? m} ${toBnDigits(y.slice(2))}`;
}

const NAV = [
  { href: "/dashboard", label: "ড্যাশবোর্ড", icon: Home },
  { href: "/dashboard/meals", label: "মিল", icon: UtensilsCrossed },
  { href: "/dashboard/expenses", label: "খরচ", icon: ShoppingBasket },
  { href: "/dashboard/summary", label: "সারাংশ", icon: BarChart3 },
];
const DESKTOP_MORE = [
  { href: "/dashboard/members", label: "সদস্য", icon: Users },
  { href: "/dashboard/bills", label: "বিল", icon: Zap },
  { href: "/dashboard/deposits", label: "জমা", icon: Wallet },
  { href: "/dashboard/audit", label: "অডিট লগ", icon: History },
  { href: "/dashboard/billing", label: "প্ল্যান ও বিলিং", icon: Crown },
  { href: "/dashboard/settings", label: "সেটিংস", icon: Settings },
];

function Sheet({
  title, onClose, children, variant = "bottom", anchor = "right", leftClass,
}: {
  title: string; onClose: () => void; children: ReactNode;
  /** md+ left offset override for anchor="left" (sidebar open/closed). */
  leftClass?: string;
  /** "bottom" = mobile-only bottom sheet; "responsive" = bottom sheet on
   * mobile, header-anchored popover dialog on md+ (no dead clicks). */
  variant?: "bottom" | "responsive";
  /** Desktop popover anchor: mess switcher left (by sidebar), account right. */
  anchor?: "left" | "right";
}) {
  const responsive = variant === "responsive";
  return (
    <div
      className={cn("animate-backdrop-in fixed inset-0 z-40 bg-black/40 backdrop-blur-sm", !responsive && "md:hidden")}
      onClick={onClose}
    >
      <div
        role="dialog" aria-modal="true" aria-label={title}
        onClick={(e) => e.stopPropagation()}
        className={cn(
          "animate-slide-in-bottom absolute inset-x-0 bottom-0 rounded-t-3xl bg-card px-4 pt-2 pb-[calc(1rem+env(safe-area-inset-bottom))] shadow-xl",
          responsive &&
            "md:inset-x-auto md:top-16 md:bottom-auto md:w-80 md:rounded-2xl md:border md:pb-4 md:pt-3",
          responsive && anchor === "right" && "md:right-4",
          responsive && anchor === "left" && cn(leftClass ?? "md:left-60 lg:left-68", "md:right-auto"),
        )}
      >
        <div aria-hidden className={cn("mx-auto mb-3 h-1.5 w-10 rounded-xl bg-muted-foreground/30", responsive && "md:hidden")} />
        <div className="mb-2 flex items-center justify-between">
          <span className="font-semibold">{title}</span>
          <button type="button" aria-label="বন্ধ করুন" onClick={onClose}
            className="flex min-h-10 min-w-10 items-center justify-center rounded-xl hover:bg-accent">
            <X className="size-5" />
          </button>
        </div>
        {children}
      </div>
    </div>
  );
}

export default function DashboardShell({ children }: { children: ReactNode }) {
  const pathname = usePathname();
  const router = useRouter();
  const { user, logout } = useAuth();
  const { messes, activeMess, activeMessId, setActiveMessId, selectedMonth, setSelectedMonth, isLoading: messLoading } = useMess();
  const messNameLabel = activeMess?.name ?? (messLoading ? "মেস লোড হচ্ছে…" : "কোনো মেস নেই");
  const queryClient = useQueryClient();
  const prefetchRoute = (href: string) => {
    if (!activeMessId) return;
    const target = prefetchTargetFor(href, activeMessId, selectedMonth);
    if (!target) return;
    void queryClient.prefetchQuery({
      queryKey: target.queryKey,
      queryFn: async () => {
        const res = await fetch(target.url, { credentials: "same-origin", cache: "no-store" });
        if (!res.ok) throw new Error("prefetch failed");
        return res.json();
      },
    });
  };
  const [sheet, setSheet] = useState<null | "account" | "mess">(null);
  const [dark, setDark] = useState(() => {
    if (typeof window === "undefined") return false;
    try {
      const saved = localStorage.getItem("messmeal-theme");
      return saved ? saved === "dark"
        : document.documentElement.classList.contains("dark");
    } catch { return false; }
  });
  const [monthOpen, setMonthOpen] = useState(false);
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [desktopSidebarOpen, setDesktopSidebarOpen] = useState(true);
  useEffect(() => {
    // Restore persisted preference after mount (SSR renders open).
    const raf = requestAnimationFrame(() => {
      try {
        if (localStorage.getItem("messmeal-sidebar") === "closed") setDesktopSidebarOpen(false);
      } catch { /* ignore */ }
    });
    return () => cancelAnimationFrame(raf);
  }, []);
  const toggleDesktopSidebar = () => {
    setDesktopSidebarOpen((open) => {
      const next = !open;
      try { localStorage.setItem("messmeal-sidebar", next ? "open" : "closed"); } catch { /* ignore */ }
      return next;
    });
  };
  const [pickerYear, setPickerYear] = useState(() => Number(selectedMonth.slice(0, 4)));

  // Escape closes any open sheet/popover.
  useEffect(() => {
    if (!sheet && !monthOpen && !drawerOpen) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") { setSheet(null); setMonthOpen(false); setDrawerOpen(false); }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [sheet, monthOpen, drawerOpen]);

  // Lock background scroll while drawer/sheet open (stops scroll chaining jitter).
  useEffect(() => {
    if (!drawerOpen && sheet === null) return;
    const prev = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => { document.body.style.overflow = prev; };
  }, [drawerOpen, sheet]);

  const toggleTheme = () => {
    const next = !dark;
    setDark(next);
    document.documentElement.classList.toggle("dark", next);
    try { localStorage.setItem("messmeal-theme", next ? "dark" : "light"); } catch { /* ignore */ }
  };
  const doLogout = async () => {
    setSheet(null);
    await logout();
    router.replace("/login");
    router.refresh();
  };
  const initials = (user?.name ?? user?.email ?? "অ").trim().slice(0, 1).toUpperCase();
  const roleDot = activeMess?.role === "member" ? "bg-amber-500" : "bg-emerald-500";

  const sideLink = (href: string, label: string, Icon: typeof Home) => (
    <Link key={href + label} href={href} onClick={() => setDrawerOpen(false)}
      onPointerDown={() => prefetchRoute(href)}
      onMouseEnter={() => prefetchRoute(href)}
      className={cn(
        "flex min-h-11 items-center gap-3 rounded-xl px-3.5 text-sm font-medium hover:bg-accent",
        pathname === href && "bg-emerald-600 text-white shadow-xs hover:bg-emerald-600",
      )}>
      <Icon className="size-4 shrink-0" />{label}
    </Link>
  );

  return (
    <div className="min-h-screen overflow-x-clip bg-background text-foreground"><RouteProgressBar />
      {/* Desktop sidebar */}
      <aside id="desktop-sidebar" aria-hidden={!desktopSidebarOpen}
        inert={!desktopSidebarOpen ? true : undefined}
        className={cn("fixed inset-y-0 left-0 hidden h-dvh w-56 flex-col overflow-hidden border-r bg-card p-4 transition-transform duration-200 md:flex lg:w-64 print:hidden",
          !desktopSidebarOpen && "md:-translate-x-full md:pointer-events-none")}>
        <div className="mb-4 flex shrink-0 items-center gap-2.5">
          <span aria-hidden className="flex size-9 items-center justify-center rounded-xl bg-emerald-600 font-bold text-white shadow-xs">M</span>
          <span className="flex-1 text-xl font-bold">Messmeal</span>
        </div>
        <nav className="flex min-h-0 flex-1 flex-col gap-1 overflow-y-auto overscroll-contain pr-1">
          {NAV.map((n) => sideLink(n.href, n.label, n.icon))}
          <div className="mt-4 px-3.5 text-xs font-semibold text-muted-foreground">আরও</div>
          {DESKTOP_MORE.map((n) => sideLink(n.href, n.label, n.icon))}
        </nav>
        <button type="button" onClick={() => setSheet("mess")}
          aria-haspopup="dialog" aria-expanded={sheet === "mess"}
          className="mt-3 min-h-11 shrink-0 rounded-2xl border bg-background p-3.5 text-left shadow-xs hover:bg-accent">
          <p className="truncate text-sm font-semibold">{messNameLabel}</p>
          <p className="mt-0.5 text-xs text-muted-foreground">
            {formatMonthLabelBn(selectedMonth)}
            {activeMess?.role ? ` · ${ROLE_LABEL[activeMess.role]}` : ""}
          </p>
        </button>
      </aside>

      <div className={cn("print:pl-0", desktopSidebarOpen ? "md:pl-56 lg:pl-64" : "md:pl-0")}>
        {/* Single-row 56px mobile topbar / desktop bar */}
        <header className="sticky top-0 z-20 border-b border-border/60 bg-card/95 print:hidden md:bg-background/85 md:backdrop-blur-md">
          <div className="mx-auto flex h-14 w-full max-w-6xl items-center justify-between gap-2 px-3 md:px-5">
          <div className="flex min-w-0 flex-1 items-center gap-1.5">
          <button type="button" onClick={() => setDrawerOpen(true)} aria-label="মেনু খুলুন" aria-haspopup="dialog" aria-expanded={drawerOpen}
            className="flex size-10 shrink-0 items-center justify-center rounded-xl text-foreground hover:bg-accent md:hidden">
            <Menu className="size-5" />
          </button>
          <button type="button" onClick={toggleDesktopSidebar}
            aria-label={desktopSidebarOpen ? "সাইডবার বন্ধ করুন" : "সাইডবার খুলুন"}
            aria-expanded={desktopSidebarOpen} aria-controls="desktop-sidebar"
            className="hidden size-10 shrink-0 items-center justify-center rounded-xl text-foreground hover:bg-accent md:flex">
            {desktopSidebarOpen ? <PanelLeftClose className="size-5" /> : <PanelLeftOpen className="size-5" />}
          </button>
          <button type="button" onClick={() => setSheet("mess")} aria-label="মেস বেছে নিন" aria-haspopup="dialog" aria-expanded={sheet === "mess"}
            className="flex min-h-10 min-w-0 items-center gap-2 rounded-xl px-2 text-left hover:bg-accent">
            <span aria-hidden className={cn("size-2 shrink-0 rounded-xl", roleDot)} />
            <span className="truncate text-base font-bold text-foreground">{messNameLabel}</span>
            <ChevronDown className="size-4 shrink-0 text-muted-foreground" />
          </button>

          </div>
          <div className="flex shrink-0 items-center gap-2">
            <div className="relative">
              <div className="flex items-center sm:min-h-10 sm:rounded-xl sm:bg-muted/70" aria-label="মাস বেছে নিন">
                <button type="button" aria-label="আগের মাস"
                  onClick={() => setSelectedMonth(getPrevMonthKey(selectedMonth))}
                  className="hidden size-9 items-center justify-center rounded-l-xl hover:bg-accent sm:flex">
                  <ChevronLeft className="size-4" />
                </button>
                <button type="button" aria-haspopup="dialog" aria-expanded={monthOpen}
                  aria-label={`${formatMonthLabelBn(selectedMonth)} — মাস বেছে নিন`}
                  onClick={() => { setPickerYear(Number(selectedMonth.slice(0, 4))); setMonthOpen((v) => !v); }}
                  className="flex min-h-10 items-center gap-1.5 rounded-xl bg-muted/80 px-2.5 text-xs font-semibold active:scale-[0.98] transition-all duration-150 tabular-nums hover:bg-accent sm:rounded-none sm:bg-transparent sm:px-2.5 sm:text-sm">
                  <CalendarDays aria-hidden className="size-3.5 text-emerald-600 dark:text-emerald-400 sm:hidden" />
                  {monthShortBn(selectedMonth)}
                  <ChevronDown aria-hidden className="size-3.5 text-muted-foreground sm:hidden" />
                </button>
                <button type="button" aria-label="পরের মাস"
                  onClick={() => setSelectedMonth(getNextMonthKey(selectedMonth))}
                  className="hidden size-9 items-center justify-center rounded-r-xl hover:bg-accent sm:flex">
                  <ChevronRight className="size-4" />
                </button>
              </div>
              {monthOpen && (
                <>
                  <button type="button" aria-hidden tabIndex={-1}
                    className="fixed inset-0 z-10 cursor-default"
                    onClick={() => setMonthOpen(false)} />
                  <div role="dialog" aria-modal="true" aria-label="মাস ও বছর বেছে নিন"
                    className="absolute right-0 top-full z-20 mt-2 w-64 max-w-[calc(100vw-1.5rem)] rounded-2xl border bg-card p-3 shadow-xl">
                    <div className="mb-2 flex items-center justify-between">
                      <button type="button" aria-label="আগের বছর"
                        onClick={() => setPickerYear((y) => y - 1)}
                        className="flex min-h-10 min-w-10 items-center justify-center rounded-xl hover:bg-accent">
                        <ChevronLeft className="size-4" />
                      </button>
                      <span className="font-semibold tabular-nums">{toBnDigits(pickerYear)}</span>
                      <button type="button" aria-label="পরের বছর"
                        onClick={() => setPickerYear((y) => y + 1)}
                        className="flex min-h-10 min-w-10 items-center justify-center rounded-xl hover:bg-accent">
                        <ChevronRight className="size-4" />
                      </button>
                    </div>
                    <div className="grid grid-cols-3 gap-1.5">
                      {MONTH_SHORT.map((label, i) => {
                        const key = `${pickerYear}-${String(i + 1).padStart(2, "0")}`;
                        return (
                          <button key={key} type="button"
                            onClick={() => { setSelectedMonth(key); setMonthOpen(false); }}
                            className={cn("flex min-h-10 items-center justify-center rounded-xl text-sm font-semibold active:scale-[0.98] transition-all duration-150 hover:bg-accent",
                              key === selectedMonth && "bg-emerald-600 text-white hover:bg-emerald-600")}>
                            {label}
                          </button>
                        );
                      })}
                    </div>
                  </div>
                </>
              )}
            </div>
            <button type="button" onClick={() => setSheet("account")} aria-label="অ্যাকাউন্ট" aria-haspopup="dialog" aria-expanded={sheet === "account"}
              className="flex size-9 shrink-0 items-center justify-center rounded-full bg-emerald-600 text-sm font-bold text-white ring-2 ring-emerald-600/20 hover:bg-emerald-700 sm:size-10">
              {initials}
            </button>
          </div>
          </div>
        </header>

        <main key={pathname} className="page-fade-in mx-auto w-full min-w-0 max-w-6xl px-4 pb-10 pt-5 print:max-w-none print:pb-0">{children}</main>
      </div>

      {drawerOpen && (
        <div className="animate-backdrop-in fixed inset-0 z-40 bg-black/50 md:hidden print:hidden" onClick={() => setDrawerOpen(false)}>
          <aside role="dialog" aria-modal="true" aria-label="নেভিগেশন মেনু"
            onClick={(e) => e.stopPropagation()}
            className="animate-slide-in-left flex h-dvh w-72 max-w-[85vw] flex-col overflow-hidden overscroll-contain bg-card p-4 pb-[calc(1rem+env(safe-area-inset-bottom))] shadow-xl will-change-transform">
            <div className="mb-4 flex shrink-0 items-center gap-2.5">
              <span aria-hidden className="flex size-9 items-center justify-center rounded-xl bg-emerald-600 font-bold text-white shadow-xs">M</span>
              <span className="flex-1 text-xl font-bold">Messmeal</span>
              <button type="button" aria-label="মেনু বন্ধ করুন" onClick={() => setDrawerOpen(false)}
                className="flex min-h-10 min-w-10 items-center justify-center rounded-xl hover:bg-accent">
                <X className="size-5" />
              </button>
            </div>
            <nav className="flex min-h-0 flex-1 flex-col gap-1 overflow-y-auto overscroll-contain">
              {NAV.map((n) => sideLink(n.href, n.label, n.icon))}
              <div className="mt-4 px-3.5 text-xs font-semibold text-muted-foreground">আরও</div>
              {DESKTOP_MORE.map((n) => sideLink(n.href, n.label, n.icon))}
            </nav>
            <button type="button" onClick={() => { setDrawerOpen(false); setSheet("mess"); }}
              aria-haspopup="dialog" aria-expanded={sheet === "mess"}
              className="mt-3 min-h-11 shrink-0 rounded-2xl border bg-background p-3.5 text-left shadow-xs hover:bg-accent">
              <p className="truncate text-sm font-semibold">{messNameLabel}</p>
              <p className="mt-0.5 text-xs text-muted-foreground">
                {formatMonthLabelBn(selectedMonth)}
                {activeMess?.role ? ` · ${ROLE_LABEL[activeMess.role]}` : ""}
              </p>
            </button>
          </aside>
        </div>
      )}

      {sheet === "mess" && (
        <Sheet title="মেস বেছে নিন" variant="responsive" anchor="left" leftClass={desktopSidebarOpen ? "md:left-60 lg:left-68" : "md:left-4"} onClose={() => setSheet(null)}>
          <div className="flex flex-col pb-1">
            {messes.map((m) => (
              <button key={m.id} type="button"
                onClick={() => { setActiveMessId(m.id); setSheet(null); }}
                className={cn("flex min-h-12 items-center gap-2 rounded-xl px-3 text-left text-sm font-medium hover:bg-accent",
                  activeMess?.id === m.id && "bg-accent")}>
                <span aria-hidden className={cn("size-2 rounded-xl", m.role === "member" ? "bg-amber-500" : "bg-emerald-500")} />
                <span className="flex-1 truncate">{m.name}</span>
                {m.role && <span className="text-xs text-muted-foreground">{ROLE_LABEL[m.role]}</span>}
              </button>
            ))}
            <button type="button"
              onClick={() => { setSheet(null); router.push("/onboarding"); }}
              className="flex min-h-12 items-center gap-2 rounded-xl px-3 text-left text-sm font-semibold active:scale-[0.98] transition-all duration-150 text-emerald-700 hover:bg-accent dark:text-emerald-400">
              <Plus className="size-5" /> নতুন মেস
            </button>
          </div>
        </Sheet>
      )}

      {sheet === "account" && (
        <Sheet title="অ্যাকাউন্ট" variant="responsive" onClose={() => setSheet(null)}>
          <div className="pb-1">
            <div className="mb-3 flex items-center gap-3 rounded-2xl border bg-background p-3.5 shadow-xs">
              <span className="flex size-11 items-center justify-center rounded-full bg-emerald-600 font-bold text-white">{initials}</span>
              <div className="min-w-0 flex-1">
                <p className="truncate font-semibold">{user?.name ?? "অ্যাকাউন্ট"}</p>
                {user?.email && <p className="truncate text-xs text-muted-foreground">{user.email}</p>}
              </div>
              {activeMess?.role && (
                <span className="rounded-full bg-emerald-500/10 px-2.5 py-1 text-xs font-semibold text-emerald-700 dark:text-emerald-400">
                  {ROLE_LABEL[activeMess.role]}
                </span>
              )}
            </div>
            <button type="button" onClick={toggleTheme}
              className="flex min-h-12 w-full items-center gap-3 rounded-xl px-3 text-sm font-medium hover:bg-accent">
              {dark ? <Sun className="size-5" /> : <Moon className="size-5" />}
              {dark ? "লাইট মোড" : "ডার্ক মোড"}
            </button>
            {user?.isSuperAdmin === true && (
              <Link href="/admin/payments" onClick={() => setSheet(null)}
                className="flex min-h-12 items-center gap-3 rounded-xl px-3 text-sm font-medium hover:bg-accent">
                <ShieldCheck className="size-5" /> Super Admin
              </Link>
            )}
            <button type="button" onClick={doLogout}
              className="flex min-h-12 w-full items-center gap-3 rounded-xl px-3 text-sm font-medium text-destructive hover:bg-destructive/10">
              <LogOut className="size-5" /> লগআউট
            </button>
          </div>
        </Sheet>
      )}
    </div>
  );
}
