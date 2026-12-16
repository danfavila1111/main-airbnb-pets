// Respuesta de error uniforme para todos los controladores.
// Zod 4 expone los problemas en `error.issues` (no `error.errors`).
const formatZodError = (error) => {
  const fields = {}
  for (const issue of error.issues) {
    const key = issue.path.join('.') || '_'
    if (!fields[key]) fields[key] = issue.message
  }
  return {
    error: error.issues[0]?.message || 'Datos invalidos',
    details: error.issues.map(i => i.message),
    fields
  }
}

const handleError = (res, error, fallbackStatus = 500) => {
  if (error?.name === 'ZodError') {
    return res.status(400).json(formatZodError(error))
  }
  // Errores de Prisma (BD caída, consulta inválida…): nunca son culpa del cliente
  // y su mensaje expone rutas y código del servidor
  if (fallbackStatus >= 500 || error?.name?.startsWith('Prisma')) {
    console.error(error)
    return res.status(500).json({ error: 'Error interno del servidor' })
  }
  // error.fields (opcional): errores por campo, igual que los de Zod
  return res.status(fallbackStatus).json({ error: error.message, ...(error.fields && { fields: error.fields }) })
}

module.exports = { handleError, formatZodError }
