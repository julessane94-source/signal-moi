import { useMemo, useState, useEffect } from 'react'
import { useRouter } from 'next/router'
import Link from 'next/link'
import { motion } from 'framer-motion'
import {
  ArrowLeftIcon as ArrowLeft,
  ArrowTopRightOnSquareIcon as ArrowTopRight,
  CheckCircleIcon as CheckCircle,
  ClipboardDocumentIcon as ClipboardDocument,
  HeartIcon as Heart,
  ShieldCheckIcon as ShieldCheck
} from '@heroicons/react/24/outline'

const SUPPORT_PHONE = '+221 77 885 16 91'
const SUPPORT_PHONE_COMPACT = '221778851691'
const SUPPORT_EMAIL = 'julessane94@gmail.com'
const PAYPAL_URL = 'https://paypal.me/julessane94'
const WAVE_MERCHANT_URL = 'https://pay.wave.com/m/M_sn_WALm6CkqL2VK/c/sn/'
const amounts = [2000, 5000, 10000, 25000, 50000]

const paymentMethods = [
  {
    id: 'wave',
    name: 'Wave',
    description: 'Paiement mobile au Sénégal',
    detail: SUPPORT_PHONE,
    logo: '/payments/wave.svg',
    actionLabel: 'Ouvrir Wave',
    url: WAVE_MERCHANT_URL,
    action: 'link',
    accent: 'border-sky-200 bg-sky-50'
  },
  {
    id: 'orange',
    name: 'Orange Money',
    description: 'Paiement mobile au Sénégal',
    detail: SUPPORT_PHONE,
    logo: '/payments/orange-money.svg',
    actionLabel: 'Composer *144#',
    url: 'tel:%2A144%23',
    action: 'link',
    accent: 'border-orange-200 bg-orange-50'
  },
  {
    id: 'paypal',
    name: 'PayPal',
    description: 'Pour les soutiens depuis l’étranger',
    detail: PAYPAL_URL,
    logo: '/payments/paypal.svg',
    actionLabel: 'Ouvrir PayPal',
    url: PAYPAL_URL,
    action: 'link',
    accent: 'border-blue-200 bg-blue-50'
  },
  {
    id: 'bank',
    name: 'Virement bancaire',
    description: 'Demandez les coordonnées bancaires par email',
    detail: SUPPORT_EMAIL,
    logo: null,
    actionLabel: 'Écrire un email',
    url: `mailto:${SUPPORT_EMAIL}?subject=Don%20Signal-Moi&body=Bonjour,%20je%20souhaite%20soutenir%20Signal-Moi.`,
    action: 'link',
    accent: 'border-violet-200 bg-violet-50'
  }
]

