/**
 * Benchmark Runner
 * Runs EXPLAIN ANALYZE on all key queries and outputs a comparison table.
 *
 * Usage: npm run benchmark
 */
require('dotenv').config();
const { pool } = require('../config/database');
const { runBenchmark, printResults } = require('../utils/benchmark');
const fs = require('fs');
const path = require('path');

const QUERIES = [
    {
        name: 'Products: Keyset Pagination',
        sql: `
      SELECT p.id, p.name, p.slug, p.price, p.stock, p.category_id,
             c.name AS category_name, p.created_at
      FROM products p
      JOIN categories c ON c.id = p.category_id
      WHERE p.is_active = TRUE AND p.stock > 0
      ORDER BY p.id DESC
      LIMIT 20
    `,
        params: [],
    },
    {
        name: 'Products: Category + Price Filter',
        sql: `
      SELECT p.id, p.name, p.price, p.stock
      FROM products p
      WHERE p.is_active = TRUE AND p.stock > 0
        AND p.category_id = $1
      ORDER BY p.price ASC
      LIMIT 20
    `,
        params: [5],
    },
    {
        name: 'Products: Full-Text Search',
        sql: `
      SELECT p.id, p.name, p.price,
             ts_rank(p.search_vector, plainto_tsquery('english', $1)) AS relevance
      FROM products p
      WHERE p.search_vector @@ plainto_tsquery('english', $1)
        AND p.is_active = TRUE
      ORDER BY relevance DESC, p.id DESC
      LIMIT 20
    `,
        params: ['wireless premium'],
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
      ORDER BY o.id DESC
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
    console.log(`   Database: ${process.env.DATABASE_URL}\n`);

    const results = [];

    for (const q of QUERIES) {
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
