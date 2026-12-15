import { useEffect, useState } from 'react'
import { ExternalLink, RefreshCw } from 'lucide-react'
import { Alert, Button, Modal, Spinner } from './ui'
import { getErrorMessage } from '../utils/format'

// Muestra un documento privado (imagen o PDF). Los documentos piden sesión, así que no se pueden
// enlazar directo: `load()` los descarga como blob y se muestran desde una URL local temporal.
// open: el modal está abierto; title: nombre del documento; load: () => Promise<Blob>
const DocumentViewer = ({ open, onClose, title, load }) => {
  const [state, setState] = useState({ loading: true, error: '', url: null, isPdf: false })
  const [attempt, setAttempt] = useState(0)

  useEffect(() => {
    if (!open) return
    let url = null
    let cancelled = false
    setState({ loading: true, error: '', url: null, isPdf: false })
    load()
      .then(blob => {
        if (cancelled) return
        url = URL.createObjectURL(blob)
        setState({ loading: false, error: '', url, isPdf: blob.type === 'application/pdf' })
      })
      .catch(err => !cancelled && setState({ loading: false, error: getErrorMessage(err, 'No se pudo abrir el documento'), url: null, isPdf: false }))
    // La URL local se libera al cerrar
    return () => {
      cancelled = true
      if (url) URL.revokeObjectURL(url)
    }
  }, [open, attempt])

  return (
    <Modal
      open={open}
      onClose={onClose}
      title={title}
      description="Documento privado: solo lo ven el cuidador y el equipo de AirbnPets."
      size="xl"
      footer={state.url && (
        <Button variant="secondary" fullWidth leftIcon={ExternalLink} onClick={() => window.open(state.url, '_blank', 'noopener')}>
          Abrir en otra pestaña
        </Button>
      )}
    >
      {state.loading ? (
        <div className="flex h-72 items-center justify-center"><Spinner /></div>
      ) : state.error ? (
        <Alert title="No se pudo abrir">
          <p>{state.error}</p>
          <Button variant="secondary" size="sm" className="mt-3" leftIcon={RefreshCw} onClick={() => setAttempt(n => n + 1)}>Reintentar</Button>
        </Alert>
      ) : state.isPdf ? (
        <iframe src={state.url} title={title} className="h-[65vh] w-full rounded-xl border border-line bg-white" />
      ) : (
        <img src={state.url} alt={title} className="mx-auto max-h-[65vh] rounded-xl object-contain" />
      )}
    </Modal>
  )
}

export default DocumentViewer
