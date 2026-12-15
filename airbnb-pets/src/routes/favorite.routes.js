const express = require('express')
const favorites = require('../controllers/favorite.controller')
const { authenticate, authorize } = require('../middlewares/auth.middleware')

// Cuidadores favoritos del dueño (services/favorite.service.js). :profileId = id del perfil de cuidador
const router = express.Router()
router.use(authenticate, authorize('OWNER'))
router.get('/', favorites.list)
router.get('/ids', favorites.listIds)
router.put('/:profileId', favorites.add)
router.delete('/:profileId', favorites.remove)

module.exports = router
