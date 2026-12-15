import { useState, useEffect, useMemo, useRef } from 'react'
import { useRouter } from 'next/router'
import { useAuth } from '../../context/AuthContext'
import { useSocket } from '../../context/SocketContext'
import { API_BASE } from '../../config/api'
import { toast } from 'react-toastify'
import dynamic from 'next/dynamic'
import { reverseGeocodePlace } from '../../utils/locationLabel'
import { REPORT_TYPES } from '../../constants/reportTypes'

const LeafletMap = dynamic(() => import('../../components/Map/LeafletMap.jsx'), {
  ssr: false,
  loading: () => <div className="w-full h-80 rounded bg-gray-100 animate-pulse" />
})

const QUICK_TYPES = REPORT_TYPES

const SIMPLE_DESCRIPTIONS = Object.fromEntries(REPORT_TYPES.map(({ value, description }) => [value, description]))

const VIDEO_PROMPT_TYPES = ['violence', 'accident', 'vol']

// Lien marchand Wave : lien universel qui ouvre l'application lorsqu'elle est installée.
const WAVE_MERCHANT_URL = 'https://pay.wave.com/m/M_sn_WALm6CkqL2VK/c/sn/'

const isApproximateLocation = (value) => String(value || '').trim().startsWith('Position approximative IP')

const shouldReplaceAutoLocation = (value) => {
  const text = String(value || '')
  return !text || text.startsWith('GPS:') || isApproximateLocation(text) || text.startsWith('Sedhiou - localisation')
}

const saveLastGpsLocation = ({ latitude, longitude, accuracy }) => {
  if (typeof window === 'undefined') return
  const lat = Number(latitude)
  const lng = Number(longitude)
  if (!Number.isFinite(lat) || !Number.isFinite(lng)) return
  localStorage.setItem('signal_moi_last_location', JSON.stringify({
    latitude: lat,
    longitude: lng,
    accuracy,
    capturedAt: new Date().toISOString()
  }))
}

const blobToDataUrl = (blob) => new Promise((resolve, reject) => {
  const reader = new FileReader()
  reader.onload = () => resolve(reader.result)
  reader.onerror = () => reject(reader.error || new Error('Lecture du fragment video impossible'))
  reader.readAsDataURL(blob)
})

