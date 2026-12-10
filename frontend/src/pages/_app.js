import { useEffect } from 'react'
import dynamic from 'next/dynamic'
import { HelmetProvider } from 'react-helmet-async'
import { AuthProvider } from '../context/AuthContext'
import { SocketProvider } from '../context/SocketContext'
import { ToastContainer } from 'react-toastify'
import { useRouter } from 'next/router'
import Navbar from '../components/common/Navbar'
import EmergencyButtons from '../components/common/EmergencyButtons'
import Footer from '../components/common/Footer'
// Charger le chatbot uniquement sur les pages qui l'affichent.
// Il ne doit pas alourdir le JavaScript initial de toutes les pages.
import PageReveal from '../components/common/PageReveal'
import FirstUseNotificationPrompt from '../components/common/FirstUseNotificationPrompt'
import FirstUseLocationPrompt from '../components/common/FirstUseLocationPrompt'
import Head from 'next/head'
import '../styles/globals.css'
import '../styles/modern-interface.css'
import 'react-toastify/dist/ReactToastify.css'
import 'leaflet/dist/leaflet.css'

// Charger le chatbot uniquement sur les pages qui l'affichent.
// Il ne doit pas alourdir le JavaScript initial de toutes les pages.
const Chatbot = dynamic(() => import('../components/Chatbot'), { ssr: false, loading: () => null })

function MyApp({ Component, pageProps }) {
  const router = useRouter()
  
  // Pages sans Navbar et Footer
  const noLayoutPages = ['/login', '/register', '/404']
  // Pages dashboard sans Footer
  const dashboardPages = ['/admin/dashboard', '/citizen/dashboard', '/police/dashboard', '/collaborator/dashboard', '/sante/espace']
  
  const hideNavbar = noLayoutPages.includes(router.pathname)
  const hideFooter = noLayoutPages.includes(router.pathname) || dashboardPages.includes(router.pathname)
  const hasPublicLayout = !noLayoutPages.includes(router.pathname)
  const publicRoutes = ['/', '/about', '/blog', '/campagnes', '/contact', '/cookies', '/donate', '/download', '/faq', '/plaidoyers', '/privacy', '/signalements', '/terms']
  const publicDetailRoutes = ['/blog/[slug]', '/campagne/[id]', '/campagnes/[id]', '/plaidoyers/[id]']
  const isGeneralPublicPage = router.pathname !== '/' && (publicRoutes.includes(router.pathname) || publicDetailRoutes.includes(router.pathname))
  const pagesWithOwnChatbot = ['/', '/contact', '/profile', '/settings']
  const showGlobalChatbot = !noLayoutPages.includes(router.pathname) && !pagesWithOwnChatbot.includes(router.pathname)

  useEffect(() => {
    document.documentElement.lang = 'fr'
  }, [])

  return (
    <HelmetProvider>
      <Head>
        <meta charSet="UTF-8" />
        <meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover" />
        <meta name="description" content="Plateforme de signalement citoyen" />
      </Head>
      <AuthProvider>
        <SocketProvider>
          {!hideNavbar && <Navbar />}
          {!hideNavbar && <EmergencyButtons />}
          {hasPublicLayout && <PageReveal />}
          <div className={hasPublicLayout ? `site-page-shell${isGeneralPublicPage ? ' public-page-shell' : ''}` : undefined}>
            <Component {...pageProps} />
          </div>
          {!hideFooter && <Footer />}
          {showGlobalChatbot && <Chatbot />}
          <FirstUseLocationPrompt />
          <FirstUseNotificationPrompt />
          <ToastContainer position="bottom-right" autoClose={5000} />
        </SocketProvider>
      </AuthProvider>
    </HelmetProvider>
  )
}

export default MyApp
