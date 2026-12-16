import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react'
import { Link, useNavigate, useParams } from 'react-router-dom'
import { ArrowLeft, Check, CheckCheck, Lock, MessageCircle, Search, Send, CalendarDays, RefreshCw, ImagePlus, Scale } from 'lucide-react'
import { useAuth } from '../context/AuthContext'
import { useSocket, useSocketEvent } from '../context/SocketContext'
import AppLayout from '../components/layout/AppLayout'
import { Alert, Avatar, Badge, Button, EmptyState, Skeleton, Spinner } from '../components/ui'
import { getConversations, getMessages, markAsRead, sendMessage, sendPhoto, MAX_MESSAGE_LENGTH } from '../services/messages.service'
import ChatPhoto from '../components/ChatPhoto'
import { IMAGE_ACCEPT, checkImageFile, fitImage } from '../utils/image'
import { BOOKING_STATUS, SPECIES_MAP } from '../constants'
import { firstName, formatDate, getErrorMessage } from '../utils/format'

const CHAT_OPEN_STATUSES = ['PENDING', 'CONFIRMED', 'ACTIVE']
const TYPING_IDLE_MS = 2000

const formatTime = (date) => new Date(date).toLocaleTimeString('es-CO', { hour: 'numeric', minute: '2-digit' })

const isSameDay = (a, b) => new Date(a).toDateString() === new Date(b).toDateString()

const dayLabel = (date) => {
  const d = new Date(date)
  const today = new Date()
  const yesterday = new Date()
  yesterday.setDate(today.getDate() - 1)
  if (isSameDay(d, today)) return 'Hoy'
  if (isSameDay(d, yesterday)) return 'Ayer'
  return d.toLocaleDateString('es-CO', { weekday: 'long', day: 'numeric', month: 'long' })
}

// Hora si es de hoy, "Ayer" o la fecha corta
const previewTime = (date) => {
  if (!date) return ''
  const d = new Date(date)
  if (isSameDay(d, new Date())) return formatTime(d)
  const label = dayLabel(d)
  return label === 'Ayer' ? label : d.toLocaleDateString('es-CO', { day: 'numeric', month: 'short' })
}

/* ---------- Lista de conversaciones ---------- */

const ConversationItem = ({ c, active, myId }) => {
  const st = BOOKING_STATUS[c.status]
  const last = c.lastMessage
  return (
    <Link
      to={`/messages/${c.bookingId}`}
      className={`flex items-center gap-3 rounded-xl px-3 py-3 transition ${active ? 'bg-brand-600/15' : 'hover:bg-tint/[0.04]'}`}
    >
      <div className="relative">
        <Avatar name={c.otherUser?.fullName} src={c.otherUser?.avatarUrl} size="md" />
        <span className="absolute -bottom-1 -right-1 flex h-5 w-5 items-center justify-center overflow-hidden rounded-full border-2 border-surface bg-card text-[11px]" title={c.pet?.name}>
          {c.pet?.photoUrl
            ? <img src={c.pet.photoUrl} alt="" className="h-full w-full object-cover" />
            : SPECIES_MAP[c.pet?.species]?.emoji}
        </span>
      </div>
      <div className="min-w-0 flex-1">
        <div className="flex items-baseline justify-between gap-2">
          <p className={`truncate text-sm ${c.unreadCount ? 'font-bold text-fg' : 'font-semibold text-fg'}`}>{c.otherUser?.fullName}</p>
          <span className={`flex-shrink-0 text-[11px] ${c.unreadCount ? 'text-brand-300' : 'text-muted'}`}>{previewTime(last?.sentAt)}</span>
        </div>
        <div className="flex items-center justify-between gap-2">
          <p className={`truncate text-xs ${c.unreadCount ? 'text-soft' : 'text-muted'}`}>
            {last
              ? <>{last.senderId === myId && <span className="text-muted">Tú: </span>}{last.content || (last.photo ? '📷 Foto' : '')}</>
              : <span className="italic">{c.pet?.name} · {st?.label}</span>}
          </p>
          {c.unreadCount > 0 && (
            <span className="min-w-[20px] flex-shrink-0 rounded-full bg-brand-600 px-1.5 text-center text-[11px] font-bold leading-5 text-white">{c.unreadCount}</span>
          )}
        </div>
      </div>
    </Link>
  )
}

