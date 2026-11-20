// Requirements: 18–21, 128 — course catalogue and CSV import

const express = require('express');
const router = express.Router();
const controller = require('../controllers/courseController');
const auth = require('../middleware/authMiddleware');
const role = require('../middleware/roleMiddleware');
const multer = require('multer');

// Configure multer for CSV uploads
const upload = multer({ dest: 'uploads/' });

router.post('/import-csv', auth, role(['ADMINISTRATOR']), upload.single('file'), controller.importCSV);

router.get('/', auth, controller.getAll);
router.get('/:id', auth, controller.getById);
router.post('/', auth, role(['ADMINISTRATOR']), controller.create);
router.put('/:id', auth, role(['ADMINISTRATOR']), controller.update);
router.delete('/:id', auth, role(['ADMINISTRATOR']), controller.remove);

module.exports = router;
