import { useEffect, useMemo, useState } from 'react'
import { Link, useSearchParams } from 'react-router-dom'
import { CalendarDays, Check, X, Star, Phone, MapPin, Search, RefreshCw, MessageSquareQuote, Play, Flag, Clock, PawPrint, MessageCircle, CreditCard, Undo2, ShieldAlert, AlertTriangle, Info, Scale } from 'lucide-react'
import { useAuth } from '../context/AuthContext'
import { useSocketEvent } from '../context/SocketContext'
import { useToast } from '../context/ToastContext'
import AppLayout, { PageHeader } from '../components/layout/AppLayout'
import PaymentModal from '../components/PaymentModal'
import { ClaimBox, OpenClaimModal } from '../components/ClaimPanel'
import { acceptClaim, escalateClaim, withdrawClaim } from '../services/claims.service'
import { Alert, Avatar, PetAvatar, Badge, Button, Card, ConfirmDialog, EmptyState, Modal, Select, Skeleton, Textarea } from '../components/ui'
import { cancelBooking, completeBooking, confirmBooking, getMyBookings, startBooking } from '../services/bookings.service'
import { createReview } from '../services/caregivers.service'
import { createReport } from '../services/reports.service'
import { AUTO_COMPLETE_DAYS, BOOKING_STATUS, REPORT_STATUS, REPORT_WINDOW_DAYS, reportReasonsFor } from '../constants'
import { formatCOP, formatDate, getErrorMessage, getFieldErrors, locationLabel, nightsBetween, plural } from '../utils/format'

const TABS = [
  { key: 'all', label: 'Todas' },
  { key: 'PENDING', label: 'Pendientes' },
  { key: 'CONFIRMED', label: 'Confirmadas' },
  { key: 'ACTIVE', label: 'En curso' },
  { key: 'COMPLETED', label: 'Completadas' },
  { key: 'CANCELLED', label: 'Canceladas' },
]

const RATING_LABELS = ['', 'Muy mala', 'Mala', 'Regular', 'Buena', 'Excelente']

const LIFECYCLE = [
  { status: 'PENDING', label: 'Solicitada' },
  { status: 'CONFIRMED', label: 'Confirmada' },
  { status: 'ACTIVE', label: 'En curso' },
  { status: 'COMPLETED', label: 'Completada' },
]

// Línea de progreso de la reserva (no aplica a canceladas)
const Lifecycle = ({ status }) => {
  const current = LIFECYCLE.findIndex(s => s.status === status)
  if (current === -1) return null
  return (
    <ol className="mt-5 flex items-center gap-2" aria-label="Progreso de la reserva">
      {LIFECYCLE.map((step, i) => {
        const done = i <= current
        return (
          <li key={step.status} className="flex flex-1 items-center gap-2">
            <span className={`flex h-5 w-5 flex-shrink-0 items-center justify-center rounded-full text-[10px] font-bold ${
              i < current || status === 'COMPLETED' ? 'bg-emerald-500 text-white'
                : i === current ? 'bg-brand-600 text-white ring-4 ring-brand-500/20'
                  : 'bg-surface text-muted border border-line'
            }`}>
              {i < current || status === 'COMPLETED' ? <Check className="h-3 w-3" /> : i + 1}
            </span>
            <span className={`hidden whitespace-nowrap text-xs sm:inline ${done ? 'text-soft' : 'text-muted'}`}>{step.label}</span>
            {i < LIFECYCLE.length - 1 && <span className={`h-px flex-1 ${i < current ? 'bg-emerald-500/50' : 'bg-line'}`} />}
          </li>
        )
      })}
    </ol>
  )
}

const hasStarted = (b) => new Date(b.startDate).getTime() <= Date.now()
const isPaid = (b) => b.payment?.status === 'APPROVED'
// Plazo para iniciar o finalizar: AUTO_COMPLETE_DAYS días después de la entrega (fechas a medianoche UTC)
const deadlineOf = (b) => new Date(new Date(b.endDate).getTime() + AUTO_COMPLETE_DAYS * 86400000)
// Dueño y cuidador pueden reportarse si la reserva no está pendiente, hasta REPORT_WINDOW_DAYS días
// después de su fin y una sola vez cada uno (mismo criterio que el backend: report.service.js)
const canReportBooking = (b) => b.status !== 'PENDING' && !b.reports?.length
  && Date.now() <= new Date(b.endDate).getTime() + REPORT_WINDOW_DAYS * 86400000

