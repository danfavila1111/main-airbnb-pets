const express = require('express')
const { createProfile, updateProfile, getCaregivers, getCaregiverById } = require('../controllers/caregiver.controller')
const { authenticate, authorize } = require('../middlewares/auth.middleware')
const { requireVerifiedEmail } = require('../services/emailVerification.service')
const { uploadPhoto, updateCaption, deletePhoto, reorderPhotos, servePhoto } = require('../controllers/caregiverPhoto.controller')
const { readImage } = require('../utils/image')

const router = express.Router()

router.get('/', getCaregivers)
router.get('/:id', getCaregiverById)
router.post('/profile', authenticate, authorize('CAREGIVER'), requireVerifiedEmail('publicar tu perfil de cuidador'), createProfile)
router.put('/profile', authenticate, authorize('CAREGIVER'), updateProfile)

// Galería del espacio del cuidador
router.post('/profile/photos', authenticate, authorize('CAREGIVER'), readImage, uploadPhoto)
router.put('/profile/photos/order', authenticate, authorize('CAREGIVER'), reorderPhotos)
router.patch('/profile/photos/:photoId', authenticate, authorize('CAREGIVER'), updateCaption)
router.delete('/profile/photos/:photoId', authenticate, authorize('CAREGIVER'), deletePhoto)
router.get('/photos/:photoId', servePhoto)

module.exports = router