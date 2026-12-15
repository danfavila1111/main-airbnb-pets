import { useRef, useState } from 'react'
import { AlertCircle, CheckCircle2, Circle, ExternalLink, Eye, FileText, Lock, Trash2, Upload } from 'lucide-react'
import { useToast } from '../context/ToastContext'
import { Badge, Button, Card, CardHeader, ConfirmDialog } from './ui'
import DocumentViewer from './DocumentViewer'
import { CAREGIVER_DOCUMENTS } from '../constants'
import { deleteCaregiverDocument, fetchCaregiverDocument, uploadCaregiverDocument } from '../services/caregivers.service'
import { IMAGE_ACCEPT, checkImageFile, fitImage } from '../utils/image'
import { formatDate, getErrorMessage } from '../utils/format'

const MAX_PDF_MB = 2

// Las fotos se reducen (como las de la galería); los PDF se suben tal cual si pesan menos de 2 MB
const prepareFile = async (file, imageOnly) => {
  if (file.type === 'application/pdf' && !imageOnly) {
    if (file.size > MAX_PDF_MB * 1024 * 1024) throw new Error(`El PDF debe pesar menos de ${MAX_PDF_MB} MB`)
    return file
  }
  const invalid = checkImageFile(file)
  if (invalid) throw new Error(imageOnly ? 'La selfie debe ser una foto JPG, PNG o WEBP' : `${invalid} o un PDF`)
  return fitImage(file, 1600)
}

