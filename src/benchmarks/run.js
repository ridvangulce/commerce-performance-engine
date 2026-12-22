/**
 * Benchmark Runner
 * Runs EXPLAIN ANALYZE on all key queries and outputs a comparison table.
 * Each query runs once to warm the cache, then the median of 5 runs is reported.
 *
 * Usage: npm run benchmark
 */
require('dotenv').config();
const { pool } = require('../config/database');
const { runBenchmark, printResults } = require('../utils/benchmark');
const fs = require('fs');
const path = require('path');

// Depth of the "deep page" queries: how many products come before the page.
const DEPTH = 50000;

const LISTING = `
      SELECT p.id, p.name, p.slug, p.price, p.stock, p.category_id,
             c.name AS category_name, p.created_at
      FROM products p
      JOIN categories c ON c.id = p.category_id
      WHERE p.is_active = TRUE AND p.stock > 0`;

// The same page, read with OFFSET and with a cursor. The cursor is the row just before it.
const deepPageQueries = (cursor) => [
    {
        name: `Newest: OFFSET ${DEPTH}`,
        sql: `${LISTING} ORDER BY p.created_at DESC, p.id DESC LIMIT 20 OFFSET ${DEPTH}`,
        params: [],
    },
    {
        name: 'Newest: keyset, same page',
        sql: `${LISTING} AND (p.created_at, p.id) < ($1::timestamptz, $2::int)
              ORDER BY p.created_at DESC, p.id DESC LIMIT 20`,
        params: [cursor.newest.value, cursor.newest.id],
    },
    {
        name: `Price: OFFSET ${DEPTH}`,
        sql: `${LISTING} ORDER BY p.price ASC, p.id ASC LIMIT 20 OFFSET ${DEPTH}`,
        params: [],
    },
    {
        name: 'Price: keyset, same page',
        sql: `${LISTING} AND (p.price, p.id) > ($1::numeric, $2::int)
              ORDER BY p.price ASC, p.id ASC LIMIT 20`,
        params: [cursor.price.value, cursor.price.id],
    },
];

async function findCursors() {
    const rowBefore = async (column, direction) => {
        const { rows } = await pool.query(`
          SELECT ${column}::text AS value, id FROM products
          WHERE is_active = TRUE AND stock > 0
          ORDER BY ${column} ${direction}, id ${direction}
          LIMIT 1 OFFSET ${DEPTH - 1}`);
        if (!rows[0]) throw new Error('Not enough products. Run npm run db:seed first.');
        return rows[0];
    };
    return { newest: await rowBefore('created_at', 'DESC'), price: await rowBefore('price', 'ASC') };
}

