const prisma = require('../config/db')
const availability = require('../services/availability.service')
const { blockSchema } = require('../validations/availability.validation')
const { handleError } = require('../utils/errors')

const ownProfile = async (userId) => {
  const profile = await prisma.caregiverProfile.findUnique({ where: { userId }, select: { id: true, userId: true } })
  if (!profile) throw Object.assign(new Error('Primero crea tu perfil de cuidador'), { status: 404 })
  return profile
}

const listOwnBlocks = async (req, res) => {
  try {
    const profile = await ownProfile(req.user.id)
    res.json(await availability.listBlocks(profile.id))
  } catch (error) {
    handleError(res, error, error.status || 500)
  }
}

const createBlock = async (req, res) => {
  try {
    const data = blockSchema.parse(req.body || {})
    const profile = await ownProfile(req.user.id)
    res.status(201).json(await availability.addBlock(profile, data))
  } catch (error) {
    handleError(res, error, error.status || 500)
  }
}

const deleteBlock = async (req, res) => {
  try {
    const profile = await ownProfile(req.user.id)
    await availability.removeBlock(profile.id, req.params.blockId)
    res.status(204).end()
  } catch (error) {
    handleError(res, error, error.status || 500)
  }
}

module.exports = { listOwnBlocks, createBlock, deleteBlock }
