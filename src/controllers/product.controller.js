const db = require('../config/database');

/**
 * GET /api/products
 * Keyset-paginated product listing with optional category filter and price sort.
 *
 * Query params:
 *   - limit    (default: 20, max: 100)
 *   - cursor   (product id for keyset pagination)
 *   - category (category_id to filter)
 *   - sort     (price_asc | price_desc | newest — default: newest)
 */
async function listProducts(req, res) {
    const limit = Math.min(parseInt(req.query.limit) || 20, 100);
    const cursor = req.query.cursor ? parseInt(req.query.cursor) : null;
    const categoryId = req.query.category ? parseInt(req.query.category) : null;
    const sort = req.query.sort || 'newest';

    const conditions = ['p.is_active = TRUE', 'p.stock > 0'];
    const params = [];
    let paramIdx = 1;

    // Category filter
    if (categoryId) {
        conditions.push(`p.category_id = $${paramIdx++}`);
        params.push(categoryId);
    }

    // Keyset cursor
    if (cursor) {
        conditions.push(`p.id < $${paramIdx++}`);
        params.push(cursor);
    }

    // Sort clause
    let orderBy;
    switch (sort) {
        case 'price_asc':
            orderBy = 'p.price ASC, p.id DESC';
            break;
        case 'price_desc':
            orderBy = 'p.price DESC, p.id DESC';
            break;
        default:
            orderBy = 'p.id DESC';
    }

    params.push(limit);

    const sql = `
    SELECT p.id, p.name, p.slug, p.price, p.stock, p.category_id,
           c.name AS category_name, p.created_at
    FROM products p
    JOIN categories c ON c.id = p.category_id
    WHERE ${conditions.join(' AND ')}
    ORDER BY ${orderBy}
    LIMIT $${paramIdx}
  `;

    const result = await db.query(sql, params);
    req._queryTimes.push(result.durationMs);

    const nextCursor = result.rows.length === limit
        ? result.rows[result.rows.length - 1].id
        : null;

    res.json({
        data: result.rows,
        pagination: {
            limit,
            nextCursor,
            hasMore: result.rows.length === limit,
        },
        meta: { queryTimeMs: result.durationMs },
    });
}

/**
 * GET /api/products/search
 * Full-text search with ts_rank scoring.
 *
 * Query params:
 *   - q     (search query — required)
 *   - limit (default: 20, max: 100)
 */
async function searchProducts(req, res) {
    const q = req.query.q;
    if (!q || q.trim().length === 0) {
        return res.status(400).json({ error: 'Query parameter "q" is required.' });
    }

    const limit = Math.min(parseInt(req.query.limit) || 20, 100);

    const sql = `
    SELECT p.id, p.name, p.slug, p.price, p.stock,
           c.name AS category_name,
           ts_rank(p.search_vector, plainto_tsquery('english', $1)) AS relevance
    FROM products p
    JOIN categories c ON c.id = p.category_id
    WHERE p.search_vector @@ plainto_tsquery('english', $1)
      AND p.is_active = TRUE
    ORDER BY relevance DESC, p.id DESC
    LIMIT $2
  `;

    const result = await db.query(sql, [q, limit]);
    req._queryTimes.push(result.durationMs);

    res.json({
        data: result.rows,
        meta: {
            query: q,
            resultCount: result.rowCount,
            queryTimeMs: result.durationMs,
        },
    });
}

/**
 * GET /api/products/:id
 * Single product detail.
 */
async function getProduct(req, res) {
    const { id } = req.params;

    const sql = `
    SELECT p.id, p.name, p.slug, p.description, p.price, p.stock,
           p.is_active, p.category_id, c.name AS category_name, p.created_at
    FROM products p
    JOIN categories c ON c.id = p.category_id
    WHERE p.id = $1
  `;

    const result = await db.query(sql, [id]);
    req._queryTimes.push(result.durationMs);

    if (result.rows.length === 0) {
        return res.status(404).json({ error: 'Product not found.' });
    }

    res.json({
        data: result.rows[0],
        meta: { queryTimeMs: result.durationMs },
    });
}

module.exports = { listProducts, searchProducts, getProduct };
