const favorites = require('../services/favorite.service')
const { handleError } = require('../utils/errors')

const run = (fn) => async (req, res) => {
  try {
    await fn(req, res)
  } catch (error) {
    handleError(res, error, error.status || 500)
  }
}

module.exports = {
  // Solo los ids, para marcar los corazones en la búsqueda
  listIds: run(async (req, res) => res.json(await favorites.listIds(req.user.id))),
  list: run(async (req, res) => res.json(await favorites.list(req.user.id))),
  add: run(async (req, res) => {
    await favorites.add(req.user.id, req.params.profileId)
    res.status(204).end()
  }),
  remove: run(async (req, res) => {
    await favorites.remove(req.user.id, req.params.profileId)
    res.status(204).end()
  })
}
