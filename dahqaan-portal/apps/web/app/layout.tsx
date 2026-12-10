import type { Brand } from '@dahqaan/shared';
import type { Metadata } from 'next';
import { Jost, Source_Sans_3 } from 'next/font/google';
import { headers } from 'next/headers';
import type { ReactNode } from 'react';
import { getBrand } from '@/lib/brand';
import './globals.css';

const jost = Jost({ subsets: ['latin'], variable: '--font-jost', display: 'swap' });
const sourceSans = Source_Sans_3({
  subsets: ['latin'],
  variable: '--font-source-sans',
  display: 'swap',
});

export async function generateMetadata(): Promise<Metadata> {
  const b = await getBrand();
  return { title: b?.appName ?? 'Portal', robots: { index: false, follow: false } };
}

// Colours were validated as 6-digit hex by BrandSchema, so they are safe inside a style tag.
const brandCss = (b: Brand) =>
  `:root{--brand-primary:${b.colors.primary};--brand-background:${b.colors.background};--brand-highlight:${b.colors.highlight};--brand-secondary:${b.colors.secondary};--brand-chart-accent:${b.colors.chartAccent};--brand-text:${b.colors.text}}`;

export default async function RootLayout({ children }: { children: ReactNode }) {
  const [b, nonce] = await Promise.all([
    getBrand(),
    headers().then((h) => h.get('x-nonce') ?? undefined),
  ]);
  return (
    <html lang="en" className={`${jost.variable} ${sourceSans.variable}`}>
      <head>{b && <style nonce={nonce}>{brandCss(b)}</style>}</head>
      <body className="min-h-dvh">
        <a
          href="#main"
          className="sr-only focus:not-sr-only focus:fixed focus:left-2 focus:top-2 focus:z-50 focus:rounded-control focus:bg-surface focus:px-3 focus:py-2"
        >
          Skip to content
        </a>
        {children}
      </body>
    </html>
  );
}
