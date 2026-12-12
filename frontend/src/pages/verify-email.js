import { useEffect, useState } from 'react'
import { useRouter } from 'next/router'
import Link from 'next/link'
import axios from 'axios'
import { toast } from 'react-toastify'
import { API_BASE } from '../config/api'

export default function VerifyEmail() {
  const router = useRouter()
  const [state, setState] = useState({ loading: true, success: false, message: 'Vérification de votre adresse e-mail…' })
  const [resending, setResending] = useState(false)

  const resendLink = async () => {
    const email = typeof router.query.email === 'string' ? router.query.email : ''
    if (!email || resending) return

    setResending(true)
    try {
      const { data } = await axios.post(`${API_BASE}/api/auth/resend-verification`, { email })
      toast.success(data.message || 'Si votre compte attend une vérification, un nouveau lien sera envoyé.')
    } catch (error) {
      toast.error(error.response?.data?.message || 'Impossible de renvoyer le lien pour le moment.')
    } finally {
      setResending(false)
    }
  }

  useEffect(() => {
    if (!router.isReady) return

    const token = typeof router.query.token === 'string' ? router.query.token : ''
    const sent = router.query.sent === '1'
    const retry = router.query.retry === '1'

    if (sent) {
      setState({
        loading: false,
        success: false,
        message: retry
          ? 'Votre compte a été créé, mais le courriel de vérification n’a pas pu être envoyé. Vous pouvez demander un nouvel envoi ci-dessous.'
          : 'Un e-mail de vérification a été envoyé. Ouvrez le lien qu’il contient pour activer votre compte. Pensez également à vérifier vos courriers indésirables.'
      })
      return
    }

    if (!token) {
      setState({ loading: false, success: false, message: 'Lien de vérification absent. Ouvrez le lien reçu par e-mail.' })
      return
    }

    let active = true
    axios.get(`${API_BASE}/api/auth/verify-email`, { params: { token } })
      .then(({ data }) => {
        if (active) setState({ loading: false, success: true, message: data.message || 'Votre adresse e-mail est vérifiée.' })
      })
      .catch((error) => {
        if (active) setState({ loading: false, success: false, message: error.response?.data?.message || 'Ce lien est invalide ou a expiré.' })
      })

    return () => { active = false }
  }, [router.isReady, router.query.token, router.query.sent, router.query.retry])

  const canResend = router.query.sent === '1' && typeof router.query.email === 'string' && router.query.email.length > 0

  return (
    <main className="auth-modern min-h-screen flex items-center justify-center px-4 py-12">
      <section className="auth-panel w-full max-w-lg rounded-3xl border bg-white p-8 text-center shadow-xl sm:p-10">
        <div className={`mx-auto mb-5 flex h-16 w-16 items-center justify-center rounded-2xl text-2xl font-bold ${state.success ? 'bg-emerald-100 text-emerald-700' : 'bg-slate-100 text-slate-600'}`}>
          {state.loading ? '…' : state.success ? '✓' : '!'}
        </div>
        <p className="mb-2 text-sm font-bold uppercase tracking-widest text-emerald-700">Signal-Moi</p>
        <h1 className="mb-3 text-2xl font-extrabold text-slate-900">{state.loading ? 'Vérification en cours' : state.success ? 'Adresse confirmée' : 'Vérification de votre compte'}</h1>
        <p className="text-base leading-7 text-slate-600">{state.message}</p>
        {canResend && (
          <button type="button" onClick={resendLink} disabled={resending} className="mt-4 w-full rounded-xl border border-emerald-200 bg-emerald-50 px-5 py-3 font-bold text-emerald-800 disabled:opacity-50">
            {resending ? 'Envoi…' : 'Renvoyer le lien de vérification'}
          </button>
        )}
        {!state.loading && state.success && <Link href="/login" className="mt-7 inline-flex w-full items-center justify-center rounded-xl bg-emerald-700 px-5 py-3 font-bold text-white shadow-lg hover:bg-emerald-800">Se connecter</Link>}
        {!state.loading && !state.success && <Link href="/login" className="mt-4 inline-flex w-full items-center justify-center rounded-xl border border-gray-200 px-5 py-3 font-bold text-gray-700 hover:bg-gray-50">Retour à la connexion</Link>}
      </section>
    </main>
  )
}
