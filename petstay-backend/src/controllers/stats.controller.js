const prisma = require('../config/db')

const getStats = async (req, res) => {
  try {
    const totalCaregivers = await prisma.caregiverProfile.count({
      where: { isApproved: true }
    })

    const totalPets = await prisma.pet.count({
      where: { isActive: true }
    })

    const totalBookings = await prisma.booking.count({
      where: { status: 'COMPLETED' }
    })

    const ratings = await prisma.review.aggregate({
      _avg: { rating: true }
    })

    res.json({
      totalCaregivers,
      totalPets,
      totalBookings,
      avgRating: ratings._avg.rating ? ratings._avg.rating.toFixed(1) : null
    })
  } catch (error) {
    res.status(500).json({ error: 'Error interno del servidor' })
  }
}

module.exports = { getStats }