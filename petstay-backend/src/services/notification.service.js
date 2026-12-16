const prisma = require('../config/db')
const { DOCUMENTS, REJECTION_ISSUES } = require('./caregiverRequirements.service')
const { sendEmail } = require('./email.service')
const { pushNotification } = require('./notificationCenter.service')

// Avisos por correo de lo que pasa con las reservas y los perfiles.
// Se llaman después de responder la petición y nunca la hacen fallar: si un correo falla, solo se registra.
const frontendUrl = () => (process.env.FRONTEND_URL || 'http://localhost:5173').replace(/\/$/, '')
const firstName = (fullName = '') => fullName.trim().split(/\s+/)[0]
const formatCOP = (n) => `$${Math.round(n).toLocaleString('es-CO')}`
// Las fechas de reserva son medianoche UTC del día elegido (ver CLAUDE.md)
const formatDay = (date) => new Date(date).toLocaleDateString('es-CO', { day: 'numeric', month: 'long', timeZone: 'UTC' })
const formatMoment = (date) => new Date(date).toLocaleString('es-CO', { day: 'numeric', month: 'long', hour: 'numeric', minute: '2-digit', timeZone: 'America/Bogota' })
const dates = (b) => `del ${formatDay(b.startDate)} al ${formatDay(b.endDate)}`

const loadBooking = (id) => prisma.booking.findUnique({
  where: { id },
  include: {
    pet: { select: { name: true } },
    owner: { select: { fullName: true, email: true, isActive: true, isVerified: true } },
    caregiver: { select: { fullName: true, email: true, isActive: true, isVerified: true } },
    payment: { select: { status: true, amount: true } },
    claim: true
  }
})

