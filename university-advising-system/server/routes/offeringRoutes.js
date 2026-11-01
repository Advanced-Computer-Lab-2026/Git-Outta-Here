const express = require('express');
const protect = require('../middleware/authMiddleware');
const authorizeRoles = require('../middleware/roleMiddleware');
const offeringController = require('../controllers/offeringController');

const router = express.Router();

// Every offering endpoint is Administrator-only.
router.use('/', protect, authorizeRoles(['ADMINISTRATOR']));

router.post('/duplicate', offeringController.duplicateOfferings);

router.post('/', offeringController.createOffering);

router.get('/', offeringController.getOfferings);
router.get('/:id', offeringController.getOfferingById);
router.get('/:id/slots', offeringController.getOfferingSlots);

router.post('/:id/slots', offeringController.createSlot);

router.delete('/:id', offeringController.deleteOffering);
router.delete('/:id/slots/:slotId', offeringController.deleteSlot);
router.patch('/:id/publish', offeringController.togglePublicationStatus);
router.patch('/:id/publication', offeringController.togglePublicationStatus);
router.put('/:id', offeringController.updateOffering);
router.put('/:id/slots/:slotId', offeringController.updateSlot);

module.exports = router;