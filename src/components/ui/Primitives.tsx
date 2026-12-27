"use client";
import type { ButtonHTMLAttributes, ReactNode } from "react";
import { cn } from "@/lib/utils";

/** Task 30 locked radii: buttons/inputs rounded-xl, cards rounded-2xl,
 *  rounded-full ONLY for tiny status badges / avatars. */
export function Button({ variant = "primary", size = "md", className, ...props }:
  ButtonHTMLAttributes<HTMLButtonElement> & {
    variant?: "primary" | "secondary" | "ghost" | "danger";
    size?: "sm" | "md" | "lg";
  }) {
  return <button {...props} className={cn(
    "inline-flex items-center justify-center gap-1.5 rounded-xl px-4 font-semibold active:scale-[0.98] transition-all duration-150 disabled:opacity-50",
    size === "sm" ? "min-h-9 text-sm" : size === "lg" ? "min-h-12" : "min-h-11",
    variant === "primary" && "bg-emerald-600 text-white shadow-xs hover:bg-emerald-700",
    variant === "secondary" && "border bg-card shadow-xs hover:bg-accent",
    variant === "ghost" && "hover:bg-accent",
    variant === "danger" && "border border-destructive/50 text-destructive hover:bg-destructive/10",
    className)} />;
}
export function Card({ className, children }: { className?: string; children: ReactNode }) {
  return <div className={cn("rounded-2xl border border-border/80 bg-card p-4 text-card-foreground shadow-[0_1px_2px_rgba(0,0,0,0.03)] dark:border-border dark:shadow-none", className)}>{children}</div>;
}
export function Badge({ className, children }: { className?: string; children: ReactNode }) {
  return <span className={cn("inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-[11px] font-semibold", className)}>{children}</span>;
}
export const StatusPill = Badge;
export function SegmentedControl<T extends string>({ options, value, onChange, ariaLabel }: {
  options: readonly (readonly [T, string])[]; value: T; onChange: (v: T) => void; ariaLabel: string;
}) {
  return <div role="tablist" aria-label={ariaLabel} className="grid w-full min-w-0 rounded-xl bg-muted/70 p-1"
    style={{ gridTemplateColumns: `repeat(${options.length},minmax(0,1fr))` }}>
    {options.map(([v, label]) => <button key={v} type="button" role="tab" aria-selected={value === v}
      onClick={() => onChange(v)}
      className={cn("min-h-10 min-w-0 truncate rounded-[10px] px-2 text-sm font-semibold transition-all duration-150 active:scale-[0.98]",
        value === v ? "bg-card text-foreground shadow-xs dark:bg-background dark:ring-1 dark:ring-border" : "text-muted-foreground hover:text-foreground")}>{label}</button>)}
  </div>;
}
export interface StatItem { label: string; value: ReactNode; sub?: ReactNode; icon?: ReactNode }
export function StatStrip({ items }: { items: StatItem[] }) {
  return <div className="grid grid-cols-3 divide-x divide-border/70 rounded-2xl border border-border/80 bg-card p-3 shadow-[0_1px_2px_rgba(0,0,0,0.03)]">
    {items.slice(0, 3).map((it) => <div key={it.label} className="min-w-0 px-2 sm:px-3">
      {it.icon}
      <p className="mt-1 truncate text-[11px] font-medium text-muted-foreground">{it.label}</p>
      <p className="truncate text-sm font-bold tracking-tight tabular-nums min-[390px]:text-base sm:text-lg">{it.value}</p>
      {it.sub && <p className="truncate text-[11px] text-muted-foreground/80 tabular-nums">{it.sub}</p>}
    </div>)}
  </div>;
}
/** Task 33 header contract (every dashboard/admin page): top row is title
 *  left + CTA right on one baseline (CTA never wraps below the title);
 *  underneath, compact: badges row first, then the subtitle. */
export function PageHeader({ title, subtitle, badges, action }: {
  title: string; subtitle?: ReactNode; badges?: ReactNode; action?: ReactNode;
}) {
  return <header className="min-w-0 pt-1">
    <div className="flex items-center justify-between gap-3">
      <h1 className="min-w-0 truncate text-xl font-bold tracking-tight sm:text-2xl">{title}</h1>
      {action && <div className="shrink-0">{action}</div>}
    </div>
    {badges && <div className="mt-1.5 flex flex-wrap items-center gap-1.5">{badges}</div>}
    {subtitle && <p className="mt-1 text-sm leading-snug text-muted-foreground">{subtitle}</p>}
  </header>;
}
