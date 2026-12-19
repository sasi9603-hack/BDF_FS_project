const express = require('express');
const router = express.Router();
const paperController = require('../controllers/paperController');
const { authenticate, authorize } = require('../middleware/auth');
const { uploadPdf } = require('../middleware/upload');

router.use(authenticate);

router.get('/', authorize('author', 'reviewer', 'chair'), paperController.listPapers);
router.get('/:id', authorize('author', 'reviewer', 'chair'), paperController.getPaperById);
router.get('/:id/pdf', authorize('author', 'reviewer', 'chair'), paperController.downloadPaperPdf);
router.post('/', authorize('author'), uploadPdf.single('pdf'), paperController.submitPaper);
router.put('/:id', authorize('author', 'chair'), uploadPdf.single('pdf'), paperController.updatePaper);
router.delete('/:id', authorize('author', 'chair'), paperController.deletePaper);

module.exports = router;
