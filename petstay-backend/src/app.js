const express = require('express')
const helmet = require('helmet')
const cors = require('cors')
const rateLimit = require('express-rate-limit')
const cookieParser = require('cookie-parser')

const authRoutes = require('./routes/auth.routes')
const userRoutes = require('./routes/user.routes')
const petRoutes = require('./routes/pet.routes')
const caregiverRoutes = require('./routes/caregiver.routes')
const bookingRoutes = require('./routes/booking.routes')
const reviewRoutes = require('./routes/review.routes')
const messageRoutes = require('./routes/message.routes')
const chatbotRoutes = require('./routes/chatbot.routes')
const adminRoutes = require('./routes/admin.routes')
const reportRoutes = require('./routes/report.routes')
const claimRoutes = require('./routes/claim.routes')
const favoriteRoutes = require('./routes/favorite.routes')
const notificationRoutes = require('./routes/notification.routes')
const walletRoutes = require('./routes/wallet.routes')
const devRoutes = require('./routes/dev.routes')
const statsRoutes = require('./routes/stats.routes')

// La aplicación Express sin arrancar el servidor: la usan src/index.js (que carga .env) y las pruebas (test/)
const app = express()
// En las pruebas automáticas (NODE_ENV=test) no se limitan las peticiones
const skipInTests = () => process.env.NODE_ENV === 'test'

// Seguridad
app.use(helmet())
app.use(cors({
  origin: ['http://localhost:5173', 'http://localhost:3000'],
  credentials: true
}))

// Rate limiting. Las imágenes (avatares, fotos de mascotas y de la galería) no cuentan: una página
// de búsqueda carga decenas, y el límite es por IP (una casa u oficina comparte la suya).
const IMAGE_GET = /^\/api\/(users\/[^/]+\/avatar|pets\/[^/]+\/photo|caregivers\/photos\/[^/]+)$/
const limiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: 1500,
  skip: (req) => skipInTests() || (req.method === 'GET' && IMAGE_GET.test(req.path)),
  message: { error: 'Demasiadas peticiones, intenta en 15 minutos' }
})
app.use(limiter)

// Límite estricto para login/registro (fuerza bruta)
const authLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: 20,
  skipSuccessfulRequests: true,
  skip: skipInTests,
  message: { error: 'Demasiados intentos fallidos, intenta de nuevo en 15 minutos' }
})

// Cada consulta al chatbot llama a Groq (cuota limitada)
const chatbotLimiter = rateLimit({
  windowMs: 60 * 1000,
  max: 15,
  skip: skipInTests,
  message: { error: 'Estás enviando mensajes muy rápido al asistente; espera un momento' }
})

app.use(express.json({ limit: '100kb' }))
app.use(cookieParser())

// Rutas
app.get('/health', (req, res) => {
  res.json({ status: 'ok', project: 'PetStay Colombia' })
})
app.use('/api/auth', authLimiter, authRoutes)
app.use('/api/users', userRoutes)
app.use('/api/pets', petRoutes)
app.use('/api/caregivers', caregiverRoutes)
app.use('/api/bookings', bookingRoutes)
app.use('/api/reviews', reviewRoutes)
app.use('/api/messages', messageRoutes)
app.use('/api/chatbot', chatbotLimiter, chatbotRoutes)
app.use('/api/stats', statsRoutes)
app.use('/api/admin', adminRoutes)
app.use('/api/reports', reportRoutes)
app.use('/api/claims', claimRoutes)
app.use('/api/favorites', favoriteRoutes)
app.use('/api/notifications', notificationRoutes)
app.use('/api/wallet', walletRoutes)
// Buzón de correos de desarrollo (nunca en producción). Con SMTP real sigue recibiendo los de las cuentas @prueba.com
if (process.env.NODE_ENV !== 'production') {
  app.use('/api/dev', devRoutes)
}

module.exports = app