const ConversationList = ({ conversations, activeId, myId, loading, error, onRetry }) => {
  const [query, setQuery] = useState('')
  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase()
    if (!q) return conversations
    return conversations.filter(c =>
      c.otherUser?.fullName?.toLowerCase().includes(q) || c.pet?.name?.toLowerCase().includes(q))
  }, [conversations, query])

  const open = filtered.filter(c => c.isOpen)
  const closed = filtered.filter(c => !c.isOpen)

  return (
    <div className="flex h-full flex-col">
      <div className="border-b border-line p-4">
        <h1 className="text-lg font-bold text-fg">Mensajes</h1>
        <div className="relative mt-3">
          <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted" />
          <input
            value={query}
            onChange={e => setQuery(e.target.value)}
            placeholder="Buscar por nombre o mascota"
            className="h-9 w-full rounded-lg border border-line bg-surface pl-9 pr-3 text-sm text-fg placeholder:text-muted/70 outline-none focus:border-brand-500"
            aria-label="Buscar conversaciones"
          />
        </div>
      </div>
      <div className="flex-1 overflow-y-auto p-2">
        {error ? (
          <div className="p-3">
            <Alert>{error}</Alert>
            <Button variant="secondary" size="sm" className="mt-3" leftIcon={RefreshCw} onClick={onRetry}>Reintentar</Button>
          </div>
        ) : loading ? (
          <div className="space-y-2 p-1">{[0, 1, 2, 3].map(i => <Skeleton key={i} className="h-14 rounded-xl" />)}</div>
        ) : conversations.length === 0 ? (
          <p className="px-4 py-10 text-center text-sm text-muted">Las conversaciones aparecen cuando tienes una reserva.</p>
        ) : filtered.length === 0 ? (
          <p className="px-4 py-10 text-center text-sm text-muted">Sin resultados para “{query}”.</p>
        ) : (
          <>
            {open.map(c => <ConversationItem key={c.bookingId} c={c} myId={myId} active={c.bookingId === activeId} />)}
            {closed.length > 0 && (
              <>
                <p className="px-3 pb-1 pt-4 text-[11px] font-semibold uppercase tracking-wider text-muted">Reservas finalizadas</p>
                {closed.map(c => <ConversationItem key={c.bookingId} c={c} myId={myId} active={c.bookingId === activeId} />)}
              </>
            )}
          </>
        )}
      </div>
    </div>
  )
}

/* ---------- Panel de chat ---------- */

const MessageBubble = ({ message, mine, showTail, onPhotoLoad }) => {
  const hasPhoto = message.photo || message.localUrl
  return (
  <div className={`flex ${mine ? 'justify-end' : 'justify-start'} ${showTail ? 'mt-3' : 'mt-0.5'}`}>
    <div className={`max-w-[80%] sm:max-w-[70%] rounded-2xl ${hasPhoto ? 'p-1.5' : 'px-3.5 py-2'} text-sm shadow-sm ${
      mine
        ? `bg-brand-600 text-white ${showTail ? 'rounded-br-md' : ''}`
        : `bg-elevated text-fg ${showTail ? 'rounded-bl-md' : ''}`
    } ${message.pending ? 'opacity-60' : ''}`}>
      {hasPhoto && <ChatPhoto photoId={message.photo?.id} localUrl={message.localUrl} onLoad={onPhotoLoad} />}
      {message.content && <p className="whitespace-pre-wrap break-words leading-relaxed">{message.content}</p>}
      <div className={`mt-0.5 flex items-center justify-end gap-1 text-[10px] ${hasPhoto ? 'px-1.5' : ''} ${mine ? 'text-white/70' : 'text-muted'}`}>
        {formatTime(message.sentAt)}
        {mine && (message.pending
          ? <Spinner className="h-2.5 w-2.5" />
          : message.isRead
            ? <CheckCheck className="h-3.5 w-3.5 text-sky-300" aria-label="Leído" />
            : <Check className="h-3.5 w-3.5" aria-label="Enviado" />)}
      </div>
    </div>
  </div>
  )
}

