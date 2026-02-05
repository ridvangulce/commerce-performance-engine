/**
 * Migration runner — executes SQL files in order.
 * Usage: node src/database/migrate.js [--reset]
 */
require('dotenv').config();
const fs = require('fs');
const path = require('path');
const { pool } = require('../config/database');

const MIGRATIONS_DIR = path.join(__dirname, 'migrations');

async function reset() {
    console.log('[MIGRATE] Dropping all tables...');
    await pool.query(`
    DROP TABLE IF EXISTS order_items CASCADE;
    DROP TABLE IF EXISTS orders CASCADE;
    DROP TABLE IF EXISTS users CASCADE;
    DROP TABLE IF EXISTS products CASCADE;
    DROP TABLE IF EXISTS categories CASCADE;
  `);
    console.log('[MIGRATE] All tables dropped.');
}

async function migrate() {
    const shouldReset = process.argv.includes('--reset');

    if (shouldReset) {
        await reset();
    }

    const files = fs.readdirSync(MIGRATIONS_DIR)
        .filter(f => f.endsWith('.sql'))
        .sort();

    for (const file of files) {
        const filePath = path.join(MIGRATIONS_DIR, file);
        const sql = fs.readFileSync(filePath, 'utf-8');
        console.log(`[MIGRATE] Running ${file}...`);
        await pool.query(sql);
        console.log(`[MIGRATE] ✓ ${file} completed.`);
    }

    console.log('[MIGRATE] All migrations completed successfully.');
}

migrate()
    .catch(err => {
        console.error('[MIGRATE] Error:', err.message);
        process.exit(1);
    })
    .finally(() => pool.end());
