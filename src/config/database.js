const { Pool } = require('pg');

const pool = new Pool({
  connectionString: process.env.DATABASE_URL,
  max: 20,
  idleTimeoutMillis: 30000,
  connectionTimeoutMillis: 2000,
});

pool.on('error', (err) => {
  console.error('[DB] Unexpected error on idle client:', err.message);
  process.exit(-1);
});

/**
 * Execute a query and return rows + timing info.
 */
async function query(text, params = []) {
  const start = process.hrtime.bigint();
  const result = await pool.query(text, params);
  const end = process.hrtime.bigint();
  const durationMs = Number(end - start) / 1e6;

  return {
    rows: result.rows,
    rowCount: result.rowCount,
    durationMs: Math.round(durationMs * 100) / 100,
  };
}

/**
 * Run EXPLAIN ANALYZE on a query and return the plan.
 */
async function explain(text, params = []) {
  const explainSQL = `EXPLAIN (ANALYZE, BUFFERS, FORMAT JSON) ${text}`;
  const result = await pool.query(explainSQL, params);
  const plan = result.rows[0]['QUERY PLAN'][0];

  return {
    executionTimeMs: plan['Execution Time'],
    planningTimeMs: plan['Planning Time'],
    plan: plan['Plan'],
  };
}

/**
 * Get a client from the pool (for transactions).
 */
async function getClient() {
  return pool.connect();
}

module.exports = { pool, query, explain, getClient };