// Qué correo corresponde a cada evento de una reserva: { to: 'owner' | 'caregiver', subject, title, paragraphs, action }
const BOOKING_EMAILS = {
  created: (b) => ({
    to: 'caregiver',
    subject: `Nueva solicitud: ${b.pet.name} ${dates(b)}`,
    title: '¡Tienes una nueva solicitud de cuidado!',
    paragraphs: [
      `${b.owner.fullName} quiere dejar a ${b.pet.name} contigo ${dates(b)}.`,
      `Recibirías ${formatCOP(b.totalPrice - b.platformFee)} (ya descontada la comisión).`,
      'Acéptala o recházala antes de la fecha de inicio; si no respondes, la solicitud vence.'
    ],
    action: { label: 'Ver la solicitud', url: `${frontendUrl()}/my-bookings?status=PENDING` }
  }),
  confirmed: (b) => ({
    to: 'owner',
    subject: `${firstName(b.caregiver.fullName)} aceptó cuidar a ${b.pet.name}`,
    title: '¡Tu reserva fue aceptada!',
    paragraphs: [
      `${b.caregiver.fullName} aceptó cuidar a ${b.pet.name} ${dates(b)}.`,
      `Para asegurarla, paga ${formatCOP(b.totalPrice)} a más tardar el ${formatDay(b.startDate)}. Si no, la reserva se cancelará sola.`
    ],
    action: { label: 'Pagar la reserva', url: `${frontendUrl()}/my-bookings?status=CONFIRMED` }
  }),
  rejected: (b) => ({
    to: 'owner',
    subject: `Tu solicitud para ${b.pet.name} no fue aceptada`,
    title: 'Solicitud no aceptada',
    paragraphs: [
      `${b.caregiver.fullName} no puede cuidar a ${b.pet.name} ${dates(b)}.`,
      ...(b.cancellationReason ? [`Motivo: ${b.cancellationReason}`] : []),
      'No se te cobró nada. Busca otro cuidador disponible en esas fechas.'
    ],
    action: { label: 'Buscar cuidadores', url: `${frontendUrl()}/caregivers` }
  }),
  cancelled: (b, { cancelledBy, refunded }) => {
    const byOwner = cancelledBy === b.ownerId
    return {
      to: byOwner ? 'caregiver' : 'owner',
      subject: `Reserva cancelada: ${b.pet.name} ${dates(b)}`,
      title: 'Una reserva fue cancelada',
      paragraphs: [
        byOwner
          ? `${b.owner.fullName} canceló la reserva de ${b.pet.name} ${dates(b)}. Esas fechas vuelven a quedar libres.`
          : `${b.caregiver.fullName} canceló la reserva de ${b.pet.name} ${dates(b)}.`,
        ...(b.cancellationReason ? [`Motivo: ${b.cancellationReason}`] : []),
        ...(refunded ? [byOwner
          ? 'El pago de la reserva se reembolsó completo.'
          : `Te reembolsamos el pago completo: ${formatCOP(b.payment?.amount ?? b.totalPrice)}.`] : [])
      ],
      action: byOwner
        ? { label: 'Ver mis solicitudes', url: `${frontendUrl()}/my-bookings` }
        : { label: 'Buscar otro cuidador', url: `${frontendUrl()}/caregivers` }
    }
  },
  // Cancelada por PetStay al suspender al cuidador (solo se avisa al dueño)
  cancelledByPlatform: (b, { refunded }) => ({
    to: 'owner',
    subject: `Reserva cancelada: ${b.pet.name} ${dates(b)}`,
    title: 'Cancelamos tu reserva',
    paragraphs: [
      `Cancelamos la reserva de ${b.pet.name} con ${b.caregiver.fullName} ${dates(b)}: el cuidador ya no está disponible en PetStay.`,
      ...(refunded ? [`Te reembolsamos el pago completo: ${formatCOP(b.payment?.amount ?? b.totalPrice)}.`] : []),
      'Lamentamos el inconveniente. Busca otro cuidador disponible en esas fechas.'
    ],
    action: { label: 'Buscar otro cuidador', url: `${frontendUrl()}/caregivers` }
  }),
  paid: (b) => ({
    to: 'caregiver',
    subject: `Pago recibido: ${b.pet.name} ${dates(b)}`,
    title: 'La reserva está pagada',
    paragraphs: [
      `${b.owner.fullName} pagó la reserva de ${b.pet.name} ${dates(b)}.`,
      `Recibirás ${formatCOP(b.totalPrice - b.platformFee)}. Desde el ${formatDay(b.startDate)}, cuando recibas a ${b.pet.name}, pulsa "Iniciar cuidado".`
    ],
    action: { label: 'Ver la reserva', url: `${frontendUrl()}/my-bookings?status=CONFIRMED` }
  }),
  started: (b) => ({
    to: 'owner',
    subject: `${b.pet.name} ya está con ${firstName(b.caregiver.fullName)}`,
    title: `${b.pet.name} llegó bien 🐾`,
    paragraphs: [
      `${b.caregiver.fullName} confirmó que recibió a ${b.pet.name}. La entrega está prevista para el ${formatDay(b.endDate)}.`,
      'Puedes escribirle en cualquier momento desde Mensajes.'
    ],
    action: { label: 'Abrir mensajes', url: `${frontendUrl()}/messages/${b.id}` }
  }),
  // extra.auto: la cerró el sistema porque el cuidador no la finalizó
  completed: (b, { auto } = {}) => ({
    to: 'owner',
    subject: `¿Cómo le fue a ${b.pet.name} con ${firstName(b.caregiver.fullName)}?`,
    title: 'El cuidado terminó',
    paragraphs: [
      auto
        ? `La estadía de ${b.pet.name} con ${b.caregiver.fullName} terminó el ${formatDay(b.endDate)} y la dimos por finalizada. Si algo salió mal, repórtalo desde Mis reservas.`
        : `${b.caregiver.fullName} marcó como entregado a ${b.pet.name}. ¡Esperamos que todo haya salido bien!`,
      'Tu reseña ayuda a otros dueños a elegir cuidador. Solo toma un minuto.'
    ],
    action: { label: 'Calificar al cuidador', url: `${frontendUrl()}/my-bookings?status=COMPLETED` }
  }),
  // Reembolso automático por no iniciar el cuidado (booking.service.js: refundNotStarted)
  notStartedReminder: (b, { deadline }) => ({
    to: 'caregiver',
    subject: `Importante: no has iniciado el cuidado de ${b.pet.name}`,
    title: 'Aún no inicias este cuidado',
    paragraphs: [
      `Hola ${firstName(b.caregiver.fullName)}, la llegada de ${b.pet.name} era el ${formatDay(b.startDate)} y todavía no pulsas "Iniciar cuidado" en PetStay.`,
      `Si no lo haces antes del ${formatDay(deadline)}, el pago se reembolsará automáticamente al dueño y no recibirás nada por esta reserva.`,
      'Esta regla es definitiva: registrar el inicio del cuidado en la app es responsabilidad del cuidador, y no se aceptan reclamaciones por reservas reembolsadas por este motivo.'
    ],
    action: { label: 'Iniciar el cuidado', url: `${frontendUrl()}/my-bookings?status=CONFIRMED` }
  }),
  notStartedRefundCaregiver: (b) => ({
    to: 'caregiver',
    subject: `Reserva reembolsada: ${b.pet.name} ${dates(b)}`,
    title: 'Reembolsamos esta reserva al dueño',
    paragraphs: [
      `Hola ${firstName(b.caregiver.fullName)}, nunca pulsaste "Iniciar cuidado" en la reserva de ${b.pet.name} ${dates(b)}, así que para PetStay el cuidado no ocurrió.`,
      `Reembolsamos el pago completo a ${b.owner.fullName} y no recibirás pago por esta reserva.`,
      'Como te avisamos, esta decisión es definitiva y no admite reclamaciones: registrar el inicio del cuidado en la app es tu responsabilidad.'
    ],
    action: { label: 'Ver mis solicitudes', url: `${frontendUrl()}/my-bookings?status=CANCELLED` }
  }),
  notStartedRefundOwner: (b) => ({
    to: 'owner',
    subject: `Te reembolsamos la reserva de ${b.pet.name}`,
    title: 'Te devolvimos tu dinero',
    paragraphs: [
      `${b.caregiver.fullName} nunca registró el inicio del cuidado de ${b.pet.name} ${dates(b)}, así que cancelamos la reserva.`,
      `Te reembolsamos el pago completo: ${formatCOP(b.payment?.amount ?? b.totalPrice)}.`,
      'Si algo salió mal con este cuidador, puedes reportarlo desde Mis reservas.'
    ],
    action: { label: 'Ver mis reservas', url: `${frontendUrl()}/my-bookings?status=CANCELLED` }
  }),
  // Al cuidador: el sistema finalizó la reserva por él. extra.availableAt: cuándo se libera su ganancia
  autoCompleted: (b, { availableAt } = {}) => ({
    to: 'caregiver',
    subject: `Finalizamos la reserva de ${b.pet.name}`,
    title: 'Tu reserva se finalizó automáticamente',
    paragraphs: [
      `Hola ${firstName(b.caregiver.fullName)}, la entrega de ${b.pet.name} era el ${formatDay(b.endDate)} y no marcaste "Finalizar cuidado", así que la finalizamos por ti.`,
      `Tu ganancia de ${formatCOP(b.totalPrice - b.platformFee)} quedará disponible para retirar el ${new Date(availableAt).toLocaleDateString('es-CO', { day: 'numeric', month: 'long', timeZone: 'America/Bogota' })}.`,
      'La próxima vez, finalízala al entregar la mascota: así tu dinero empieza a liberarse antes.'
    ],
    action: { label: 'Ver mis ganancias', url: `${frontendUrl()}/earnings` }
  }),

  // Reclamos (claim.service.js)
  claimOpened: (b) => ({
    to: 'caregiver',
    subject: `${firstName(b.owner.fullName)} abrió un reclamo sobre la reserva de ${b.pet.name}`,
    title: 'Tienes un reclamo por resolver',
    paragraphs: [
      `Hola ${firstName(b.caregiver.fullName)}, ${b.owner.fullName} abrió un reclamo sobre el cuidado de ${b.pet.name} (${dates(b)}) y pide un reembolso de ${formatCOP(b.claim.requestedAmount)}.`,
      `Lo que cuenta: "${b.claim.description}"`,
      `Tu ganancia de esta reserva queda congelada mientras tanto. El chat se reabrió: tienen hasta el ${formatMoment(b.claim.negotiationEndsAt)} para arreglarlo entre ustedes. Puedes aceptar el reembolso pedido o conversar con ${firstName(b.owner.fullName)} para que retire el reclamo.`,
      'Si no llegan a un acuerdo, el dueño podrá llevar el caso a PetStay, que revisará el chat y las fotos como pruebas.'
    ],
    action: { label: 'Ver el reclamo', url: `${frontendUrl()}/my-bookings` }
  }),
  claimAccepted: (b) => ({
    to: 'owner',
    subject: `${firstName(b.caregiver.fullName)} aceptó tu reclamo`,
    title: 'Reclamo aceptado: te devolvemos el dinero',
    paragraphs: [
      `Hola ${firstName(b.owner.fullName)}, ${b.caregiver.fullName} aceptó el reembolso que pediste por la reserva de ${b.pet.name}.`,
      `Te devolvemos ${formatCOP(b.claim.refundAmount)} a la tarjeta con la que pagaste (en la pasarela de prueba no hay movimientos reales).`
    ],
    action: { label: 'Ver mis reservas', url: `${frontendUrl()}/my-bookings` }
  }),
  claimWithdrawn: (b) => ({
    to: 'caregiver',
    subject: `${firstName(b.owner.fullName)} retiró su reclamo`,
    title: 'El reclamo se retiró',
    paragraphs: [
      `Hola ${firstName(b.caregiver.fullName)}, ${b.owner.fullName} retiró el reclamo sobre la reserva de ${b.pet.name}.`,
      'Tu ganancia sigue su curso normal y quedará disponible al terminar el plazo de retención.'
    ],
    action: { label: 'Ver mis ganancias', url: `${frontendUrl()}/earnings` }
  }),
  claimEscalated: (b) => ({
    to: 'caregiver',
    subject: `El reclamo sobre la reserva de ${b.pet.name} pasó a PetStay`,
    title: 'PetStay revisará el reclamo',
    paragraphs: [
      `Hola ${firstName(b.caregiver.fullName)}, ${b.owner.fullName} llevó a PetStay el reclamo sobre la reserva de ${b.pet.name} porque no llegaron a un acuerdo.`,
      'El equipo revisará la conversación de la reserva y las fotos que enviaron. El chat sigue abierto: si quieres, explica ahí tu versión y envía tus propias fotos.',
      'Tu ganancia de esta reserva sigue congelada hasta que decidamos.'
    ],
    action: { label: 'Ir al chat', url: `${frontendUrl()}/messages/${b.id}` }
  }),
  claimDecidedOwner: (b) => ({
    to: 'owner',
    subject: `PetStay decidió tu reclamo sobre la reserva de ${b.pet.name}`,
    title: 'Decidimos tu reclamo',
    paragraphs: [
      `Hola ${firstName(b.owner.fullName)}, revisamos el reclamo sobre la reserva de ${b.pet.name}.`,
      b.claim.refundAmount > 0
        ? `Te devolvemos ${formatCOP(b.claim.refundAmount)} (${b.claim.ownerPercent} % de lo pagado) a la tarjeta con la que pagaste (en la pasarela de prueba no hay movimientos reales).`
        : 'Decidimos que el pago se queda con el cuidador, sin reembolso.',
      `Nuestra explicación: "${b.claim.resolution}"`
    ],
    action: { label: 'Ver mis reservas', url: `${frontendUrl()}/my-bookings` }
  }),
  claimDecidedCaregiver: (b) => ({
    to: 'caregiver',
    subject: `PetStay decidió el reclamo sobre la reserva de ${b.pet.name}`,
    title: 'Decidimos el reclamo',
    paragraphs: [
      `Hola ${firstName(b.caregiver.fullName)}, revisamos el reclamo de ${b.owner.fullName} sobre la reserva de ${b.pet.name}.`,
      b.claim.refundAmount > 0
        ? `Le devolvemos ${formatCOP(b.claim.refundAmount)} al dueño (${b.claim.ownerPercent} % de lo pagado); tu ganancia se ajustó en la misma proporción.`
        : 'Decidimos a tu favor: recibes tu ganancia completa.',
      `Nuestra explicación: "${b.claim.resolution}"`
    ],
    action: { label: 'Ver mis ganancias', url: `${frontendUrl()}/earnings` }
  }),
  claimExpiredOwner: (b) => ({
    to: 'owner',
    subject: `Se cerró tu reclamo sobre la reserva de ${b.pet.name}`,
    title: 'Tu reclamo se cerró',
    paragraphs: [
      `Hola ${firstName(b.owner.fullName)}, el plazo para llevar tu reclamo a PetStay terminó sin que lo hicieras, así que se cerró sin reembolso.`,
      'Si hubo un problema de seguridad o de trato con tu mascota, todavía puedes usar "Reportar un problema" en la reserva.'
    ],
    action: { label: 'Ver mis reservas', url: `${frontendUrl()}/my-bookings` }
  }),
  claimExpiredCaregiver: (b) => ({
    to: 'caregiver',
    subject: `Se cerró el reclamo sobre la reserva de ${b.pet.name}`,
    title: 'El reclamo se cerró a tu favor',
    paragraphs: [
      `Hola ${firstName(b.caregiver.fullName)}, el reclamo de ${b.owner.fullName} sobre la reserva de ${b.pet.name} se cerró porque no se llevó a PetStay a tiempo.`,
      'Tu ganancia completa sigue su curso y quedará disponible al terminar el plazo de retención.'
    ],
    action: { label: 'Ver mis ganancias', url: `${frontendUrl()}/earnings` }
  })
}