// Estado del pago dentro de la tarjeta (solo cuando aporta información)
const PaymentInfo = ({ booking: b, isOwner }) => {
  const p = b.payment
  if (b.status === 'CONFIRMED' && !isPaid(b)) {
    const deadline = formatDate(b.startDate, { day: 'numeric', month: 'long' })
    return (
      <p className="mt-4 flex items-start gap-2 rounded-xl border border-amber-500/20 bg-amber-500/5 px-3 py-2 text-sm text-amber-200">
        <CreditCard className="mt-0.5 h-4 w-4 flex-shrink-0" />
        <span>
          {isOwner
            ? <>El cuidador aceptó. <span className="font-semibold">Paga antes del {deadline}</span> o la reserva se cancelará.</>
            : <>Esperando el pago del dueño (plazo: {deadline}). Podrás iniciar el cuidado cuando pague.</>}
          {isOwner && p?.status === 'DECLINED' && <span className="block text-xs text-red-300">El último intento con {p.cardBrand} •••• {p.cardLast4} fue rechazado.</span>}
        </span>
      </p>
    )
  }
  if (p?.status === 'APPROVED' && ['CONFIRMED', 'ACTIVE', 'COMPLETED'].includes(b.status)) {
    return (
      <p className="mt-3 flex flex-wrap items-center gap-x-1.5 text-xs text-emerald-300">
        <Check className="h-3.5 w-3.5" />
        {isOwner ? `Pagado con ${p.cardBrand} •••• ${p.cardLast4}` : 'Pago recibido'}
        {p.paidAt && <span className="text-muted">· {formatDate(p.paidAt)} · Ref. {p.gatewayRef}</span>}
      </p>
    )
  }
  if (p?.status === 'VOIDED') {
    return (
      <p className="mt-3 flex items-center gap-1.5 text-xs text-sky-300">
        <Undo2 className="h-3.5 w-3.5" />
        {isOwner ? `Pago reembolsado a tu ${p.cardBrand} •••• ${p.cardLast4}` : 'El pago fue reembolsado al dueño'}
      </p>
    )
  }
  return null
}

