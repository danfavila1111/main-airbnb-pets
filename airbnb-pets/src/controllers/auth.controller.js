const { register, login } = require('../services/auth.service')
const { registerSchema, loginSchema } = require('../validations/auth.validation')
const { handleError } = require('../utils/errors')

const registerController = async (req, res) => {
  try {
    const data = registerSchema.parse(req.body)
    const result = await register(data)
    res.status(201).json(result)
  } catch (error) {
    handleError(res, error, 400)
  }
}

const loginController = async (req, res) => {
  try {
    const data = loginSchema.parse(req.body)
    const result = await login(data)
    res.status(200).json(result)
  } catch (error) {
    handleError(res, error, 400)
  }
}

module.exports = {
  registerController,
  loginController
}
