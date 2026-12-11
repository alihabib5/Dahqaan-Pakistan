import type { NextConfig } from 'next';

const config: NextConfig = {
  poweredByHeader: false,
  // The PDF report reads the logo from disk, so ship it with that function.
  outputFileTracingIncludes: { '/api/export': ['./public/brand/dahqaan-full-white.png'] },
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
          { key: 'X-Frame-Options', value: 'DENY' },
        ],
      },
    ]),
};

export default config;
