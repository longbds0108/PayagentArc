import { motion, useMotionValue, useReducedMotion, useSpring, useTransform } from 'framer-motion';
import type { CSSProperties, HTMLAttributes, PointerEvent, ReactNode } from 'react';

/** Fade and rise when scrolled into view. */
export function Reveal({
  children,
  delay = 0,
  className,
  y = 22,
}: {
  children: ReactNode;
  delay?: number;
  className?: string;
  y?: number;
}) {
  return (
    <motion.div
      className={className}
      initial={{ opacity: 0, y }}
      whileInView={{ opacity: 1, y: 0 }}
      viewport={{ once: true, margin: '0px 0px -80px 0px' }}
      transition={{ duration: 0.6, delay, ease: [0.22, 1, 0.36, 1] }}
    >
      {children}
    </motion.div>
  );
}

/** Div that lights up under the cursor. Pure CSS variables, no re-render. */
export function Spot({ className, children, ...rest }: HTMLAttributes<HTMLDivElement>) {
  const onMove = (e: PointerEvent<HTMLDivElement>) => {
    const r = e.currentTarget.getBoundingClientRect();
    e.currentTarget.style.setProperty('--mx', `${e.clientX - r.left}px`);
    e.currentTarget.style.setProperty('--my', `${e.clientY - r.top}px`);
  };
  return (
    <div className={`spot ${className ?? ''}`} onPointerMove={onMove} {...rest}>
      {children}
    </div>
  );
}

/** Gentle 3D tilt that follows the pointer. Off for touch and reduced motion. */
export function Tilt({ children, className }: { children: ReactNode; className?: string }) {
  const reduce = useReducedMotion();
  const px = useMotionValue(0);
  const py = useMotionValue(0);
  const sx = useSpring(px, { stiffness: 120, damping: 18 });
  const sy = useSpring(py, { stiffness: 120, damping: 18 });
  const rotateY = useTransform(sx, [-0.5, 0.5], [-5, 5]);
  const rotateX = useTransform(sy, [-0.5, 0.5], [4, -4]);

  if (reduce) return <div className={className}>{children}</div>;

  const onMove = (e: PointerEvent<HTMLDivElement>) => {
    if (e.pointerType !== 'mouse') return;
    const r = e.currentTarget.getBoundingClientRect();
    px.set((e.clientX - r.left) / r.width - 0.5);
    py.set((e.clientY - r.top) / r.height - 0.5);
  };
  const reset = () => {
    px.set(0);
    py.set(0);
  };

  return (
    <div className={className} style={{ perspective: 1200 }} onPointerMove={onMove} onPointerLeave={reset}>
      <motion.div style={{ rotateX, rotateY, transformStyle: 'preserve-3d' }}>{children}</motion.div>
    </div>
  );
}

/** A flat USDC-style coin. Decorative only. */
export function Coin({ className, style }: { className?: string; style?: CSSProperties }) {
  return (
    <svg viewBox="0 0 48 48" className={className} style={style} aria-hidden>
      <defs>
        <linearGradient id="coin-g" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" stopColor="#8af2d2" />
          <stop offset="1" stopColor="#2fb28e" />
        </linearGradient>
      </defs>
      <circle cx="24" cy="24" r="22" fill="url(#coin-g)" />
      <circle cx="24" cy="24" r="17" fill="none" stroke="#05261d" strokeOpacity="0.35" strokeWidth="1.5" />
      <path
        d="M24 13v22M29 19.2c-.8-1.7-2.7-2.7-5-2.7-2.9 0-4.9 1.3-4.9 3.4 0 4.8 10.2 2.4 10.2 7.4 0 2.2-2.2 3.6-5.2 3.6-2.5 0-4.5-1-5.4-2.9"
        fill="none"
        stroke="#05261d"
        strokeWidth="2.6"
        strokeLinecap="round"
      />
    </svg>
  );
}

/** Concentric rings with orbiting dots around a centre. The product's signature image. */
export function AgentOrb({ children, className }: { children?: ReactNode; className?: string }) {
  return (
    <div className={`relative grid aspect-square place-items-center ${className ?? ''}`}>
      <div aria-hidden className="absolute inset-0 rounded-full bg-[radial-gradient(circle,rgb(104_229_191_/_0.22),transparent_65%)] blur-xl" />
      {[0, 1, 2].map((i) => (
        <span
          key={i}
          aria-hidden
          className="animate-ring-out absolute inset-[8%] rounded-full border border-mint/40"
          style={{ animationDelay: `${i * 1.6}s` }}
        />
      ))}
      <div aria-hidden className="absolute inset-[10%] rounded-full border border-dashed border-line-strong" />
      <div aria-hidden className="animate-orbit absolute inset-[10%]">
        <span className="absolute -top-1.5 left-1/2 size-3 -translate-x-1/2 rounded-full bg-mint shadow-[0_0_14px_3px_rgb(104_229_191_/_0.7)]" />
      </div>
      <div aria-hidden className="absolute inset-[26%] rounded-full border border-line-strong" />
      <div aria-hidden className="animate-orbit-rev absolute inset-[26%]">
        <span className="absolute -bottom-1 left-1/2 size-2.5 -translate-x-1/2 rounded-full bg-amber shadow-[0_0_12px_2px_rgb(246_198_106_/_0.6)]" />
      </div>
      <div className="relative z-10">{children}</div>
    </div>
  );
}
