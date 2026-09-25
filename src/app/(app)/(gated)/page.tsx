import type { Metadata } from "next";
import Link from "next/link";
import type { Breakdown, MoveRow } from "@/components/charts/move-breakdown";
import { DailyChart } from "@/components/charts/daily-chart";
import { IconAlert, IconArrowRight, IconBriefcase, IconCalendar, IconCheck, IconInfo } from "@/components/icons";
import { StatTile } from "@/components/stat-tile";
import { TodayTiles } from "@/components/today-tiles";
import { CaptureNowButton, TodayBootstrap } from "@/components/today-client";
import { Badge, Card, Delta, DeltaChip, Empty, LinkButton, PageHeader } from "@/components/ui";
import { buildAlerts, nextSipDate, type Alert, type HoldingMove } from "@/lib/alerts";
import { dailyRowCount, hasRowsToday, readAttribution, readBenchmark, readDailySeries, readHoldingPeaks, readStreak, type Attribution } from "@/lib/daily";
import { pageConn } from "@/lib/db";
import { applyLivePrices, dayMoveLabel } from "@/lib/finance";
import { currentMonth, dateShort, inr, inrCompact, inrDelta, monthLabel, pct, pctDelta, timeLabel, todayIst } from "@/lib/format";
import { readMarket } from "@/lib/market";
import { lastFetchedAt, readPriceCache } from "@/lib/prices";
import { getPortfolio, getSettings, listHoldings } from "@/lib/queries";

export const metadata: Metadata = { title: "Today" };

function greeting(): string {
  const h = Number(
    new Date().toLocaleTimeString("en-GB", {
      timeZone: "Asia/Kolkata",
      hour: "2-digit",
      hour12: false,
    }),
  );
  return h < 12 ? "Good morning" : h < 17 ? "Good afternoon" : "Good evening";
}

/** Market movement as a share of the whole portfolio at the start of the window. */
const movePct = (a: Attribution) => (a.startTotal > 0 ? (a.total / a.startTotal) * 100 : 0);
const flowsNote = (a: Attribution) => (Math.abs(a.flows) >= 1 ? ` · ${inrDelta(a.flows)} new money excluded` : "");

/** DAILY-09: how many days a window really covers — the ledger can be younger than the range. */
const spanDays = (a: Attribution) => (a.from && a.to ? Math.round((Date.parse(`${a.to}T00:00:00Z`) - Date.parse(`${a.from}T00:00:00Z`)) / 86400000) : 0);

/** Hours since an ISO timestamp (Infinity when missing). Kept outside render for purity. */
function hoursSince(iso: string | null): number {
  return iso ? (Date.now() - Date.parse(iso)) / 3600000 : Infinity;
}

