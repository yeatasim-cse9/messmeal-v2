# Design System (Task 17–19 fintech language)

## Tokens
Light: canvas #F3F5F7, card #FFFFFF, border #E2E8F0. Dark: #090D12 /
#111822 / #1F2A3A. Emerald primary, Hind Siliguri + Inter, tabular-nums for
money. Cards `rounded-2xl border bg-card p-4 shadow-xs`. Dashboard hero:
dark emerald gradient + glass 3-stat footer.

## Navigation (permanent rule)
Mobile: hamburger slide-over drawer matching desktop sidebar (brand, NAV,
আরও = DESKTOP_MORE without duplicate খরচ, mess info card; Escape/backdrop/
link close). NO mobile bottom nav, NO center FAB, NO quick/more sheets.
Minimalist borderless top navbar (Task 21): sticky border-b bg-card/90
backdrop-blur-md, inner max-w-6xl h-14 justify-between. Left: ghost
hamburger (md:hidden, no border circle) + ghost mess title trigger (role
dot + full bold truncating name + ChevronDown, no pill border). Right:
month chip on mobile (CalendarDays + short month + ChevronDown, opens
popover; arrows hidden <sm), unified muted stepper on sm+ (< month >),
avatar size-9 sm:size-10 emerald ring-2 ring-emerald-600/20. Month
popover buttons flex items-center justify-center min-h-10 (selected month
perfectly centered), popover max-w-[calc(100vw-1.5rem)].
Desktop: sidebar md:w-56 lg:w-64, header/main max-w-6xl. Collapsible
(Task 27, deduped 27.1): single PanelLeftClose/Open toggle in top header
only — NO duplicate in sidebar header (md+ only, Bengali aria-labels,
aria-expanded/controls=desktop-sidebar),
preference persisted localStorage `messmeal-sidebar` (open|closed, default
open SSR-safe), closed = md:-translate-x-full + pointer-events-none +
inert/aria-hidden, content md:pl-0 (open md:pl-56 lg:pl-64) with padding
transition, mess popover md:left-4 when closed. Mobile drawer unchanged.
CSS rule: NEVER unlayered `header a/button` rules in globals.css — they
override Tailwind utilities (hidden, justify-center). Explicit utilities
on every header button.

## Component contracts
- Page: fintech header (title+subtitle+month pill+role badge), Lock banner,
  3-KPI row (grid-cols-2 lg:grid-cols-3), sticky 2-col desktop
  (lg:grid-cols-[400px_1fr]), collapsible form on mobile.
- Feedback: shared ConfirmDialog (alertdialog, Escape/backdrop) + useToast/
  ToastBanner. Zero window.confirm. Layout-matched skeletons, no লোড হচ্ছে.
- Chips: NEVER ring-2 ring-offset-1 in scrollers. 2–3 options = segmented
  (bg-muted/70 p-1, active bg-emerald-600 text-white); 4+ = flex-wrap
  solid-fill pills (brand fills: bKash pink, Nagad orange, Rocket violet,
  নগদ emerald, ব্যাংক sky).
- Overflow: grid/flex item holding overflow-x-auto MUST min-w-0; shell
  overflow-x-clip; date/select min-w-0 max-w-full; no -mx-1 scrollers.
- Forms: reset ONLY in onSuccess (formResetKey); date min+max lastDayOfMonth;
  htmlFor/aria-invalid/aria-describedby + inline Bengali errors; presets.
- Touch targets min-h-10/min-h-11 (≥40px). Search case-insensitive + clear X.

## Bengali glossary (pure Bengali, zero Banglish)
মিল, বাজার, খরচ, বাকি, জমা, বিল, সদস্য, সারাংশ, মেস ফান্ড, ভেরিফায়েড,
পেন্ডিং, বাতিল, সংরক্ষণ করুন, সম্পাদনা, মুছুন, যাচাই করুন, পাবেন/দেবেন,
হাতে নগদ, দোকানে বাকি, মিলের হার. Banned: Save/Edit/Update/Delete/Verify
(button), Mess Fund, Pending (as copy), "লোড হচ্ছে…" placeholders.
Brand names stay: bKash, Nagad, Rocket, TrxID, Messmeal, Super Admin.

## Transparency (Task 29)
Receipt picker/lightbox (মেমো দেখুন), breakdown slip modal, entry flags
(প্রশ্ন করুন/সমাধান ✓), bazaar duty tab inside expenses (খরচ ও বাকি |
বাজার ডিউটি segmented, no new nav item). Same chip/toast/dialog rules.

