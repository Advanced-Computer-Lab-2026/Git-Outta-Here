// Requirements: 22–27 — course offerings and slots

const express = require('express');
const protect = require('../middleware/authMiddleware');
const authorizeRoles = require('../middleware/roleMiddleware');
const offeringController = require('../controllers/offeringController');

const router = express.Router();

// All offering routes require authentication
router.use(protect);

// Requirement 75: Read endpoints accessible by Administrator, Coordinator, and Advisor
// Needed so Advisors can browse published course offerings and inspect offering slots when building schedules
router.get('/', authorizeRoles(['ADMINISTRATOR', 'COORDINATOR', 'ADVISOR']), offeringController.getOfferings);
router.get('/:id', authorizeRoles(['ADMINISTRATOR', 'COORDINATOR', 'ADVISOR']), offeringController.getOfferingById);
router.get('/:id/slots', authorizeRoles(['ADMINISTRATOR', 'COORDINATOR', 'ADVISOR']), offeringController.getOfferingSlots);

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
