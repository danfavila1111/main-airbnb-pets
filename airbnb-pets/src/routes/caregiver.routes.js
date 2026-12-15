const express = require('express')
const { createProfile, updateProfile, submitProfile, getCaregivers, getCaregiverById } = require('../controllers/caregiver.controller')
const { readDocument, uploadDocument, deleteDocument, serveOwnDocument } = require('../controllers/caregiverDocument.controller')
const { authenticate, authorize } = require('../middlewares/auth.middleware')
const { requireVerifiedEmail } = require('../services/emailVerification.service')
const { uploadPhoto, updateCaption, deletePhoto, reorderPhotos, servePhoto } = require('../controllers/caregiverPhoto.controller')
const { readImage } = require('../utils/image')

const router = express.Router()

router.get('/', getCaregivers)
router.get('/:id', getCaregiverById)
router.post('/profile', authenticate, authorize('CAREGIVER'), requireVerifiedEmail('publicar tu perfil de cuidador'), createProfile)
router.put('/profile', authenticate, authorize('CAREGIVER'), updateProfile)
router.post('/profile/submit', authenticate, authorize('CAREGIVER'), requireVerifiedEmail('enviar tu solicitud de cuidador'), submitProfile)

// Documentos de verificación (privados: solo el cuidador y el administrador)
router.get('/profile/documents/:type', authenticate, authorize('CAREGIVER'), serveOwnDocument)
router.put('/profile/documents/:type', authenticate, authorize('CAREGIVER'), readDocument, uploadDocument)
router.delete('/profile/documents/:type', authenticate, authorize('CAREGIVER'), deleteDocument)

// Galería del espacio del cuidador
router.post('/profile/photos', authenticate, authorize('CAREGIVER'), readImage, uploadPhoto)
router.put('/profile/photos/order', authenticate, authorize('CAREGIVER'), reorderPhotos)
router.patch('/profile/photos/:photoId', authenticate, authorize('CAREGIVER'), updateCaption)
router.delete('/profile/photos/:photoId', authenticate, authorize('CAREGIVER'), deletePhoto)
router.get('/photos/:photoId', servePhoto)

module.exports = router