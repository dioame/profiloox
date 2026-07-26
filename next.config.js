/** @type {import('next').NextConfig} */
const nextConfig = {
  reactStrictMode: true,
  swcMinify: true,
  // Enable server external packages for mysql2 if needed in App router
  experimental: {
    serverComponentsExternalPackages: ['mysql2']
  }
};

module.exports = nextConfig;
