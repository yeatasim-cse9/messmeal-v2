# Messmeal v2 — মেস মিল ম্যানেজমেন্ট

বাংলাদেশের ব্যাচেলর মেসের জন্য মিল, বাজার, utility bill ও জমার হিসাব রাখার
সম্পূর্ণ client-side website। একটাই ফাইল: `index.html` (inline CSS + JS,
কোনো CDN বা বাইরের dependency নেই — offline-ও চলবে)।

## Features

- **Dashboard:** মোট মিল, খাবার খরচ, utility, মোট জমা, হাতে নগদ, meal rate
- **Members:** সদস্য যোগ/বাদ
- **Daily meals:** তারিখ ধরে প্রতি সদস্যের মিল এন্ট্রি (ভগ্নাংশ মিলও চলবে)
- **Expenses:** বাজার খরচ, funding source সহ — Shared Fund / Personal / বাকি
- **Utility bills:** ইন্টারনেট, গ্যাস ইত্যাদি ফিক্সড বিল, সবার মধ্যে সমান ভাগ
- **Deposits:** সদস্যভিত্তিক জমা tracking
- **Monthly summary:** meal rate, মাথাপিছু utility, প্রতি সদস্যের balance
  (Credit/Debit) অটোমেটিক হিসাব
- **Month selector** ও **Print / PDF** (print stylesheet সহ)
- **Demo data** seed করা আছে, "Reset to Demo" বাটনে ফিরিয়ে আনা যায়

## হিসাবের সূত্র

- Meal rate = মোট খাবার খরচ ÷ মোট মিল
- সদস্যের খাবার খরচ = তার মিল × meal rate
- মাথাপিছু utility = মোট utility ÷ সদস্য সংখ্যা
- Balance = জমা − (খাবার খরচ + utility)

## চালানো / Deploy

- লোকাল: `index.html` ফাইলটা browser-এ খুললেই চলবে।
- GitHub Pages: নতুন repo-তে `index.html` push করে
  Settings → Pages → Branch: `main` নির্বাচন করুন।

## সীমাবদ্ধতা (সৎভাবে)

- **কোনো backend বা login নেই।** Data শুধু নিজের browser-এর
  `localStorage`-এ থাকে — অন্য ফোন/কম্পিউটারে দেখা যাবে না, browser
  data মুছলে হিসাবও মুছে যাবে।
- একাধিক mess বা একাধিক user-এর জন্য নয়; একটা mess-এর একজনের
  হিসাব রাখার জন্য।
- টাকার হিসাব client-side — audit log বা tamper-proof গ্যারান্টি নেই।
  আসল product করতে হলে backend, auth ও database লাগবে।
