"use client";

/**
 * Zero-dependency, accessible inline SVG charts.
 * Colors come from CSS variables so light/dark adapt automatically.
 */
import { formatBDT } from "@/lib/money";
import {
  sliceRecentDailyMeals,
  type DailyMealsPoint,
} from "@/lib/summary-format";

const CHART_COLORS = [
  "var(--primary)",
  "oklch(0.75 0.15 85)", // amber-ish, readable in both modes
  "oklch(0.65 0.17 25)", // rose-ish
];

/** Sparkline with area fill + endpoint dot (Hero Meal Rate card). */
export function DailyMealsSparkline({
  dailyMeals,
  variant = "light",
}: {
  dailyMeals: DailyMealsPoint[];
  variant?: "light" | "dark";
}) {
  const stroke = variant === "dark" ? "#34d399" : "var(--primary)";
  const data = sliceRecentDailyMeals(dailyMeals, 14);
  const width = 260;
  const height = 64;
  const pad = 6;

  if (data.length === 0 || data.every((d) => d.totalMeals === 0)) {
    return (
      <p className={variant === "dark" ? "text-sm text-emerald-100/70" : "text-sm text-muted-foreground"}>
        এখনো মিলের ডেটা নেই — মিল এন্ট্রি দিলে এখানে গ্রাফ দেখা যাবে।
      </p>
    );
  }

  const max = Math.max(...data.map((d) => d.totalMeals), 1);
  const stepX = data.length > 1 ? (width - pad * 2) / (data.length - 1) : 0;
  const points = data.map((d, i) => ({
    x: pad + i * stepX,
    y: height - pad - (d.totalMeals / max) * (height - pad * 2),
    ...d,
  }));
  const line = points.map((p) => `${p.x},${p.y}`).join(" ");
  const area = `${pad},${height - pad} ${line} ${width - pad},${height - pad}`;
  const last = points[points.length - 1]!;

  return (
    <svg
      viewBox={`0 0 ${width} ${height}`}
      className="h-16 w-full"
      role="img"
      aria-label={`সাম্প্রতিক ${data.length} দিনের মিলের গ্রাফ, শেষ দিনে ${last.totalMeals} মিল`}
      preserveAspectRatio="none"
    >
      <title>{`দৈনিক মিল — শেষ দিন ${last.date}: ${last.totalMeals}`}</title>
      <polygon points={area} fill={stroke} opacity={0.18} />
      <polyline
        points={line}
        fill="none"
        stroke={stroke}
        strokeWidth={2}
        strokeLinejoin="round"
        strokeLinecap="round"
      />
      <circle cx={last.x} cy={last.y} r={3.5} fill={stroke} />
    </svg>
  );
}

export interface ExpenseBreakdownItem {
  label: string;
  amountPaisa: number;
}

