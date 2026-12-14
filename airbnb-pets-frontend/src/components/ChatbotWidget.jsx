import { Fragment, useEffect, useRef, useState } from 'react'
import { useLocation } from 'react-router-dom'
import { Bot, Send, X, RotateCcw } from 'lucide-react'
import { useAuth } from '../context/AuthContext'
import { askChatbot, MAX_CHATBOT_MESSAGE_LENGTH } from '../services/chatbot.service'
import { Button } from './ui'

// Se monta una sola vez en App.jsx para conservar la conversación al navegar.
// La conversación vive en sessionStorage (por usuario): sobrevive a una recarga y se borra al cerrar la pestaña.
const STORAGE_KEY = 'chatbot'

const SUGGESTIONS = {
  OWNER: ['¿Cómo hago una reserva?', '¿Puedo cancelar una reserva?', 'Mi perro no quiere comer, ¿qué hago?'],
  CAREGIVER: ['¿Cómo confirmo una solicitud?', '¿Cuándo marco el inicio del cuidado?', 'Consejos para recibir a un gato'],
}

const loadConversation = (userId) => {
  try {
    const saved = JSON.parse(sessionStorage.getItem(STORAGE_KEY))
    return saved?.userId === userId && Array.isArray(saved.messages) ? saved.messages : []
  } catch {
    return []
  }
}

const saveConversation = (userId, messages) => {
  try {
    if (messages.length) sessionStorage.setItem(STORAGE_KEY, JSON.stringify({ userId, messages }))
    else sessionStorage.removeItem(STORAGE_KEY)
  } catch { /* almacenamiento no disponible: la conversación solo dura en memoria */ }
}

// Formato mínimo de las respuestas: **negrita**; los saltos de línea los respeta whitespace-pre-wrap
const renderText = (text) => text.split(/(\*\*[^*]+\*\*)/g).map((part, i) =>
  part.startsWith('**') && part.endsWith('**')
    ? <strong key={i} className="font-semibold">{part.slice(2, -2)}</strong>
    : <Fragment key={i}>{part}</Fragment>
)

const Bubble = ({ role, children, error }) => (
  <div className={`flex ${role === 'user' ? 'justify-end' : 'justify-start'}`}>
    <div className={`max-w-[85%] rounded-2xl px-3.5 py-2 text-sm leading-relaxed shadow-sm whitespace-pre-wrap break-words ${
      role === 'user'
        ? 'bg-brand-600 text-white rounded-br-md'
        : error
          ? 'border border-red-500/30 bg-red-500/10 text-red-300 rounded-bl-md'
          : 'bg-elevated text-fg rounded-bl-md'
    }`}>
      {children}
    </div>
  </div>
)

const TypingIndicator = () => (
  <div className="flex justify-start" aria-label="El asistente está escribiendo">
    <div className="flex gap-1 rounded-2xl rounded-bl-md bg-elevated px-4 py-3">
      {[0, 150, 300].map(delay => (
        <span key={delay} className="h-1.5 w-1.5 animate-bounce rounded-full bg-muted" style={{ animationDelay: `${delay}ms` }} />
      ))}
    </div>
  </div>
)

