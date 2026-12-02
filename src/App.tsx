import { MotionConfig } from 'framer-motion';
import { BuiltWithBadge } from '@/components/BuiltWithBadge';
import { Controls } from '@/components/Controls';
import { Dashboard } from '@/components/Dashboard';
import { Faq } from '@/components/Faq';
import { FinalCta, Footer } from '@/components/FinalCta';
import { Header } from '@/components/Header';
import { Marquee, Overview } from '@/components/Overview';
import { Walkthrough } from '@/components/Walkthrough';
import { Hero } from '@/components/Hero';
import { HowItWorks } from '@/components/HowItWorks';
import { usePathname } from '@/lib/nav';

function Home() {
  return (
    <main>
      <Hero />
      <Marquee />
      <Overview />
      <HowItWorks />
      <Walkthrough />
      <Controls />
      <Faq />
      <FinalCta />
    </main>
  );
}

export default function App() {
  const path = usePathname();
  const isDashboard = path === '/app' || path.startsWith('/app/');
  return (
    <MotionConfig reducedMotion="user">
      <a
        href="#content"
        className="sr-only focus:not-sr-only focus:fixed focus:left-4 focus:top-4 focus:z-50 focus:rounded-full focus:bg-mint focus:px-4 focus:py-2 focus:text-mint-ink"
      >
        Skip to content
      </a>
      <BuiltWithBadge />
      {isDashboard ? (
        <div id="content">
          <Dashboard />
        </div>
      ) : (
        <>
          <Header />
          <div id="content">
            <Home />
          </div>
          <Footer />
        </>
      )}
    </MotionConfig>
  );
}