export default async function TodayPage() {
  const conn = await pageConn();
  if (!conn) return null;
  const { db, profile } = conn;
  const today = todayIst();
  const holdings = await listHoldings();
  const dateLabel = new Date().toLocaleDateString("en-IN", {
    timeZone: "Asia/Kolkata",
    weekday: "long",
    day: "numeric",
    month: "long",
  });

  if (holdings.length === 0) {
    return (
      <>
        <PageHeader eyebrow={profile.name} title={greeting()} subtitle={dateLabel} />
        <Empty
          icon={<IconBriefcase size={22} />}
          title="Start by adding your holdings"
          body="Once your holdings and a first monthly update are in, this page becomes your daily briefing."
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
        <PageHeader eyebrow={profile.name} title={greeting()} subtitle={dateLabel} />
        <Empty
          icon={<IconCalendar size={22} />}
          title="Record your first monthly update"
          body="Daily tracking starts from the units and values in your first snapshot."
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
  const cache = await readPriceCache(db);
  const linkedIds = new Set(holdings.filter((h) => h.priceSource).map((h) => h.id));
  const live = applyLivePrices(p, cache, linkedIds);
  const hasLive = live.covered > 0;
  const fetchedAt = lastFetchedAt(cache);
  const lastAttempt = Array.from(cache.values()).reduce<string | null>((a, c) => (!a || c.fetchedAt > a ? c.fetchedAt : a), null);

  const series = readDailySeries(db);
  const periods = [readAttribution(db, "day", "Today", 0), readAttribution(db, "week", "1W", 7), readAttribution(db, "month", "1M", 30), readAttribution(db, "quarter", "3M", 90)];
  const [day, week, month, quarter] = periods;
  const peaks = readHoldingPeaks(db);
  const market = readMarket(db);
  const bench = Object.fromEntries(
    readBenchmark(
      db,
      series.map((s) => s.date),
    ),
  );
  const { streak, checkedInToday } = readStreak(db);

  // DAILY-01: capture when today has no values yet, or linked prices haven't been tried for 4h.
  // A fund NAV cached without its day move (fetched before funds reported one) hides the fund
  // from Latest move until the next refresh — re-fetch, at most hourly.
  const navWithoutMove = Array.from(cache.values()).some((c) => c.source === "mfapi" && c.price !== null && c.dayChangePct === null && !c.error);
  const needsCapture = !hasRowsToday(db) || (linkedIds.size > 0 && (hoursSince(lastAttempt) > 4 || (navWithoutMove && hoursSince(lastAttempt) > 1)));

  const totalNow = hasLive ? live.total : p.totalValue;
  // Latest move: each priced holding's own last one-day move (NAVs lag stock prices by a day,
  // so fund moves would otherwise vanish from a same-day comparison). The ledger's day-on-day
  // split is the fallback for portfolios without live prices.
  const unpricedShare = totalNow > 0 ? 100 - (live.dayCoveredValue / totalNow) * 100 : 0;
  const todayTile =
    live.dayChange !== null
      ? {
          amount: live.dayChange,
          pct: live.dayChangePct ?? 0,
          label: `${dayMoveLabel(live, today)}${unpricedShare >= 0.5 ? ` · ${pct(unpricedShare, 0)} not priced daily` : ""}`,
        }
      : day.from !== null
        ? {
            amount: day.total,
            pct: movePct(day),
            label: `vs ${dateShort(day.from)} · all holdings${flowsNote(day)}`,
          }
        : null;

  // ---- Tile breakdowns: every holding's share of each tile's number ----
  const nowById = new Map(p.holdings.map((h) => [h.id, live.byHolding.get(h.id)?.value ?? h.value]));
  const gainRows: MoveRow[] = p.holdings.map((h) => {
    const now = nowById.get(h.id)!;
    return {
      id: h.id,
      name: h.name,
      assetClass: h.assetClass,
      start: h.invested,
      end: now,
      change: now - h.invested,
      pct: h.invested > 0 ? ((now - h.invested) / h.invested) * 100 : null,
    };
  });
  const investedNow = p.holdings.reduce((t, h) => t + h.invested, 0);
  const gainNow = totalNow - investedNow;
  const latestRows: MoveRow[] = p.holdings.map((h) => {
    const lv = live.byHolding.get(h.id);
    const lp = cache.get(h.id);
    const now = nowById.get(h.id)!;
    if (!lv || lv.dayChangePct === null)
      return {
        id: h.id,
        name: h.name,
        assetClass: h.assetClass,
        start: null,
        end: now,
        change: 0,
        pct: null,
      };
    const start = lv.value / (1 + lv.dayChangePct / 100);
    const dated = lv.priceDate && lv.priceDate !== today ? dateShort(lv.priceDate) : null;
    return {
      id: h.id,
      name: h.name,
      assetClass: h.assetClass,
      start,
      end: lv.value,
      change: lv.value - start,
      pct: lv.dayChangePct,
      note: lp?.source === "mfapi" ? `NAV ${dated ?? "today"}` : dated ? `Price ${dated}` : undefined,
    };
  });
  const windowRows = (a: Attribution): MoveRow[] => {
    const byId = new Map(a.rows.map((r) => [r.holdingId, r]));
    return p.holdings.map((h) => {
      const r = byId.get(h.id);
      return r
        ? {
            id: h.id,
            name: h.name,
            assetClass: h.assetClass,
            start: r.start,
            end: r.end,
            change: r.change,
            pct: r.changePct,
          }
        : {
            id: h.id,
            name: h.name,
            assetClass: h.assetClass,
            start: null,
            end: nowById.get(h.id)!,
            change: 0,
            pct: null,
          };
    });
  };
  const windowBreakdown = (a: Attribution, key: string, title: string): Breakdown | undefined =>
    a.from && a.to
      ? {
          key,
          title,
          subtitle: "Each holding's market move over the window — SIPs, monthly updates and new holdings are new money, not gains.",
          total: a.total,
          pct: movePct(a),
          range: `${dateShort(a.from)} → ${dateShort(a.to)}`,
          rows: windowRows(a),
          flows: a.flows,
          startLabel: "Start",
          endLabel: "End",
          changeLabel: "Market move",
        }
      : undefined;
  const breakdowns: Record<string, Breakdown | undefined> = {
    networth: {
      key: "networth",
      title: "Net worth · gain by holding",
      subtitle: "What each holding has gained or lost since you bought it (current value − money invested).",
      total: gainNow,
      pct: investedNow > 0 ? (gainNow / investedNow) * 100 : null,
      range: `${inr(investedNow)} invested → ${inr(totalNow)} now`,
      rows: gainRows,
      flows: 0,
      startLabel: "Invested",
      endLabel: "Value now",
      changeLabel: "Gain",
    },
    latest:
      live.dayChange !== null
        ? {
            key: "latest",
            title: "Latest move · by holding",
            subtitle: "Each holding's last one-day price move: stocks vs the previous close, mutual funds latest NAV vs the one before.",
            total: live.dayChange,
            pct: live.dayChangePct,
            range: dayMoveLabel(live, today),
            rows: latestRows,
            flows: 0,
            startLabel: "Before",
            endLabel: "Now",
            changeLabel: "Move",
          }
        : windowBreakdown(day, "latest", "Latest move · by holding"),
    week: windowBreakdown(week, "week", "This week · by holding"),
    month: windowBreakdown(month, "month", "This month · by holding"),
  };

  const seriesHigh = series.reduce<{ total: number; date: string } | null>((acc, s) => (!acc || s.total > acc.total ? { total: s.total, date: s.date } : acc), null);
  const sips = holdings.map((h) => ({
    id: h.id,
    name: h.name,
    sipAmount: h.sipAmount,
    sipDay: h.sipDay,
  }));
  // Alerts use the same latest move as the tile (fund NAVs included); the ledger's last
  // day-on-day split is the fallback. DAILY-08: a long gap is labelled as such, not "today".
  const ledgerGap = day.from ? Math.round((Date.parse(`${today}T00:00:00Z`) - Date.parse(`${day.from}T00:00:00Z`)) / 86400000) : 1;
  const alertMoves: HoldingMove[] =
    live.dayChange !== null
      ? latestRows
          .filter((r) => r.change !== 0)
          .map((r) => {
            const d = live.byHolding.get(r.id)?.priceDate;
            return { holdingId: r.id, name: r.name, change: r.change, changePct: r.pct, when: !d || d === today ? "today" : `on ${dateShort(d)}` };
          })
      : day.rows.map((r) => ({ holdingId: r.holdingId, name: r.name, change: r.change, changePct: r.changePct, when: ledgerGap <= 1 ? "today" : `since ${dateShort(day.from!)}` }));
  const alerts = buildAlerts({
    today,
    latestMonth: p.latestMonth,
    holdings: p.holdings,
    live: hasLive ? live : null,
    moves: alertMoves,
    netWorth: totalNow,
    peaks,
    sips,
    cache,
    seriesHigh,
    latestTotal: series.at(-1)?.total ?? null,
  });

  const upcoming = sips
    .filter((s) => s.sipAmount && s.sipDay)
    .map((s) => ({ ...s, date: nextSipDate(today, s.sipDay!) }))
    .sort((a, b) => a.date.localeCompare(b.date))
    .slice(0, 6);
  const sipMonthTotal = sips.reduce((t, s) => t + (s.sipAmount ?? 0), 0);

  return (
    <>
      <TodayBootstrap profileId={profile.id} needsBackfill={dailyRowCount(db) === 0} needsCapture={needsCapture} checkedIn={checkedInToday} />

      <PageHeader
        eyebrow={`${profile.name} · Today`}
        title={greeting()}
        subtitle={
          <span className="flex flex-wrap items-center gap-x-2 gap-y-1">
            <span>{dateLabel}</span>
            {fetchedAt && (
              <>
                <span className="text-muted">·</span>
                <span className="text-muted">prices {timeLabel(fetchedAt)}</span>
              </>
            )}
            {streak > 0 && (
              <>
                <span className="text-muted">·</span>
                <Badge tone={streak >= 7 ? "good" : "accent"}>{streak}-day streak</Badge>
              </>
            )}
          </span>
        }
        action={
          <>
            <CaptureNowButton profileId={profile.id} />
            <LinkButton href="/overview" variant="secondary">
              Full overview <IconArrowRight />
            </LinkButton>
          </>
        }
      />

      <TodayTiles
        breakdowns={breakdowns}
        tiles={[
          {
            key: "networth",
            tile: (
              <StatTile
                label="Net worth"
                value={inrCompact(totalNow)}
                hero
                badge={hasLive ? <Badge tone="good">Live</Badge> : undefined}
                spark={series.length >= 2 ? series.slice(-30).map((s) => s.total) : undefined}
                sub={<span className="text-ink-2 tnum">{inr(totalNow)}</span>}
              />
            ),
          },
          {
            key: "latest",
            tile: (
              <StatTile
                label="Latest move"
                value={todayTile ? inrDelta(todayTile.amount) : "—"}
                sub={
                  todayTile ? (
                    <>
                      <DeltaChip value={todayTile.amount} text={pctDelta(todayTile.pct)} />
                      <span className="text-muted">{todayTile.label}</span>
                    </>
                  ) : (
                    <span className="text-muted">Capturing today&apos;s values…</span>
                  )
                }
              />
            ),
          },
          {
            key: "week",
            tile: (
              <StatTile
                label="This week"
                value={week.from ? inrDelta(week.total) : "—"}
                sub={
                  week.from ? (
                    <>
                      <DeltaChip value={week.total} text={pctDelta(movePct(week))} />
                      <span className="text-muted">
                        since {dateShort(week.from)}
                        {flowsNote(week)}
                      </span>
                    </>
                  ) : (
                    <span className="text-muted">Needs a week of history</span>
                  )
                }
              />
            ),
          },
          {
            key: "month",
            tile: (
              <StatTile
                label="This month"
                value={month.from ? inrDelta(month.total) : "—"}
                sub={
                  month.from ? (
                    <>
                      <DeltaChip value={month.total} text={pctDelta(movePct(month))} />
                      <span className="text-muted">
                        since {dateShort(month.from)}
                        {/* DAILY-09: label the span actually covered, not a flat "90d". */}
                        {quarter.from && quarter.from !== month.from ? ` · ${spanDays(quarter)}d ${pctDelta(movePct(quarter))}` : ""}
                      </span>
                    </>
                  ) : (
                    <span className="text-muted">Needs a month of history</span>
                  )
                }
              />
            ),
          },
        ]}
      />

      {series.length >= 2 ? (
        <div className="mb-5">
          <DailyChart series={series} bench={bench} />
        </div>
      ) : (
        <div className="mb-5 flex items-start gap-2.5 rounded-xl border border-line bg-surface px-4 py-3 text-[13px] text-ink-2">
          <IconInfo className="mt-0.5 shrink-0 text-accent" />
          <span>Daily history builds automatically from here — the chart appears once there are two days of values.</span>
        </div>
      )}

      <div className="grid gap-4 xl:grid-cols-3 mb-5 items-start">
        <Card title="Needs attention" subtitle={alerts.length ? `${alerts.length} thing${alerts.length > 1 ? "s" : ""} worth a look` : "Nothing urgent"} className="xl:col-span-2">
          {alerts.length === 0 ? (
            <p className="text-[13px] text-ink-2 flex items-center gap-2">
              <IconCheck className="text-good" /> All quiet. Prices are fresh, nothing moved sharply, no SIPs due this week.
            </p>
          ) : (
            <ul className="divide-y divide-line -my-1">
              {alerts.map((a, i) => (
                <AlertRow key={i} a={a} />
              ))}
            </ul>
          )}
        </Card>

        <div className="space-y-4 min-w-0">
          <Card title="Market pulse" subtitle={market[0]?.priceDate ? `As of ${dateShort(market[0].priceDate)}` : "Indices, gold and the rupee"}>
            <ul className="divide-y divide-line -my-1">
              {market.map((mk) => (
                <li key={mk.symbol} className="py-2.5 first:pt-0 last:pb-0 flex items-center justify-between gap-3 text-[13px]">
                  <span className="text-ink-2">{mk.label}</span>
                  <span className="tnum text-right">
                    <span className="font-medium">
                      {mk.price === null
                        ? "—"
                        : mk.kind === "fx"
                          ? mk.price.toFixed(2)
                          : mk.price.toLocaleString("en-IN", {
                              maximumFractionDigits: 0,
                            })}
                    </span>
                    <span className="ml-2 inline-block w-16 text-right">
                      <Delta value={mk.dayChangePct} text={mk.dayChangePct === null ? "—" : pctDelta(mk.dayChangePct)} className="text-[12px]" />
                    </span>
                  </span>
                </li>
              ))}
            </ul>
          </Card>
          <Card title="Up next" subtitle={sipMonthTotal ? `${inrCompact(sipMonthTotal)} of SIPs each month` : "Add SIP details on a holding to see them here"}>
            <ul className="divide-y divide-line -my-1">
              {upcoming.map((s) => (
                <li key={s.id} className="py-2.5 first:pt-0 last:pb-0 flex items-center justify-between gap-3 text-[13px]">
                  <span className="min-w-0">
                    <span className="block font-medium truncate">{s.name}</span>
                    <span className="text-[12px] text-muted">{dateShort(s.date)}</span>
                  </span>
                  <span className="tnum font-medium">{inr(s.sipAmount!)}</span>
                </li>
              ))}
              <li className="py-2.5 first:pt-0 last:pb-0 flex items-center justify-between gap-3 text-[13px]">
                <span className="min-w-0">
                  <span className="block font-medium">Monthly update</span>
                  <span className="text-[12px] text-muted">{p.latestMonth < currentMonth() ? `${monthLabel(currentMonth())} not recorded yet` : `${monthLabel(p.latestMonth)} recorded`}</span>
                </span>
                <Link href={`/snapshots/${currentMonth()}`} className="text-[12.5px] font-medium text-accent hover:underline whitespace-nowrap">
                  {p.latestMonth < currentMonth() ? "Record" : "Edit"}
                </Link>
              </li>
            </ul>
          </Card>
        </div>
      </div>

      {settings.telegram === null && (
        <p className="text-[12.5px] text-muted flex items-center gap-2">
          <IconAlert size={14} /> Want this as a message every evening? Connect Telegram in{" "}
          <Link href="/settings" className="text-accent hover:underline">
            Settings
          </Link>
          .
        </p>
      )}
    </>
  );
}

function AlertRow({ a }: { a: Alert }) {
  const dot = a.tone === "warn" ? "bg-bad" : a.tone === "good" ? "bg-good" : "bg-accent";
  const inner = (
    <div className="flex items-start gap-3">
      <span className={`mt-[7px] w-1.5 h-1.5 rounded-full shrink-0 ${dot}`} aria-hidden />
      <div className="min-w-0">
        <p className="text-[13.5px] font-medium">{a.title}</p>
        <p className="text-[12.5px] text-ink-2 leading-relaxed mt-0.5">{a.body}</p>
      </div>
    </div>
  );
  return (
    <li className="py-3 first:pt-0 last:pb-0">
      {a.href ? (
        <Link href={a.href} className="block hover:opacity-80">
          {inner}
        </Link>
      ) : (
        inner
      )}
    </li>
  );
}
