'use client'
import { useState, useEffect } from 'react'
import Head from 'next/head'
import { motion } from 'framer-motion'
import { toast } from 'react-toastify'
import { API_BASE } from '../../config/api'
import { useAuth } from '../../context/AuthContext'
import html2canvas from 'html2canvas'
import jsPDF from 'jspdf'
import { LineChart, Line, BarChart, Bar, PieChart, Pie, Cell, XAxis, YAxis, CartesianGrid, Tooltip, Legend, ResponsiveContainer } from 'recharts'

const COLORS = ['#6366f1', '#06b6d4', '#f97316', '#10b981', '#f59e0b', '#ef4444', '#8b5cf6', '#14b8a6']
const resolveLogoUrl = (url) => {
  if (!url) return null
  if (url.startsWith('data:') || url.startsWith('http')) return url
  if (url.startsWith('/uploads/')) return `${API_BASE}${url}`
  return url
}
const normalizeRole = (role) => {
  const value = String(role || '').trim().toLowerCase()
  if (['admin', 'administrateur'].includes(value)) return 'admin'
  if (['collaborateur', 'collaborator'].includes(value)) return 'collaborateur'
  return value
}
const formatNumber = (value) => new Intl.NumberFormat('fr-FR').format(Number(value || 0))
const TYPE_LABELS = { probleme_eclairage: 'Éclairage public', nid_de_poule: 'Nid-de-poule', autre: 'Autre' }
const TYPE_ICONS = {
  violence: '🔴',
  vol: '🎒',
  probleme_eclairage: '💡',
  nid_de_poule: '⛳',
  incendie: '🔥',
  accident: '🚗',
  bruit: '🔊',
  autre: '❓'
}

