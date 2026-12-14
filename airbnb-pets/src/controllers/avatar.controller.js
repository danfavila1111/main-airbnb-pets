const express = require('express')
const avatarService = require('../services/avatar.service')
const { publicUser } = require('../services/auth.service')
const { handleError } = require('../utils/errors')

// El cuerpo es la imagen tal cual (Content-Type image/*), sin multipart
const rawImage = express.raw({ type: 'image/*', limit: avatarService.MAX_AVATAR_BYTES })
const readImage = (req, res, next) => rawImage(req, res, (err) => {
  if (err?.type === 'entity.too.large') return res.status(413).json({ error: 'La imagen debe pesar menos de 1 MB' })
  if (err) return res.status(400).json({ error: 'No se pudo leer la imagen' })
  next()
})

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
    res.set({
      'Content-Type': avatar.mimeType,
      'Cache-Control': 'public, max-age=31536000, immutable'
    })
    res.send(avatar.data)
  } catch (error) {
    handleError(res, error)
  }
}

module.exports = { readImage, uploadAvatar, removeAvatar, serveAvatar }
