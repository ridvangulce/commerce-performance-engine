/**
 * Seed script — inserts realistic data at scale.
 * 20 categories, 100k products, 1k users, 200k orders, ~400k order items.
 */
require('dotenv').config();
const { pool } = require('../config/database');

// ── Helpers ──────────────────────────────────────────────
function randomInt(min, max) {
    return Math.floor(Math.random() * (max - min + 1)) + min;
}

function randomPrice(min, max) {
    return (Math.random() * (max - min) + min).toFixed(2);
}

function randomDate(startYear = 2023) {
    const start = new Date(startYear, 0, 1).getTime();
    const end = Date.now();
    return new Date(start + Math.random() * (end - start)).toISOString();
}

function slugify(text, suffix = '') {
    const base = text.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/(^-|-$)/g, '');
    return suffix ? `${base}-${suffix}` : base;
}

// ── Category Data ────────────────────────────────────────
const CATEGORIES = [
    'Electronics', 'Clothing', 'Home & Kitchen', 'Books', 'Sports & Outdoors',
    'Toys & Games', 'Health & Beauty', 'Automotive', 'Garden & Tools', 'Office Supplies',
    'Music & Instruments', 'Pet Supplies', 'Baby Products', 'Food & Beverages', 'Jewelry',
    'Shoes', 'Watches', 'Computers', 'Mobile Phones', 'Furniture',
];

const PRODUCT_ADJECTIVES = [
    'Premium', 'Ultra', 'Pro', 'Elite', 'Classic', 'Modern', 'Smart', 'Eco',
    'Compact', 'Advanced', 'Wireless', 'Portable', 'Heavy-Duty', 'Lightweight', 'Ergonomic',
    'Vintage', 'Industrial', 'Professional', 'Deluxe', 'Essential',
];

const PRODUCT_NOUNS = [
    'Controller', 'Speaker', 'Headphones', 'Monitor', 'Keyboard', 'Mouse', 'Charger',
    'Cable', 'Adapter', 'Stand', 'Case', 'Bag', 'Lamp', 'Fan', 'Pad',
    'Organizer', 'Holder', 'Kit', 'Set', 'Bundle', 'Hub', 'Dock', 'Panel', 'Guard', 'Rack',
];

// ── Batch Insert Helper ──────────────────────────────────
async function batchInsert(client, table, columns, rows, batchSize = 5000) {
    for (let i = 0; i < rows.length; i += batchSize) {
        const batch = rows.slice(i, i + batchSize);
        const placeholders = batch.map((row, rowIdx) => {
            const offset = rowIdx * columns.length;
            return `(${columns.map((_, colIdx) => `$${offset + colIdx + 1}`).join(', ')})`;
        }).join(', ');

        const values = batch.flat();
        await client.query(
            `INSERT INTO ${table} (${columns.join(', ')}) VALUES ${placeholders}`,
            values
        );

        const progress = Math.min(i + batchSize, rows.length);
        process.stdout.write(`\r[SEED] ${table}: ${progress}/${rows.length}`);
    }
    console.log(` ✓`);
}

// ── Main Seed ────────────────────────────────────────────
async function seed() {
    const client = await pool.connect();
    const startTime = Date.now();

    try {
        console.log('[SEED] Starting data generation...\n');

        // ── 1. Categories (20) ───────────────────────────────
        console.log('[SEED] Inserting categories...');
        const categoryRows = CATEGORIES.map(name => [name, slugify(name)]);
        await batchInsert(client, 'categories', ['name', 'slug'], categoryRows);

        // ── 2. Products (100,000) ────────────────────────────
        console.log('[SEED] Generating 100,000 products...');
        const productRows = [];
        const usedSlugs = new Set();

        for (let i = 0; i < 100000; i++) {
            const adj = PRODUCT_ADJECTIVES[randomInt(0, PRODUCT_ADJECTIVES.length - 1)];
            const noun = PRODUCT_NOUNS[randomInt(0, PRODUCT_NOUNS.length - 1)];
            const name = `${adj} ${noun} ${i + 1}`;
            let slug = slugify(name);
            while (usedSlugs.has(slug)) {
                slug = slugify(name, String(randomInt(1000, 9999)));
            }
            usedSlugs.add(slug);

            const price = randomPrice(4.99, 2999.99);
            const stock = randomInt(0, 500);
            const categoryId = randomInt(1, CATEGORIES.length);
            const isActive = Math.random() > 0.05; // 95% active
            const description = `High-quality ${adj.toLowerCase()} ${noun.toLowerCase()} for ${CATEGORIES[categoryId - 1].toLowerCase()} enthusiasts. Built for performance and durability.`;
            const createdAt = randomDate();

            productRows.push([name, slug, description, price, stock, categoryId, isActive, createdAt]);
        }

        await batchInsert(
            client, 'products',
            ['name', 'slug', 'description', 'price', 'stock', 'category_id', 'is_active', 'created_at'],
            productRows, 2000
        );

        // ── 3. Users (1,000) ─────────────────────────────────
        console.log('[SEED] Generating 1,000 users...');
        const userRows = [];
        for (let i = 0; i < 1000; i++) {
            userRows.push([
                `user${i + 1}@example.com`,
                `User ${i + 1}`,
            ]);
        }
        await batchInsert(client, 'users', ['email', 'name'], userRows);

        // ── 4. Orders (200,000) ──────────────────────────────
        console.log('[SEED] Generating 200,000 orders...');
        const statuses = ['completed', 'completed', 'completed', 'completed', 'pending', 'cancelled'];
        const orderRows = [];

        for (let i = 0; i < 200000; i++) {
            const userId = randomInt(1, 1000);
            const status = statuses[randomInt(0, statuses.length - 1)];
            const totalAmount = randomPrice(9.99, 5999.99);
            const createdAt = randomDate();

            orderRows.push([userId, status, totalAmount, createdAt]);
        }

        await batchInsert(
            client, 'orders',
            ['user_id', 'status', 'total_amount', 'created_at'],
            orderRows, 2000
        );

        // ── 5. Order Items (~400,000) ────────────────────────
        console.log('[SEED] Generating ~400,000 order items...');
        const orderItemRows = [];

        for (let orderId = 1; orderId <= 200000; orderId++) {
            const itemCount = randomInt(1, 4); // 1-4 items per order → avg ~2.5 → ~400k total
            for (let j = 0; j < itemCount; j++) {
                const productId = randomInt(1, 100000);
                const quantity = randomInt(1, 5);
                const unitPrice = randomPrice(4.99, 2999.99);
                orderItemRows.push([orderId, productId, quantity, unitPrice]);
            }
        }

        await batchInsert(
            client, 'order_items',
            ['order_id', 'product_id', 'quantity', 'unit_price'],
            orderItemRows, 5000
        );

        // ── Done ─────────────────────────────────────────────
        const elapsed = ((Date.now() - startTime) / 1000).toFixed(1);
        console.log(`\n[SEED] ✓ Seeding completed in ${elapsed}s`);
        console.log(`[SEED]   Categories:   ${CATEGORIES.length}`);
        console.log(`[SEED]   Products:     ${productRows.length.toLocaleString()}`);
        console.log(`[SEED]   Users:        ${userRows.length.toLocaleString()}`);
        console.log(`[SEED]   Orders:       ${orderRows.length.toLocaleString()}`);
        console.log(`[SEED]   Order Items:  ${orderItemRows.length.toLocaleString()}`);

    } catch (err) {
        console.error('\n[SEED] Error:', err.message);
        throw err;
    } finally {
        client.release();
    }
}

seed()
    .catch(() => process.exit(1))
    .finally(() => pool.end());
