const { z } = require('zod')

const MAX_MESSAGE_LENGTH = 1000
const MAX_HISTORY = 20

const chatbotSchema = z.object({
  message: z.string({ error: 'El mensaje es requerido' })
    .trim()
    .min(1, 'El mensaje es requerido')
    .max(MAX_MESSAGE_LENGTH, `El mensaje no puede superar ${MAX_MESSAGE_LENGTH} caracteres`),
  // Turnos anteriores de la conversación (el frontend los guarda; el servidor no persiste nada).
  // Se recortan a los últimos MAX_HISTORY para acotar el costo de cada llamada.
  history: z.array(z.object({
    role: z.enum(['user', 'assistant'], { error: 'Historial de conversación inválido' }),
    content: z.string({ error: 'Historial de conversación inválido' }).trim()
      .min(1, 'Historial de conversación inválido').max(4000, 'Historial de conversación inválido')
  }), { error: 'Historial de conversación inválido' }).max(100, 'Historial de conversación inválido').optional().default([])
    .transform(h => h.slice(-MAX_HISTORY))
})

module.exports = { chatbotSchema, MAX_MESSAGE_LENGTH }