const sendBookingEmail = async (event, bookingId, extra = {}) => {
  const booking = await loadBooking(bookingId)
  if (!booking) return
  const { to, ...mail } = BOOKING_EMAILS[event](booking, extra)
  const recipient = booking[to]
  if (!recipient?.isActive) return
  await pushNotification(booking[`${to}Id`], `booking.${event}`, mail)
  // Sin correo confirmado no se envían correos (la dirección podría ser de otra persona)
  if (!recipient.isVerified) return
  await sendEmail({ to: recipient.email, ...mail })
}

// event: created | confirmed | rejected | cancelled | cancelledByPlatform | paid | started | completed | autoCompleted
// | notStartedReminder | notStartedRefundCaregiver | notStartedRefundOwner
// | claimOpened | claimAccepted | claimWithdrawn | claimExpiredOwner | claimExpiredCaregiver
// | claimEscalated | claimDecidedOwner | claimDecidedCaregiver
const notifyBooking = (event, bookingId, extra) => {
  sendBookingEmail(event, bookingId, extra)
    .catch(err => console.error(`[aviso ${event}] no se pudo enviar:`, err.message))
}

// Correos al cuidador sobre su perfil (panel de administración).
// status: approved | rejected | suspended | reactivated
const REVIEW_EMAILS = {
  approved: (name) => ({
    subject: '¡Tu perfil de cuidador fue aprobado!',
    title: '¡Ya apareces en PetStay! 🎉',
    paragraphs: [
      `Hola ${name}, revisamos tu perfil de cuidador y lo aprobamos.`,
      'Desde ahora apareces en las búsquedas de los dueños de Bogotá y puedes recibir solicitudes.'
    ],
    action: { label: 'Ver mi perfil', url: `${frontendUrl()}/caregiver-profile` }
  }),
  rejected: (name, { reason, issues = [] }) => ({
    subject: 'Tu perfil de cuidador necesita cambios',
    title: 'Tu perfil no fue aprobado todavía',
    paragraphs: [
      `Hola ${name}, revisamos tu solicitud de cuidador y necesita algunos cambios.`,
      `Motivo: ${reason}`,
      ...(issues.length ? [`Revisa: ${issues.map(k => REJECTION_ISSUES[k].toLowerCase()).join('; ')}.`] : []),
      `Corrige lo necesario${issues.some(k => DOCUMENTS[k]) ? ' (los documentos marcados debes subirlos de nuevo)' : ''} y pulsa "Enviar de nuevo a revisión".`
    ],
    action: { label: 'Corregir mi solicitud', url: `${frontendUrl()}/caregiver-profile` }
  }),
  suspended: (name, { reason, cancelledCount }) => ({
    subject: 'Tu perfil de cuidador fue suspendido',
    title: 'Suspendimos tu perfil de cuidador',
    paragraphs: [
      `Hola ${name}, suspendimos tu perfil de cuidador en PetStay: ya no apareces en las búsquedas ni puedes recibir solicitudes.`,
      `Motivo: ${reason}`,
      ...(cancelledCount ? [`Cancelamos ${cancelledCount === 1 ? 'tu reserva pendiente o confirmada' : `tus ${cancelledCount} reservas pendientes o confirmadas`} y avisamos a los dueños.`] : []),
      'Si tienes una mascota a tu cargo en este momento, termina ese cuidado y entrégala como estaba acordado.',
      'Si crees que es un error, responde a este correo.'
    ],
    action: { label: 'Ver mi perfil', url: `${frontendUrl()}/caregiver-profile` }
  }),
  reactivated: (name) => ({
    subject: 'Tu perfil de cuidador está activo de nuevo',
    title: 'Volviste a PetStay 🐾',
    paragraphs: [
      `Hola ${name}, reactivamos tu perfil de cuidador.`,
      'Ya apareces de nuevo en las búsquedas y puedes recibir solicitudes.'
    ],
    action: { label: 'Ver mi perfil', url: `${frontendUrl()}/caregiver-profile` }
  })
}

