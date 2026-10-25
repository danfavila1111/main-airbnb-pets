const { createReview, getCaregiverReviews } = require('../services/review.service')
const { createReviewSchema } = require('../validations/review.validation')
const { handleError } = require('../utils/errors')

const createReviewController = async (req, res) => {
  try {
    const data = createReviewSchema.parse(req.body)
    const review = await createReview({
      ...data,
      reviewerId: req.user.id
    })
    res.status(201).json(review)
  } catch (error) {
    handleError(res, error, 400)
  }
}

const getCaregiverReviewsController = async (req, res) => {
  try {
    const reviews = await getCaregiverReviews(req.params.caregiverId)
    res.json(reviews)
  } catch (error) {
    handleError(res, error)
  }
}

module.exports = {
  createReviewController,
  getCaregiverReviewsController
}
