# Messmeal v2 — মেস মিল ম্যানেজমেন্ট

বাংলাদেশের ব্যাচেলর মেসের জন্য সম্পূর্ণ meal ও খরচ ব্যবস্থাপনা ওয়েব অ্যাপ। একটিমাত্র `index.html` ফাইল — কোনো server, build step বা internet ছাড়াই চলে।

**Live:** https://yeatasim-cse9.github.io/messmeal-v2/

## Features

- **Dashboard** — meal rate, মোট মিল, বাজার/utility খরচ, জমা, হাতে নগদ, দোকানে বাকি; খরচের donut chart ও প্রতিদিনের মিলের bar chart
- **সদস্য** — যোগ/সম্পাদনা/মুছুন, মোবাইল নম্বর, search
- **মিল entry** — তারিখ ও সদস্য অনুযায়ী, অর্ধেক মিল (0.5) সহ; একই দিনে আবার entry দিলে যোগ হয়
- **বাজার/খরচ** — ধরন (বাজার/অন্যান্য), টাকার উৎস (Shared Fund / Personal / বাকি), personal হলে কে দিয়েছেন
- **Utility বিল** — ইন্টারনেট, বিদ্যুৎ, পানি; সমান ভাগ, কে পরিশোধ করেছেন
- **জমা** — bKash/Nagad/Rocket/নগদ/ব্যাংক
- **মাসিক সারাংশ ও Settlement** — প্রতি সদস্যের খাবার/utility/অন্যান্য ভাগ, balance, এবং "কে কাকে কত দেবে" তালিকা
- **Audit Log** — প্রতিটি যোগ/সম্পাদনা/মোছার ইতিহাস সময়সহ
- **Data** — JSON backup export/restore, মাসিক CSV export, Print/PDF report
- Dark/light mode, মোবাইলে bottom navigation, সম্পূর্ণ responsive, Bengali UI

## হিসাবের নিয়ম

- **Meal rate** = মোট বাজার খরচ ÷ মোট মিল
- **খাবার খরচ (প্রতি সদস্য)** = নিজের মিল × meal rate
- **Utility ও অন্যান্য খরচ** = সব সদস্যের মধ্যে সমান ভাগ
- **Balance** = (জমা + নিজের টাকায় করা খরচ + নিজে দেওয়া বিল) − (খাবার + utility + অন্যান্য ভাগ)
- **হাতে নগদ** = মোট জমা − Fund থেকে খরচ − Fund থেকে বিল
- যাচাই identity: সবার balance-এর যোগফল = হাতে নগদ − দোকানে বাকি

## চালানো / Deploy

`index.html` browser-এ খুললেই চলবে। GitHub Pages: repo-তে push করে Settings → Pages → Deploy from branch (main, root) চালু করুন।

## সৎ সীমাবদ্ধতা (Honest limitations)

এটি **front-end only** অ্যাপ। সব data ব্যবহারকারীর browser-এর `localStorage`-এ থাকে — কোনো server, login বা multi-device sync নেই। Browser data clear করলে বা ফোন বদলালে data হারাতে পারে, তাই নিয়মিত **JSON backup** নেওয়া জরুরি।

## Pro / Roadmap (বিক্রিযোগ্য সংস্করণের জন্য)

- Backend (Firebase/Supabase): login, multi-mess, সদস্যদের নিজের ফোন থেকে দেখা
- Security rules: শুধু নিজের মেসের সদস্যরাই data দেখতে পারবেন
- মাস শেষে notification ও bKash payment link
- Server-side হিসাব যাচাই ও সম্পূর্ণ audit trail

## Tech

Vanilla HTML/CSS/JavaScript, inline SVG charts, কোনো CDN বা dependency নেই। Data schema versioned (`version: 2`)।

## Design system (v3 redesign)

Research-based: Mercury's warm-paper fintech canvas + Linear's density/hairlines + Stripe's layered depth.
- **Tokens:** CSS variables for color/spacing/radius (8/12/16/20)/shadow; 4px spacing grid; warm paper `#F6F5F1`, deep pine brand `#0B6E4F`, brass accent `#B9822E`, near-black green sidebar.
- **Typography:** system sans stack (Inter → Hind Siliguri/Noto Sans Bengali fallback), 14.5px base, tight heading tracking, tabular numerals on all money.
- **Icons:** custom inline SVG set on Lucide spec — 24px grid, round caps/joins, `currentColor`, no emoji anywhere.
- **Components:** hero meal-rate card with sparkline, icon-chip stat cards, sticky-header tables with avatar initials + colored chips, dot-status pills, quiet row actions, glass mobile bottom nav, blurred modal, toast with icon, dashed empty states with SVG art, gradient bar chart + rounded donut with aligned legend.
- **Motion:** 150–320ms ease transitions, hover lift on cards, section rise-in; `prefers-reduced-motion` respected.
- Dark mode is a full token swap, not an inversion.
