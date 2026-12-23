# Messmeal UI Design Research — Mobbin / Dribbble / Pinterest

Date: 23 Dec 2026. Research only; no index.html edits in this pass.
Note on "clone": we take strong inspiration from proven patterns/layouts, not pixel-copy any designer's work.

## What the references actually teach

### 1. Mobbin — real shipped fintech screens (Mercury / Wise / Cash App / Lloyds)
- Source: https://mobbin.com/explore/mobile/app-categories/fintech-ui and https://moderncreator.app/2026-07-07-griffin-wooldridge-this-mcp-gives-claude-code-600-000-real-design-references
- Layout: sidebar navigation with accounts inline (Mercury/Wise/Quicken pattern) instead of giant account cards; ONE large money hero figure; pending/secondary amounts called out separately under it.
- Tables: transactions grouped under date headers with running-balance column = "bank ledger" feel, not flat table.
- Mobile: bottom tab bar, wallet/balance card first, chips for filters, bottom sheets for add/edit flows.
- Micro: status dots, badges, avatar stacks, show/hide balance toggle.

### 2. Mercury — warm-paper editorial fintech (current design already borrows this)
- Source: https://curated.design/styles/mercury-2/ and https://designbycurio.com/learn/mercury-bank
- Color: paper warm #EFEEE9 canvas, near-black ink, ONE saturated accent (Mercury blue #5266EB) used as punctuation; apricot #FC9B6F + growth green #77C599 only as data signals.
- Typography: editorial serif display (Tiempos) only above ~36px, economical sans UI, mono/tabular for money. Hierarchy by weight+scale, not decoration.
- Shape: pill inputs/buttons, 12px cards, hairline borders, almost flat, restrained shadow.
- Lesson: restraint = trust. Brand color <5% of pixels.

### 3. Dribbble finance dashboards (light, clean, data-driven)
- Sources: https://dribbble.com/shots/27429346-Finance-Dashboard , https://dribbble.com/shots/27277287-Vault-Dashboard-Overview-UI , https://dribbble.com/shots/27530874-Maven-Finance-Tracker-Mobile-App-Design
- Layout: verdict row first (balance/income/expense/savings answer before you ask), one cash-flow chart, transaction feed below.
- Vault: charcoal ground, single sage accent, mono numerals — dark premium but risky for Bengali text legibility/sunlight use.
- Maven: soft glass, calming gradients, card controls, minimal nav — pretty but glass hurts contrast on cheap Android screens.
- Common Dribbble trap: equal-weight stat boxes, 8-slice pies, tiny legends. Fix pattern (https://brainy.ink/paper/expense-tracker-app-design): one huge number first, flat stacked bar instead of pie, 4 readable rows instead of 5-column tiny table.

### 4. Bento grid (Apple/Linear/Raycast school, dominant on Pinterest/Dribbble)
- Sources: https://deepakrajdandu.in/blogs/bento-grid-layouts.html , https://bozng.com/bento-grid-ui-design/
- Asymmetric compartments: 2×2 hero tile, 1×1 metric tiles, 2×1 wide chart; uniform gutters 16–24px, radius 16–24px, off-white ground so white tiles pop.
- Tile size = importance. One idea per tile. Gradient only on hero tile.
- Perfect metaphor fit: bento = compartmentalised meal box; Messmeal dashboard as thali/bento compartments is a story competitors don't have.

### 5. Food/grocery app UI (Dribbble)
- Sources: https://dribbble.com/shots/22713591-Grocery-Mobile-App-UI-UX-Shopify-Store-Grocery-Delivery-App-UI , https://brainy.ink/paper/food-delivery-app-design
- Warm primary (orange/red/green), category tiles with ONE selected state (not 5 colours), big search, rounded cards, bottom nav, one badge per card, two facts per row.
- Lesson for Messmeal: warmth + appetite colour in small doses; category chips for bazaar items; quick-add tiles (আজকের মিল, বাজার, জমা) like food-app quick actions.

### 6. Pinterest fintech concepts (Apple-style glass / luxury dark)
- Source: https://theprompthome.com/apple-style-finance-app-ui-prompt/
- Glassmorphism, midnight+gold luxury, overlapping titanium cards. Looks $1000 in a mockup, fails in real use: contrast, performance, Bengali glyph rendering over blur, cheap displays. Take only: soft micro-gradients, generous radius, premium spacing rhythm.

### 7. Fintech dashboard consensus layout (9 real products)
- Source: https://adminlte.io/blog/fintech-dashboard-design-examples/
- Order: verdict row → money in motion (pending/baki) → cash-flow chart → transactions table → alerts/exceptions surfaced, never buried.
- Stripe owns tables: tabular figures, colour only for state. Ramp: work queues over chart walls.

## Recommendation — ONE direction

**"Warm Bento Ledger"**: Mercury warm-paper trust + bento compartment dashboard + food-app warmth/quick-actions + Mobbin ledger tables. Keep current pine/brass identity (it is already distinctive vs blue fintech clones) but restructure layout to bento and sharpen hierarchy.

Why it sells: looks premium in screenshot (bento + hero tile), reads trustworthy (paper, tabular money, ledger), feels like food/home not bank (warmth, Bengali-first), works mobile-first (stacked bento, bottom nav, quick-add FAB/sheet), and the bento=meal-box story is ownable branding.

## Exact changes vs current design (warm paper + deep pine sidebar + brass + hero meal-rate card)

Keep: warm paper #F6F5F1, deep pine, brass accent, custom SVG icons, tabular numerals, dark mode, all logic.
Change:
1. Dashboard → true bento grid: hero meal-rate tile 2×2 (gradient pine, huge ৳59.53, formula line, sparkline, month delta chip); cash-in-hand + deposits as 1×1; baki (money in motion) wide tile with alert state; expense donut → flat stacked bar tile (bazaar/utility/other) with 2×2 legend; daily-meals bars wide tile; members-at-a-glance as ledger rows with avatar + balance pill.
2. Quick actions row (food-app pattern): + আজকের মিল / + বাজার / + জমা pill buttons opening existing forms (bottom sheet on mobile).
3. Tables → ledger style: group meals/expenses by date headers, running totals, right-aligned tabular money, colour only for state (due=amber/red pill, credit=green), quiet row actions on hover/tap.
4. Radius up: cards 20px, tiles 24px hero; gutters uniform 16px; shadows softer/layered, borders hairline warm-grey.
5. Typography: hero number 44–56px tabular; section titles 15px semibold with small brass eyebrow; Bengali line-height 1.6; never below 12px.
6. Sidebar: keep pine, add mess identity block (avatar stack of members + month), active pill brass indicator (already), collapse to icon rail on tablet.
7. Mobile: bottom tab bar (Dashboard/মিল/বাজার/সারাংশ/আরও), centre FAB quick-add, bento stacks 2-col → 1-col, sticky verdict header with meal rate.
8. Micro-details: count-up on hero number, tile hover lift 2px, skeleton shimmer on month switch, empty states with one clear action, toast with icon (exists), settlement avatar→arrow→avatar (exists, restyle as bento tile).
9. Charts: donut kept only in Summary; dashboard uses stacked bar + bars with dashed gridlines, tooltips, no pie legend clutter.
10. Dark mode: cream-on-coal (not pitch black), pine tiles deepen, brass stays.

Avoid: glassmorphism everywhere, neon gradients, emoji icons, equal stat boxes, tiny pie legends, blue-fintech clone look.
