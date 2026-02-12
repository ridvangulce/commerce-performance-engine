const db = require('../config/database');

/**
 * POST /api/checkout
 * Transactional checkout flow:
 *   BEGIN → validate stock → insert order → insert items → update stock → COMMIT
 *   Rolls back on any failure (insufficient stock, DB error).
 *
 * Body:
 *   { user_id: number, items: [{ product_id: number, quantity: number }] }
 */
async function checkout(req, res) {
    const { user_id, items } = req.body;

    if (!user_id || !items || !Array.isArray(items) || items.length === 0) {
        return res.status(400).json({
            error: 'Request body must include user_id and a non-empty items array.',
        });
    }

    const client = await db.getClient();
    const startTime = process.hrtime.bigint();

    try {
        await client.query('BEGIN');

        // 1. Lock and validate stock for all products (SELECT ... FOR UPDATE)
        const productIds = items.map(i => i.product_id);
        const lockSQL = `
      SELECT id, name, price, stock
      FROM products
      WHERE id = ANY($1)
      FOR UPDATE
    `;
        const { rows: products } = await client.query(lockSQL, [productIds]);

        const productMap = new Map(products.map(p => [p.id, p]));
        let totalAmount = 0;

        for (const item of items) {
            const product = productMap.get(item.product_id);
            if (!product) {
                await client.query('ROLLBACK');
                return res.status(400).json({
                    error: `Product ${item.product_id} not found.`,
                });
            }
            if (product.stock < item.quantity) {
                await client.query('ROLLBACK');
                return res.status(409).json({
                    error: `Insufficient stock for "${product.name}". Available: ${product.stock}, requested: ${item.quantity}.`,
                });
            }
            totalAmount += parseFloat(product.price) * item.quantity;
        }

        // 2. Insert order
        const orderSQL = `
      INSERT INTO orders (user_id, status, total_amount)
      VALUES ($1, 'completed', $2)
      RETURNING id, created_at
    `;
        const { rows: [order] } = await client.query(orderSQL, [user_id, totalAmount.toFixed(2)]);

        // 3. Insert order items
        const itemValues = items.map(item => {
            const product = productMap.get(item.product_id);
            return `(${order.id}, ${item.product_id}, ${item.quantity}, ${product.price})`;
        }).join(', ');

        await client.query(`
      INSERT INTO order_items (order_id, product_id, quantity, unit_price)
      VALUES ${itemValues}
    `);

        // 4. Update stock
        for (const item of items) {
            await client.query(
                'UPDATE products SET stock = stock - $1 WHERE id = $2',
                [item.quantity, item.product_id]
            );
        }

        await client.query('COMMIT');

        const endTime = process.hrtime.bigint();
        const durationMs = Number(endTime - startTime) / 1e6;
        req._queryTimes.push(durationMs);

        res.status(201).json({
            data: {
                order_id: order.id,
                user_id,
                total_amount: totalAmount.toFixed(2),
                items_count: items.length,
                created_at: order.created_at,
            },
            meta: { transactionTimeMs: Math.round(durationMs * 100) / 100 },
        });

    } catch (err) {
        await client.query('ROLLBACK');
        throw err;
    } finally {
        client.release();
    }
}

/**
 * GET /api/orders
 * Keyset-paginated order history for a user.
 *
 * Query params:
 *   - user_id (required)
 *   - limit   (default: 20, max: 100)
 *   - cursor  (order id for keyset pagination)
 */
async function listOrders(req, res) {
    const userId = parseInt(req.query.user_id);
    if (!userId) {
        return res.status(400).json({ error: 'Query parameter "user_id" is required.' });
    }

    const limit = Math.min(parseInt(req.query.limit) || 20, 100);
    const cursor = req.query.cursor ? parseInt(req.query.cursor) : null;

    const conditions = ['o.user_id = $1'];
    const params = [userId];
    let paramIdx = 2;

    if (cursor) {
        conditions.push(`o.id < $${paramIdx++}`);
        params.push(cursor);
    }

    params.push(limit);

    const sql = `
    SELECT o.id, o.status, o.total_amount, o.created_at,
           (SELECT COUNT(*) FROM order_items oi WHERE oi.order_id = o.id) AS item_count
    FROM orders o
    WHERE ${conditions.join(' AND ')}
    ORDER BY o.id DESC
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

module.exports = { checkout, listOrders };
