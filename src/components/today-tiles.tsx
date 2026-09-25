"use client";

import { useState, type ReactNode } from "react";
import { MoveBreakdown, type Breakdown } from "./charts/move-breakdown";

/**
 * The Today page's KPI tiles. Each one is a button: clicking opens "who contributed how
 * much" for that number underneath the row; clicking it again closes it.
 */
export function TodayTiles({ tiles, breakdowns }: { tiles: { key: string; tile: ReactNode }[]; breakdowns: Record<string, Breakdown | undefined> }) {
  const [open, setOpen] = useState<string | null>(null);
  const b = open ? breakdowns[open] : undefined;
  return (
    <div className="mb-5">
      <div className="grid gap-4 grid-cols-2 xl:grid-cols-4">
        {tiles.map(({ key, tile }) => {
          const available = !!breakdowns[key];
          const selected = open === key;
          return (
            <button
              key={key}
              type="button"
              disabled={!available}
              aria-expanded={selected}
              aria-controls="tile-breakdown"
              onClick={() => setOpen(selected ? null : key)}
              className={`text-left min-w-0 flex flex-col rounded-[14px] transition-shadow [&>*]:flex-1 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent ${
                selected ? "ring-2 ring-accent" : available ? "hover:ring-1 hover:ring-line-strong cursor-pointer" : "cursor-default"
              }`}
            >
              {tile}
            </button>
          );
        })}
      </div>
      {b ? (
        <div id="tile-breakdown" className="mt-4 min-w-0">
          <MoveBreakdown key={b.key} b={b} />
        </div>
      ) : (
        <p className="mt-2 text-[12px] text-muted">Click a tile to see what each holding contributed.</p>
      )}
    </div>
  );
}
