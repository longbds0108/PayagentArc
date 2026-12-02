import { CircleDashed } from 'lucide-react';
import { lazy, Suspense } from 'react';

// The wallet app pulls in the wallet libraries, so it loads only when someone opens /app.
const AppRoot = lazy(() => import('@/app/AppRoot'));

export function Dashboard() {
  return (
    <Suspense
      fallback={
        <div role="status" className="grid min-h-dvh place-items-center text-fg-muted">
          <span className="flex items-center gap-3">
            <CircleDashed aria-hidden className="size-5 animate-spin motion-reduce:animate-none" />
            Loading Agent Pay…
          </span>
        </div>
      }
    >
      <AppRoot />
    </Suspense>
  );
}