const notifyCaregiverReview = (userId, { status, ...extra }) => {
  (async () => {
    const user = await prisma.user.findUnique({ where: { id: userId }, select: { fullName: true, email: true, isActive: true, isVerified: true } })
    if (!user?.isActive) return
    const mail = REVIEW_EMAILS[status](firstName(user.fullName), extra)
    await pushNotification(userId, `caregiver.${status}`, mail)
    if (!user.isVerified) return
    await sendEmail({ to: user.email, ...mail })
  })().catch(err => console.error(`[aviso perfil ${status}] no se pudo enviar:`, err.message))
}

// Notificación en la app a cada admin activo; el correo solo si lo tiene verificado
const sendAdminNotice = async (admin, type, mail) => {
  await pushNotification(admin.id, type, mail)
  if (admin.isVerified) await sendEmail({ to: admin.email, ...mail })
}

// A los administradores: un cuidador envió (o reenvió) su solicitud
const notifyAdminsNewApplication = (profileId, { resubmitted } = {}) => {
  (async () => {
    const [profile, admins] = await Promise.all([
      prisma.caregiverProfile.findUnique({ where: { id: profileId }, select: { locality: true, experienceYears: true, user: { select: { fullName: true } } } }),
      prisma.user.findMany({ where: { role: 'ADMIN', isActive: true }, select: { id: true, email: true, fullName: true, isVerified: true } })
    ])
    if (!profile) return
    const name = profile.user.fullName
    for (const admin of admins) {
      await sendAdminNotice(admin, 'admin.application', {
        subject: `${resubmitted ? 'Solicitud corregida' : 'Nueva solicitud'} de cuidador: ${name}`,
        title: resubmitted ? 'Un cuidador corrigió su solicitud' : 'Hay una nueva solicitud de cuidador',
        paragraphs: [
          `Hola ${firstName(admin.fullName)}, ${name} ${resubmitted ? 'corrigió y reenvió' : 'envió'} su solicitud para ser cuidador${profile.locality ? ` en ${profile.locality}` : ''}.`,
          'Revisa sus datos y documentos de verificación para aprobarla o rechazarla.'
        ],
        action: { label: 'Revisar solicitudes', url: `${frontendUrl()}/admin/caregivers` }
      })
    }
  })().catch(err => console.error('[aviso nueva solicitud] no se pudo enviar:', err.message))
}

