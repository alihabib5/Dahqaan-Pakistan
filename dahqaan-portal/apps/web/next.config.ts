import type { NextConfig } from 'next';

const apiOrigin = process.env.API_ORIGIN;
if (!apiOrigin) throw new Error('API_ORIGIN is not set (for example http://localhost:4000)');

const config: NextConfig = {
  poweredByHeader: false,
  // The browser only ever talks to this origin; the API sits behind this rewrite (ADR 0005).
  rewrites: () =>
    Promise.resolve([{ source: '/api/v1/:path*', destination: `${apiOrigin}/api/v1/:path*` }]),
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
