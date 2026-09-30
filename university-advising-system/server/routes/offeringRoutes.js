const express = require('express');
const { protect } = require('../middleware/authMiddleware');
const { authorizeRoles } = require('../middleware/roleMiddleware');
const offeringController = require('../controllers/offeringController');

const router = express.Router();

// Every offering endpoint is Administrator-only.
router.use(protect, authorizeRoles('administrator'));

router.post('/', offeringController.createOffering);
router.get('/', offeringController.getOfferings);
router.get('/:id', offeringController.getOfferingById);

module.exports = router;