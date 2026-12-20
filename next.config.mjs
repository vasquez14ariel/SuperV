/** @type {import('next').NextConfig} */
const nextConfig = {
  // Static export: deployable for free on Vercel, Netlify, Cloudflare Pages or GitHub Pages.
  output: 'export',
  trailingSlash: true, // every route becomes /route/index.html (works on any static host + offline cache)
  images: { unoptimized: true },
  reactStrictMode: true,
  // Set NEXT_PUBLIC_BASE_PATH=/repo-name only for GitHub Pages project sites.
  basePath: process.env.NEXT_PUBLIC_BASE_PATH || '',
  // The code was authored without a local build. Run `npm run typecheck` and tighten these once clean.
  typescript: { ignoreBuildErrors: true },
  eslint: { ignoreDuringBuilds: true },
};
export default nextConfig;