const BookingCard = ({ booking: b, isOwner, onConfirm, onStart, onComplete, onCancel, onReview, onPay, onReport, onClaim, onWithdrawClaim, onAcceptClaim, onEscalateClaim, busy }) => {
  const st = BOOKING_STATUS[b.status] || BOOKING_STATUS.PENDING
  const nights = nightsBetween(b.startDate, b.endDate)
  const other = isOwner ? b.caregiver : b.owner
  const canCancel = ['PENDING', 'CONFIRMED'].includes(b.status)
  const canConfirm = !isOwner && b.status === 'PENDING'
  const canPay = isOwner && b.status === 'CONFIRMED' && !isPaid(b)
  const canStart = !isOwner && b.status === 'CONFIRMED' && hasStarted(b) && isPaid(b)
  const waitingStart = !isOwner && b.status === 'CONFIRMED' && !hasStarted(b) && isPaid(b)
  const canComplete = !isOwner && b.status === 'ACTIVE'
  const canReview = isOwner && b.status === 'COMPLETED' && !b.review
  const canReport = canReportBooking(b)
  const report = b.reports?.[0]
  const canClaim = isOwner && !!b.claimDeadline
  // Reembolso por un reclamo sobre la reserva finalizada (una cancelada se reembolsa completa y no cuenta aquí)
  const claimRefund = b.status === 'COMPLETED' ? (b.payment?.refundedAmount || 0) : 0
  const showContact = ['CONFIRMED', 'ACTIVE'].includes(b.status) && other?.phone

  return (
    <Card className="transition hover:border-line-strong">
      <div className="flex flex-col gap-4 sm:flex-row sm:items-start">
        <PetAvatar pet={b.pet} />

        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-center gap-2">
            <h3 className="text-base font-semibold text-fg">{b.pet?.name}</h3>
            <Badge tone={st.tone} dot>{st.label}</Badge>
          </div>
          <div className="mt-1.5 flex items-center gap-2 text-sm text-soft">
            <Avatar name={other?.fullName} src={other?.avatarUrl} size="sm" className="!h-5 !w-5 !text-[9px]" />
            <span className="text-muted">{isOwner ? 'Cuidador:' : 'Dueño:'}</span>
            {isOwner && b.caregiver?.caregiverProfile?.id ? (
              <Link to={`/caregivers/${b.caregiver.caregiverProfile.id}`} className="truncate font-medium hover:text-brand-300">{other?.fullName}</Link>
            ) : (
              <span className="truncate font-medium">{other?.fullName}</span>
            )}
          </div>
          <div className="mt-3 flex flex-wrap items-center gap-x-4 gap-y-1 text-sm text-muted">
            <span className="flex items-center gap-1.5">
              <CalendarDays className="h-4 w-4" />
              {formatDate(b.startDate)} → {formatDate(b.endDate)}
            </span>
            <span>{plural(nights, 'noche')}</span>
            {isOwner && b.caregiver?.caregiverProfile && (
              <span className="flex items-center gap-1"><MapPin className="h-3.5 w-3.5" />{locationLabel(b.caregiver.caregiverProfile)}</span>
            )}
          </div>
        </div>

        <div className="sm:text-right">
          <p className="text-lg font-bold text-fg">{formatCOP(isOwner ? b.totalPrice : b.totalPrice - claimRefund - b.platformFee)}</p>
          <p className="text-xs text-muted">{isOwner ? 'Total' : 'Recibes (neto)'}</p>
          {claimRefund > 0 && <p className="text-xs text-emerald-300">{isOwner ? 'Reembolsado' : 'Reembolso al dueño'} {formatCOP(claimRefund)}</p>}
        </div>
      </div>

      {showContact && (
        <div className="mt-4 flex items-center gap-2 rounded-xl bg-emerald-500/5 border border-emerald-500/20 px-3 py-2 text-sm text-emerald-300">
          <Phone className="h-4 w-4" /> Contacto: <a href={`tel:${other.phone}`} className="font-semibold hover:underline">{other.phone}</a>
        </div>
      )}

      {b.cancellationReason && (
        <p className="mt-4 rounded-xl border border-red-500/20 bg-red-500/5 px-3 py-2 text-sm text-red-300">
          <span className="font-semibold">Motivo de cancelación:</span> {b.cancellationReason}
        </p>
      )}

      {b.pet?.specialNeeds && !isOwner && ['PENDING', 'CONFIRMED'].includes(b.status) && (
        <p className="mt-4 rounded-xl border border-amber-500/20 bg-amber-500/5 px-3 py-2 text-sm text-amber-200">
          <span className="font-semibold">Necesidades especiales:</span> {b.pet.specialNeeds}
        </p>
      )}

      <PaymentInfo booking={b} isOwner={isOwner} />

      <Lifecycle status={b.status} />

      {/* Pagada y sin iniciar: se reembolsa sola al dueño (refundNotStarted en booking.service.js) */}
      {canStart && (
        <div className="mt-4 flex items-start gap-2 rounded-xl border border-red-500/25 bg-red-500/5 px-3 py-2.5 text-sm text-red-300">
          <AlertTriangle className="mt-0.5 h-4 w-4 flex-shrink-0" />
          <div>
            <p className="font-semibold">Aún no has iniciado este cuidado</p>
            <p className="mt-0.5">Pulsa "Iniciar cuidado" cuando recibas a {b.pet?.name}. Si no lo haces antes del {formatDate(deadlineOf(b), { day: 'numeric', month: 'long' })}, el pago se reembolsará automáticamente al dueño y no recibirás nada por esta reserva.</p>
            <p className="mt-1 text-xs">Esta regla es definitiva y no admite reclamaciones: registrar el inicio del cuidado en la app es tu responsabilidad.</p>
          </div>
        </div>
      )}
      {waitingStart && (
        <p className="mt-4 flex items-start gap-2 rounded-xl border border-line bg-tint/5 px-3 py-2 text-sm text-muted">
          <Info className="mt-0.5 h-4 w-4 flex-shrink-0" />
          <span>Cuando recibas a {b.pet?.name}, pulsa "Iniciar cuidado". Si no registras el inicio, el pago se reembolsa al dueño {plural(AUTO_COMPLETE_DAYS, 'día', 'días')} después de la entrega y no recibes nada.</span>
        </p>
      )}
      {isOwner && b.status === 'CONFIRMED' && isPaid(b) && hasStarted(b) && (
        <p className="mt-4 flex items-start gap-2 rounded-xl border border-sky-500/20 bg-sky-500/5 px-3 py-2 text-sm text-sky-300">
          <Info className="mt-0.5 h-4 w-4 flex-shrink-0" />
          <span>{b.caregiver?.fullName} aún no registra que recibió a {b.pet?.name}. Si no lo hace antes del {formatDate(deadlineOf(b), { day: 'numeric', month: 'long' })}, te reembolsaremos el pago completo automáticamente.</span>
        </p>
      )}
      {b.status === 'CANCELLED' && !isOwner && b.cancellationReason?.startsWith('Reembolsada automáticamente') && (
        <p className="mt-2 text-xs text-muted">No recibes pago por esta reserva: el inicio del cuidado nunca se registró en la app.</p>
      )}

      {b.status === 'ACTIVE' && !isOwner && new Date(b.endDate) <= new Date() && (
        <p className="mt-4 flex items-start gap-2 rounded-xl border border-amber-500/20 bg-amber-500/5 px-3 py-2 text-sm text-amber-200">
          <Clock className="mt-0.5 h-4 w-4 flex-shrink-0" />
          <span>La entrega era el {formatDate(b.endDate, { day: 'numeric', month: 'long' })}. Pulsa "Finalizar cuidado" cuando entregues a {b.pet?.name}; si no, se finalizará sola el {formatDate(deadlineOf(b), { day: 'numeric', month: 'long' })}.</span>
        </p>
      )}

      {b.status === 'COMPLETED' && b.autoCompleted && (
        <p className="mt-4 flex items-center gap-2 rounded-xl border border-line bg-tint/5 px-3 py-2 text-sm text-muted">
          <Clock className="h-4 w-4 flex-shrink-0" /> Finalizada automáticamente: {isOwner ? 'el cuidador no la cerró' : 'no la cerraste'} {plural(AUTO_COMPLETE_DAYS, 'día', 'días')} después de la entrega.
        </p>
      )}

      {b.status === 'ACTIVE' && isOwner && (
        <p className="mt-4 flex items-center gap-2 rounded-xl border border-emerald-500/20 bg-emerald-500/5 px-3 py-2 text-sm text-emerald-300">
          <PawPrint className="h-4 w-4" /> {b.pet?.name} está con su cuidador. Entrega prevista el {formatDate(b.endDate)}.
        </p>
      )}

      {b.claim && <ClaimBox booking={b} isOwner={isOwner} onWithdraw={onWithdrawClaim} onAccept={onAcceptClaim} onEscalate={onEscalateClaim} />}

      {canClaim && (
        <p className="mt-4 flex items-start gap-2 rounded-xl border border-line bg-tint/5 px-3 py-2 text-sm text-muted">
          <Scale className="mt-0.5 h-4 w-4 flex-shrink-0" />
          <span>¿Algo no salió como esperabas? Puedes abrir un reclamo hasta el {formatDate(b.claimDeadline, { day: 'numeric', month: 'long' })}; mientras tanto el pago al cuidador sigue retenido.</span>
        </p>
      )}

      <div className="mt-5 flex flex-wrap items-center gap-2 border-t border-line pt-4">
          <Button to={`/messages/${b.id}`} variant="secondary" size="sm" leftIcon={MessageCircle} className="sm:order-last sm:ml-auto">
            {['PENDING', 'CONFIRMED', 'ACTIVE'].includes(b.status) ? 'Mensajes' : 'Ver mensajes'}
          </Button>
          {canPay && (
            <Button size="sm" leftIcon={CreditCard} onClick={() => onPay(b)}>
              Pagar {formatCOP(b.totalPrice)}
            </Button>
          )}
          {canConfirm && (
            <Button variant="success" size="sm" leftIcon={Check} loading={busy} onClick={() => onConfirm(b)}>
              Aceptar solicitud
            </Button>
          )}
          {canStart && (
            <Button variant="success" size="sm" leftIcon={Play} loading={busy} onClick={() => onStart(b)}>
              Iniciar cuidado
            </Button>
          )}
          {waitingStart && (
            <span className="flex items-center gap-1.5 text-xs text-muted">
              <Clock className="h-3.5 w-3.5" /> Podrás iniciar el cuidado el {formatDate(b.startDate, { day: 'numeric', month: 'long' })}
            </span>
          )}
          {canComplete && (
            <Button size="sm" leftIcon={Flag} loading={busy} onClick={() => onComplete(b)}>
              Finalizar cuidado
            </Button>
          )}
          {canCancel && (
            <Button variant="danger-ghost" size="sm" leftIcon={X} onClick={() => onCancel(b)} disabled={busy}>
              {canConfirm ? 'Rechazar' : 'Cancelar reserva'}
            </Button>
          )}
          {canReview && (
            <Button variant="outline" size="sm" leftIcon={Star} onClick={() => onReview(b)}>
              Calificar cuidador
            </Button>
          )}
          {canClaim && (
            <Button variant="outline" size="sm" leftIcon={Scale} onClick={() => onClaim(b)}>
              Abrir un reclamo
            </Button>
          )}
          {canReport && (
            <Button variant="ghost" size="sm" leftIcon={ShieldAlert} onClick={() => onReport(b)}>
              Reportar un problema
            </Button>
          )}
          {report && (
            <span className="flex items-center gap-1.5 text-xs text-muted">
              <ShieldAlert className="h-3.5 w-3.5" />
              Reportaste esta reserva · {REPORT_STATUS[report.status].label}
            </span>
          )}
          {b.review && (
            <span className="flex items-center gap-1.5 text-xs text-muted">
              <Star className="h-3.5 w-3.5 fill-amber-400 text-amber-400" />
              {isOwner ? `Calificaste con ${b.review.rating}/5` : `Te calificaron con ${b.review.rating}/5`}
            </span>
          )}
      </div>
    </Card>
  )
}

