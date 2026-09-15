import type { ReactNode } from "react";
import { PinGate } from "@/components/pin-gate";
import { hasPin, isUnlocked } from "@/lib/auth";
import { getActiveProfile } from "@/lib/profiles";

/**
 * Every page that shows portfolio data. A locked profile gets the PIN screen instead;
 * the pages themselves render nothing in that case (they call pageConn()).
 */
export default async function GatedLayout({ children }: { children: ReactNode }) {
  const active = await getActiveProfile();
  if (await isUnlocked(active)) return <>{children}</>;
  // UI-08: keyed by profile, so an error from one profile's PIN screen doesn't carry over.
  return <PinGate key={active.id} profileName={active.name} mode={hasPin(active) ? "unlock" : "setup"} />;
}
