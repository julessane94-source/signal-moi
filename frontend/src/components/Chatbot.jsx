"use client"
import { useEffect, useMemo, useRef, useState } from 'react'
import { useRouter } from 'next/router'

const STORAGE_KEY = 'signal_moi_chat_history_v2'

const KNOWLEDGE = [
  { id:'signalement', title:'Faire un signalement', keywords:['signalement','signaler','incident','probleme','plainte','nid de poule','dechet','ordure','eclairage','route','inondation','eau','photo','video','preuve','localisation','gps'], answer:['Ouvrez la rubrique « Signaler » ou le bouton de signalement.','Choisissez la catégorie qui correspond au problème.','Ajoutez une description précise, la position GPS ou un repère connu, puis une photo ou une vidéo si possible.','Vérifiez les informations avant d’envoyer. Vous pourrez ensuite suivre le dossier depuis votre espace citoyen.'], links:[{label:'Faire un signalement',href:'/citizen/signalement'}] },
  { id:'suivi', title:'Suivre un signalement', keywords:['suivi','statut','dossier','traitement','mes signalements','reponse','avancement','numero dossier'], answer:['Connectez-vous à votre espace citoyen.','Ouvrez « Mes signalements » pour consulter les dossiers et leur état.','Si le dossier n’apparaît pas, vérifiez que vous êtes connecté avec le compte utilisé lors de l’envoi.'], links:[{label:'Mon espace citoyen',href:'/citizen/dashboard'}] },
  { id:'campagne', title:'Campagnes citoyennes', keywords:['campagne','participer','rejoindre','sensibilisation','nettoyage','formation','mobilisation','activite'], answer:['Les campagnes permettent de mobiliser les citoyens autour d’actions locales.','Ouvrez une campagne pour lire ses objectifs, sa zone et ses modalités.','Connectez-vous puis utilisez « Participer » si cette option est proposée.'], links:[{label:'Voir les campagnes',href:'/campagnes'}] },
  { id:'vert', title:'Signal-Moi Vert', keywords:['vert','environnement','environnemental','biodiversite','nature','arbre','foret','climat','climatique','pollution','ecosysteme','ecologique'], answer:['Signal-Moi Vert est le volet consacré aux enjeux environnementaux et aux observations de terrain.','Il aide à documenter les alertes et diagnostics concernant notamment la biodiversité, l’eau, les déchets et la vulnérabilité climatique.','Décrivez le lieu, l’observation et sa date; ajoutez une photo ou une position GPS lorsque c’est possible.'], links:[{label:'Découvrir Signal-Moi Vert',href:'/signal-moi-vert'}] },
  { id:'observatoire', title:'Observatoire territorial', keywords:['observatoire','indicateur','carte','diagnostic','commune','territoire','donnee','statistique environnement','alerte environnementale'], answer:['L’Observatoire territorial rassemble des informations utiles au suivi des territoires et des enjeux environnementaux.','Les indicateurs et cartes doivent être interprétés avec leur date, leur source et leur niveau de fiabilité.','Une observation de terrain complète les données disponibles; elle ne doit pas être présentée comme une mesure vérifiée sans validation.'], links:[{label:'Accéder à l’observatoire',href:'/observatoire'}] },
  { id:'police', title:'Police et alertes de sécurité', keywords:['police','commissariat','urgence','live','direct','securite','violence','agression','vol','accident','gendarmerie'], answer:['Pour une situation de sécurité, utilisez le signalement dédié et précisez le lieu.','Le direct vidéo est destiné aux comptes police autorisés; il peut transmettre les images et la localisation lorsque les autorisations et le réseau le permettent.','Signal-Moi ne remplace pas les services d’urgence officiels. En cas de danger immédiat, contactez directement les services compétents.'], links:[{label:'Créer une alerte',href:'/citizen/signalement'}] },
  { id:'compte', title:'Compte et connexion', keywords:['compte','connexion','connecter','inscription','inscrire','mot de passe','login','profil','google'], answer:['Utilisez votre adresse e-mail et votre mot de passe, ou une méthode de connexion proposée sur la page.','Si vous n’avez pas encore de compte, choisissez l’inscription citoyenne.','Ne communiquez jamais votre mot de passe ni un code de vérification dans le chat.'], links:[{label:'Connexion',href:'/login'},{label:'Créer un compte',href:'/register'}] },
  { id:'collaborateur', title:'Espace collaborateur', keywords:['collaborateur','ong','association','statistique','rapport','export','plaidoyer','partenaire'], answer:['L’espace collaborateur permet, selon les droits du compte, de suivre des dossiers et de contribuer aux campagnes ou plaidoyers.','Les données et exports accessibles dépendent des autorisations attribuées à votre compte.'], links:[{label:'Espace collaborateur',href:'/collaborator/dashboard'}] },
  { id:'admin', title:'Administration', keywords:['admin','administrateur','utilisateur','configuration','gestion','site','parametre'], answer:['L’espace d’administration est réservé aux comptes autorisés.','Il permet de gérer les éléments de la plateforme selon les permissions attribuées.','Les accès sensibles ne doivent pas être partagés.'], links:[{label:'Administration',href:'/admin/dashboard'}] },
  { id:'kanomenak', title:'Kanomenak', keywords:['kanomenak','vendeur','commerce','boutique','pharmacie','boulangerie','livreur','livraison'], answer:['Kanomenak est une plateforme orientée vers les commerces locaux et les livreurs.','Elle vise à faciliter la mise en relation entre vendeurs, clients et services de livraison.','Pour une difficulté précise, indiquez si elle concerne un commerce, une commande ou une livraison.'], links:[] },
  { id:'contact', title:'Contacter l’équipe', keywords:['contact','aide','support','assistance','message','reclamation','joindre'], answer:['Pour une demande qui nécessite l’intervention de l’équipe, utilisez la page Contact.','Expliquez le problème, la page concernée et ce que vous avez déjà essayé. N’envoyez pas de mot de passe ni de donnée bancaire.'], links:[{label:'Contacter l’équipe',href:'/contact'}] },
  { id:'don', title:'Dons et soutien', keywords:['don','payer','paiement','wave','orange money','soutenir','contribution'], answer:['Consultez la page de soutien pour connaître les moyens de contribution effectivement proposés.','Ne transmettez jamais votre code PIN ou votre code secret dans le chatbot.'], links:[{label:'Page de soutien',href:'/donate'}] }
]

