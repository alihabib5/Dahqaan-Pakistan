'use client';

import { Button } from '@/components/ui';

/** Shown when a page cannot load, usually because the portal server is not responding. */
export default function ErrorPage({ reset }: { error: Error; reset: () => void }) {
  return (
    <main id="main" className="mx-auto flex min-h-dvh max-w-md flex-col justify-center gap-4 px-5">
      <h1 className="text-[1.75rem] font-semibold">This page could not load</h1>
      <p>The portal server is not responding. Nothing you saved is lost. Try again in a minute.</p>
      <div>
        <Button onClick={reset}>Try again</Button>
      </div>
    </main>
  );
}
