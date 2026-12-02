/** Floating "Built with Arc Studio" badge shown on every page. */
export function BuiltWithBadge() {
  return (
    <a
      href="https://studio.arc.io"
      target="_blank"
      rel="noopener noreferrer"
      className="fixed bottom-4 right-4 z-30 inline-flex min-h-11 items-center gap-2.5 rounded-full border border-white/40 bg-[#a3b4d6] px-4 text-sm font-semibold text-[#1c2740] shadow-[0_8px_30px_-8px_rgb(0_0_0_/_0.6)] transition-[transform,background-color] duration-150 hover:bg-[#b4c3e0] active:scale-[0.98] motion-reduce:transition-none motion-reduce:active:scale-100"
    >
      <svg viewBox="0 0 24 24" aria-hidden className="size-5" fill="none" stroke="currentColor" strokeWidth="2.6" strokeLinecap="round" strokeLinejoin="round">
        <path d="M4 20 11 4h2l7 16" />
        <path d="M9 15h6" />
      </svg>
      Built with Arc Studio
    </a>
  );
}
