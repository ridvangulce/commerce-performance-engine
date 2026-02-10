const { Router } = require('express');
const { listProducts, searchProducts, getProduct } = require('../controllers/product.controller');

const router = Router();

// GET /api/products         → keyset-paginated listing
router.get('/', listProducts);

// GET /api/products/search  → full-text search
router.get('/search', searchProducts);

// GET /api/products/:id     → single product detail
router.get('/:id', getProduct);

module.exports = router;
