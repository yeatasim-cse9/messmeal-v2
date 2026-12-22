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

## Design system (v5 — "Graph Dark")

User-supplied night-widget inspiration (dark graph-paper widgets, pastel chips, serif display) applied as the **default theme**; light mode remains one toggle away and the user's choice is remembered after the first visit. Bento layout, quick actions, ledger tables and all logic from v4 are unchanged.
- **Canvas:** near-black navy `#0A0E14` with a subtle 28px graph-paper grid (CSS gradients) on the page, sidebar and every widget card; hairline borders `#223043`, radius 22–26px.
- **Pastel system:** sky `#9AD1F2`, mint `#A9E5C0`, pink `#F4B8D2`, peach `#FFB59A`, butter `#F7E08B`, lavender `#C9BFF2` — assigned consistently per category/member (avatars, icon chips, stacked bar, donut, bars, pills), always with dark text `#15222E` on pastel for contrast. Coral `#FF8A75` is reserved for alerts/badges (বাকি tile, DEMO DATA badge, hero left edge).
- **Typography:** elegant serif italic (Georgia stack) for Latin/numbers — logo, meal-rate hero, stat values, settlement amounts; Bengali headings keep Hind Siliguri/Noto Bengali with weight/spacing; small uppercase letter-spaced micro-labels (eyebrow, tile labels, table headers).
- **Light mode:** same graph grid and pastel system on a pale canvas; the meal-rate hero stays a dark widget in both modes.
- **Icons:** custom Lucide-spec inline SVG, no emoji, no CDN; tabular money numerals; `prefers-reduced-motion` respected.
