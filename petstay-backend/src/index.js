const dotenv = require('dotenv')
dotenv.config()

const { createServer } = require('http')
const app = require('./app')
const { setupSocket } = require('./socket')
const { scheduleDocumentPurge } = require('./services/documentRetention.service')
const { schedulePayoutProcessing } = require('./services/wallet.service')
const { scheduleAutoComplete } = require('./services/bookingAutoComplete.service')

const httpServer = createServer(app)
// Chat en tiempo real (ver src/socket.js)
setupSocket(httpServer)

const PORT = process.env.PORT || 3000

httpServer.listen(PORT, () => {
  console.log(`Servidor corriendo en http://localhost:${PORT}`)
  // Borra los documentos de verificación cuyo plazo de retención venció
  scheduleDocumentPurge()
  // Termina los retiros que quedaron en proceso (la transferencia simulada tarda unos segundos)
  schedulePayoutProcessing()
  // Finaliza las reservas en curso que el cuidador olvidó cerrar
  scheduleAutoComplete()
})