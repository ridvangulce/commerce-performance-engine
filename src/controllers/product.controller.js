const db = require('../config/database');
const { HttpError, parseId, parseLimit } = require('../utils/http');
const { decodeCursor, buildPage } = require('../utils/pagination');

// Every sort ends with the id in the same direction, so the row comparison in
// the WHERE clause matches the ORDER BY and one index can serve both.
const SORTS = {
    newest: { column: 'p.created_at', type: 'timestamptz', direction: 'DESC', operator: '<' },
    price_asc: { column: 'p.price', type: 'numeric', direction: 'ASC', operator: '>' },
    price_desc: { column: 'p.price', type: 'numeric', direction: 'DESC', operator: '<' },
};

/**
 * GET /api/products
 * Keyset-paginated product listing with optional category filter and price sort.
 *
 * Query params:
 *   - limit    (default: 20, max: 100)
 *   - cursor   (nextCursor from the previous page)
 *   - category (category_id to filter)
 *   - sort     (price_asc | price_desc | newest, default: newest)
 */
async function listProducts(req, res) {
    const limit = parseLimit(req.query.limit, 20, 100);
    const sort = req.query.sort || 'newest';
    if (!Object.hasOwn(SORTS, sort)) {
        throw new HttpError(400, `"sort" must be one of: ${Object.keys(SORTS).join(', ')}.`);
    }
    const { column, type, direction, operator } = SORTS[sort];
    const cursor = decodeCursor(req.query.cursor, sort);

    const conditions = ['p.is_active = TRUE', 'p.stock > 0'];
    const params = [];

    if (req.query.category !== undefined) {
        params.push(parseId(req.query.category, 'category'));
        conditions.push(`p.category_id = $${params.length}`);
    }

    if (cursor) {
        params.push(cursor.value, cursor.id);
        conditions.push(`(${column}, p.id) ${operator} ($${params.length - 1}::${type}, $${params.length}::int)`);
    }

    params.push(limit + 1);

    // The cursor value is read as text because a JS Date would drop the microseconds.
    const sql = `
    SELECT p.id, p.name, p.slug, p.price, p.stock, p.category_id,
           c.name AS category_name, p.created_at, ${column}::text AS cursor_value
    FROM products p
    JOIN categories c ON c.id = p.category_id
    WHERE ${conditions.join(' AND ')}
    ORDER BY ${column} ${direction}, p.id ${direction}
    LIMIT $${params.length}
  `;

    const result = await db.query(sql, params);
    req._queryTimes.push(result.durationMs);

    res.json({
        ...buildPage(result.rows, limit, sort),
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
    if (typeof q !== 'string' || q.trim().length === 0) {
        return res.status(400).json({ error: 'Query parameter "q" is required.' });
    }

    const limit = parseLimit(req.query.limit, 20, 100);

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
    const id = parseId(req.params.id, 'id');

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
