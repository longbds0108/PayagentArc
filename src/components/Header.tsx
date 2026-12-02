import { motion, useScroll, useSpring } from 'framer-motion';
import { Logo } from '@/components/Logo';
import { LinkButton } from '@/components/ui';
import { navigate } from '@/lib/nav';

const links = [
  { href: '/#how-it-works', label: 'How It Works' },
  { href: '/#controls', label: 'Controls' },
  { href: '/#faq', label: 'FAQ' },
];

export function Header() {
  const { scrollYProgress } = useScroll();
  const progress = useSpring(scrollYProgress, { stiffness: 140, damping: 30 });
  return (
    <header className="sticky top-0 z-40 border-b border-line bg-ink/80 backdrop-blur-xl">
      <div className="mx-auto flex h-16 max-w-6xl items-center justify-between gap-3 px-4 sm:px-6">
        <a
          href="/"
          aria-label="Agent Pay home"
          className="min-w-0"
          onClick={(e) => {
            e.preventDefault();
            navigate('/');
          }}
        >
          <Logo />
        </a>
        <nav aria-label="Primary" className="hidden items-center gap-1 md:flex">
          {links.map((l) => (
            <a
              key={l.href}
              href={l.href}
              onClick={(e) => {
                if (window.location.pathname !== '/') {
                  e.preventDefault();
                  navigate('/');
                  requestAnimationFrame(() =>
                    document.getElementById(l.href.split('#')[1] ?? '')?.scrollIntoView(),
                  );
                }
              }}
              className="flex min-h-11 items-center rounded-full px-4 text-sm font-medium text-fg-muted transition-colors hover:text-fg"
            >
              {l.label}
            </a>
          ))}
        </nav>
        <LinkButton href="/app" internal>
          Launch App
        </LinkButton>
      </div>
      <motion.div
        aria-hidden
        className="absolute inset-x-0 bottom-[-1px] h-0.5 origin-left bg-mint"
        style={{ scaleX: progress }}
      />
    </header>
  );
}
