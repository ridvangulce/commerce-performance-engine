const { Router } = require('express');
const {
    getSummary,
    getTopProducts,
    getRevenueByCategory,
    getDailyRevenue,
} = require('../controllers/dashboard.controller');

const router = Router();

// GET /api/dashboard/summary            → totals & averages
router.get('/summary', getSummary);

// GET /api/dashboard/top-products       → best sellers
router.get('/top-products', getTopProducts);

// GET /api/dashboard/revenue-by-category → revenue per category
router.get('/revenue-by-category', getRevenueByCategory);

// GET /api/dashboard/daily-revenue      → day-by-day revenue
router.get('/daily-revenue', getDailyRevenue);

module.exports = router;
