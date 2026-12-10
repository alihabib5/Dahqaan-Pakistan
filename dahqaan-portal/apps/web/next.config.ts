import type { NextConfig } from 'next';

// Set in apps/web/.env.local for local runs. On Vercel it is unset at build time: Vercel's own
// top-level rewrite sends /api/* to the api service, so this app needs no rewrite there.
const apiOrigin = process.env.API_ORIGIN?.replace(/\/$/, '');

const config: NextConfig = {
  poweredByHeader: false,
  // The browser only ever talks to this origin; the API sits behind a same-origin rewrite (ADR 0005).
  rewrites: () =>
    Promise.resolve(
      apiOrigin ? [{ source: '/api/v1/:path*', destination: `${apiOrigin}/api/v1/:path*` }] : [],
    ),
  headers: () =>
    Promise.resolve([
      {
        source: '/:path*',
        headers: [
          {
            key: 'Strict-Transport-Security',
            value: 'max-age=63072000; includeSubDomains; preload',
          },
          { key: 'X-Content-Type-Options', value: 'nosniff' },
          { key: 'Referrer-Policy', value: 'strict-origin-when-cross-origin' },
          { key: 'Permissions-Policy', value: 'camera=(), microphone=(), geolocation=()' },
        ],
      },
    ]),
};

export default config;
