const express = require('express');
const router = express.Router();
const decisionController = require('../controllers/decisionController');
const { authenticate, authorize } = require('../middleware/auth');
const { validateDecision } = require('../middleware/validate');

router.use(authenticate);

router.get('/', authorize('chair'), decisionController.listDecisions);
router.get('/paper/:paperId', authorize('author', 'chair'), decisionController.getDecisionByPaper);
router.post('/', authorize('chair'), validateDecision, decisionController.createDecision);
router.put('/:id', authorize('chair'), validateDecision, decisionController.updateDecision);
router.delete('/:id', authorize('chair'), decisionController.deleteDecision);

module.exports = router;
