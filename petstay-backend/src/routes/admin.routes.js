const express = require('express')
const admin = require('../controllers/admin.controller')
const { authenticate, authorize } = require('../middlewares/auth.middleware')
const { serveDocumentForAdmin } = require('../controllers/caregiverDocument.controller')
const reports = require('../controllers/report.controller')
const claims = require('../controllers/claim.controller')
const strikes = require('../controllers/strike.controller')

const router = express.Router()

// Todo el panel es solo para administradores (las cuentas ADMIN se crean con el seed o con npm run admin:create, no al registrarse)
router.use(authenticate, authorize('ADMIN'))

router.get('/stats', admin.getStats)
router.get('/caregivers', admin.listCaregivers)
router.patch('/caregivers/:id/approve', admin.approveCaregiver)
router.patch('/caregivers/:id/reject', admin.rejectCaregiver)
router.get('/caregivers/:id/documents/:type', serveDocumentForAdmin)
router.get('/caregivers/:id/suspension-impact', admin.getSuspensionImpact)
router.get('/caregivers/:id/history', admin.getCaregiverHistory)
router.patch('/caregivers/:id/suspend', admin.suspendCaregiver)
router.patch('/caregivers/:id/reactivate', admin.reactivateCaregiver)
router.get('/reports', reports.listReports)
router.patch('/reports/:id/resolve', reports.resolveReport)
// Reclamos escalados: el admin ve el chat de la reserva (solo en estos casos) y decide el reparto del pago
router.get('/claims', claims.listClaims)
router.get('/claims/:id', claims.getClaim)
router.get('/claims/:id/photos/:photoId', claims.serveClaimPhoto)
router.patch('/claims/:id/decide', claims.decideClaim)
router.get('/users', admin.listUsers)
router.get('/payouts', admin.listPayouts)
router.patch('/users/:id/status', admin.setUserStatus)
// Faltas de conducta de un usuario; se anulan con motivo
router.get('/users/:id/strikes', strikes.listUserStrikes)
router.patch('/strikes/:id/revoke', strikes.revokeStrike)

module.exports = router
