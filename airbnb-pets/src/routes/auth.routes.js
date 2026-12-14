const express = require('express')
const { registerController, loginController, refreshController, logoutController } = require('../controllers/auth.controller')

const router = express.Router()

router.post('/register', registerController)
router.post('/login', loginController)
router.post('/refresh', refreshController)
router.post('/logout', logoutController)

module.exports = router