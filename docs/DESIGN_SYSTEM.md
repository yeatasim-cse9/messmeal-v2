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
Single-row 56px topbar: hamburger + mess pill + month stepper + avatar.
Desktop: sidebar md:w-56 lg:w-64, header/main max-w-6xl.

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
