import api from './api'

export const MAX_CHATBOT_MESSAGE_LENGTH = 1000
const MAX_HISTORY = 20

// history: [{ role: 'user'|'assistant', content }] — el servidor no guarda la conversación
export const askChatbot = (message, history) =>
  api.post('/chatbot', { message, history: history.slice(-MAX_HISTORY) }, { timeout: 30000 })
    .then(r => r.data.message)
