const express = require('express');
const router = express.Router();
const reviewController = require('../controllers/reviewController');
const { authenticate, authorize } = require('../middleware/auth');
const { validateReview } = require('../middleware/validate');

router.use(authenticate);

router.get('/', authorize('reviewer', 'chair'), reviewController.listReviews);
router.get('/paper/:paperId', authorize('chair'), reviewController.getReviewsByPaper);
router.get('/:id', authorize('reviewer', 'chair'), reviewController.getReviewById);
router.post('/', authorize('reviewer'), validateReview, reviewController.createReview);
router.put('/:id', authorize('reviewer'), validateReview, reviewController.updateReview);
router.delete('/:id', authorize('reviewer', 'chair'), reviewController.deleteReview);

module.exports = router;
