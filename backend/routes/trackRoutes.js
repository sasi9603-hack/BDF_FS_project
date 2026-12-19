const express = require('express');
const router = express.Router();
const { track: trackController } = require('../controllers');
const { authenticate, authorize } = require('../middleware/auth');
const { validateTrack } = require('../middleware/validate');

router.get('/', trackController.listTracks);
router.get('/:id', trackController.getTrackById);
router.post('/', authenticate, authorize('chair'), validateTrack, trackController.createTrack);
router.put('/:id', authenticate, authorize('chair'), validateTrack, trackController.updateTrack);
router.delete('/:id', authenticate, authorize('chair'), trackController.deleteTrack);

module.exports = router;
