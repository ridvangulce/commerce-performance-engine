const db = require('../config/database');
const { HttpError, isId, parseId, parseLimit } = require('../utils/http');
const { decodeCursor, buildPage } = require('../utils/pagination');

/**
 * Validate the request items and add up the quantities of repeated products.
 */
function mergeItems(items) {
    const quantities = new Map();
    for (const item of items) {
        if (!isId(item?.product_id) || !isId(item?.quantity)) {
            throw new HttpError(400, 'Each item needs a positive integer product_id and quantity.');
        }
        quantities.set(item.product_id, (quantities.get(item.product_id) || 0) + item.quantity);
    }
    return [...quantities].map(([product_id, quantity]) => ({ product_id, quantity }));
}

/**
 * POST /api/checkout
 * Transactional checkout flow:
 *   BEGIN, lock products, validate stock, insert order and items, update stock, COMMIT.
 *   Rolls back on any failure (insufficient stock, DB error).
 *
 * Body:
 *   { user_id: number, items: [{ product_id: number, quantity: number }] }
 */
async function checkout(req, res) {
    const { user_id, items } = req.body;

    if (!isId(user_id) || !Array.isArray(items) || items.length === 0) {
        throw new HttpError(400, 'Request body must include user_id and a non-empty items array.');
    }
    const orderItems = mergeItems(items);

    const client = await db.getClient();
    const startTime = process.hrtime.bigint();

    try {
        await client.query('BEGIN');

        const { rowCount: userExists } = await client.query('SELECT 1 FROM users WHERE id = $1', [user_id]);
        if (!userExists) {
            throw new HttpError(400, `User ${user_id} not found.`);
        }

        // 1. Lock the products. The fixed order keeps two checkouts that share
        //    products from deadlocking.
        const productIds = orderItems.map(i => i.product_id);
        const { rows: products } = await client.query(`
      SELECT id, name, price, stock
      FROM products
      WHERE id = ANY($1::int[])
      ORDER BY id
      FOR UPDATE
    `, [productIds]);

        // 2. Validate stock and add up the total in cents
        const productMap = new Map(products.map(p => [p.id, p]));
        let totalCents = 0;

        for (const item of orderItems) {
            const product = productMap.get(item.product_id);
            if (!product) {
                throw new HttpError(400, `Product ${item.product_id} not found.`);
            }
            if (product.stock < item.quantity) {
                throw new HttpError(409, `Insufficient stock for "${product.name}". Available: ${product.stock}, requested: ${item.quantity}.`);
            }
            totalCents += Math.round(Number(product.price) * 100) * item.quantity;
        }
        const totalAmount = (totalCents / 100).toFixed(2);

        // 3. Insert order
        const { rows: [order] } = await client.query(`
      INSERT INTO orders (user_id, status, total_amount)
      VALUES ($1, 'completed', $2)
      RETURNING id, created_at
    `, [user_id, totalAmount]);

        // 4. Insert order items and update stock
        const quantities = orderItems.map(i => i.quantity);
        const prices = orderItems.map(i => productMap.get(i.product_id).price);

        await client.query(`
      INSERT INTO order_items (order_id, product_id, quantity, unit_price)
      SELECT $1, * FROM unnest($2::int[], $3::int[], $4::numeric[])
    `, [order.id, productIds, quantities, prices]);

        await client.query(`
      UPDATE products p
      SET stock = p.stock - i.quantity
      FROM unnest($1::int[], $2::int[]) AS i(product_id, quantity)
      WHERE p.id = i.product_id
    `, [productIds, quantities]);

        await client.query('COMMIT');

        const endTime = process.hrtime.bigint();
        const durationMs = Number(endTime - startTime) / 1e6;
        req._queryTimes.push(durationMs);

        res.status(201).json({
            data: {
                order_id: order.id,
                user_id,
                total_amount: totalAmount,
                items_count: orderItems.length,
                created_at: order.created_at,
            },
            meta: { transactionTimeMs: Math.round(durationMs * 100) / 100 },
        });

    } catch (err) {
        // Keep the original error even if the connection is already gone.
        await client.query('ROLLBACK').catch(() => {});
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
 *   - cursor  (nextCursor from the previous page)
 */
async function listOrders(req, res) {
    if (req.query.user_id === undefined) {
        throw new HttpError(400, 'Query parameter "user_id" is required.');
    }
    const userId = parseId(req.query.user_id, 'user_id');
    const limit = parseLimit(req.query.limit, 20, 100);
    const cursor = decodeCursor(req.query.cursor, 'orders');

    const conditions = ['o.user_id = $1'];
    const params = [userId];

    if (cursor) {
        params.push(cursor.value, cursor.id);
        conditions.push('(o.created_at, o.id) < ($2::timestamptz, $3::int)');
    }

    params.push(limit + 1);

    const sql = `
    SELECT o.id, o.status, o.total_amount, o.created_at,
           (SELECT COUNT(*) FROM order_items oi WHERE oi.order_id = o.id) AS item_count,
           o.created_at::text AS cursor_value
    FROM orders o
    WHERE ${conditions.join(' AND ')}
    ORDER BY o.created_at DESC, o.id DESC
    LIMIT $${params.length}
  `;

    const result = await db.query(sql, params);
    req._queryTimes.push(result.durationMs);

    res.json({
        ...buildPage(result.rows, limit, 'orders'),
        meta: { queryTimeMs: result.durationMs },
    });
}

module.exports = { checkout, listOrders };
