/** Budget arc: an open ring (the spending limit) around a single point (the agent). */
export function LogoMark({ className = 'size-8' }: { className?: string }) {
  return (
    <svg viewBox="0 0 32 32" className={className} aria-hidden>
      <rect width="32" height="32" rx="9" fill="#111C2E" />
      <rect x="0.5" y="0.5" width="31" height="31" rx="8.5" fill="none" stroke="rgb(148 170 205 / 0.28)" />
      <path d="M8.2 21.5A9 9 0 1 1 23.8 21.5" fill="none" stroke="#68E5BF" strokeWidth="3" strokeLinecap="round" />
      <circle cx="16" cy="17" r="2.6" fill="#F2F6FC" />
    </svg>
  );
}

export function Logo({ wordmarkClassName = '' }: { wordmarkClassName?: string }) {
  return (
    <span className="flex items-center gap-2.5">
      <LogoMark />
      <span className={`text-[0.95rem] font-semibold tracking-tight ${wordmarkClassName}`}>
        Agent<span className="text-mint">Pay</span>
      </span>
    </span>
  );
}
