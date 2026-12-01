import { useEffect, useState } from 'react'

const PROMPT_KEY = 'signal-moi-location-first-use'

export default function FirstUseLocationPrompt() {
  const [visible, setVisible] = useState(false)
  const [loading, setLoading] = useState(false)
  const [message, setMessage] = useState('')

  useEffect(() => {
    let active = true
    const showPrompt = () => {
      if (active && !window.localStorage.getItem(PROMPT_KEY)) setVisible(true)
    }
    // Respect a previously accepted permission; otherwise ask once after the page settles.
    if (navigator.permissions?.query) {
      navigator.permissions.query({ name: 'geolocation' }).then((permission) => {
        if (!active) return
        if (permission.state === 'granted') window.localStorage.setItem(PROMPT_KEY, '1')
        else if (permission.state === 'denied') showPrompt()
        else window.setTimeout(showPrompt, 1100)
      }).catch(() => window.setTimeout(showPrompt, 1100))
    } else {
      const timer = window.setTimeout(showPrompt, 1100)
      return () => { active = false; window.clearTimeout(timer) }
    }
    return () => { active = false }
  }, [])

  const dismiss = () => {
    window.localStorage.setItem(PROMPT_KEY, '1')
    setVisible(false)
  }

  const enableLocation = () => {
    if (!navigator.geolocation) {
      setMessage('La géolocalisation n’est pas disponible sur ce navigateur. Vous pourrez toujours saisir une adresse ou choisir un point sur la carte.')
      return
    }

    setLoading(true)
    setMessage('')
    navigator.geolocation.getCurrentPosition(
      ({ coords }) => {
        try {
          window.localStorage.setItem('signal_moi_last_location', JSON.stringify({
            latitude: coords.latitude,
            longitude: coords.longitude,
            accuracy: coords.accuracy,
            capturedAt: new Date().toISOString()
          }))
        } catch (error) {
          console.warn('Position non mémorisée sur cet appareil:', error)
        }
        window.localStorage.setItem(PROMPT_KEY, '1')
        setLoading(false)
        setVisible(false)
      },
      (error) => {
        setLoading(false)
        if (error.code === 1) {
          setMessage('Autorisation refusée. Sur Android, ouvrez les informations du site dans le navigateur, puis Autorisations > Position > Autoriser. Revenez ensuite ici et réessayez. La plateforme reste utilisable sans GPS.')
        } else if (error.code === 3) {
          setMessage('La recherche GPS a pris trop de temps. Réessayez dans un endroit dégagé ou choisissez le lieu sur la carte.')
        } else {
          setMessage('Position momentanément indisponible. Vous pourrez réessayer depuis un signalement.')
        }
      },
      { enableHighAccuracy: false, timeout: 45000, maximumAge: 600000 }
    )
  }

  if (!visible) return null

  return (
    <div className="fixed inset-0 z-[110] flex items-end justify-center bg-slate-950/45 p-4 sm:items-center" role="presentation">
      <section className="w-full max-w-md rounded-3xl border border-slate-200 bg-white p-5 shadow-2xl" role="dialog" aria-modal="true" aria-labelledby="signal-moi-location-title">
        <div className="mb-3 flex h-12 w-12 items-center justify-center rounded-2xl bg-blue-50 text-2xl" aria-hidden="true">📍</div>
        <h2 id="signal-moi-location-title" className="text-lg font-black text-slate-950">Activer votre localisation ?</h2>
        <p className="mt-2 text-sm leading-6 text-slate-600">
          Pour une meilleure utilisation de Signal-Moi, autorisez la localisation. Elle aidera à situer précisément vos signalements et à orienter plus rapidement les secours et les équipes concernées.
        </p>
        <p className="mt-2 text-xs leading-5 text-slate-500">Votre position n’est pas publiée automatiquement. Elle est utilisée lorsque vous choisissez de la joindre à un signalement. Vous pouvez continuer sans activer le GPS.</p>
        {message && <p className="mt-3 rounded-xl bg-amber-50 p-3 text-sm leading-5 text-amber-900" role="status">{message}</p>}
        <div className="mt-5 flex flex-col-reverse gap-2 sm:flex-row">
          <button type="button" onClick={dismiss} disabled={loading} className="min-h-11 flex-1 rounded-xl px-4 py-3 text-sm font-bold text-slate-600 hover:bg-slate-100 disabled:opacity-50">Plus tard</button>
          <button type="button" onClick={enableLocation} disabled={loading} className="min-h-11 flex-1 rounded-xl bg-blue-700 px-4 py-3 text-sm font-black text-white hover:bg-blue-800 disabled:cursor-wait disabled:opacity-60">{loading ? 'Recherche GPS…' : 'Activer la localisation'}</button>
        </div>
      </section>
    </div>
  )
}