const QUICK_ACTIONS = [
  { label: 'Signaler', text: 'Je veux signaler un probleme' },
  { label: 'Campagne', text: 'Comment participer a une campagne ?' },
  { label: 'Suivi', text: 'Comment suivre mon signalement ?' },
  { label: 'Police', text: 'Comment marche le live pour la police ?' },
  { label: 'Stats', text: 'Comment telecharger les statistiques ?' }
]

const EMERGENCY_WORDS = ['urgence', 'urgent', 'danger', 'violence', 'agression', 'accident', 'incendie', 'vol']

const PAGE_HELP = {
  '/citizen/signalement': 'Vous etes sur la page de signalement. Choisissez un gros bouton, ajoutez votre position, puis envoyez.',
  '/citizen/dashboard': 'Vous etes dans votre espace citoyen. Vous pouvez suivre vos signalements, participer aux campagnes et signer les plaidoyers.',
  '/collaborator/dashboard': 'Vous etes dans l espace collaborateur. Vous pouvez suivre les dossiers, creer des campagnes et telecharger les statistiques.',
  '/police/dashboard': 'Vous etes dans l espace police. Les lives citoyens et les alertes urgentes y apparaissent en temps reel.',
  '/admin/dashboard': 'Vous etes dans l administration. Vous pouvez gerer les utilisateurs, les contenus, le logo et les statistiques.',
  '/campagnes': 'Vous consultez les campagnes. Ouvrez une campagne pour voir les details et participer.'
}

const SupermanAvatar = ({ className = 'h-10 w-10' }) => (
  <div className={`${className} relative shrink-0 overflow-hidden rounded-full bg-gradient-to-br from-red-500 via-blue-700 to-slate-950 p-0.5 shadow-lg`}>
    <div className="flex h-full w-full items-center justify-center rounded-full bg-slate-950">
      <div className="relative h-[82%] w-[82%] overflow-hidden rounded-full bg-gradient-to-b from-sky-100 to-slate-200">
        <div className="absolute left-1/2 top-[18%] h-[34%] w-[34%] -translate-x-1/2 rounded-full bg-amber-200 shadow-sm" />
        <div className="absolute left-[30%] top-[15%] h-[18%] w-[40%] -rotate-12 rounded-full bg-slate-950" />
        <div className="absolute bottom-0 left-1/2 h-[46%] w-[62%] -translate-x-1/2 rounded-t-full bg-blue-700" />
        <div className="absolute bottom-[8%] left-1/2 h-[18%] w-[44%] -translate-x-1/2 rounded-sm bg-red-600" />
        <span className="absolute bottom-[9%] left-1/2 -translate-x-1/2 text-[9px] font-black leading-none text-white">S</span>
      </div>
    </div>
  </div>
)

const normalizeText = (text) =>
  String(text || '')
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-z0-9\s]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()

