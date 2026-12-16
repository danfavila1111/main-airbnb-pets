import { useEffect, useState } from 'react'
import { createPortal } from 'react-dom'
import { ChevronLeft, ChevronRight, X } from 'lucide-react'

// Cuadrícula de fotos ({ id, url, caption }) que se amplían al hacer clic.
// En la vista ampliada: flechas o ← → para cambiar de foto, Esc o clic afuera para cerrar.
export const Lightbox = ({ photos, index, onClose, onMove }) => {
  const photo = photos[index]

  useEffect(() => {
    const onKey = (e) => {
      if (e.key === 'Escape') onClose()
      if (e.key === 'ArrowRight') onMove(1)
      if (e.key === 'ArrowLeft') onMove(-1)
    }
    document.addEventListener('keydown', onKey)
    const prev = document.body.style.overflow
    document.body.style.overflow = 'hidden'
    return () => {
      document.removeEventListener('keydown', onKey)
      document.body.style.overflow = prev
    }
  }, [onClose, onMove])

  const navButton = 'absolute top-1/2 -translate-y-1/2 flex h-11 w-11 items-center justify-center rounded-full bg-black/50 text-white transition hover:bg-black/70'

  return createPortal(
    <div role="dialog" aria-modal="true" aria-label="Foto ampliada" className="fixed inset-0 z-[90] flex items-center justify-center bg-black/90 p-4 animate-fade-in" onClick={onClose}>
      <figure className="relative flex max-h-full max-w-5xl flex-col items-center" onClick={e => e.stopPropagation()}>
        <img src={photo.url} alt={photo.caption || `Foto ${index + 1}`} className="max-h-[80vh] max-w-full rounded-xl object-contain" />
        <figcaption className="mt-3 text-center text-sm text-white/80">
          {photo.caption && <span className="font-medium text-white">{photo.caption}{photos.length > 1 && ' · '}</span>}
          {photos.length > 1 && `${index + 1} de ${photos.length}`}
        </figcaption>
        {photos.length > 1 && (
          <>
            <button type="button" onClick={() => onMove(-1)} className={`${navButton} left-2`} aria-label="Foto anterior"><ChevronLeft className="h-6 w-6" /></button>
            <button type="button" onClick={() => onMove(1)} className={`${navButton} right-2`} aria-label="Foto siguiente"><ChevronRight className="h-6 w-6" /></button>
          </>
        )}
      </figure>
      <button type="button" onClick={onClose} className="absolute right-4 top-4 flex h-11 w-11 items-center justify-center rounded-full bg-white/10 text-white hover:bg-white/20" aria-label="Cerrar">
        <X className="h-6 w-6" />
      </button>
    </div>,
    document.body
  )
}

const PhotoGallery = ({ photos, className = '' }) => {
  const [open, setOpen] = useState(null)
  if (!photos?.length) return null
  const move = (step) => setOpen(i => (i + step + photos.length) % photos.length)

  return (
    <>
      <ul className={`grid grid-cols-2 gap-3 sm:grid-cols-3 ${className}`}>
        {photos.map((p, i) => (
          <li key={p.id}>
            <button
              type="button"
              onClick={() => setOpen(i)}
              className="group relative block aspect-[4/3] w-full overflow-hidden rounded-xl bg-surface focus:outline-none focus-visible:ring-4 focus-visible:ring-brand-500/40"
              aria-label={p.caption ? `Ampliar: ${p.caption}` : `Ampliar la foto ${i + 1}`}
            >
              <img src={p.url} alt={p.caption || ''} loading="lazy" className="h-full w-full object-cover transition duration-300 group-hover:scale-105" />
              {p.caption && (
                <span className="absolute inset-x-0 bottom-0 truncate bg-gradient-to-t from-black/75 to-transparent px-2.5 pb-2 pt-6 text-left text-xs font-medium text-white">
                  {p.caption}
                </span>
              )}
            </button>
          </li>
        ))}
      </ul>
      {open !== null && <Lightbox photos={photos} index={open} onClose={() => setOpen(null)} onMove={move} />}
    </>
  )
}

export default PhotoGallery
