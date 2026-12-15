const prisma = require('../config/db')

// Disponibilidad del cuidador.
// - El cuidador bloquea rangos de días (tabla caregiver_unavailability; endDate exclusivo, como las
//   reservas: una reserva del 20 al 23 ocupa las noches 20, 21 y 22).
// - No se puede bloquear un día en que ya tiene reservas pendientes, confirmadas o en curso.
// - Al reservar se rechazan fechas que se crucen con un bloqueo (booking.service.js: createBooking).
// - El perfil público trae unavailableDays: los días de los próximos CALENDAR_DAYS bloqueados o con
//   el cupo lleno (maxPets reservas activas), para marcarlos en el calendario del frontend.
const DAY_MS = 24 * 60 * 60 * 1000
const CALENDAR_DAYS = 180
const MAX_BLOCKS = 50
const ACTIVE_STATUSES = ['PENDING', 'CONFIRMED', 'ACTIVE']

const withStatus = (message, status = 400) => Object.assign(new Error(message), { status })
const isoDay = (date) => date.toISOString().slice(0, 10)
const todayUTC = () => {
  const now = new Date()
  return new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate()))
}

// Bloqueos que se cruzan con [startDate, endDate)
const overlapping = (startDate, endDate) => ({ startDate: { lt: endDate }, endDate: { gt: startDate } })

const findBlockConflict = (profileId, startDate, endDate) =>
  prisma.caregiverUnavailability.findFirst({ where: { profileId, ...overlapping(startDate, endDate) } })

// Los bloqueos vigentes del cuidador (los que terminaron se omiten)
const listBlocks = (profileId) => prisma.caregiverUnavailability.findMany({
  where: { profileId, endDate: { gt: todayUTC() } },
  orderBy: { startDate: 'asc' }
})

const addBlock = async (profile, { from, to, note }) => {
  const startDate = from
  const endDate = new Date(to.getTime() + DAY_MS)
  const count = await prisma.caregiverUnavailability.count({ where: { profileId: profile.id, endDate: { gt: todayUTC() } } })
  if (count >= MAX_BLOCKS) throw withStatus(`Puedes tener hasta ${MAX_BLOCKS} bloqueos a la vez`)

  const booking = await prisma.booking.findFirst({
    where: { caregiverId: profile.userId, status: { in: ACTIVE_STATUSES }, ...overlapping(startDate, endDate) },
    include: { pet: { select: { name: true } } },
    orderBy: { startDate: 'asc' }
  })
  if (booking) {
    throw withStatus(`Ya tienes una reserva de ${booking.pet.name} en esas fechas. Si no puedes atenderla, cancélala o recházala primero.`)
  }
  if (await findBlockConflict(profile.id, startDate, endDate)) throw withStatus('Ya bloqueaste algunos de esos días')

  return prisma.caregiverUnavailability.create({ data: { profileId: profile.id, startDate, endDate, note } })
}

const removeBlock = async (profileId, id) => {
  const block = await prisma.caregiverUnavailability.findUnique({ where: { id } })
  if (!block || block.profileId !== profileId) throw withStatus('Bloqueo no encontrado', 404)
  await prisma.caregiverUnavailability.delete({ where: { id } })
}

// Días (YYYY-MM-DD) de los próximos CALENDAR_DAYS en que no se puede reservar con este cuidador
const unavailableDays = async (profile) => {
  const from = todayUTC()
  const to = new Date(from.getTime() + CALENDAR_DAYS * DAY_MS)
  const [blocks, bookings] = await Promise.all([
    prisma.caregiverUnavailability.findMany({ where: { profileId: profile.id, ...overlapping(from, to) } }),
    prisma.booking.findMany({
      where: { caregiverId: profile.userId, status: { in: ACTIVE_STATUSES }, ...overlapping(from, to) },
      select: { startDate: true, endDate: true }
    })
  ])
  const days = new Set()
  const each = (start, end, fn) => {
    for (let t = Math.max(start.getTime(), from.getTime()); t < Math.min(end.getTime(), to.getTime()); t += DAY_MS) fn(isoDay(new Date(t)))
  }
  for (const b of blocks) each(b.startDate, b.endDate, d => days.add(d))
  const load = {}
  for (const b of bookings) each(b.startDate, b.endDate, d => { load[d] = (load[d] || 0) + 1 })
  for (const [d, n] of Object.entries(load)) if (n >= profile.maxPets) days.add(d)
  return [...days].sort()
}

module.exports = { CALENDAR_DAYS, findBlockConflict, listBlocks, addBlock, removeBlock, unavailableDays }