const ChatbotWidget = () => {
  const { user } = useAuth()
  const { pathname } = useLocation()
  const userId = user?.id

  const [open, setOpen] = useState(false)
  const [messages, setMessages] = useState([])
  const [draft, setDraft] = useState('')
  const [sending, setSending] = useState(false)
  const [error, setError] = useState('')

  const listRef = useRef(null)
  const inputRef = useRef(null)
  // Ignora respuestas que llegan después de cambiar de usuario o reiniciar la conversación
  const sessionRef = useRef(0)

  // Cargar la conversación del usuario (o limpiarla al cerrar sesión)
  useEffect(() => {
    sessionRef.current += 1
    setMessages(userId ? loadConversation(userId) : [])
    setOpen(false)
    setDraft('')
    setError('')
    setSending(false)
  }, [userId])

  useEffect(() => {
    if (userId) saveConversation(userId, messages)
  }, [userId, messages])

  useEffect(() => {
    if (open) listRef.current?.scrollTo({ top: listRef.current.scrollHeight, behavior: 'smooth' })
  }, [open, messages, sending, error])

  useEffect(() => {
    if (open) inputRef.current?.focus()
  }, [open])

  useEffect(() => {
    if (!open) return
    const onKey = (e) => { if (e.key === 'Escape') setOpen(false) }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [open])

  // En Mensajes el botón flotante taparía el de enviar. El asistente es para dueños y cuidadores.
  if (!user || user.role === 'ADMIN' || pathname.startsWith('/messages')) return null

  const send = async (text) => {
    const content = text.trim()
    if (!content || sending) return
    if (content.length > MAX_CHATBOT_MESSAGE_LENGTH) {
      setError(`El mensaje no puede superar ${MAX_CHATBOT_MESSAGE_LENGTH} caracteres`)
      return
    }

    const session = sessionRef.current
    const history = messages
    setMessages([...history, { role: 'user', content }])
    setDraft('')
    setError('')
    setSending(true)
    try {
      const reply = await askChatbot(content, history)
      if (session !== sessionRef.current) return
      setMessages(prev => [...prev, { role: 'assistant', content: reply }])
    } catch (err) {
      if (session !== sessionRef.current) return
      // Quitar la pregunta sin respuesta y devolverla al campo para reintentar
      setMessages(prev => prev.slice(0, -1))
      setDraft(content)
      setError(err.response?.data?.error || (err.code === 'ECONNABORTED'
        ? 'El asistente tardó demasiado en responder. Intenta de nuevo.'
        : 'No se pudo contactar al asistente. Revisa tu conexión.'))
    } finally {
      if (session === sessionRef.current) {
        setSending(false)
        inputRef.current?.focus()
      }
    }
  }

  const reset = () => {
    sessionRef.current += 1
    setMessages([])
    setDraft('')
    setError('')
    setSending(false)
    inputRef.current?.focus()
  }

  const handleSubmit = (e) => {
    e.preventDefault()
    send(draft)
  }

  const handleKeyDown = (e) => {
    if (e.key === 'Enter' && !e.shiftKey && !e.nativeEvent.isComposing) handleSubmit(e)
  }

  const remaining = MAX_CHATBOT_MESSAGE_LENGTH - draft.length

  return (
    <>
      {open && (
        <section
          role="dialog"
          aria-label="Asistente virtual"
          className="fixed z-50 flex flex-col overflow-hidden border-line bg-card shadow-2xl animate-scale-in
            inset-0 sm:inset-auto sm:bottom-24 sm:right-6 sm:h-[min(600px,calc(100dvh-8rem))] sm:w-[380px] sm:rounded-2xl sm:border"
        >
          <header className="flex items-center gap-3 border-b border-line px-4 py-3">
            <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-brand-500/15 text-brand-400">
              <Bot className="h-5 w-5" />
            </span>
            <div className="min-w-0 flex-1">
              <h2 className="text-sm font-semibold text-fg">Asistente AirbnPets</h2>
              <p className="text-xs text-muted">Respuestas automáticas con IA</p>
            </div>
            {messages.length > 0 && (
              <button
                onClick={reset}
                className="flex h-9 w-9 items-center justify-center rounded-lg text-muted hover:bg-white/5 hover:text-fg transition"
                aria-label="Nueva conversación"
                title="Nueva conversación"
              >
                <RotateCcw className="h-4 w-4" />
              </button>
            )}
            <button
              onClick={() => setOpen(false)}
              className="flex h-9 w-9 items-center justify-center rounded-lg text-muted hover:bg-white/5 hover:text-fg transition"
              aria-label="Cerrar asistente"
            >
              <X className="h-5 w-5" />
            </button>
          </header>

          <div ref={listRef} className="flex-1 space-y-3 overflow-y-auto px-4 py-4" aria-live="polite">
            {messages.length === 0 ? (
              <div className="flex h-full flex-col items-center justify-center text-center">
                <span className="mb-3 flex h-14 w-14 items-center justify-center rounded-2xl bg-brand-500/10 text-2xl">🐾</span>
                <p className="text-sm font-semibold text-fg">¡Hola! ¿En qué te ayudo?</p>
                <p className="mt-1 max-w-[260px] text-xs text-muted">
                  Pregúntame sobre reservas, el uso de la plataforma o el cuidado de tu mascota.
                </p>
                <div className="mt-5 flex w-full flex-col gap-2">
                  {(SUGGESTIONS[user.role] || SUGGESTIONS.OWNER).map(s => (
                    <button
                      key={s}
                      onClick={() => send(s)}
                      className="rounded-xl border border-line bg-surface px-3 py-2 text-left text-sm text-soft hover:border-brand-500/50 hover:text-fg transition"
                    >
                      {s}
                    </button>
                  ))}
                </div>
              </div>
            ) : (
              messages.map((m, i) => (
                <Bubble key={i} role={m.role}>{m.role === 'assistant' ? renderText(m.content) : m.content}</Bubble>
              ))
            )}
            {sending && <TypingIndicator />}
          </div>

          <form onSubmit={handleSubmit} className="border-t border-line p-3">
            {error && <p role="alert" className="mb-2 px-1 text-xs text-red-400">{error}</p>}
            <div className="flex items-end gap-2">
              <textarea
                ref={inputRef}
                value={draft}
                onChange={e => { setDraft(e.target.value); if (error) setError('') }}
                onKeyDown={handleKeyDown}
                placeholder="Escribe tu pregunta…"
                rows={1}
                maxLength={MAX_CHATBOT_MESSAGE_LENGTH}
                aria-label="Pregunta para el asistente"
                className="max-h-[120px] flex-1 resize-none rounded-xl border border-line bg-surface px-3.5 py-2.5 text-sm text-fg placeholder:text-muted/70 outline-none focus:border-brand-500 focus:ring-4 focus:ring-brand-500/15"
              />
              <Button type="submit" size="icon" className="!h-11 !w-11 !rounded-xl" disabled={!draft.trim() || sending} aria-label="Enviar pregunta">
                <Send className="h-4 w-4" />
              </Button>
            </div>
            <p className="mt-1.5 px-1 text-[11px] text-muted">
              {remaining < 200
                ? <span className={remaining < 50 ? 'text-amber-400' : ''}>{remaining} caracteres restantes</span>
                : 'Puede equivocarse. Ante una emergencia, acude al veterinario.'}
            </p>
          </form>
        </section>
      )}

      <button
        onClick={() => setOpen(o => !o)}
        className={`fixed bottom-5 right-5 z-40 flex h-14 w-14 items-center justify-center rounded-full bg-brand-600 text-white shadow-glow transition hover:bg-brand-500 active:scale-95 sm:bottom-6 sm:right-6 ${open ? 'max-sm:hidden' : ''}`}
        aria-label={open ? 'Cerrar asistente' : 'Abrir asistente virtual'}
        aria-expanded={open}
      >
        {open ? <X className="h-6 w-6" /> : <Bot className="h-6 w-6" />}
      </button>
    </>
  )
}

export default ChatbotWidget
