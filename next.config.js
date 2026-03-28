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
};

module.exports = nextConfig;