const QUERIES = [
    {
        name: 'Products: First Page',
        sql: `${LISTING} ORDER BY p.created_at DESC, p.id DESC LIMIT 20`,
        params: [],
    },
    {
        name: 'Products: Category by Price',
        sql: `${LISTING} AND p.category_id = $1 ORDER BY p.price ASC, p.id ASC LIMIT 20`,
        params: [5],
    },
    {
        name: 'Search: narrow (wireless mouse)',
        sql: `
      SELECT p.id, p.name, p.price,
             ts_rank(p.search_vector, plainto_tsquery('english', $1)) AS relevance
      FROM products p
      WHERE p.search_vector @@ plainto_tsquery('english', $1)
        AND p.is_active = TRUE
      ORDER BY relevance DESC, p.id DESC
      LIMIT 20
    `,
        params: ['wireless mouse'],
    },
    {
        name: 'Search: broad (premium)',
        sql: `
      SELECT p.id, p.name, p.price,
             ts_rank(p.search_vector, plainto_tsquery('english', $1)) AS relevance
      FROM products p
      WHERE p.search_vector @@ plainto_tsquery('english', $1)
        AND p.is_active = TRUE
      ORDER BY relevance DESC, p.id DESC
      LIMIT 20
    `,
        params: ['premium'],
    },
    {
        name: 'Product: Single by ID',
        sql: `
      SELECT p.id, p.name, p.slug, p.description, p.price, p.stock,
             p.is_active, p.category_id, c.name AS category_name, p.created_at
      FROM products p
      JOIN categories c ON c.id = p.category_id
      WHERE p.id = $1
    `,
        params: [50000],
    },
    {
        name: 'Orders: User History (Keyset)',
        sql: `
      SELECT o.id, o.status, o.total_amount, o.created_at,
             (SELECT COUNT(*) FROM order_items oi WHERE oi.order_id = o.id) AS item_count
      FROM orders o
      WHERE o.user_id = $1
      ORDER BY o.created_at DESC, o.id DESC
      LIMIT 20
    `,
        params: [42],
    },
    {
        name: 'Dashboard: Summary',
        sql: `
      SELECT
        COUNT(*)::INTEGER AS total_orders,
        COALESCE(SUM(total_amount), 0)::NUMERIC AS total_revenue,
        COALESCE(AVG(total_amount), 0)::NUMERIC AS avg_order_value
      FROM orders
    `,
        params: [],
    },
    {
        name: 'Dashboard: Top 10 Products',
        sql: `
      SELECT p.id, p.name, p.price,
             SUM(oi.quantity)::INTEGER AS total_sold,
             SUM(oi.quantity * oi.unit_price)::NUMERIC AS total_revenue
      FROM order_items oi
      JOIN products p ON p.id = oi.product_id
      GROUP BY p.id, p.name, p.price
      ORDER BY total_sold DESC
      LIMIT 10
    `,
        params: [],
    },
    {
        name: 'Dashboard: Revenue by Category',
        sql: `
      SELECT c.name AS category_name,
             SUM(oi.quantity * oi.unit_price)::NUMERIC AS total_revenue
      FROM order_items oi
      JOIN products p ON p.id = oi.product_id
      JOIN categories c ON c.id = p.category_id
      GROUP BY c.id, c.name
      ORDER BY total_revenue DESC
    `,
        params: [],
    },
    {
        name: 'Dashboard: Daily Revenue (30d)',
        sql: `
      SELECT DATE(created_at) AS date,
             COUNT(*)::INTEGER AS order_count,
             SUM(total_amount)::NUMERIC AS revenue
      FROM orders
      WHERE created_at >= NOW() - INTERVAL '30 days'
        AND status = 'completed'
      GROUP BY DATE(created_at)
      ORDER BY date DESC
    `,
        params: [],
    },
];

async function run() {
    console.log('\n🔍 Running benchmarks on Commerce Performance Engine...');
    console.log();

    const results = [];

    // Refresh statistics so the plans do not depend on when autovacuum last ran.
    await pool.query('VACUUM ANALYZE');
    const queries = [...deepPageQueries(await findCursors()), ...QUERIES];

    for (const q of queries) {
        try {
            const result = await runBenchmark(q.name, q.sql, q.params);
            results.push(result);
        } catch (err) {
            console.error(`[BENCH] ✗ ${q.name}: ${err.message}`);
            results.push({
                name: q.name,
                executionTimeMs: -1,
                planningTimeMs: -1,
                totalTimeMs: -1,
                scanType: 'ERROR',
                rows: 0,
            });
        }
    }

    printResults(results);

    // Save results to JSON
    const outputDir = path.join(__dirname, '../../benchmarks');
    if (!fs.existsSync(outputDir)) fs.mkdirSync(outputDir, { recursive: true });

    const outputPath = path.join(outputDir, 'results.json');
    fs.writeFileSync(outputPath, JSON.stringify({
        timestamp: new Date().toISOString(),
        results: results.map(r => ({
            name: r.name,
            executionTimeMs: r.executionTimeMs,
            planningTimeMs: r.planningTimeMs,
            totalTimeMs: r.totalTimeMs,
            scanType: r.scanType,
            rows: r.rows,
        })),
    }, null, 2));

    console.log(`  📄 Results saved to ${outputPath}\n`);
}

run()
    .catch(err => {
        console.error('[BENCH] Fatal error:', err.message);
        process.exit(1);
    })
    .finally(() => pool.end());