/** Horizontal stacked proportional bar + legend with BDT and %. */
export function ExpenseBreakdownBar({
  foodCostPaisa,
  utilityTotalPaisa,
  otherCostPaisa,
}: {
  foodCostPaisa: number;
  utilityTotalPaisa: number;
  otherCostPaisa: number;
}) {
  const items: ExpenseBreakdownItem[] = [
    { label: "বাজার (খাবার)", amountPaisa: foodCostPaisa },
    { label: "Utility বিল", amountPaisa: utilityTotalPaisa },
    { label: "অন্যান্য খরচ", amountPaisa: otherCostPaisa },
  ];
  const total = items.reduce((sum, i) => sum + Math.max(0, i.amountPaisa), 0);

  if (total === 0) {
    return (
      <p className="text-sm text-muted-foreground">
        এই মাসে এখনো কোনো খরচ এন্ট্রি হয়নি।
      </p>
    );
  }

  let offset = 0;
  const segments = items.map((item, i) => {
    const pct = (Math.max(0, item.amountPaisa) / total) * 100;
    const seg = { ...item, pct, x: offset, color: CHART_COLORS[i]! };
    offset += pct;
    return seg;
  });

  return (
    <div>
      <svg
        viewBox="0 0 100 8"
        className="h-4 w-full"
        role="img"
        aria-label={segments
          .map((s) => `${s.label} ${s.pct.toFixed(1)}%`)
          .join(", ")}
        preserveAspectRatio="none"
      >
        <title>খরচের ভাগ</title>
        {segments
          .filter((s) => s.pct > 0)
          .map((s) => (
            <rect
              key={s.label}
              x={s.x}
              y={0}
              width={s.pct}
              height={8}
              fill={s.color}
            >
              <title>{`${s.label}: ${formatBDT(s.amountPaisa)} (${s.pct.toFixed(1)}%)`}</title>
            </rect>
          ))}
      </svg>
      <ul className="mt-3 space-y-1.5 text-sm">
        {segments.map((s) => (
          <li key={s.label} className="flex items-center gap-2">
            <span
              aria-hidden
              className="inline-block size-3 shrink-0 rounded-sm"
              style={{ backgroundColor: s.color }}
            />
            <span className="flex-1">{s.label}</span>
            <span className="tabular-nums font-medium">
              {formatBDT(s.amountPaisa)}
            </span>
            <span className="w-14 text-right tabular-nums text-muted-foreground">
              {s.pct.toFixed(1)}%
            </span>
          </li>
        ))}
      </ul>
    </div>
  );
}

/** Responsive bar chart of the latest 14 active days. */
export function DailyMealsBarChart({
  dailyMeals,
}: {
  dailyMeals: DailyMealsPoint[];
}) {
  const data = sliceRecentDailyMeals(dailyMeals, 14);

  if (data.length === 0 || data.every((d) => d.totalMeals === 0)) {
    return (
      <p className="text-sm text-muted-foreground">
        এই মাসে এখনো মিল এন্ট্রি হয়নি।
      </p>
    );
  }

  const width = 560;
  const height = 200;
  const padTop = 22;
  const padBottom = 24;
  const padX = 8;
  const chartH = height - padTop - padBottom;
  const max = Math.max(...data.map((d) => d.totalMeals), 1);
  const slot = (width - padX * 2) / data.length;
  const barW = Math.min(34, slot * 0.62);
  const gridLevels = [0.25, 0.5, 0.75, 1];

  return (
    <svg
      viewBox={`0 0 ${width} ${height}`}
      className="w-full"
      role="img"
      aria-label={`সাম্প্রতিক ${data.length} দিনের দৈনিক মিল বার চার্ট`}
    >
      <title>দৈনিক মিল</title>
      {gridLevels.map((level) => {
        const y = padTop + chartH * (1 - level);
        return (
          <line
            key={level}
            x1={padX}
            x2={width - padX}
            y1={y}
            y2={y}
            stroke="var(--border)"
            strokeWidth={1}
          />
        );
      })}
      {data.map((d, i) => {
        const h = (d.totalMeals / max) * chartH;
        const x = padX + i * slot + (slot - barW) / 2;
        const y = padTop + chartH - h;
        return (
          <g key={d.date}>
            <rect
              x={x}
              y={y}
              width={barW}
              height={Math.max(h, d.totalMeals > 0 ? 2 : 0)}
              rx={3}
              fill="var(--primary)"
              opacity={0.85}
            >
              <title>{`${d.date}: ${d.totalMeals} মিল`}</title>
            </rect>
            <text
              x={x + barW / 2}
              y={y - 5}
              textAnchor="middle"
              fontSize={11}
              fill="var(--muted-foreground)"
              className="tabular-nums"
            >
              {d.totalMeals}
            </text>
            <text
              x={x + barW / 2}
              y={height - 6}
              textAnchor="middle"
              fontSize={11}
              fill="var(--muted-foreground)"
              className="tabular-nums"
            >
              {d.date.slice(8)}
            </text>
          </g>
        );
      })}
    </svg>
  );
}
