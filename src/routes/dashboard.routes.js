const { Router } = require('express');
const {
    getSummary,
    getTopProducts,
    getRevenueByCategory,
    getDailyRevenue,
} = require('../controllers/dashboard.controller');
const { asyncHandler } = require('../utils/http');

const router = Router();

// GET /api/dashboard/summary            → totals & averages
router.get('/summary', asyncHandler(getSummary));

// GET /api/dashboard/top-products       → best sellers
router.get('/top-products', asyncHandler(getTopProducts));

// GET /api/dashboard/revenue-by-category → revenue per category
router.get('/revenue-by-category', asyncHandler(getRevenueByCategory));

// GET /api/dashboard/daily-revenue      → day-by-day revenue
router.get('/daily-revenue', asyncHandler(getDailyRevenue));

module.exports = router;
