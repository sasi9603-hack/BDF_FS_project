const express = require('express');
const router = express.Router();
const { assignment: assignmentController } = require('../controllers');
const { authenticate, authorize } = require('../middleware/auth');

router.use(authenticate);

router.get('/my', authorize('reviewer'), assignmentController.getMyAssignments);
router.get('/', authorize('chair'), assignmentController.listAssignments);
router.post('/', authorize('chair'), assignmentController.createAssignment);
router.delete('/:id', authorize('chair'), assignmentController.deleteAssignment);

module.exports = router;
