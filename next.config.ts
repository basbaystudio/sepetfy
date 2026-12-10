import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  poweredByHeader: false,
  // Post görseli yazı tipleri sunucu işlevine dahil edilsin
  outputFileTracingIncludes: { "/api/post/[id]": ["./assets/fonts/*.ttf"], "/post/[id]": ["./assets/fonts/*.ttf"] },
};

export default nextConfig;
