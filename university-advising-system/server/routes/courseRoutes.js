// Requirements: 18–21, 128 — course catalogue and CSV import

const express = require('express');
const router = express.Router();
const controller = require('../controllers/courseController');
const auth = require('../middleware/authMiddleware');
const multer = require('multer');

// Configure multer for CSV uploads
const upload = multer({ dest: 'uploads/' });

router.post('/import-csv', auth, upload.single('file'), controller.importCSV);

router.get('/', auth, controller.getAll);
router.get('/:id', auth, controller.getById);
router.post('/', auth, controller.create);
router.put('/:id', auth, controller.update);
router.delete('/:id', auth, controller.remove);

module.exports = router;
