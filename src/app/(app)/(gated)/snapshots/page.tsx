import type { Metadata } from "next";
import Link from "next/link";
import { DangerForm } from "@/components/danger-form";
import { IconAlert, IconArrowRight, IconCalendar } from "@/components/icons";
import { Button, Card, Delta, Empty, PageHeader, Td, Th } from "@/components/ui";
import { createSnapshot, deleteSnapshot } from "@/lib/actions";
import { pageConn } from "@/lib/db";
import { currentMonth, inr, inrDelta, monthLabel, pctDelta } from "@/lib/format";
import { getPortfolio, listHoldings, listSnapshots } from "@/lib/queries";

export const metadata: Metadata = { title: "Monthly updates" };

const ERRORS: Record<string, string> = {
  month: "That isn't a valid month — use the YYYY-MM format, e.g. 2026-09.",
  future: "That month hasn't started yet. You can record the current month or any earlier one.",
};

export default async function SnapshotsPage({ searchParams }: PageProps<"/snapshots">) {
  const conn = await pageConn();
  if (!conn) return null;
  const { err } = await searchParams;
  const snaps = await listSnapshots();
  const holdings = await listHoldings();
  const p = await getPortfolio();
  const byMonth = new Map(p.series.map((s) => [s.month, s]));
  const hasCurrent = snaps.some((s) => s.month === currentMonth());
  const error = typeof err === "string" ? ERRORS[err] : undefined;

  return (
    <>
      <PageHeader
        eyebrow="History"
        title="Monthly updates"
        subtitle="One snapshot per month. Open a month to enter or correct values."
        action={
          <form action={createSnapshot} className="flex items-center gap-2">
            {/* UI-03 / UI-15 / DATA-05: works as a plain text box too, labelled, no future months */}
            <input
              type="month"
              name="month"
              defaultValue={currentMonth()}
              max={currentMonth()}
              required
              pattern="\d{4}-(0[1-9]|1[0-2])"
              placeholder="YYYY-MM"
              title="Month as YYYY-MM"
              aria-label="Month to open"
              className="h-9"
            />
            <Button type="submit" disabled={holdings.length === 0} variant={hasCurrent ? "secondary" : "primary"}>
              Open month <IconArrowRight />
            </Button>
          </form>
        }
      />

      {error && (
        <p role="alert" className="mb-5 flex items-center gap-2 text-[13px] font-medium text-bad bg-bad-bg px-3 py-2 rounded-lg">
          <IconAlert /> {error}
        </p>
      )}

      {holdings.length === 0 ? (
        <Empty icon={<IconCalendar size={22} />} title="Add holdings first" body="Monthly updates record a value for each holding, so create your holdings before entering a month." />
      ) : snaps.length === 0 ? (
        <Empty icon={<IconCalendar size={22} />} title="No months recorded yet" body="Pick a month above and enter the current value of each holding." />
      ) : (
        <Card padded={false}>
          <div className="relative overflow-x-auto">
            <table className="w-full text-[13px] tnum min-w-[640px]">
              <thead>
                <tr className="border-b border-line">
                  <Th>Month</Th>
                  <Th align="right">Invested</Th>
                  <Th align="right">Net worth</Th>
                  <Th align="right">Change</Th>
                  <Th>Note</Th>
                  <Th align="right">
                    <span className="sr-only">Actions</span>
                  </Th>
                </tr>
              </thead>
              <tbody>
                {snaps.map((s, i) => {
                  const t = byMonth.get(s.month);
                  const prev = byMonth.get(snaps[i + 1]?.month ?? "");
                  const change = t && prev ? t.value - prev.value : null;
                  const changePct = change !== null && prev && prev.value > 0 ? (change / prev.value) * 100 : null;
                  return (
                    <tr key={s.id} className="border-b border-line last:border-0 hover:bg-surface-2/50 transition-colors">
                      <Td>
                        <Link href={`/snapshots/${s.month}`} className="font-medium hover:text-accent transition-colors">
                          {monthLabel(s.month)}
                        </Link>
                      </Td>
                      <Td align="right" className="text-ink-2">
                        {t ? inr(t.invested) : "—"}
                      </Td>
                      <Td align="right" className="font-medium">
                        {t ? inr(t.value) : "—"}
                      </Td>
                      <Td align="right">
                        <Delta value={change} text={change === null ? "—" : `${inrDelta(change)} (${pctDelta(changePct ?? 0)})`} />
                      </Td>
                      <Td className="text-ink-2 max-w-[260px] truncate">{s.note ?? ""}</Td>
                      <Td align="right">
                        <div className="flex justify-end items-center gap-1">
                          <Link href={`/snapshots/${s.month}`} className="text-[12.5px] font-medium text-ink-2 hover:text-ink px-2 py-1 rounded-md hover:bg-surface-3">
                            Edit
                          </Link>
                          <DangerForm action={deleteSnapshot.bind(null, conn.profile.id, s.id)} confirmText={`Delete all values recorded for ${monthLabel(s.month)}?`} label="Delete" variant="ghost" />
                        </div>
                      </Td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </Card>
      )}
    </>
  );
}
