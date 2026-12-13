'use client'
import { useState, useEffect } from 'react'
import Image from 'next/image'
import Head from 'next/head'
import dynamic from 'next/dynamic'
import Link from 'next/link'
import { useAuth } from '../context/AuthContext'
import { API_BASE } from '../config/api'
import BlogCard from '../components/BlogCard'
import { fetchSiteConfig } from '../config/siteConfig'

const Chatbot = dynamic(() => import('../components/Chatbot'), { ssr: false, loading: () => null })
const HomepageTerritoryMap = dynamic(() => import('../components/Map/HomepageTerritoryMap'), { ssr: false, loading: () => <div className="h-[340px] w-full animate-pulse rounded-3xl bg-slate-100 sm:h-[440px]" /> })

export default function Home() {

  const getImageUrl = (url, { preferApi = false } = {}) => {
    if (!url) return '/icons/icon-192x192.png'
    if (url.startsWith('data:')) return url

    if (url.startsWith('http://') || url.startsWith('https://')) {
      try {
        const parsed = new URL(url)
        if (parsed.pathname.startsWith('/uploads/')) {
          return `${API_BASE}${parsed.pathname}${parsed.search || ''}`
        }
        return url
      } catch (err) {
        return '/icons/icon-192x192.png'
      }
    }

    if (url.startsWith('/uploads/')) return `${API_BASE}${url}`
    if (url.startsWith('uploads/')) return `${API_BASE}/${url}`
    return url
  }

  const handleImageFallback = (event, originalUrl) => {
    const current = event.currentTarget
    const apiUrl = getImageUrl(originalUrl, { preferApi: true })
    if (current.src !== apiUrl && !originalUrl?.startsWith('data:')) {
      current.src = apiUrl
    } else {
      current.src = '/icons/icon-192x192.png'
    }
  }
  const { user } = useAuth()

  const [config, setConfig] = useState({ home_page: {} })
  const [deferredPrompt, setDeferredPrompt] = useState(null)
  const [showInstallButton, setShowInstallButton] = useState(false)
  const [showIOSInstallHelp, setShowIOSInstallHelp] = useState(false)
  const [isIOSSafari, setIsIOSSafari] = useState(false)
  const [locationStatus, setLocationStatus] = useState('idle')
  const [locationMessage, setLocationMessage] = useState('')
  const [showFirstVisitSetup, setShowFirstVisitSetup] = useState(false)
  const [setupStep, setSetupStep] = useState(0)
  const [notificationSetupMessage, setNotificationSetupMessage] = useState('')

  const [collaboratorCampaigns, setCollaboratorCampaigns] = useState([])

  const features = [
    { title: 'Alerter rapidement', text: 'Un formulaire court, une localisation claire et des preuves envoyées aux bons acteurs.', icon: '01' },
    { title: 'Coordonner les réponses', text: 'Police, collaborateurs et administrateurs suivent les cas depuis des espaces dédiés.', icon: '02' },
    { title: 'Mesurer l’impact', text: 'Les statistiques aident à prioriser les quartiers, les types d’incidents et les actions.', icon: '03' },
  ]

  const localStats = [
    { label: 'Zone pilote', value: 'Sédhiou' },
    { label: 'Disponibilité', value: 'À tout moment' },
    { label: 'Éléments', value: 'Photo & vidéo' }
  ]

  const actionCards = [
    { title: 'Forces de l’ordre', text: 'Accès réservé aux comptes autorisés par l’administration.', restricted: true },
    { title: 'Collaborateurs', text: 'Accès réservé aux partenaires validés par l’administration.', restricted: true }
  ]

  // Les publications de l'accueil proviennent du blog administrable.
  const [posts, setPosts] = useState([])
  const [homepageCampaigns, setHomepageCampaigns] = useState([])
  const [homepagePlaidoyers, setHomepagePlaidoyers] = useState([])
  const [homepageContentLoading, setHomepageContentLoading] = useState(true)

  const [activeFilter, setActiveFilter] = useState('Tous')

  const filteredPosts = activeFilter === 'Tous' ? posts : posts.filter(p => p.category === activeFilter)
  const blogCategories = ['Tous', ...new Set(posts.map(post => post.category).filter(Boolean))]
  const slideshowImages = Array.isArray(config.home_page?.images) ? config.home_page.images.filter(Boolean) : []
  const slideshowVideos = Array.isArray(config.home_page?.videos) ? config.home_page.videos.filter(Boolean) : []

  useEffect(() => {
    let active = true
    fetch(`${API_BASE}/api/posts`)
      .then(response => response.ok ? response.json() : Promise.reject(new Error('Blog indisponible')))
      .then(payload => {
        if (!active) return
        const rows = Array.isArray(payload.data) ? payload.data : []
        setPosts(rows.map(post => ({
          icon: '📰',
          title: post.title,
          excerpt: post.excerpt || '',
          category: post.category || 'Actualités',
          date: post.published_at ? new Date(post.published_at).toLocaleDateString('fr-FR') : '',
          author: post.author ? `${post.author.prenom || ''} ${post.author.nom || ''}`.trim() : 'Équipe Signal-Moi',
          href: `/blog/${post.slug}`,
          image: post.featured_image
        })))
      })
      .catch(() => { if (active) setPosts([]) })
    return () => { active = false }
  }, [])

  useEffect(() => {
    let active = true
    Promise.allSettled([
      fetch(API_BASE + '/api/campagnes?limit=20').then(r => r.ok ? r.json() : Promise.reject(new Error('Campagnes indisponibles'))),
      fetch(API_BASE + '/api/plaidoyers').then(r => r.ok ? r.json() : Promise.reject(new Error('Plaidoyers indisponibles')))
    ]).then(results => {
      if (!active) return
      const campaigns = results[0]
      const plaidoyers = results[1]
      if (campaigns.status === 'fulfilled' && Array.isArray(campaigns.value)) {
        const today = new Date(); today.setHours(0, 0, 0, 0)
        setHomepageCampaigns(campaigns.value.filter(c => c && c.est_actif !== false && c.actif !== false && (!c.date_fin || new Date(c.date_fin) >= today)).sort((a, b) => new Date(a.date_debut || 0) - new Date(b.date_debut || 0)).slice(0, 3))
      }
      if (plaidoyers.status === 'fulfilled' && Array.isArray(plaidoyers.value)) setHomepagePlaidoyers(plaidoyers.value.slice(0, 3))
      setHomepageContentLoading(false)
    })
    return () => { active = false }
  }, [])

  useEffect(() => {
    try {
      if (!window.localStorage.getItem('signal_moi_first_visit_setup_done')) {
        const timer = window.setTimeout(() => setShowFirstVisitSetup(true), 650)
        return () => window.clearTimeout(timer)
      }
    } catch (error) {
      setShowFirstVisitSetup(true)
    }
  }, [])

  useEffect(() => {
    const isStandalone = window.matchMedia('(display-mode: standalone)').matches || window.navigator.standalone === true
    const isIOS = /iPhone|iPad|iPod/.test(window.navigator.userAgent) ||
      (window.navigator.platform === 'MacIntel' && window.navigator.maxTouchPoints > 1)
    const isSafari = /Safari/.test(window.navigator.userAgent) && !/CriOS|FxiOS|EdgiOS|OPiOS/.test(window.navigator.userAgent)
    setIsIOSSafari(isIOS && isSafari && !isStandalone)

    const handleBeforeInstallPrompt = (event) => {
      event.preventDefault()
      setDeferredPrompt(event)
      setShowInstallButton(true)
    }
    window.addEventListener('beforeinstallprompt', handleBeforeInstallPrompt)
    fetchConfig()
    return () => window.removeEventListener('beforeinstallprompt', handleBeforeInstallPrompt)
  }, [])

  // Slideshow state for hero right column
  const [slideIndex, setSlideIndex] = useState(0)
  useEffect(() => {
    if (!slideshowImages.length) return
    const id = setInterval(() => {
      setSlideIndex((s) => (s + 1) % slideshowImages.length)
    }, 5000)
    return () => clearInterval(id)
  }, [slideshowImages.length])

  const fetchConfig = async () => {
    try {
      const data = await fetchSiteConfig()
      if (data) {
        const parsedHomePage = typeof data.home_page === 'string' ? JSON.parse(data.home_page) : (data.home_page || {})
        const homePage = {
          ...parsedHomePage,
          images: Array.isArray(parsedHomePage.images) ? parsedHomePage.images.filter(Boolean) : [],
          videos: Array.isArray(parsedHomePage.videos) ? parsedHomePage.videos.filter(Boolean) : []
        }
        setConfig({
          ...data,
          logoUrl: data.logoUrl || data.logo_url || '/icons/icon-192x192.png',
          home_page: homePage
        })
        if (Array.isArray(data.collaboratorCampaigns)) setCollaboratorCampaigns(data.collaboratorCampaigns)
      }
    } catch (err) {
      console.error('Erreur fetchConfig:', err)
    }
  }

  const requestHomepageLocation = () => {
    if (!navigator.geolocation) {
      setLocationStatus('error')
      setLocationMessage('La géolocalisation n’est pas disponible sur ce navigateur.')
      return
    }
    setLocationStatus('loading')
    setLocationMessage('Demande d’autorisation en cours…')
    navigator.geolocation.getCurrentPosition(
      ({ coords }) => {
        try {
          window.localStorage.setItem('signal_moi_last_location', JSON.stringify({ latitude: coords.latitude, longitude: coords.longitude, accuracy: coords.accuracy, capturedAt: new Date().toISOString() }))
        } catch (error) { console.warn('Position non mémorisée:', error) }
        setLocationStatus('success')
        setLocationMessage('Localisation autorisée sur cet appareil. Vous pourrez choisir de la joindre à un signalement.')
      },
      (error) => {
        setLocationStatus('error')
        setLocationMessage(error.code === 1 ? 'Autorisation refusée. Activez la localisation pour ce site dans les paramètres du navigateur, puis réessayez.' : error.code === 3 ? 'La recherche GPS a pris trop de temps. Réessayez dans un endroit dégagé.' : 'Position indisponible. Vérifiez le GPS de votre téléphone puis réessayez.')
      },
      { enableHighAccuracy: true, timeout: 15000, maximumAge: 300000 }
    )
  }

  const finishFirstVisitSetup = () => {
    try { window.localStorage.setItem('signal_moi_first_visit_setup_done', 'true') } catch (error) { /* stockage facultatif */ }
    setShowFirstVisitSetup(false)
  }

  const handleSetupInstall = async () => {
    if (isIOSSafari) {
      setShowIOSInstallHelp(true)
      setSetupStep(1)
      return
    }
    if (deferredPrompt) {
      await handleInstall()
      setSetupStep(1)
      return
    }
    window.location.href = '/download'
  }

  const handleSetupNotifications = async () => {
    if (typeof window === 'undefined' || !('Notification' in window)) {
      setNotificationSetupMessage('Les notifications du navigateur ne sont pas prises en charge sur cet appareil.')
      return
    }
    try {
      const permission = await Notification.requestPermission()
      setNotificationSetupMessage(permission === 'granted'
        ? 'Notifications autorisées sur cet appareil.'
        : permission === 'denied'
          ? 'Autorisation refusée. Vous pourrez la modifier dans les paramètres du navigateur.'
          : 'Vous pourrez autoriser les notifications plus tard.')
    } catch (error) {
      setNotificationSetupMessage('Impossible de demander l’autorisation maintenant. Réessayez depuis les paramètres du navigateur.')
    }
  }

  const handleInstall = async () => {
    if (!deferredPrompt) return
    deferredPrompt.prompt()
    const { outcome } = await deferredPrompt.userChoice
    if (outcome === 'accepted') {
      setShowInstallButton(false)
    }
    setDeferredPrompt(null)
  }

  return (
    <>
      <Head>
        <title>Signal-Moi | Citoyenneté, environnement et actions locales</title>
        <meta name="description" content="Signal-Moi facilite la participation citoyenne, les alertes environnementales, le suivi territorial et les actions locales à Sédhiou, Sénégal." />
        <meta name="keywords" content="Signal-Moi, signalement citoyen, Sédhiou, Sénégal, sécurité, police, alerte GPS, signal-moi.sn" />
        <meta name="robots" content="index, follow, max-image-preview:large" />
        <link rel="canonical" href="https://signal-moi.sn/" />
        <link rel="manifest" href="/manifest.json" />
        <meta property="og:type" content="website" />
        <meta property="og:url" content="https://signal-moi.sn/" />
        <meta property="og:title" content="Signal-Moi - Plateforme de Signalement Citoyen" />
        <meta property="og:description" content="Agir pour les communautés et l’environnement : signalements citoyens, veille environnementale et initiatives locales à Sédhiou." />
        <meta property="og:image" content="https://signal-moi.sn/icons/icon-512x512.png" />
        <meta name="twitter:card" content="summary_large_image" />
        {slideshowImages.length > 0 && (
          <link rel="preload" as="image" href={getImageUrl(slideshowImages[0])} />
        )}
      </Head>

      <main className="home-page flex min-h-screen flex-col overflow-x-hidden bg-slate-50 pt-16">
        <section className="page-hero-animated order-1 relative overflow-hidden bg-[#24132f] text-white">
          <div className="absolute inset-0 bg-[radial-gradient(ellipse_at_top_right,rgba(244,114,182,.24),transparent_48%),radial-gradient(ellipse_at_bottom_left,rgba(196,181,253,.18),transparent_42%),linear-gradient(125deg,#24132f_0%,#45264f_54%,#713b69_100%)]" />
          <div className="absolute inset-0 bg-[linear-gradient(90deg,rgba(6,78,59,0.12)_0%,rgba(6,78,59,0.02)_100%)]" />
          <div className="home-container relative py-12 sm:py-16 lg:py-20">
            <div className="grid min-w-0 grid-cols-1 items-center gap-8 lg:grid-cols-[1.05fr_.95fr] lg:gap-10">
              <div className="hero-copy-enter min-w-0 max-w-3xl">
                <div className="inline-flex max-w-full items-center gap-3 rounded-full border border-white/15 bg-white/10 px-3 py-2 text-[11px] font-semibold uppercase tracking-[0.14em] text-emerald-50 backdrop-blur sm:px-4 sm:text-xs sm:tracking-[0.2em]">
                  <img src={getImageUrl(config.logoUrl)} alt="Logo Signal-Moi" className="h-7 w-7 rounded object-cover" />
                  <span className="truncate">Signal-Moi Sédhiou</span>
                </div>
                <h1 className="mt-6 max-w-full break-words text-4xl font-extrabold leading-[1.05] tracking-[-0.045em] sm:text-5xl lg:text-6xl">
                  {config.home_page?.title || 'Un signalement clair pour une réponse plus rapide'}
                </h1>
                <p className="mt-6 max-w-2xl text-base leading-7 text-slate-200 sm:text-lg sm:leading-8">
                  {config.home_page?.heroText || 'Aidez les quartiers de Sédhiou à remonter les urgences, les preuves et les besoins de terrain aux équipes concernées.'}
                </p>

                <div className="mt-9 flex max-w-full flex-col gap-3 sm:flex-row sm:flex-wrap">
                  <Link href={user ? "/citizen/signalement" : "/login"} className="inline-flex min-h-12 w-full items-center justify-center rounded-2xl bg-[#f0b6d2] px-7 py-3 text-center font-bold text-slate-950 shadow-lg shadow-emerald-400/20 transition hover:-translate-y-0.5 hover:bg-[#f7d5e5] sm:w-auto">
                    Faire un signalement <span aria-hidden="true" className="ml-2">↗</span>
                  </Link>
                  <Link href="/signalements" className="inline-flex min-h-12 w-full items-center justify-center rounded-2xl border border-white/25 bg-white/10 px-7 py-3 text-center font-semibold text-white transition hover:bg-white/15 sm:w-auto">
                    Consulter les signalements
                  </Link>
                </div>

                <div className="mt-6 max-w-2xl rounded-2xl border border-emerald-300/25 bg-emerald-300/10 p-4 backdrop-blur-sm">
                  <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                    <div className="min-w-0"><p className="text-sm font-bold text-white">📍 Localisation GPS</p><p className="mt-1 text-xs leading-5 text-slate-300">Autorisez votre téléphone à partager votre position uniquement lorsque vous le décidez.</p></div>
                    <button type="button" onClick={requestHomepageLocation} disabled={locationStatus === 'loading'} className="inline-flex min-h-11 shrink-0 items-center justify-center rounded-xl bg-white px-4 py-2 text-sm font-bold text-emerald-900 transition hover:bg-emerald-50 disabled:opacity-60">{locationStatus === 'loading' ? 'Recherche…' : locationStatus === 'success' ? 'Actualiser ma position' : 'Activer ma position'}</button>
                  </div>
                  {locationMessage && <p role="status" aria-live="polite" className={`mt-3 text-xs leading-5 ${locationStatus === 'success' ? 'text-emerald-200' : 'text-amber-200'}`}>{locationMessage}</p>}
                </div>
                <div className="mt-10 grid max-w-2xl grid-cols-1 overflow-hidden rounded-2xl border border-white/10 bg-white/[0.08] backdrop-blur sm:grid-cols-3">
                  {localStats.map((item) => (
                    <div key={item.label} className="min-w-0 border-white/10 p-4 sm:border-r last:border-0">
                      <p className="text-lg font-bold text-white sm:text-xl">{item.value}</p>
                      <p className="mt-1 text-[11px] font-medium uppercase tracking-[0.12em] text-slate-400">{item.label}</p>
                    </div>
                  ))}
                </div>
              </div>

              <div className="hero-visual-float order-first min-w-0 w-full lg:order-none">
                <div className="hero-slideshow overflow-hidden rounded-[2rem] border border-white/15 bg-white/10 p-2 shadow-2xl backdrop-blur transition duration-500 hover:shadow-emerald-400/20">
                  {slideshowImages.length > 0 ? (
                    <div className="relative">
                      <div className="relative h-[280px] w-full overflow-hidden rounded-[1.45rem] bg-slate-950 sm:h-[390px] lg:h-[520px]">
                        <Image
                          key={`${slideIndex}-${slideshowImages[slideIndex]}`}
                          src={getImageUrl(slideshowImages[slideIndex], { preferApi: true })}
                          alt={`Photo ${slideIndex + 1} du diaporama Signal-Moi`}
                          fill
                          sizes="(max-width: 768px) 100vw, 620px"
                          className="slideshow-image object-contain"
                          priority={slideIndex === 0}
                        />
                        <div className="pointer-events-none absolute inset-x-0 bottom-0 h-1/2 bg-gradient-to-t from-slate-950/75 via-slate-950/10 to-transparent" />
                        <div className="absolute left-4 top-4 inline-flex items-center gap-2 rounded-full border border-white/15 bg-slate-950/55 px-3 py-1.5 text-[11px] font-bold uppercase tracking-[0.16em] text-white backdrop-blur-md">
                          <span className="h-2 w-2 rounded-full bg-emerald-400 shadow-[0_0_0_4px_rgba(52,211,153,.18)]" />
                          En images
                        </div>
                        <div className="absolute bottom-4 left-4 right-4 flex items-end justify-between gap-3 text-white">
                          <div>
                            <p className="text-xs font-medium text-emerald-200">Signal-Moi sur le terrain</p>
                            <p className="mt-1 text-sm font-bold sm:text-base">Découvrez les actions de la communauté</p>
                          </div>
                          <span className="shrink-0 rounded-full border border-white/20 bg-white/10 px-3 py-1.5 text-xs font-bold backdrop-blur-md">{slideIndex + 1} / {slideshowImages.length}</span>
                        </div>
                      </div>
                      <button
                        onClick={() => setSlideIndex((s) => (s - 1 + slideshowImages.length) % slideshowImages.length)}
                        className="slideshow-arrow absolute left-4 top-1/2 flex h-11 w-11 -translate-y-1/2 items-center justify-center rounded-full border border-white/20 bg-slate-950/60 text-2xl text-white backdrop-blur-md"
                        aria-label="Précédent"
                      >‹</button>
                      <button
                        onClick={() => setSlideIndex((s) => (s + 1) % slideshowImages.length)}
                        className="slideshow-arrow absolute right-4 top-1/2 flex h-11 w-11 -translate-y-1/2 items-center justify-center rounded-full border border-white/20 bg-slate-950/60 text-2xl text-white backdrop-blur-md"
                        aria-label="Suivant"
                      >›</button>
                    </div>
                  ) : (
                    <div className="flex h-[340px] w-full flex-col items-center justify-center rounded-[1.45rem] bg-[radial-gradient(ellipse_at_center,rgba(16,185,129,.22),transparent_58%),linear-gradient(145deg,#0f172a,#064e3b)] text-center text-white sm:h-[440px]">
                      <span className="mb-4 flex h-16 w-16 items-center justify-center rounded-2xl border border-white/20 bg-white/10 text-3xl" aria-hidden="true">📍</span>
                      <p className="text-lg font-bold">Sédhiou, Sénégal</p>
                      <p className="mt-2 max-w-xs px-5 text-sm text-emerald-100/80">La communauté Signal-Moi agit sur le terrain.</p>
                    </div>
                  )}
                </div>
                {slideshowImages.length > 0 && (
                  <div className="slideshow-thumbnails mt-4 flex flex-wrap justify-center gap-2" role="group" aria-label="Choisir une image du diaporama">
                    {slideshowImages.map((_, i) => (
                      <button
                        key={i}
                        onClick={() => setSlideIndex(i)}
                        aria-label={`Aller au slide ${i + 1}`}
                        className={`relative h-2.5 overflow-hidden rounded-full transition-all duration-300 ${i === slideIndex ? 'w-10 bg-emerald-300' : 'w-2.5 bg-white/35 hover:bg-white/70'}`}
                      >
                        {i === slideIndex && <span className="slideshow-progress absolute inset-y-0 left-0 bg-emerald-500" />}
                      </button>
                    ))}
                  </div>
                )}
              </div>
            </div>
          </div>
        </section>

        <section className="women-highlight-section relative isolate overflow-hidden py-16 sm:py-20 lg:py-24">
          <div className="pointer-events-none absolute -right-20 -top-24 h-80 w-80 rounded-full bg-fuchsia-300/20 blur-3xl" />
          <div className="pointer-events-none absolute -bottom-24 -left-20 h-80 w-80 rounded-full bg-violet-300/20 blur-3xl" />
          <div className="home-container relative">
            <div className="grid items-center gap-9 lg:grid-cols-[1.05fr_.95fr] lg:gap-14">
              <div className="max-w-2xl">
                <span className="inline-flex items-center gap-2 rounded-full border border-fuchsia-200 bg-white/80 px-4 py-2 text-xs font-extrabold uppercase tracking-[.16em] text-[#713b69] shadow-sm">✦ L’égalité au cœur de l’action locale</span>
                <h2 className="mt-5 text-3xl font-extrabold leading-tight tracking-[-.04em] text-[#321d3d] sm:text-4xl lg:text-5xl">Les femmes ont une voix. <span className="women-highlight-gradient">Leur engagement fait avancer nos territoires.</span></h2>
                <p className="mt-5 max-w-xl text-base leading-8 text-slate-600 sm:text-lg">Signal-Moi valorise les idées, les initiatives et les contributions des femmes. Un espace pour s’exprimer, proposer des solutions et prendre pleinement part aux décisions qui façonnent la communauté.</p>
                <div className="mt-8 flex flex-col gap-3 sm:flex-row">
                  <Link href="/voix-des-femmes" className="inline-flex min-h-12 items-center justify-center rounded-2xl bg-[#45264f] px-6 py-3 font-bold text-white shadow-lg shadow-[#45264f]/20 transition hover:-translate-y-0.5 hover:bg-[#351d3d]">Découvrir la Voix des femmes <span aria-hidden="true" className="ml-2">↗</span></Link>
                  <Link href="/register" className="inline-flex min-h-12 items-center justify-center rounded-2xl border border-[#dfc9e4] bg-white px-6 py-3 font-bold text-[#45264f] transition hover:border-[#b88ac5] hover:bg-[#fbf6fc]">Participer à la communauté</Link>
                </div>
              </div>
              <div className="women-highlight-panel relative overflow-hidden rounded-[2rem] border border-white/70 p-6 shadow-[0_28px_80px_rgba(69,38,79,.16)] sm:p-8">
                <div className="relative z-10">
                  <p className="text-xs font-extrabold uppercase tracking-[.18em] text-[#7b4b78]">Voix • Leadership • Solidarité</p>
                  <div className="mt-7 grid grid-cols-2 gap-3">
                    <div className="women-value-card"><span>01</span><strong>Prendre la parole</strong><p>Partager les réalités et les priorités du terrain.</p></div>
                    <div className="women-value-card"><span>02</span><strong>Proposer des idées</strong><p>Faire émerger des solutions concrètes.</p></div>
                    <div className="women-value-card"><span>03</span><strong>Agir ensemble</strong><p>Faire grandir les initiatives collectives.</p></div>
                    <div className="women-value-card"><span>04</span><strong>Être entendues</strong><p>Contribuer aux décisions locales.</p></div>
                  </div>
                  <div className="mt-6 flex items-center justify-between gap-3 rounded-2xl border border-white/70 bg-white/75 px-4 py-3"><span className="text-sm font-bold text-[#45264f]">Chaque voix compte.</span><span aria-hidden="true" className="text-xl text-[#a34d83]">✦</span></div>
                </div>
                <div aria-hidden="true" className="women-highlight-orb absolute -right-16 -top-16 h-48 w-48 rounded-full" />
              </div>
            </div>
          </div>
        </section>

        <section className="home-section order-2 border-b border-emerald-100 bg-white py-10 sm:py-14">
          <div className="home-container">
            <div className="mb-7 flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
              <div><p className="home-eyebrow text-emerald-700">La vie de la communauté</p><h2 className="home-title mt-2 text-slate-950">Publications et actions à découvrir</h2><p className="home-copy mt-2 text-slate-600">Actualités, causes citoyennes et campagnes publiées sur Signal-Moi.</p></div>
              <Link href="/blog" className="inline-flex min-h-10 items-center font-bold text-emerald-700">Toutes les publications ↗</Link>
            </div>
            <div className="grid gap-6 lg:grid-cols-3">
              <section className="min-w-0 rounded-3xl border border-slate-200 bg-slate-50 p-5"><div className="mb-4 flex items-center justify-between"><h3 className="text-lg font-extrabold text-slate-950">📰 Blog & actualités</h3><Link href="/blog" className="text-xs font-bold text-emerald-700">Voir tout →</Link></div><div className="space-y-3">{posts.slice(0,3).map(post => <Link key={post.href} href={post.href} className="block rounded-2xl border border-slate-200 bg-white p-3 hover:border-emerald-300"><p className="text-sm font-bold text-slate-900">{post.title}</p>{post.date && <p className="mt-1 text-xs text-slate-500">{post.date}</p>}<p className="mt-2 line-clamp-2 text-xs text-slate-600">{post.excerpt}</p></Link>)}{!posts.length && <p className="rounded-2xl bg-white p-4 text-sm text-slate-500">Aucun article publié pour le moment.</p>}</div></section>
              <section className="min-w-0 rounded-3xl border border-emerald-100 bg-emerald-50/70 p-5"><div className="mb-4 flex items-center justify-between"><h3 className="text-lg font-extrabold text-slate-950">📢 Plaidoyers</h3><Link href="/plaidoyers" className="text-xs font-bold text-emerald-800">Voir tout →</Link></div><div className="space-y-3">{homepagePlaidoyers.map(item => <Link key={item.id} href={"/plaidoyers/" + item.id} className="block rounded-2xl border border-emerald-100 bg-white p-3 hover:border-emerald-300"><p className="text-sm font-bold text-slate-900">{item.titre}</p><p className="mt-1 line-clamp-2 text-xs text-slate-600">{item.description}</p><p className="mt-2 text-xs font-semibold text-emerald-800">{item.nombre_signatures_total || 0} signature(s)</p></Link>)}{!homepagePlaidoyers.length && <p className="rounded-2xl bg-white p-4 text-sm text-slate-500">{homepageContentLoading ? "Chargement…" : "Aucun plaidoyer disponible."}</p>}</div></section>
              <section className="min-w-0 rounded-3xl border border-sky-100 bg-sky-50/70 p-5"><div className="mb-4 flex items-center justify-between"><h3 className="text-lg font-extrabold text-slate-950">🌱 Campagnes</h3><Link href="/campagnes" className="text-xs font-bold text-sky-800">Voir tout →</Link></div><div className="space-y-3">{homepageCampaigns.map(item => <Link key={item.id} href={"/campagnes/" + item.id} className="block rounded-2xl border border-sky-100 bg-white p-3 hover:border-sky-300"><p className="text-sm font-bold text-slate-900">{item.titre}</p><p className="mt-1 line-clamp-2 text-xs text-slate-600">{item.description}</p><p className="mt-2 text-xs font-semibold text-sky-800">{item.lieu || "Lieu à préciser"}</p></Link>)}{!homepageCampaigns.length && <p className="rounded-2xl bg-white p-4 text-sm text-slate-500">{homepageContentLoading ? "Chargement…" : "Aucune campagne active ou à venir."}</p>}</div></section>
            </div>
          </div>
        </section>
        <section className="home-pillars-section home-section order-2 relative overflow-hidden bg-emerald-50 text-slate-900">
          <div className="pointer-events-none absolute -right-24 top-0 h-80 w-80 rounded-full bg-emerald-200/50 blur-3xl" />
          <div className="home-container relative">
            <div className="mx-auto mb-10 max-w-3xl text-center">
              <p className="home-eyebrow border-emerald-200 bg-white text-emerald-800">Une plateforme, plusieurs leviers d’action</p>
              <h2 className="home-title mt-4 text-slate-950">Le numérique au service des communautés</h2>
              <p className="mt-4 text-base leading-7 text-slate-700">Signaler, protéger notre environnement et renforcer les initiatives locales : Signal-Moi évolue avec les besoins des territoires.</p>
            </div>
            <div className="grid gap-5 sm:grid-cols-2 xl:grid-cols-4">
              <Link href="/signalements" className="home-pillar-card group overflow-hidden rounded-3xl border border-emerald-100 bg-white p-3 text-slate-900 shadow-sm transition duration-300 hover:-translate-y-1 hover:border-emerald-300 hover:shadow-lg">
                <div className="relative h-40 overflow-hidden rounded-2xl bg-gradient-to-br from-emerald-900 via-teal-700 to-emerald-500">
                  {slideshowImages[0] ? <Image src={getImageUrl(slideshowImages[0], { preferApi: true })} alt="Actions citoyennes Signal-Moi" fill sizes="(max-width: 768px) 100vw, 33vw" className="object-cover transition duration-700 group-hover:scale-105" /> : <span className="flex h-full items-center justify-center text-5xl text-white">🤝</span>}
                  <span className="absolute bottom-3 left-3 rounded-full bg-slate-950/65 px-3 py-1 text-xs font-bold text-white">01 · Citoyenneté</span>
                </div>
                <div className="p-3"><h3 className="text-xl font-extrabold">Signal-Moi Citoyen</h3><p className="mt-3 text-sm leading-6 text-slate-700">Participation citoyenne, signalement des préoccupations et suivi des réponses avec les acteurs concernés.</p><span className="mt-5 inline-flex font-bold text-emerald-700">Découvrir <span className="ml-2 transition group-hover:translate-x-1">→</span></span></div>
              </Link>
              <Link href="/vert" className="home-pillar-card home-pillar-card-featured group overflow-hidden rounded-3xl border border-emerald-300 bg-emerald-100 p-3 text-slate-900 shadow-sm transition duration-300 hover:-translate-y-1 hover:border-emerald-400 hover:shadow-lg">
                <div className="relative h-40 overflow-hidden rounded-2xl bg-gradient-to-br from-green-950 via-emerald-700 to-lime-500">
                  {slideshowImages[1] ? <Image src={getImageUrl(slideshowImages[1], { preferApi: true })} alt="Actions environnementales Signal-Moi Vert" fill sizes="(max-width: 768px) 100vw, 33vw" className="object-cover transition duration-700 group-hover:scale-105" /> : <span className="flex h-full items-center justify-center text-5xl text-white">🌿</span>}
                  <span className="absolute bottom-3 left-3 rounded-full bg-slate-950/65 px-3 py-1 text-xs font-bold text-white">02 · Environnement</span>
                </div>
                <div className="p-3"><h3 className="text-xl font-extrabold">Signal-Moi Vert</h3><p className="mt-3 text-sm leading-6 text-emerald-950">Veille environnementale, biodiversité, gestion des déchets et résilience climatique à l’échelle locale.</p><span className="mt-5 inline-flex font-bold text-emerald-800">Explorer l’espace Vert <span className="ml-2 transition group-hover:translate-x-1">→</span></span></div>
              </Link>
              <Link href="/campagnes" className="home-pillar-card group overflow-hidden rounded-3xl border border-emerald-100 bg-white p-3 text-slate-900 shadow-sm transition duration-300 hover:-translate-y-1 hover:border-emerald-300 hover:shadow-lg">
                <div className="relative h-40 overflow-hidden rounded-2xl bg-gradient-to-br from-cyan-950 via-teal-700 to-cyan-500">
                  {slideshowImages[2] ? <Image src={getImageUrl(slideshowImages[2], { preferApi: true })} alt="Initiatives locales de la communauté" fill sizes="(max-width: 768px) 100vw, 33vw" className="object-cover transition duration-700 group-hover:scale-105" /> : <span className="flex h-full items-center justify-center text-5xl text-white">🚀</span>}
                  <span className="absolute bottom-3 left-3 rounded-full bg-slate-950/65 px-3 py-1 text-xs font-bold text-white">03 · Mobilisation</span>
                </div>
                <div className="p-3"><h3 className="text-xl font-extrabold">Initiatives locales</h3><p className="mt-3 text-sm leading-6 text-slate-700">Campagnes de sensibilisation, actions collectives et collaboration entre citoyens et partenaires.</p><span className="mt-5 inline-flex font-bold text-cyan-800">Voir les initiatives <span className="ml-2 transition group-hover:translate-x-1">→</span></span></div>
              </Link>
              <Link href="/sante" className="home-pillar-card group overflow-hidden rounded-3xl border border-teal-100 bg-white p-3 text-slate-900 shadow-sm transition duration-300 hover:-translate-y-1 hover:border-teal-300 hover:shadow-lg">
                <div className="relative flex h-40 items-center justify-center overflow-hidden rounded-2xl bg-gradient-to-br from-teal-950 via-teal-700 to-cyan-600">
                  <span aria-hidden="true" className="text-6xl">🩺</span>
                  <span className="absolute bottom-3 left-3 rounded-full bg-slate-950/65 px-3 py-1 text-xs font-bold text-white">04 · Santé communautaire</span>
                </div>
                <div className="p-3"><h3 className="text-xl font-extrabold">Signal-Moi Santé</h3><p className="mt-3 text-sm leading-6 text-slate-700">Accès aux structures sanitaires, campagnes de prévention et remontée des difficultés collectives, dans le respect de la vie privée.</p><span className="mt-5 inline-flex font-bold text-teal-800">Découvrir Santé <span className="ml-2 transition group-hover:translate-x-1">→</span></span></div>
              </Link>
            </div>
          </div>
        </section>


        <section className="home-section order-3 relative overflow-hidden bg-emerald-50">
          <div className="home-container grid items-center gap-10 lg:grid-cols-[.85fr_1.15fr]">
            <div>
              <p className="home-eyebrow text-emerald-800">Signal-Moi Vert · du terrain à l’action</p>
              <h2 className="home-title mt-3 text-slate-950">Une observation peut déclencher un changement.</h2>
              <p className="home-copy mt-4 text-slate-700">Habitants, jeunes, associations et acteurs locaux peuvent contribuer à documenter les enjeux environnementaux et à mieux orienter les réponses.</p>
            </div>
            <div className="grid gap-4 sm:grid-cols-3">
              <article className="rounded-3xl border border-emerald-100 bg-white p-5 shadow-sm"><span className="text-3xl">👀</span><h3 className="mt-4 font-extrabold text-slate-950">Observer</h3><p className="mt-2 text-sm leading-6 text-slate-600">Repérer un problème dans son quartier ou sa commune.</p></article>
              <article className="rounded-3xl border border-emerald-100 bg-white p-5 shadow-sm"><span className="text-3xl">📍</span><h3 className="mt-4 font-extrabold text-slate-950">Documenter</h3><p className="mt-2 text-sm leading-6 text-slate-600">Décrire la situation et préciser le lieu, avec GPS facultatif.</p></article>
              <article className="rounded-3xl border border-emerald-100 bg-white p-5 shadow-sm"><span className="text-3xl">🌱</span><h3 className="mt-4 font-extrabold text-slate-950">Suivre</h3><p className="mt-2 text-sm leading-6 text-slate-600">Retrouver ses alertes et consulter leur état d’avancement.</p></article>
            </div>
          </div>
        </section>

        <section className="home-section order-7 bg-white">
          <div className="home-container">
            <div className="mb-8 max-w-3xl">
              <p className="home-eyebrow text-emerald-700">Ancrage territorial</p>
              <h2 className="home-title mt-3">Une plateforme au service des territoires</h2>
              <p className="home-copy mt-3">Depuis Sédhiou, Signal-Moi rapproche les citoyens, les communautés et les acteurs locaux autour des préoccupations du quotidien. La carte affiche les signalements publics géolocalisés sur le territoire, avec leur catégorie et leur état d’avancement.</p>
            </div>
            <div className="grid items-stretch gap-6 lg:grid-cols-[1.15fr_.85fr]">
              <div className="min-w-0">
                <HomepageTerritoryMap />
                <div className="flex flex-wrap items-center justify-between gap-2 rounded-b-2xl border-x border-b border-slate-200 bg-white px-4 py-3 text-sm">
                  <span className="font-semibold text-slate-800">📍 Sédhiou, Sénégal</span>
                  <Link href="/signalements" className="font-semibold text-emerald-700 hover:text-emerald-900">Explorer tous les signalements ↗</Link>
                </div>
              </div>
              <div className="flex flex-col justify-between rounded-3xl border border-emerald-100 bg-emerald-50 p-6 sm:p-8">
                <div><span className="flex h-12 w-12 items-center justify-center rounded-2xl bg-white text-2xl shadow-sm">🧭</span><p className="mt-5 text-xs font-bold uppercase tracking-[.18em] text-emerald-800">Territoire de référence</p><h3 className="mt-2 text-2xl font-extrabold text-slate-950">Sédhiou</h3><p className="mt-3 text-sm leading-7 text-slate-700">Visualisez les informations territoriales et les observations environnementales disponibles dans l’observatoire Signal-Moi Vert.</p></div>
                <div className="mt-7 flex flex-col gap-3">
                  <Link href="/vert/observatoire-territoire" className="inline-flex min-h-12 items-center justify-center rounded-xl bg-emerald-700 px-5 py-3 text-center font-bold text-white transition hover:bg-emerald-800">Consulter l’observatoire territorial →</Link>
                  <Link href="/signalements" className="inline-flex min-h-11 items-center justify-center rounded-xl border border-emerald-200 bg-white px-5 py-3 text-center font-semibold text-emerald-900 transition hover:bg-emerald-100">Explorer les signalements</Link>
                </div>
                <p className="mt-4 text-xs leading-5 text-slate-500">Les positions sont volontairement approximées pour protéger la vie privée. Les données sont actualisées automatiquement.</p>
              </div>
            </div>
          </div>
        </section>

        <section className="home-section order-9 bg-white">
          <div className="home-container">
            <div className="home-panel grid items-center gap-6 border-emerald-200 bg-emerald-50/80 p-6 md:grid-cols-[1.2fr_0.8fr] md:p-8">
              <div>
                <p className="home-eyebrow text-emerald-700">Application mobile</p>
                <h2 className="home-title mt-3">Télécharger Signal-Moi sur téléphone</h2>
                <p className="home-copy mt-3 max-w-2xl text-slate-700">
                  Installez l'application depuis votre navigateur pour signaler plus vite, partager la position GPS et lancer un live en cas d'urgence.
                </p>
              </div>
              <div className="flex flex-col gap-3 sm:flex-row md:justify-end">
                <Link href="/download" className="inline-flex min-h-[48px] w-full items-center justify-center rounded-2xl bg-emerald-600 px-6 py-3 font-bold text-white shadow-sm transition hover:bg-emerald-700 sm:w-auto">
                  Choisir ma version <span aria-hidden="true" className="ml-2">→</span>
                </Link>
              </div>
            </div>
          </div>
        </section>

        <section className="home-section order-4 border-b border-slate-200 bg-white">
          <div className="home-container">
            <div className="mb-8 max-w-2xl">
              <p className="home-eyebrow text-emerald-700">Accès à la plateforme</p>
              <h2 className="home-title mt-3">Un espace adapté à chaque acteur</h2>
              <p className="home-copy mt-3">Les citoyens contribuent au signalement. Les équipes habilitées assurent le traitement et le suivi depuis leurs espaces sécurisés.</p>
            </div>
            <div className="card-stagger grid max-w-4xl gap-5 md:grid-cols-2">
              {actionCards.map((item, index) => (
                item.restricted ? (
                  <article key={item.title} style={{ '--card-index': index }} className="home-panel interactive-card border-slate-200 bg-slate-50 p-6">
                    <p className="text-sm font-semibold uppercase tracking-wide text-slate-600">{item.title}</p>
                    <p className="mt-3 text-lg font-bold text-slate-950">{item.text}</p>
                    <span className="mt-5 inline-block text-sm font-semibold text-slate-500">Acces securise</span>
                  </article>
                ) : (
                  <Link key={item.title} href={item.href} style={{ '--card-index': index }} className="home-panel interactive-card group border-slate-200 bg-white p-6 transition hover:border-emerald-300 hover:bg-emerald-50">
                    <p className="text-sm font-semibold uppercase tracking-wide text-emerald-700">{item.title}</p>
                    <p className="mt-3 text-lg font-bold text-slate-950 group-hover:text-emerald-900">{item.text}</p>
                    <span className="mt-5 inline-block text-sm font-semibold text-slate-700">Ouvrir →</span>
                  </Link>
                )
              ))}
            </div>
          </div>
        </section>

        <section className="home-section order-5 bg-slate-50">
          <div className="home-container">
            <div className="grid min-w-0 gap-8 lg:grid-cols-[minmax(0,0.8fr)_minmax(0,1.2fr)]">
              <div className="min-w-0">
                <p className="home-eyebrow text-emerald-700">Une démarche collective</p>
                <h2 className="home-title mt-3">De l’alerte à l’action, dans un même parcours.</h2>
                <p className="home-copy mt-4">Chaque signalement rassemble les informations utiles: description, localisation, pièces jointes et suivi. Les équipes peuvent alors prioriser sans perdre de temps.</p>
              </div>
              <div className="card-stagger grid min-w-0 gap-4 md:grid-cols-3">
                {features.map((feature, index) => (
                  <article key={feature.title} style={{ '--card-index': index }} className="home-panel interactive-card border-slate-200 bg-white p-5 shadow-sm">
                    <div className="text-sm font-black text-emerald-700">{feature.icon}</div>
                    <h3 className="mt-4 text-lg font-bold text-slate-950">{feature.title}</h3>
                    <p className="mt-2 text-sm leading-6 text-slate-600">{feature.text}</p>
                  </article>
                ))}
              </div>
            </div>
          </div>
        </section>

        <section className="home-section order-6 bg-white">
          <div className="home-container">
            <div className="grid min-w-0 gap-8 lg:grid-cols-2">
              <div className="home-panel min-w-0 border-slate-200 p-6 sm:p-8">
                <p className="home-eyebrow text-slate-500">Simple et guidé</p>
                <h2 className="home-title mt-3 text-2xl">Signaler en moins de quelques minutes</h2>
                <div className="mt-6 space-y-4">
                  {['Choisir le type d’incident', 'Décrire ce qui se passe', 'Ajouter une photo, vidéo ou un live', 'Confirmer la localisation à Sédhiou', 'Suivre le traitement du dossier'].map((step, index) => (
                    <div key={step} className="flex gap-4 border-t border-slate-100 pt-4">
                      <span className="flex h-8 w-8 shrink-0 items-center justify-center bg-slate-950 text-sm font-bold text-white">{index + 1}</span>
                      <p className="font-medium text-slate-800">{step}</p>
                    </div>
                  ))}
                </div>
              </div>
              <div className="home-panel min-w-0 border-emerald-200 bg-emerald-50 p-6 sm:p-8">
                <p className="home-eyebrow text-emerald-700">Priorités locales</p>
                <h2 className="home-title mt-3 text-2xl">Des données utiles pour Sédhiou</h2>
                <p className="home-copy mt-4 text-slate-700">Les tableaux de bord aident à repérer les zones récurrentes, les urgences de sécurité et les besoins d’intervention. Les statistiques d’âge ignorent les profils sans date de naissance afin de garder des analyses propres.</p>
                <div className="mt-6 grid gap-3 sm:grid-cols-2">
                  {['Sécurité publique', 'Voirie et éclairage', 'Incidents urgents', 'Actions communautaires'].map((item) => (
                    <div key={item} className="border border-emerald-200 bg-white px-4 py-3 text-sm font-semibold text-slate-800">{item}</div>
                  ))}
                </div>
              </div>
            </div>
          </div>
        </section>

        {/* Blog */}
        <section className="home-section order-8 bg-slate-50">
          <div className="home-container">
            <div className="mb-8 flex flex-col gap-4 lg:flex-row lg:items-end lg:justify-between">
              <div className="min-w-0">
                <p className="home-eyebrow text-emerald-700">Ressources & actualités</p>
                <h2 className="home-title mt-2">Le journal de Signal-Moi</h2>
                <p className="home-copy mt-1 text-sm">Actualités, guides pratiques et témoignages de notre communauté</p>
              </div>
              <div className="flex min-w-0 flex-col gap-2 text-sm text-gray-500 sm:flex-row sm:items-center">
                <span className="hidden sm:inline">Filtrer :</span>
                <div className="flex flex-wrap gap-1">
                  {blogCategories.map((tab) => (
                    <button
                      key={tab}
                      onClick={() => setActiveFilter(tab)}
                      className={`rounded-full px-3 py-1.5 text-sm font-medium transition ${activeFilter === tab ? 'bg-emerald-600 text-white shadow-sm' : 'border border-slate-200 bg-white text-slate-700 hover:bg-emerald-50'}`}>
                      {tab}
                    </button>
                  ))}
                </div>
              </div>
              <Link href="/blog" className="font-bold text-emerald-700 hover:text-emerald-900">Voir tous les articles →</Link>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
              {filteredPosts.slice(0,3).map((p) => (
                <BlogCard key={p.href} {...p} />
              ))}
            </div>

            <div className="mt-8 grid grid-cols-1 md:grid-cols-2 gap-6">
              {filteredPosts.slice(3,5).map((p) => (
                <BlogCard key={p.href} {...p} />
              ))}
            </div>

            <div className="mt-8 text-center">
              <p className="text-sm text-gray-600">Recevez nos Actualités — Abonnez-vous à notre newsletter pour rester informé des dernières actualités et guides</p>
              <div className="mt-4 flex justify-center">
                <Link href="/newsletter" className="inline-flex min-h-11 items-center justify-center rounded-full bg-emerald-600 px-6 py-2 font-semibold text-white transition hover:bg-emerald-700">S'abonner</Link>
              </div>
            </div>
          </div>
        </section>

        {/* Community CTA */}
        <section className="order-10 px-4 pb-6 pt-2 sm:px-6 sm:pb-10">
          <div className="home-container rounded-3xl bg-gradient-to-r from-emerald-600 to-teal-600 px-6 py-12 text-center text-white shadow-xl sm:px-10 sm:py-14">
            <h2 className="text-3xl font-bold tracking-tight sm:text-4xl">Rejoignez notre communauté</h2>
            <p className="mx-auto mb-8 mt-4 max-w-2xl text-base leading-7 text-emerald-50 sm:text-lg">Des milliers de citoyens engagés améliorent déjà leur quartier ensemble.</p>

            <div className="flex flex-col gap-4 md:flex-row md:justify-center">
              <Link href={user ? ( ["admin", "administrateur"].includes(String(user.role || "").toLowerCase()) ? "/admin/dashboard" : ["commissariat", "commissaire", "police", "policier", "gendarmerie", "force_ordre"].includes(String(user.role || "").toLowerCase()) ? "/police/dashboard" : ["collaborateur", "collaborator"].includes(String(user.role || "").toLowerCase()) ? "/collaborator/dashboard" : "/citizen/dashboard") : "/register"} className="inline-flex min-h-12 w-full items-center justify-center rounded-xl bg-white px-6 py-3 font-semibold text-teal-700 transition hover:bg-emerald-50 md:w-auto">
                {user ? "Accéder à mon espace" : "Rejoindre Signal-Moi"} <span aria-hidden="true" className="ml-2">→</span>
              </Link>
            </div>
          </div>
        </section>
      </main>
      {showFirstVisitSetup && (
        <div className="fixed inset-0 z-[100] flex items-center justify-center bg-slate-950/75 p-4 backdrop-blur-sm" role="presentation">
          <section role="dialog" aria-modal="true" aria-labelledby="first-visit-title" className="relative w-full max-w-lg rounded-3xl border border-emerald-100 bg-white p-6 shadow-2xl sm:p-8">
            <button type="button" onClick={finishFirstVisitSetup} className="absolute right-4 top-4 flex h-9 w-9 items-center justify-center rounded-full bg-slate-100 text-xl text-slate-600 hover:bg-slate-200" aria-label="Fermer">×</button>
            <p className="text-xs font-extrabold uppercase tracking-[.18em] text-emerald-700">Bienvenue sur Signal-Moi</p>
            <h2 id="first-visit-title" className="mt-2 pr-8 text-2xl font-extrabold tracking-tight text-slate-950">Préparons votre expérience</h2>
            <div className="mt-5 flex items-center gap-2" aria-label={`Étape ${setupStep + 1} sur 3`}>
              {[0,1,2].map((step) => <span key={step} className={`h-1.5 flex-1 rounded-full ${step <= setupStep ? 'bg-emerald-600' : 'bg-slate-200'}`} />)}
            </div>
            {setupStep === 0 && (
              <div className="mt-6">
                <div className="flex h-14 w-14 items-center justify-center rounded-2xl bg-emerald-100 text-3xl">📲</div>
                <h3 className="mt-4 text-lg font-bold text-slate-900">1. Installer l’application mobile</h3>
                <p className="mt-2 text-sm leading-6 text-slate-600">Retrouvez Signal-Moi plus facilement sur votre téléphone et accédez rapidement aux signalements.</p>
                <div className="mt-5 flex flex-col gap-3 sm:flex-row">
                  <button type="button" onClick={handleSetupInstall} className="min-h-12 flex-1 rounded-xl bg-emerald-700 px-5 py-3 font-bold text-white hover:bg-emerald-800">Installer l’application</button>
                  <button type="button" onClick={() => setSetupStep(1)} className="min-h-12 rounded-xl border border-slate-200 px-5 py-3 font-semibold text-slate-700">Continuer sans installer</button>
                </div>
              </div>
            )}
            {setupStep === 1 && (
              <div className="mt-6">
                <div className="flex h-14 w-14 items-center justify-center rounded-2xl bg-sky-100 text-3xl">📍</div>
                <h3 className="mt-4 text-lg font-bold text-slate-900">2. Activer la localisation</h3>
                <p className="mt-2 text-sm leading-6 text-slate-600">Votre position aide à situer précisément un signalement. Elle n’est demandée qu’avec votre accord et vous gardez le choix de la partager.</p>
                {locationMessage && <p role="status" className="mt-3 text-sm text-slate-600">{locationMessage}</p>}
                <div className="mt-5 flex flex-col gap-3 sm:flex-row">
                  <button type="button" onClick={() => { requestHomepageLocation(); setSetupStep(2) }} disabled={locationStatus === 'loading'} className="min-h-12 flex-1 rounded-xl bg-emerald-700 px-5 py-3 font-bold text-white hover:bg-emerald-800 disabled:opacity-60">Autoriser la localisation</button>
                  <button type="button" onClick={() => setSetupStep(2)} className="min-h-12 rounded-xl border border-slate-200 px-5 py-3 font-semibold text-slate-700">Plus tard</button>
                </div>
              </div>
            )}
            {setupStep === 2 && (
              <div className="mt-6">
                <div className="flex h-14 w-14 items-center justify-center rounded-2xl bg-amber-100 text-3xl">🔔</div>
                <h3 className="mt-4 text-lg font-bold text-slate-900">3. Activer les notifications</h3>
                <p className="mt-2 text-sm leading-6 text-slate-600">Recevez les informations et mises à jour utiles de Signal-Moi. Votre navigateur vous demandera votre accord.</p>
                {notificationSetupMessage && <p role="status" className="mt-3 text-sm text-slate-600">{notificationSetupMessage}</p>}
                <div className="mt-5 flex flex-col gap-3 sm:flex-row">
                  <button type="button" onClick={handleSetupNotifications} className="min-h-12 flex-1 rounded-xl bg-emerald-700 px-5 py-3 font-bold text-white hover:bg-emerald-800">Autoriser les notifications</button>
                  <button type="button" onClick={finishFirstVisitSetup} className="min-h-12 rounded-xl border border-slate-200 px-5 py-3 font-semibold text-slate-700">Terminer</button>
                </div>
                {notificationSetupMessage && <button type="button" onClick={finishFirstVisitSetup} className="mt-3 w-full text-sm font-semibold text-emerald-800 underline">Continuer vers le site</button>}
              </div>
            )}
            <p className="mt-6 text-center text-xs leading-5 text-slate-500">Ces autorisations sont facultatives. Vous pouvez les refuser ou les activer plus tard dans les paramètres de votre appareil.</p>
            <button type="button" onClick={finishFirstVisitSetup} className="mt-3 w-full text-sm font-medium text-slate-500 underline underline-offset-4">Passer cette configuration</button>
          </section>
        </div>
      )}
      {showIOSInstallHelp && (
        <div className="ios-install-backdrop" onMouseDown={(event) => { if (event.target === event.currentTarget) setShowIOSInstallHelp(false) }}>
          <section role="dialog" aria-modal="true" aria-labelledby="ios-install-title" className="ios-install-dialog" onKeyDown={(event) => { if (event.key === 'Escape') setShowIOSInstallHelp(false) }}>
            <button type="button" onClick={() => setShowIOSInstallHelp(false)} className="ios-install-close" aria-label="Fermer">×</button>
            <div className="ios-install-icon" aria-hidden="true">＋</div>
            <p className="home-eyebrow text-emerald-700">Installation sur iPhone</p>
            <h2 id="ios-install-title" className="mt-3 text-2xl font-extrabold tracking-tight text-slate-950">Ajoutez Signal-Moi à votre écran d’accueil</h2>
            <p className="mt-3 text-sm leading-6 text-slate-600">Dans Safari, suivez ces deux étapes pour retrouver Signal-Moi comme une application.</p>
            <ol className="ios-install-steps">
              <li><span>1</span><div><strong>Ouvrez le menu Partager</strong><p>Appuyez sur le carré avec la flèche vers le haut, dans Safari.</p></div></li>
              <li><span>2</span><div><strong>Choisissez « Sur l’écran d’accueil »</strong><p>Appuyez sur « Ajouter » en haut à droite pour terminer.</p></div></li>
            </ol>
            <button type="button" onClick={() => setShowIOSInstallHelp(false)} className="ios-install-done">Compris</button>
          </section>
        </div>
      )}
      <Chatbot />
    </>
  )
}

