const claimService = require('../services/claim.service')
const { openClaimSchema } = require('../validations/claim.validation')
const { notifyBooking } = require('../services/notification.service')
const { emitToParticipants } = require('../socket')
const { handleError } = require('../utils/errors')

// Avisa a los dos por socket (refrescan la reserva y el chat, que se abre o cierra con el reclamo)
const broadcast = (claim) => emitToParticipants(claim, 'booking_updated', { id: claim.bookingId, claim: claim.status })

const openClaim = async (req, res) => {
  try {
    const data = openClaimSchema.parse(req.body || {})
    const claim = await claimService.openClaim(req.user.id, data)
    res.status(201).json(claim)
    broadcast(claim)
    notifyBooking('claimOpened', claim.bookingId)
  } catch (error) {
    handleError(res, error, error.status || 500)
  }
}

const withdrawClaim = async (req, res) => {
  try {
    const claim = await claimService.withdrawClaim(req.user.id, req.params.id)
    res.json(claim)
    broadcast(claim)
    notifyBooking('claimWithdrawn', claim.bookingId)
  } catch (error) {
    handleError(res, error, error.status || 500)
  }
}

const acceptClaim = async (req, res) => {
  try {
    const claim = await claimService.acceptClaim(req.user.id, req.params.id)
    res.json(claim)
    broadcast(claim)
    notifyBooking('claimAccepted', claim.bookingId)
  } catch (error) {
    handleError(res, error, error.status || 500)
  }
}

module.exports = { openClaim, withdrawClaim, acceptClaim }
