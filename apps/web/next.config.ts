import type { NextConfig } from 'next';

const nextConfig: NextConfig = {
  reactStrictMode: true,
  transpilePackages: ['@fasohack/shared', '@fasohack/i18n', '@fasohack/sdk'],
  images: {
    unoptimized: true,
  },
};

export default nextConfig;