const MyBookings = () => {
  const { isOwner } = useAuth()
  const toast = useToast()
  const [searchParams, setSearchParams] = useSearchParams()
  const [bookings, setBookings] = useState([])
  const [loading, setLoading] = useState(true)
  const [loadError, setLoadError] = useState('')

  const [busyId, setBusyId] = useState(null)
  const [completeTarget, setCompleteTarget] = useState(null)
  const [cancelTarget, setCancelTarget] = useState(null)
  const [cancelReason, setCancelReason] = useState('')
  const [cancelling, setCancelling] = useState(false)

  const [payTarget, setPayTarget] = useState(null)

  const [reviewTarget, setReviewTarget] = useState(null)
  const [claimTarget, setClaimTarget] = useState(null)
  // { booking, action: 'withdraw' | 'accept' }
  const [claimAction, setClaimAction] = useState(null)
  const [claimBusy, setClaimBusy] = useState(false)
  const [reportTarget, setReportTarget] = useState(null)
  const [reportForm, setReportForm] = useState({ reason: '', description: '' })
  const [reportErrors, setReportErrors] = useState({})
  const [reporting, setReporting] = useState(false)
  const [review, setReview] = useState({ rating: 0, comment: '' })
  const [reviewError, setReviewError] = useState('')
  const [reviewing, setReviewing] = useState(false)
  const [hoverRating, setHoverRating] = useState(0)

  const activeTab = TABS.some(t => t.key === searchParams.get('status')) ? searchParams.get('status') : 'all'
  const setTab = (key) => setSearchParams(key === 'all' ? {} : { status: key }, { replace: true })

  const fetchBookings = async () => {
    setLoading(true)
    setLoadError('')
    try {
      setBookings(await getMyBookings())
    } catch (err) {
      setLoadError(getErrorMessage(err, 'No pudimos cargar tus reservas'))
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => { fetchBookings() }, [])

  // El otro participante cambió una reserva (aceptó, canceló, etc.): refrescar sin parpadeo
  useSocketEvent('booking_updated', () => {
    getMyBookings().then(setBookings).catch(() => {})
  })

  const counts = useMemo(() => Object.fromEntries(
    TABS.map(t => [t.key, t.key === 'all' ? bookings.length : bookings.filter(b => b.status === t.key).length])
  ), [bookings])

  const filtered = activeTab === 'all' ? bookings : bookings.filter(b => b.status === activeTab)

  const replaceBooking = (updated) => setBookings(bs => bs.map(b => b.id === updated.id ? { ...b, ...updated } : b))

  // Ejecuta una transición de estado del cuidador y actualiza la tarjeta
  const runAction = async (b, action, successMsg, errorMsg) => {
    setBusyId(b.id)
    try {
      replaceBooking(await action(b.id))
      toast.success(successMsg)
      return true
    } catch (err) {
      toast.error(getErrorMessage(err, errorMsg))
      return false
    } finally {
      setBusyId(null)
    }
  }

  const handleConfirm = (b) => runAction(b, confirmBooking, `Aceptaste el cuidado de ${b.pet?.name}`, 'No se pudo confirmar la reserva')
  const handleStart = (b) => runAction(b, startBooking, `¡Comenzó el cuidado de ${b.pet?.name}!`, 'No se pudo iniciar el cuidado')
  const handleComplete = async () => {
    const ok = await runAction(completeTarget, completeBooking, `Cuidado de ${completeTarget.pet?.name} finalizado. ¡Buen trabajo!`, 'No se pudo finalizar el cuidado')
    if (ok) setCompleteTarget(null)
  }

  const openCancel = (b) => {
    setCancelTarget(b)
    setCancelReason('')
  }

  const handleCancel = async () => {
    setCancelling(true)
    try {
      replaceBooking(await cancelBooking(cancelTarget.id, cancelReason.trim()))
      toast.success(cancelTarget.status === 'PENDING' && !isOwner ? 'Solicitud rechazada' : 'Reserva cancelada')
      setCancelTarget(null)
    } catch (err) {
      toast.error(getErrorMessage(err, 'No se pudo cancelar la reserva'))
    } finally {
      setCancelling(false)
    }
  }

  const handlePaid = (updated) => {
    replaceBooking(updated)
    setPayTarget(null)
    toast.success(`¡Pago aprobado! La reserva de ${updated.pet?.name} está asegurada.`)
  }

  const openReport = (b) => {
    setReportTarget(b)
    setReportForm({ reason: '', description: '' })
    setReportErrors({})
  }

  const handleReport = async (e) => {
    e.preventDefault()
    const description = reportForm.description.trim()
    const errors = {}
    if (!reportForm.reason) errors.reason = 'Selecciona el motivo'
    if (description.length < 20) errors.description = `Describe lo que pasó en al menos 20 caracteres (faltan ${20 - description.length})`
    setReportErrors(errors)
    if (Object.keys(errors).length) return
    setReporting(true)
    try {
      const created = await createReport({ bookingId: reportTarget.id, reason: reportForm.reason, description })
      replaceBooking({ id: reportTarget.id, reports: [created] })
      toast.success('Recibimos tu reporte. El equipo de PetStay lo revisará y te responderá por correo.')
      setReportTarget(null)
    } catch (err) {
      setReportErrors({ ...getFieldErrors(err), form: getErrorMessage(err, 'No se pudo enviar el reporte') })
    } finally {
      setReporting(false)
    }
  }

  const claimCopy = claimAction && {
    accept: {
      title: '¿Aceptar el reembolso?',
      description: `Se le devolverán ${formatCOP(claimAction.booking.claim.requestedAmount)} al dueño y tu ganancia de esta reserva bajará en esa proporción. No se puede deshacer.`,
      confirm: 'Sí, aceptar',
    },
    withdraw: {
      title: '¿Retirar el reclamo?',
      description: 'El pago al cuidador seguirá su curso normal y no podrás volver a reclamar sobre esta reserva.',
      confirm: 'Retirar reclamo',
    },
    escalate: {
      title: '¿Llevar el caso a PetStay?',
      description: 'El equipo de PetStay leerá la conversación de esta reserva y las fotos, y decidirá cómo se reparte el pago: todo al cuidador, todo para ti o una parte para cada uno. Su decisión es definitiva.',
      confirm: 'Llevar a PetStay',
    },
  }[claimAction.action]

  const handleClaimOpened = (claim) => {
    replaceBooking({ id: claim.bookingId, claim, claimDeadline: null })
    setClaimTarget(null)
    toast.success('Abrimos tu reclamo. Ya puedes hablarlo con el cuidador en el chat.')
  }

  const handleClaimAction = async () => {
    const { booking, action } = claimAction
    setClaimBusy(true)
    try {
      const claim = await ({ accept: acceptClaim, withdraw: withdrawClaim, escalate: escalateClaim })[action](booking.claim.id)
      replaceBooking({ id: booking.id, claim })
      toast.success({
        accept: `Aceptaste el reembolso. Le devolveremos ${formatCOP(claim.refundAmount)} al dueño.`,
        withdraw: 'Retiraste el reclamo.',
        escalate: 'Llevamos tu caso a PetStay. Te avisaremos la decisión por correo.'
      }[action])
      setClaimAction(null)
      getMyBookings().then(setBookings).catch(() => {})
    } catch (err) {
      toast.error(getErrorMessage(err, 'No se pudo completar la acción'))
    } finally {
      setClaimBusy(false)
    }
  }

  const openReview = (b) => {
    setReviewTarget(b)
    setReview({ rating: 0, comment: '' })
    setReviewError('')
  }

  const handleReview = async (e) => {
    e.preventDefault()
    const comment = review.comment.trim()
    if (!review.rating) { setReviewError('Selecciona una calificación de 1 a 5 estrellas'); return }
    if (comment && comment.length < 10) { setReviewError('El comentario debe tener al menos 10 caracteres'); return }
    setReviewing(true)
    setReviewError('')
    try {
      const created = await createReview({ bookingId: reviewTarget.id, rating: review.rating, comment: comment || undefined })
      replaceBooking({ id: reviewTarget.id, review: { id: created.id, rating: created.rating } })
      toast.success('¡Gracias por tu reseña!')
      setReviewTarget(null)
    } catch (err) {
      setReviewError(getErrorMessage(err, 'No se pudo enviar la reseña'))
    } finally {
      setReviewing(false)
    }
  }

  const isRejecting = cancelTarget && !isOwner && cancelTarget.status === 'PENDING'
  const shownRating = hoverRating || review.rating

  return (
    <AppLayout>
      <PageHeader
        title={isOwner ? 'Mis reservas' : 'Solicitudes de cuidado'}
        description={isOwner ? 'Consulta el estado y el historial de tus reservas.' : 'Acepta, rechaza y gestiona las reservas de tus clientes.'}
        action={isOwner && <Button to="/caregivers" leftIcon={Search}>Nueva reserva</Button>}
      />

      {/* Pestañas */}
      <div className="-mx-4 mb-6 overflow-x-auto px-4 sm:mx-0 sm:px-0">
        <div role="tablist" className="inline-flex gap-1 rounded-xl border border-line bg-card p-1">
          {TABS.map(t => {
            const active = activeTab === t.key
            return (
              <button
                key={t.key}
                role="tab"
                aria-selected={active}
                onClick={() => setTab(t.key)}
                className={`flex items-center gap-2 whitespace-nowrap rounded-lg px-3.5 py-2 text-sm font-medium transition ${
                  active ? 'bg-brand-600 text-white shadow-glow' : 'text-soft hover:bg-white/5 hover:text-fg'
                }`}
              >
                {t.label}
                <span className={`rounded-md px-1.5 text-xs tabular-nums ${active ? 'bg-white/20' : 'bg-surface text-muted'}`}>{counts[t.key]}</span>
              </button>
            )
          })}
        </div>
      </div>

      {loadError ? (
        <Alert title="Algo salió mal">
          <p>{loadError}</p>
          <Button variant="secondary" size="sm" className="mt-3" leftIcon={RefreshCw} onClick={fetchBookings}>Reintentar</Button>
        </Alert>
      ) : loading ? (
        <div className="space-y-4">{[0, 1, 2].map(i => <Skeleton key={i} className="h-36" />)}</div>
      ) : filtered.length === 0 ? (
        <EmptyState
          icon="📅"
          title={activeTab === 'all' ? 'Aún no hay reservas' : `No hay reservas ${TABS.find(t => t.key === activeTab).label.toLowerCase()}`}
          description={activeTab !== 'all'
            ? 'Prueba con otra pestaña.'
            : isOwner ? 'Busca un cuidador y haz tu primera reserva.' : 'Cuando un dueño te solicite, aparecerá aquí.'}
          action={activeTab !== 'all'
            ? <Button variant="secondary" onClick={() => setTab('all')}>Ver todas</Button>
            : isOwner ? <Button to="/caregivers" leftIcon={Search}>Buscar cuidadores</Button>
              : <Button to="/caregiver-profile" variant="secondary">Revisar mi perfil</Button>}
        />
      ) : (
        <div className="space-y-4">
          {filtered.map(b => (
            <BookingCard
              key={b.id}
              booking={b}
              isOwner={isOwner}
              busy={busyId === b.id}
              onConfirm={handleConfirm}
              onStart={handleStart}
              onComplete={setCompleteTarget}
              onCancel={openCancel}
              onReview={openReview}
              onReport={openReport}
              onClaim={setClaimTarget}
              onWithdrawClaim={(b) => setClaimAction({ booking: b, action: 'withdraw' })}
              onAcceptClaim={(b) => setClaimAction({ booking: b, action: 'accept' })}
              onEscalateClaim={(b) => setClaimAction({ booking: b, action: 'escalate' })}
              onPay={setPayTarget}
            />
          ))}
        </div>
      )}

      {/* Finalizar cuidado */}
      <ConfirmDialog
        open={!!completeTarget}
        onClose={() => setCompleteTarget(null)}
        onConfirm={handleComplete}
        loading={busyId === completeTarget?.id}
        tone="primary"
        title="¿Finalizar el cuidado?"
        description={`Confirma que ${completeTarget?.pet?.name} ya fue entregado a ${completeTarget?.owner?.fullName}. El dueño podrá dejarte una reseña.`}
        confirmLabel="Sí, finalizar"
      />

      {/* Cancelar / rechazar */}
      <ConfirmDialog
        open={!!cancelTarget}
        onClose={() => setCancelTarget(null)}
        onConfirm={handleCancel}
        loading={cancelling}
        title={isRejecting ? '¿Rechazar esta solicitud?' : '¿Cancelar esta reserva?'}
        description={isRejecting
          ? `Le avisaremos al dueño de ${cancelTarget?.pet?.name} que no puedes atenderlo en esas fechas.`
          : isPaid(cancelTarget || {})
            ? `Esta acción no se puede deshacer. Se reembolsarán ${formatCOP(cancelTarget.totalPrice)} al dueño.`
            : 'Esta acción no se puede deshacer.'}
        confirmLabel={isRejecting ? 'Rechazar solicitud' : 'Cancelar reserva'}
      >
        <Textarea
          className="mt-4"
          label="Motivo (opcional)"
          value={cancelReason}
          onChange={e => setCancelReason(e.target.value)}
          placeholder={isRejecting ? 'Ej. No tengo disponibilidad esas fechas' : 'Cuéntanos por qué cancelas'}
          rows={3}
          maxLength={300}
        />
      </ConfirmDialog>

      {/* Pago */}
      <PaymentModal
        booking={payTarget}
        onClose={() => setPayTarget(null)}
        onPaid={handlePaid}
        onDeclined={replaceBooking}
      />

      {/* Reclamo */}
      <OpenClaimModal booking={claimTarget} onClose={() => setClaimTarget(null)} onOpened={handleClaimOpened} />
      <ConfirmDialog
        open={!!claimAction}
        onClose={() => setClaimAction(null)}
        onConfirm={handleClaimAction}
        loading={claimBusy}
        tone={claimAction?.action === 'withdraw' ? 'danger' : 'primary'}
        title={claimCopy?.title}
        description={claimCopy?.description}
        confirmLabel={claimCopy?.confirm}
      />

      {/* Reporte */}
      <Modal
        open={!!reportTarget}
        onClose={() => setReportTarget(null)}
        closeDisabled={reporting}
        title="Reportar un problema"
        description={reportTarget && `Cuéntanos qué pasó con ${(isOwner ? reportTarget.caregiver : reportTarget.owner)?.fullName} en la reserva de ${reportTarget.pet?.name}.`}
        size="sm"
        footer={
          <>
            <Button variant="secondary" fullWidth onClick={() => setReportTarget(null)} disabled={reporting}>Cancelar</Button>
            <Button type="submit" form="report-form" variant="danger" fullWidth loading={reporting}>Enviar reporte</Button>
          </>
        }
      >
        <form id="report-form" onSubmit={handleReport} noValidate className="space-y-4">
          {reportErrors.form && <Alert>{reportErrors.form}</Alert>}
          <Alert tone="info">{isOwner ? 'Si tu mascota corre peligro en este momento' : 'Si tú o la mascota corren peligro en este momento'}, llama primero a la Línea 123.</Alert>
          <Select
            label="Motivo"
            required
            value={reportForm.reason}
            onChange={e => { setReportForm(f => ({ ...f, reason: e.target.value })); setReportErrors(er => ({ ...er, reason: null, form: null })) }}
            error={reportErrors.reason}
          >
            <option value="">Selecciona el motivo</option>
            {reportReasonsFor(isOwner ? 'OWNER' : 'CAREGIVER').map(r => <option key={r.value} value={r.value}>{r.label}</option>)}
          </Select>
          <Textarea
            label="¿Qué pasó?"
            required
            value={reportForm.description}
            onChange={e => { setReportForm(f => ({ ...f, description: e.target.value })); setReportErrors(er => ({ ...er, description: null, form: null })) }}
            placeholder={isOwner ? 'Describe lo que pasó, cuándo y cómo afectó a tu mascota.' : 'Describe lo que pasó, cuándo y cómo afectó el cuidado.'}
            rows={5}
            maxLength={1000}
            error={reportErrors.description}
          />
          <p className="flex items-center gap-2 text-xs text-muted">
            <ShieldAlert className="h-4 w-4 shrink-0" /> {isOwner ? 'El cuidador' : 'El dueño'} no verá tu reporte. Solo lo revisa el equipo de PetStay.
          </p>
        </form>
      </Modal>

      {/* Reseña */}
      <Modal
        open={!!reviewTarget}
        onClose={() => setReviewTarget(null)}
        closeDisabled={reviewing}
        title="Califica a tu cuidador"
        description={`¿Cómo cuidó ${reviewTarget?.caregiver?.fullName} a ${reviewTarget?.pet?.name}?`}
        size="sm"
        footer={
          <>
            <Button variant="secondary" fullWidth onClick={() => setReviewTarget(null)} disabled={reviewing}>Cancelar</Button>
            <Button type="submit" form="review-form" fullWidth loading={reviewing}>Enviar reseña</Button>
          </>
        }
      >
        <form id="review-form" onSubmit={handleReview} noValidate className="space-y-5">
          {reviewError && <Alert>{reviewError}</Alert>}
          <div className="text-center">
            <div className="flex justify-center gap-1" onMouseLeave={() => setHoverRating(0)}>
              {[1, 2, 3, 4, 5].map(n => (
                <button
                  key={n}
                  type="button"
                  onClick={() => { setReview(r => ({ ...r, rating: n })); setReviewError('') }}
                  onMouseEnter={() => setHoverRating(n)}
                  className="rounded-lg p-1 transition hover:scale-110"
                  aria-label={`${n} estrella${n > 1 ? 's' : ''}`}
                >
                  <Star className={`h-9 w-9 transition-colors ${n <= shownRating ? 'fill-amber-400 text-amber-400' : 'text-line-strong'}`} />
                </button>
              ))}
            </div>
            <p className="mt-2 h-5 text-sm font-medium text-amber-300">{RATING_LABELS[shownRating]}</p>
          </div>
          <Textarea
            label="Comentario (opcional)"
            value={review.comment}
            onChange={e => setReview(r => ({ ...r, comment: e.target.value }))}
            placeholder="Cuéntales a otros dueños cómo fue la experiencia..."
            rows={4}
            maxLength={500}
            hint="Si escribes un comentario, debe tener al menos 10 caracteres."
          />
          <p className="flex items-center gap-2 text-xs text-muted">
            <MessageSquareQuote className="h-4 w-4" /> Tu reseña será pública en el perfil del cuidador.
          </p>
        </form>
      </Modal>
    </AppLayout>
  )
}

export default MyBookings