// Mismos textos que el frontend (constants/index.js: REPORT_REASONS)
const REPORT_REASON_LABEL = {
  MISTREATMENT: 'Maltrato o descuido de la mascota',
  NO_SHOW: 'No se presentó o canceló a última hora',
  SAFETY: 'El lugar no era seguro',
  MISCONDUCT: 'Comportamiento inapropiado',
  OUTSIDE_PAYMENT: 'Pidió pagos por fuera de PetStay',
  OTHER: 'Otro problema',
  UNDISCLOSED_BEHAVIOR: 'La mascota era agresiva y no lo avisó',
  PET_HEALTH: 'No avisó de un problema de salud de la mascota',
  LATE_PICKUP: 'No recogió a la mascota a tiempo'
}

const loadReport = (id) => prisma.report.findUnique({
  where: { id },
  include: {
    reporter: { select: { fullName: true, email: true, isActive: true, isVerified: true } },
    reported: { select: { fullName: true, role: true } },
    booking: { select: { startDate: true, endDate: true, pet: { select: { name: true } } } }
  }
})

// A los administradores: un dueño reportó a un cuidador
// Un dueño llevó un reclamo a PetStay: aviso a los admins (correo + campana)
const notifyAdminsClaimEscalated = (bookingId) => {
  (async () => {
    const [b, admins] = await Promise.all([
      loadBooking(bookingId),
      prisma.user.findMany({ where: { role: 'ADMIN', isActive: true }, select: { id: true, email: true, fullName: true, isVerified: true } })
    ])
    if (!b?.claim) return
    for (const admin of admins) {
      await sendAdminNotice(admin, 'admin.claim', {
        subject: `Reclamo por decidir: ${b.owner.fullName} y ${b.caregiver.fullName}`,
        title: 'Un reclamo llegó a PetStay',
        paragraphs: [
          `Hola ${firstName(admin.fullName)}, ${b.owner.fullName} llevó a PetStay su reclamo sobre la reserva de ${b.pet.name} con ${b.caregiver.fullName} ${dates(b)}: pide ${formatCOP(b.claim.requestedAmount)} de reembolso.`,
          'Revisa la conversación y las fotos de la reserva y decide cómo se reparte el pago.'
        ],
        action: { label: 'Revisar reclamos', url: `${frontendUrl()}/admin/claims` }
      })
    }
  })().catch(err => console.error('[aviso reclamo escalado] no se pudo enviar:', err.message))
}