const tokenize = (text) => normalizeText(text).split(' ').filter((word) => word.length > 2)

const scoreItem = (text, item) => {
  const clean = normalizeText(text)
  const words = tokenize(text)
  let score = 0
  item.keywords.forEach((keyword) => {
    const normalizedKeyword = normalizeText(keyword)
    if (!normalizedKeyword) return
    if (clean === normalizedKeyword) score += 14
    else if (clean.includes(normalizedKeyword)) score += normalizedKeyword.includes(' ') ? 10 : 7
    words.forEach((word) => {
      if (word.length >= 4 && normalizedKeyword.split(' ').includes(word)) score += 2
    })
  })
  if (clean.includes(normalizeText(item.id))) score += 8
  return score
}

const buildReply = (item) => {
  if (!item) return {
    text: 'Je veux vous orienter correctement, mais je n’ai pas encore assez d’éléments pour répondre avec certitude. Précisez le sujet (signalement, suivi, sécurité, environnement, observatoire, compte ou campagne) et ce que vous cherchez à faire.',
    links: [{ label: 'Contacter l’équipe', href: '/contact' }]
  }
  return {
    text: `Voici comment procéder pour « ${item.title} » :\\n\\n${item.answer.map((line, index) => `${index + 1}. ${line}`).join('\\n')}`,
    links: item.links || []
  }
}

