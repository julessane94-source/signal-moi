/** @type {import('next').NextConfig} */
const nextConfig = {
  reactStrictMode: true,
  swcMinify: true,
  i18n: {
    locales: ['fr'],
    defaultLocale: 'fr',
  },
  images: {
    domains: (function(){
      const defaults = ['localhost', 'signal-moi.vercel.app', 'signal-moi-backend.onrender.com']
      try {
        const api = process.env.NEXT_PUBLIC_API_URL
        if (!api) return defaults
        const u = new URL(api)
        const host = u.hostname
        if (!defaults.includes(host)) defaults.push(host)
      } catch (e) {
        // ignore invalid env
      }
      return defaults
    })(),
  },
  async redirects() {
    return [
      {
        source: '/:path*',
        has: [
          {
            type: 'host',
            value: 'www.signal-moi.sn',
          },
        ],
        destination: 'https://signal-moi.sn/:path*',
        permanent: true,
      },
    ]
  },
  async headers() {
    return [
      {
        // Éviter qu'une ancienne version de la page de téléchargement reste en cache.
        source: '/download',
        headers: [
          {
            key: 'Cache-Control',
            value: 'no-store, max-age=0, must-revalidate',
          },
        ],
      },
      {
        // Laisser Next.js/Vercel appliquer le cache natif des pages statiques
        // et conserver les réponses privées pour les routes dynamiques.
        source: '/:path*',
        headers: [
          {
            key: 'Permissions-Policy',
            value: 'geolocation=(self), microphone=(self), camera=(self)',
          },
        ],
      },
    ]
  },
}

module.exports = nextConfig
