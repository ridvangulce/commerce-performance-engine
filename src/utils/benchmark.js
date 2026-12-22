const db = require('../config/database');

/**
 * Run EXPLAIN ANALYZE on a query and return structured results.
 *
 * @param {string} name      - Human-readable name for the query
 * @param {string} sql       - SQL query to analyze
 * @param {Array}  params    - Query parameters
 * @returns {Object} { name, executionTimeMs, planningTimeMs, scanType, rows, plan }
 */
async function runBenchmark(name, sql, params = []) {
    const explainSQL = `EXPLAIN (ANALYZE, BUFFERS, FORMAT JSON) ${sql}`;
    const plans = [];
    for (let i = 0; i < 6; i++) {
        const result = await db.pool.query(explainSQL, params);
        plans.push(result.rows[0]['QUERY PLAN'][0]);
    }
    // Skip the first (cold) run and take the median of the other five.
    const plan = plans.slice(1).sort((x, y) => x['Execution Time'] - y['Execution Time'])[2];

    const rootPlan = plan['Plan'];
    const scanType = extractScanType(rootPlan);

    return {
        name,
        executionTimeMs: plan['Execution Time'],
        planningTimeMs: plan['Planning Time'],
        totalTimeMs: +(plan['Execution Time'] + plan['Planning Time']).toFixed(3),
        scanType,
        rows: rootPlan['Actual Rows'],
        plan: rootPlan,
    };
}

/**
 * Recursively find the deepest scan type in a query plan.
 */
function extractScanType(node) {
    const nodeType = node['Node Type'];
    const scanTypes = [
        'Seq Scan', 'Index Scan', 'Index Only Scan',
        'Bitmap Heap Scan', 'Bitmap Index Scan',
    ];

    if (scanTypes.includes(nodeType)) {
        return nodeType;
    }

    if (node['Plans'] && node['Plans'].length > 0) {
        for (const child of node['Plans']) {
            const found = extractScanType(child);
            if (found) return found;
        }
    }

    return nodeType;
}

/**
 * Print a formatted comparison table to the console.
 */
function printResults(results) {
    console.log('\n' + '═'.repeat(85));
    console.log('  BENCHMARK RESULTS — Commerce Performance Engine');
    console.log('═'.repeat(85));

    const header = [
        'Query'.padEnd(35),
        'Time (ms)'.padStart(12),
        'Scan Type'.padEnd(20),
        'Rows'.padStart(8),
    ].join(' │ ');

    console.log(header);
    console.log('─'.repeat(85));

    for (const r of results) {
        const row = [
            r.name.padEnd(35),
            String(r.executionTimeMs.toFixed(3)).padStart(12),
            r.scanType.padEnd(20),
            String(r.rows).padStart(8),
        ].join(' │ ');

        // Color: green for Index Scan, red for Seq Scan
        const isIndexScan = r.scanType.includes('Index');
        console.log(isIndexScan ? `\x1b[32m${row}\x1b[0m` : `\x1b[31m${row}\x1b[0m`);
    }

    console.log('═'.repeat(85));
    console.log(`\n  ✓ ${results.length} queries benchmarked.\n`);
}

module.exports = { runBenchmark, printResults };