## Task 30 locked tokens
Buttons/inputs/selectors `rounded-xl` (12px, min-h-11, active:scale-[0.98]);
cards `rounded-2xl` (16px, border-border/80, p-4); `rounded-full` ONLY tiny
status badges/avatars. Primitives in `src/components/ui/Primitives.tsx`
(Button/Card/Badge/StatusPill/SegmentedControl/StatStrip/PageHeader).
3-KPI pages use StatStrip (grid-cols-3 divide-x, no 2+1 orphan).
Filter chips flex-wrap, never clipped scrollers. One "+ নতুন" button opens
form (no duplicate accordion). Route loading.tsx per dashboard/admin route
with shimmer skeleton; RouteProgressBar; keepPreviousData on month queries.
Bengali digits in money/KPI display (formatBDT).

## Task 31 flagship polish
Filter chips `rounded-xl h-9 px-3 text-xs font-semibold` everywhere;
card-footer actions compact ghost `h-8 px-2.5 text-xs rounded-lg` on one
border-t bar; tap-highlight transparent; drawer slide-in-left, sheets/modals
slide-in-bottom, overlays backdrop-in (cubic-bezier(0.16,1,0.3,1),
reduced-motion respected); header bg-card/95 mobile, md:bg-background/85 md:backdrop-blur-md (Task 38);
PageHeader pt-3 pb-3 text-xl, StatStrip text-base/sm:text-lg values.

## Task 32 layout + audit
Audit diffs: Bengali labels/enums only, no raw keys/ObjectIds/noise;
creation = key-value list, update = stacked rose→emerald diff.
One footer bar per list card (no double dividers); member/invite
actions structured rounded-xl grids, invite URL truncate mono.
PageHeader CTA top-right. Meals tabs whitespace-nowrap, date bar
full-width, quick actions grid-cols-2. color-scheme light/dark.

## Task 33 micro-details
Audit timestamps Bengali day-part (বিকাল ৪:০২), audit chips one scroll strip,
diff আগে/পরে stacked labels. PageHeader title+CTA one row, badges+subtitle
below. StatStrip value text-sm@360, subs shortened zero truncation.
Titles line-clamp-2; footer Pencil/Trash2 size-3.5; chips px-2.5 py-1.5.
Meals steppers right-aligned, date navigator centered, save bar nowrap.

## Task 34 meal slots
Meal slots are per-mess config (`lib/meal-slots.ts` presets
regular/ramadan/two_meal; unset = regular). Settings card
"মিল স্লট কাস্টমাইজেশন": 3 preset buttons grid-cols-3, editable
1–6 slot rows (name input + default select ০–২ + remove), add/save
rounded-xl. Meals matrix/log render configured slots
dynamically; historical entries keep their recorded total.

## Task 35 meal control
Meal writes manager/co-manager only; members see মাসিক তালিকা
read-only (no আমার মিল tab, no cutoff). Mobile log (<md): stacked
member rows (name + মোট pill, slot chips below), zero h-scroll;
table only md+. Meal step 0.25 everywhere (stepper, validation,
defaults ০/০.২৫/০.৫/০.৭৫/১…); breakfast default ০.২৫.

## Task 36 button width rules (A–D)
A: standalone full-row button inside a mobile card = `w-full`
(`rounded-xl min-h-11 justify-center`); never stack uneven `w-auto`
buttons vertically (jagged stair-steps). B: 2 side-by-side actions =
`grid grid-cols-2 gap-2` equal width; 3 presets = `grid grid-cols-3 gap-2`.
C: zero raw native file inputs — custom Bengali dashed picker
(`label` + `sr-only` input, `w-full rounded-xl border border-dashed
border-border bg-muted/30 px-4 py-3 text-sm font-medium`) for settings
JSON import and expense/bill receipt photos. D: no button label may
truncate with `...` at 360/390px — shorten the label instead
(সাধারণ/রমজান 🌙/দুই বেলা, মাসিক CSV, পিডিএফ / প্রিন্ট).

## Task 37 expense approval
Member bazaar submission: "+ বাজার জমা দিন" CTA, আইটেম লিস্ট builder
(নাম/পরিমাণ/টাকা rows, + আইটেম যোগ করুন | যোগফল বসান grid-cols-2),
pending badge যাচাইয়ের অপেক্ষায় (amber) / বাতিল (rose). Manager
review queue at top of expenses: shopper + items + receipt +
অনুমোদন করুন/বাতিল করুন equal grid-cols-2. Expense cards show
collapsible "বাজার লিস্ট (Xটি আইটেম)". Duty tab: own scheduled
today duty gets w-full "বাজার জমা দিন" shortcut. Dashboard amber
pending-expense banner links to expenses.

## Task 38 performance
Warm-cache navigation (stale 60s), nav prefetch on pointerdown/hover,
persisted active mess. Receipt photos lazy: list shows মেমো দেখুন from
hasReceipt, image fetched on tap (লোড হচ্ছে… state). Mobile header
solid (no backdrop-blur <md) for 60fps scroll; drawer/sheet motion
transform+opacity only, drawer will-change-transform.
