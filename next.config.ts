import type { NextConfig } from 'next'

// Plain files only: Clarity has no server of its own.
const config: NextConfig = {
  output: 'export',
  reactStrictMode: true,
  images: { unoptimized: true },
  devIndicators: false,
}
export default config
