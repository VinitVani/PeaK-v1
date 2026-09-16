import type { AttrRow, PricePeak } from "./daily";
import type { HoldingSummary, LiveView } from "./finance";
import { addDaysIso, currentMonth, dateShort, inr, inrCompact, inrDelta, inrPrecise, monthLabel, ordinal, pct, pctDelta } from "./format";
import type { LivePrice } from "./types";

export type Alert = { tone: "warn" | "good" | "neutral"; title: string; body: string; href?: string };

export type SipRow = { id: number; name: string; sipAmount: number | null; sipDay: number | null };

export type AlertInputs = {
  today: string; // YYYY-MM-DD IST
  latestMonth: string | null;
  holdings: HoldingSummary[];
  live: LiveView | null;
  moves: AttrRow[]; // market moves per holding, measured over the window below
  movesFrom: string | null; // DAILY-08: the day those moves are measured from
  peaks: Map<number, PricePeak>;
  sips: SipRow[];
  cache: Map<number, LivePrice>;
  seriesHigh: { total: number; date: string } | null;
  latestTotal: number | null;
};

const daysBetween = (a: string, b: string) => Math.round((Date.parse(`${b}T00:00:00Z`) - Date.parse(`${a}T00:00:00Z`)) / 86400000);

export function nextSipDate(today: string, day: number): string {
  const [y, m, d] = today.split("-").map(Number);
  const inThisMonth = new Date(Date.UTC(y, m - 1, Math.min(day, 28)));
  const next = day >= d ? inThisMonth : new Date(Date.UTC(y, m, Math.min(day, 28)));
  return next.toISOString().slice(0, 10);
}

