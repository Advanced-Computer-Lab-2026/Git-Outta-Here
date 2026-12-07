const express = require('express');
const router = express.Router();
const foodOrderController = require('../controllers/foodOrderController');
const authMiddleware = require('../middleware/authMiddleware');
const roleMiddleware = require('../middleware/roleMiddleware');

router.use(authMiddleware);

// F-1: Administrator manages campus food outlets & Chef/Cafe assignments
router.post('/outlets', roleMiddleware(['ADMINISTRATOR']), foodOrderController.createOutlet);
router.get('/outlets/all', roleMiddleware(['ADMINISTRATOR']), foodOrderController.getAllOutletsAdmin);
router.patch('/outlets/:id', roleMiddleware(['ADMINISTRATOR']), foodOrderController.updateOutlet);
router.delete('/outlets/:id', roleMiddleware(['ADMINISTRATOR']), foodOrderController.deleteOutlet);


// F-2 & F-3: Chef / Cafe portal outlet session & menu management
router.get('/chef/outlet', roleMiddleware(['CHEF']), foodOrderController.getMyChefOutlet);
router.post('/chef/menu', roleMiddleware(['CHEF']), foodOrderController.addMenuItem);
router.patch('/chef/menu/:itemId', roleMiddleware(['CHEF']), foodOrderController.updateMenuItem);
router.delete('/chef/menu/:itemId', roleMiddleware(['CHEF']), foodOrderController.deleteMenuItem);

// F-6: Chef / Cafe — incoming orders + status transitions
router.get('/chef/orders', roleMiddleware(['CHEF']), foodOrderController.getIncomingOrders);
router.patch('/chef/orders/:id/status', roleMiddleware(['CHEF']), foodOrderController.updateOrderStatus);

// F-4 & F-5: Advisor / Staff browse active outlets, place orders & confirm Stripe Checkout
router.get('/outlets', roleMiddleware(['ADVISOR', 'COORDINATOR', 'ADMINISTRATOR']), foodOrderController.getActiveOutletsAndMenus);
router.get('/outlets/:outletId/menu', roleMiddleware(['ADVISOR', 'COORDINATOR', 'ADMINISTRATOR']), foodOrderController.getOutletMenuById);
router.post('/', roleMiddleware(['ADVISOR', 'COORDINATOR', 'ADMINISTRATOR']), foodOrderController.createOrder);
router.post('/:id/checkout', roleMiddleware(['ADVISOR', 'COORDINATOR', 'ADMINISTRATOR']), foodOrderController.createOrderCheckoutSession);
router.get('/checkout/:sessionId/confirm', roleMiddleware(['ADVISOR', 'COORDINATOR', 'ADMINISTRATOR']), foodOrderController.confirmOrderCheckoutSession);

// F-7 Advisor / Staff — track active order + past history
// router.get('/active',  roleMiddleware(['ADVISOR', 'COORDINATOR', 'ADMINISTRATOR']), foodOrderController.getActiveOrder);
router.get('/history', roleMiddleware(['ADVISOR', 'COORDINATOR', 'ADMINISTRATOR']), foodOrderController.getOrderHistory);
router.get('/:id', roleMiddleware(['ADVISOR', 'COORDINATOR', 'ADMINISTRATOR']), foodOrderController.getOrderById);

// F-5: Advisor / Staff — Cancel a PLACED order
router.post('/:id/cancel', roleMiddleware(['ADVISOR', 'COORDINATOR', 'ADMINISTRATOR']), foodOrderController.cancelOrder);

module.exports = router;