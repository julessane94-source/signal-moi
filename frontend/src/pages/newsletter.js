import Head from 'next/head'
import Link from 'next/link'
import { motion } from 'framer-motion'
import { EnvelopeIcon, NewspaperIcon, BellAlertIcon, ArrowRightIcon } from '@heroicons/react/24/outline'

const benefits = [
  {
    icon: NewspaperIcon,
    title: 'Les actualités de Signal-Moi',
    description: 'Les nouveautés de la plateforme, les évolutions et les initiatives citoyennes.'
  },
  {
    icon: BellAlertIcon,
    title: 'Les actions sur le terrain',
    description: 'Les campagnes, ateliers et actions communautaires menés avec nos partenaires.'
  },
  {
    icon: EnvelopeIcon,
    title: 'Une information utile',
    description: 'Des informations sélectionnées pour mieux participer à la vie de votre communauté.'
  }
]

export default function NewsletterPage() {
  return (
    <>
      <Head>
        <title>Newsletter | Signal-Moi</title>
        <meta name="description" content="Restez informé des actualités, initiatives et actions citoyennes de Signal-Moi." />
      </Head>

      <main className="relative overflow-hidden bg-slate-50 pt-28 pb-20">
        <section className="relative isolate overflow-hidden bg-gradient-to-br from-emerald-950 via-emerald-800 to-teal-700 text-white">
          <div className="absolute -right-24 -top-24 h-80 w-80 rounded-full bg-emerald-400/20 blur-3xl" />
          <div className="absolute -bottom-32 -left-20 h-80 w-80 rounded-full bg-teal-300/20 blur-3xl" />
          <div className="relative mx-auto grid max-w-7xl gap-12 px-6 py-20 lg:grid-cols-[1.2fr_.8fr] lg:items-center lg:px-8 lg:py-24">
            <motion.div initial={{ opacity: 0, y: 20 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: .5 }}>
              <span className="inline-flex items-center gap-2 rounded-full border border-white/20 bg-white/10 px-4 py-2 text-sm font-semibold text-emerald-50">
                <EnvelopeIcon className="h-4 w-4" /> La lettre d'information Signal-Moi
              </span>
              <h1 className="mt-7 max-w-3xl text-4xl font-black leading-tight tracking-tight sm:text-5xl lg:text-6xl">
                L’information citoyenne, <span className="text-emerald-300">au plus près</span> de votre communauté.
              </h1>
              <p className="mt-6 max-w-2xl text-lg leading-8 text-emerald-50/90">
                Retrouvez bientôt dans votre boîte mail les actualités de Signal-Moi, les initiatives locales,
                les campagnes et les avancées de nos actions citoyennes.
              </p>
              <div className="mt-9 flex flex-wrap gap-3">
                <Link href="/contact" className="inline-flex items-center gap-2 rounded-xl bg-white px-6 py-3.5 font-bold text-emerald-900 shadow-lg transition hover:-translate-y-0.5 hover:bg-emerald-50">
                  Manifester mon intérêt <ArrowRightIcon className="h-4 w-4" />
                </Link>
                <Link href="/blog" className="inline-flex items-center rounded-xl border border-white/30 px-6 py-3.5 font-semibold text-white transition hover:bg-white/10">
                  Lire les actualités
                </Link>
              </div>
            </motion.div>

            <motion.div initial={{ opacity: 0, scale: .96 }} animate={{ opacity: 1, scale: 1 }} transition={{ duration: .6, delay: .15 }} className="mx-auto w-full max-w-md">
              <div className="rounded-3xl border border-white/20 bg-white/10 p-7 shadow-2xl backdrop-blur-xl sm:p-9">
                <div className="flex h-16 w-16 items-center justify-center rounded-2xl bg-emerald-300 text-emerald-950">
                  <NewspaperIcon className="h-8 w-8" />
                </div>
                <p className="mt-7 text-sm font-bold uppercase tracking-[.18em] text-emerald-200">Bientôt disponible</p>
                <h2 className="mt-3 text-2xl font-extrabold">La newsletter se prépare.</h2>
                <p className="mt-3 leading-7 text-emerald-50/85">
                  Notre système d’abonnement est en cours de préparation. Nous annoncerons son ouverture dès qu’il sera opérationnel.
                </p>
                <div className="mt-7 h-2 overflow-hidden rounded-full bg-white/15">
                  <div className="h-full w-2/3 rounded-full bg-emerald-300" />
                </div>
                <p className="mt-3 text-xs text-emerald-100/75">Merci de votre intérêt pour Signal-Moi.</p>
              </div>
            </motion.div>
          </div>
        </section>

        <section className="mx-auto max-w-7xl px-6 py-16 lg:px-8">
          <div className="mx-auto max-w-2xl text-center">
            <p className="text-sm font-bold uppercase tracking-[.18em] text-emerald-700">Ce que vous retrouverez</p>
            <h2 className="mt-3 text-3xl font-black tracking-tight text-slate-900 sm:text-4xl">Une newsletter utile, proche du terrain</h2>
            <p className="mt-4 leading-7 text-slate-600">Un aperçu des informations que nous souhaitons partager avec notre communauté.</p>
          </div>
          <div className="mt-12 grid gap-6 md:grid-cols-3">
            {benefits.map((item, index) => {
              const Icon = item.icon
              return (
                <motion.article key={item.title} initial={{ opacity: 0, y: 18 }} whileInView={{ opacity: 1, y: 0 }} viewport={{ once: true }} transition={{ delay: index * .08 }} className="rounded-3xl border border-slate-200 bg-white p-7 shadow-sm">
                  <div className="flex h-12 w-12 items-center justify-center rounded-2xl bg-emerald-50 text-emerald-700">
                    <Icon className="h-6 w-6" />
                  </div>
                  <h3 className="mt-5 text-xl font-bold text-slate-900">{item.title}</h3>
                  <p className="mt-3 leading-7 text-slate-600">{item.description}</p>
                </motion.article>
              )
            })}
          </div>
          <div className="mt-12 rounded-3xl bg-emerald-50 px-6 py-8 text-center sm:px-10">
            <h2 className="text-2xl font-extrabold text-emerald-950">Une question ou une suggestion ?</h2>
            <p className="mx-auto mt-3 max-w-2xl text-emerald-900/80">Notre équipe reste disponible pour échanger avec vous au sujet de la newsletter et des actualités de la plateforme.</p>
            <Link href="/contact" className="mt-6 inline-flex items-center gap-2 rounded-xl bg-emerald-700 px-6 py-3 font-bold text-white transition hover:bg-emerald-800">
              Contacter Signal-Moi <ArrowRightIcon className="h-4 w-4" />
            </Link>
          </div>
        </section>
      </main>
    </>
  )
}
