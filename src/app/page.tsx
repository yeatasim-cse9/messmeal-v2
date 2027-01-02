import {
  Calculator,
  CalendarCheck2,
  Check,
  ChevronDown,
  ShieldCheck,
  Store,
  UtensilsCrossed,
  Wallet,
} from "lucide-react";
import Image from "next/image";
import Link from "next/link";
import { toBnDigits } from "@/lib/date";
import { formatBDT } from "@/lib/money";
import {
  DEFAULT_PLATFORM_CONFIG,
  getPlatformConfig,
  type ResolvedPlatformConfig,
} from "@/lib/platform-config";

// Landing prices/limits come from the live PlatformConfig (super-admin
// editable) so they always match /dashboard/billing. ISR keeps the page
// fast; the try/catch fallback keeps static builds without a DB working.
export const revalidate = 60;

async function loadConfig(): Promise<ResolvedPlatformConfig> {
  try {
    return await getPlatformConfig();
  } catch {
    return DEFAULT_PLATFORM_CONFIG;
  }
}

const FEATURES = [
  {
    icon: UtensilsCrossed,
    title: "দৈনিক বাল্ক মিল ম্যাট্রিক্স",
    body: "ম্যানেজার এক স্ক্রিনে সবার দৈনিক মিল বসান — প্রতিটি পরিবর্তন অপরিবর্তনীয় অডিট লগে সংরক্ষিত থাকে, সদস্যরা যেকোনো সময় নিজের মিল দেখতে পারবেন।",
  },
  {
    icon: Calculator,
    title: "১ পয়সা নির্ভুল অ্যাকাউন্টিং",
    body: "Largest Remainder পদ্ধতিতে ভাগ হয় বলে প্রতিটি পয়সার হিসাব মেলে — Zero-Drift রিকনসিলিয়েশন দিয়ে মাস শেষে গরমিল শূন্য।",
  },
  {
    icon: Store,
    title: "দোকানের বাকি লেজার",
    body: "বাকিতে বাজার, আংশিক পরিশোধ, মেস ফান্ড থেকে নাকি নিজের পকেট থেকে — সব আলাদা করে ট্র্যাক হয়, বাকি কখনো হারায় না।",
  },
  {
    icon: Wallet,
    title: "bKash/Nagad জমা যাচাই",
    body: "সদস্যরা TrxID দিয়ে জমা সাবমিট করেন, ম্যানেজার ১-ক্লিকে Verify করেন। ভুয়া বা ডুপ্লিকেট জমা ধরা পড়ে সহজেই।",
  },
  {
    icon: CalendarCheck2,
    title: "মাস ক্লোজ ও Carry-Forward",
    body: "মাস শেষে হিসাব লক করে দিন, ব্যালেন্স অটোমেটিক পরের মাসে Carry-Forward হবে। লক করা মাস কেউ বদলাতে পারবে না।",
  },
  {
    icon: ShieldCheck,
    title: "Immutable Audit Log",
    body: "কে, কখন, কী বদলালেন — সার্ভার-সুরক্ষিত ইতিহাসে সব থাকে। কোনো সদস্য বা ম্যানেজার এই ইতিহাস মুছতে বা বদলাতে পারবেন না।",
  },
];

function buildFaq(cfg: ResolvedPlatformConfig) {
  return [
  {
    q: "ফ্রি প্ল্যানে কতজন সদস্য রাখা যায়?",
    a: `ফ্রি প্ল্যানে সর্বোচ্চ ${toBnDigits(cfg.freeMaxActiveMembers)} জন সক্রিয় সদস্য রাখা যায়, সব কোর ফিচারসহ। এর বেশি সদস্য বা আনলিমিটেড মাসের ইতিহাস লাগলে Pro নিন।`,
  },
  {
    q: "ফোন হারালে কি হিসাব হারিয়ে যাবে?",
    a: "না। সব ডেটা সার্ভারে (MongoDB) সংরক্ষিত থাকে, ফোনে নয়। নতুন ফোনে লগইন করলেই পুরো হিসাব ফিরে পাবেন।",
  },
  {
    q: "ম্যানেজার বদলাতে চাইলে কী হবে?",
    a: "বর্তমান ম্যানেজার অ্যাকাউন্ট-লিংক করা যেকোনো সক্রিয় সদস্যকে ১-ক্লিকে ম্যানেজার হ্যান্ডওভার করতে পারবেন। পুরনো হিসাব ও ইতিহাস অক্ষত থাকবে।",
  },
  {
    q: "দোকানের বাকি হিসাব কীভাবে হয়?",
    a: "বাকিতে কেনা বাজার আলাদা লেজারে থাকে। মেস ফান্ড বা ব্যক্তিগত টাকায় আংশিক পরিশোধ করলে বাকি কমে, আর মাসের হিসাবে বাকি দায় আলাদাভাবে দেখায়।",
  },
  {
    q: "Pro অ্যাক্টিভ হতে কতক্ষণ লাগে?",
    a: "bKash/Nagad-এ Send Money করে TrxID সাবমিট করুন। যাচাই শেষে অ্যাডমিন Approve করলেই Pro চালু হয়ে যাবে — সাধারণত একই দিনে।",
  },
  ];
}

