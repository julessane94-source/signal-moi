import Head from 'next/head'
import Link from 'next/link'
import { useState } from 'react'

const APK_URL = 'https://github.com/julessane94-source/signal-moi/releases/download/android-v1.0.0/signal-moi-citoyen.apk'

export default function DownloadApp() {
  const [choice, setChoice] = useState(null)

  const choices = [
    { id: 'android', icon: '🤖', title: 'Android', subtitle: 'Télécharger l’application Android', color: 'emerald' },
    { id: 'iphone', icon: '🍎', title: 'iPhone', subtitle: 'Ajouter Signal-Moi sur votre iPhone', color: 'blue' },
    { id: 'shortcut', icon: '📲', title: 'Raccourci à l’écran', subtitle: 'Accéder à Signal-Moi comme une application', color: 'violet' },
  ]

  return (
    <>
      <Head>
        <title>Télécharger Signal-Moi | Choisir son appareil</title>
        <meta name="description" content="Choisissez Android, iPhone ou un raccourci sur l’écran d’accueil pour accéder à Signal-Moi." />
      </Head>

      <main className="min-h-screen bg-gradient-to-b from-emerald-50 to-slate-50 pt-16">
        <div className="mx-auto max-w-5xl px-4 py-10 sm:py-14">
          <section className="rounded-3xl border border-emerald-100 bg-white p-6 text-center shadow-xl shadow-emerald-900/5 sm:p-10">
            <img
              src="/icons/icon-192x192.png"
              onError={(event) => { event.currentTarget.src = '/icons/icon.svg' }}
              alt="Logo Signal-Moi"
              className="mx-auto h-20 w-20 rounded-2xl object-cover shadow"
            />
            <p className="mt-5 text-xs font-black uppercase tracking-[.2em] text-emerald-700">Application mobile</p>
            <h1 className="mt-2 text-3xl font-black tracking-tight text-slate-950 sm:text-4xl">Comment voulez-vous installer Signal-Moi ?</h1>
            <p className="mx-auto mt-4 max-w-2xl leading-7 text-slate-600">
              Choisissez votre appareil ou créez un raccourci sur l’écran d’accueil. Nous vous guiderons étape par étape.
            </p>

            <div className="mt-8 grid gap-4 text-left md:grid-cols-3">
              {choices.map((item) => (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => setChoice(item.id)}
                  aria-pressed={choice === item.id}
                  className={`group rounded-2xl border p-5 text-left transition hover:-translate-y-1 hover:shadow-lg ${choice === item.id ? 'border-emerald-500 bg-emerald-50 ring-2 ring-emerald-200 shadow-lg' : 'border-slate-200 bg-white hover:border-emerald-300'}`}
                >
                  <span className="flex h-12 w-12 items-center justify-center rounded-2xl bg-slate-100 text-2xl">{item.icon}</span>
                  <span className="mt-4 block text-lg font-black text-slate-950">{item.title}</span>
                  <span className="mt-1 block text-sm leading-5 text-slate-600">{item.subtitle}</span>
                  <span className="mt-4 block text-sm font-bold text-emerald-700">{choice === item.id ? 'Sélectionné ✓' : 'Choisir →'}</span>
                </button>
              ))}
            </div>
          </section>

          {choice === 'android' && (
            <section className="mt-6 rounded-3xl border border-emerald-200 bg-white p-6 shadow-sm sm:p-8">
              <h2 className="text-2xl font-black text-slate-950">Installation sur Android</h2>
              <p className="mt-2 leading-7 text-slate-600">Téléchargez l’application Android officielle Signal-Moi, puis ouvrez le fichier APK pour l’installer.</p>
              <a href={APK_URL} className="mt-6 inline-flex min-h-12 w-full items-center justify-center rounded-xl bg-emerald-600 px-6 py-3 font-extrabold text-white shadow-md transition hover:bg-emerald-700 sm:w-auto">
                Télécharger l’APK Android
              </a>
              <p className="mt-3 text-xs leading-5 text-slate-500">Si Android le demande, autorisez temporairement l’installation depuis votre navigateur. Le fichier est distribué depuis le dépôt officiel Signal-Moi.</p>
              <div className="mt-6 rounded-2xl bg-slate-50 p-4 text-sm leading-6 text-slate-700">
                <strong>Autre possibilité :</strong> ouvrez signal-moi.sn dans Chrome, puis le menu ⋮ et choisissez « Installer l’application » ou « Ajouter à l’écran d’accueil ».
              </div>
            </section>
          )}

          {choice === 'iphone' && (
            <section className="mt-6 rounded-3xl border border-blue-200 bg-white p-6 shadow-sm sm:p-8">
              <h2 className="text-2xl font-black text-slate-950">Accéder à Signal-Moi sur iPhone</h2>
              <p className="mt-2 leading-7 text-slate-600">La version native iPhone est encore en préparation. En attendant sa publication, vous pouvez installer Signal-Moi sur l’écran d’accueil : l’icône ouvrira directement la plateforme.</p>
              <ol className="mt-6 space-y-3">
                {[
                  'Ouvrez Safari sur votre iPhone ou iPad.',
                  'Allez sur https://signal-moi.sn.',
                  'Appuyez sur le bouton Partager (carré avec une flèche vers le haut).',
                  'Faites défiler puis choisissez « Sur l’écran d’accueil ».',
                  'Appuyez sur « Ajouter ». L’icône Signal-Moi apparaîtra sur votre écran.',
                ].map((step, index) => (
                  <li key={step} className="flex gap-3 text-sm leading-6 text-slate-700">
                    <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-blue-700 text-xs font-black text-white">{index + 1}</span>
                    <span>{step}</span>
                  </li>
                ))}
              </ol>
              <a href="https://signal-moi.sn" className="mt-6 inline-flex min-h-12 items-center justify-center rounded-xl bg-blue-700 px-6 py-3 font-extrabold text-white transition hover:bg-blue-800">Ouvrir Signal-Moi</a>
            </section>
          )}

          {choice === 'shortcut' && (
            <section className="mt-6 rounded-3xl border border-violet-200 bg-white p-6 shadow-sm sm:p-8">
              <h2 className="text-2xl font-black text-slate-950">Créer un raccourci sur l’écran d’accueil</h2>
              <p className="mt-2 leading-7 text-slate-600">Le raccourci permet d’ouvrir Signal-Moi rapidement, sans rechercher le site dans le navigateur.</p>
              <div className="mt-6 grid gap-5 sm:grid-cols-2">
                <div className="rounded-2xl bg-slate-50 p-5">
                  <h3 className="font-extrabold text-slate-950">Android · Chrome</h3>
                  <ol className="mt-3 list-decimal space-y-2 pl-5 text-sm leading-6 text-slate-700">
                    <li>Ouvrez signal-moi.sn dans Chrome.</li>
                    <li>Appuyez sur ⋮ en haut à droite.</li>
                    <li>Choisissez « Installer l’application » ou « Ajouter à l’écran d’accueil ».</li>
                    <li>Confirmez l’ajout.</li>
                  </ol>
                </div>
                <div className="rounded-2xl bg-slate-50 p-5">
                  <h3 className="font-extrabold text-slate-950">iPhone · Safari</h3>
                  <ol className="mt-3 list-decimal space-y-2 pl-5 text-sm leading-6 text-slate-700">
                    <li>Ouvrez signal-moi.sn dans Safari.</li>
                    <li>Appuyez sur Partager.</li>
                    <li>Choisissez « Sur l’écran d’accueil ».</li>
                    <li>Appuyez sur « Ajouter ».</li>
                  </ol>
                </div>
              </div>
              <a href="https://signal-moi.sn" className="mt-6 inline-flex min-h-12 items-center justify-center rounded-xl bg-violet-700 px-6 py-3 font-extrabold text-white transition hover:bg-violet-800">Ouvrir Signal-Moi</a>
            </section>
          )}

          <div className="mt-8 text-center">
            <Link href="/" className="font-bold text-emerald-700 hover:text-emerald-800">← Retour à l’accueil</Link>
          </div>
        </div>
      </main>
    </>
  )
}
