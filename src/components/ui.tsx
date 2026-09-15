import Link from "next/link";
import type { ReactNode } from "react";

export function Card({
  title,
  subtitle,
  action,
  children,
  className = "",
  padded = true,
}: {
  title?: string;
  subtitle?: string;
  action?: ReactNode;
  children: ReactNode;
  className?: string;
  padded?: boolean;
}) {
  return (
    <section className={`card ${padded ? "p-5 sm:p-6" : ""} ${className}`}>
      {(title || action) && (
        <header className={`flex items-start justify-between gap-4 ${padded ? "mb-5" : "px-5 sm:px-6 pt-5 pb-4 border-b border-line"}`}>
          <div className="min-w-0">
            {title && <h2 className="text-[15px] font-semibold tracking-tight">{title}</h2>}
            {subtitle && <p className="text-[13px] text-ink-2 mt-0.5">{subtitle}</p>}
          </div>
          {action && <div className="shrink-0">{action}</div>}
        </header>
      )}
      {children}
    </section>
  );
}

export function PageHeader({
  eyebrow,
  title,
  subtitle,
  action,
}: {
  eyebrow?: string;
  title: string;
  subtitle?: ReactNode;
  action?: ReactNode;
}) {
  return (
    <div className="flex flex-wrap items-end justify-between gap-4 mb-7">
      <div className="min-w-0">
        {eyebrow && <div className="label mb-2">{eyebrow}</div>}
        <h1 className="text-[26px] leading-tight font-semibold tracking-tight">{title}</h1>
        {subtitle && <div className="text-[13.5px] text-ink-2 mt-1.5">{subtitle}</div>}
      </div>
      {action && <div className="flex flex-wrap items-center gap-2">{action}</div>}
    </div>
  );
}

const btnBase =
  "inline-flex items-center justify-center gap-2 rounded-lg text-[13.5px] font-medium px-3.5 h-9 whitespace-nowrap transition-all disabled:opacity-50 disabled:pointer-events-none active:scale-[0.99]";
const btnStyles = {
  primary: "bg-ink text-page hover:opacity-90 shadow-sm",
  accent: "bg-accent text-white hover:brightness-110 shadow-sm",
  secondary: "bg-surface border border-line-strong text-ink hover:bg-surface-2 shadow-sm",
  danger: "bg-surface border border-line-strong text-bad hover:bg-bad-bg",
  ghost: "text-ink-2 hover:text-ink hover:bg-surface-3",
} as const;

export function Button({
  variant = "primary",
  className = "",
  ...props
}: React.ButtonHTMLAttributes<HTMLButtonElement> & { variant?: keyof typeof btnStyles }) {
  return <button className={`${btnBase} ${btnStyles[variant]} ${className}`} {...props} />;
}

export function LinkButton({
  href,
  variant = "primary",
  className = "",
  children,
}: {
  href: string;
  variant?: keyof typeof btnStyles;
  className?: string;
  children: ReactNode;
}) {
  return (
    <Link href={href} className={`${btnBase} ${btnStyles[variant]} ${className}`}>
      {children}
    </Link>
  );
}

export function Field({
  label,
  hint,
  children,
  className = "",
}: {
  label: string;
  hint?: string;
  children: ReactNode;
  className?: string;
}) {
  return (
    <label className={`flex flex-col gap-1.5 text-[13px] ${className}`}>
      <span className="font-medium text-ink">{label}</span>
      {children}
      {hint && <span className="text-[12px] text-muted leading-snug">{hint}</span>}
    </label>
  );
}

export function FormSection({ title, description, children }: { title: string; description?: string; children: ReactNode }) {
  return (
    <div className="grid gap-4 lg:grid-cols-[220px_1fr] py-6 border-b border-line last:border-0">
      <div>
        <h3 className="text-[14px] font-semibold">{title}</h3>
        {description && <p className="text-[12.5px] text-ink-2 mt-1 leading-relaxed">{description}</p>}
      </div>
      <div className="space-y-4 max-w-xl">{children}</div>
    </div>
  );
}

