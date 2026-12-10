import Link from 'next/link';

export default function NotFound() {
  return (
    <main id="main" className="mx-auto flex min-h-dvh max-w-md flex-col justify-center gap-4 px-5">
      <h1 className="text-[1.75rem] font-semibold">Page not found</h1>
      <p>The page may have moved, or you may not have access to it.</p>
      <Link href="/" className="text-primary underline">
        Go to the dashboard
      </Link>
    </main>
  );
}
