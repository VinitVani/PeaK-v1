import type { ReactNode } from "react";

export function StatTile({
  label,
  value,
  sub,
  hero = false,
  spark,
  badge,
}: {
  label: string;
  value: string;
  sub?: ReactNode;
  hero?: boolean;
  spark?: number[];
  badge?: ReactNode;
}) {
  return (
    <div className="card p-5 min-w-0 flex flex-col">
      <div className="flex items-center justify-between gap-2">
        <span className="label">{label}</span>
        {badge}
      </div>
      <div className={`${hero ? "text-[34px] sm:text-[40px]" : "text-[26px]"} leading-none font-semibold tracking-[-0.02em] mt-3 truncate`}>
        {value}
      </div>
      {sub && <div className="mt-2.5 text-[13px] flex items-center gap-2 flex-wrap">{sub}</div>}
      {spark && spark.length >= 2 && (
        <div className="mt-auto pt-3">
          <Sparkline values={spark} id={`spark-${label.replace(/[^a-z0-9]/gi, "")}`} />
        </div>
      )}
    </div>
  );
}

/** Tiny area sparkline, server-rendered SVG. */
export function Sparkline({ values, height = 36, id = "spark" }: { values: number[]; height?: number; id?: string }) {
  const w = 160;
  const min = Math.min(...values);
  const max = Math.max(...values);
  const range = max - min || 1;
  const pts = values.map((v, i) => [(i / (values.length - 1)) * w, height - 2 - ((v - min) / range) * (height - 6)] as const);
  const line = pts.map(([x, y]) => `${x.toFixed(1)},${y.toFixed(1)}`).join(" ");
  const area = `0,${height} ${line} ${w},${height}`;
  const up = values[values.length - 1] >= values[0];
  const color = up ? "var(--good)" : "var(--bad)";
  return (
    <svg viewBox={`0 0 ${w} ${height}`} width="100%" height={height} preserveAspectRatio="none" aria-hidden>
      <defs>
        {/* UI-14: a unique gradient id per sparkline, so two tiles never share a colour */}
        <linearGradient id={id} x1="0" x2="0" y1="0" y2="1">
          <stop offset="0" stopColor={color} stopOpacity="0.22" />
          <stop offset="1" stopColor={color} stopOpacity="0" />
        </linearGradient>
      </defs>
      <polygon points={area} fill={`url(#${id})`} />
      <polyline points={line} fill="none" stroke={color} strokeWidth="1.75" vectorEffect="non-scaling-stroke" strokeLinejoin="round" />
      <circle cx={pts[pts.length - 1][0]} cy={pts[pts.length - 1][1]} r="2.5" fill={color} vectorEffect="non-scaling-stroke" />
    </svg>
  );
}
