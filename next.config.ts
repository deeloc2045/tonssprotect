import type { NextConfig } from 'next';

const nextConfig: NextConfig = {
  output: 'standalone',
  productionBrowserSourceMaps: false,
  poweredByHeader: false,
  async headers() {
    return [
      {
        source: '/downloads/takkit-1.0.0.apk',
        headers: [
          { key: 'Content-Type', value: 'application/vnd.android.package-archive' },
          { key: 'Content-Disposition', value: 'attachment; filename="takkit-1.0.0.apk"' },
        ],
      },
      {
        source: '/downloads/takkit-1.0.0-universal.dmg',
        headers: [
          { key: 'Content-Type', value: 'application/x-apple-diskimage' },
          { key: 'Content-Disposition', value: 'attachment; filename="takkit-1.0.0-universal.dmg"' },
        ],
      },
      {
        source: '/downloads/takkit-1.0.0-setup.exe',
        headers: [
          { key: 'Content-Type', value: 'application/vnd.microsoft.portable-executable' },
          { key: 'Content-Disposition', value: 'attachment; filename="takkit-1.0.0-setup.exe"' },
        ],
      },
      {
        source: '/(.*)',
        headers: [
          { key: 'X-Frame-Options', value: 'DENY' },
          { key: 'X-Content-Type-Options', value: 'nosniff' },
          { key: 'Referrer-Policy', value: 'no-referrer' },
        ],
      },
    ];
  },
};

export default nextConfig;
