"use client";
import { usePathname } from "next/navigation";
import { useEffect, useRef, useState } from "react";
export function RouteProgressBar() {
  const pathname = usePathname();
  const [active, setActive] = useState(false);
  const first = useRef(true);
  useEffect(() => {
    const onClick = (e: MouseEvent) => {
      const a = (e.target as HTMLElement).closest?.("a[href^='/']");
      if (a && !a.getAttribute("href")?.startsWith("//")) setActive(true);
    };
    document.addEventListener("click", onClick, true);
    return () => document.removeEventListener("click", onClick, true);
  }, []);
  useEffect(() => {
    if (first.current) { first.current = false; return; }
    const t = setTimeout(() => setActive(false), 180);
    return () => clearTimeout(t);
  }, [pathname]);
  return <div aria-hidden className="pointer-events-none fixed inset-x-0 top-0 z-[70] h-[2.5px] print:hidden">
    <div className={`h-full bg-emerald-500 transition-all duration-300 ${active ? "w-4/5 opacity-100" : "w-0 opacity-0"}`} />
  </div>;
}
