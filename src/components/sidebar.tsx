"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { lockAction, signOutAction } from "@/lib/actions";
import type { PublicProfile } from "@/lib/profiles";
import { IconBriefcase, IconCalendar, IconDashboard, IconLayers, IconLock, IconSettings, IconSparkles, IconSun, Logo } from "./icons";
import { ProfileSwitcher } from "./profile-switcher";

const LINKS = [
  { href: "/", label: "Today", Icon: IconSun },
  { href: "/overview", label: "Overview", Icon: IconDashboard },
  { href: "/holdings", label: "Holdings", Icon: IconBriefcase },
  { href: "/exposure", label: "Look-through", Icon: IconLayers },
  { href: "/snapshots", label: "Monthly updates", Icon: IconCalendar },
  { href: "/review", label: "Review", Icon: IconSparkles },
  { href: "/settings", label: "Settings", Icon: IconSettings },
] as const;

export function Sidebar({ profiles, activeId, username, canLock }: { profiles: PublicProfile[]; activeId: string; username: string; canLock: boolean }) {
  const path = usePathname();
  const isActive = (href: string) => (href === "/" ? path === "/" : path.startsWith(href));

  const account = (
    <div className="rounded-lg bg-side-2 border border-side-line p-3 text-[12px]">
      <div className="flex items-center gap-2.5">
        <span className="w-7 h-7 rounded-full bg-white/10 text-side-ink text-[12px] font-semibold flex items-center justify-center uppercase" aria-hidden>
          {username.slice(0, 1)}
        </span>
        <div className="min-w-0 flex-1">
          <div className="text-side-ink font-medium truncate">{username}</div>
          <div className="text-side-ink-2 text-[11px]">Signed in</div>
        </div>
      </div>
      <div className="flex gap-1.5 mt-3">
        {canLock && (
          <form action={lockAction} className="flex-1">
            <button type="submit" className="w-full h-8 rounded-md border border-side-line text-side-ink-2 hover:text-side-ink hover:bg-white/10 inline-flex items-center justify-center gap-1.5">
              <IconLock /> Lock
            </button>
          </form>
        )}
        <form action={signOutAction} className="flex-1">
          <button type="submit" className="w-full h-8 rounded-md border border-side-line text-side-ink-2 hover:text-side-ink hover:bg-white/10">
            Sign out
          </button>
        </form>
      </div>
    </div>
  );

  return (
    <>
      {/* Desktop rail */}
      <aside className="hidden lg:flex flex-col w-60 shrink-0 sticky top-0 h-screen bg-side text-side-ink border-r border-side-line">
        <div className="flex items-center gap-3 px-5 h-16">
          <Logo />
          <div>
            <div className="font-semibold tracking-tight leading-none">PeaK</div>
            <div className="text-[11px] text-side-ink-2 mt-1 leading-none">Portfolio intelligence</div>
          </div>
        </div>
        <div className="px-3">
          <ProfileSwitcher profiles={profiles} activeId={activeId} />
        </div>
        <nav className="px-3 mt-4 space-y-0.5" aria-label="Main">
          {LINKS.map(({ href, label, Icon }) => {
            const active = isActive(href);
            return (
              <Link
                key={href}
                href={href}
                aria-current={active ? "page" : undefined}
                className={`relative flex items-center gap-3 px-3 h-10 rounded-lg text-[13.5px] transition-colors ${active ? "bg-white/10 text-side-ink font-medium" : "text-side-ink-2 hover:text-side-ink hover:bg-white/5"}`}
              >
                {active && <span className="absolute left-0 top-2.5 bottom-2.5 w-0.5 rounded-full bg-accent" aria-hidden />}
                <Icon className={active ? "text-accent" : ""} />
                {label}
              </Link>
            );
          })}
        </nav>
        <div className="mt-auto p-4">{account}</div>
      </aside>

      {/* Mobile top bar — UI-12: clears the iOS status bar in home-screen mode */}
      <header className="lg:hidden sticky top-0 z-20 bg-side text-side-ink border-b border-side-line pt-[env(safe-area-inset-top)]">
        <div className="flex items-center gap-3 px-4 h-14">
          <Logo size={24} />
          <span className="font-semibold tracking-tight">PeaK</span>
          <div className="ml-auto w-44">
            <ProfileSwitcher profiles={profiles} activeId={activeId} compact />
          </div>
        </div>
        <nav className="flex gap-1 px-2 pb-2 overflow-x-auto items-center" aria-label="Main">
          {LINKS.map(({ href, label }) => (
            <Link
              key={href}
              href={href}
              aria-current={isActive(href) ? "page" : undefined}
              className={`px-3 py-1.5 rounded-md text-[13px] whitespace-nowrap ${isActive(href) ? "bg-white/10 text-side-ink font-medium" : "text-side-ink-2"}`}
            >
              {label}
            </Link>
          ))}
          <span className="ml-auto flex items-center">
            {/* UI-16: Lock is available on phones too */}
            {canLock && (
              <form action={lockAction}>
                <button type="submit" className="px-3 py-1.5 rounded-md text-[13px] whitespace-nowrap text-side-ink-2 inline-flex items-center gap-1">
                  <IconLock /> Lock
                </button>
              </form>
            )}
            <form action={signOutAction}>
              <button type="submit" className="px-3 py-1.5 rounded-md text-[13px] whitespace-nowrap text-side-ink-2">
                Sign out
              </button>
            </form>
          </span>
        </nav>
      </header>
    </>
  );
}
