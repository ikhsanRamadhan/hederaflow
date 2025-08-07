import type { NextConfig } from 'next';
import type { Configuration } from 'webpack';

const nextConfig: NextConfig = {
  /* 1️⃣  Masih boleh pakai watchOptions dev seperti milikmu */
  webpack: (config: Configuration, { isServer }) => {
    // Dev hot‑reload polling (punyamu)
    if (process.env.NODE_ENV === 'development' && !isServer) {
      config.watchOptions = { poll: 1_000, aggregateTimeout: 300 };
    }

    /* 2️⃣  Externals khusus server‑side
      Agar hashconnect & @hashgraph/sdk tidak dibundle,
      sehingga dynamic require('crypto') dkk dieksekusi langsung oleh Node   */
    if (isServer) {
      const ext = config.externals ?? [];
      config.externals = [
        ...(Array.isArray(ext) ? ext : [ext]),
        // Paket‑paket yang mengandung dynamic require
        'hashconnect',
        '@hashgraph/sdk',
      ];
    }

    /* 3️⃣  ESM externals 'loose' membantu Next menangani CJS+ESM campuran */
    config.experiments = { ...config.experiments, topLevelAwait: true };
    return config;
  },
};

export default nextConfig;