export default function Statistics() {
  const { user, loading: authLoading } = useAuth()
  const [loading, setLoading] = useState(true)
  const [data, setData] = useState(null)
  const [exportData, setExportData] = useState(null)
  const [filters, setFilters] = useState({
    startDate: new Date(new Date().setMonth(new Date().getMonth() - 3)).toISOString().split('T')[0],
    endDate: new Date().toISOString().split('T')[0],
    type: 'all'
  })
  const [logo, setLogo] = useState(null)
  const [company, setCompany] = useState({ name: 'Signal-Moi', address: 'Sédhiou, Sénégal' })

  useEffect(() => {
    if (authLoading) return
    const role = normalizeRole(user?.role)
    if (!user || !['admin', 'collaborateur'].includes(role)) {
      toast.error('Acces refuse')
      setLoading(false)
      return
    }
    fetchStatistics()
    fetchConfig()
  }, [user, authLoading, filters])

  const fetchConfig = async () => {
    try {
      // Récupérer le logo et config depuis la BD (logo déjà en format data:image/...;base64,...)
      const configRes = await fetch(`${API_BASE}/api/auth/site-config`)
      if (configRes.ok) {
        const config = await configRes.json()
        if (config.logoUrl) {
          setLogo(resolveLogoUrl(config.logoUrl))
        }
        setCompany({
          name: config.siteName || 'Signal-Moi',
          address: config.address || 'Sédhiou, Sénégal'
        })
      }
    } catch (err) {
      console.warn('⚠️  Erreur lors du chargement de la config:', err)
    }
  }

  const fetchStatistics = async () => {
    try {
      setLoading(true)
      const token = typeof window !== 'undefined' ? localStorage.getItem('token') : null
      if (!token) {
        toast.error('❌ Auth token manquant — veuillez vous reconnecter')
        setLoading(false)
        return
      }

      const fetchOpts = {
        credentials: 'include',
        headers: { Authorization: `Bearer ${token}`, 'Accept': 'application/json' }
      }
      const apiGet = async (url, fallback) => {
        const response = await fetch(url, fetchOpts)
        const payload = await response.json().catch(() => ({}))
        if (!response.ok || payload.error) {
          console.warn('[Statistics] Endpoint indisponible:', url, payload.error || response.status)
          return fallback
        }
        return payload
      }

      const [overview, byType, byMonth, byGender, byAge, exportDat] = await Promise.all([
        apiGet(`${API_BASE}/api/statistics/overview`, { success: true, totalSignalements: 0, statusDistribution: [], topTypes: [], priorityDistribution: [], monthlyTrend: [] }),
        apiGet(`${API_BASE}/api/statistics/by-type`, { success: true, data: [] }),
        apiGet(`${API_BASE}/api/statistics/by-month?year=${new Date().getFullYear()}`, { success: true, data: [] }),
        apiGet(`${API_BASE}/api/statistics/by-gender`, { success: true, data: [] }),
        apiGet(`${API_BASE}/api/statistics/by-age`, { success: true, data: [] }),
        apiGet(`${API_BASE}/api/statistics/export-data?startDate=${filters.startDate}&endDate=${filters.endDate}&type=${filters.type}`, { success: true, stats: {}, signalements: [] })
      ])

      setData({
        overview: overview,
        byType: byType.data || [],
        byMonth: byMonth.data || [],
        byGender: byGender.data || [],
        byAge: byAge.data || []
      })
      setExportData({ ...(exportDat.stats || {}), signalements: exportDat.signalements || [] })
    } catch (error) {
      console.error('Erreur:', error)
      toast.error('❌ Erreur lors du chargement des statistiques')
    } finally {
      setLoading(false)
    }
  }

  const setPeriod = (days) => {
    const end = new Date()
    const start = new Date()
    if (days === 'year') start.setMonth(0, 1)
    else start.setDate(start.getDate() - days)
    setFilters((current) => ({ ...current, startDate: start.toISOString().slice(0, 10), endDate: end.toISOString().slice(0, 10) }))
  }

  const downloadCSV = () => {
    const rows = exportData?.signalements || []
    if (!rows.length) return toast.info('Aucune donnée à exporter pour cette période.')
    const columns = [
      ['titre', 'Titre'], ['type', 'Type'], ['statut', 'Statut'],
      ['userName', 'Déclarant'], ['created_at', 'Date']
    ]
    const escape = (value) => '"' + String(value ?? '').replace(/"/g, '""') + '"'
    const csv = '\uFEFF' + [columns.map(([, label]) => escape(label)).join(';'),
      ...rows.map((row) => columns.map(([key]) => escape(row[key])).join(';'))].join('\r\n')
    const url = URL.createObjectURL(new Blob([csv], { type: 'text/csv;charset=utf-8;' }))
    const link = document.createElement('a')
    link.href = url
    link.download = `Signal-Moi-statistiques-${new Date().toISOString().slice(0, 10)}.csv`
    link.click()
    URL.revokeObjectURL(url)
  }

  const downloadPDF = async () => {
    try {
      const token = typeof window !== 'undefined' ? localStorage.getItem('token') : null
      if (!token) {
        toast.error('Veuillez vous reconnecter pour télécharger le rapport.')
        return
      }
      const role = normalizeRole(user?.role)
      const endpoint = role === 'collaborateur'
        ? '/api/collaborator/statistics/export?format=pdf'
        : '/api/admin/statistics/export?format=pdf'
      toast.info('Préparation du rapport PDF complet…')
      const response = await fetch(`${API_BASE}${endpoint}`, {
        headers: { Authorization: `Bearer ${token}`, Accept: 'application/pdf' }
      })
      if (!response.ok) {
        const payload = await response.json().catch(() => ({}))
        throw new Error(payload.error || 'Génération du PDF impossible')
      }
      const blob = await response.blob()
      if (!blob.size) throw new Error('Le rapport généré est vide')
      const url = URL.createObjectURL(blob)
      const link = document.createElement('a')
      link.href = url
      link.download = `Signal-Moi-rapport-complet-${new Date().toISOString().slice(0, 10)}.pdf`
      document.body.appendChild(link)
      link.click()
      link.remove()
      window.setTimeout(() => URL.revokeObjectURL(url), 1500)
      toast.success('Rapport PDF complet téléchargé.')
    } catch (error) {
      console.error('Erreur PDF:', error)
      toast.error(error.message || 'Erreur lors de la génération du PDF')
    }
  }

  if (authLoading) {
    return (
      <div className="min-h-screen bg-slate-50 pt-24 flex items-center justify-center">
        <div className="animate-spin rounded-full h-12 w-12 border-b-2 border-indigo-600"></div>
      </div>
    )
  }

  if (!user || !['admin', 'collaborateur'].includes(normalizeRole(user.role))) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-gray-50">
        <div className="text-center">
          <div className="text-6xl mb-4">🔒</div>
          <h1 className="text-2xl font-bold text-gray-900">Accès refusé</h1>
          <p className="text-gray-600">Seuls les administrateurs et collaborateurs peuvent accéder à cette page.</p>
        </div>
      </div>
    )
  }

  return (
    <>
      <Head>
        <title>Statistiques - Signal-Moi Admin</title>
        <meta name="description" content="Statistiques détaillées des signalements" />
      </Head>

      <main className="min-h-screen bg-slate-50 pt-20 pb-12">
        <div className="mx-auto max-w-[1440px] px-3 sm:px-5 lg:px-8">
          {/* Header */}
          <div className="mb-6 overflow-hidden rounded-3xl bg-gradient-to-r from-slate-950 via-indigo-950 to-indigo-800 p-5 text-white shadow-xl sm:p-8">
            <div className="flex flex-col justify-between gap-5 md:flex-row md:items-center">
              <div><p className="mb-2 text-xs font-bold uppercase tracking-[.22em] text-indigo-200">Pilotage · données citoyennes</p>
                <h1 className="text-2xl font-black tracking-tight sm:text-4xl">Tableau de bord statistique</h1>
                <p className="mt-2 max-w-2xl text-sm leading-6 text-indigo-100">Suivez l’évolution des signalements, les délais de traitement et les tendances pour mieux orienter les interventions.</p>
              </div>
              <div className="flex flex-wrap gap-2">
                <button onClick={fetchStatistics} disabled={loading} className="rounded-xl border border-white/30 bg-white/10 px-4 py-3 text-sm font-bold text-white hover:bg-white/20 disabled:opacity-50">{loading ? 'Actualisation…' : '↻ Actualiser'}</button>
                <button onClick={downloadPDF} className="rounded-xl bg-white px-4 py-3 text-sm font-extrabold text-indigo-900 shadow hover:bg-indigo-50">↓ Rapport PDF</button>
              </div>
            </div>
          </div>

          {/* Filtres */}
          <div className="mb-6 rounded-2xl border border-slate-200 bg-white p-4 shadow-sm sm:p-6">
            <div className="mb-4 flex flex-wrap items-center justify-between gap-3"><div><h2 className="text-base font-extrabold text-slate-900">Période d’analyse</h2><p className="text-xs text-slate-500">Les indicateurs détaillés suivent les filtres ci-dessous.</p></div>
              <div className="flex flex-wrap gap-2">
                <button onClick={() => setPeriod(7)} className="rounded-lg border border-slate-200 px-3 py-2 text-xs font-bold text-slate-700 hover:border-indigo-400 hover:text-indigo-700">7 jours</button>
                <button onClick={() => setPeriod(30)} className="rounded-lg border border-slate-200 px-3 py-2 text-xs font-bold text-slate-700 hover:border-indigo-400 hover:text-indigo-700">30 jours</button>
                <button onClick={() => setPeriod(90)} className="rounded-lg border border-slate-200 px-3 py-2 text-xs font-bold text-slate-700 hover:border-indigo-400 hover:text-indigo-700">90 jours</button>
                <button onClick={() => setPeriod('year')} className="rounded-lg border border-slate-200 px-3 py-2 text-xs font-bold text-slate-700 hover:border-indigo-400 hover:text-indigo-700">Cette année</button>
              </div>
            </div>
            <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4 mb-2">
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-2">Date de début</label>
                <input
                  type="date"
                  value={filters.startDate}
                  onChange={(e) => setFilters({ ...filters, startDate: e.target.value })}
                  className="w-full border border-gray-300 rounded-lg px-3 py-2 text-sm focus:ring-2 focus:ring-indigo-600"
                />
              </div>
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-2">Date de fin</label>
                <input
                  type="date"
                  value={filters.endDate}
                  onChange={(e) => setFilters({ ...filters, endDate: e.target.value })}
                  className="w-full border border-gray-300 rounded-lg px-3 py-2 text-sm focus:ring-2 focus:ring-indigo-600"
                />
              </div>
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-2">Type de signalement</label>
                <select
                  value={filters.type}
                  onChange={(e) => setFilters({ ...filters, type: e.target.value })}
                  className="w-full border border-gray-300 rounded-lg px-3 py-2 text-sm focus:ring-2 focus:ring-indigo-600"
                >
                  <option value="all">Tous les types</option>
                  {Object.entries(TYPE_ICONS).map(([key]) => (
                    <option key={key} value={key}>{key.replace(/_/g, ' ')}</option>
                  ))}
                </select>
              </div>
              <div className="flex items-end">
                <div className="grid w-full grid-cols-2 gap-2">
                  <button onClick={downloadPDF} className="rounded-xl bg-indigo-600 py-3 text-sm font-bold text-white transition hover:bg-indigo-700">↓ PDF</button>
                  <button onClick={downloadCSV} className="rounded-xl border border-indigo-200 bg-indigo-50 py-3 text-sm font-bold text-indigo-800 transition hover:bg-indigo-100">↓ CSV</button>
                </div>
              </div>
            </div>
          </div>

          {/* Rapport */}
          <div id="statistics-report" className="space-y-8 rounded-3xl border border-slate-200 bg-white p-4 shadow-sm sm:p-7 lg:p-9">
            {/* Logo et titre */}
            <div className="border-b-2 border-indigo-600 pb-6">
              <div className="flex items-center gap-4 mb-4">
                {logo && (
                  <img src={logo} alt="Logo" className="h-12 w-12 object-contain rounded" />
                )}
                <div>
                  <h2 className="text-2xl font-bold text-gray-900">{company.name}</h2>
                  <p className="text-sm text-gray-600">{company.address}</p>
                </div>
              </div>
              <p className="text-xs text-gray-500">Rapport généré: {new Date().toLocaleDateString('fr-FR')}</p>
            </div>

            {loading ? (
              <div className="flex justify-center py-12">
                <div className="animate-spin rounded-full h-12 w-12 border-b-2 border-indigo-600"></div>
              </div>
            ) : data ? (
              <>
                {/* Statistiques globales */}
                <div>
                  <h3 className="text-xl font-bold text-gray-900 mb-4">📈 Vue d'ensemble</h3>
                  <div className="grid grid-cols-2 gap-3 xl:grid-cols-4 sm:gap-4">
                    <div className="rounded-2xl border border-indigo-100 bg-gradient-to-br from-indigo-50 to-white p-4 sm:p-5">
                      <p className="text-sm text-gray-600">Total de signalements</p>
                      <p className="text-3xl font-bold text-indigo-600">{formatNumber(data.overview?.totalSignalements)}</p>
                    </div>
                    <div className="rounded-2xl border border-emerald-100 bg-gradient-to-br from-emerald-50 to-white p-4 sm:p-5">
                      <p className="text-sm text-gray-600">Traités</p>
                      <p className="text-3xl font-bold text-emerald-600">{formatNumber(data.overview?.statusDistribution?.find(s => s.statut === 'traite')?.count)}</p>
                    </div>
                    <div className="rounded-2xl border border-amber-100 bg-gradient-to-br from-amber-50 to-white p-4 sm:p-5">
                      <p className="text-sm text-gray-600">En cours</p>
                      <p className="text-3xl font-bold text-amber-600">{formatNumber(data.overview?.statusDistribution?.find(s => s.statut === 'en_cours')?.count)}</p>
                    </div>
                    <div className="rounded-2xl border border-rose-100 bg-gradient-to-br from-rose-50 to-white p-4 sm:p-5">
                      <p className="text-sm text-gray-600">Urgents</p>
                      <p className="text-3xl font-bold text-rose-600">{formatNumber(data.overview?.priorityDistribution?.find(p => p.priorite === 'urgente')?.count)}</p>
                    </div>
                  </div>
                </div>

                {/* Graphique par type */}
                {data.byType.length > 0 && (
                  <div>
                    <h3 className="text-xl font-bold text-gray-900 mb-4">📋 Signalements par type</h3>
                    <ResponsiveContainer width="100%" height={300}>
                      <BarChart data={data.byType}>
                        <CartesianGrid strokeDasharray="3 3" />
                        <XAxis dataKey="type" interval={0} angle={-18} textAnchor="end" height={58} tick={{ fontSize: 11 }} />
                        <YAxis />
                        <Tooltip />
                        <Bar dataKey="count" fill="#6366f1" />
                      </BarChart>
                    </ResponsiveContainer>
                    <table className="w-full mt-4 text-sm">
                      <thead className="bg-slate-100 text-xs uppercase tracking-wide text-slate-600">
                        <tr>
                          <th className="px-4 py-2 text-left">Type</th>
                          <th className="px-4 py-2 text-right">Nombre</th>
                          <th className="px-4 py-2 text-right">Pourcentage</th>
                        </tr>
                      </thead>
                      <tbody>
                        {data.byType.map((t, i) => (
                          <tr key={i} className="border-b border-slate-100 transition hover:bg-slate-50">
                            <td className="px-4 py-3">{TYPE_ICONS[t.type] || '❓'} {t.type}</td>
                            <td className="px-4 py-3 text-right tabular-nums">{t.count}</td>
                            <td className="px-4 py-2 text-right">
                              {data.overview?.totalSignalements ? ((t.count / data.overview.totalSignalements) * 100).toFixed(1) : '0.0'}%
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}

                {/* Graphique par mois */}
                {data.byMonth.length > 0 && (
                  <div>
                    <h3 className="text-xl font-bold text-gray-900 mb-4">📅 Tendance mensuelle</h3>
                    <ResponsiveContainer width="100%" height={300}>
                      <LineChart data={data.byMonth}>
                        <CartesianGrid strokeDasharray="3 3" />
                        <XAxis dataKey="month" />
                        <YAxis />
                        <Tooltip />
                        <Line type="monotone" dataKey="total" stroke="#6366f1" strokeWidth={2} />
                      </LineChart>
                    </ResponsiveContainer>
                  </div>
                )}

                {/* Graphique par sexe */}
                {data.byGender.length > 0 && (
                  <div>
                    <h3 className="text-xl font-bold text-gray-900 mb-4">👥 Répartition par sexe</h3>
                    <ResponsiveContainer width="100%" height={300}>
                      <PieChart>
                        <Pie
                          data={data.byGender}
                          dataKey="count"
                          nameKey="genre"
                          cx="50%"
                          cy="50%"
                          outerRadius={100}
                          label
                        >
                          {data.byGender.map((_, index) => (
                            <Cell key={`cell-${index}`} fill={COLORS[index % COLORS.length]} />
                          ))}
                        </Pie>
                        <Tooltip />
                      </PieChart>
                    </ResponsiveContainer>
                  </div>
                )}

                {/* Graphique par âge */}
                {data.byAge.length > 0 && (
                  <div>
                    <h3 className="text-xl font-bold text-gray-900 mb-4">🎂 Répartition par âge</h3>
                    <ResponsiveContainer width="100%" height={300}>
                      <BarChart data={data.byAge}>
                        <CartesianGrid strokeDasharray="3 3" />
                        <XAxis dataKey="age_group" angle={-45} textAnchor="end" height={80} />
                        <YAxis />
                        <Tooltip />
                        <Bar dataKey="count" fill="#06b6d4" />
                      </BarChart>
                    </ResponsiveContainer>
                  </div>
                )}

                {/* Tableau détaillé */}
                {exportData?.signalements && exportData.signalements.length > 0 && (
                  <div>
                    <h3 className="text-xl font-bold text-gray-900 mb-4">📄 Liste détaillée</h3>
                    <div className="overflow-x-auto">
                      <table className="w-full text-sm">
                        <thead className="bg-gray-100">
                          <tr>
                            <th className="whitespace-nowrap px-4 py-3 text-left">Titre</th>
                            <th className="px-4 py-2 text-left">Type</th>
                            <th className="px-4 py-2 text-left">Statut</th>
                            <th className="px-4 py-2 text-left">Déclarant</th>
                            <th className="px-4 py-2 text-left">Date</th>
                          </tr>
                        </thead>
                        <tbody>
                          {exportData.signalements.slice(0, 10).map((s, i) => (
                            <tr key={i} className="border-b">
                              <td className="px-4 py-3 font-semibold">{s.titre}</td>
                              <td className="px-4 py-2">{TYPE_ICONS[s.type] || '❓'} {s.type}</td>
                              <td className="px-4 py-2">{s.statut}</td>
                              <td className="px-4 py-2">{s.userName}</td>
                              <td className="px-4 py-2">{new Date(s.created_at).toLocaleDateString('fr-FR')}</td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                      {exportData.signalements.length > 10 && (
                        <p className="text-xs text-gray-500 mt-2">... et {exportData.signalements.length - 10} autres signalements</p>
                      )}
                    </div>
                  </div>
                )}

                {/* Footer */}
                <div className="border-t-2 border-gray-200 pt-6 text-xs text-gray-500">
                  <p>Rapport confidentiel - Réservé aux administrateurs et collaborateurs</p>
                  <p>© {new Date().getFullYear()} Signal-Moi. Tous droits réservés.</p>
                </div>
              </>
            ) : null}
          </div>
        </div>
      </main>
    </>
  )
}
