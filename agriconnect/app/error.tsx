'use client';

export default function ErrorPage({ reset }: { reset: () => void }) {
  return (
    <main id="main" className="grid min-h-dvh place-items-center p-4">
      <div className="max-w-md space-y-3 rounded-panel border border-rule bg-surface p-6">
        <h1 className="text-2xl font-semibold">This page could not load</h1>
        <p>The Google Sheet may be busy or unreachable. Nothing you saved earlier is lost.</p>
        <button
          onClick={reset}
          className="min-h-11 rounded-control bg-primary px-4 font-semibold text-white"
        >
          Try again
        </button>
      </div>
    </main>
  );
}
