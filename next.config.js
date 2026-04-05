/** @type {import('next').NextConfig} */
const nextConfig = {
  reactStrictMode: true,
  async rewrites() {
    return [
      {
        source: '/favicon.ico',
        destination: '/favicon-komis.png',
      },
    ];
  },
  async headers() {
    return [
      {
        source: '/(.*)',
        headers: [
          { key: 'X-Content-Type-Options', value: 'nosniff' },
          { key: 'X-Frame-Options', value: 'DENY' },
          { key: 'X-XSS-Protection', value: '1; mode=block' },
          { key: 'Referrer-Policy', value: 'strict-origin-when-cross-origin' },
          { key: 'Permissions-Policy', value: 'camera=(), microphone=(), geolocation=(self)' },
          {
            key: 'Strict-Transport-Security',
            value: 'max-age=63072000; includeSubDomains; preload',
          },
          {
            key: 'Content-Security-Policy',
            value: [
              "default-src 'self'",
              "script-src 'self' 'unsafe-inline' 'unsafe-eval' https://js.paystack.co https://maps.googleapis.com https://maps.gstatic.com https://api.mapbox.com",
              "style-src 'self' 'unsafe-inline' https://fonts.googleapis.com https://api.mapbox.com",
              "font-src 'self' https://fonts.gstatic.com",
              "img-src 'self' data: blob: https://*.supabase.co https://*.mapbox.com https://*.tile.openstreetmap.org https://maps.googleapis.com https://maps.gstatic.com",
              "connect-src 'self' blob: https://*.supabase.co wss://*.supabase.co https://api.paystack.co https://checkout.paystack.com https://checkout-studio.paystack.com https://standard.paystack.co https://studio-api.paystack.co https://beta.paystack.com https://api.mapbox.com https://*.mapbox.com https://events.mapbox.com https://maps.googleapis.com https://maps.gstatic.com https://places.googleapis.com https://nominatim.openstreetmap.org https://router.project-osrm.org",
              "worker-src 'self' blob:",
              "child-src 'self' blob:",
              "frame-src https://js.paystack.co https://checkout.paystack.com https://checkout-studio.paystack.com https://standard.paystack.co https://beta.paystack.com",
              "object-src 'none'",
              "base-uri 'self'",
              "form-action 'self'",
            ].join('; '),
          },
        ],
      },
    ];
  },
};

module.exports = nextConfig;
