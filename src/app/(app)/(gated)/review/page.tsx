import type { Metadata } from "next";
import type { ReactNode } from "react";
import { IconAlert, IconCheck, IconSparkles } from "@/components/icons";
import { GenerateReviewButton } from "@/components/review-client";
import { Badge, Card, Empty, LinkButton, PageHeader } from "@/components/ui";
import { pageConn } from "@/lib/db";
import { currentMonth, inr, monthLabel, pct, timeLabel } from "@/lib/format";
import { ollamaStatus } from "@/lib/ollama";
import { factsToPrompt, latestReviewFor, listReviews, normaliseFacts, type ReviewFacts, type ReviewRow } from "@/lib/review";
import { readSettings } from "@/lib/settings";

export const metadata: Metadata = { title: "Review" };

const escapeRe = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

/** Wraps any figure the model wrote that isn't in its facts, so it can't pass as verified. */
function flag(text: string, flagged: string[], key: string): ReactNode {
  if (flagged.length === 0) return text;
  const re = new RegExp(`(${flagged.map(escapeRe).join("|")})`, "g");
  return text.split(re).map((seg, i) =>
    flagged.includes(seg) ? (
      <mark key={`${key}-${i}`} title="This figure isn't in the facts the model was given" className="bg-warn-bg text-warn rounded px-0.5">
        {seg}
      </mark>
    ) : (
      seg
    ),
  );
}

function inline(text: string, flagged: string[], key: string): ReactNode {
  return text.split(/(\*\*[^*]+\*\*)/g).map((part, i) => {
    const bold = part.startsWith("**") && part.endsWith("**") && part.length > 4;
    const inner = bold ? part.slice(2, -2) : part;
    return bold ? <strong key={`${key}-${i}`}>{flag(inner, flagged, `${key}-${i}`)}</strong> : <span key={`${key}-${i}`}>{flag(inner, flagged, `${key}-${i}`)}</span>;
  });
}

/** A deliberately small Markdown renderer: headings, bullets, bold, paragraphs. Nothing else. */
function ReviewMarkdown({ text, flagged }: { text: string; flagged: string[] }) {
  const blocks: ReactNode[] = [];
  let list: string[] = [];
  let para: string[] = [];
  const flush = () => {
    if (list.length) {
      blocks.push(
        <ul key={`l${blocks.length}`} className="list-disc pl-5 space-y-1.5">
          {list.map((item, i) => (
            <li key={i}>{inline(item, flagged, `li${blocks.length}-${i}`)}</li>
          ))}
        </ul>,
      );
      list = [];
    }
    if (para.length) {
      blocks.push(<p key={`p${blocks.length}`}>{inline(para.join(" "), flagged, `p${blocks.length}`)}</p>);
      para = [];
    }
  };
  for (const raw of text.split("\n")) {
    const line = raw.trim();
    const heading = line.match(/^#{1,6}\s+(.*)$/);
    const bullet = line.match(/^(?:[-*•]|\d+[.)])\s+(.*)$/);
    if (heading) {
      flush();
      blocks.push(
        <h3 key={`h${blocks.length}`} className="label mt-5 first:mt-0 mb-2">
          {heading[1].replace(/\*\*/g, "")}
        </h3>,
      );
    } else if (bullet) {
      if (para.length) flush();
      list.push(bullet[1].replace(/^\[[ x]\]\s*/i, ""));
    } else if (line === "") {
      flush();
    } else {
      if (list.length) flush();
      para.push(line);
    }
  }
  flush();
  return <div className="text-[14px] leading-relaxed space-y-3">{blocks}</div>;
}

function FactsPanel({ facts }: { facts: ReviewFacts }) {
  const { text } = factsToPrompt(facts);
  return (
    <details className="mt-5 group">
      <summary className="cursor-pointer text-[12.5px] font-medium text-ink-2 hover:text-ink">What this review was based on</summary>
      <div className="mt-3 grid gap-2 sm:grid-cols-2 text-[12.5px]">
        <div className="card p-3">
          <div className="label mb-1">Net worth</div>
          <div className="font-semibold text-[15px]">{inr(facts.netWorth)}</div>
          <div className="text-muted">{facts.basis} · {facts.holdingsCount} holdings · {facts.monthsTracked} month{facts.monthsTracked === 1 ? "" : "s"} recorded</div>
        </div>
        <div className="card p-3">
          <div className="label mb-1">Cash</div>
          <div className="font-semibold text-[15px]">{inr(facts.cash.total)}</div>
          <div className="text-muted">
            {facts.cash.runwayMonths === null ? "expenses not set" : `${facts.cash.runwayMonths.toFixed(1)} months of expenses · surplus above buffer ${inr(facts.cash.surplus ?? 0)}`}
          </div>
        </div>
        <div className="card p-3 sm:col-span-2">
          <div className="label mb-1">Mix vs targets</div>
          <ul className="grid gap-1 sm:grid-cols-2">
            {facts.mix.map((m) => (
              <li key={m.assetClass} className="flex justify-between gap-3">
                <span>{m.label}</span>
                <span className="tnum text-ink-2">
                  {pct(m.pct)}
                  {m.target !== null ? ` vs ${pct(m.target, 0)} target` : " · no target"}
                </span>
              </li>
            ))}
          </ul>
        </div>
      </div>
      <pre className="mt-3 text-[11.5px] leading-relaxed whitespace-pre-wrap text-ink-2 bg-surface-3 rounded-lg p-3 overflow-x-auto">{text}</pre>
    </details>
  );
}

