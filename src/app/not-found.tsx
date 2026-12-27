import { Home, LayoutDashboard, SearchX } from "lucide-react";
import Link from "next/link";

export default function NotFound() {
  return (
    <main className="flex min-h-[70vh] items-center justify-center px-4 py-10">
      <div className="w-full max-w-md min-w-0 rounded-2xl border bg-card p-6 text-center shadow-xs">
        <span className="mx-auto flex size-12 items-center justify-center rounded-full bg-emerald-500/10 text-emerald-600 dark:text-emerald-400">
          <SearchX aria-hidden className="size-6" />
        </span>
        <h1 className="mt-4 text-xl font-bold">
          ৪০৪ — পাতাটি খুঁজে পাওয়া যায়নি
        </h1>
        <p className="mt-2 text-sm text-muted-foreground">
          লিংকটি হয়তো পুরোনো, অথবা পাতাটি সরিয়ে ফেলা হয়েছে। ড্যাশবোর্ড থেকে
          আবার শুরু করুন।
        </p>
        <div className="mt-5 grid grid-cols-2 gap-2">
          <Link
            href="/dashboard"
            className="inline-flex min-h-11 w-full items-center justify-center gap-1.5 whitespace-nowrap rounded-xl bg-emerald-600 px-2 text-sm font-semibold active:scale-[0.98] transition-all duration-150 text-white shadow-xs hover:bg-emerald-700"
          >
            <LayoutDashboard aria-hidden className="size-4" />
            ড্যাশবোর্ডে যান
          </Link>
          <Link
            href="/"
            className="inline-flex min-h-11 w-full items-center justify-center gap-1.5 whitespace-nowrap rounded-xl border bg-card px-2 text-sm font-semibold active:scale-[0.98] transition-all duration-150 hover:bg-accent"
          >
            <Home aria-hidden className="size-4" />
            হোমে ফিরুন
          </Link>
        </div>
      </div>
    </main>
  );
}
