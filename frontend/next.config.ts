import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  reactCompiler: true,
  // Shared checks are never indexed. robots.txt must not block /c/: a crawler
  // has to fetch the page to see this.
  headers: async () => ['/c/:path*', '/check-gone'].map((source) => ({
    source,
    headers: [{ key: 'X-Robots-Tag', value: 'noindex, nofollow' }],
  })),
};

export default nextConfig;
