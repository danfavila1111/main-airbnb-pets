const avatarService = require('../services/avatar.service')
const { publicUser } = require('../services/auth.service')
const { handleError } = require('../utils/errors')
const { readImage, sendImage } = require('../utils/image')


const uploadAvatar = async (req, res) => {
  try {
    res.json(publicUser(await avatarService.saveAvatar(req.user.id, req.body)))
  } catch (error) {
    handleError(res, error, error.status || 500)
  }
}

const removeAvatar = async (req, res) => {
  try {
    res.json(publicUser(await avatarService.deleteAvatar(req.user.id)))
  } catch (error) {
    handleError(res, error)
  }
}

// Pública: las fotos se ven en perfiles de cuidadores, reseñas, etc.
const serveAvatar = async (req, res) => {
  try {
    const avatar = await avatarService.getAvatar(String(req.params.id))
    if (!avatar) return res.status(404).json({ error: 'Sin foto de perfil' })
    sendImage(res, avatar)
  } catch (error) {
    handleError(res, error)
  }
}

module.exports = { readImage, uploadAvatar, removeAvatar, serveAvatar }
