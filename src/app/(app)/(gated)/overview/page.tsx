import type { Metadata } from "next";
import Link from "next/link";
import { AllocationBars } from "@/components/charts/allocation-bars";
import { ContributionChart } from "@/components/charts/contribution-chart";
import { EquityMix, type MixSegment } from "@/components/charts/equity-mix";
import { HoldingBars, type BarRow } from "@/components/charts/holding-bars";
import { HoldingsTreemap, type TreemapItem } from "@/components/charts/holdings-treemap";
import { NetWorthChart } from "@/components/charts/net-worth-chart";
import { IconAlert, IconArrowRight, IconBriefcase, IconCalendar, IconInfo } from "@/components/icons";
import { RefreshPrices } from "@/components/refresh-prices";
import { StatTile } from "@/components/stat-tile";
import { Badge, Card, ClassDot, Delta, DeltaChip, Empty, LinkButton, PageHeader, Td, Th } from "@/components/ui";
import { readAttribution } from "@/lib/daily";
import { pageConn } from "@/lib/db";
import { applyLivePrices, type HoldingSummary, type Portfolio } from "@/lib/finance";
import { currentMonth, dateShort, inr, inrCompact, inrDelta, inrPrecise, monthLabel, pct, pctDelta, timeLabel } from "@/lib/format";
import { buildInsights, PASSIVE_RE, type Insight } from "@/lib/insights";
import { lastFetchedAt, readPriceCache } from "@/lib/prices";
import { getPortfolio, getSettings, listHoldings } from "@/lib/queries";
import { ASSET_CLASSES, ASSET_CLASS_LABELS, HOLDING_TYPE_LABELS, type AssetClass } from "@/lib/types";

export const metadata: Metadata = { title: "Overview" };

/** CALC-06 / CALC-18: annualised XIRR once there's a year of history; before that, the plain return on cost. */
function ReturnCell({ xirr, returnPct, annualized }: { xirr: number | null; returnPct: number | null; annualized: boolean }) {
  if (xirr === null || returnPct === null) return <span className="text-muted">—</span>;
  return annualized ? (
    <>
      {pct(xirr * 100)}
      <div className="text-[11.5px] font-normal text-muted">p.a.</div>
    </>
  ) : (
    <>
      {pctDelta(returnPct)}
      <div className="text-[11.5px] font-normal text-muted">on cost</div>
    </>
  );
}

function ReturnTile({ p, totalGainPctNow }: { p: Portfolio; totalGainPctNow: number | null }) {
  if (p.portfolioXirr === null || p.portfolioReturnPct === null) {
    return <StatTile label="Return since purchase" value={totalGainPctNow === null ? "—" : pctDelta(totalGainPctNow)} sub={<span className="text-muted">Absolute · returns since tracking unlock next month</span>} />;
  }
  if (p.xirrAnnualized) {
    return <StatTile label="XIRR" value={pct(p.portfolioXirr * 100)} sub={<span className="text-muted">Annualised · since {monthLabel(p.months[0])}</span>} />;
  }
  return <StatTile label="Return since tracking" value={pctDelta(p.portfolioReturnPct)} sub={<span className="text-muted">On the money you&apos;ve put in · XIRR after 1 year</span>} />;
}

