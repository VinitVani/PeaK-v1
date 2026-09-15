import { redirect } from "next/navigation";
import type { ReactNode } from "react";
import { Sidebar } from "@/components/sidebar";
import { hasAccount, hasPin, isUnlocked, readSession, requiresPin } from "@/lib/auth";
import { getActiveProfile, listProfiles, toPublicProfile } from "@/lib/profiles";

/**
 * The signed-in shell: account must exist → session must be valid. Unlock checks live in
 * the nested (gated) layout, so the Profiles page stays reachable while a profile is locked.
 */
export default async function AppLayout({ children }: { children: ReactNode }) {
  if (!hasAccount()) redirect("/signup");
  const session = await readSession();
  if (!session) redirect("/login");

  // SEC-01: only id / name / isDemo ever reach client components — never PIN hashes.
  const profiles = listProfiles().map(toPublicProfile);
  const active = await getActiveProfile();
  const canLock = requiresPin(active) && hasPin(active) && (await isUnlocked(active));

  return (
    <div className="min-h-full lg:flex">
      <Sidebar profiles={profiles} activeId={active.id} username={session.username} canLock={canLock} />
      <div className="flex-1 min-w-0">
        <main className="max-w-[1280px] mx-auto px-4 sm:px-6 lg:px-10 py-6 lg:py-9">{children}</main>
      </div>
    </div>
  );
}
