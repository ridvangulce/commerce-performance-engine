const { Router } = require('express');
const { checkout, listOrders } = require('../controllers/order.controller');
const { asyncHandler } = require('../utils/http');

const router = Router();

// POST /api/checkout  → transactional checkout
router.post('/checkout', asyncHandler(checkout));

// GET /api/orders     → keyset-paginated order history
router.get('/orders', asyncHandler(listOrders));

module.exports = router;