export default async function OverviewPage() {
  const conn = await pageConn();
  if (!conn) return null;
  const { db, profile } = conn;
  // CALC-25: read the day's move from the same ledger split Today uses, so one holding can't
  // be "+₹3K" here and "+₹2.2K" there.
  const dayAttr = readAttribution(db, "day", "Today", 0);
  const holdings = await listHoldings();
  if (holdings.length === 0) {
    return (
      <>
        <PageHeader eyebrow={profile.name} title="Welcome to PeaK" />
        <Empty
          icon={<IconBriefcase size={22} />}
          title="Start by adding your holdings"
          body="Add each bank account, mutual fund, stock, bond and retirement account once. Then record their values every month to see how everything moves together."
          action={
            <LinkButton href="/holdings/new">
              Add first holding <IconArrowRight />
            </LinkButton>
          }
        />
      </>
    );
  }

  const p = await getPortfolio();
  if (!p.latestMonth) {
    return (
      <>
        <PageHeader eyebrow={profile.name} title="Almost there" />
        <Empty
          icon={<IconCalendar size={22} />}
          title="Record your first monthly update"
          body={`You have ${holdings.length} holding${holdings.length > 1 ? "s" : ""}. Enter their current values to build your first snapshot.`}
          action={
            <LinkButton href={`/snapshots/${currentMonth()}`}>
              Enter this month&apos;s values <IconArrowRight />
            </LinkButton>
          }
        />
      </>
    );
  }

  const settings = await getSettings();
  const isStale = p.latestMonth < currentMonth();
  const hasHistory = p.series.length >= 2;

  const linkedIds = new Set(holdings.filter((h) => h.priceSource).map((h) => h.id));
  const cache = await readPriceCache(db);
  const live = applyLivePrices(p, cache, linkedIds);
  const fetchedAt = lastFetchedAt(cache);
  const lastAttempt = Array.from(cache.values()).reduce<string | null>((a, c) => (!a || c.fetchedAt > a ? c.fetchedAt : a), null);
  const hasLive = live.covered > 0;
  const nameById = new Map(holdings.map((h) => [h.id, h.name]));

  const insights = buildInsights(p, settings, hasLive ? live : null);

  const totalNow = hasLive ? live.total : p.totalValue;
  const totalGainNow = totalNow - p.totalInvested;

  // Per-holding "now" values (live where available) feed every composition view.
  const valued = p.holdings.map((h) => {
    const lv = live.byHolding.get(h.id);
    return { ...h, lv, now: lv?.value ?? h.value };
  });
  // CALC-22: the percentage counts only holdings that have a cost basis — a zero-cost
  // holding (inherited shares, ESOPs) has value on one side of the ratio and nothing on the
  // other, which read as "+550%".
  const costedNow = valued.filter((h) => h.invested > 0);
  const costedInvestedNow = costedNow.reduce((sum, h) => sum + h.invested, 0);
  const totalGainPctNow = costedInvestedNow > 0 ? (costedNow.reduce((sum, h) => sum + (h.now - h.invested), 0) / costedInvestedNow) * 100 : null;
  // CALC-16: allocation on the same live basis as the treemap and weights.
  const allocation = ASSET_CLASSES.map((c) => {
    const value = valued.filter((h) => h.assetClass === c).reduce((s, h) => s + h.now, 0);
    return { assetClass: c, value, pct: totalNow > 0 ? (value / totalNow) * 100 : 0, target: settings.targets[c] };
    // CALC-21: a class with a target but nothing in it still gets a row, so the gap is visible.
  }).filter((r) => r.value > 0 || r.target !== undefined);
  const treemapItems: TreemapItem[] = valued
    .filter((h) => h.now > 0)
    .map((h) => ({ holdingId: h.id, name: h.name, size: h.now, assetClass: h.assetClass, pct: (h.now / totalNow) * 100 }));
  const gainRows: BarRow[] = valued
    .filter((h) => h.assetClass !== "cash" && h.invested > 0)
    .map((h) => ({ id: h.id, name: h.name, pct: ((h.now - h.invested) / h.invested) * 100, amount: h.now - h.invested, sub: inr(h.now) }));
  // CALC-25: prefer the ledger split (units held × the price move, new money excluded) so this
  // card matches Today. The feed's own day change is the fallback until the ledger has two days.
  const valuedById = new Map(valued.map((h) => [h.id, h]));
  const todayRows: BarRow[] =
    dayAttr.rows.length > 0
      ? dayAttr.rows
          .filter((r) => r.changePct !== null && valuedById.has(r.holdingId))
          .map((r) => ({ id: r.holdingId, name: r.name, pct: r.changePct!, amount: r.change, sub: inr(valuedById.get(r.holdingId)!.now) }))
      : valued
          .filter((h) => h.lv && h.lv.dayChangePct !== null)
          .map((h) => ({ id: h.id, name: h.name, pct: h.lv!.dayChangePct!, amount: h.now - h.now / (1 + h.lv!.dayChangePct! / 100), sub: inr(h.now) }));

  const equity = valued.filter((h) => h.assetClass === "equity");
  const equityTotal = equity.reduce((s, h) => s + h.now, 0);
  const seg = (key: string, label: string, color: string, pick: (h: (typeof equity)[number]) => boolean): MixSegment => {
    const rows = equity.filter(pick);
    return { key, label, color, value: rows.reduce((s, h) => s + h.now, 0), names: rows.map((h) => h.name) };
  };
  // UI-11: themed tokens instead of hard-coded hex.
  const equitySegments: MixSegment[] = [
    seg("index", "Index funds & ETFs", "var(--c-eq-index)", (h) => PASSIVE_RE.test(h.name)),
    seg("active", "Active mutual funds", "var(--c-eq-active)", (h) => !PASSIVE_RE.test(h.name) && h.type === "mf"),
    seg("stocks", "Direct stocks", "var(--c-eq-stocks)", (h) => !PASSIVE_RE.test(h.name) && h.type !== "mf"),
  ];

  // Group holdings by asset class, largest class first.
  const groups = ASSET_CLASSES.map((c) => ({ assetClass: c, rows: p.holdings.filter((h) => h.assetClass === c) }))
    .filter((g) => g.rows.length > 0)
    .map((g) => ({
      ...g,
      value: g.rows.reduce((s, h) => s + h.value, 0),
      liveValue: g.rows.reduce((s, h) => s + (live.byHolding.get(h.id)?.value ?? h.value), 0),
      invested: g.rows.reduce((s, h) => s + h.invested, 0),
    }))
    .sort((a, b) => b.value - a.value);

  const linkedWithoutUnits = p.holdings.filter((h) => linkedIds.has(h.id) && h.units === null).length;

  return (
    <>
      <PageHeader
        eyebrow={`${profile.name} · Portfolio overview`}
        title="Overview"
        subtitle={
          <span className="flex flex-wrap items-center gap-x-2 gap-y-1">
            <span>Last update {monthLabel(p.latestMonth)}</span>
            <span className="text-muted">·</span>
            <span>{p.holdings.length} holdings</span>
            <span className="text-muted">·</span>
            <span>
              {p.months.length} month{p.months.length > 1 ? "s" : ""} of history
            </span>
            {live.linked > 0 && (
              <>
                <span className="text-muted">·</span>
                {hasLive ? (
                  <span className="inline-flex items-center gap-1.5">
                    <span className="live-dot inline-block w-1.5 h-1.5 rounded-full bg-good" aria-hidden />
                    <span className="text-ink font-medium">Live</span>
                    <span className="text-muted">
                      {live.covered}/{p.holdings.length} holdings{fetchedAt ? ` · ${timeLabel(fetchedAt)}` : ""}
                    </span>
                  </span>
                ) : lastAttempt && linkedWithoutUnits > 0 ? (
                  // UI-07: say why nothing is live instead of "fetching…" forever.
                  <span className="text-muted">
                    record units for linked holdings in the{" "}
                    <Link href={`/snapshots/${p.latestMonth}`} className="text-accent hover:underline">
                      monthly update
                    </Link>{" "}
                    to see live values
                  </span>
                ) : lastAttempt ? (
                  <span className="text-muted">no live prices available yet</span>
                ) : (
                  <span className="text-muted">fetching live prices…</span>
                )}
              </>
            )}
          </span>
        }
        action={
          <>
            {live.linked > 0 && <RefreshPrices profileId={profile.id} lastAttemptAt={lastAttempt} />}
            <LinkButton href={`/snapshots/${currentMonth()}`} variant={isStale ? "primary" : "secondary"}>
              {isStale ? `Update ${monthLabel(currentMonth())}` : "Edit this month"}
              <IconArrowRight />
            </LinkButton>
          </>
        }
      />

      {live.errors.length > 0 && (
        <div className="mb-5 flex items-start gap-2.5 rounded-xl border border-line bg-warn-bg/60 px-4 py-3 text-[13px]" role="status">
          <IconAlert className="text-warn mt-0.5 shrink-0" />
          <div>
            <span className="font-medium">Some prices couldn&apos;t be refreshed.</span>{" "}
            <span className="text-ink-2">{live.errors.map((e) => `${nameById.get(e.holdingId)} — ${e.error}`).join("; ")}</span>
          </div>
        </div>
      )}

      {/* KPI row */}
      <div className="grid gap-4 grid-cols-2 xl:grid-cols-4 mb-5">
        <StatTile
          label="Net worth"
          value={inrCompact(totalNow)}
          hero
          badge={hasLive ? <Badge tone="good">Live</Badge> : undefined}
          spark={hasHistory ? p.series.map((s) => s.value) : undefined}
          sub={
            hasLive ? (
              <>
                <DeltaChip value={live.change} text={`${inrDelta(live.change)} (${pctDelta(live.changePct ?? 0)})`} />
                <span className="text-muted">since {monthLabel(p.latestMonth)} update</span>
              </>
            ) : (
              <span className="text-ink-2 tnum">{inr(p.totalValue)}</span>
            )
          }
        />
        {hasHistory ? (
          <StatTile
            label="Monthly change"
            value={p.monthChange === null ? "—" : inrDelta(p.monthChange)}
            sub={
              <>
                <DeltaChip value={p.monthChangePct} text={p.monthChangePct === null ? "First month" : pctDelta(p.monthChangePct)} />
                {p.prevMonth && (
                  <span className="text-muted">
                    {monthLabel(p.prevMonth)} → {monthLabel(p.latestMonth)}
                  </span>
                )}
              </>
            }
          />
        ) : live.dayChange !== null ? (
          <StatTile
            label="Today"
            value={inrDelta(live.dayChange)}
            sub={
              <>
                <DeltaChip value={live.dayChangePct} text={pctDelta(live.dayChangePct ?? 0)} />
                <span className="text-muted">listed holdings · {pct((live.dayCoveredValue / totalNow) * 100, 0)} of portfolio</span>
              </>
            }
          />
        ) : (
          <StatTile label="Since last update" value={hasLive ? inrDelta(live.change) : "—"} sub={<span className="text-muted">{hasLive ? `vs ${monthLabel(p.latestMonth)} values` : "Link holdings to live prices"}</span>} />
        )}
        <StatTile
          label="Total gain"
          value={inrDelta(totalGainNow)}
          sub={
            <>
              <DeltaChip value={totalGainPctNow} text={totalGainPctNow === null ? "—" : pctDelta(totalGainPctNow)} />
              <span className="text-muted">on {inrCompact(p.totalInvested)} invested</span>
            </>
          }
        />
        <ReturnTile p={p} totalGainPctNow={totalGainPctNow} />
      </div>

      {/* Insights */}
      {insights.length > 0 && (
        <Card title="Insights" subtitle="What the numbers say about this portfolio right now" className="mb-5">
          <InsightList items={insights} />
        </Card>
      )}

      {/* Composition */}
      <div className="grid gap-4 xl:grid-cols-3 mb-5 items-stretch">
        <div className="xl:col-span-2 min-w-0">
          <HoldingsTreemap items={treemapItems} />
        </div>
        <div className="space-y-4 min-w-0">
          <Card
            title="Allocation"
            subtitle="By asset class"
            action={
              <Link href="/settings" className="text-[12.5px] font-medium text-accent hover:underline">
                Set targets
              </Link>
            }
          >
            <AllocationBars rows={allocation} />
          </Card>
          <Card title="Equity mix" subtitle="Index products vs. active funds vs. single stocks">
            <EquityMix segments={equitySegments} total={equityTotal} />
          </Card>
        </div>
      </div>

      {/* Per-holding performance */}
      <div className={`grid gap-4 mb-5 items-start ${todayRows.length > 0 ? "xl:grid-cols-2" : ""}`}>
        <HoldingBars title="Gain since purchase" subtitle="Live value vs. what you paid, per holding." rows={gainRows} amountLabel="Gain" posLabel="Above cost" negLabel="Below cost" />
        {todayRows.length > 0 && (
          <HoldingBars
            title="Today's move"
            subtitle={dayAttr.rows.length > 0 ? `Market movement since ${dateShort(dayAttr.from!)} — new money excluded.` : "Stocks, ETFs and gold with a reported day change."}
            rows={todayRows}
            amountLabel="Today"
            posLabel="Up today"
            negLabel="Down today"
          />
        )}
      </div>

      {/* History (needs two months) */}
      {hasHistory ? (
        <div className="grid gap-4 xl:grid-cols-2 mb-5">
          <NetWorthChart series={p.series} />
          <ContributionChart series={p.series} />
        </div>
      ) : (
        <div className="mb-5 flex items-start gap-2.5 rounded-xl border border-line bg-surface px-4 py-3 text-[13px] text-ink-2">
          <IconInfo className="mt-0.5 shrink-0 text-accent" />
          <span>
            <span className="font-medium text-ink">History charts appear after your second monthly update.</span> Net worth over time, contributions vs. market movement, monthly change and returns all need at least two months —{" "}
            <Link href={`/snapshots/${currentMonth()}`} className="text-accent hover:underline">
              record {monthLabel(currentMonth())}
            </Link>{" "}
            {isStale ? "now" : "again at month end"} to unlock them.
          </span>
        </div>
      )}

      <Card title="Holdings" subtitle={hasLive ? `Grouped by asset class · live column uses fetched prices × your recorded units` : "Grouped by asset class"} padded={false}>
        <div className="relative overflow-x-auto">
          <table className="w-full text-[13px] tnum min-w-[980px]">
            <thead>
              <tr className="border-b border-line">
                <Th>Holding</Th>
                <Th align="right">Invested</Th>
                <Th align="right">{monthLabel(p.latestMonth)}</Th>
                {live.linked > 0 && <Th align="right">Live</Th>}
                <Th align="right">Gain</Th>
                <Th align="right">Return</Th>
                <Th align="right">1 mo</Th>
                <Th align="right">Weight</Th>
              </tr>
            </thead>
            <tbody>
              {groups.map((g) => (
                <GroupRows key={g.assetClass} group={g} live={live.byHolding} linkedIds={linkedIds} showLive={live.linked > 0} totalValue={totalNow} />
              ))}
            </tbody>
            <tfoot>
              <tr className="border-t-2 border-line-strong bg-surface-2 font-semibold">
                <Td>Total portfolio</Td>
                <Td align="right">{inr(p.totalInvested)}</Td>
                <Td align="right">{inr(p.totalValue)}</Td>
                {live.linked > 0 && (
                  <Td align="right">
                    {hasLive ? (
                      <>
                        <div>{inr(live.total)}</div>
                        <div className="text-[12px] font-normal">
                          <Delta value={live.change} text={inrDelta(live.change)} />
                        </div>
                      </>
                    ) : (
                      "—"
                    )}
                  </Td>
                )}
                <Td align="right">
                  <Delta value={totalGainNow} text={inrDelta(totalGainNow)} />
                  {totalGainPctNow !== null && <div className="text-[12px] font-normal text-muted">{pctDelta(totalGainPctNow)}</div>}
                </Td>
                <Td align="right">
                  <ReturnCell xirr={p.portfolioXirr} returnPct={p.portfolioReturnPct} annualized={p.xirrAnnualized} />
                </Td>
                <Td align="right">
                  <Delta value={p.monthChangePct} text={p.monthChangePct === null ? "—" : pctDelta(p.monthChangePct)} />
                </Td>
                <Td align="right">100%</Td>
              </tr>
            </tfoot>
          </table>
        </div>
      </Card>
    </>
  );
}

