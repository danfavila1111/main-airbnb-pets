import { useRef, useState } from 'react'
import { ChevronLeft, ChevronRight, ImagePlus, Star, Trash2 } from 'lucide-react'
import { useToast } from '../context/ToastContext'
import { Card, CardHeader, ConfirmDialog, Spinner } from './ui'
import { MAX_CAREGIVER_PHOTOS, deleteCaregiverPhoto, reorderCaregiverPhotos, updateCaregiverPhotoCaption, uploadCaregiverPhoto } from '../services/caregivers.service'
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
  const [reordering, setReordering] = useState(false)

  const room = MAX_CAREGIVER_PHOTOS - photos.length

  // Mueve la foto `from` a la posición `to`. Se ve al instante; si el servidor falla, vuelve atrás.
  const moveTo = async (from, to) => {
    if (to < 0 || to >= photos.length || from === to || reordering) return
    const previous = photos
    const next = [...photos]
    const [photo] = next.splice(from, 1)
    next.splice(to, 0, photo)
    onChange(next)
    setReordering(true)
    try {
      await reorderCaregiverPhotos(next.map(p => p.id))
      if (to === 0) toast.success('Foto principal actualizada')
    } catch (err) {
      onChange(previous)
      toast.error(getErrorMessage(err, 'No se pudo cambiar el orden'))
    } finally {
      setReordering(false)
    }
  }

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
        description={`Muestra dónde se quedarán las mascotas: patio, zona de descanso, paseos… Hasta ${MAX_CAREGIVER_PHOTOS} fotos. La primera es la principal: ordénalas con las flechas o la estrella.`}
        action={<span className="whitespace-nowrap text-xs text-muted">{photos.length}/{MAX_CAREGIVER_PHOTOS}</span>}
      />
      <ul className="grid grid-cols-2 gap-3 sm:grid-cols-3">
        {photos.map((p, i) => (
          <li key={p.id} className={`overflow-hidden rounded-xl border bg-surface ${i === 0 ? 'border-brand-500/60' : 'border-line'}`}>
            <div className="relative aspect-[4/3]">
              <img src={p.url} alt={p.caption || ''} className="h-full w-full object-cover" />
              {i === 0 ? (
                <span className="absolute left-2 top-2 flex items-center gap-1 rounded-full bg-brand-600 px-2 py-0.5 text-[11px] font-semibold text-white shadow">
                  <Star className="h-3 w-3 fill-current" /> Principal
                </span>
              ) : (
                <button
                  type="button"
                  onClick={() => moveTo(i, 0)}
                  disabled={reordering}
                  className="absolute left-2 top-2 flex h-8 w-8 items-center justify-center rounded-full bg-black/60 text-white transition hover:bg-brand-600 disabled:opacity-50"
                  aria-label="Usar como foto principal"
                  title="Usar como foto principal"
                >
                  <Star className="h-4 w-4" />
                </button>
              )}
              {photos.length > 1 && (
                <div className="absolute bottom-2 left-2 flex gap-1">
                  <button
                    type="button"
                    onClick={() => moveTo(i, i - 1)}
                    disabled={i === 0 || reordering}
                    className="flex h-8 w-8 items-center justify-center rounded-full bg-black/60 text-white transition hover:bg-black/80 disabled:opacity-30"
                    aria-label="Mover antes"
                    title="Mover antes"
                  >
                    <ChevronLeft className="h-4 w-4" />
                  </button>
                  <button
                    type="button"
                    onClick={() => moveTo(i, i + 1)}
                    disabled={i === photos.length - 1 || reordering}
                    className="flex h-8 w-8 items-center justify-center rounded-full bg-black/60 text-white transition hover:bg-black/80 disabled:opacity-30"
                    aria-label="Mover después"
                    title="Mover después"
                  >
                    <ChevronRight className="h-4 w-4" />
                  </button>
                </div>
              )}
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
