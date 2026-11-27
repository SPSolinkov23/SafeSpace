import fs from 'node:fs';
import path from 'node:path';
import type { NextConfig } from 'next';
import createNextIntlPlugin from 'next-intl/plugin';

// Share the repository-level .env with the server.
const rootEnv = path.resolve(process.cwd(), '../../.env');
if (fs.existsSync(rootEnv)) process.loadEnvFile(rootEnv);

const isProd = process.env.NODE_ENV === 'production';
const apiUrl = process.env.API_INTERNAL_URL || 'http://localhost:4000';
// Empty = same origin (a reverse proxy routes /socket.io to the server).
const socketUrl = process.env.NEXT_PUBLIC_SOCKET_URL ?? (isProd ? '' : 'http://localhost:4000');

const withNextIntl = createNextIntlPlugin('./src/i18n/request.ts');

const securityHeaders = [
  { key: 'X-Frame-Options', value: 'DENY' },
  { key: 'X-Content-Type-Options', value: 'nosniff' },
  { key: 'Referrer-Policy', value: 'no-referrer' },
  { key: 'Permissions-Policy', value: 'camera=(), microphone=(), geolocation=(), interest-cohort=()' },
];

const nextConfig: NextConfig = {
  output: 'standalone',
  outputFileTracingRoot: path.resolve(process.cwd(), '../..'),
  poweredByHeader: false,
  transpilePackages: ['@safespace/shared'],
  env: {
    NEXT_PUBLIC_SOCKET_URL: socketUrl,
    NEXT_PUBLIC_TURNSTILE_SITE_KEY: process.env.NEXT_PUBLIC_TURNSTILE_SITE_KEY ?? '',
    NEXT_PUBLIC_HELPLINE_COUNTRY: process.env.NEXT_PUBLIC_HELPLINE_COUNTRY ?? 'BG',
  },
  async rewrites() {
    return [{ source: '/api/:path*', destination: `${apiUrl}/api/:path*` }];
  },
  async headers() {
    return [{ source: '/:path*', headers: securityHeaders }];
  },
};

export default withNextIntl(nextConfig);
