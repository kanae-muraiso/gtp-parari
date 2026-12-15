/** @type {import('next').NextConfig} */
const nextConfig = {
  reactStrictMode: true,
  serverExternalPackages: ['@electric-sql/pglite', '@napi-rs/canvas'],
  outputFileTracingIncludes: {
    '/api/og/newsletter/*': [
      './public/newsletter/lake/*.webp',
      './public/newsletter/retro/*.webp',
      './public/newsletter/editorial/*.webp',
      './public/newsletter/pop/*.webp',
      './public/newsletter/classic/*.webp',
      './public/newsletter/sketch/*.webp',
      './public/newsletter/travel/*.webp',
      './node_modules/@expo-google-fonts/noto-*-jp/400Regular/*.ttf',
      './node_modules/@expo-google-fonts/noto-*-jp/700Bold/*.ttf',
      './node_modules/@napi-rs/canvas-linux-x64-gnu/*.node',
    ],
    '/api/dev/class-b-lab': ['./docs/class-b-*.sql', './supabase/migrations/20261116150000_class_business_events.sql', './node_modules/@electric-sql/pglite/dist/**/*'],
  },

  async redirects() {
    return [
      { source: "/my/library-v2", destination: "/my/bookshelf", permanent: false },
      { source: "/my/library-v2/records", destination: "/my/bookshelf/records", permanent: false },
    ];
  },

  allowedDevOrigins: [
    "parari.lvh.me",
    "kanae-muraiso.lvh.me",
  ],

};

module.exports = nextConfig;
