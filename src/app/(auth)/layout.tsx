import type { ReactNode } from "react";
import { IconLock, Logo } from "@/components/icons";

/** Minimal centered shell for sign-in / sign-up — no sidebar, nothing to peek at. */
export default function AuthLayout({ children }: { children: ReactNode }) {
  return (
    <div className="min-h-screen flex flex-col items-center justify-center px-4 pb-10 pt-[max(2.5rem,env(safe-area-inset-top))] bg-side">
      <div className="w-full max-w-sm">
        <div className="flex items-center gap-3 justify-center mb-8 text-side-ink">
          <Logo size={34} />
          <div>
            <div className="font-semibold tracking-tight leading-none text-[17px]">PeaK</div>
            <div className="text-[11px] text-side-ink-2 mt-1 leading-none">Portfolio intelligence</div>
          </div>
        </div>
        <div className="card p-6 sm:p-7">{children}</div>
        <p className="mt-6 text-center text-[12px] text-side-ink-2 flex items-center justify-center gap-1.5">
          <IconLock /> Runs on this machine only. Credentials never leave it.
        </p>
      </div>
    </div>
  );
}