export default function Donate() {
  const router = useRouter()
  const [selectedAmount, setSelectedAmount] = useState(10000)
  const [customAmount, setCustomAmount] = useState('')
  const [copied, setCopied] = useState('')

  useEffect(() => {
    if (!router.isReady || !router.query.amount) return
    const amount = Number(router.query.amount)
    if (Number.isFinite(amount) && amount > 0) setCustomAmount(String(amount))
  }, [router.isReady, router.query.amount])

  const activeAmount = useMemo(() => {
    const custom = Number(customAmount)
    return custom > 0 ? custom : selectedAmount
  }, [customAmount, selectedAmount])

  const copyToClipboard = async (value, id) => {
    try {
      await navigator.clipboard.writeText(value)
      setCopied(id)
      window.setTimeout(() => setCopied(''), 1800)
    } catch (error) {
      setCopied('error')
      window.setTimeout(() => setCopied(''), 1800)
    }
  }

  const formatAmount = (value) => Number(value || 0).toLocaleString('fr-FR')

  return (
    <main className="min-h-screen bg-slate-50 pt-20">
      <section className="border-b border-slate-200 bg-white">
        <div className="mx-auto max-w-5xl px-4 py-8 sm:px-6 sm:py-12">
          <Link href="/" className="mb-6 inline-flex items-center gap-2 text-sm font-semibold text-slate-600 transition hover:text-slate-950">
            <ArrowLeft className="h-4 w-4" /> Retour à l’accueil
          </Link>
          <div className="flex items-center gap-2 text-sm font-bold uppercase tracking-wider text-purple-800">
            <Heart className="h-5 w-5" /> Soutien citoyen
          </div>
          <h1 className="mt-3 text-3xl font-black tracking-tight text-slate-950 sm:text-4xl md:text-5xl">Soutenir Signal-Moi</h1>
          <p className="mt-3 max-w-2xl text-base leading-7 text-slate-600 sm:text-lg">
            Votre contribution aide à financer l’hébergement, le stockage et la maintenance de la plateforme. Merci de faire vivre cette initiative citoyenne.
          </p>
        </div>
      </section>

      <section className="mx-auto max-w-5xl px-4 py-7 sm:px-6 sm:py-10">
        <div className="grid gap-6 lg:grid-cols-[0.85fr_1.15fr] lg:items-start">
          <motion.div initial={{ opacity: 0, y: 12 }} animate={{ opacity: 1, y: 0 }} className="min-w-0 rounded-3xl border border-slate-200 bg-white p-5 shadow-sm sm:p-7">
            <h2 className="text-xl font-extrabold text-slate-950 sm:text-2xl">1. Choisir un montant</h2>
            <p className="mt-1 text-sm text-slate-500">Sélectionnez un montant ou saisissez votre contribution.</p>
            <div className="mt-5 grid grid-cols-2 gap-3">
              {amounts.map(amount => (
                <button
                  key={amount}
                  type="button"
                  aria-pressed={activeAmount === amount && !customAmount}
                  onClick={() => { setSelectedAmount(amount); setCustomAmount('') }}
                  className={`min-w-0 rounded-2xl border px-4 py-4 text-left transition focus:outline-none focus:ring-2 focus:ring-purple-300 ${activeAmount === amount && !customAmount ? 'border-purple-500 bg-purple-50 text-purple-900 ring-1 ring-purple-300' : 'border-slate-200 bg-white text-slate-800 hover:border-purple-300 hover:bg-purple-50/50'}`}
                >
                  <span className="block text-xl font-extrabold tabular-nums">{formatAmount(amount)}</span>
                  <span className="mt-1 block text-xs font-semibold text-slate-500">FCFA</span>
                </button>
              ))}
            </div>
            <label htmlFor="custom-donation-amount" className="mt-6 block text-sm font-bold text-slate-700">Autre montant (FCFA)</label>
            <input
              id="custom-donation-amount"
              type="number"
              min="1"
              inputMode="numeric"
              value={customAmount}
              onChange={(event) => setCustomAmount(event.target.value)}
              placeholder="Ex. 15 000"
              className="mt-2 min-w-0 w-full rounded-2xl border border-slate-300 bg-white px-4 py-4 text-lg font-semibold text-slate-900 outline-none transition placeholder:font-normal placeholder:text-slate-400 focus:border-purple-500 focus:ring-4 focus:ring-purple-100"
            />
            <div className="mt-5 rounded-2xl bg-purple-950 p-5 text-white">
              <p className="text-sm font-semibold text-purple-200">Votre contribution</p>
              <p className="mt-1 text-3xl font-black tabular-nums sm:text-4xl">{formatAmount(activeAmount)} <span className="text-base font-bold">FCFA</span></p>
              <p className="mt-2 text-xs leading-5 text-purple-200">Le don est volontaire. Vous pouvez choisir le moyen de paiement qui vous convient.</p>
            </div>
          </motion.div>

          <motion.div initial={{ opacity: 0, y: 12 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.05 }} className="min-w-0">
            <div className="mb-4">
              <h2 className="text-xl font-extrabold text-slate-950 sm:text-2xl">2. Choisir un moyen de paiement</h2>
              <p className="mt-1 text-sm text-slate-500">Utilisez le bouton correspondant à votre service.</p>
            </div>
            <div className="grid gap-4">
              {paymentMethods.map(method => (
                <article key={method.id} className="min-w-0 rounded-3xl border border-slate-200 bg-white p-4 shadow-sm transition hover:shadow-md sm:p-5">
                  <div className="flex min-w-0 items-center gap-4">
                    {method.logo ? (
                      <div className={`flex h-16 w-20 flex-shrink-0 items-center justify-center rounded-2xl border p-2 ${method.accent}`}>
                        <img src={method.logo} alt={`Logo officiel ${method.name}`} className="max-h-full max-w-full object-contain" />
                      </div>
                    ) : (
                      <div className={`flex h-16 w-20 flex-shrink-0 items-center justify-center rounded-2xl border ${method.accent}`}>
                        <span className="text-2xl font-black text-violet-800">FC</span>
                      </div>
                    )}
                    <div className="min-w-0 flex-1">
                      <h3 className="text-lg font-extrabold text-slate-950">{method.name}</h3>
                      <p className="mt-1 text-sm leading-5 text-slate-600">{method.description}</p>
                      <p className="mt-2 break-all font-mono text-sm font-semibold text-slate-800">{method.detail}</p>
                    </div>
                  </div>
                  <div className="mt-4 grid grid-cols-1 gap-2 sm:grid-cols-2">
                    <a
                      href={method.url}
                      target={method.id === 'bank' || method.id === 'orange' ? undefined : '_blank'}
                      rel={method.id === 'bank' || method.id === 'orange' ? undefined : 'noopener noreferrer'}
                      className="inline-flex min-h-12 w-full items-center justify-center gap-2 rounded-xl bg-purple-950 px-4 py-3 text-center text-sm font-bold leading-5 text-white transition hover:bg-purple-900 focus:outline-none focus:ring-4 focus:ring-purple-200"
                    >
                      {method.actionLabel} <ArrowTopRight className="h-4 w-4 flex-shrink-0" />
                    </a>
                    <button
                      type="button"
                      onClick={() => copyToClipboard(method.detail, method.id)}
                      className="inline-flex min-h-12 w-full items-center justify-center gap-2 rounded-xl border border-slate-300 bg-white px-4 py-3 text-sm font-bold text-slate-700 transition hover:bg-slate-50 focus:outline-none focus:ring-4 focus:ring-slate-100"
                    >
                      <ClipboardDocument className="h-4 w-4 flex-shrink-0" />
                      {copied === method.id ? 'Copié !' : 'Copier les coordonnées'}
                    </button>
                  </div>
                </article>
              ))}
            </div>
          </motion.div>
        </div>

        <div className="mt-7 grid gap-4 sm:grid-cols-2">
          <div className="flex gap-3 rounded-2xl border border-slate-200 bg-white p-5">
            <CheckCircle className="h-6 w-6 flex-shrink-0 text-emerald-600" />
            <div><h3 className="font-extrabold text-slate-950">Transparence</h3><p className="mt-1 text-sm leading-6 text-slate-600">Les contributions soutiennent les coûts techniques : hébergement, stockage et maintenance.</p></div>
          </div>
          <div className="flex gap-3 rounded-2xl border border-slate-200 bg-white p-5">
            <ShieldCheck className="h-6 w-6 flex-shrink-0 text-purple-700" />
            <div><h3 className="font-extrabold text-slate-950">Votre sécurité</h3><p className="mt-1 text-sm leading-6 text-slate-600">Ne communiquez jamais votre code PIN ou votre code secret. Pour toute question : {SUPPORT_EMAIL}.</p></div>
          </div>
        </div>
        <p className="mt-6 text-center text-xs leading-5 text-slate-500">Merci de contribuer au développement d’un outil citoyen au service des communautés.</p>
      </section>
    </main>
  )
}