const ChatPanel = ({ conversation, myId, onMessage, onRead, onBack }) => {
  const { socket, connected, setActiveBooking, refreshUnread } = useSocket()
  const bookingId = conversation.bookingId
  const [messages, setMessages] = useState([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [draft, setDraft] = useState('')
  const [sending, setSending] = useState(false)
  const [sendError, setSendError] = useState('')
  const [otherTyping, setOtherTyping] = useState(false)
  const scrollRef = useRef(null)
  const inputRef = useRef(null)
  const typingTimer = useRef(null)
  const isTypingRef = useRef(false)
  const isOpen = conversation.isOpen
  const claimOpen = ['OPEN', 'ESCALATED'].includes(conversation.claimStatus)

  const scrollToBottom = useCallback((smooth = false) => {
    const el = scrollRef.current
    if (el) el.scrollTo({ top: el.scrollHeight, behavior: smooth ? 'smooth' : 'auto' })
  }, [])

  const markRead = useCallback(() => {
    if (document.visibilityState !== 'visible') return
    markAsRead(bookingId).then(({ count }) => {
      if (count > 0) { onRead(bookingId); refreshUnread() }
    }).catch(() => {})
  }, [bookingId, onRead, refreshUnread])

  // Cargar historial al abrir la conversación
  useEffect(() => {
    let cancelled = false
    setLoading(true)
    setError('')
    setMessages([])
    setDraft('')
    setSendError('')
    setOtherTyping(false)
    setActiveBooking(bookingId)
    getMessages(bookingId)
      .then(data => { if (!cancelled) { setMessages(data); markRead() } })
      .catch(err => { if (!cancelled) setError(getErrorMessage(err, 'No pudimos cargar los mensajes')) })
      .finally(() => { if (!cancelled) setLoading(false) })
    if (window.matchMedia('(min-width: 1024px)').matches) inputRef.current?.focus()
    return () => {
      cancelled = true
      setActiveBooking(null)
    }
  }, [bookingId, setActiveBooking, markRead])

  useLayoutEffect(() => { if (!loading) scrollToBottom() }, [loading, scrollToBottom])

  // Al (re)conectarse el socket pudieron perderse mensajes o avisos de lectura: recargar en silencio
  // (se conservan los que aún se están enviando)
  const wasConnected = useRef(connected)
  useEffect(() => {
    const reconnected = connected && !wasConnected.current
    wasConnected.current = connected
    if (!reconnected || loading) return
    getMessages(bookingId)
      .then(data => { setMessages(ms => [...data, ...ms.filter(m => m.pending)]); markRead() })
      .catch(() => {})
  }, [connected]) // eslint-disable-line react-hooks/exhaustive-deps

  // Marcar como leído al volver a la pestaña
  useEffect(() => {
    const onVisible = () => document.visibilityState === 'visible' && markRead()
    document.addEventListener('visibilitychange', onVisible)
    return () => document.removeEventListener('visibilitychange', onVisible)
  }, [markRead])

  useSocketEvent('new_message', (message) => {
    if (message.bookingId !== bookingId) return
    setMessages(ms => ms.some(m => m.id === message.id) ? ms : [...ms, message])
    if (message.senderId !== myId) {
      setOtherTyping(false)
      markRead()
    }
    requestAnimationFrame(() => scrollToBottom(true))
  })

  useSocketEvent('messages_read', ({ bookingId: id, readerId }) => {
    if (id !== bookingId || readerId === myId) return
    setMessages(ms => ms.map(m => m.senderId === myId ? { ...m, isRead: true } : m))
  })

  useSocketEvent('typing', ({ bookingId: id, isTyping }) => {
    if (id === bookingId) setOtherTyping(isTyping)
  })

  // Si deja de llegar el "escribiendo", se oculta solo
  useEffect(() => {
    if (!otherTyping) return
    const t = setTimeout(() => setOtherTyping(false), 5000)
    return () => clearTimeout(t)
  }, [otherTyping])

  const emitTyping = (value) => {
    if (!socket || isTypingRef.current === value) return
    isTypingRef.current = value
    socket.emit('typing', { bookingId, isTyping: value })
  }

  const handleDraftChange = (e) => {
    setDraft(e.target.value)
    setSendError('')
    emitTyping(true)
    clearTimeout(typingTimer.current)
    typingTimer.current = setTimeout(() => emitTyping(false), TYPING_IDLE_MS)
  }

  useEffect(() => () => clearTimeout(typingTimer.current), [])

  // Altura automática del cuadro de texto
  useLayoutEffect(() => {
    const el = inputRef.current
    if (!el) return
    el.style.height = 'auto'
    el.style.height = `${Math.min(el.scrollHeight, 140)}px`
  }, [draft])

  const handleSend = async (e) => {
    e?.preventDefault()
    const content = draft.trim()
    if (!content || sending || !isOpen) return
    if (content.length > MAX_MESSAGE_LENGTH) {
      setSendError(`El mensaje no puede superar ${MAX_MESSAGE_LENGTH} caracteres`)
      return
    }
    // Mensaje provisional mientras el servidor confirma
    const tempId = `tmp-${Date.now()}`
    setMessages(ms => [...ms, { id: tempId, content, senderId: myId, sentAt: new Date().toISOString(), pending: true }])
    setDraft('')
    setSending(true)
    clearTimeout(typingTimer.current)
    emitTyping(false)
    requestAnimationFrame(() => scrollToBottom(true))
    try {
      const saved = await sendMessage(bookingId, content)
      setMessages(ms => {
        const withoutTemp = ms.filter(m => m.id !== tempId)
        return withoutTemp.some(m => m.id === saved.id) ? withoutTemp : [...withoutTemp, saved]
      })
      onMessage(saved)
    } catch (err) {
      setMessages(ms => ms.filter(m => m.id !== tempId))
      setDraft(content)
      setSendError(getErrorMessage(err, 'No se pudo enviar el mensaje'))
    } finally {
      setSending(false)
      inputRef.current?.focus()
    }
  }

  // Foto: se reduce en el navegador (lado mayor 1280 px) y se envía como mensaje
  const photoInputRef = useRef(null)
  const handlePhoto = async (e) => {
    const file = e.target.files?.[0]
    e.target.value = ''
    if (!file || !isOpen) return
    const invalid = checkImageFile(file)
    if (invalid) { setSendError(invalid); return }
    setSendError('')
    const tempId = `tmp-${Date.now()}`
    let localUrl
    try {
      const blob = await fitImage(file, 1280)
      localUrl = URL.createObjectURL(blob)
      setMessages(ms => [...ms, { id: tempId, content: '', localUrl, senderId: myId, sentAt: new Date().toISOString(), pending: true }])
      requestAnimationFrame(() => scrollToBottom(true))
      const saved = await sendPhoto(bookingId, blob)
      setMessages(ms => {
        const withoutTemp = ms.filter(m => m.id !== tempId)
        return withoutTemp.some(m => m.id === saved.id) ? withoutTemp : [...withoutTemp, saved]
      })
      onMessage(saved)
    } catch (err) {
      setMessages(ms => ms.filter(m => m.id !== tempId))
      setSendError(getErrorMessage(err, 'No se pudo enviar la foto'))
    } finally {
      if (localUrl) setTimeout(() => URL.revokeObjectURL(localUrl), 60000)
    }
  }

  const handleKeyDown = (e) => {
    if (e.key === 'Enter' && !e.shiftKey && !e.nativeEvent.isComposing) handleSend(e)
  }

  const st = BOOKING_STATUS[conversation.status]
  const remaining = MAX_MESSAGE_LENGTH - draft.length

  return (
    <div className="flex h-full flex-col">
      {/* Encabezado */}
      <div className="flex items-center gap-3 border-b border-line px-4 py-3">
        <button onClick={onBack} className="lg:hidden -ml-1 flex h-9 w-9 items-center justify-center rounded-lg text-soft hover:bg-tint/5" aria-label="Volver a conversaciones">
          <ArrowLeft className="h-5 w-5" />
        </button>
        <Avatar name={conversation.otherUser?.fullName} src={conversation.otherUser?.avatarUrl} size="md" />
        <div className="min-w-0 flex-1">
          <p className="truncate font-semibold text-fg">{conversation.otherUser?.fullName}</p>
          <p className="truncate text-xs text-muted">
            {otherTyping
              ? <span className="text-brand-300">escribiendo…</span>
              : <>{SPECIES_MAP[conversation.pet?.species]?.emoji} {conversation.pet?.name} · {formatDate(conversation.startDate, { day: 'numeric', month: 'short' })} – {formatDate(conversation.endDate, { day: 'numeric', month: 'short' })}</>}
          </p>
        </div>
        <Badge tone={st?.tone} dot className="hidden sm:inline-flex">{st?.label}</Badge>
        <Button to={`/my-bookings`} variant="ghost" size="icon" aria-label="Ver reservas" title="Ver reservas">
          <CalendarDays className="h-4 w-4" />
        </Button>
      </div>

      {/* Mensajes */}
      <div ref={scrollRef} className="flex-1 overflow-y-auto px-4 py-4" aria-live="polite">
        {loading ? (
          <div className="flex h-full items-center justify-center"><Spinner className="h-6 w-6 text-brand-500" /></div>
        ) : error ? (
          <Alert>{error}</Alert>
        ) : messages.length === 0 && !isOpen ? (
          <div className="flex h-full flex-col items-center justify-center text-center">
            <MessageCircle className="mb-3 h-8 w-8 text-muted" />
            <p className="text-sm text-muted">No hubo mensajes en esta reserva.</p>
          </div>
        ) : messages.length === 0 ? (
          <div className="flex h-full flex-col items-center justify-center text-center">
            <span className="mb-3 flex h-14 w-14 items-center justify-center rounded-2xl bg-brand-500/10 text-2xl">👋</span>
            <p className="text-sm font-semibold text-fg">Inicia la conversación</p>
            <p className="mt-1 max-w-xs text-xs text-muted">
              Coordina con {firstName(conversation.otherUser?.fullName)} los detalles del cuidado de {conversation.pet?.name}.
            </p>
          </div>
        ) : (
          messages.map((m, i) => {
            const prev = messages[i - 1]
            const newDay = !prev || !isSameDay(prev.sentAt, m.sentAt)
            const showTail = newDay || prev.senderId !== m.senderId
            return (
              <div key={m.id}>
                {newDay && (
                  <div className="my-4 flex justify-center">
                    <span className="rounded-full bg-surface px-3 py-1 text-[11px] font-medium capitalize text-muted">{dayLabel(m.sentAt)}</span>
                  </div>
                )}
                <MessageBubble message={m} mine={m.senderId === myId} showTail={showTail} onPhotoLoad={i === messages.length - 1 ? () => scrollToBottom() : undefined} />
              </div>
            )
          })
        )}
      </div>

      {/* Entrada */}
      {claimOpen && (
        <p className="flex items-start gap-2 border-t border-amber-500/20 bg-amber-500/5 px-4 py-2 text-xs text-amber-300">
          <Scale className="mt-0.5 h-3.5 w-3.5 flex-shrink-0" />
          {conversation.claimStatus === 'ESCALATED'
            ? 'Reclamo en revisión por PetStay: el equipo leerá esta conversación y las fotos como pruebas.'
            : 'Hay un reclamo abierto: el chat se reabrió para que lo arreglen. Las fotos que envíen servirán como pruebas si el caso llega a PetStay.'}
        </p>
      )}
      {isOpen ? (
        <form onSubmit={handleSend} className="border-t border-line p-3">
          {sendError && <p role="alert" className="mb-2 px-1 text-xs text-red-400">{sendError}</p>}
          {!connected && <p className="mb-2 px-1 text-xs text-amber-400">Reconectando… los mensajes se enviarán igual.</p>}
          <div className="flex items-end gap-2">
            <input ref={photoInputRef} type="file" accept={IMAGE_ACCEPT} className="hidden" onChange={handlePhoto} aria-hidden="true" tabIndex={-1} />
            <Button type="button" variant="secondary" size="icon" className="!h-11 !w-11 !rounded-xl flex-shrink-0" onClick={() => photoInputRef.current?.click()} aria-label="Enviar una foto" title="Enviar una foto">
              <ImagePlus className="h-4 w-4" />
            </Button>
            <textarea
              ref={inputRef}
              value={draft}
              onChange={handleDraftChange}
              onKeyDown={handleKeyDown}
              placeholder="Escribe un mensaje…"
              rows={1}
              maxLength={MAX_MESSAGE_LENGTH}
              aria-label="Mensaje"
              className="max-h-[140px] flex-1 resize-none rounded-xl border border-line bg-surface px-3.5 py-2.5 text-sm text-fg placeholder:text-muted/70 outline-none focus:border-brand-500 focus:ring-4 focus:ring-brand-500/15"
            />
            <Button type="submit" size="icon" className="!h-11 !w-11 !rounded-xl" disabled={!draft.trim() || sending} aria-label="Enviar mensaje">
              <Send className="h-4 w-4" />
            </Button>
          </div>
          <div className="mt-1.5 flex justify-between px-1 text-[11px] text-muted">
            <span className="hidden sm:inline">Enter para enviar · Shift + Enter para nueva línea</span>
            {remaining < 200 && <span className={remaining < 50 ? 'text-amber-400' : ''}>{remaining} caracteres restantes</span>}
          </div>
        </form>
      ) : (
        <div className="flex items-center justify-center gap-2 border-t border-line px-4 py-4 text-sm text-muted">
          <Lock className="h-4 w-4" />
          La reserva {conversation.status === 'CANCELLED' ? 'fue cancelada' : 'finalizó'}; esta conversación es de solo lectura.
        </div>
      )}
    </div>
  )
}

/* ---------- Página ---------- */

const Messages = () => {
  const { bookingId } = useParams()
  const navigate = useNavigate()
  const { user } = useAuth()
  const [conversations, setConversations] = useState([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')

  const load = useCallback(async () => {
    setLoading(true)
    setError('')
    try {
      setConversations(await getConversations())
    } catch (err) {
      setError(getErrorMessage(err, 'No pudimos cargar tus conversaciones'))
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => { load() }, [load])

  // Actualiza la vista previa y el orden de la lista con cada mensaje
  const handleMessage = useCallback((message) => {
    setConversations(cs => {
      const idx = cs.findIndex(c => c.bookingId === message.bookingId)
      if (idx === -1) return cs
      const c = cs[idx]
      if (c.lastMessage?.id === message.id) return cs
      const isActive = message.bookingId === bookingId
      const updated = {
        ...c,
        lastMessage: message,
        lastActivity: message.sentAt,
        unreadCount: message.senderId !== user.id && !isActive ? c.unreadCount + 1 : c.unreadCount,
      }
      return [updated, ...cs.filter((_, i) => i !== idx)]
    })
  }, [bookingId, user.id])

  useSocketEvent('new_message', handleMessage)

  const handleRead = useCallback((id) => {
    setConversations(cs => cs.map(c => c.bookingId === id ? { ...c, unreadCount: 0 } : c))
  }, [])

  // Cambios de estado de la reserva en tiempo real (p. ej. se cancela y se cierra el chat)
  useSocketEvent('booking_updated', ({ id, status, claim }) => {
    // Un reclamo abre o cierra el chat de una reserva finalizada: se recarga la lista sin parpadeo
    if (claim) { getConversations().then(setConversations).catch(() => {}); return }
    setConversations(cs => {
      if (!cs.some(c => c.bookingId === id)) { load(); return cs }
      return cs.map(c => c.bookingId === id ? { ...c, status, isOpen: CHAT_OPEN_STATUSES.includes(status) } : c)
    })
  })

  const active = conversations.find(c => c.bookingId === bookingId)

  // Conversación inexistente o ajena
  useEffect(() => {
    if (!loading && bookingId && !active && !error) navigate('/messages', { replace: true })
  }, [loading, bookingId, active, error, navigate])

  return (
    <AppLayout>
      <div className="-mx-4 -my-6 sm:-mx-6 sm:-my-8 lg:mx-0 lg:my-0">
        <div className="flex h-[calc(100dvh-3.5rem)] overflow-hidden border-line bg-card lg:h-[calc(100dvh-5rem)] lg:rounded-2xl lg:border">
          {/* Lista: siempre en escritorio; en móvil solo si no hay conversación abierta */}
          <aside className={`w-full flex-shrink-0 border-line bg-surface/40 lg:block lg:w-80 lg:border-r ${active ? 'hidden' : 'block'}`}>
            <ConversationList
              conversations={conversations}
              activeId={bookingId}
              myId={user.id}
              loading={loading}
              error={error}
              onRetry={load}
            />
          </aside>

          <section className={`min-w-0 flex-1 ${active ? 'block' : 'hidden lg:block'}`}>
            {active ? (
              <ChatPanel
                key={active.bookingId}
                conversation={active}
                myId={user.id}
                onMessage={handleMessage}
                onRead={handleRead}
                onBack={() => navigate('/messages')}
              />
            ) : (
              <div className="flex h-full items-center justify-center p-6">
                <EmptyState
                  className="border-0"
                  icon={<MessageCircle className="h-7 w-7 text-brand-300" />}
                  title="Tus conversaciones"
                  description="Elige una conversación para coordinar los detalles de tus reservas con el otro participante."
                  action={conversations.length === 0 && !loading && (
                    <Button to={user.role === 'OWNER' ? '/caregivers' : '/caregiver-profile'} variant="secondary">
                      {user.role === 'OWNER' ? 'Buscar cuidadores' : 'Revisar mi perfil'}
                    </Button>
                  )}
                />
              </div>
            )}
          </section>
        </div>
      </div>
    </AppLayout>
  )
}

export default Messages