const notifyAdminsNewReport = (reportId) => {
  (async () => {
    const [report, admins] = await Promise.all([
      loadReport(reportId),
      prisma.user.findMany({ where: { role: 'ADMIN', isActive: true }, select: { id: true, email: true, fullName: true, isVerified: true } })
    ])
    if (!report) return
    for (const admin of admins) {
      await sendAdminNotice(admin, 'admin.report', {
        subject: `Nuevo reporte sobre ${report.reported.fullName}`,
        title: report.reported.role === 'CAREGIVER' ? 'Un dueño reportó a un cuidador' : 'Un cuidador reportó a un dueño',
        paragraphs: [
          `Hola ${firstName(admin.fullName)}, ${report.reporter.fullName} reportó a ${report.reported.fullName} por la reserva de ${report.booking.pet.name} ${dates(report.booking)}.`,
          `Motivo: ${REPORT_REASON_LABEL[report.reason]}.`,
          report.reported.role === 'CAREGIVER'
            ? 'Revisa el reporte para resolverlo, descartarlo o suspender al cuidador.'
            : 'Revisa el reporte para resolverlo, descartarlo o desactivar la cuenta del dueño.'
        ],
        action: { label: 'Revisar reportes', url: `${frontendUrl()}/admin/reports` }
      })
    }
  })().catch(err => console.error('[aviso nuevo reporte] no se pudo enviar:', err.message))
}

