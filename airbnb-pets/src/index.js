const express = require('express')
const helmet = require('helmet')
const cors = require('cors')
const rateLimit = require('express-rate-limit')
const cookieParser = require('cookie-parser')
const dotenv = require('dotenv')
const { createServer } = require('http')
const { setupSocket } = require('./socket')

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
const { scheduleDocumentPurge } = require('./services/documentRetention.service')
const devRoutes = require('./routes/dev.routes')
const statsRoutes = require('./routes/stats.routes')

dotenv.config()

const app = express()
const httpServer = createServer(app)
// Chat en tiempo real (ver src/socket.js)
setupSocket(httpServer)

const PORT = process.env.PORT || 3000

// Seguridad
app.use(helmet())
app.use(cors({
  origin: ['http://localhost:5173', 'http://localhost:3000'],
  credentials: true
}))

// Rate limiting
const limiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: 500,
  message: { error: 'Demasiadas peticiones, intenta en 15 minutos' }
})
app.use(limiter)

// Límite estricto para login/registro (fuerza bruta)
const authLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: 20,
  skipSuccessfulRequests: true,
  message: { error: 'Demasiados intentos fallidos, intenta de nuevo en 15 minutos' }
})

// Cada consulta al chatbot llama a Groq (cuota limitada)
const chatbotLimiter = rateLimit({
  windowMs: 60 * 1000,
  max: 15,
  message: { error: 'Estás enviando mensajes muy rápido al asistente; espera un momento' }
})

app.use(express.json({ limit: '100kb' }))
app.use(cookieParser())

// Rutas
app.get('/health', (req, res) => {
  res.json({ status: 'ok', project: 'AirBnb Pets Colombia' })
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
// Buzón de correos de desarrollo (nunca en producción). Con SMTP real sigue recibiendo los de las cuentas @prueba.com
if (process.env.NODE_ENV !== 'production') {
  app.use('/api/dev', devRoutes)
}

httpServer.listen(PORT, () => {
  console.log(`Servidor corriendo en http://localhost:${PORT}`)
  // Borra los documentos de verificación cuyo plazo de retención venció
  scheduleDocumentPurge()
})