/** Things worth a glance today, most urgent first. */
export function buildAlerts(i: AlertInputs): Alert[] {
  const warn: Alert[] = [];
  const good: Alert[] = [];
  const neutral: Alert[] = [];
  const dayOfMonth = Number(i.today.slice(8, 10));
  const thisMonth = currentMonth();

  // Monthly update cadence.
  if (i.latestMonth && i.latestMonth < thisMonth) {
    const prevMonth = addDaysIso(`${thisMonth}-01`, -1).slice(0, 7);
    if (i.latestMonth < prevMonth) {
      warn.push({ tone: "warn", title: `Monthly update overdue`, body: `Last recorded ${monthLabel(i.latestMonth)}. Record ${monthLabel(prevMonth)} so history and XIRR stay accurate.`, href: `/snapshots/${prevMonth}` });
    } else if (dayOfMonth >= 25) {
      neutral.push({ tone: "neutral", title: `Month-end update coming up`, body: `Record ${monthLabel(thisMonth)} in the last days of the month — live prices will prefill most values.`, href: `/snapshots/${thisMonth}` });
    }
  }

  // Stale prices (DAILY-04: judged by the last *successful* refresh).
  if (i.cache.size > 0) {
    let newest: string | null = null;
    for (const p of i.cache.values()) if (p.successAt && (!newest || p.successAt > newest)) newest = p.successAt;
    const failing = Array.from(i.cache.values()).filter((p) => p.error).length;
    if (!newest) {
      warn.push({ tone: "warn", title: "Prices couldn't be fetched", body: `None of your linked holdings has a live price yet. Check the tickers on the Holdings page or refresh again.` });
    } else {
      const ageH = (Date.now() - new Date(newest).getTime()) / 3600000;
      if (ageH > 36) {
        const days = Math.max(1, Math.round(ageH / 24)); // FMT-04
        warn.push({ tone: "warn", title: "Prices are stale", body: `The last successful refresh was ${days} day${days === 1 ? "" : "s"} ago. Refresh to bring today's values up to date.` });
      } else if (failing > 0) {
        warn.push({ tone: "warn", title: `${failing} price${failing === 1 ? "" : "s"} failed to refresh`, body: `Those holdings are showing their last good price. See the Overview for details.`, href: "/overview" });
      }
    }
  }

  // SIPs in the next 7 days.
  const due = i.sips
    .filter((s) => s.sipAmount && s.sipDay)
    .map((s) => ({ ...s, date: nextSipDate(i.today, s.sipDay!) }))
    .map((s) => ({ ...s, inDays: daysBetween(i.today, s.date) }))
    .filter((s) => s.inDays >= 0 && s.inDays <= 7)
    .sort((a, b) => a.inDays - b.inDays);
  if (due.length > 0) {
    const total = due.reduce((s, x) => s + (x.sipAmount ?? 0), 0);
    neutral.push({
      tone: "neutral",
      title:
        due.length === 1
          ? `SIP ${inr(due[0].sipAmount!)} → ${due[0].name} ${due[0].inDays === 0 ? "today" : due[0].inDays === 1 ? "tomorrow" : `in ${due[0].inDays} days`}`
          : `${due.length} SIPs (${inrCompact(total)}) in the next week`,
      body: due.map((s) => `${s.name} ${inr(s.sipAmount!)} on the ${ordinal(s.sipDay!)}`).join(" · ") + ". Keep the bank balance ready.", // FMT-03
      href: "/holdings",
    });
  }

  // Big single-day moves (market movement only — new money never counts).
  const big = i.moves.filter((m) => m.changePct !== null && Math.abs(m.changePct) >= 2.5).sort((a, b) => Math.abs(b.changePct!) - Math.abs(a.changePct!));
  // DAILY-08: after the machine has been off for a while the last two ledger days can be
  // weeks apart — say which stretch the move covers instead of calling it "today".
  const moveGap = i.movesFrom ? daysBetween(i.movesFrom, i.today) : 1;
  const when = moveGap <= 1 ? "today" : `since ${dateShort(i.movesFrom!)}`;
  for (const m of big.slice(0, 3)) {
    const up = m.change > 0;
    (up ? good : warn).push({
      tone: up ? "good" : "warn",
      title: `${m.name} ${up ? "jumped" : "fell"} ${pct(Math.abs(m.changePct!))} ${when}`,
      body: `${inrDelta(m.change)} ${moveGap <= 1 ? "on the day" : `over ${moveGap} days`}. ${
        up ? "Nice — but a short stretch is noise; check the reason before acting." : "Worth a look at why; drops in a fund are usually market-wide."
      }`,
    });
  }

  // Drawdowns from the 90-day peak price (CALC-03).
  const byId = new Map(i.holdings.map((h) => [h.id, h]));
  for (const [id, p] of i.peaks) {
    if (p.peakPrice <= 0) continue;
    const dd = (p.latestPrice - p.peakPrice) / p.peakPrice;
    const h = byId.get(id);
    if (h && dd <= -0.1) {
      warn.push({
        tone: "warn",
        title: `${h.name} is ${pct(Math.abs(dd) * 100, 0)} below its 90-day high`,
        body: `Price peaked at ${inrPrecise(p.peakPrice)} on ${dateShort(p.peakDate)}; now ${inrPrecise(p.latestPrice)}. If the thesis hasn't changed, drawdowns are when SIPs buy cheaper.`, // FMT-07
      });
    }
  }

  // Net-worth high.
  if (i.seriesHigh && i.latestTotal !== null && i.latestTotal >= i.seriesHigh.total && i.seriesHigh.date === i.today) {
    good.push({ tone: "good", title: "New 90-day high for your net worth", body: `${inr(i.latestTotal)} today — the highest in the last three months.` });
  }

  // Deep losses vs cost (live).
  for (const h of i.holdings) {
    if (h.assetClass === "cash" || h.invested <= 0) continue;
    const now = i.live?.byHolding.get(h.id)?.value ?? h.value;
    const g = (now - h.invested) / h.invested;
    if (g <= -0.2) {
      neutral.push({ tone: "neutral", title: `${h.name} is ${pctDelta(g * 100)} vs cost`, body: `${inrDelta(now - h.invested)}. Decide deliberately: average down, hold, or harvest the loss against gains elsewhere.`, href: `/holdings/${h.id}/edit` });
    }
  }

  return [...warn, ...good, ...neutral].slice(0, 8);
}
