const prisma = require('../config/db')
const { sendEmail } = require('./email.service')

// Avisos por correo de lo que pasa con las reservas y los perfiles.
// Se llaman después de responder la petición y nunca la hacen fallar: si un correo falla, solo se registra.
const frontendUrl = () => (process.env.FRONTEND_URL || 'http://localhost:5173').replace(/\/$/, '')
const firstName = (fullName = '') => fullName.trim().split(/\s+/)[0]
const formatCOP = (n) => `$${Math.round(n).toLocaleString('es-CO')}`
// Las fechas de reserva son medianoche UTC del día elegido (ver CLAUDE.md)
const formatDay = (date) => new Date(date).toLocaleDateString('es-CO', { day: 'numeric', month: 'long', timeZone: 'UTC' })
const dates = (b) => `del ${formatDay(b.startDate)} al ${formatDay(b.endDate)}`

const loadBooking = (id) => prisma.booking.findUnique({
  where: { id },
  include: {
    pet: { select: { name: true } },
    owner: { select: { fullName: true, email: true, isActive: true, isVerified: true } },
    caregiver: { select: { fullName: true, email: true, isActive: true, isVerified: true } },
    payment: { select: { status: true, amount: true } }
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
  completed: (b) => ({
    to: 'owner',
    subject: `¿Cómo le fue a ${b.pet.name} con ${firstName(b.caregiver.fullName)}?`,
    title: 'El cuidado terminó',
    paragraphs: [
      `${b.caregiver.fullName} marcó como entregado a ${b.pet.name}. ¡Esperamos que todo haya salido bien!`,
      'Tu reseña ayuda a otros dueños a elegir cuidador. Solo toma un minuto.'
    ],
    action: { label: 'Calificar al cuidador', url: `${frontendUrl()}/my-bookings?status=COMPLETED` }
  })
}

const sendBookingEmail = async (event, bookingId, extra = {}) => {
  const booking = await loadBooking(bookingId)
  if (!booking) return
  const { to, ...mail } = BOOKING_EMAILS[event](booking, extra)
  const recipient = booking[to]
  // Sin correo confirmado no se envían avisos (la dirección podría ser de otra persona)
  if (!recipient?.isActive || !recipient.isVerified) return
  await sendEmail({ to: recipient.email, ...mail })
}

// event: created | confirmed | rejected | cancelled | paid | started | completed
const notifyBooking = (event, bookingId, extra) => {
  sendBookingEmail(event, bookingId, extra)
    .catch(err => console.error(`[aviso ${event}] no se pudo enviar:`, err.message))
}

// Resultado de la revisión del perfil de cuidador (panel de administración)
const notifyCaregiverReview = (userId, { approved, reason }) => {
  (async () => {
    const user = await prisma.user.findUnique({ where: { id: userId }, select: { fullName: true, email: true, isActive: true, isVerified: true } })
    if (!user?.isActive || !user.isVerified) return
    await sendEmail(approved
      ? {
          to: user.email,
          subject: '¡Tu perfil de cuidador fue aprobado!',
          title: '¡Ya apareces en AirbnPets! 🎉',
          paragraphs: [
            `Hola ${firstName(user.fullName)}, revisamos tu perfil de cuidador y lo aprobamos.`,
            'Desde ahora apareces en las búsquedas de los dueños de Bogotá y puedes recibir solicitudes.'
          ],
          action: { label: 'Ver mi perfil', url: `${frontendUrl()}/caregiver-profile` }
        }
      : {
          to: user.email,
          subject: 'Tu perfil de cuidador necesita cambios',
          title: 'Tu perfil no fue aprobado todavía',
          paragraphs: [
            `Hola ${firstName(user.fullName)}, revisamos tu perfil de cuidador y necesita algunos cambios.`,
            `Motivo: ${reason}`,
            'Corrígelo y guárdalo: volverá a revisión automáticamente.'
          ],
          action: { label: 'Corregir mi perfil', url: `${frontendUrl()}/caregiver-profile` }
        })
  })().catch(err => console.error('[aviso revisión] no se pudo enviar:', err.message))
}

module.exports = { notifyBooking, notifyCaregiverReview }
