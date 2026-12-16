const { getChatbotResponse } = require('../services/chatbot.service')
const { chatbotSchema } = require('../validations/chatbot.validation')
const { handleError } = require('../utils/errors')

const chatbotController = async (req, res) => {
  try {
    const { message, history } = chatbotSchema.parse(req.body ?? {})
    const reply = await getChatbotResponse({ message, history, user: req.user })
    res.json({ message: reply })
  } catch (error) {
    // 503 lleva un mensaje pensado para el usuario (handleError ocultaría el de un 5xx)
    if (error.status === 503) return res.status(503).json({ error: error.message })
    handleError(res, error)
  }
}

module.exports = { chatbotController }
