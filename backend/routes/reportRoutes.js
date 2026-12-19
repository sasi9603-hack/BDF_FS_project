const express = require('express');
const router = express.Router();
const { report: reportController } = require('../controllers');
const { authenticate, authorize } = require('../middleware/auth');

router.use(authenticate, authorize('chair'));

router.get('/overview', reportController.getOverview);
router.get('/ranked-csv', reportController.downloadRankedCsv);
router.post('/ranked-csv/from-sample', reportController.generateFromSampleCsv);

module.exports = router;
