import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  output: 'standalone',
  outputFileTracingIncludes: {
    '/*': ['./node_modules/@napi-rs/canvas*/icudtl.dat'],
  },
  outputFileTracingExcludes: {
    '*': [
      './.git/**',
      './.docium_storage/**',
      './dist/**',
      './release/**',
      './installer/**',
    ],
  },
  experimental: {
    agentUpgrade: "security",
    optimizePackageImports: ["lucide-react"],
  },
  serverExternalPackages: ['sharp', '@napi-rs/canvas', 'unpdf'],
  cacheComponents: true,
  partialPrefetching: true,
  images: {
    remotePatterns: [
      {
        protocol: "https",
        hostname: "images.unsplash.com",
        pathname: "/**",
      },
    ],
  },
  turbopack: {
    rules: {
      "*.css": {
        loaders: ["@tailwindcss/turbopack"],
        as: "*.css",
      },
    },
  },
};

export default nextConfig;
