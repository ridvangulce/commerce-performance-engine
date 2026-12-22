const { Router } = require('express');
const { listProducts, searchProducts, getProduct } = require('../controllers/product.controller');
const { asyncHandler } = require('../utils/http');

const router = Router();

// GET /api/products         → keyset-paginated listing
router.get('/', asyncHandler(listProducts));

// GET /api/products/search  → full-text search
router.get('/search', asyncHandler(searchProducts));

// GET /api/products/:id     → single product detail
router.get('/:id', asyncHandler(getProduct));

module.exports = router;
