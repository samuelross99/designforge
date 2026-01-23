/** @type {import('next').NextConfig} */
const nextConfig = {
  // Standalone output for portability
  output: 'standalone',

  // Use a different port to avoid conflict with main app
  // Can be overridden with PORT env var

  // TypeScript configuration
  typescript: {
    // Don't fail build on type errors (for development flexibility)
    ignoreBuildErrors: false,
  },

  // ESLint configuration
  eslint: {
    // Don't fail build on lint errors
    ignoreDuringBuilds: true,
  },

  // Experimental features
  experimental: {
    // Server actions for form handling
    serverActions: {
      bodySizeLimit: '2mb',
    },
  },

  // Environment variables
  env: {
    DESIGNFORGE_VERSION: '1.0.0',
  },

  // Webpack configuration
  webpack: (config, { isServer }) => {
    // Handle node: protocol imports
    if (!isServer) {
      config.resolve.fallback = {
        ...config.resolve.fallback,
        fs: false,
        path: false,
        crypto: false,
      };
    }
    return config;
  },
};

export default nextConfig;