// Documentos de verificación del cuidador (en "Mi perfil de cuidador"). Se guardan al instante,
// aparte del formulario. documents: [{ type, mimeType, uploadedAt }]; editable: borrador o rechazado.
// deleteAt / purgedAt: cuándo se borrarán o se borraron por el plazo de retención (lo calcula el backend).
// mustReupload(type): el admin lo marcó al rechazar y aún no se ha subido uno nuevo.
const DocumentsEditor = ({ documents, editable, onChange, deleteAt, purgedAt, mustReupload = () => false }) => {
  const toast = useToast()
  const inputs = useRef({})
  const [busy, setBusy] = useState(null)
  const [viewing, setViewing] = useState(null)
  const [toDelete, setToDelete] = useState(null)
  const [deleting, setDeleting] = useState(false)

  const byType = Object.fromEntries(documents.map(d => [d.type, d]))
  const requiredCount = CAREGIVER_DOCUMENTS.filter(d => d.required).length
  const requiredDone = CAREGIVER_DOCUMENTS.filter(d => d.required && byType[d.type]).length

  const handleFile = async (doc, e) => {
    const file = e.target.files?.[0]
    e.target.value = ''
    if (!file) return
    setBusy(doc.type)
    try {
      const saved = await uploadCaregiverDocument(doc.type, await prepareFile(file, doc.imageOnly))
      onChange([...documents.filter(d => d.type !== doc.type), saved])
      toast.success(`${doc.label}: listo`)
    } catch (err) {
      toast.error(err.response ? getErrorMessage(err, 'No se pudo subir el archivo') : err.message)
    } finally {
      setBusy(null)
    }
  }

  const handleDelete = async () => {
    setDeleting(true)
    try {
      await deleteCaregiverDocument(toDelete.type)
      onChange(documents.filter(d => d.type !== toDelete.type))
      toast.success('Documento quitado')
      setToDelete(null)
    } catch (err) {
      toast.error(getErrorMessage(err, 'No se pudo quitar el documento'))
    } finally {
      setDeleting(false)
    }
  }

  return (
    <Card>
      <CardHeader
        title="Documentos de verificación"
        description="Solo los ve el equipo de AirbnPets para verificar tu identidad. Nunca se muestran en tu perfil público."
        action={<Badge className="whitespace-nowrap" tone={requiredDone === requiredCount ? 'success' : 'warning'}>{requiredDone}/{requiredCount} obligatorios</Badge>}
      />

      {purgedAt && documents.length === 0 && (
        <p className="mb-4 flex items-center gap-2 rounded-xl bg-surface px-4 py-3 text-sm text-muted">
          <Trash2 className="h-4 w-4 shrink-0" />
          <span>
            Por tu seguridad, tus documentos se borraron el {formatDate(purgedAt)}, un tiempo después de la revisión.
            {editable && ' Súbelos de nuevo para enviar tu solicitud.'}
          </span>
        </p>
      )}
      {deleteAt && documents.length > 0 && (
        <p className="mb-4 flex items-center gap-2 rounded-xl bg-surface px-4 py-3 text-sm text-muted">
          <Trash2 className="h-4 w-4 shrink-0" />
          Por tu seguridad, se borrarán automáticamente el {formatDate(deleteAt)}.
        </p>
      )}
      {!editable && documents.length > 0 && (
        <p className="mb-4 flex items-center gap-2 rounded-xl bg-surface px-4 py-3 text-sm text-muted">
          <Lock className="h-4 w-4 shrink-0" />
          Tus documentos ya fueron enviados: solo se pueden cambiar si tu solicitud es rechazada.
        </p>
      )}

      <ul className="divide-y divide-line">
        {CAREGIVER_DOCUMENTS.map(doc => {
          const current = byType[doc.type]
          const loading = busy === doc.type
          const flagged = mustReupload(doc.type)
          return (
            <li key={doc.type} className="flex flex-col gap-3 py-4 first:pt-0 last:pb-0 sm:flex-row sm:items-center">
              <div className="flex min-w-0 flex-1 gap-3">
                {flagged
                  ? <AlertCircle className="mt-0.5 h-5 w-5 shrink-0 text-red-400" aria-label="Debes subirlo de nuevo" />
                  : current
                    ? <CheckCircle2 className="mt-0.5 h-5 w-5 shrink-0 text-emerald-400" aria-label="Subido" />
                    : <Circle className="mt-0.5 h-5 w-5 shrink-0 text-muted" aria-label="Pendiente" />}
                <div className="min-w-0">
                  <p className="text-sm font-semibold text-fg">
                    {doc.label}
                    {!doc.required && <span className="ml-2 text-xs font-normal text-muted">Opcional</span>}
                  </p>
                  {flagged && <p className="mt-0.5 text-xs font-semibold text-red-300">El equipo de AirbnPets pidió que lo subas de nuevo.</p>}
                  <p className="mt-0.5 text-xs text-muted">
                    {current
                      ? <>Subido el {formatDate(current.uploadedAt)} · {current.mimeType === 'application/pdf' ? 'PDF' : 'Imagen'}</>
                      : doc.hint}
                  </p>
                  {!current && doc.link && editable && (
                    <a href={doc.link} target="_blank" rel="noopener noreferrer" className="mt-1 inline-flex items-center gap-1 text-xs font-semibold text-brand-300 hover:underline">
                      Consultar antecedentes <ExternalLink className="h-3 w-3" />
                    </a>
                  )}
                </div>
              </div>

              <div className="flex shrink-0 gap-2 pl-8 sm:pl-0">
                {current && (
                  <Button variant="ghost" size="sm" leftIcon={current.mimeType === 'application/pdf' ? FileText : Eye} onClick={() => setViewing(doc)}>
                    Ver
                  </Button>
                )}
                {editable && (
                  <>
                    <input
                      ref={el => { inputs.current[doc.type] = el }}
                      type="file"
                      accept={doc.imageOnly ? IMAGE_ACCEPT : `${IMAGE_ACCEPT},application/pdf`}
                      className="hidden"
                      onChange={e => handleFile(doc, e)}
                    />
                    <Button variant="secondary" size="sm" leftIcon={Upload} loading={loading} disabled={!!busy && !loading} onClick={() => inputs.current[doc.type]?.click()}>
                      {current ? 'Cambiar' : 'Subir'}
                    </Button>
                    {current && (
                      <Button variant="danger-ghost" size="sm" leftIcon={Trash2} disabled={!!busy} onClick={() => setToDelete(doc)} aria-label={`Quitar ${doc.label}`} />
                    )}
                  </>
                )}
              </div>
            </li>
          )
        })}
      </ul>

      <p className="mt-4 text-xs text-muted">Formatos: JPG, PNG o WEBP (la selfie solo en foto) o PDF de hasta {MAX_PDF_MB} MB.</p>

      <DocumentViewer
        open={!!viewing}
        onClose={() => setViewing(null)}
        title={viewing?.label}
        load={() => fetchCaregiverDocument(viewing.type)}
      />
      <ConfirmDialog
        open={!!toDelete}
        onClose={() => setToDelete(null)}
        onConfirm={handleDelete}
        loading={deleting}
        title="¿Quitar este documento?"
        description={toDelete && `${toDelete.label}. Podrás subir otro cuando quieras.`}
        confirmLabel="Quitar"
      />
    </Card>
  )
}

export default DocumentsEditor