function InsightList({ items }: { items: Insight[] }) {
  const toneOf = (i: Insight): "good" | "warn" | "neutral" => (i.tone === "good" ? "good" : i.tone === "warn" ? "warn" : "neutral");
  return (
    <ul className="grid lg:grid-cols-2 gap-x-8">
      {items.map((i, idx) => (
        <li key={idx} className="py-3 border-b border-line last:border-0 lg:[&:nth-last-child(2):nth-child(odd)]:border-0">
          <div className="flex items-start gap-3">
            <div className="pt-0.5 w-[76px] shrink-0">
              <Badge tone={toneOf(i)}>{i.category}</Badge>
            </div>
            <p className="text-[13px] leading-relaxed text-ink">{i.text}</p>
          </div>
        </li>
      ))}
    </ul>
  );
}

function GroupRows({
  group,
  live,
  linkedIds,
  showLive,
  totalValue,
}: {
  group: { assetClass: AssetClass; rows: HoldingSummary[]; value: number; liveValue: number; invested: number };
  live: ReturnType<typeof applyLivePrices>["byHolding"];
  linkedIds: Set<number>;
  showLive: boolean;
  totalValue: number;
}) {
  const isCash = group.assetClass === "cash";
  const gGain = group.liveValue - group.invested;
  return (
    <>
      <tr className="bg-surface-2/70 border-b border-line">
        <Td className="py-2">
          <span className="inline-flex items-center gap-2 font-semibold text-[12.5px]">
            <ClassDot assetClass={group.assetClass} size={9} />
            {ASSET_CLASS_LABELS[group.assetClass]}
            <span className="text-muted font-normal">· {group.rows.length}</span>
          </span>
        </Td>
        <Td align="right" className="py-2 text-ink-2">
          {isCash ? "" : inr(group.invested)}
        </Td>
        <Td align="right" className="py-2 font-medium">
          {inr(group.value)}
        </Td>
        {showLive && (
          <Td align="right" className="py-2 font-medium">
            {group.liveValue !== group.value ? inr(group.liveValue) : ""}
          </Td>
        )}
        <Td align="right" className="py-2">
          {isCash ? "" : <Delta value={gGain} text={inrDelta(gGain)} />}
        </Td>
        <Td className="py-2" />
        <Td className="py-2" />
        <Td align="right" className="py-2 text-ink-2">
          {totalValue > 0 ? pct((group.liveValue / totalValue) * 100) : "—"}
        </Td>
      </tr>
      {group.rows.map((h) => {
        const lv = live.get(h.id);
        const gain = lv ? lv.value - h.invested : h.gain;
        const gainPct = h.invested > 0 ? (gain / h.invested) * 100 : null;
        const weight = totalValue > 0 ? ((lv?.value ?? h.value) / totalValue) * 100 : NaN;
        return (
          <tr key={h.id} className="border-b border-line last:border-0 hover:bg-surface-2/50 transition-colors">
            <Td>
              <Link href={`/holdings/${h.id}/edit`} className="font-medium hover:text-accent transition-colors">
                {h.name}
              </Link>
              <div className="text-[12px] text-muted mt-0.5">
                {HOLDING_TYPE_LABELS[h.type]}
                {h.institution ? ` · ${h.institution}` : ""}
                {h.units !== null && h.units > 0 ? ` · ${h.units} units` : ""}
              </div>
            </Td>
            <Td align="right" className="text-ink-2">
              {isCash ? "—" : inr(h.invested)}
            </Td>
            <Td align="right" className={lv ? "text-ink-2" : "font-medium"}>
              {inr(h.value)}
            </Td>
            {showLive && (
              <Td align="right">
                {lv ? (
                  <>
                    <div className="font-medium">{inr(lv.value)}</div>
                    <div className="text-[12px]">
                      <Delta value={lv.change} text={`${inrDelta(lv.change)} (${pctDelta(lv.changePct ?? 0)})`} />
                    </div>
                    <div className="text-[11.5px] text-muted">
                      {inrPrecise(lv.price)}
                      {lv.priceDate ? ` · ${dateShort(lv.priceDate)}` : ""}
                      {lv.stale ? " · last good price" : lv.dayChangePct !== null ? ` · today ${pctDelta(lv.dayChangePct)}` : ""}
                    </div>
                  </>
                ) : linkedIds.has(h.id) ? (
                  <span className="text-[12px] text-muted">{h.units === null ? "no units recorded" : "no price yet"}</span>
                ) : (
                  <span className="text-muted">—</span>
                )}
              </Td>
            )}
            <Td align="right">
              {isCash ? (
                <span className="text-muted">—</span>
              ) : (
                <>
                  <Delta value={gain} text={inrDelta(gain)} />
                  {gainPct !== null && <div className="text-[12px] text-muted">{pctDelta(gainPct)}</div>}
                </>
              )}
            </Td>
            <Td align="right">{isCash ? <span className="text-muted">—</span> : <ReturnCell xirr={h.xirr} returnPct={h.returnPct} annualized={h.annualized} />}</Td>
            <Td align="right">
              <Delta value={h.monthChangePct} text={h.monthChangePct === null ? "—" : pctDelta(h.monthChangePct)} />
            </Td>
            <Td align="right" className="text-ink-2">
              {pct(weight)}
            </Td>
          </tr>
        );
      })}
    </>
  );
}
