const express = require('express')
const { listOutbox, clearOutbox } = require('../services/email.service')
const { handleError } = require('../utils/errors')

// Solo se monta en desarrollo y sin SMTP (ver index.js): permite leer los correos
// "enviados" desde el frontend en /dev/correos
const router = express.Router()

router.get('/emails', async (req, res) => {
  try {
    res.json(await listOutbox())
  } catch (error) {
    handleError(res, error)
  }
})

router.delete('/emails', async (req, res) => {
  try {
    await clearOutbox()
    res.status(204).end()
  } catch (error) {
    handleError(res, error)
  }
})

module.exports = router
