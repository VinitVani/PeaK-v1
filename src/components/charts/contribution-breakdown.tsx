"use client";

import { useState } from "react";
import { Bar, BarChart, Cell, LabelList, ReferenceLine, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import type { Attribution } from "@/lib/daily";
import { dateShort, inr, inrCompact, inrDelta, pctDelta } from "@/lib/format";
import { ASSET_CLASS_LABELS, type AssetClass } from "@/lib/types";
import { AXIS_TICK, ChartShell, EndLabel, Legend, NameTick, TooltipBox, zeroTicks } from "./chart-shell";

const NAME_WIDTH = 132;

/**
 * "What moved your portfolio": each holding's rupee contribution to the *market* change over
 * the selected window, ranked by size, plus the split by asset class. New money (SIPs,
 * monthly updates, added or removed holdings) is reported separately, never as a move.
 */
export function ContributionBreakdown({ periods }: { periods: Attribution[] }) {
  const [key, setKey] = useState(periods[0]?.key ?? "day");
  const a = periods.find((p) => p.key === key) ?? periods[0];
  if (!a) return null;

  const shown = a.rows.slice(0, 14);
  const rest = a.rows.slice(14);
  // UI-14: keyed by holding id so duplicate names never merge.
  const data = [
    ...shown.map((r) => ({ key: String(r.holdingId), name: r.name, change: r.change, pct: r.changePct })),
    ...(rest.length ? [{ key: "others", name: `${rest.length} others`, change: rest.reduce((s, r) => s + r.change, 0), pct: null as number | null }] : []),
  ];
  const nameByKey = new Map(data.map((d) => [d.key, d.name]));
  const { domain, ticks } = zeroTicks(data.map((d) => d.change)); // FMT-05: the zero line is labelled ₹0
  const height = Math.max(120, data.length * 26 + 28);
  const ups = a.rows.filter((r) => r.change > 0).length;
  const downs = a.rows.filter((r) => r.change < 0).length;
  // CALC-11: shares of gross movement (they add up to 100%); % of the whole portfolio at the start.
  const gross = a.rows.reduce((s, r) => s + Math.abs(r.change), 0);
  const shareOf = (v: number) => (gross > 0 ? `${Math.round((Math.abs(v) / gross) * 100)}%` : "—");
  const movePct = a.startTotal > 0 ? (a.total / a.startTotal) * 100 : null;

  const tabs = (
    <div className="flex rounded-lg bg-surface-3 p-0.5 text-[12px] font-medium" role="tablist" aria-label="Period">
      {periods.map((p) => (
        <button key={p.key} type="button" role="tab" aria-selected={key === p.key} onClick={() => setKey(p.key)} className={`px-2.5 py-1 rounded-md transition-colors ${key === p.key ? "bg-surface text-ink shadow-sm" : "text-ink-2 hover:text-ink"}`}>
          {p.label}
        </button>
      ))}
    </div>
  );

  const sign = (v: number, text: string) => (/[1-9]/.test(text) ? (v > 0 ? "text-good" : v < 0 ? "text-bad" : "") : "");

  const summary = (
    <div className="flex flex-wrap items-end justify-between gap-3 mb-3">
      <div>
        <div className="flex items-baseline gap-2 flex-wrap">
          <span className={`text-[22px] font-semibold tracking-tight tnum ${sign(a.total, inrDelta(a.total))}`}>{inrDelta(a.total)}</span>
          {movePct !== null && <span className={`text-[13px] font-medium tnum ${sign(movePct, pctDelta(movePct))}`}>{pctDelta(movePct)}</span>}
          <span className="text-[12.5px] text-muted">
            {a.from && a.to ? `${dateShort(a.from)} → ${dateShort(a.to)}` : "no data"} · {ups} up · {downs} down
            {a.unchanged ? ` · ${a.unchanged} carried at monthly value` : ""}
            {Math.abs(a.flows) >= 1 ? ` · ${inrDelta(a.flows)} new money excluded` : ""}
          </span>
        </div>
        {a.byClass.length > 0 && (
          <div className="flex flex-wrap gap-x-4 gap-y-1 mt-2 text-[12.5px] tnum">
            {a.byClass.map((c) => (
              <span key={c.assetClass} className="inline-flex items-center gap-1.5">
                <span aria-hidden className="w-2 h-2 rounded-full" style={{ background: `var(--c-${c.assetClass})` }} />
                <span className="text-ink-2">{ASSET_CLASS_LABELS[c.assetClass as AssetClass] ?? c.assetClass}</span>
                <span className={`font-medium ${sign(c.change, inrDelta(c.change))}`}>{inrDelta(c.change)}</span>
              </span>
            ))}
          </div>
        )}
      </div>
      {tabs}
    </div>
  );

  const chart = (
    <div>
      {summary}
      {data.length === 0 ? (
        <p className="text-[13px] text-muted py-6 text-center">Nothing moved in this window.</p>
      ) : (
        <div style={{ height }} className="w-full">
          <ResponsiveContainer width="100%" height="100%">
            <BarChart data={data} layout="vertical" margin={{ top: 4, right: 64, left: 0, bottom: 0 }} barCategoryGap={5}>
              <XAxis type="number" domain={domain} ticks={ticks} tickFormatter={(v: number) => (v === 0 ? "₹0" : inrCompact(v, 1))} tick={AXIS_TICK} axisLine={false} tickLine={false} />
              <YAxis
                type="category"
                dataKey="key"
                width={NAME_WIDTH}
                tick={(p: { x?: number | string; y?: number | string; payload?: { value?: unknown } }) => <NameTick x={p.x} y={p.y} label={nameByKey.get(String(p.payload?.value)) ?? ""} />}
                axisLine={false}
                tickLine={false}
                interval={0}
              />
              <ReferenceLine x={0} stroke="var(--axis)" />
              <Tooltip
                cursor={{ fill: "var(--surface-2)" }}
                content={({ active, payload }) => {
                  if (!active || !payload?.length) return null;
                  const r = payload[0].payload as (typeof data)[number];
                  return (
                    <TooltipBox
                      title={r.name}
                      rows={[
                        { label: "Market move", value: inrDelta(r.change) },
                        ...(r.pct !== null ? [{ label: "Own move", value: pctDelta(r.pct) }] : []),
                        { label: "Share of movement", value: shareOf(r.change) },
                      ]}
                    />
                  );
                }}
              />
              <Bar dataKey="change" radius={4} isAnimationActive={false} maxBarSize={16}>
                {data.map((d) => (
                  <Cell key={d.key} fill={d.change >= 0 ? "var(--c-pos)" : "var(--c-neg)"} />
                ))}
                <LabelList dataKey="change" content={(p) => <EndLabel {...(p as object)} format={inrDelta} />} />
              </Bar>
            </BarChart>
          </ResponsiveContainer>
        </div>
      )}
    </div>
  );

  const table = (
    <div>
      {summary}
      <table className="w-full text-[13px] tnum">
        <thead>
          <tr className="border-b border-line">
            <th className="label text-left py-2 px-2">Holding</th>
            <th className="label text-right py-2 px-2">Start</th>
            <th className="label text-right py-2 px-2">End</th>
            <th className="label text-right py-2 px-2">Market move</th>
            <th className="label text-right py-2 px-2">Own move</th>
            <th className="label text-right py-2 px-2">Share of movement</th>
          </tr>
        </thead>
        <tbody>
          {a.rows.map((r) => (
            <tr key={r.holdingId} className="border-b border-line last:border-0">
              <td className="py-2 px-2">{r.name}</td>
              <td className="text-right py-2 px-2 text-ink-2">{inr(r.start)}</td>
              <td className="text-right py-2 px-2">{inr(r.end)}</td>
              <td className={`text-right py-2 px-2 font-medium ${sign(r.change, inrDelta(r.change))}`}>{inrDelta(r.change)}</td>
              <td className="text-right py-2 px-2">{r.changePct === null ? "—" : pctDelta(r.changePct)}</td>
              <td className="text-right py-2 px-2 text-ink-2">{shareOf(r.change)}</td>
            </tr>
          ))}
        </tbody>
        <tfoot>
          <tr className="border-t border-line-strong font-semibold">
            <td className="py-2 px-2" colSpan={3}>
              Whole portfolio
            </td>
            <td className={`text-right py-2 px-2 ${sign(a.total, inrDelta(a.total))}`}>{inrDelta(a.total)}</td>
            <td className="text-right py-2 px-2">{movePct === null ? "—" : pctDelta(movePct)}</td>
            <td className="text-right py-2 px-2">{gross > 0 ? "100%" : "—"}</td>
          </tr>
          {Math.abs(a.flows) >= 1 && (
            <tr>
              <td className="py-2 px-2 text-muted" colSpan={3}>
                New money (not counted above)
              </td>
              <td className="text-right py-2 px-2 text-muted">{inrDelta(a.flows)}</td>
              <td colSpan={2} />
            </tr>
          )}
        </tfoot>
      </table>
    </div>
  );

  return (
    <ChartShell
      title="What moved your portfolio"
      subtitle="Each holding's rupee contribution to the market change — new money is excluded."
      chart={chart}
      table={table}
      legend={
        <Legend
          items={[
            { color: "var(--c-pos)", label: "Added value" },
            { color: "var(--c-neg)", label: "Lost value" },
          ]}
        />
      }
    />
  );
}