export function Empty({ icon, title, body, action }: { icon?: ReactNode; title: string; body: string; action?: ReactNode }) {
  return (
    <div className="card text-center py-16 px-6">
      {icon && <div className="mx-auto w-11 h-11 rounded-xl bg-accent-bg text-accent flex items-center justify-center mb-4">{icon}</div>}
      <p className="font-semibold tracking-tight">{title}</p>
      <p className="text-[13.5px] text-ink-2 mt-1.5 max-w-md mx-auto leading-relaxed">{body}</p>
      {action && <div className="mt-5 flex justify-center">{action}</div>}
    </div>
  );
}

/** Signed value colored by polarity, with a glyph so color is never the only cue. */
export function Delta({ value, text, className = "" }: { value: number | null; text: string; className?: string }) {
  if (value === null) return <span className={`text-muted ${className}`}>—</span>;
  // FMT-02: a value that displays as zero ("₹0", "0.0%") is neutral, whatever its tiny sign.
  const sign = /[1-9]/.test(text) ? Math.sign(value) : 0;
  const tone = sign > 0 ? "text-good" : sign < 0 ? "text-bad" : "text-ink-2";
  const glyph = sign > 0 ? "▲" : sign < 0 ? "▼" : "";
  return (
    <span className={`${tone} ${className}`}>
      {glyph && <span className="text-[0.65em] mr-0.5 align-[2px]">{glyph}</span>}
      {text}
    </span>
  );
}

/** Pill-style delta for KPI tiles. */
export function DeltaChip({ value, text }: { value: number | null; text: string }) {
  if (value === null) return <span className="text-[12.5px] text-muted">{text}</span>;
  const sign = /[1-9]/.test(text) ? Math.sign(value) : 0; // FMT-02
  const cls = sign > 0 ? "bg-good-bg text-good" : sign < 0 ? "bg-bad-bg text-bad" : "bg-surface-3 text-ink-2";
  const glyph = sign > 0 ? "▲" : sign < 0 ? "▼" : "•";
  return (
    <span className={`inline-flex items-center gap-1 rounded-md px-1.5 py-0.5 text-[12px] font-medium tnum ${cls}`}>
      <span className="text-[9px]">{glyph}</span>
      {text}
    </span>
  );
}

export function Badge({ tone = "neutral", children }: { tone?: "neutral" | "good" | "bad" | "warn" | "accent"; children: ReactNode }) {
  const cls = {
    neutral: "bg-surface-3 text-ink-2",
    good: "bg-good-bg text-good",
    bad: "bg-bad-bg text-bad",
    warn: "bg-warn-bg text-warn",
    accent: "bg-accent-bg text-accent",
  }[tone];
  return <span className={`inline-flex items-center rounded-md px-1.5 py-0.5 text-[11px] font-semibold tracking-wide uppercase ${cls}`}>{children}</span>;
}

export function ClassDot({ assetClass, size = 8 }: { assetClass: string; size?: number }) {
  return (
    <span
      aria-hidden
      className="inline-block rounded-full shrink-0"
      style={{ width: size, height: size, background: `var(--c-${assetClass})` }}
    />
  );
}

/** Table header cell in the micro-label style. */
export function Th({ children, align = "left", className = "" }: { children?: ReactNode; align?: "left" | "right"; className?: string }) {
  return <th className={`label py-2.5 px-3 first:pl-5 last:pr-5 sm:first:pl-6 sm:last:pr-6 ${align === "right" ? "text-right" : "text-left"} ${className}`}>{children}</th>;
}

export function Td({ children, align = "left", className = "" }: { children?: ReactNode; align?: "left" | "right"; className?: string }) {
  return <td className={`py-3 px-3 first:pl-5 last:pr-5 sm:first:pl-6 sm:last:pr-6 align-middle ${align === "right" ? "text-right" : "text-left"} ${className}`}>{children}</td>;
}
