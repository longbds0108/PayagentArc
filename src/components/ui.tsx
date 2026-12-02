import clsx from 'clsx';
import { Ban, Check, Clock, Snowflake } from 'lucide-react';
import type { AnchorHTMLAttributes, ButtonHTMLAttributes, ReactNode } from 'react';
import { navigate } from '@/lib/nav';

type Variant = 'primary' | 'secondary' | 'ghost' | 'danger';
type Size = 'md' | 'lg';

const base =
  'inline-flex min-h-11 items-center justify-center gap-2 rounded-full font-semibold whitespace-nowrap transition-[background-color,border-color,transform,color] duration-150 active:scale-[0.98] disabled:cursor-not-allowed disabled:opacity-50 motion-reduce:transition-none motion-reduce:active:scale-100';

const variants: Record<Variant, string> = {
  primary: 'bg-mint text-mint-ink hover:bg-[#82efcd]',
  secondary: 'border border-line-strong bg-white/[0.03] text-fg hover:border-fg-dim hover:bg-white/[0.07]',
  ghost: 'text-fg-muted hover:text-fg',
  danger: 'border border-danger/40 bg-danger/10 text-danger hover:bg-danger/20',
};

const sizes: Record<Size, string> = {
  md: 'px-4 text-sm',
  lg: 'min-h-12 px-6 text-[0.95rem]',
};

export const buttonClass = (variant: Variant = 'primary', size: Size = 'md', extra?: string) =>
  clsx(base, variants[variant], sizes[size], extra);

interface ButtonProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: Variant;
  size?: Size;
}

export function Button({ variant = 'primary', size = 'md', className, type = 'button', ...rest }: ButtonProps) {
  return <button type={type} className={buttonClass(variant, size, className)} {...rest} />;
}

interface LinkButtonProps extends AnchorHTMLAttributes<HTMLAnchorElement> {
  variant?: Variant;
  size?: Size;
  /** Navigate inside the app without a full reload. */
  internal?: boolean;
}

export function LinkButton({ variant = 'primary', size = 'md', internal, className, onClick, href, ...rest }: LinkButtonProps) {
  return (
    <a
      href={href}
      className={buttonClass(variant, size, className)}
      onClick={(e) => {
        onClick?.(e);
        if (internal && href && !e.defaultPrevented && !e.metaKey && !e.ctrlKey && e.button === 0) {
          e.preventDefault();
          navigate(href);
        }
      }}
      {...rest}
    />
  );
}

export type BadgeKind = 'paid' | 'pending' | 'rejected' | 'frozen' | 'neutral';

const badgeStyle: Record<BadgeKind, string> = {
  paid: 'border-mint/30 bg-mint/10 text-mint',
  pending: 'border-amber/35 bg-amber/10 text-amber',
  rejected: 'border-danger/35 bg-danger/10 text-danger',
  frozen: 'border-danger/40 bg-danger/10 text-danger',
  neutral: 'border-line-strong bg-white/[0.04] text-fg-muted',
};

const badgeIcon: Record<BadgeKind, ReactNode> = {
  paid: <Check aria-hidden className="size-3.5" strokeWidth={2.6} />,
  pending: <Clock aria-hidden className="size-3.5" strokeWidth={2.4} />,
  rejected: <Ban aria-hidden className="size-3.5" strokeWidth={2.4} />,
  frozen: <Snowflake aria-hidden className="size-3.5" strokeWidth={2.4} />,
  neutral: <Clock aria-hidden className="size-3.5" strokeWidth={2.4} />,
};

export function StatusBadge({ kind, children, className }: { kind: BadgeKind; children: ReactNode; className?: string }) {
  return (
    <span
      className={clsx(
        'inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-xs font-semibold leading-none',
        badgeStyle[kind],
        className,
      )}
    >
      {badgeIcon[kind]}
      {children}
    </span>
  );
}

export function SectionHeading({
  eyebrow,
  title,
  lede,
  id,
}: {
  eyebrow: string;
  title: string;
  lede?: string;
  id?: string;
}) {
  return (
    <div className="max-w-2xl">
      <p className="eyebrow">{eyebrow}</p>
      <h2 id={id} className="mt-3 text-[2rem] font-semibold leading-[1.08] sm:text-4xl">
        {title}
      </h2>
      {lede ? <p className="mt-4 max-w-[60ch] text-base leading-relaxed text-fg-muted">{lede}</p> : null}
    </div>
  );
}