export default function NewSignalement() {
  const { user } = useAuth()
  const { socket } = useSocket()
  const router = useRouter()
  const [loading, setLoading] = useState(false)
  const [showSupportPrompt, setShowSupportPrompt] = useState(false)
  const [submittedReportId, setSubmittedReportId] = useState(null)
  const [files, setFiles] = useState([])
  const [showVideoPrompt, setShowVideoPrompt] = useState(false)
  const [isTypePickerOpen, setIsTypePickerOpen] = useState(true)
  const [recordingState, setRecordingState] = useState('idle')
  const [recordingError, setRecordingError] = useState(null)
  const [liveStream, setLiveStream] = useState(null)
  const [cameraZoom, setCameraZoom] = useState(1)
  const [zoomCapabilities, setZoomCapabilities] = useState(null)
  const [recordedVideoUrl, setRecordedVideoUrl] = useState(null)
  const [recordedVideoName, setRecordedVideoName] = useState(null)
  const [audioRecordingState, setAudioRecordingState] = useState('idle')
  const [audioRecordingError, setAudioRecordingError] = useState(null)
  const [audioPreviewUrl, setAudioPreviewUrl] = useState(null)
  const [audioRecordingName, setAudioRecordingName] = useState(null)
  const socketRef = useRef(socket)
  const mediaRecorderRef = useRef(null)
  const recordingChunksRef = useRef([])
  const audioRecorderRef = useRef(null)
  const audioChunksRef = useRef([])
  const audioStreamRef = useRef(null)
  const audioRecordingNameRef = useRef(null)
  const recordingTimerRef = useRef(null)
  const liveFrameTimerRef = useRef(null)
  const liveSessionIdRef = useRef(null)
  const liveVideoRef = useRef(null)
  const liveStreamRef = useRef(null)
  const liveChunkSequenceRef = useRef(0)
  const liveChunkSendQueueRef = useRef(Promise.resolve())
  const pendingLiveMetaRef = useRef({})
  const videoPreviewRef = useRef(null)
  const recordedVideoNameRef = useRef(null)
  const skipVideoRef = useRef(false)
  const recognitionRef = useRef(null)
  const emergencyAutostartRef = useRef(false)
  const [isListening, setIsListening] = useState(false)
  const [formData, setFormData] = useState({
    titre: '',
    description: '',
    type: 'autre',
    localisation: '',
    estAnonyme: false
  })
  const [latitude, setLatitude] = useState(null)
  const [longitude, setLongitude] = useState(null)

  const [geoError, setGeoError] = useState(null)
  const [gpsLoading, setGpsLoading] = useState(false)
  const hasRecordedVideo = Boolean(recordedVideoName)
  const filePreviews = useMemo(() => files.map((file) => ({
    file,
    url: URL.createObjectURL(file)
  })), [files])

  useEffect(() => {
    return () => {
      filePreviews.forEach(preview => URL.revokeObjectURL(preview.url))
    }
  }, [filePreviews])

  useEffect(() => {
    socketRef.current = socket
    if (socket && recordingState === 'recording' && liveSessionIdRef.current) {
      const meta = pendingLiveMetaRef.current || {}
      socket.emit('live_recording_started', {
        sessionId: liveSessionIdRef.current,
        type: meta.type || formData.type,
        titre: meta.titre || formData.titre || `Signalement : ${getTypeLabel(formData.type)}`,
        description: meta.description || formData.description,
        latitude,
        longitude,
        localisation: formData.localisation || null
      })
      if (latitude !== null && longitude !== null) {
        emitLiveLocation({ latitude, longitude, localisation: formData.localisation || `GPS: ${latitude.toFixed(6)}, ${longitude.toFixed(6)}` })
      }
      if (liveStreamRef.current) {
        startLiveFrameBroadcast(liveStreamRef.current)
      }
    }
  }, [socket, recordingState])
  const getTypeLabel = (type) => QUICK_TYPES.find(item => item.value === type)?.label || type

  const speakHelp = (text) => {
    if (typeof window === 'undefined' || !window.speechSynthesis) {
      toast.info(text)
      return
    }
    window.speechSynthesis.cancel()
    const utterance = new SpeechSynthesisUtterance(text)
    utterance.lang = 'fr-FR'
    utterance.rate = 0.9
    window.speechSynthesis.speak(utterance)
  }

  const startDescriptionDictation = () => {
    if (typeof window === 'undefined') return
    const SpeechRecognition = window.SpeechRecognition || window.webkitSpeechRecognition
    if (!SpeechRecognition) {
      toast.info('La dictee vocale n est pas disponible sur ce navigateur')
      return
    }
    const recognition = new SpeechRecognition()
    recognition.lang = 'fr-FR'
    recognition.interimResults = false
    recognition.maxAlternatives = 1
    recognition.onstart = () => setIsListening(true)
    recognition.onerror = () => {
      setIsListening(false)
      toast.error('Dictee vocale interrompue')
    }
    recognition.onend = () => setIsListening(false)
    recognition.onresult = (event) => {
      const transcript = event.results?.[0]?.[0]?.transcript || ''
      if (!transcript) return
      setFormData(prev => ({
        ...prev,
        description: prev.description ? `${prev.description} ${transcript}` : transcript
      }))
    }
    recognitionRef.current = recognition
    recognition.start()
  }

  const emitLiveLocation = (locationData) => {
    const activeSocket = socketRef.current
    if (!liveSessionIdRef.current || !locationData) return
    const lat = Number(locationData.latitude)
    const lng = Number(locationData.longitude)
    if (!Number.isFinite(lat) || !Number.isFinite(lng)) return

    sendLiveSessionFallback({
      action: 'location',
      latitude: lat,
      longitude: lng,
      localisation: locationData.localisation
    })
    if (!activeSocket) return
    activeSocket.emit('live_recording_location', {
      sessionId: liveSessionIdRef.current,
      type: pendingLiveMetaRef.current.type || formData.type,
      titre: pendingLiveMetaRef.current.titre || formData.titre || `Signalement : ${getTypeLabel(formData.type)}`,
      latitude: lat,
      longitude: lng,
      localisation: locationData.localisation
    })
  }

  const sendLiveSessionFallback = (payload = {}) => {
    if (!liveSessionIdRef.current || typeof window === 'undefined') return
    // Socket.IO est le canal prioritaire. Le POST ne sert que de secours
    // lorsque le téléphone n'est pas connecté au canal temps réel.
    if (socketRef.current?.connected) return
    const token = localStorage.getItem('token')
    if (!token) return

    const meta = pendingLiveMetaRef.current || {}
    fetch(`${API_BASE}/api/signalements/live-session`, {
      method: 'POST',
      headers: {
        'Authorization': `Bearer ${token}`,
        'Content-Type': 'application/json'
      },
      body: JSON.stringify({
        sessionId: liveSessionIdRef.current,
        type: meta.type || formData.type,
        titre: meta.titre || formData.titre || `Signalement : ${getTypeLabel(formData.type)}`,
        description: meta.description || formData.description,
        latitude,
        longitude,
        localisation: formData.localisation || null,
        ...payload
      })
    }).then(async (response) => {
      if (!response.ok) throw new Error(`HTTP ${response.status}`)
    }).catch((error) => {
      console.warn('[Direct urgence] Canal de secours indisponible:', error)
    })
  }

  const startLiveFrameBroadcast = (stream) => {
    if (liveFrameTimerRef.current) return

    if (stream && !liveVideoRef.current) {
      const liveVideo = document.createElement('video')
      liveVideo.muted = true
      liveVideo.playsInline = true
      liveVideo.srcObject = stream
      liveVideo.play().catch(() => {})
      liveVideoRef.current = liveVideo
    }

    liveFrameTimerRef.current = setInterval(() => {
      const video = videoPreviewRef.current || liveVideoRef.current
      if (!video || video.readyState < 2 || !liveSessionIdRef.current) return

      const sourceWidth = video.videoWidth || 1280
      const sourceHeight = video.videoHeight || 720
      const frameWidth = Math.min(sourceWidth, 960)
      const frameHeight = Math.round(frameWidth * (sourceHeight / sourceWidth))
      const canvas = document.createElement('canvas')
      canvas.width = frameWidth
      canvas.height = frameHeight
      const ctx = canvas.getContext('2d')
      if (!ctx) return

      ctx.drawImage(video, 0, 0, canvas.width, canvas.height)
      // Réduire le poids des images envoyées sans supprimer le canal de secours.
      const frame = canvas.toDataURL('image/jpeg', 0.6)
      const activeSocket = socketRef.current
      if (activeSocket?.connected) {
        activeSocket.emit('live_recording_frame', {
          sessionId: liveSessionIdRef.current,
          frame
        })
      } else {
        // Si Socket.IO est momentanément indisponible, le POST REST maintient
        // le direct au lieu de laisser la police sans nouvelles images.
        sendLiveSessionFallback({
          action: 'frame',
          frame
        })
      }
    }, 1200)
  }

  const stopLiveFrameBroadcast = () => {
    if (liveFrameTimerRef.current) {
      clearInterval(liveFrameTimerRef.current)
      liveFrameTimerRef.current = null
    }
    if (liveVideoRef.current) {
      liveVideoRef.current.srcObject = null
      liveVideoRef.current = null
    }
  }

  const getLocationFromIpFallback = async ({ silent = false } = {}) => {
    const message = 'La position par adresse IP n’est pas assez précise. Choisissez le point exact sur la carte ou autorisez le GPS.'
    setGeoError(message)
    if (!silent) toast.info(message)
    return { latitude: null, longitude: null, localisation: '', approximate: true }
  }

  const handleMapLocation = async (lat, lng) => {
    const selectedLat = Number(lat)
    const selectedLng = Number(lng)
    const coordsLabel = `GPS: ${selectedLat.toFixed(6)}, ${selectedLng.toFixed(6)}`
    setLatitude(selectedLat)
    setLongitude(selectedLng)
    saveLastGpsLocation({ latitude: selectedLat, longitude: selectedLng, accuracy: null })
    setGeoError(null)
    setFormData(prev => ({ ...prev, localisation: coordsLabel, latitude: selectedLat, longitude: selectedLng }))
    emitLiveLocation({ latitude: selectedLat, longitude: selectedLng, localisation: coordsLabel })

    try {
      const place = await reverseGeocodePlace(selectedLat, selectedLng)
      if (place) {
        setFormData(prev => ({
          ...prev,
          localisation: prev.localisation === coordsLabel ? place : prev.localisation,
          latitude: selectedLat,
          longitude: selectedLng
        }))
        emitLiveLocation({ latitude: selectedLat, longitude: selectedLng, localisation: place })
      }
    } catch (error) {
      console.warn('Adresse du point sélectionné indisponible:', error.message)
    }
  }

  const requestGeolocation = async () => {
    setGeoError(null)

    if (typeof navigator === 'undefined' || !navigator.geolocation) {
      toast.error('Géolocalisation non prise en charge par votre navigateur')
      setGeoError('Géolocalisation non prise en charge')
      return
    }

    navigator.geolocation.getCurrentPosition(async (pos) => {
      const lat = pos.coords.latitude
      const lng = pos.coords.longitude
      setLatitude(lat)
      setLongitude(lng)
      saveLastGpsLocation({ latitude: lat, longitude: lng, accuracy: pos.coords.accuracy })
      // Keep a short, actionable place name for responders: quartier · ville.
      try {
        const addr = await reverseGeocodePlace(lat, lng)
        if (addr) {
          setFormData(prev => ({
            ...prev,
            localisation: shouldReplaceAutoLocation(prev.localisation) ? addr : prev.localisation,
            latitude: lat,
            longitude: lng
          }))
          toast.success('📍 Localisation automatique trouvée')
        } else {
          setFormData(prev => ({ ...prev, latitude: lat, longitude: lng }))
          toast.success('📍 Coordonnées GPS récupérées')
        }
      } catch (e) {
        setFormData(prev => ({ ...prev, latitude: lat, longitude: lng }))
        toast.success('📍 Coordonnées GPS récupérées')
      }
    }, (err) => {
      if (err.code === 1) {
        toast.error('Accès à la géolocalisation refusé')
        setGeoError('Accès à la géolocalisation refusé. Saisissez manuellement la localisation.')
      } else {
        toast.error('Impossible de récupérer la géolocalisation')
        setGeoError('Impossible de récupérer la géolocalisation')
      }
      console.log('Géolocalisation erreur:', err)
    }, { enableHighAccuracy: false, timeout: 45000, maximumAge: 600000 })
  }

  const getAutomaticLocation = async ({ silent = false } = {}) => {
    setGeoError(null)
    setGpsLoading(true)

    if (typeof navigator === 'undefined' || !navigator.geolocation) {
      const message = 'La géolocalisation n’est pas prise en charge par ce navigateur. Choisissez le point sur la carte ou saisissez l’adresse.'
      setGeoError(message)
      if (!silent) toast.error(message)
      setGpsLoading(false)
      return null
    }

    return new Promise((resolve) => {
      let completed = false
      const finishWithError = (err) => {
        if (completed) return
        completed = true
        let message = 'Impossible de récupérer votre position. Vérifiez que la localisation du téléphone est activée, puis réessayez.'
        if (err.code === 1) {
          message = 'Autorisation refusée. Sur Android, ouvrez les paramètres du site signal-moi.sn dans Chrome (icône à gauche de l’adresse), puis autorisez « Localisation ». Revenez ici et appuyez de nouveau sur « Localiser par GPS ». Vous pouvez aussi choisir le point sur la carte.'
        } else if (err.code === 2) {
          message = 'Position GPS indisponible pour le moment. Vous pouvez choisir le lieu sur la carte ou saisir une adresse.'
        } else if (err.code === 3) {
          message = 'Le GPS est trop lent à répondre. Vous pouvez choisir le lieu sur la carte ou saisir une adresse ; le direct et l’envoi du signalement restent possibles.'
        }
        setGeoError(message)
        setGpsLoading(false)
        if (!silent) toast.error(message)
        resolve(null)
      }

      const acceptPosition = async (pos) => {
        if (completed) return
        completed = true
        const lat = pos.coords.latitude
        const lng = pos.coords.longitude
        const coordsLabel = `GPS: ${lat.toFixed(6)}, ${lng.toFixed(6)}`
        setLatitude(lat)
        setLongitude(lng)
        saveLastGpsLocation({ latitude: lat, longitude: lng, accuracy: pos.coords.accuracy })

        let localisation = coordsLabel
        try {
          localisation = await reverseGeocodePlace(lat, lng) || coordsLabel
        } catch (error) {
          console.warn('Adresse GPS indisponible, conservation des coordonnées:', error)
        }

        setFormData(prev => ({
          ...prev,
          localisation: shouldReplaceAutoLocation(prev.localisation) ? localisation : prev.localisation,
          latitude: lat,
          longitude: lng
        }))
        setGpsLoading(false)
        emitLiveLocation({ latitude: lat, longitude: lng, localisation })
        if (!silent) toast.success('Position GPS récupérée. Vérifiez le point sur la carte.')
        resolve({ latitude: lat, longitude: lng, localisation })
      }

      // Première tentative précise, avec délai court. Si elle expire, on relance
      // une recherche moins exigeante qui accepte aussi une position récente en cache.
      navigator.geolocation.getCurrentPosition(acceptPosition, (firstError) => {
        if (firstError.code === 1) {
          finishWithError(firstError)
          return
        }
        navigator.geolocation.getCurrentPosition(acceptPosition, finishWithError, {
          enableHighAccuracy: false,
          timeout: 45000,
          maximumAge: 600000
        })
      }, {
        enableHighAccuracy: false,
        timeout: 20000,
        maximumAge: 600000
      })
    })
  }

  useEffect(() => {
    try {
      const storedLocation = JSON.parse(localStorage.getItem('signal_moi_last_location') || 'null')
      const capturedAt = storedLocation?.capturedAt ? new Date(storedLocation.capturedAt).getTime() : 0
      const isFresh = capturedAt && Date.now() - capturedAt < 10 * 60 * 1000
      const lat = Number(storedLocation?.latitude)
      const lng = Number(storedLocation?.longitude)
      if (isFresh && Number.isFinite(lat) && Number.isFinite(lng)) {
        setLatitude(lat)
        setLongitude(lng)
        setFormData(prev => ({
          ...prev,
          localisation: shouldReplaceAutoLocation(prev.localisation) ? `GPS: ${lat.toFixed(6)}, ${lng.toFixed(6)}` : prev.localisation,
          latitude: lat,
          longitude: lng
        }))
      }
    } catch (error) {
      localStorage.removeItem('signal_moi_last_location')
    }

    // La position n'est demandée qu'après un clic explicite sur le bouton GPS.
  }, [])

  useEffect(() => {
    if (videoPreviewRef.current && liveStream) {
      videoPreviewRef.current.srcObject = liveStream
    }
  }, [liveStream, showVideoPrompt])

  useEffect(() => {
    return () => {
      stopCameraStream()
      stopLiveFrameBroadcast()
      if (recordingTimerRef.current) {
        clearTimeout(recordingTimerRef.current)
      }
      if (recordedVideoUrl) {
        URL.revokeObjectURL(recordedVideoUrl)
      }
      if (audioPreviewUrl) {
        URL.revokeObjectURL(audioPreviewUrl)
      }
      stopAudioStream()
    }
  }, [recordedVideoUrl, audioPreviewUrl])

  const handleChange = (e) => {
    const { name, value, type, checked } = e.target
    setFormData(prev => ({
      ...prev,
      [name]: type === 'checkbox' ? checked : value
    }))
  }

  const handleQuickType = (type, label) => {
    setFormData(prev => ({
      ...prev,
      type,
      titre: prev.titre || `Signalement : ${label}`,
      description: prev.description || SIMPLE_DESCRIPTIONS[type] || `Je signale: ${label}`
    }))
    setIsTypePickerOpen(false)
    if (typeof document !== 'undefined') {
      window.setTimeout(() => document.getElementById('formulaire-signalement')?.scrollIntoView({ behavior: 'smooth', block: 'start' }), 80)
    }
  }

  const startEmergencyLive = (type) => {
    const label = getTypeLabel(type)
    const title = type === 'violence' ? 'Alerte citoyenne urgente' : `Signalement : ${label}`
    setFormData(prev => ({
      ...prev,
      type,
      titre: prev.titre || title,
      description: prev.description || SIMPLE_DESCRIPTIONS[type] || `Je signale: ${label}`
    }))
    setIsTypePickerOpen(false)
    // Ouvrir le panneau ne doit jamais activer la caméra.
    // Le citoyen doit appuyer explicitement sur « Filmer maintenant ».
    setShowVideoPrompt(true)
  }

  useEffect(() => {
    if (!router.isReady || router.query.alerte !== '1' || emergencyAutostartRef.current) return
    emergencyAutostartRef.current = true
    const emergencyType = 'violence'
    setFormData(prev => ({
      ...prev,
      type: emergencyType,
      titre: prev.titre || 'Alerte citoyenne urgente',
      description: prev.description || SIMPLE_DESCRIPTIONS[emergencyType]
    }))
    setIsTypePickerOpen(false)
    setShowVideoPrompt(true)
  }, [router.isReady, router.query.alerte])

  useEffect(() => {
    if (!router.isReady || router.query.direct !== '1') return
    // Le tableau de bord peut ouvrir directement le parcours de direct.
    // La caméra reste soumise à une action explicite et aux permissions du navigateur.
    startEmergencyLive('violence')
  }, [router.isReady, router.query.direct])

  useEffect(() => {
    if (!router.isReady || !router.query.type) return
    const requestedType = String(router.query.type)
    const quickType = QUICK_TYPES.find(item => item.value === requestedType)
    if (!quickType) return
    if (VIDEO_PROMPT_TYPES.includes(quickType.value)) {
      startEmergencyLive(quickType.value)
    } else {
      handleQuickType(quickType.value, quickType.label)
    }
  }, [router.isReady, router.query.type])

  const handleFileChange = (e) => {
    const selected = Array.from(e.target.files || [])
    e.target.value = ''
    if (!selected.length) return
    setFiles(prev => {
      const remaining = Math.max(0, 5 - prev.length)
      if (selected.length > remaining) toast.info('Cinq fichiers maximum par signalement.')
      return [...prev, ...selected.slice(0, remaining)]
    })
  }

  const removeFile = (index) => {
    setFiles(prev => prev.filter((_, i) => i !== index))
  }

  const stopCameraStream = () => {
    setLiveStream((stream) => {
      if (stream) {
        stream.getTracks().forEach(track => track.stop())
      }
      liveStreamRef.current = null
      setZoomCapabilities(null)
      setCameraZoom(1)
      return null
    })
  }

  const applyCameraZoom = async (nextZoom) => {
    const track = liveStreamRef.current?.getVideoTracks?.()[0]
    if (!track || !zoomCapabilities) return
    const zoom = Math.max(zoomCapabilities.min, Math.min(zoomCapabilities.max, Number(nextZoom)))
    try {
      await track.applyConstraints({ advanced: [{ zoom }] })
      setCameraZoom(zoom)
    } catch (error) {
      toast.info('Le zoom n est pas pris en charge par cette camera')
    }
  }

  const stopAudioStream = () => {
    if (audioStreamRef.current) {
      audioStreamRef.current.getTracks().forEach(track => track.stop())
      audioStreamRef.current = null
    }
  }

  const getAudioMimeType = () => {
    if (typeof MediaRecorder === 'undefined') return ''
    const candidates = ['audio/webm;codecs=opus', 'audio/webm', 'audio/mp4', 'audio/mpeg']
    return candidates.find(type => MediaRecorder.isTypeSupported(type)) || ''
  }

  const startAudioRecording = async () => {
    setAudioRecordingError(null)

    if (audioRecordingState === 'recording') return

    if (typeof navigator === 'undefined' || !navigator.mediaDevices?.getUserMedia || typeof MediaRecorder === 'undefined') {
      setAudioRecordingError('Votre navigateur ne permet pas l enregistrement vocal direct.')
      return
    }

    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true })
      const mimeType = getAudioMimeType()
      const recorder = new MediaRecorder(stream, mimeType ? { mimeType } : undefined)

      audioChunksRef.current = []
      audioStreamRef.current = stream
      audioRecorderRef.current = recorder
      setAudioRecordingState('recording')

      recorder.ondataavailable = (event) => {
        if (event.data && event.data.size > 0) {
          audioChunksRef.current.push(event.data)
        }
      }

      recorder.onstop = () => {
        const finalMimeType = recorder.mimeType || mimeType || 'audio/webm'
        const blob = new Blob(audioChunksRef.current, { type: finalMimeType })
        const extension = finalMimeType.includes('mp4') || finalMimeType.includes('mpeg') ? 'm4a' : 'webm'
        const proofName = `preuve-audio-${Date.now()}.${extension}`
        const proofFile = new File([blob], proofName, { type: finalMimeType })

        if (audioPreviewUrl) {
          URL.revokeObjectURL(audioPreviewUrl)
        }

        const previousProofName = audioRecordingNameRef.current
        audioRecordingNameRef.current = proofName
        setAudioRecordingName(proofName)
        setAudioPreviewUrl(URL.createObjectURL(blob))
        setFiles(prev => [...prev.filter(file => file.name !== previousProofName), proofFile])
        setAudioRecordingState('saved')
        stopAudioStream()
        toast.success('Audio ajoute au signalement')
      }

      recorder.start()
    } catch (error) {
      console.error('[AudioRecording] Error:', error)
      setAudioRecordingState('idle')
      setAudioRecordingError('Impossible d acceder au micro. Autorisez le micro puis reessayez.')
      stopAudioStream()
    }
  }

  const stopAudioRecording = () => {
    const recorder = audioRecorderRef.current
    if (recorder && recorder.state !== 'inactive') {
      setAudioRecordingState('saving')
      recorder.stop()
    } else {
      stopAudioStream()
      setAudioRecordingState('idle')
    }
  }

  const removeAudioRecording = () => {
    const previousProofName = audioRecordingNameRef.current
    if (audioPreviewUrl) {
      URL.revokeObjectURL(audioPreviewUrl)
    }
    audioRecordingNameRef.current = null
    audioChunksRef.current = []
    setAudioPreviewUrl(null)
    setAudioRecordingName(null)
    setAudioRecordingState('idle')
    setFiles(prev => prev.filter(file => file.name !== previousProofName))
    stopAudioStream()
  }

  const getRecordingMimeType = () => {
    if (typeof MediaRecorder === 'undefined') return ''
    // VP8/WebM est mieux pris en charge sur les navigateurs mobiles et postes police.
    const candidates = ['video/webm;codecs=vp8,opus', 'video/webm', 'video/mp4', 'video/webm;codecs=vp9,opus']
    return candidates.find(type => MediaRecorder.isTypeSupported(type)) || ''
  }

  const startVideoRecording = async ({ type = formData.type, title = formData.titre } = {}) => {
    setRecordingError(null)
    const liveType = type || formData.type
    const liveTitle = title || formData.titre || `Signalement : ${getTypeLabel(liveType)}`
    const liveDescription = formData.description || `Signalement urgent: ${getTypeLabel(liveType)}`
    pendingLiveMetaRef.current = { type: liveType, titre: liveTitle, description: liveDescription }

    if (recordingState === 'recording' || recordingState === 'saving') {
      setShowVideoPrompt(true)
      return
    }

    if (typeof navigator === 'undefined' || !navigator.mediaDevices?.getUserMedia || typeof MediaRecorder === 'undefined') {
      setRecordingError('Votre navigateur ne permet pas de filmer directement depuis cette page.')
      return
    }

    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        video: {
          // Qualite suffisante pour identifier la situation, avec un volume
          // de fichier raisonnable pour les reseaux mobiles et le stockage.
          facingMode: { ideal: 'environment' },
          width: { ideal: 640, max: 640 },
          height: { ideal: 360, max: 360 },
          frameRate: { ideal: 24, max: 24 }
        },
        audio: true
      })
      const mimeType = getRecordingMimeType()
      const recorderOptions = {
        ...(mimeType ? { mimeType } : {}),
        // Environ 0,45 Mb/s au total en 360p : une video lisible, mais bien
        // moins lourde qu'un enregistrement natif souvent filme en HD.
        videoBitsPerSecond: 400000,
        audioBitsPerSecond: 48000
      }
      const recorder = new MediaRecorder(stream, recorderOptions)

      const videoTrack = stream.getVideoTracks()[0]
      const capabilities = videoTrack?.getCapabilities?.()
      if (capabilities?.zoom) {
        const zoom = Number(capabilities.zoom.min || 1)
        setZoomCapabilities({ min: zoom, max: Number(capabilities.zoom.max), step: Number(capabilities.zoom.step || 0.1) })
        setCameraZoom(zoom)
      } else {
        setZoomCapabilities(null)
      }

      recordingChunksRef.current = []
      liveChunkSequenceRef.current = 0
      liveChunkSendQueueRef.current = Promise.resolve()
      mediaRecorderRef.current = recorder
      liveStreamRef.current = stream
      setLiveStream(stream)
      setRecordingState('recording')
      const sessionId = liveSessionIdRef.current || `live-${Date.now()}-${Math.random().toString(36).slice(2)}`
      liveSessionIdRef.current = sessionId

      const activeSocket = socketRef.current
      if (activeSocket) {
        activeSocket.emit('live_recording_started', {
          sessionId,
          type: liveType,
          titre: liveTitle,
          description: liveDescription,
          latitude,
          longitude,
          localisation: formData.localisation || null
        })
      }
      sendLiveSessionFallback({
        action: 'start',
        latitude,
        longitude,
        localisation: formData.localisation || null
      })

      // La localisation est facultative pour le démarrage et la transmission du direct.
      // Si elle est déjà connue, on la transmet immédiatement ; sinon le bouton GPS
      // pourra l'envoyer plus tard sans interrompre la vidéo.
      if (latitude !== null && longitude !== null) {
        emitLiveLocation({ latitude, longitude, localisation: formData.localisation || `GPS: ${latitude.toFixed(6)}, ${longitude.toFixed(6)}` })
      } else {
        // Le direct ne dépend pas du GPS : la recherche démarre en arrière-plan.
        // Dès qu'une position est disponible, elle est envoyée à la police.
        getAutomaticLocation({ silent: true })
      }

      recorder.ondataavailable = (event) => {
        if (event.data && event.data.size > 0) {
          recordingChunksRef.current.push(event.data)
          const sequence = ++liveChunkSequenceRef.current
          // FileReader est asynchrone : la file preserve l'ordre reel de la
          // video, indispensable pour que la police puisse la relire et la
          // telecharger sans trou.
          liveChunkSendQueueRef.current = liveChunkSendQueueRef.current
            .then(() => blobToDataUrl(event.data))
            .then((chunk) => {
              const currentSocket = socketRef.current
              if (!currentSocket?.connected || !liveSessionIdRef.current) return
              currentSocket.emit('live_recording_chunk', {
                sessionId: liveSessionIdRef.current,
                type: liveType,
                chunk,
                sequence,
                mimeType: recorder.mimeType || mimeType || 'video/webm',
                durationMs: 500
              })
            })
            .catch((error) => console.warn('Fragment video live non transmis:', error))
        }
      }

      recorder.onstop = async () => {
        // MediaRecorder peut livrer le dernier fragment juste avant onstop.
        // Attendre la file garantit que le commissariat le recoit avant la
        // fermeture de la session live.
        await liveChunkSendQueueRef.current
        stopLiveFrameBroadcast()
        if (skipVideoRef.current) {
          skipVideoRef.current = false
          recordingChunksRef.current = []
          setRecordingState('idle')
          const activeSocket = socketRef.current
          if (activeSocket && liveSessionIdRef.current) {
            activeSocket.emit('live_recording_stopped', { sessionId: liveSessionIdRef.current, type: liveType })
          }
          sendLiveSessionFallback({ action: 'stop' })
          stopCameraStream()
          submitSignalement()
          return
        }
        const finalMimeType = recorder.mimeType || mimeType || 'video/webm'
        const blob = new Blob(recordingChunksRef.current, { type: finalMimeType })
        const extension = finalMimeType.includes('mp4') ? 'mp4' : 'webm'
        const proofName = `preuve-video-${Date.now()}.${extension}`
        const proofFile = new File([blob], proofName, { type: finalMimeType })

        if (recordedVideoUrl) {
          URL.revokeObjectURL(recordedVideoUrl)
        }

        const previousProofName = recordedVideoNameRef.current
        recordedVideoNameRef.current = proofName
        setRecordedVideoName(proofName)
        setRecordedVideoUrl(URL.createObjectURL(blob))
        setFiles(prev => [...prev.filter(file => file.name !== previousProofName), proofFile])
        setRecordingState('saved')
        const activeSocket = socketRef.current
        if (activeSocket && liveSessionIdRef.current) {
          activeSocket.emit('live_recording_stopped', {
            sessionId: liveSessionIdRef.current,
            type: liveType
          })
        }
        sendLiveSessionFallback({ action: 'stop' })
        stopCameraStream()
      }

      // Le decoupage ne recompresse pas : il sert uniquement a transporter
      // progressivement la video dans sa qualite native.
      recorder.start(500)
      startLiveFrameBroadcast(stream)
    } catch (error) {
      console.error('[VideoRecording] Error:', error)
      setRecordingState('idle')
      setRecordingError('Impossible d acceder a la camera. Verifiez les permissions puis reessayez.')
      stopLiveFrameBroadcast()
      stopCameraStream()
    }
  }

  const stopVideoRecording = () => {
    if (recordingTimerRef.current) {
      clearTimeout(recordingTimerRef.current)
      recordingTimerRef.current = null
    }

    const recorder = mediaRecorderRef.current
    if (recorder && recorder.state !== 'inactive') {
      setRecordingState('saving')
      recorder.stop()
      stopLiveFrameBroadcast()
      stopCameraStream()
    } else {
      stopCameraStream()
    }
  }

  const supportPlatform = async () => {
    setShowSupportPrompt(false)
    // Le lien marchand Wave ne préremplit pas le montant : copier la référence
    // pour rappeler la contribution facultative de 50 F CFA.
    try {
      await navigator.clipboard?.writeText('Soutien Signal-Moi - 50 F CFA')
    } catch (error) {
      console.warn('[Soutien Signal-Moi] Copie de la référence indisponible.')
    }
    // Sur mobile, le lien universel ouvre Wave si l'application est installée.
    window.location.assign(WAVE_MERCHANT_URL)
  }

  const continueAfterSupportPrompt = () => {
    setShowSupportPrompt(false)
    const wantsComplaintInfo = window.confirm(
      'Votre signalement a été transmis.\\n\\nPour un vol, une agression, une violence ou tout préjudice personnel, le signalement ne remplace pas une plainte officielle.\\n\\nVoulez-vous voir pourquoi et comment déposer plainte ?'
    )
    router.push(wantsComplaintInfo ? `/plainte?signalement=${encodeURIComponent(submittedReportId || '')}` : '/citizen/dashboard')
  }

  const submitSignalement = async () => {
    setLoading(true)

    try {
      const token = localStorage.getItem('token')
      if (!user || !user.id) {
        toast.error('Veuillez vous reconnecter')
        router.push('/login')
        return
      }

      if (audioRecordingState === 'recording' || audioRecordingState === 'saving') {
        toast.info('Arretez l enregistrement vocal avant d envoyer.')
        setLoading(false)
        return
      }

      const selectedLabel = getTypeLabel(formData.type)
      const titreValue = formData.titre.trim() || `Signalement : ${selectedLabel}`
      const descriptionValue = formData.description.trim() || SIMPLE_DESCRIPTIONS[formData.type] || `Je signale: ${selectedLabel}`

      if (!formData.type) {
        toast.error('Choisissez le type de probleme.')
        return
      }

      let localisationValue = formData.localisation.trim()
      let latitudeValue = latitude
      let longitudeValue = longitude
      const includesLiveVideo = files.some((file) => /^preuve-video-\d+\.(webm|mp4)$/i.test(String(file.name || '')))

      // Une estimation par IP ne doit jamais être enregistrée comme lieu réel.
      if (isApproximateLocation(localisationValue)) localisationValue = ''

      if (!localisationValue && includesLiveVideo) {
        // Ne jamais bloquer l'envoi d'une preuve urgente pour une absence de GPS.
        localisationValue = 'Localisation à préciser (GPS non disponible)'
      }

      if (!localisationValue) {
        toast.error('Choisissez le point exact sur la carte ou saisissez un quartier et une ville avant l’envoi.')
        setLoading(false)
        return
      }

      const fd = new FormData()
      fd.append('titre', titreValue)
      fd.append('description', descriptionValue)
      fd.append('type', formData.type)
      fd.append('localisation', localisationValue)
      fd.append('estAnonyme', String(formData.estAnonyme === true))
      if (files.some((file) => /^preuve-video-\d+\.(webm|mp4)$/i.test(String(file.name || '')))) {
        fd.append('is_live_recording', 'true')
      }
      // append coordinates if available (from geolocation or map)
      if (latitudeValue !== null) fd.append('latitude', latitudeValue)
      if (longitudeValue !== null) fd.append('longitude', longitudeValue)

      // Append files
      files.forEach((f) => fd.append('fichiers', f))

      const response = await fetch(`${API_BASE}/api/signalements`, {
        method: 'POST',
        headers: {
          'Authorization': `Bearer ${token}`
          // Do not set Content-Type; browser will set multipart boundaries
        },
        body: fd
      })

      if (response.ok) {
        const created = await response.json().catch(() => ({}))
        toast.success('Signalement créé avec succès !')
        setSubmittedReportId(created.id || created.signalement?.id || null)
        setShowSupportPrompt(true)
      } else {
        const rawError = await response.text()
        let error = {}
        try {
          error = rawError ? JSON.parse(rawError) : {}
        } catch {
          error = { error: rawError }
        }
        const friendlyErrors = {
          400: 'Certaines informations sont incomplètes ou incorrectes. Vérifiez le type, la description et le lieu du signalement.',
          401: 'Votre session a expiré. Reconnectez-vous pour envoyer votre signalement.',
          403: 'Votre compte ne permet pas cette action. Reconnectez-vous ou contactez l’équipe Signal-Moi.',
          413: 'Les fichiers ajoutés sont trop volumineux. Réduisez leur taille ou envoyez le signalement sans pièce jointe.',
          429: 'Trop de tentatives ont été effectuées. Patientez un instant avant de réessayer.',
          500: 'Le serveur rencontre un problème. Votre signalement n’a pas été confirmé ; réessayez un peu plus tard.',
          503: 'Le service est momentanément indisponible. Réessayez dans quelques instants.'
        }
        const serverMessage = typeof error.error === 'string' && error.error.trim()
          ? error.error.trim()
          : ''
        const safeServerMessage = serverMessage && serverMessage.length <= 220 && !/stack|exception|sql|database|postgres|undefined|null/i.test(serverMessage)
          ? serverMessage
          : ''
        toast.error(safeServerMessage || friendlyErrors[response.status] || `L’envoi n’a pas abouti (erreur ${response.status}). Vos informations restent dans le formulaire : vous pouvez réessayer.`)
      }
    } catch (error) {
      console.error('[NewSignalement] Error:', error)
      toast.error('Connexion interrompue. Votre signalement n’a pas été confirmé ; vérifiez votre réseau puis réessayez.')
    } finally {
      setLoading(false)
    }
  }


  const continueWithoutVideo = () => {
    setShowVideoPrompt(false)
    setRecordedVideoName(null)
    if (recordedVideoUrl) {
      URL.revokeObjectURL(recordedVideoUrl)
      setRecordedVideoUrl(null)
    }
    const previousProofName = recordedVideoNameRef.current
    recordedVideoNameRef.current = null
    if (previousProofName) {
      setFiles(prev => prev.filter(file => file.name !== previousProofName))
    }

    const recorder = mediaRecorderRef.current
    if (recorder && recorder.state !== 'inactive') {
      skipVideoRef.current = true
      setRecordingState('saving')
      recorder.stop()
      return
    }

    stopLiveFrameBroadcast()
    stopCameraStream()
    submitSignalement()
  }
  const handleSubmit = async (e) => {
    e.preventDefault()

    await submitSignalement()
  }

  return (
    <>
      <div data-no-reveal className="citizen-report-page min-h-screen bg-slate-100 pt-16">
        <div className="mx-auto max-w-7xl px-4 py-8 sm:px-6 lg:px-8">
          <div className="page-hero-animated mb-6 overflow-hidden rounded-[2rem] bg-slate-950 text-white shadow-2xl">
            <div className="hero-copy-enter grid gap-8 p-6 sm:p-8 lg:grid-cols-[1fr_320px] lg:items-end">
              <div>
                <p className="text-sm font-semibold uppercase tracking-[0.22em] text-red-300">Signalement citoyen</p>
                <h1 className="mt-3 max-w-3xl text-3xl font-black leading-tight sm:text-5xl">Alerter vite, clairement, avec la bonne position</h1>
                <p className="mt-4 max-w-2xl text-base leading-7 text-slate-200">Choisissez, localisez, envoyez.</p>
              </div>
              <div className="grid gap-3 rounded-3xl border border-white/10 bg-white/10 p-4">
                {['Choisir le probleme', 'Partager la position', 'Envoyer la preuve'].map((step, index) => (
                  <div key={step} className="flex items-center gap-3">
                    <span className="flex h-9 w-9 items-center justify-center rounded-full bg-white text-sm font-black text-slate-950">{index + 1}</span>
                    <span className="text-sm font-semibold text-slate-100">{step}</span>
                  </div>
                ))}
              </div>
            </div>
          </div>

          <form id="formulaire-signalement" onSubmit={handleSubmit} noValidate className="report-form grid gap-6 lg:grid-cols-[1fr_340px]">
            <div className="space-y-6">
              <section data-reveal className="rounded-[1.75rem] border border-slate-200 bg-white p-5 shadow-sm sm:p-7">
                <div className="mb-5 flex items-start justify-between gap-4">
                  <div><h2 className="text-2xl font-black text-slate-950">Titre du signalement</h2></div>
                </div>
                <input type="text" name="titre" value={formData.titre} onChange={handleChange} className="w-full rounded-2xl border border-slate-300 bg-slate-50 px-5 py-4 text-lg font-semibold text-slate-950 outline-none transition placeholder:text-slate-400 focus:border-red-500 focus:bg-white focus:ring-4 focus:ring-red-100" placeholder="Ex. : Accident au marché" />
                <p className="mt-3 text-sm text-slate-500">Facultatif.</p>
              </section>

              <section data-reveal className="rounded-[1.75rem] border border-slate-200 bg-white p-5 shadow-sm sm:p-7">
                <div className="mb-4 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                  <div>
                    <h2 className="text-2xl font-black text-slate-950">Quel est le problème ?</h2>
                  </div>
                  <button
                    type="button"
                    onClick={() => speakHelp('Choisissez le probleme. Violence si on attaque quelqu un. Accident si une personne est blessee. Vol si quelque chose a ete vole. Eclairage si la lumiere ne marche pas. Route si la route est abimee.')}
                    className="rounded-2xl border border-slate-200 bg-slate-950 px-4 py-3 text-sm font-bold text-white shadow-sm transition hover:bg-slate-800"
                  >
                    Ecouter l aide
                  </button>
                </div>
                {isTypePickerOpen ? (
                  <div className="report-type-grid grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
                    {QUICK_TYPES.map((item) => (
                      <button key={item.value} type="button" onClick={() => VIDEO_PROMPT_TYPES.includes(item.value) ? startEmergencyLive(item.value) : handleQuickType(item.value, item.label)} className={`report-type-option min-h-36 rounded-[1.5rem] border-2 p-5 text-left shadow-sm transition hover:-translate-y-1 hover:shadow-xl ${formData.type === item.value ? 'border-red-500 bg-red-50 shadow-lg ring-4 ring-red-100' : `${item.tone} hover:border-slate-300`}`}>
                        <div className="flex items-start justify-between gap-3"><span className="flex h-14 w-14 items-center justify-center rounded-2xl bg-white text-3xl font-black shadow-sm ring-1 ring-black/5">{item.icon}</span>{formData.type === item.value && <span className="rounded-full bg-red-600 px-3 py-1 text-xs font-bold text-white">Choisi</span>}</div>
                        <div className="mt-4 text-xl font-black">{item.label}</div><div className="mt-2 text-sm font-semibold opacity-75">{item.hint}</div>
                      </button>
                    ))}
                  </div>
                ) : (
                  <div className="flex items-center justify-between gap-4 rounded-2xl border border-red-100 bg-red-50 p-4">
                    <div><p className="text-xs font-bold uppercase tracking-wide text-red-700">Type choisi</p><p className="mt-1 text-lg font-black text-slate-950">{getTypeLabel(formData.type)}</p></div>
                    <button type="button" onClick={() => setIsTypePickerOpen(true)} className="rounded-xl border border-red-200 bg-white px-4 py-2 text-sm font-bold text-red-700 transition hover:bg-red-100">Changer</button>
                  </div>
                )}
              </section>

              {VIDEO_PROMPT_TYPES.includes(formData.type) && (
                <section data-reveal className="rounded-[1.75rem] border border-red-200 bg-red-50 p-5 shadow-sm sm:p-7">
                  <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
                    <div>
                      <p className="text-sm font-black uppercase tracking-wide text-red-700">Cas urgent</p>
                      <h2 className="mt-1 text-2xl font-black text-slate-950">{getTypeLabel(formData.type)} : besoin d’aide immédiate ?</h2>
                      <p className="mt-2 text-sm leading-6 text-slate-700">Le formulaire reste disponible ci-dessous. Vous pouvez aussi ajouter un direct vidéo pour aider les équipes à évaluer la situation.</p>
                    </div>
                    <button
                      type="button"
                      onClick={() => setShowVideoPrompt(true)}
                      className="shrink-0 rounded-2xl bg-red-600 px-5 py-3 text-sm font-black text-white shadow-lg shadow-red-600/20 transition hover:bg-red-700"
                    >
                      {hasRecordedVideo ? 'Voir la vidéo' : 'Démarrer un direct'}
                    </button>
                  </div>
                </section>
              )}

              <section data-reveal className="rounded-[1.75rem] border border-slate-200 bg-white p-5 shadow-sm sm:p-7">
                <div className="mb-3 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                  <label className="block text-lg font-black text-slate-900">Expliquez avec vos mots</label>
                  <button type="button" onClick={startDescriptionDictation} className={`rounded-2xl px-4 py-3 text-sm font-bold transition ${isListening ? 'bg-red-600 text-white' : 'bg-slate-950 text-white hover:bg-slate-800'}`}>
                    {isListening ? 'Je vous ecoute...' : 'Parler au telephone'}
                  </button>
                </div>
                <textarea name="description" rows="5" value={formData.description} onChange={handleChange} className="w-full rounded-2xl border border-slate-300 px-5 py-4 text-lg outline-none transition focus:border-red-500 focus:ring-4 focus:ring-red-100" placeholder="Dites simplement ce qui se passe..."></textarea>
                <p className="mt-2 text-sm text-slate-500">Une phrase suffit.</p>
              </section>

              <section data-reveal className="overflow-hidden rounded-[1.75rem] border border-cyan-200 bg-gradient-to-br from-cyan-50 via-white to-blue-50 p-5 shadow-sm sm:p-7">
                <div className="mb-5 flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
                  <div>
                    <p className="text-sm font-black uppercase tracking-wide text-cyan-700">Signalement vocal</p>
                    <h2 className="mt-1 text-2xl font-black text-slate-950">Parler, ecouter, envoyer</h2>
                    <p className="mt-2 max-w-2xl text-sm leading-6 text-slate-600">
                      Appuyez, racontez ce qui se passe, puis envoyez. L audio sera ajoute automatiquement aux preuves.
                    </p>
                  </div>
                  <div className={`rounded-full px-4 py-2 text-xs font-black ${audioRecordingState === 'recording' ? 'bg-red-600 text-white' : audioRecordingState === 'saved' ? 'bg-emerald-600 text-white' : 'bg-white text-slate-700 ring-1 ring-slate-200'}`}>
                    {audioRecordingState === 'recording' ? 'Micro actif' : audioRecordingState === 'saved' ? 'Audio pret' : 'Pret'}
                  </div>
                </div>

                <div className="grid gap-4 lg:grid-cols-[1fr_auto] lg:items-center">
                  <div className="rounded-3xl border border-white/80 bg-white/85 p-4 shadow-sm">
                    {audioPreviewUrl ? (
                      <div className="space-y-3">
                        <audio src={audioPreviewUrl} controls className="w-full" />
                        <p className="truncate text-sm font-bold text-slate-700">{audioRecordingName}</p>
                      </div>
                    ) : (
                      <div className="flex min-h-24 items-center gap-4">
                        <div className={`flex h-16 w-16 items-center justify-center rounded-2xl text-3xl font-black ${audioRecordingState === 'recording' ? 'animate-pulse bg-red-600 text-white' : 'bg-cyan-100 text-cyan-700'}`}>
                          {audioRecordingState === 'recording' ? 'REC' : 'MIC'}
                        </div>
                        <div>
                          <p className="font-black text-slate-900">{audioRecordingState === 'recording' ? 'Enregistrement en cours...' : 'Aucun audio enregistre'}</p>
                          <p className="mt-1 text-sm text-slate-500">Le micro peut aider les personnes qui ne savent pas écrire.</p>
                        </div>
                      </div>
                    )}
                  </div>

                  <div className="flex flex-col gap-3 sm:flex-row lg:w-56 lg:flex-col">
                    {audioRecordingState === 'recording' ? (
                      <button type="button" onClick={stopAudioRecording} className="rounded-2xl bg-red-600 px-5 py-4 font-black text-white shadow-lg shadow-red-600/20 transition hover:bg-red-700">
                        Arreter l audio
                      </button>
                    ) : (
                      <button type="button" onClick={startAudioRecording} disabled={audioRecordingState === 'saving'} className="rounded-2xl bg-cyan-700 px-5 py-4 font-black text-white shadow-lg shadow-cyan-700/20 transition hover:bg-cyan-800 disabled:opacity-60">
                        {audioRecordingState === 'saved' ? 'Recommencer' : audioRecordingState === 'saving' ? 'Sauvegarde...' : 'Enregistrer ma voix'}
                      </button>
                    )}
                    {audioPreviewUrl && (
                      <button type="button" onClick={removeAudioRecording} className="rounded-2xl border border-slate-300 bg-white px-5 py-4 font-black text-slate-700 transition hover:bg-slate-50">
                        Supprimer
                      </button>
                    )}
                  </div>
                </div>

                {audioRecordingError && <p className="mt-4 rounded-2xl bg-red-50 p-3 text-sm font-semibold text-red-700">{audioRecordingError}</p>}
              </section>

              <section data-reveal className="rounded-[1.75rem] border border-slate-200 bg-white p-5 shadow-sm sm:p-7">
                <div className="mb-4 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                  <div>
                    <p className="text-sm font-bold uppercase tracking-wide text-blue-700">Position</p>
                    <h2 className="text-2xl font-black text-slate-950">Où faut-il intervenir ?</h2>
                  </div>
                  <button type="button" onClick={getAutomaticLocation} disabled={gpsLoading} className="rounded-2xl bg-blue-600 disabled:cursor-wait disabled:opacity-60 px-5 py-3 text-sm font-bold text-white shadow-lg shadow-blue-600/20 transition hover:bg-blue-700">{gpsLoading ? 'Recherche GPS…' : 'Localiser par GPS'}</button>
                </div>
                <input type="text" name="localisation" value={formData.localisation} onChange={handleChange} className="w-full rounded-2xl border border-slate-300 bg-slate-50 px-5 py-4 outline-none transition focus:border-blue-500 focus:bg-white focus:ring-4 focus:ring-blue-100" placeholder="Ex. : Marché central, Sédhiou" />
                <div className="mt-3 inline-flex rounded-full bg-slate-100 px-4 py-2 text-sm font-bold text-slate-700">
                  {latitude != null && longitude != null ? `GPS actif: ${latitude.toFixed(5)}, ${longitude.toFixed(5)}` : 'GPS pas encore activée'}
                </div>
                {gpsLoading && <p role="status" className="mt-2 text-sm font-semibold text-blue-700">Recherche de votre position en cours…</p>}
                {geoError && <p role="alert" className="text-sm text-red-600 mt-2">{geoError}</p>}
                <p className="mt-3 text-sm text-slate-600">La position par IP n’est jamais utilisée comme adresse. Cliquez sur la carte pour choisir le lieu exact; vous pouvez ensuite préciser le quartier.</p>
                <div className="mt-4 overflow-hidden rounded-2xl border border-slate-200">
                  <LeafletMap lat={latitude} lng={longitude} setLat={setLatitude} setLng={setLongitude} onSelect={handleMapLocation} />
                </div>
              </section>

              <section data-reveal className="rounded-[1.75rem] border border-slate-200 bg-white p-5 shadow-sm sm:p-7">
                <div className="mb-4">
                  <p className="text-sm font-bold uppercase tracking-wide text-emerald-700">Preuves</p>
                  <h2 className="text-2xl font-black text-slate-950">Ajouter photo, video ou audio</h2>
                </div>
                <input type="file" multiple accept="image/*,video/*,audio/*,.pdf,.doc,.docx,.xls,.xlsx,.ppt,.pptx,.odt,.ods,.odp,.rtf,.txt,.csv" onChange={handleFileChange} className="w-full rounded-2xl border border-dashed border-slate-300 bg-slate-50 p-5 text-sm text-slate-600 file:mr-4 file:rounded-xl file:border-0 file:bg-red-600 file:px-5 file:py-3 file:font-bold file:text-white hover:border-red-300 hover:bg-red-50/40" />
                {files.length > 0 && (
                  <div className="mt-4">
                    <p className="text-sm font-medium text-gray-700 mb-3">{files.length} fichier(s) sélectionné(s)</p>
                    <div className="grid grid-cols-2 md:grid-cols-3 gap-4">
                      {filePreviews.map(({ file: f, url: objectUrl }, i) => {
                        const isImage = f.type.startsWith('image/')
                        const isVideo = f.type.startsWith('video/')
                        const isAudio = f.type.startsWith('audio/')
                        const sizeMB = (f.size / 1024 / 1024).toFixed(2)
                        
                        return (
                          <div key={i} className="relative overflow-hidden rounded-xl border border-slate-200 bg-slate-50 transition hover:shadow-md">
                            {/* Preview */}
                            <div className="group relative flex h-32 w-full items-center justify-center bg-slate-100">
                              {isImage && (
                                <img src={objectUrl} alt={f.name} className="w-full h-full object-cover" />
                              )}
                              {isVideo && (
                                <div className="text-4xl">🎥</div>
                              )}
                              {isAudio && (
                                <div className="text-4xl">🎵</div>
                              )}
                              {!isImage && !isVideo && !isAudio && (
                                <div className="text-4xl">📄</div>
                              )}
                              {/* Remove button overlay */}
                              <button
                                type="button"
                                onClick={() => removeFile(i)}
                                className="absolute right-2 top-2 flex h-7 w-7 items-center justify-center rounded-full bg-red-600 text-xs font-bold text-white opacity-0 transition group-hover:opacity-100"
                              >
                                ✕
                              </button>
                            </div>
                            {/* File info */}
                            <div className="p-2">
                              <p className="truncate text-xs font-semibold text-slate-900">{f.name}</p>
                              <p className="mt-1 text-xs text-slate-500">{sizeMB} MB</p>
                            </div>
                          </div>
                        )
                      })}
                    </div>
                  </div>
                )}
              </section>
            </div>

            <aside className="space-y-4 lg:sticky lg:top-24 lg:self-start">
              <div className="rounded-[1.75rem] border border-slate-200 bg-white p-5 shadow-sm">
                <p className="text-sm font-bold uppercase tracking-wide text-slate-500">Resume</p>
                <div className="mt-4 space-y-3 text-sm">
                  <div className="flex items-center justify-between gap-3 rounded-2xl bg-slate-50 p-3">
                    <span className="font-semibold text-slate-600">Problème</span>
                    <span className="font-black text-slate-950">{getTypeLabel(formData.type)}</span>
                  </div>
                  <div className="flex items-center justify-between gap-3 rounded-2xl bg-slate-50 p-3">
                    <span className="font-semibold text-slate-600">Position</span>
                    <span className={`font-black ${latitude != null && longitude != null ? 'text-emerald-700' : 'text-amber-700'}`}>{latitude != null && longitude != null ? 'GPS active' : 'À confirmer'}</span>
                  </div>
                  <div className="flex items-center justify-between gap-3 rounded-2xl bg-slate-50 p-3">
                    <span className="font-semibold text-slate-600">Preuves</span>
                    <span className="font-black text-slate-950">{files.length}</span>
                  </div>
                </div>
              </div>

              <label className="flex cursor-pointer items-start gap-3 rounded-[1.5rem] border border-slate-200 bg-white p-4 shadow-sm">
                <input type="checkbox" name="estAnonyme" id="anonyme" checked={formData.estAnonyme} onChange={handleChange} className="mt-1 h-4 w-4" />
                <span>
                  <span className="block text-sm font-black text-slate-900">Masquer mon identité au public</span>
                  <span className="mt-1 block text-xs leading-5 text-slate-500">Votre nom n’apparaît pas dans la publication publique. Votre compte reste identifiable par la plateforme et les agents autorisés au traitement du dossier.</span>
                </span>
              </label>

              <div className="rounded-[1.5rem] border border-amber-200 bg-amber-50 p-4 text-sm leading-6 text-amber-950 shadow-sm">
                <p className="font-black">Signalement responsable</p>
                <p className="mt-1">Envoyez seulement des faits reels. Une fausse alerte peut retarder l'aide aux vraies victimes et sera signalee aux equipes autorisees.</p>
              </div>

              <div className="rounded-[1.75rem] border border-slate-200 bg-white p-4 shadow-sm">
                <button type="submit" disabled={loading} className="w-full rounded-2xl bg-red-600 px-5 py-4 text-base font-black text-white shadow-lg shadow-red-600/25 transition hover:bg-red-700 disabled:cursor-not-allowed disabled:opacity-70">{loading ? 'Envoi en cours...' : 'Envoyer le signalement'}</button>
                <button type="button" onClick={() => router.back()} className="mt-3 w-full rounded-2xl border border-slate-300 px-5 py-3 font-bold text-slate-700 transition hover:bg-slate-100">Annuler</button>
              </div>
            </aside>
          </form>
        </div>
      </div>
      {!showVideoPrompt && ['recording', 'saving', 'saved'].includes(recordingState) && (
        <div className="fixed bottom-4 right-4 z-40 flex max-w-[calc(100vw-2rem)] flex-col gap-2 sm:flex-row">
          <button type="button" onClick={() => setShowVideoPrompt(true)} className="rounded-full bg-slate-900 px-5 py-3 text-sm font-black text-white shadow-xl transition hover:bg-slate-700">
            {recordingState === 'recording' ? '● Direct en cours · Ouvrir' : recordingState === 'saving' ? 'Sauvegarde vidéo…' : 'Voir la vidéo enregistrée'}
          </button>
          {recordingState === 'recording' && (
            <button type="button" onClick={stopVideoRecording} className="rounded-full bg-red-600 px-5 py-3 text-sm font-black text-white shadow-xl transition hover:bg-red-700">
              ■ Arrêter le direct
            </button>
          )}
        </div>
      )}
      {showVideoPrompt && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/75 px-4 backdrop-blur-sm">
          <div className="w-full max-w-2xl overflow-hidden rounded-[2rem] bg-white shadow-2xl">
            <div className="border-b border-slate-200 bg-slate-950 p-5 text-white sm:p-6">
              <div className="flex items-start justify-between gap-4">
                <div>
                  <p className="text-xs font-bold uppercase tracking-[0.22em] text-red-300">Preuve video</p>
                  <h2 className="mt-2 text-2xl font-black">Filmer ce qui se passe</h2>
                  <p className="mt-2 text-sm leading-6 text-slate-300">La camera envoie le live a la police et sauvegarde une preuve de 3 minutes maximum.</p>
                </div>
                <button type="button" onClick={() => setShowVideoPrompt(false)} className="shrink-0 rounded-xl border border-white/20 px-3 py-2 text-sm font-bold text-white transition hover:bg-white/10" aria-label="Fermer le panneau du direct">Fermer ✕</button>
              </div>
            </div>

            <div className="p-5 sm:p-6">
              <div className="overflow-hidden rounded-[1.5rem] bg-slate-950 ring-1 ring-slate-200">
                {recordingState === 'recording' || recordingState === 'saving' ? (
                  <video ref={videoPreviewRef} autoPlay playsInline muted className="h-72 w-full object-cover" />
                ) : recordedVideoUrl ? (
                  <video src={recordedVideoUrl} controls className="h-72 w-full object-cover" />
                ) : (
                  <div className="flex h-72 items-center justify-center text-sm font-semibold text-slate-300">
                    Pret a demarrer l enregistrement
                  </div>
                )}
              </div>

              {recordingState === 'recording' && zoomCapabilities && (
                <div className="mt-4 rounded-2xl border border-slate-200 bg-slate-50 p-3">
                  <div className="flex items-center justify-between gap-3">
                    <span className="text-sm font-black text-slate-900">Zoom caméra</span>
                    <span className="rounded-full bg-white px-3 py-1 text-xs font-black text-slate-700 shadow-sm">{cameraZoom.toFixed(1)}×</span>
                  </div>
                  <div className="mt-3 flex items-center gap-3">
                    <button type="button" onClick={() => applyCameraZoom(cameraZoom - zoomCapabilities.step)} disabled={cameraZoom <= zoomCapabilities.min} className="flex h-11 w-11 items-center justify-center rounded-xl bg-slate-950 text-xl font-black text-white transition hover:bg-slate-800 disabled:opacity-40" aria-label="Réduire le zoom">−</button>
                    <input type="range" min={zoomCapabilities.min} max={zoomCapabilities.max} step={zoomCapabilities.step} value={cameraZoom} onChange={(event) => applyCameraZoom(event.target.value)} className="h-2 flex-1 cursor-pointer accent-red-600" aria-label="Niveau de zoom" />
                    <button type="button" onClick={() => applyCameraZoom(cameraZoom + zoomCapabilities.step)} disabled={cameraZoom >= zoomCapabilities.max} className="flex h-11 w-11 items-center justify-center rounded-xl bg-red-600 text-xl font-black text-white transition hover:bg-red-700 disabled:opacity-40" aria-label="Augmenter le zoom">+</button>
                  </div>
                </div>
              )}

              {recordingError && <p className="mt-3 rounded-2xl bg-red-50 p-3 text-sm font-semibold text-red-700">{recordingError}</p>}

              <div className="mt-5 flex flex-col gap-3 sm:flex-row">
                {recordingState === 'recording' ? (
                  <button type="button" onClick={stopVideoRecording} className="flex-1 rounded-2xl bg-red-600 px-5 py-3 font-black text-white shadow-lg shadow-red-600/20 transition hover:bg-red-700">
                    Arreter et sauvegarder
                  </button>
                ) : (
                  <button type="button" onClick={startVideoRecording} disabled={recordingState === 'saving' || loading} className="flex-1 rounded-2xl bg-blue-600 px-5 py-3 font-black text-white shadow-lg shadow-blue-600/20 transition hover:bg-blue-700 disabled:opacity-60">
                    {recordingState === 'saved' ? 'Refilmer' : recordingState === 'saving' ? 'Sauvegarde...' : 'Filmer maintenant'}
                  </button>
                )}

                {recordingState === 'saved' ? (
                  <button type="button" onClick={submitSignalement} disabled={loading} className="flex-1 rounded-2xl bg-red-600 px-5 py-3 font-black text-white shadow-lg shadow-red-600/20 transition hover:bg-red-700 disabled:opacity-60">
                    {loading ? 'Envoi...' : 'Envoyer avec la video'}
                  </button>
                ) : (
                  <button
                    type="button"
                    onClick={continueWithoutVideo}
                    disabled={recordingState === 'saving' || loading}
                    className="flex-1 rounded-2xl border border-slate-300 px-5 py-3 font-black text-slate-700 transition hover:bg-slate-50 disabled:opacity-60"
                  >
                    Continuer sans video
                  </button>
                )}
              </div>
            </div>
          </div>
        </div>
      )}
      {showSupportPrompt && (
        <div className="fixed inset-0 z-[70] flex items-center justify-center bg-slate-950/70 px-4 py-6 backdrop-blur-sm" role="dialog" aria-modal="true" aria-labelledby="support-platform-title">
          <div className="w-full max-w-md rounded-3xl border border-emerald-100 bg-white p-6 shadow-2xl">
            <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-2xl bg-emerald-100 text-3xl" aria-hidden="true">💚</div>
            <p className="mt-4 text-center text-xs font-black uppercase tracking-[0.18em] text-emerald-700">Merci pour votre signalement</p>
            <h2 id="support-platform-title" className="mt-2 text-center text-2xl font-black text-slate-950">Aidez Signal-Moi à continuer</h2>
            <p className="mt-3 text-center text-sm leading-6 text-slate-600">
              Si vous le souhaitez, vous pouvez apporter une contribution de <strong className="text-slate-950">50 F CFA</strong> pour encourager les actions citoyennes portées par Signal-Moi. Chaque geste contribue à faire vivre cette initiative au service de la communauté.
            </p>
            <p className="mt-2 text-center text-xs text-slate-500">Votre soutien est entièrement facultatif. Votre signalement est déjà enregistré, même si vous ne contribuez pas.</p>
            <button type="button" onClick={supportPlatform} className="mt-5 w-full rounded-2xl bg-emerald-600 px-5 py-4 font-black text-white shadow-lg shadow-emerald-600/20 transition hover:bg-emerald-700">
              Soutenir Signal-Moi · 50 F CFA
            </button>
            <button type="button" onClick={continueAfterSupportPrompt} className="mt-3 w-full rounded-2xl border border-slate-300 px-5 py-3 font-bold text-slate-700 transition hover:bg-slate-50">
              Continuer sans contribuer
            </button>
          </div>
        </div>
      )}
    </>
  )
}

