import type { Metadata } from "next";
import Link from "next/link";
import { DangerForm } from "@/components/danger-form";
import { IconBriefcase, IconLink, IconPlus } from "@/components/icons";
import { Badge, Card, ClassDot, Empty, LinkButton, PageHeader, Td, Th } from "@/components/ui";
import { setHoldingActive } from "@/lib/actions";
import { pageConn } from "@/lib/db";
import { ordinal } from "@/lib/format";
import { listHoldings } from "@/lib/queries";
import { ASSET_CLASS_LABELS, HOLDING_TYPE_LABELS, type AssetClass, type HoldingType } from "@/lib/types";

export const metadata: Metadata = { title: "Holdings" };

export default async function HoldingsPage({ searchParams }: PageProps<"/holdings">) {
  const conn = await pageConn();
  if (!conn) return null;
  const { relinked } = await searchParams;
  const all = await listHoldings(true);
  const active = all.filter((h) => h.isActive);
  const archived = all.filter((h) => !h.isActive);
  const linked = active.filter((h) => h.priceSource).length;

  return (
    <>
      <PageHeader
        eyebrow="Accounts & investments"
        title="Holdings"
        subtitle={`${active.length} active · ${linked} linked to live prices${archived.length ? ` · ${archived.length} archived` : ""}`}
        action={
          <LinkButton href="/holdings/new">
            <IconPlus /> Add holding
          </LinkButton>
        }
      />

      {/* DAILY-10: the daily history was priced with the old ticker, so it was cleared. */}
      {relinked && (
        <p className="mb-5 text-[13px] text-ink-2 bg-accent-bg/50 border border-line px-3 py-2 rounded-lg">
          That holding now tracks a different ticker, so its daily price history was cleared — the old prices belonged to the previous instrument. Use{" "}
          <Link href="/settings" className="underline underline-offset-2">
            Rebuild 90-day history
          </Link>{" "}
          in Settings to reconstruct it.
        </p>
      )}

      {all.length === 0 ? (
        <Empty
          icon={<IconBriefcase size={22} />}
          title="No holdings yet"
          body="Add your bank accounts, mutual funds, stocks, bonds, PPF, EPF and NPS. Each one becomes a row in your monthly update."
          action={
            <LinkButton href="/holdings/new">
              <IconPlus /> Add first holding
            </LinkButton>
          }
        />
      ) : (
        <Card padded={false}>
          <HoldingTable rows={active} profileId={conn.profile.id} />
        </Card>
      )}

      {archived.length > 0 && (
        <Card title="Archived" subtitle="Hidden from monthly updates; history is kept." className="mt-5" padded={false}>
          <HoldingTable rows={archived} profileId={conn.profile.id} />
        </Card>
      )}
    </>
  );
}

function HoldingTable({ rows, profileId }: { rows: Awaited<ReturnType<typeof listHoldings>>; profileId: string }) {
  return (
    <div className="relative overflow-x-auto">
      <table className="w-full text-[13px] min-w-[800px]">
        <thead>
          <tr className="border-b border-line">
            <Th>Name</Th>
            <Th>Type</Th>
            <Th>Asset class</Th>
            <Th>Institution</Th>
            <Th>Live price</Th>
            <Th align="right">
              <span className="sr-only">Actions</span>
            </Th>
          </tr>
        </thead>
        <tbody>
          {rows.map((h) => (
            <tr key={h.id} className="border-b border-line last:border-0 hover:bg-surface-2/50 transition-colors">
              <Td>
                <Link href={`/holdings/${h.id}/edit`} className="font-medium hover:text-accent transition-colors">
                  {h.name}
                </Link>
                {(h.notes || h.sipAmount) && (
                  <div className="text-[12px] text-muted mt-0.5">
                    {[h.sipAmount && h.sipDay ? `SIP ₹${h.sipAmount.toLocaleString("en-IN")} on the ${ordinal(h.sipDay)}` : null, h.notes].filter(Boolean).join(" · ")}
                  </div>
                )}
              </Td>
              <Td className="text-ink-2">{HOLDING_TYPE_LABELS[h.type as HoldingType]}</Td>
              <Td>
                <span className="inline-flex items-center gap-2 text-ink-2">
                  <ClassDot assetClass={h.assetClass} />
                  {ASSET_CLASS_LABELS[h.assetClass as AssetClass]}
                </span>
              </Td>
              <Td className="text-ink-2">{h.institution ?? <span className="text-muted">—</span>}</Td>
              <Td>
                {h.priceSource === "gold_spot" ? (
                  <Badge tone="accent">Gold spot</Badge>
                ) : h.priceSource ? (
                  <span className="inline-flex items-center gap-1.5 text-[12px] font-mono text-ink-2">
                    <IconLink className="text-accent" />
                    {h.symbol}
                  </span>
                ) : (
                  <span className="text-muted">—</span>
                )}
              </Td>
              <Td align="right">
                <div className="flex justify-end items-center gap-1">
                  <Link href={`/holdings/${h.id}/edit`} className="text-[12.5px] font-medium text-ink-2 hover:text-ink px-2 py-1 rounded-md hover:bg-surface-3">
                    Edit
                  </Link>
                  <DangerForm
                    action={setHoldingActive.bind(null, profileId, h.id, !h.isActive)}
                    confirmText={h.isActive ? `Archive "${h.name}"? It will be hidden from new monthly updates; its history is kept.` : `Restore "${h.name}"?`}
                    label={h.isActive ? "Archive" : "Restore"}
                    variant="ghost"
                  />
                </div>
              </Td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
