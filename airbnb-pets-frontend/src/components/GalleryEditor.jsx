import { useRef, useState } from 'react'
import { ImagePlus, Trash2 } from 'lucide-react'
import { useToast } from '../context/ToastContext'
import { Button, Card, CardHeader, ConfirmDialog, Spinner } from './ui'
import { MAX_CAREGIVER_PHOTOS, deleteCaregiverPhoto, updateCaregiverPhotoCaption, uploadCaregiverPhoto } from '../services/caregivers.service'
import { IMAGE_ACCEPT, checkImageFile, fitImage } from '../utils/image'
import { getErrorMessage } from '../utils/format'

// Editor de la galería del cuidador (en "Mi perfil de cuidador"). Las fotos se guardan al instante,
// aparte del formulario del perfil. photos: [{ id, url, caption }]
const GalleryEditor = ({ photos, onChange }) => {
  const toast = useToast()
  const fileRef = useRef(null)
  const [uploading, setUploading] = useState(0)
  const [captions, setCaptions] = useState({})
  const [toDelete, setToDelete] = useState(null)
  const [deleting, setDeleting] = useState(false)

  const room = MAX_CAREGIVER_PHOTOS - photos.length

  const handleFiles = async (e) => {
    const files = [...(e.target.files || [])]
    e.target.value = ''
    if (!files.length) return
    if (files.length > room) toast.info(`Solo puedes agregar ${room} foto${room === 1 ? '' : 's'} más; subimos las primeras.`)
    const batch = files.slice(0, room)
    setUploading(batch.length)
    let current = photos
    for (const file of batch) {
      const invalid = checkImageFile(file)
      if (invalid) {
        toast.error(`${file.name}: ${invalid}`)
      } else {
        try {
          const photo = await uploadCaregiverPhoto(await fitImage(file))
          current = [...current, photo]
          onChange(current)
        } catch (err) {
          toast.error(getErrorMessage(err, `No se pudo subir ${file.name}`))
        }
      }
      setUploading(n => n - 1)
    }
  }

  // La descripción se guarda al salir del campo, si cambió
  const saveCaption = async (photo) => {
    const value = (captions[photo.id] ?? photo.caption ?? '').trim()
    if (value === (photo.caption || '')) return
    try {
      const updated = await updateCaregiverPhotoCaption(photo.id, value || null)
      onChange(photos.map(p => (p.id === photo.id ? updated : p)))
      toast.success('Descripción guardada')
    } catch (err) {
      toast.error(getErrorMessage(err, 'No se pudo guardar la descripción'))
    }
  }

  const handleDelete = async () => {
    setDeleting(true)
    try {
      await deleteCaregiverPhoto(toDelete.id)
      onChange(photos.filter(p => p.id !== toDelete.id))
      toast.success('Foto eliminada')
      setToDelete(null)
    } catch (err) {
      toast.error(getErrorMessage(err, 'No se pudo eliminar la foto'))
    } finally {
      setDeleting(false)
    }
  }

  return (
    <Card>
      <CardHeader
        title="Fotos de tu espacio"
        description={`Muestra dónde se quedarán las mascotas: patio, zona de descanso, paseos… Hasta ${MAX_CAREGIVER_PHOTOS} fotos.`}
        action={<span className="whitespace-nowrap text-xs text-muted">{photos.length}/{MAX_CAREGIVER_PHOTOS}</span>}
      />
      <ul className="grid grid-cols-2 gap-3 sm:grid-cols-3">
        {photos.map(p => (
          <li key={p.id} className="overflow-hidden rounded-xl border border-line bg-surface">
            <div className="relative aspect-[4/3]">
              <img src={p.url} alt={p.caption || ''} className="h-full w-full object-cover" />
              <button
                type="button"
                onClick={() => setToDelete(p)}
                className="absolute right-2 top-2 flex h-8 w-8 items-center justify-center rounded-full bg-black/60 text-white transition hover:bg-red-600"
                aria-label="Eliminar foto"
                title="Eliminar foto"
              >
                <Trash2 className="h-4 w-4" />
              </button>
            </div>
            <input
              value={captions[p.id] ?? p.caption ?? ''}
              onChange={e => setCaptions(c => ({ ...c, [p.id]: e.target.value }))}
              onBlur={() => saveCaption(p)}
              onKeyDown={e => { if (e.key === 'Enter') e.currentTarget.blur() }}
              maxLength={80}
              placeholder="Descripción (opcional)"
              aria-label="Descripción de la foto"
              className="w-full bg-transparent px-3 py-2 text-xs text-fg placeholder:text-muted/70 outline-none focus:bg-card"
            />
          </li>
        ))}
        {Array.from({ length: uploading }, (_, i) => (
          <li key={`up-${i}`} className="flex aspect-[4/3] items-center justify-center rounded-xl border border-dashed border-line bg-surface">
            <Spinner className="h-6 w-6" />
          </li>
        ))}
        {room > uploading && (
          <li>
            <button
              type="button"
              onClick={() => fileRef.current?.click()}
              className="flex aspect-[4/3] w-full flex-col items-center justify-center gap-2 rounded-xl border-2 border-dashed border-line text-sm text-muted transition hover:border-brand-500/60 hover:text-brand-300"
            >
              <ImagePlus className="h-6 w-6" />
              Agregar fotos
            </button>
          </li>
        )}
      </ul>
      <input ref={fileRef} type="file" accept={IMAGE_ACCEPT} multiple className="hidden" onChange={handleFiles} />
      {photos.length === 0 && !uploading && (
        <p className="mt-4 text-xs text-muted">Los perfiles con fotos generan más confianza en los dueños.</p>
      )}

      <ConfirmDialog
        open={!!toDelete}
        onClose={() => setToDelete(null)}
        onConfirm={handleDelete}
        loading={deleting}
        title="¿Eliminar esta foto?"
        description="Dejará de verse en tu perfil público."
        confirmLabel="Eliminar foto"
      />
    </Card>
  )
}

export default GalleryEditor
