import { useEffect, useState } from 'react'
import { ImageOff } from 'lucide-react'
import { Spinner } from './ui'
import { Lightbox } from './PhotoGallery'
import { getMessagePhoto } from '../services/messages.service'

// Las fotos del chat son privadas: se bajan con la sesión y se muestran desde una URL local.
// Se guardan en memoria para no volver a bajarlas al cambiar de conversación.
const cache = new Map()
const loadPhoto = (id, fetcher) => {
  if (!cache.has(id)) {
    const promise = fetcher(id).then(blob => URL.createObjectURL(blob))
    promise.catch(() => cache.delete(id))
    cache.set(id, promise)
  }
  return cache.get(id)
}

/** Foto de un mensaje: photoId (guardada) o localUrl (la que se está enviando). Clic para ampliar.
 *  fetcher: cómo bajarla (el admin usa la ruta de reclamos escalados). */
const ChatPhoto = ({ photoId, localUrl, onLoad, fetcher = getMessagePhoto }) => {
  const [url, setUrl] = useState(localUrl || null)
  const [failed, setFailed] = useState(false)
  const [open, setOpen] = useState(false)

  useEffect(() => {
    if (localUrl || !photoId) return undefined
    let alive = true
    loadPhoto(photoId, fetcher).then(u => alive && setUrl(u)).catch(() => alive && setFailed(true))
    return () => { alive = false }
  }, [photoId, localUrl, fetcher])

  if (failed) {
    return <span className="flex h-24 w-40 items-center justify-center gap-1.5 rounded-xl bg-black/10 text-xs opacity-80"><ImageOff className="h-4 w-4" /> No se pudo cargar</span>
  }
  if (!url) {
    return <span className="flex h-40 w-52 items-center justify-center rounded-xl bg-black/10"><Spinner className="h-5 w-5" /></span>
  }
  return (
    <>
      <button type="button" onClick={() => setOpen(true)} className="block overflow-hidden rounded-xl" aria-label="Ampliar foto">
        <img src={url} alt="Foto enviada en el chat" onLoad={onLoad} className="max-h-64 w-auto max-w-full object-cover sm:max-h-72" />
      </button>
      {open && <Lightbox photos={[{ id: photoId || 'local', url }]} index={0} onClose={() => setOpen(false)} onMove={() => {}} />}
    </>
  )
}

export default ChatPhoto
