const express = require('express')
const { createPet, getMyPets, updatePet, deletePet } = require('../controllers/pet.controller')
const { authenticate, authorize } = require('../middlewares/auth.middleware')
const { uploadPetPhoto, removePetPhoto, servePetPhoto } = require('../controllers/petPhoto.controller')
const { readImage } = require('../utils/image')

const router = express.Router()

router.post('/', authenticate, authorize('OWNER'), createPet)
router.get('/', authenticate, authorize('OWNER'), getMyPets)
router.put('/:id', authenticate, authorize('OWNER'), updatePet)
router.delete('/:id', authenticate, authorize('OWNER'), deletePet)
router.put('/:id/photo', authenticate, authorize('OWNER'), readImage, uploadPetPhoto)
router.delete('/:id/photo', authenticate, authorize('OWNER'), removePetPhoto)
router.get('/:id/photo', servePetPhoto)

module.exports = router