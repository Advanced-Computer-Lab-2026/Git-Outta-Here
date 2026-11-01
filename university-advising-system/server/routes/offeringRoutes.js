const express = require('express');
const protect = require('../middleware/authMiddleware');
const authorizeRoles = require('../middleware/roleMiddleware');
const offeringController = require('../controllers/offeringController');

const router = express.Router();

// All offering routes require authentication
router.use(protect);

// Read endpoints: accessible by Administrator and Coordinator
router.get('/', authorizeRoles(['ADMINISTRATOR', 'COORDINATOR']), offeringController.getOfferings);
router.get('/:id', authorizeRoles(['ADMINISTRATOR', 'COORDINATOR']), offeringController.getOfferingById);
router.get('/:id/slots', authorizeRoles(['ADMINISTRATOR', 'COORDINATOR']), offeringController.getOfferingSlots);

// Modification endpoints: Administrator only
router.post('/duplicate', authorizeRoles(['ADMINISTRATOR']), offeringController.duplicateOfferings);
router.post('/', authorizeRoles(['ADMINISTRATOR']), offeringController.createOffering);
router.post('/:id/slots', authorizeRoles(['ADMINISTRATOR']), offeringController.createSlot);
router.delete('/:id', authorizeRoles(['ADMINISTRATOR']), offeringController.deleteOffering);
router.delete('/:id/slots/:slotId', authorizeRoles(['ADMINISTRATOR']), offeringController.deleteSlot);
router.patch('/:id/publish', authorizeRoles(['ADMINISTRATOR']), offeringController.togglePublicationStatus);
router.patch('/:id/publication', authorizeRoles(['ADMINISTRATOR']), offeringController.togglePublicationStatus);
router.put('/:id', authorizeRoles(['ADMINISTRATOR']), offeringController.updateOffering);
router.put('/:id/slots/:slotId', authorizeRoles(['ADMINISTRATOR']), offeringController.updateSlot);

module.exports = router;