export default function Chatbot() {
  const router = useRouter()
  const [open, setOpen] = useState(false)
  const [input, setInput] = useState('')
  const [messages, setMessages] = useState([])
  const [loading, setLoading] = useState(false)
  const [listening, setListening] = useState(false)
  const listRef = useRef(null)
  const recognitionRef = useRef(null)
  const CHAT_API = process.env.NEXT_PUBLIC_CHAT_API || ''

  const pageHelp = useMemo(() => PAGE_HELP[router.pathname] || null, [router.pathname])

  useEffect(() => {
    try {
      const raw = localStorage.getItem(STORAGE_KEY)
      if (raw) setMessages(JSON.parse(raw))
      else {
        setMessages([{
          from: 'bot',
          text: 'Bonjour. Je suis SUPERMAN, l assistant IA de Signal-Moi. Posez votre question avec vos mots: signalement, campagne, compte, police, statistiques ou don.',
          links: pageHelp ? [{ label: 'Aide de cette page', action: 'page_help' }] : [],
          ts: Date.now()
        }])
      }
    } catch (e) {
      setMessages([{ from: 'bot', text: 'Bonjour. Comment puis-je vous aider sur Signal-Moi ?', ts: Date.now() }])
    }
  }, [])

  useEffect(() => {
    if (listRef.current) listRef.current.scrollTop = listRef.current.scrollHeight
    try { localStorage.setItem(STORAGE_KEY, JSON.stringify(messages)) } catch (e) {}
  }, [messages, open])

  const findBestAnswer = (text) => {
    const clean = normalizeText(text)
    if (EMERGENCY_WORDS.some((word) => clean.includes(word))) {
      return {
        text: 'Votre message semble concerner une urgence. Si vous pouvez le faire sans vous mettre en danger, créez immédiatement un signalement avec votre localisation et une preuve. Ne partagez jamais vos codes secrets ici.',
        links: [
          { label: 'Signaler maintenant', href: '/citizen/signalement' },
          { label: 'Contacter l’équipe', href: '/contact' }
        ]
      }
    }
    if (/^(bonjour|salut|bonsoir|hello|salam)/.test(clean)) {
      return {
        text: 'Bonjour. Je suis SUPERMAN. Je peux vous guider pas a pas sur Signal-Moi. Dites simplement ce que vous voulez faire: signaler, participer a une campagne, suivre un dossier, contacter l equipe ou telecharger des statistiques.',
        links: [{ label: 'Faire un signalement', href: '/citizen/signalement' }]
      }
    }
    if (clean.includes('aide page') || clean.includes('cette page') || clean.includes('ici')) {
      return {
        text: pageHelp || 'Je peux expliquer la page actuelle si vous me dites ce que vous voulez faire.',
        links: []
      }
    }

    const ranked = KNOWLEDGE
      .map((item) => ({ item, score: scoreItem(text, item) }))
      .sort((a, b) => b.score - a.score)

    if (ranked[0]?.score >= 7) return buildReply(ranked[0].item)
    const previousUserQuestion = [...messages].reverse().find((message) => message.from === 'user')?.text
    if (/^(et apres|ensuite|comment ca|ca marche pas|cela ne marche pas|je ne comprends pas|precise|plus de details)$/.test(clean) && previousUserQuestion) {
      const previous = KNOWLEDGE.map((item) => ({ item, score: scoreItem(previousUserQuestion, item) })).sort((a,b) => b.score-a.score)[0]
      if (previous?.score >= 7) return { text: `Je reprends votre question sur « ${previous.item.title} ». ${previous.item.answer.join(' ')} Dites-moi à quelle étape vous êtes bloqué.`, links: previous.item.links || [] }
    }
    return buildReply(null)
  }

  const send = async (rawText) => {
    const text = (rawText ?? input).trim()
    if (!text) return
    setMessages((current) => [...current, { from: 'user', text, ts: Date.now() }])
    setInput('')
    setLoading(true)

    try {
      if (CHAT_API) {
        const res = await fetch(CHAT_API, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            message: text,
            page: router.pathname,
            history: messages.slice(-8)
          })
        })
        const data = await res.json()
        setMessages((current) => [...current, {
          from: 'bot',
          text: data.reply || data.message || 'Je n ai pas recu de reponse IA.',
          links: data.links || [],
          ts: Date.now()
        }])
      } else {
        await new Promise((resolve) => setTimeout(resolve, 250))
        const reply = findBestAnswer(text)
        setMessages((current) => [...current, { from: 'bot', ...reply, ts: Date.now() }])
      }
    } catch (e) {
      const reply = findBestAnswer(text)
      setMessages((current) => [...current, {
        from: 'bot',
        text: `${reply.text}\n\nNote: l IA externe n est pas joignable pour le moment, donc SUPERMAN repond avec l assistant integre.`,
        links: reply.links,
        ts: Date.now()
      }])
    } finally {
      setLoading(false)
    }
  }

  const handleLink = (link) => {
    if (link.action === 'page_help') {
      setMessages((current) => [...current, { from: 'bot', text: pageHelp || 'Dites-moi ce que vous voulez faire sur cette page.', ts: Date.now() }])
      return
    }
    if (link.href) router.push(link.href)
  }

  const clearHistory = () => {
    const start = { from: 'bot', text: 'Conversation reinitialisee. Comment puis-je vous aider ?', ts: Date.now() }
    setMessages([start])
    try { localStorage.removeItem(STORAGE_KEY) } catch (e) {}
  }

  const onKey = (e) => {
    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault()
      send()
    }
  }

  const toggleVoiceInput = () => {
    if (typeof window === 'undefined') return
    const Recognition = window.SpeechRecognition || window.webkitSpeechRecognition
    if (!Recognition) {
      setMessages((current) => [...current, {
        from: 'bot',
        text: 'La saisie vocale n’est pas disponible dans ce navigateur. Vous pouvez écrire votre question.',
        ts: Date.now()
      }])
      return
    }
    if (recognitionRef.current && listening) {
      recognitionRef.current.stop()
      return
    }
    const recognition = new Recognition()
    recognition.lang = 'fr-FR'
    recognition.interimResults = false
    recognition.continuous = false
    recognition.onstart = () => setListening(true)
    recognition.onend = () => setListening(false)
    recognition.onerror = () => setListening(false)
    recognition.onresult = (event) => setInput(event.results[0][0].transcript)
    recognitionRef.current = recognition
    recognition.start()
  }

  return (
    <div className="fixed bottom-5 right-4 z-50 sm:bottom-6">
      <div className="flex items-end justify-end">
        {open && (
          <div role="dialog" aria-label="SUPERMAN, assistant Signal-Moi" className="w-[calc(100vw-2rem)] overflow-hidden rounded-[1.75rem] border border-slate-200/80 bg-white shadow-[0_30px_90px_rgba(15,23,42,.28)] sm:w-[25rem]">
            <div className="bg-gradient-to-br from-slate-950 via-slate-900 to-emerald-950 px-4 py-4 text-white">
              <div className="flex items-center justify-between gap-3">
                <div className="flex items-center gap-3">
                  <SupermanAvatar />
                  <div>
                    <p className="text-sm font-extrabold tracking-wide">SUPERMAN</p>
                    <p className="text-xs text-emerald-100">{CHAT_API ? 'Assistant IA connecté' : 'Assistant intelligent Signal-Moi'}</p>
                  </div>
                </div>
                <div className="flex items-center gap-2">
                  <button onClick={clearHistory} className="text-xs text-slate-300 hover:text-white">Effacer</button>
                  <button onClick={() => setOpen(false)} className="text-sm text-slate-200 hover:text-white">X</button>
                </div>
              </div>
              <div className="mt-3 flex items-center gap-2 text-[11px] text-emerald-100">
                <span className="h-2 w-2 rounded-full bg-emerald-400 animate-pulse" />
                Disponible pour vous guider
              </div>
              {pageHelp && (
                <button onClick={() => send('aide de cette page')} className="mt-3 w-full rounded-xl bg-white/10 px-3 py-2 text-left text-xs text-slate-100 hover:bg-white/15">
                  Aide sur cette page: {pageHelp}
                </button>
              )}
            </div>

            <div className="flex gap-2 overflow-x-auto border-b border-slate-200 bg-slate-50/80 p-3">
              {QUICK_ACTIONS.map((item) => (
                <button
                  key={item.label}
                  onClick={() => send(item.text)}
                  className="whitespace-nowrap rounded-full border border-slate-200 bg-white px-3 py-1.5 text-xs font-bold text-slate-700 shadow-sm hover:border-emerald-300 hover:bg-emerald-50"
                >
                  {item.label}
                </button>
              ))}
            </div>

            <div ref={listRef} className="max-h-[22rem] space-y-3 overflow-y-auto bg-white p-4">
              {messages.map((message, index) => (
                <div key={index} className={`flex ${message.from === 'user' ? 'justify-end' : 'justify-start'}`}>
                  <div className={`flex max-w-[92%] items-end gap-2 ${message.from === 'user' ? 'flex-row-reverse' : ''}`}>
                    {message.from === 'bot' && <SupermanAvatar className="h-8 w-8" />}
                    <div className={`max-w-[85%] rounded-2xl p-3 text-sm leading-6 shadow-sm ${message.from === 'user' ? 'bg-slate-950 text-white' : 'border border-slate-100 bg-slate-50 text-slate-900'}`}>
                      <div className="whitespace-pre-line">{message.text}</div>
                      {Array.isArray(message.links) && message.links.length > 0 && (
                        <div className="mt-3 flex flex-wrap gap-2">
                          {message.links.map((link) => (
                            <button
                              key={`${link.label}-${link.href || link.action}`}
                              onClick={() => handleLink(link)}
                              className="rounded-full bg-white px-3 py-1 text-xs font-bold text-slate-800 ring-1 ring-slate-200 hover:bg-slate-50"
                            >
                              {link.label}
                            </button>
                          ))}
                        </div>
                      )}
                      <div className={`mt-2 text-right text-[10px] ${message.from === 'user' ? 'text-slate-300' : 'text-slate-400'}`}>
                        {message.ts ? new Date(message.ts).toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit' }) : ''}
                      </div>
                    </div>
                  </div>
                </div>
              ))}
              {loading && <div className="flex items-center gap-2 text-sm text-slate-500"><span className="h-2 w-2 animate-bounce rounded-full bg-emerald-500" />SUPERMAN réfléchit...</div>}
            </div>

            <div className="border-t border-slate-200 bg-slate-50 p-3">
              <textarea
                value={input}
                onChange={(e) => setInput(e.target.value)}
                onKeyDown={onKey}
                placeholder="Ecrivez votre question..."
                className="max-h-24 min-h-[48px] w-full resize-none rounded-xl border border-slate-300 px-3 py-2 text-sm outline-none focus:border-slate-900 focus:ring-2 focus:ring-slate-200"
              />
              <div className="mt-2 flex items-center justify-between gap-2">
                <button onClick={toggleVoiceInput} aria-pressed={listening} className={`rounded-xl px-3 py-2 text-xs font-bold transition ${listening ? 'bg-rose-100 text-rose-700' : 'bg-white text-slate-600 ring-1 ring-slate-200 hover:bg-slate-100'}`}>
                  {listening ? 'Écoute…' : 'Parler'}
                </button>
                <button
                  onClick={() => send()}
                  disabled={loading}
                  className="rounded-xl bg-gradient-to-r from-emerald-600 to-teal-600 px-4 py-2 text-sm font-bold text-white shadow-md shadow-emerald-700/20 hover:from-emerald-700 hover:to-teal-700 disabled:opacity-50"
                >
                  Envoyer
                </button>
                <button onClick={() => setInput('')} className="text-xs font-semibold text-slate-500 hover:text-slate-800">
                  Annuler
                </button>
              </div>
            </div>
          </div>
        )}
        <button
          onClick={() => setOpen((value) => !value)}
          className="ml-3 flex h-14 w-14 items-center justify-center rounded-full bg-slate-950 text-xl font-black text-white shadow-xl shadow-slate-900/30 ring-4 ring-white transition hover:scale-105 focus:scale-105"
          aria-label="Ouvrir SUPERMAN, assistant Signal-Moi"
        >
          <SupermanAvatar className="h-12 w-12" />
        </button>
      </div>
    </div>
  )
}