// A quien reportó: su reporte se cerró, con la respuesta del equipo
const notifyReportResolved = (reportId) => {
  (async () => {
    const report = await loadReport(reportId)
    const reporter = report?.reporter
    if (!reporter?.isActive) return
    const mail = {
      subject: `Revisamos tu reporte sobre ${report.reported.fullName}`,
      title: 'Revisamos tu reporte',
      paragraphs: [
        `Hola ${firstName(reporter.fullName)}, gracias por avisarnos de lo que pasó en la reserva de ${report.booking.pet.name} ${dates(report.booking)}.`,
        `Respuesta del equipo de PetStay: ${report.resolution}`
      ],
      action: { label: 'Ver mis reservas', url: `${frontendUrl()}/my-bookings` }
    }
    await pushNotification(report.reporterId, 'report.resolved', mail)
    if (reporter.isVerified) await sendEmail({ to: reporter.email, ...mail })
  })().catch(err => console.error('[aviso reporte cerrado] no se pudo enviar:', err.message))
}

// Falta de conducta confirmada (strike.service.js): al sancionado, con cuántas lleva y si se bloqueó la cuenta.
// blocked: null | 'suspended' | 'deactivated'. Se envía aunque la cuenta quede desactivada (para que sepa por qué).
const notifyStrike = (userId, { count, limit, note, blocked }) => {
  (async () => {
    const user = await prisma.user.findUnique({ where: { id: userId }, select: { fullName: true, email: true, isVerified: true } })
    if (!user) return
    const paragraphs = [
      `Hola ${firstName(user.fullName)}, al revisar un reporte sobre una de tus reservas confirmamos una falta a las normas de conducta de PetStay.`,
      `Motivo: ${note}`
    ]
    if (blocked === 'suspended') paragraphs.push(`Con esta ya son ${count} faltas vigentes, así que tu perfil de cuidador quedó suspendido automáticamente: ya no aparece en las búsquedas y se cancelaron tus reservas pendientes y confirmadas. Si crees que es un error, responde a este correo.`)
    else if (blocked === 'deactivated') paragraphs.push(`Con esta ya son ${count} faltas vigentes, así que tu cuenta quedó desactivada automáticamente. Si crees que es un error, responde a este correo.`)
    else paragraphs.push(`Llevas ${count} de ${limit} faltas vigentes. Cada falta caduca a los 12 meses; si llegas a ${limit}, tu cuenta se bloqueará automáticamente.`)
    const mail = {
      subject: blocked ? 'Tu cuenta de PetStay fue bloqueada' : `Recibiste una falta de conducta (${count} de ${limit})`,
      title: blocked ? 'Bloqueamos tu cuenta' : 'Recibiste una falta de conducta',
      paragraphs,
      ...(!blocked && { action: { label: 'Ver mis faltas', url: `${frontendUrl()}/settings?tab=conducta` } })
    }
    await pushNotification(userId, 'conduct.strike', mail)
    if (user.isVerified) await sendEmail({ to: user.email, ...mail })
  })().catch(err => console.error('[aviso falta de conducta] no se pudo enviar:', err.message))
}