const MEMBERS = [
  { name: "রাহিম", meals: "৭২ মিল", balance: "+৳৪৫০", positive: true },
  { name: "করিম", meals: "৬৮ মিল", balance: "−৳২১০", positive: false },
  { name: "সাকিব", meals: "৭৫ মিল", balance: "+৳১২০", positive: true },
];

function Logo() {
  return (
    <span className="flex items-center gap-2">
      <Image src="/icons/icon-192.png" alt="Messmeal" width={36} height={36} className="rounded-lg" />
      <span className="text-lg font-bold tracking-tight">Messmeal</span>
    </span>
  );
}

export default async function HomePage() {
  const cfg = await loadConfig();
  const freeLimitBn = toBnDigits(cfg.freeMaxActiveMembers);
  const monthlyBn = toBnDigits(formatBDT(cfg.monthly.amountPaisa));
  const yearlyBn = toBnDigits(formatBDT(cfg.yearly.amountPaisa));
  const freeMonths = Math.max(
    0,
    Math.round(12 - cfg.yearly.amountPaisa / cfg.monthly.amountPaisa),
  );
  return (
    <div className="min-h-screen overflow-x-hidden bg-background text-foreground">
      {/* Sticky navbar */}
      <header className="sticky top-0 z-40 border-b bg-background/90 backdrop-blur">
        <nav className="mx-auto flex w-full max-w-6xl items-center justify-between gap-3 px-4 py-3 sm:px-6">
          <Link href="/" aria-label="Messmeal হোম" className="inline-flex min-h-10 items-center"><Logo /></Link>
          <div className="hidden items-center gap-6 text-sm font-medium text-muted-foreground md:flex">
            <a href="#features" className="inline-flex min-h-10 items-center hover:text-foreground">ফিচার</a>
            <a href="#pricing" className="inline-flex min-h-10 items-center hover:text-foreground">প্ল্যান</a>
            <a href="#faq" className="inline-flex min-h-10 items-center hover:text-foreground">জিজ্ঞাসা</a>
          </div>
          <div className="flex items-center gap-2">
            <Link href="/login" className="inline-flex min-h-10 items-center rounded-lg px-3 py-2 text-sm font-semibold hover:bg-accent">
              লগইন
            </Link>
            <Link
              href="/login"
              className="inline-flex min-h-10 items-center rounded-lg bg-primary px-3 py-2 text-sm font-semibold text-primary-foreground transition hover:opacity-90 sm:px-4"
            >
              ফ্রিতে শুরু করুন
            </Link>
          </div>
        </nav>
      </header>

      {/* Hero */}
      <section className="mx-auto grid w-full max-w-6xl items-center gap-10 px-4 pb-16 pt-12 sm:px-6 lg:grid-cols-2 lg:pt-20">
        <div className="min-w-0">
          <span className="inline-flex items-center gap-1.5 rounded-full bg-accent px-3 py-1 text-xs font-semibold text-accent-foreground">
            <ShieldCheck className="size-3.5" /> বাংলাদেশের ব্যাচেলর মেসের জন্য
          </span>
          <h1 className="mt-5 text-4xl font-bold leading-tight tracking-tight sm:text-5xl">
            মেসের মিল, বাজার আর মাসিক হিসাব —{" "}
            <span className="text-primary">১ পয়সারও গরমিল ছাড়া</span>
          </h1>
          <p className="mt-5 max-w-xl text-lg leading-relaxed text-muted-foreground">
            সব সদস্যের ফোনে রিয়েল-টাইম সিঙ্ক, দৈনিক বাল্ক মিল ম্যাট্রিক্স,
            দোকানের বাকি ট্র্যাকিং আর সার্ভার-লকড অডিট লগ — খাতা-কলমের
            ঝামেলা শেষ, মাস শেষে হিসাব মিলবেই।
          </p>
          <div className="mt-8 flex flex-wrap gap-3">
            <Link
              href="/login"
              className="rounded-xl bg-primary px-6 py-3 font-semibold text-primary-foreground transition hover:opacity-90"
            >
              ফ্রিতে মেস শুরু করুন
            </Link>
            <Link
              href="/join"
              className="rounded-xl border px-6 py-3 font-semibold transition hover:bg-accent"
            >
              ইনভাইট কোড আছে?
            </Link>
          </div>
          <p className="mt-4 text-sm text-muted-foreground">
            ক্রেডিট কার্ড লাগবে না · {freeLimitBn} জন পর্যন্ত সম্পূর্ণ ফ্রি
          </p>
        </div>

        {/* Product preview card */}
        <div className="min-w-0 rounded-3xl border bg-card p-5 shadow-lg sm:p-6" aria-label="Messmeal ড্যাশবোর্ড প্রিভিউ">
          <div className="flex items-start justify-between gap-3">
            <div>
              <p className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">
                এই মাসের মিল রেট
              </p>
              <p className="mt-1 text-4xl font-bold tabular-nums">
                ৳৫৪.৫০ <span className="text-base font-medium text-muted-foreground">/ মিল</span>
              </p>
            </div>
            <span className="inline-flex shrink-0 items-center gap-1 rounded-full bg-accent px-2.5 py-1 text-xs font-semibold text-accent-foreground">
              <Check className="size-3.5" /> বাকি ক্লিয়ার
            </span>
          </div>
          <div className="mt-5 grid grid-cols-2 gap-3">
            <div className="rounded-2xl bg-muted p-4">
              <p className="text-xs text-muted-foreground">হাতে নগদ</p>
              <p className="mt-1 text-xl font-bold tabular-nums">৳৩,২৫০</p>
            </div>
            <div className="rounded-2xl bg-muted p-4">
              <p className="text-xs text-muted-foreground">মোট মিল</p>
              <p className="mt-1 text-xl font-bold tabular-nums">২১৫ মিল</p>
            </div>
          </div>
          <ul className="mt-5 divide-y">
            {MEMBERS.map((m) => (
              <li key={m.name} className="flex items-center justify-between gap-3 py-3">
                <span className="flex min-w-0 items-center gap-3">
                  <span className="flex size-9 shrink-0 items-center justify-center rounded-full bg-accent font-bold text-accent-foreground">
                    {m.name[0]}
                  </span>
                  <span className="min-w-0">
                    <span className="block truncate font-semibold">{m.name}</span>
                    <span className="block text-xs text-muted-foreground">{m.meals}</span>
                  </span>
                </span>
                <span className={`shrink-0 font-bold tabular-nums ${m.positive ? "text-primary" : "text-destructive"}`}>
                  {m.balance}
                </span>
              </li>
            ))}
          </ul>
          <p className="mt-4 flex items-center gap-1.5 text-xs font-medium text-muted-foreground">
            <Check className="size-3.5 text-primary" /> হিসাব যাচাইকৃত — গরমিল ৳০.০০
          </p>
        </div>
      </section>

      {/* Features */}
      <section id="features" className="border-y bg-muted/40">
        <div className="mx-auto w-full max-w-6xl px-4 py-16 sm:px-6">
          <h2 className="text-center text-3xl font-bold tracking-tight">৬টি মূল ফিচার</h2>
          <p className="mx-auto mt-3 max-w-2xl text-center text-muted-foreground">
            ম্যানেজারের মাথাব্যথা আর সদস্যদের সন্দেহ — দুটোই দূর করার জন্য তৈরি।
          </p>
          <div className="mt-10 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {FEATURES.map(({ icon: Icon, title, body }) => (
              <article key={title} className="rounded-2xl border bg-card p-6">
                <span className="flex size-11 items-center justify-center rounded-xl bg-accent text-primary">
                  <Icon className="size-5" />
                </span>
                <h3 className="mt-4 font-bold">{title}</h3>
                <p className="mt-2 text-sm leading-relaxed text-muted-foreground">{body}</p>
              </article>
            ))}
          </div>
        </div>
      </section>

      {/* Pricing */}
      <section id="pricing" className="mx-auto w-full max-w-6xl px-4 py-16 sm:px-6">
        <h2 className="text-center text-3xl font-bold tracking-tight">সহজ প্ল্যান, লুকানো খরচ নেই</h2>
        <div className="mx-auto mt-10 grid max-w-4xl gap-4 md:grid-cols-3">
          <article className="rounded-3xl border bg-card p-6">
            <h3 className="font-bold">ফ্রি</h3>
            <p className="mt-2 text-3xl font-bold tabular-nums">৳০<span className="text-sm font-medium text-muted-foreground">/মাস</span></p>
            <ul className="mt-5 space-y-2.5 text-sm text-muted-foreground">
              {[`সর্বোচ্চ ${freeLimitBn} জন সক্রিয় সদস্য`, "সব কোর ফিচার", "অডিট লগ", "CSV ও WhatsApp শেয়ার"].map((f) => (
                <li key={f} className="flex gap-2"><Check className="mt-0.5 size-4 shrink-0 text-primary" />{f}</li>
              ))}
            </ul>
            <Link href="/login" className="mt-6 block rounded-xl border px-4 py-2.5 text-center font-semibold hover:bg-accent">
              ফ্রিতে শুরু করুন
            </Link>
          </article>
          <article className="rounded-3xl border-2 border-primary bg-card p-6 shadow-lg">
            <h3 className="font-bold">প্রো মাসিক</h3>
            <p className="mt-2 text-3xl font-bold tabular-nums">{monthlyBn}<span className="text-sm font-medium text-muted-foreground">/মাস</span></p>
            <ul className="mt-5 space-y-2.5 text-sm text-muted-foreground">
              {["আনলিমিটেড সদস্য", "আনলিমিটেড মাসের ইতিহাস", "ফুল JSON ব্যাকআপ", "সহজ bKash/Nagad পেমেন্ট"].map((f) => (
                <li key={f} className="flex gap-2"><Check className="mt-0.5 size-4 shrink-0 text-primary" />{f}</li>
              ))}
            </ul>
            <Link href="/login" className="mt-6 block rounded-xl bg-primary px-4 py-2.5 text-center font-semibold text-primary-foreground hover:opacity-90">
              Pro শুরু করুন
            </Link>
          </article>
          <article className="rounded-3xl border bg-card p-6">
            <h3 className="font-bold">প্রো বার্ষিক</h3>
            <p className="mt-2 text-3xl font-bold tabular-nums">{yearlyBn}<span className="text-sm font-medium text-muted-foreground">/বছর</span></p>
            {freeMonths > 0 && (
              <p className="mt-1 text-sm font-semibold text-primary">
                {toBnDigits(freeMonths)} মাস ফ্রি
              </p>
            )}
            <ul className="mt-4 space-y-2.5 text-sm text-muted-foreground">
              {["আনলিমিটেড সদস্য", "আনলিমিটেড মাসের ইতিহাস", "ফুল JSON ব্যাকআপ", "সহজ bKash/Nagad পেমেন্ট"].map((f) => (
                <li key={f} className="flex gap-2"><Check className="mt-0.5 size-4 shrink-0 text-primary" />{f}</li>
              ))}
            </ul>
            <Link href="/login" className="mt-6 block rounded-xl border px-4 py-2.5 text-center font-semibold hover:bg-accent">
              Pro শুরু করুন
            </Link>
          </article>
        </div>
      </section>

      {/* FAQ */}
      <section id="faq" className="border-t bg-muted/40">
        <div className="mx-auto w-full max-w-3xl px-4 py-16 sm:px-6">
          <h2 className="text-center text-3xl font-bold tracking-tight">সাধারণ জিজ্ঞাসা</h2>
          <div className="mt-10 space-y-3">
            {buildFaq(cfg).map(({ q, a }) => (
              <details key={q} className="group rounded-2xl border bg-card px-5 py-4">
                <summary className="flex cursor-pointer list-none items-center justify-between gap-3 font-semibold [&::-webkit-details-marker]:hidden">
                  {q}
                  <ChevronDown className="size-5 shrink-0 text-muted-foreground transition group-open:rotate-180" />
                </summary>
                <p className="mt-3 text-sm leading-relaxed text-muted-foreground">{a}</p>
              </details>
            ))}
          </div>
        </div>
      </section>

      {/* Footer */}
      <footer className="border-t">
        <div className="mx-auto flex w-full max-w-6xl flex-col gap-6 px-4 py-10 sm:px-6 md:flex-row md:items-start md:justify-between">
          <div className="max-w-sm">
            <Logo />
            <p className="mt-3 text-sm leading-relaxed text-muted-foreground">
              বাংলাদেশের ব্যাচেলর মেসের জন্য মিল ও খরচের হিসাব — স্বচ্ছ,
              নির্ভুল আর সবার ফোনে।
            </p>
          </div>
          <nav className="flex flex-wrap gap-x-6 gap-y-2 text-sm font-medium text-muted-foreground">
            <Link href="/login" className="hover:text-foreground">লগইন</Link>
            <Link href="/join" className="hover:text-foreground">ইনভাইট কোড দিয়ে যোগ দিন</Link>
            <Link href="/privacy" className="hover:text-foreground">গোপনীয়তা নীতি</Link>
            <Link href="/terms" className="hover:text-foreground">শর্তাবলি</Link>
          </nav>
        </div>
        <p className="border-t px-4 py-4 text-center text-xs text-muted-foreground">
          © {new Date().getFullYear()} Messmeal — মেসের হিসাব, গরমিল ছাড়া।
        </p>
      </footer>
    </div>
  );
}
