const claimService = require('../services/claim.service')
const { openClaimSchema, decideClaimSchema } = require('../validations/claim.validation')
const { notifyBooking, notifyAdminsClaimEscalated } = require('../services/notification.service')
const { emitToParticipants, emitToAdmins } = require('../socket')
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

const escalateClaim = async (req, res) => {
  try {
    const claim = await claimService.escalateClaim(req.user.id, req.params.id)
    res.json(claim)
    broadcast(claim)
    emitToAdmins('claim_escalated', { id: claim.id })
    notifyBooking('claimEscalated', claim.bookingId)
    notifyAdminsClaimEscalated(claim.bookingId)
  } catch (error) {
    handleError(res, error, error.status || 500)
  }
}

// ---- Panel de administración (rutas en admin.routes.js) ----
const listClaims = async (req, res) => {
  try {
    res.json(await claimService.listClaims({ status: req.query.status }))
  } catch (error) {
    handleError(res, error)
  }
}

const getClaim = async (req, res) => {
  try {
    res.json(await claimService.getClaimForAdmin(req.params.id))
  } catch (error) {
    handleError(res, error, error.status || 500)
  }
}

const serveClaimPhoto = async (req, res) => {
  try {
    const photo = await claimService.getClaimPhotoForAdmin(req.params.id, req.params.photoId)
    res.set({ 'Content-Type': photo.mimeType, 'Cache-Control': 'private, no-store' })
    res.send(Buffer.from(photo.data))
  } catch (error) {
    handleError(res, error, error.status || 500)
  }
}

const decideClaim = async (req, res) => {
  try {
    const data = decideClaimSchema.parse(req.body || {})
    const claim = await claimService.decideClaim(req.user.id, req.params.id, data)
    res.json(claim)
    broadcast(claim)
    notifyBooking('claimDecidedOwner', claim.bookingId)
    notifyBooking('claimDecidedCaregiver', claim.bookingId)
  } catch (error) {
    handleError(res, error, error.status || 400)
  }
}

module.exports = { openClaim, withdrawClaim, acceptClaim, escalateClaim, listClaims, getClaim, serveClaimPhoto, decideClaim }
