import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { Inbox, RefreshCw, Trash2, FlaskConical, ArrowLeft } from 'lucide-react'
import { Alert, Button, EmptyState, Skeleton } from '../components/ui'
import { clearDevEmails, getDevEmails } from '../services/password.service'
import { getErrorMessage } from '../utils/format'

// Buzón de desarrollo: muestra los correos que el backend guardó en petstay-backend/.outbox
// (cuando no hay SMTP configurado). Solo existe con `npm run dev`.
const formatTime = (date) => new Date(date).toLocaleString('es-CO', { day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit' })

const DevEmails = () => {
  const [emails, setEmails] = useState([])
  const [selected, setSelected] = useState(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')

  const load = async () => {
    setLoading(true)
    setError('')
    try {
      const data = await getDevEmails()
      setEmails(data)
      setSelected(s => data.find(m => m.id === s?.id) || data[0] || null)
    } catch (err) {
      setError(err.response?.status === 404
        ? 'El buzón de prueba no está disponible: el backend corre en modo producción.'
        : getErrorMessage(err, 'No pudimos cargar el buzón'))
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => { load() }, [])

  // Revisar cada 5 s si llegaron correos nuevos
  useEffect(() => {
    const t = setInterval(() => getDevEmails().then(data => {
      setEmails(prev => (data.length !== prev.length || data[0]?.id !== prev[0]?.id ? data : prev))
      setSelected(s => s || data[0] || null)
    }).catch(() => {}), 5000)
    return () => clearInterval(t)
  }, [])

  const clear = async () => {
    await clearDevEmails().catch(() => {})
    setEmails([])
    setSelected(null)
  }

  return (
    <div className="min-h-screen bg-base px-4 py-6 sm:px-8">
      <div className="mx-auto max-w-6xl">
        <div className="mb-6 flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
          <div>
            <Link to="/" className="mb-3 inline-flex items-center gap-1.5 text-sm text-muted hover:text-soft"><ArrowLeft className="h-4 w-4" /> Volver a la app</Link>
            <h1 className="flex items-center gap-2 text-2xl font-bold text-fg"><Inbox className="h-6 w-6 text-brand-400" /> Buzón de prueba</h1>
            <p className="mt-1 flex items-center gap-1.5 text-sm text-muted">
              <FlaskConical className="h-4 w-4 text-amber-400" /> Solo en desarrollo: estos correos no salieron del equipo (cuentas @prueba.com, o todos si no hay SMTP).
            </p>
          </div>
          <div className="flex gap-2">
            <Button variant="secondary" size="sm" leftIcon={RefreshCw} onClick={load}>Actualizar</Button>
            {emails.length > 0 && <Button variant="danger-ghost" size="sm" leftIcon={Trash2} onClick={clear}>Vaciar</Button>}
          </div>
        </div>

        {error ? (
          <Alert title="Algo salió mal">{error}</Alert>
        ) : loading ? (
          <Skeleton className="h-96" />
        ) : emails.length === 0 ? (
          <EmptyState icon="📭" title="No hay correos" description="Cuando la app envíe un correo (por ejemplo, al recuperar una contraseña) aparecerá aquí." />
        ) : (
          <div className="grid gap-4 lg:grid-cols-[320px_1fr]">
            <ul className="space-y-2">
              {emails.map(m => (
                <li key={m.id}>
                  <button
                    onClick={() => setSelected(m)}
                    className={`w-full rounded-xl border px-4 py-3 text-left transition ${selected?.id === m.id ? 'border-brand-500/60 bg-brand-600/10' : 'border-line bg-card hover:border-line-strong'}`}
                  >
                    <p className="truncate text-sm font-semibold text-fg">{m.subject}</p>
                    <p className="truncate text-xs text-muted">Para: {m.to}</p>
                    <p className="mt-0.5 text-[11px] text-muted">{formatTime(m.sentAt)}</p>
                  </button>
                </li>
              ))}
            </ul>
            {selected && (
              <div className="overflow-hidden rounded-2xl border border-line bg-card">
                <div className="border-b border-line px-5 py-3 text-sm">
                  <p className="font-semibold text-fg">{selected.subject}</p>
                  <p className="text-muted">Para: {selected.to} · {formatTime(selected.sentAt)}</p>
                </div>
                {/* sandbox sin scripts; los enlaces se abren en esta pestaña */}
                <iframe
                  title={selected.subject}
                  sandbox="allow-top-navigation-by-user-activation"
                  srcDoc={selected.html.replace('<head>', '<head><base target="_top">').replace('<html>', '<html><head><base target="_top"></head>')}
                  className="h-[620px] w-full bg-white"
                />
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  )
}

export default DevEmails
