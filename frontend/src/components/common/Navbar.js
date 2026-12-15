import { useEffect, useState } from 'react'
import { useRouter } from 'next/router'
import Link from 'next/link'
import { useAuth } from '../../context/AuthContext'
import { useSocket } from '../../context/SocketContext'
import { API_BASE } from '../../config/api'
import { fetchSiteConfig } from '../../config/siteConfig'
import { motion, AnimatePresence } from 'framer-motion'
import { Button } from '../ui'
import {
  Bars3Icon as Bars3,
  XMarkIcon as XMark,
  HomeIcon as Home,
  InformationCircleIcon as InformationCircle,
  DocumentTextIcon as DocumentText,
  UserGroupIcon as UserGroup,
  EnvelopeIcon as Envelope,
  UserCircleIcon as UserCircle,
  ArrowRightOnRectangleIcon as ArrowRightOnRectangle,
  CogIcon as Cog,
  HeartIcon as Heart,
  BellIcon as Bell,
  Squares2X2Icon as Squares2X2,
  ChevronDownIcon as ChevronDown
} from '@heroicons/react/24/outline'

const normalizeRole = (role) => {
  const value = String(role || '').trim().toLowerCase()
  if (['admin', 'administrateur'].includes(value)) return 'admin'
  if (['commissariat', 'commissaire'].includes(value)) return 'commissariat'
  if (['police', 'policier', 'force_ordre'].includes(value)) return 'police'
  if (['collaborateur', 'collaborator'].includes(value)) return 'collaborateur'
  if (['citoyen', 'citizen', 'user'].includes(value)) return 'citoyen'
  return value
}
export default function Navbar() {
  const router = useRouter()
  const { user, loading, logout } = useAuth()
  const { notifications: realtimeNotifications } = useSocket()
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false)
  const [profileDropdownOpen, setProfileDropdownOpen] = useState(false)
  const [exploreDropdownOpen, setExploreDropdownOpen] = useState(false)
  const [logoUrl, setLogoUrl] = useState('/icons/icon-192x192.png')
  const [notificationCount, setNotificationCount] = useState(0)

  useEffect(() => {
    fetchSiteConfig()
      .then((data) => setLogoUrl(data.logoUrl || data.logo_url || '/icons/icon-192x192.png'))
      .catch((err) => {
        console.warn('Logo Signal-Moi non chargé, utilisation du logo local:', err.message)
      })
  }, [])

  // Charger le compteur de notifications quand l'utilisateur se connecte
  useEffect(() => {
    if (!user) {
      setNotificationCount(0)
      return
    }

    const fetchNotificationCount = async () => {
      try {
        const token = localStorage.getItem('token')
        const res = await fetch(`${API_BASE}/api/auth/notifications/count`, {
          headers: token ? { 'Authorization': `Bearer ${token}` } : {}
        })
        const data = await res.json()
        setNotificationCount(data.unreadCount || 0)
      } catch (err) {
        console.warn('Impossible de charger le compteur de notifications:', err.message)
      }
    }

    fetchNotificationCount()
    // Rafraichir le compteur toutes les 30 secondes
    const interval = setInterval(fetchNotificationCount, 30000)
    return () => clearInterval(interval)
  }, [user])

  useEffect(() => {
    if (!user || !realtimeNotifications?.length) return
    setNotificationCount((count) => count + 1)
  }, [user, realtimeNotifications?.length])

  useEffect(() => {
    const resetNotificationCount = () => setNotificationCount(0)
    window.addEventListener('signal-moi-notifications-read', resetNotificationCount)
    return () => window.removeEventListener('signal-moi-notifications-read', resetNotificationCount)
  }, [])

  useEffect(() => {
    setMobileMenuOpen(false)
    setProfileDropdownOpen(false)
    setExploreDropdownOpen(false)
  }, [router.pathname])

  const getImageUrl = (url) => {
    if (!url) return '/icons/icon-192x192.png'
    if (url.startsWith('data:')) return url

    if (url.startsWith('http://') || url.startsWith('https://')) {
      try {
        const parsed = new URL(url)
        if (parsed.pathname.startsWith('/uploads/')) return `${API_BASE}${parsed.pathname}${parsed.search || ''}`
        return parsed.pathname || '/icons/icon-192x192.png'
      } catch (err) {
        return '/icons/icon-192x192.png'
      }
    }

    if (url.startsWith('/uploads/')) return `${API_BASE}${url}`
    return url
  }

  const role = normalizeRole(user?.role)
  const dashboardHref = role === 'admin' ? '/admin/dashboard' :
    role === 'commissariat' ? '/police/dashboard' :
    role === 'police' ? '/police/dashboard' :
    role === 'collaborateur' ? '/collaborator/dashboard' : ['sante','responsable_sante','agent_sante','relais_sante'].includes(role) ? '/sante/espace' : '/citizen/dashboard'
  const isLoggedIn = Boolean(user)
  const showPublicNavigation = !loading && !isLoggedIn
  const showPrivateNavigation = !loading && isLoggedIn
  const navigation = [
    { name: 'Accueil', href: '/', icon: Home },
    { name: 'Voix des femmes', href: '/voix-des-femmes', icon: UserGroup },
    { name: 'A propos', href: '/about', icon: InformationCircle },
    { name: 'Signalements', href: '/signalements', icon: DocumentText },
    { name: 'Signal-Moi Vert', href: '/vert', icon: Heart },
    { name: 'Signal-Moi Santé', href: '/sante', icon: Heart },
    { name: 'Météo & climat', href: '/climat', icon: Heart },
    { name: 'Campagnes', href: '/campagnes', icon: UserGroup },
    { name: 'Plaidoyers', href: '/plaidoyers', icon: DocumentText },
    { name: 'Contact', href: '/contact', icon: Envelope },
  ]
  const mainNavigation = navigation.slice(0, 4)
  const exploreNavigation = navigation.slice(4)

  return (
    <nav className="signal-navbar fixed inset-x-0 top-0 z-50 border-b border-[#eadfeb] bg-white/90 shadow-[0_12px_36px_rgba(49,24,57,0.10)] backdrop-blur-2xl">
      <div className="mx-auto flex max-w-[90rem] items-center justify-between px-4 py-3 sm:px-6 lg:px-8">
        <motion.div whileHover={{ scale: 1.05 }}>
          <Link href="/" className="flex items-center gap-2.5 transition hover:opacity-80">
            <img src={getImageUrl(logoUrl)} alt="Logo Signal-Moi" className="h-10 w-10 rounded-2xl object-cover shadow-lg shadow-emerald-900/10 ring-1 ring-slate-900/5" />
            <span>
              <span className="block text-xl font-extrabold tracking-tight text-[#45264f]">Signal-Moi</span>
              <span className="hidden text-[10px] font-bold uppercase tracking-[0.16em] text-slate-400 sm:block">Citoyenneté active</span>
            </span>
          </Link>
        </motion.div>

        {showPublicNavigation && (
          <div className="hidden lg:flex items-center gap-1 rounded-full border border-slate-200/80 bg-slate-50/80 p-1 shadow-inner shadow-slate-200/40">
            {mainNavigation.map((item) => {
              const Icon = item.icon
              const isActive = item.href === '/' ? router.pathname === item.href : router.pathname.startsWith(item.href)
              return (
                <Link key={item.name} href={item.href}>
                  <motion.a
                    whileHover={{ y: -1 }}
                    className={`inline-flex items-center gap-2 rounded-full px-3.5 py-2.5 text-[13px] font-bold transition-all duration-200 ${isActive ? 'bg-[#45264f] text-white shadow-md shadow-[#45264f]/20' : 'text-slate-600 hover:bg-[#f5eef7] hover:text-[#45264f]'}`}
                    aria-current={isActive ? 'page' : undefined}
                  >
                    <Icon className="h-4 w-4" />
                    {item.name}
                  </motion.a>
                </Link>
              )
            })}
            <div className="relative">
              <button
                onClick={() => setExploreDropdownOpen((open) => !open)}
                className={`inline-flex items-center gap-1.5 rounded-full px-3.5 py-2.5 text-[13px] font-bold transition-all duration-200 ${exploreNavigation.some((item) => router.pathname.startsWith(item.href)) ? 'bg-[#45264f] text-white shadow-md shadow-[#45264f]/20' : 'text-slate-600 hover:bg-[#f5eef7] hover:text-[#45264f]'}`}
                aria-expanded={exploreDropdownOpen}
              >
                Explorer <ChevronDown className={`h-4 w-4 transition ${exploreDropdownOpen ? 'rotate-180' : ''}`} />
              </button>
              <AnimatePresence>
                {exploreDropdownOpen && (
                  <motion.div initial={{ opacity: 0, y: -6, scale: 0.98 }} animate={{ opacity: 1, y: 0, scale: 1 }} exit={{ opacity: 0, y: -6, scale: 0.98 }} className="absolute right-0 top-[calc(100%+0.75rem)] w-64 overflow-hidden rounded-2xl border border-[#eadfeb] bg-white p-2.5 shadow-2xl shadow-[#311839]/15">
                    {exploreNavigation.map((item) => {
                      const Icon = item.icon
                      return <Link key={item.name} href={item.href} onClick={() => setExploreDropdownOpen(false)}><motion.a whileHover={{ x: 3 }} className={`flex items-center gap-3 rounded-xl px-3 py-3 text-sm font-semibold transition-colors ${router.pathname.startsWith(item.href) ? 'bg-[#f5eef7] text-[#45264f]' : 'text-slate-700 hover:bg-[#faf6fb] hover:text-[#45264f]'}`}><Icon className="h-4 w-4" />{item.name}</motion.a></Link>
                    })}
                  </motion.div>
                )}
              </AnimatePresence>
            </div>
          </div>
        )}

        <div className="hidden lg:block">
          <Link href="/vert" className={`inline-flex items-center gap-2 rounded-full border px-4 py-2.5 text-sm font-bold transition-all ${router.pathname.startsWith('/vert') ? 'border-[#45264f] bg-[#45264f] text-white shadow-md' : 'border-[#e5d7e9] bg-[#f8f2fa] text-[#45264f] hover:border-[#c9afd1] hover:bg-[#f1e7f4]'}`}>
            <span aria-hidden="true">🌿</span> Signal-Moi Vert
          </Link>
        </div>
        <div className="block">
          <Link href="/download" aria-label="Télécharger l’application" className="inline-flex items-center gap-2 rounded-full bg-[#45264f] px-3.5 py-2.5 text-sm font-extrabold text-white shadow-md shadow-[#45264f]/20 transition-all hover:-translate-y-0.5 hover:bg-[#351d3d] sm:px-4">
            <span aria-hidden="true">📲</span><span className="hidden sm:inline">Télécharger l’application</span>
          </Link>
        </div>
        <div className="hidden md:flex items-center gap-3">
          <Link href="/donate">
            <motion.a whileHover={{ scale: 1.03 }} className="inline-flex items-center gap-2 rounded-full bg-gradient-to-r from-[#45264f] to-[#68406f] px-4 py-2.5 text-sm font-bold text-white shadow-lg shadow-[#45264f]/20 transition hover:-translate-y-0.5 hover:from-[#351d3d] hover:to-[#56325e]">
              <Heart className="h-5 w-5" />
              Soutenir
            </motion.a>
          </Link>
          {showPublicNavigation ? (
            <>
              <Link href="/login">
                <motion.a whileHover={{ scale: 1.02 }} className="text-slate-700 hover:text-slate-900">
                  Connexion
                </motion.a>
              </Link>
              <Link href="/register">
                <Button variant="secondary" size="sm" className="rounded-full">
                  Inscription
                </Button>
              </Link>
            </>
          ) : showPrivateNavigation ? (
            <div className="flex items-center gap-3">
              <Link href={dashboardHref}>
                <motion.a whileHover={{ scale: 1.02 }} className="inline-flex items-center gap-2 rounded-full bg-slate-100 px-4 py-2 text-sm font-semibold text-slate-800 hover:bg-slate-200">
                  <Squares2X2 className="h-4 w-4" />
                  Tableau de bord
                </motion.a>
              </Link>
              {role === 'citoyen' && (
                <Link href="/citizen/signalement">
                  <Button variant="danger" size="sm" className="rounded-full px-5">
                    Signaler
                  </Button>
                </Link>
              )}
              <div className="relative">
                <motion.button
                  whileHover={{ scale: 1.02 }}
                  onClick={() => setProfileDropdownOpen(!profileDropdownOpen)}
                  className="flex items-center gap-2 rounded-full bg-slate-100 px-4 py-2 text-slate-900 transition hover:bg-slate-200 relative"
                >
                  <UserCircle className="h-5 w-5" />
                  <span className="text-sm font-medium">{user?.prenom}</span>
                  {notificationCount > 0 && (
                    <motion.div
                      initial={{ scale: 0 }}
                      animate={{ scale: 1 }}
                      className="absolute -top-2 -right-1 bg-red-500 text-white text-xs font-bold rounded-full h-5 w-5 flex items-center justify-center"
                    >
                      {notificationCount > 99 ? '99+' : notificationCount}
                    </motion.div>
                  )}
                </motion.button>
                <AnimatePresence>
                  {profileDropdownOpen && (
                    <motion.div
                      initial={{ opacity: 0, y: -10 }}
                      animate={{ opacity: 1, y: 0 }}
                      exit={{ opacity: 0, y: -10 }}
                      className="absolute right-0 z-50 mt-2 w-52 overflow-hidden rounded-3xl border border-slate-200 bg-white shadow-xl"
                      onMouseLeave={() => setProfileDropdownOpen(false)}
                    >
                      <div className="border-b border-slate-100 px-4 py-3">
                        <p className="text-sm font-semibold text-slate-900">{user?.prenom} {user?.nom}</p>
                        <p className="text-xs text-slate-500">{user?.email}</p>
                      </div>
                      <Link href="/profile">
                        <motion.a whileHover={{ backgroundColor: '#f8fafc' }} className="flex items-center gap-2 px-4 py-3 text-sm text-slate-700 hover:text-slate-900">
                          <UserCircle className="h-4 w-4" /> Mon profil
                        </motion.a>
                      </Link>
                      <Link href={dashboardHref}>
                        <motion.a whileHover={{ backgroundColor: '#f8fafc' }} className="flex items-center gap-2 px-4 py-3 text-sm text-slate-700 hover:text-slate-900">
                          <Squares2X2 className="h-4 w-4" /> Tableau de bord
                        </motion.a>
                      </Link>
                      <Link href="/settings">
                        <motion.a whileHover={{ backgroundColor: '#f8fafc' }} className="flex items-center gap-2 px-4 py-3 text-sm text-slate-700 hover:text-slate-900">
                          <Cog className="h-4 w-4" /> Parametres
                        </motion.a>
                      </Link>
                      <Link href="/notifications">
                        <motion.a whileHover={{ backgroundColor: '#f8fafc' }} className="flex items-center gap-2 px-4 py-3 text-sm text-slate-700 hover:text-slate-900 relative">
                          <Bell className="h-4 w-4" />
                          Notifications
                          {notificationCount > 0 && (
                            <span className="ml-auto bg-red-500 text-white text-xs font-bold rounded-full h-5 w-5 flex items-center justify-center">
                              {notificationCount > 99 ? '99+' : notificationCount}
                            </span>
                          )}
                        </motion.a>
                      </Link>
                      <motion.button
                        whileHover={{ backgroundColor: '#fef2f2' }}
                        onClick={() => {
                          logout()
                          setProfileDropdownOpen(false)
                        }}
                        className="flex w-full items-center gap-2 px-4 py-3 text-sm text-rose-600 hover:bg-rose-50"
                      >
                        <ArrowRightOnRectangle className="h-4 w-4" /> Deconnexion
                      </motion.button>
                    </motion.div>
                  )}
                </AnimatePresence>
              </div>
            </div>
          ) : null}
        </div>

        <motion.button
          whileHover={{ scale: 1.1 }}
          className="inline-flex h-11 w-11 items-center justify-center rounded-2xl border border-[#eadfeb] bg-[#45264f] text-white shadow-lg shadow-[#45264f]/20 transition hover:bg-[#351d3d] lg:hidden"
          onClick={() => setMobileMenuOpen(!mobileMenuOpen)}
          aria-label="Toggle menu"
        >
          {mobileMenuOpen ? <XMark className="h-6 w-6" /> : <Bars3 className="h-6 w-6" />}
        </motion.button>
      </div>

      {/* Mobile Menu */}
      <AnimatePresence>
        {mobileMenuOpen && (
          <motion.div
            initial={{ opacity: 0, y: -10 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -10 }}
            className="max-h-[calc(100dvh-4.5rem)] overflow-y-auto overscroll-contain border-t border-[#eadfeb] bg-white/95 px-4 py-5 pb-[calc(1.25rem+env(safe-area-inset-bottom))] shadow-xl shadow-[#311839]/10 backdrop-blur-xl lg:hidden"
          >
            <Link href="/download" onClick={() => setMobileMenuOpen(false)} className="mb-4 flex min-h-12 w-full items-center justify-center gap-2 rounded-2xl bg-gradient-to-r from-[#45264f] to-[#68406f] px-4 py-3 font-extrabold text-white shadow-lg shadow-[#45264f]/20 transition hover:brightness-110">
              <span aria-hidden="true">📲</span> Télécharger l’application
            </Link>
            <div className="flex items-center justify-between border-b border-slate-200 pb-4 mb-4">
              <span className="text-sm font-black uppercase tracking-[0.14em] text-slate-900">Navigation</span>
              <span className="rounded-full bg-slate-100 px-3 py-1 text-xs font-medium text-slate-600">{user ? `Bonjour, ${user.prenom}` : 'Visiteur'}</span>
            </div>
            {showPublicNavigation && (
              <div className="grid grid-cols-2 gap-3 py-4">
                {navigation.map((item) => {
                  const Icon = item.icon
                  const isActive = item.href === '/' ? router.pathname === item.href : router.pathname.startsWith(item.href)
                  return (
                    <Link key={item.name} href={item.href} onClick={() => setMobileMenuOpen(false)}>
                      <motion.a
                        whileHover={{ x: 4 }}
                        className={`flex min-h-[82px] flex-col justify-center gap-2.5 rounded-2xl border px-3.5 py-3.5 text-sm font-bold transition-all duration-200 ${isActive ? 'border-[#d9c5df] bg-[#f5eef7] text-[#45264f] shadow-sm' : 'border-slate-100 bg-white text-slate-700 shadow-[0_2px_8px_rgba(49,24,57,0.04)] hover:border-[#e5d7e9] hover:bg-[#faf6fb]'}`}
                      >
                        <span className={`flex h-8 w-8 items-center justify-center rounded-xl ${isActive ? 'bg-[#45264f] text-white' : 'bg-[#f7f2f8] text-[#68406f]'}`}><Icon className="h-4 w-4" /></span>
                        {item.name}
                      </motion.a>
                    </Link>
                  )
                })}
              </div>
            )}
            <section className="mt-2 rounded-2xl border border-rose-200 bg-rose-50 p-4" aria-label="Numéros d'urgence au Sénégal">
              <div className="mb-3 flex items-center gap-2 text-sm font-extrabold uppercase tracking-wide text-rose-900">
                <span aria-hidden="true">🚨</span> Urgences au Sénégal · 24h/24
              </div>
              <div className="grid grid-cols-2 gap-3">
                <a href="tel:17" className="flex min-h-14 items-center justify-center gap-2 rounded-xl bg-blue-700 px-3 py-3 text-center text-sm font-extrabold text-white shadow-sm transition hover:bg-blue-800">
                  <span aria-hidden="true">🚓</span><span>Police<br/><strong className="text-lg">17</strong></span>
                </a>
                <a href="tel:18" className="flex min-h-14 items-center justify-center gap-2 rounded-xl bg-red-700 px-3 py-3 text-center text-sm font-extrabold text-white shadow-sm transition hover:bg-red-800">
                  <span aria-hidden="true">🚒</span><span>Sapeurs-pompiers<br/><strong className="text-lg">18</strong></span>
                </a>
              </div>
              <p className="mt-2 text-xs leading-5 text-rose-800">En cas de danger immédiat, appelez directement le service compétent. Signal-Moi ne remplace pas les secours officiels.</p>
            </section>
            <div className="space-y-2 py-4">
              <Link href="/vert" onClick={() => setMobileMenuOpen(false)}>
                <motion.a className="flex items-center justify-center gap-2 w-full rounded-full border border-emerald-200 bg-emerald-50 px-4 py-3 font-semibold text-emerald-900 transition hover:bg-emerald-100">
                  <span aria-hidden="true">🌿</span> Signal-Moi Vert
                </motion.a>
              </Link>
              <Link href="/sante" onClick={() => setMobileMenuOpen(false)}>
                <motion.a className="flex items-center justify-center gap-2 w-full rounded-full border border-teal-200 bg-teal-50 px-4 py-3 font-semibold text-teal-900 transition hover:bg-teal-100">
                  <Heart className="h-5 w-5" /> Signal-Moi Santé
                </motion.a>
              </Link>
              <Link href="/donate" onClick={() => setMobileMenuOpen(false)}>
                <motion.a className="flex items-center justify-center gap-2 w-full rounded-full bg-emerald-600 px-4 py-3 font-semibold text-white transition hover:bg-emerald-700">
                  <Heart className="h-5 w-5" />
                  Soutenir
                </motion.a>
              </Link>

              {showPublicNavigation ? (
                <>
                  <Link href="/login" onClick={() => setMobileMenuOpen(false)}>
                    <motion.a className="block rounded-2xl px-4 py-3 text-center text-slate-700 transition hover:bg-slate-100">
                      Connexion
                    </motion.a>
                  </Link>
                  <Link href="/register" onClick={() => setMobileMenuOpen(false)}>
                    <Button variant="secondary" className="w-full rounded-full">
                      Inscription
                    </Button>
                  </Link>
                </>
              ) : showPrivateNavigation ? (
                <>
                  {role === 'citoyen' && (
                    <Link href="/citizen/signalement" onClick={() => setMobileMenuOpen(false)}>
                      <Button variant="danger" className="w-full rounded-full text-white">
                        Signaler
                      </Button>
                    </Link>
                  )}
                  <Link href={dashboardHref} onClick={() => setMobileMenuOpen(false)}>
                    <motion.a className="flex items-center gap-3 rounded-2xl px-4 py-3 text-slate-700 transition hover:bg-slate-100">
                      <Squares2X2 className="h-5 w-5" />
                      Tableau de bord
                    </motion.a>
                  </Link>
                  <Link href="/profile" onClick={() => setMobileMenuOpen(false)}>
                    <motion.a className="flex items-center gap-3 rounded-2xl px-4 py-3 text-slate-700 transition hover:bg-slate-100">
                      <UserCircle className="h-5 w-5" />
                      {user?.prenom}
                    </motion.a>
                  </Link>
                  <Link href="/settings" onClick={() => setMobileMenuOpen(false)}>
                    <motion.a className="flex items-center gap-3 rounded-2xl px-4 py-3 text-slate-700 transition hover:bg-slate-100">
                      <Cog className="h-5 w-5" />
                      Parametres
                    </motion.a>
                  </Link>
                  <Link href="/notifications" onClick={() => setMobileMenuOpen(false)}>
                    <motion.a className="flex items-center gap-3 rounded-2xl px-4 py-3 text-slate-700 transition hover:bg-slate-100">
                      <Bell className="h-5 w-5" />
                      <span className="flex-1">Notifications</span>
                      {notificationCount > 0 && (
                        <span className="inline-flex min-w-[1.5rem] items-center justify-center rounded-full bg-red-600 px-2 py-0.5 text-xs font-black text-white">
                          {notificationCount > 99 ? '99+' : notificationCount}
                        </span>
                      )}
                    </motion.a>
                  </Link>
                  <motion.button
                    whileHover={{ x: 4 }}
                    onClick={() => {
                      logout()
                      setMobileMenuOpen(false)
                    }}
                    className="flex w-full items-center justify-center gap-2 rounded-full bg-rose-50 px-4 py-3 text-rose-600"
                  >
                    <ArrowRightOnRectangle className="h-5 w-5" />
                    Deconnexion
                  </motion.button>
                </>
              ) : null}
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </nav>
  )
}
