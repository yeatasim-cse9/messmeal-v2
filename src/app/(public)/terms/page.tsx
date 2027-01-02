import type { Metadata } from "next";
import Link from "next/link";

export const metadata: Metadata = { title: "শর্তাবলি" };

const SECTIONS: Array<[string, string]> = [
  [
    "সেবা সম্পর্কে",
    "Messmeal ব্যাচেলর মেসের মিল, বাজার খরচ, বিল, জমা ও মাসিক হিসাব পরিচালনার একটি টুল। এটি ব্যাংক, মোবাইল ব্যাংকিং বা আর্থিক প্রতিষ্ঠান নয় এবং সদস্যদের মধ্যে টাকা লেনদেন করে না।",
  ],
  [
    "ফ্রি ও Pro প্ল্যান",
    "ফ্রি প্ল্যানে সর্বোচ্চ ৫ জন সক্রিয় সদস্য ও সব কোর ফিচার পাওয়া যায়। Pro মাসিক ৳৯৯/মাস এবং Pro বার্ষিক ৳৯৯৯/বছর — আনলিমিটেড সদস্য, আনলিমিটেড মাসের ইতিহাস ও ফুল JSON ব্যাকআপসহ। Pro-এর মেয়াদ শেষ হলে মেস স্বয়ংক্রিয়ভাবে ফ্রি প্ল্যানের সীমায় ফিরে যাবে; আপনার ডেটা মুছে যাবে না।",
  ],
  [
    "ম্যানুয়াল bKash/Nagad পেমেন্ট যাচাই",
    "Pro পেমেন্ট bKash/Nagad-এ Send Money করে TrxID সাবমিট করতে হয়। যাচাইয়ের জন্য TrxID ও প্রেরকের মোবাইল নম্বর সংরক্ষণ করা হয়। TrxID যাচাই শেষে অ্যাডমিন অনুমোদন করলে প্রো চালু হয়। ভুল নম্বরে টাকা পাঠালে বা ভুয়া TrxID দিলে রিকোয়েস্ট বাতিল হতে পারে। একই TrxID একবারই ব্যবহার করা যায়।",
  ],
  [
    "হিসাবের দায়িত্ব আপনার",
    "মিল, খরচ ও জমার এন্ট্রি সঠিকভাবে দেওয়ার দায়িত্ব মেসের ম্যানেজার ও সদস্যদের। Messmeal হিসাব নির্ভুলভাবে গণনা করে, কিন্তু ভুল এন্ট্রির ফলাফলের জন্য দায়ী নয়। মাস ক্লোজ করার আগে হিসাব যাচাই করে নিন।",
  ],
  [
    "অ্যাকাউন্ট ও ইনভাইট কোড",
    "ইনভাইট কোড ও ক্লেইম লিংক গোপন রাখুন — কোড যার হাতে যাবে, সে আপনার মেসে যোগ দিতে পারবে। অ্যাকাউন্টের নিরাপত্তা আপনার দায়িত্ব।",
  ],
  [
    "গ্রহণযোগ্য ব্যবহার",
    "অন্যের তথ্যে অননুমোদিত প্রবেশ, ভুয়া পেমেন্ট রিকোয়েস্ট বা সেবার অপব্যবহার করলে অ্যাকাউন্ট সীমিত বা বন্ধ করা হতে পারে।",
  ],
  [
    "সেবার প্রাপ্যতা",
    "আমরা সেবা সবসময় চালু রাখতে চেষ্টা করি, তবে রক্ষণাবেক্ষণ বা তৃতীয় পক্ষের (Firebase/MongoDB) সমস্যায় সাময়িক বিঘ্ন ঘটতে পারে। গুরুত্বপূর্ণ হিসাবের JSON ব্যাকআপ নিয়মিত ডাউনলোড করে রাখুন।",
  ],
  [
    "শর্ত পরিবর্তন",
    "শর্ত বদলালে এই পেজে হালনাগাদ সংস্করণ প্রকাশ করা হবে। পরিবর্তনের পর সেবা ব্যবহার চালিয়ে গেলে নতুন শর্তে সম্মতি ধরা হবে।",
  ],
];

export default function TermsPage() {
  return (
    <main className="mx-auto w-full max-w-3xl px-4 py-12 sm:px-6">
      <Link href="/" className="text-sm font-semibold text-primary hover:underline">
        ← Messmeal হোম
      </Link>
      <h1 className="mt-4 text-3xl font-bold tracking-tight">শর্তাবলি</h1>
      <p className="mt-3 leading-relaxed text-muted-foreground">
        Messmeal ব্যবহার করলে নিচের শর্তগুলোতে সম্মতি ধরা হবে। সহজ বাংলায়
        লেখা — পড়ে নিন।
      </p>
      <p className="mt-2 text-sm text-muted-foreground">
        সর্বশেষ হালনাগাদ: ২ জানুয়ারি ২০২৭ · যোগাযোগ:{" "}
        <a href="mailto:yeatasim.cse9.bu@gmail.com" className="font-medium text-primary hover:underline">
          yeatasim.cse9.bu@gmail.com
        </a>
      </p>
      <div className="mt-8 space-y-8">
        {SECTIONS.map(([title, body]) => (
          <section key={title}>
            <h2 className="text-lg font-bold">{title}</h2>
            <p className="mt-2 leading-relaxed text-muted-foreground">{body}</p>
          </section>
        ))}
      </div>
    </main>
  );
}