// Billetera del cuidador (services/wallet.service.js): cuenta para retiros y resultado de cada retiro.
// El código para confirmar un retiro no pasa por aquí (va solo por correo, nunca a la campana).
const accountLabel = (a) => a.bankName ? `${a.bankName} terminada en ${a.accountLast4}` : `${a.method === 'NEQUI' ? 'Nequi' : 'Daviplata'} terminado en ${a.accountLast4}`
const WALLET_EMAILS = {
  accountAdded: (name, { account }) => ({
    subject: 'Registraste tu cuenta para recibir pagos',
    title: 'Cuenta para retiros registrada',
    paragraphs: [
      `Hola ${name}, tus retiros llegarán a ${accountLabel(account)}, a nombre de ${account.holderName}.`,
      'Si no fuiste tú, cambia tu contraseña de inmediato y escríbenos.'
    ],
    action: { label: 'Ver mis ganancias', url: `${frontendUrl()}/earnings` }
  }),
  accountChanged: (name, { account }) => ({
    subject: 'Se cambió tu cuenta para recibir pagos',
    title: 'Cambiaste tu cuenta para retiros',
    paragraphs: [
      `Hola ${name}, desde ahora tus retiros llegarán a ${accountLabel(account)}.`,
      'Por seguridad, la cuenta nueva podrá recibir retiros en 24 horas. Si no fuiste tú, cambia tu contraseña de inmediato y escríbenos.'
    ],
    action: { label: 'Revisar mi cuenta', url: `${frontendUrl()}/earnings` }
  }),
  payoutPaid: (name, { payout }) => ({
    subject: `Te transferimos ${formatCOP(payout.amount)}`,
    title: '¡Tu retiro fue enviado!',
    paragraphs: [
      `Hola ${name}, enviamos ${formatCOP(payout.amount)} a ${accountLabel(payout)}.`,
      `Referencia: ${payout.gatewayRef}.`
    ],
    action: { label: 'Ver mis ganancias', url: `${frontendUrl()}/earnings` }
  }),
  payoutFailed: (name, { payout }) => ({
    subject: 'No pudimos completar tu retiro',
    title: 'Tu retiro no se completó',
    paragraphs: [
      `Hola ${name}, el banco rechazó la transferencia de ${formatCOP(payout.amount)} a ${accountLabel(payout)}.`,
      'El dinero volvió a tu saldo disponible. Revisa los datos de tu cuenta e inténtalo de nuevo.'
    ],
    action: { label: 'Revisar mi cuenta', url: `${frontendUrl()}/earnings` }
  })
}

// event: accountAdded | accountChanged | payoutPaid | payoutFailed
const notifyWallet = (userId, event, extra) => {
  (async () => {
    const user = await prisma.user.findUnique({ where: { id: userId }, select: { fullName: true, email: true, isActive: true, isVerified: true } })
    if (!user?.isActive) return
    const mail = WALLET_EMAILS[event](firstName(user.fullName), extra)
    await pushNotification(userId, `wallet.${event}`, mail)
    if (user.isVerified) await sendEmail({ to: user.email, ...mail })
  })().catch(err => console.error(`[aviso billetera ${event}] no se pudo enviar:`, err.message))
}

module.exports = { notifyStrike, notifyAdminsClaimEscalated, notifyBooking, notifyCaregiverReview, notifyAdminsNewApplication, notifyAdminsNewReport, notifyReportResolved, notifyWallet }
