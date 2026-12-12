import fs from "fs";
import path from "path";
import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  turbopack: {
    root: fs.existsSync(path.join(__dirname, "node_modules/next/package.json"))
      ? __dirname
      : path.resolve(__dirname, ".."),
  },
  images: {
    formats: ['image/avif', 'image/webp'],
    remotePatterns: [
      { protocol: 'https', hostname: 'lh3.googleusercontent.com' },
      { protocol: 'https', hostname: 's3-media0.fl.yelpcdn.com' },
      { protocol: 'https', hostname: 's3-media1.fl.yelpcdn.com' },
      { protocol: 'https', hostname: 's3-media2.fl.yelpcdn.com' },
      { protocol: 'https', hostname: 'cdn.weatherapi.com' },
    ],
  },
  async headers() {
    return [
      {
        source: '/(.*)',
        headers: [
          { key: 'X-Frame-Options', value: 'SAMEORIGIN' },
          { key: 'X-Content-Type-Options', value: 'nosniff' },
          { key: 'Referrer-Policy', value: 'strict-origin-when-cross-origin' },
          { key: 'Strict-Transport-Security', value: 'max-age=63072000; includeSubDomains; preload' },
          { key: 'Permissions-Policy', value: 'camera=(), microphone=(), geolocation=()' },
          {
            key: 'Content-Security-Policy',
            value: [
              "default-src 'self'",
              `script-src 'self' 'unsafe-inline'${process.env.NODE_ENV === 'development' ? " 'unsafe-eval'" : ''} blob: https://www.googletagmanager.com https://www.google-analytics.com`,
              "worker-src 'self' blob:",
              "style-src 'self' 'unsafe-inline'",
              "font-src 'self' data:",
              "img-src 'self' data: blob: https://lh3.googleusercontent.com https://s3-media0.fl.yelpcdn.com https://s3-media1.fl.yelpcdn.com https://s3-media2.fl.yelpcdn.com https://cdn.weatherapi.com https://*.tile.openstreetmap.org https://tile.openstreetmap.org https://*.tile.openstreetmap.fr https://server.arcgisonline.com https://services.arcgisonline.com https://*.basemaps.cartocdn.com https://basemaps.cartocdn.com",
              "connect-src 'self' https://www.google-analytics.com https://*.google-analytics.com https://analytics.google.com https://*.analytics.google.com https://www.googletagmanager.com https://vitals.vercel-insights.com https://server.arcgisonline.com https://*.tile.openstreetmap.org https://tile.openstreetmap.org",
              "frame-src 'self'",
              "frame-ancestors 'self'",
              "base-uri 'self'",
              "form-action 'self'",
            ].join('; '),
          },
        ],
      },
      {
        source: '/email/:path*',
        headers: [
          { key: 'Access-Control-Allow-Origin', value: '*' },
          { key: 'Cross-Origin-Resource-Policy', value: 'cross-origin' },
          {
            key: 'Cache-Control',
            value: 'public, max-age=86400, s-maxage=604800, stale-while-revalidate=2592000',
          },
        ],
      },
    ];
  },
  async redirects() {
    return [
      {
        source: '/services/repairs',
        destination: '/services/roof-repair',
        permanent: true,
      },
      {
        source: '/services/commercial',
        destination: '/services/commercial-roofing',
        permanent: true,
      },
      {
        source: '/services/solar',
        destination: '/services/solar-roofing',
        permanent: true,
      },
      {
        source: '/services/residential-roofing',
        destination: '/services/residential',
        permanent: true,
      },
      {
        source: '/roof-inspection',
        destination: '/services/roof-inspection',
        permanent: true,
      },
      {
        source: '/commercial-roofing',
        destination: '/services/commercial-roofing',
        permanent: true,
      },
      {
        source: '/commercial-roof-inspection',
        destination: '/services/commercial-roof-inspection',
        permanent: true,
      },
      {
        source: '/roof-repair',
        destination: '/services/roof-repair',
        permanent: true,
      },
      {
        source: '/metal-roofs',
        destination: '/services/metal-roofing',
        permanent: true,
      },
      {
        source: '/tile-roofing',
        destination: '/services/tile-roofing',
        permanent: true,
      },
      {
        source: '/solar-installation',
        destination: '/services/solar-roofing',
        permanent: true,
      },
      {
        source: '/modified-bitumen',
        destination: '/services/modified-bitumen',
        permanent: true,
      },
      {
        source: '/industrial-roofing',
        destination: '/services/industrial-roofing',
        permanent: true,
      },
      {
        source: '/roof-coating',
        destination: '/services/roof-coating',
        permanent: true,
      },
      {
        source: '/deck-builder',
        destination: '/services/deck-builder',
        permanent: true,
      },
      {
        source: '/services/gutter-downspout-installation',
        destination: '/services/gutters',
        permanent: true,
      },
    ];
  },
  async rewrites() {
    const fastApiUrl = process.env.FASTAPI_BACKEND_URL || (process.env.USE_FASTAPI === 'true' ? 'http://127.0.0.1:8000' : null);
    if (process.env.VERCEL_ENV === 'production' && !fastApiUrl) {
      throw new Error(
        'FASTAPI_BACKEND_URL must be configured in Vercel production so /api/contact, /api/estimate, and /api/track do not 404.'
      );
    }
    if (!fastApiUrl) {
      return [];
    }
    return {
      beforeFiles: [
        {
          source: '/developer',
          destination: `${fastApiUrl}/developer`,
        },
        {
          source: '/developer/:path*',
          destination: `${fastApiUrl}/developer/:path*`,
        },
        {
          source: '/docs',
          destination: `${fastApiUrl}/docs`,
        },
        {
          source: '/docs/:path*',
          destination: `${fastApiUrl}/docs/:path*`,
        },
        {
          source: '/openapi.json',
          destination: `${fastApiUrl}/openapi.json`,
        },
      ],
      afterFiles: [],
      fallback: [
        {
          source: '/api/:path*',
          destination: `${fastApiUrl}/api/:path*`,
        },
      ],
    };
  },
};

export default nextConfig;
