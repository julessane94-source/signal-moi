import { useEffect, useState } from 'react'
import { useRouter } from 'next/router'
import { Button, Card } from '../../../components/ui'
import { toast } from 'react-toastify'
import { API_BASE } from '../../../config/api'

const MAX_IMAGE_SIZE = 5 * 1024 * 1024
const ALLOWED_IMAGE_TYPES = ['image/jpeg', 'image/png', 'image/gif', 'image/webp']

export default function NewCampagne() {
  const router = useRouter()
  const [titre, setTitre] = useState('')
  const [description, setDescription] = useState('')
  const [type, setType] = useState('formation')
  const [dateDebut, setDateDebut] = useState('')
  const [dateFin, setDateFin] = useState('')
  const [lieu, setLieu] = useState('')
  const [image, setImage] = useState(null)
  const [imagePreview, setImagePreview] = useState('')
  const [loading, setLoading] = useState(false)
  const [errors, setErrors] = useState({})
  const [serverError, setServerError] = useState('')

  useEffect(() => {
    if (!localStorage.getItem('token')) router.replace('/login')
  }, [router])

  useEffect(() => {
    return () => {
      if (imagePreview) URL.revokeObjectURL(imagePreview)
    }
  }, [imagePreview])

  const handleImageChange = (event) => {
    const file = event.target.files?.[0]
    setServerError('')
    if (!file) {
      setImage(null)
      setImagePreview('')
      return
    }

    if (!ALLOWED_IMAGE_TYPES.includes(file.type)) {
      setImage(null)
      setImagePreview('')
      setErrors((previous) => ({ ...previous, image: 'Format non accepté. Choisissez une image JPG, PNG, GIF ou WebP.' }))
      event.target.value = ''
      return
    }
    if (file.size > MAX_IMAGE_SIZE) {
      setImage(null)
      setImagePreview('')
      setErrors((previous) => ({ ...previous, image: 'L’image ne doit pas dépasser 5 Mo.' }))
      event.target.value = ''
      return
    }

    setImage(file)
    setImagePreview(URL.createObjectURL(file))
    setErrors((previous) => ({ ...previous, image: '' }))
  }

  const handleSubmit = async (event) => {
    event.preventDefault()
    if (loading) return

    const nextErrors = {}
    if (!titre.trim() || titre.trim().length < 3) nextErrors.titre = 'Le titre doit contenir au moins 3 caractères.'
    if (!type) nextErrors.type = 'Le type est requis.'
    if (!lieu.trim()) nextErrors.lieu = 'Le lieu est requis.'
    if (!dateDebut) nextErrors.dateDebut = 'La date de début est requise.'
    if (!dateFin) nextErrors.dateFin = 'La date de fin est requise.'
    if (dateDebut && dateFin && dateDebut > dateFin) nextErrors.dateFin = 'La date de fin doit être après la date de début.'
    if (Object.keys(nextErrors).length) {
      setErrors((previous) => ({ ...previous, ...nextErrors }))
      return
    }

    const token = localStorage.getItem('token')
    if (!token) {
      toast.error('Votre session a expiré. Veuillez vous reconnecter.')
      router.replace('/login')
      return
    }

    setErrors({})
    setServerError('')
    setLoading(true)

    try {
      let imageData = null
      if (image) {
        imageData = await new Promise((resolve, reject) => {
          const reader = new FileReader()
          reader.onload = () => resolve(reader.result)
          reader.onerror = () => reject(new Error('Impossible de lire le fichier image sur cet appareil.'))
          reader.readAsDataURL(image)
        })
      }

      // Envoyer les données en JSON évite les échecs multipart observés sur
      // certains navigateurs mobiles lors du transfert vers le serveur.
      const response = await fetch(`${API_BASE.replace(/\/$/, '')}/api/collaborator/campaigns`, {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${token}`,
          'Content-Type': 'application/json',
          Accept: 'application/json'
        },
        body: JSON.stringify({
          titre: titre.trim(),
          description: description.trim(),
          type,
          dateDebut,
          dateFin,
          lieu: lieu.trim(),
          imageData,
          imageName: image?.name || null
        })
      })

      const payload = await response.json().catch(() => ({}))
      if (!response.ok) {
        const message = payload.error || payload.message || `Le serveur a répondu avec le code ${response.status}.`
        setServerError(message)
        toast.error(message)
        return
      }

      if (response.status !== 201 || !payload.id) {
        const message = 'Le serveur n’a pas confirmé la création de la campagne.'
        setServerError(message)
        toast.error(message)
        return
      }

      toast.success('Campagne créée avec succès.')
      router.push(`/campagnes/${payload.id}`)
    } catch (error) {
      console.error('[CREATION CAMPAGNE] Échec de la requête :', error)
      const message = error instanceof TypeError
        ? 'Connexion impossible avec le serveur. Vérifiez votre connexion puis réessayez.'
        : 'Une erreur inattendue est survenue pendant la création.'
      setServerError(message)
      toast.error(message)
    } finally {
      setLoading(false)
    }
  }

  return (
    <div className="min-h-screen bg-gray-50 pt-20">
      <div className="mx-auto max-w-3xl px-4">
        <Card className="mt-8 p-8">
          <h1 className="mb-4 text-2xl font-bold">Créer une campagne</h1>
          <form onSubmit={handleSubmit} className="space-y-4">
            <div>
              <label htmlFor="campaign-title" className="block text-sm font-medium text-gray-700">Titre</label>
              <input id="campaign-title" value={titre} onChange={(event) => setTitre(event.target.value)} required minLength={3} className="mt-1 block w-full rounded-md border p-2" />
              {errors.titre && <p className="mt-1 text-sm text-red-600">{errors.titre}</p>}
            </div>

            <div>
              <label htmlFor="campaign-description" className="block text-sm font-medium text-gray-700">Description</label>
              <textarea id="campaign-description" value={description} onChange={(event) => setDescription(event.target.value)} className="mt-1 block h-32 w-full rounded-md border p-2" />
            </div>

            <div>
              <label htmlFor="campaign-image" className="block text-sm font-medium text-gray-700">Image de la campagne (facultative)</label>
              <input id="campaign-image" type="file" accept="image/jpeg,image/png,image/gif,image/webp" onChange={handleImageChange} className="mt-2 block w-full rounded-md border p-2 text-sm" />
              <p className="mt-1 text-xs text-gray-500">Formats acceptés : JPG, PNG, GIF ou WebP — 5 Mo maximum.</p>
              {errors.image && <p className="mt-1 text-sm text-red-600">{errors.image}</p>}
              {imagePreview && (
                <div className="mt-3 flex items-center gap-3">
                  <img src={imagePreview} alt="Aperçu de l’image de campagne" className="h-24 w-24 rounded-md object-cover" />
                  <div className="min-w-0 text-sm text-gray-600">
                    <p className="truncate">{image?.name}</p>
                    <p>{image ? (image.size / (1024 * 1024)).toFixed(2) : '0'} Mo</p>
                    <button type="button" onClick={() => { setImage(null); setImagePreview(''); const input = document.getElementById('campaign-image'); if (input) input.value = '' }} className="mt-1 text-red-600 underline">Retirer l’image</button>
                  </div>
                </div>
              )}
            </div>

            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <div>
                <label htmlFor="campaign-type" className="block text-sm font-medium text-gray-700">Type</label>
                <select id="campaign-type" value={type} onChange={(event) => setType(event.target.value)} className="mt-1 block w-full rounded-md border p-2">
                  <option value="formation">Formation</option>
                  <option value="activite">Activité</option>
                  <option value="sensibilisation">Sensibilisation</option>
                  <option value="marche">Marche</option>
                  <option value="conference">Conférence</option>
                  <option value="autre">Autre</option>
                </select>
              </div>
              <div>
                <label htmlFor="campaign-place" className="block text-sm font-medium text-gray-700">Lieu</label>
                <input id="campaign-place" value={lieu} onChange={(event) => setLieu(event.target.value)} required className="mt-1 block w-full rounded-md border p-2" />
                {errors.lieu && <p className="mt-1 text-sm text-red-600">{errors.lieu}</p>}
              </div>
            </div>

            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <div>
                <label htmlFor="campaign-start" className="block text-sm font-medium text-gray-700">Date de début</label>
                <input id="campaign-start" type="date" value={dateDebut} onChange={(event) => setDateDebut(event.target.value)} required className="mt-1 block w-full rounded-md border p-2" />
                {errors.dateDebut && <p className="mt-1 text-sm text-red-600">{errors.dateDebut}</p>}
              </div>
              <div>
                <label htmlFor="campaign-end" className="block text-sm font-medium text-gray-700">Date de fin</label>
                <input id="campaign-end" type="date" value={dateFin} onChange={(event) => setDateFin(event.target.value)} required min={dateDebut || undefined} className="mt-1 block w-full rounded-md border p-2" />
                {errors.dateFin && <p className="mt-1 text-sm text-red-600">{errors.dateFin}</p>}
              </div>
            </div>

            {serverError && <p role="alert" className="rounded-md bg-red-50 p-3 text-sm text-red-700">{serverError}</p>}
            <div className="flex flex-wrap gap-4">
              <Button type="submit" disabled={loading} className="px-4">{loading ? 'Envoi en cours…' : 'Créer la campagne'}</Button>
              <Button type="button" variant="secondary" disabled={loading} onClick={() => router.push('/collaborator/dashboard')}>Annuler</Button>
            </div>
          </form>
        </Card>
      </div>
    </div>
  )
}
