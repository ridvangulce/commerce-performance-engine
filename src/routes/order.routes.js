const { Router } = require('express');
const { checkout, listOrders } = require('../controllers/order.controller');

const router = Router();

// POST /api/checkout  → transactional checkout
router.post('/checkout', checkout);

// GET /api/orders     → keyset-paginated order history
router.get('/orders', listOrders);

module.exports = router;
