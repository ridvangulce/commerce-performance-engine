const db = require('../config/database');
const { parseId, parseLimit } = require('../utils/http');

/**
 * GET /api/dashboard/summary
 * Total revenue, total orders, average order value.
 */
async function getSummary(req, res) {
    const sql = `
    SELECT
      COUNT(*)::INTEGER                           AS total_orders,
      COALESCE(SUM(total_amount), 0)::NUMERIC     AS total_revenue,
      COALESCE(AVG(total_amount), 0)::NUMERIC     AS avg_order_value,
      COUNT(*) FILTER (WHERE status = 'completed')::INTEGER AS completed_orders,
      COUNT(*) FILTER (WHERE status = 'pending')::INTEGER   AS pending_orders,
      COUNT(*) FILTER (WHERE status = 'cancelled')::INTEGER AS cancelled_orders
    FROM orders
  `;

    const result = await db.query(sql);
    req._queryTimes.push(result.durationMs);

    const row = result.rows[0];
    res.json({
        data: {
            total_orders: row.total_orders,
            total_revenue: parseFloat(row.total_revenue).toFixed(2),
            avg_order_value: parseFloat(row.avg_order_value).toFixed(2),
            completed_orders: row.completed_orders,
            pending_orders: row.pending_orders,
            cancelled_orders: row.cancelled_orders,
        },
        meta: { queryTimeMs: result.durationMs },
    });
}

/**
 * GET /api/dashboard/top-products
 * Top 10 best-selling products by quantity.
 */
async function getTopProducts(req, res) {
    const limit = parseLimit(req.query.limit, 10, 50);

    const sql = `
    SELECT
      p.id,
      p.name,
      p.price,
      SUM(oi.quantity)::INTEGER   AS total_sold,
      SUM(oi.quantity * oi.unit_price)::NUMERIC AS total_revenue
    FROM order_items oi
    JOIN products p ON p.id = oi.product_id
    GROUP BY p.id, p.name, p.price
    ORDER BY total_sold DESC
    LIMIT $1
  `;

    const result = await db.query(sql, [limit]);
    req._queryTimes.push(result.durationMs);

    res.json({
        data: result.rows.map(r => ({
            ...r,
            total_revenue: parseFloat(r.total_revenue).toFixed(2),
        })),
        meta: { queryTimeMs: result.durationMs },
    });
}

/**
 * GET /api/dashboard/revenue-by-category
 * Revenue grouped by category.
 */
async function getRevenueByCategory(req, res) {
    const sql = `
    SELECT
      c.id          AS category_id,
      c.name        AS category_name,
      COUNT(DISTINCT oi.order_id)::INTEGER AS order_count,
      SUM(oi.quantity)::INTEGER            AS items_sold,
      SUM(oi.quantity * oi.unit_price)::NUMERIC AS total_revenue
    FROM order_items oi
    JOIN products p ON p.id = oi.product_id
    JOIN categories c ON c.id = p.category_id
    GROUP BY c.id, c.name
    ORDER BY total_revenue DESC
  `;

    const result = await db.query(sql);
    req._queryTimes.push(result.durationMs);

    res.json({
        data: result.rows.map(r => ({
            ...r,
            total_revenue: parseFloat(r.total_revenue).toFixed(2),
        })),
        meta: { queryTimeMs: result.durationMs },
    });
}

/**
 * GET /api/dashboard/daily-revenue
 * Daily revenue over the last 30 days.
 */
async function getDailyRevenue(req, res) {
    const days = req.query.days === undefined ? 30 : Math.min(parseId(req.query.days, 'days'), 365);

    const sql = `
    SELECT
      DATE(created_at) AS date,
      COUNT(*)::INTEGER AS order_count,
      SUM(total_amount)::NUMERIC AS revenue
    FROM orders
    WHERE created_at >= NOW() - INTERVAL '1 day' * $1
      AND status = 'completed'
    GROUP BY DATE(created_at)
    ORDER BY date DESC
  `;

    const result = await db.query(sql, [days]);
    req._queryTimes.push(result.durationMs);

    res.json({
        data: result.rows.map(r => ({
            ...r,
            revenue: parseFloat(r.revenue).toFixed(2),
        })),
        meta: {
            days,
            queryTimeMs: result.durationMs,
        },
    });
}

module.exports = { getSummary, getTopProducts, getRevenueByCategory, getDailyRevenue };