function ReviewCard({ r, current }: { r: ReviewRow; current: boolean }) {
  // Older reviews were stored before some facts existed; fill the gaps so they still open.
  const facts = normaliseFacts(JSON.parse(r.facts) as ReviewFacts);
  const actions = JSON.parse(r.actions) as string[];
  const unverified = JSON.parse(r.unverified) as string[];
  return (
    <Card>
      <div className="flex flex-wrap items-start justify-between gap-3 mb-4">
        <div>
          <h2 className="text-[16px] font-semibold tracking-tight">{monthLabel(r.month)} review</h2>
          <p className="text-[12.5px] text-muted mt-0.5">
            Written {timeLabel(r.createdAt)} by {r.model} on this Mac in {Math.round(r.durationMs / 1000)}s
          </p>
        </div>
        <div className="flex gap-2">
          {current && <Badge tone="good">Current month</Badge>}
          {unverified.length === 0 ? <Badge tone="good">All figures verified</Badge> : <Badge tone="warn">{unverified.length} unverified figure{unverified.length === 1 ? "" : "s"}</Badge>}
        </div>
      </div>
      {unverified.length > 0 && (
        <p role="note" className="mb-4 flex items-start gap-2 text-[12.5px] text-warn bg-warn-bg px-3 py-2 rounded-lg">
          <IconAlert size={15} className="mt-0.5 shrink-0" />
          <span>
            The model wrote {unverified.join(", ")} — figures that aren&apos;t in the facts it was given. They&apos;re highlighted below; treat them as the model&apos;s arithmetic, not PeaK&apos;s.
          </span>
        </p>
      )}
      <ReviewMarkdown text={r.output} flagged={unverified} />
      {actions.length > 0 && (
        <div className="mt-5 border-t border-line pt-4">
          <div className="label mb-2">Action checklist</div>
          <ul className="space-y-2">
            {actions.map((a, i) => (
              <li key={i} className="flex items-start gap-2 text-[13.5px]">
                <input type="checkbox" className="mt-1 accent-[var(--accent)]" aria-label={`Done: ${a}`} />
                <span>{flag(a, unverified, `a${i}`)}</span>
              </li>
            ))}
          </ul>
        </div>
      )}
      <FactsPanel facts={facts} />
    </Card>
  );
}

export default async function ReviewPage({ searchParams }: PageProps<"/review">) {
  const conn = await pageConn();
  if (!conn) return null;
  const { db, profile } = conn;
  const { generated } = await searchParams;
  const s = readSettings(db);
  const month = currentMonth();
  const latest = latestReviewFor(db, month);
  const history = listReviews(db).filter((r) => r.id !== latest?.id);
  // Generous: a busy Mac can take a second or two to answer, and a false "not running"
  // would tell the owner their setup is broken when it isn't.
  const status = s.ai ? await ollamaStatus(s.ai.baseUrl, 4000) : null;
  const modelPulled = status?.ok ? status.models.some((m) => m === s.ai!.model || m.split(":")[0] === s.ai!.model) : false;

  return (
    <>
      <PageHeader eyebrow={`${profile.name} · Monthly review`} title="Review" subtitle="A local model reads PeaK's numbers and writes what stands out and what to do about it. Every figure it uses is checked against those numbers." />

      {generated && (
        <p className="mb-5 inline-flex items-center gap-2 text-[13px] font-medium text-good bg-good-bg px-3 py-2 rounded-lg">
          <IconCheck /> Review written.
        </p>
      )}

      {!s.ai ? (
        <Empty
          icon={<IconSparkles size={22} />}
          title="Set up the local model"
          body="PeaK uses Ollama, which runs models entirely on this Mac. Install it, pull a model, then pick the model under Settings → Monthly review."
          action={<LinkButton href="/settings">Open Settings</LinkButton>}
        />
      ) : (
        <>
          <Card className="mb-5">
            <div className="flex flex-wrap items-center justify-between gap-4">
              <div className="text-[13px]">
                {status?.ok ? (
                  modelPulled ? (
                    <span className="inline-flex items-center gap-2 text-good">
                      <IconCheck size={15} /> Ollama is running · model <span className="font-medium">{s.ai.model}</span> is ready
                    </span>
                  ) : (
                    <span className="inline-flex items-center gap-2 text-warn">
                      <IconAlert size={15} /> Ollama is running, but <span className="font-medium">{s.ai.model}</span> isn&apos;t pulled — run <code className="font-mono">ollama pull {s.ai.model}</code>
                    </span>
                  )
                ) : (
                  <span className="inline-flex items-center gap-2 text-bad">
                    <IconAlert size={15} /> {status?.reason ?? "Ollama isn't reachable"} — open the Ollama app or run <code className="font-mono">ollama serve</code>
                  </span>
                )}
              </div>
              <GenerateReviewButton profileId={profile.id} model={s.ai.model} hasReview={latest !== null} />
            </div>
          </Card>

          {latest ? (
            <ReviewCard r={latest} current />
          ) : (
            <Empty icon={<IconSparkles size={22} />} title={`No review for ${monthLabel(month)} yet`} body="Write one whenever you like — the end of the month, after recording your monthly update, is the natural moment. Each review is kept, so you can look back at what you decided and why." />
          )}

          {history.length > 0 && (
            <div className="mt-8">
              <h2 className="label mb-3">Earlier reviews</h2>
              <div className="space-y-4">
                {history.map((r) => (
                  <details key={r.id} className="card">
                    <summary className="cursor-pointer px-5 py-3 text-[13.5px] font-medium flex flex-wrap justify-between gap-2">
                      <span>{monthLabel(r.month)}</span>
                      <span className="text-muted font-normal">{timeLabel(r.createdAt)} · {r.model}</span>
                    </summary>
                    <div className="px-5 pb-5">
                      <ReviewMarkdown text={r.output} flagged={JSON.parse(r.unverified) as string[]} />
                    </div>
                  </details>
                ))}
              </div>
            </div>
          )}
        </>
      )}
    </>
  );
}
