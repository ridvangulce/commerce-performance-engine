/**
 * API tests. They need a running PostgreSQL (DATABASE_URL) and work in their own
 * temporary schema, so existing data in that database is not touched.
 */
require('dotenv').config();
const { test, before, after } = require('node:test');
const assert = require('node:assert/strict');
const { execFileSync } = require('node:child_process');
const path = require('node:path');
const { Client } = require('pg');

const adminUrl = process.env.DATABASE_URL;
if (!adminUrl) throw new Error('Set DATABASE_URL to run the tests.');

const schema = `test_${process.pid}_${Date.now()}`;
const testUrl = new URL(adminUrl);
testUrl.searchParams.set('options', `-c search_path=${schema}`);
process.env.DATABASE_URL = testUrl.toString();
process.env.NODE_ENV = 'test';

const app = require('../src/server');
const { pool } = require('../src/config/database');

let server;
let baseUrl;

async function admin(sql) {
    const client = new Client({ connectionString: adminUrl });
    await client.connect();
    try {
        await client.query(sql);
    } finally {
        await client.end();
    }
}

async function get(url) {
    const res = await fetch(baseUrl + url);
    return { status: res.status, body: await res.json() };
}

async function checkout(body) {
    const res = await fetch(`${baseUrl}/api/checkout`, {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: typeof body === 'string' ? body : JSON.stringify(body),
    });
    return { status: res.status, body: await res.json() };
}

async function readAllPages(url) {
    const ids = [];
    let cursor = null;
    do {
        const { status, body } = await get(cursor ? `${url}&cursor=${cursor}` : url);
        assert.equal(status, 200);
        assert.ok(body.data.length > 0, 'a page should not be empty');
        ids.push(...body.data.map(row => row.id));
        cursor = body.pagination.nextCursor;
        assert.equal(body.pagination.hasMore, cursor !== null);
    } while (cursor);
    return ids;
}

async function addProduct(stock, price = '10.00') {
    const { rows } = await pool.query(
        `INSERT INTO products (name, slug, price, stock, category_id)
         VALUES ('Checkout item', gen_random_uuid(), $1, $2, 3) RETURNING id`,
        [price, stock]
    );
    return rows[0].id;
}

const stockOf = async id => (await pool.query('SELECT stock FROM products WHERE id = $1', [id])).rows[0].stock;

before(async () => {
    await admin(`CREATE SCHEMA ${schema}`);
    execFileSync('node', [path.join(__dirname, '../src/database/migrate.js')], { env: process.env });

    await pool.query(`
        INSERT INTO categories (name, slug) VALUES ('A', 'a'), ('B', 'b'), ('Checkout', 'checkout');
        INSERT INTO users (email, name) VALUES ('a@example.com', 'A'), ('b@example.com', 'B');

        -- Only 4 prices and timestamps 1 microsecond apart, so ties and precision matter.
        INSERT INTO products (name, slug, price, stock, category_id, is_active, created_at)
        SELECT 'Wireless Mouse ' || n, 'p' || n, (n * 7) % 4 + 0.99, n % 10, n % 2 + 1, n % 13 <> 0,
               '2025-01-01'::timestamptz + ((n * 37) % 20) * INTERVAL '1 microsecond'
        FROM generate_series(1, 100) n;

        INSERT INTO orders (user_id, total_amount, created_at)
        SELECT 1, n, '2025-01-01'::timestamptz + ((n * 5) % 6) * INTERVAL '1 microsecond'
        FROM generate_series(1, 25) n;
    `);

    server = app.listen(0);
    await new Promise(resolve => server.once('listening', resolve));
    baseUrl = `http://127.0.0.1:${server.address().port}`;
});

after(async () => {
    if (server) await new Promise(resolve => server.close(resolve));
    await pool.end();
    await admin(`DROP SCHEMA IF EXISTS ${schema} CASCADE`);
});

const ORDER_BY = {
    newest: 'created_at DESC, id DESC',
    price_asc: 'price ASC, id ASC',
    price_desc: 'price DESC, id DESC',
};

for (const [sort, orderBy] of Object.entries(ORDER_BY)) {
    for (const category of [null, 1]) {
        test(`${sort} returns every product once, in order${category ? ', in one category' : ''}`, async () => {
            const { rows } = await pool.query(
                `SELECT id FROM products WHERE is_active AND stock > 0 AND ($1::int IS NULL OR category_id = $1)
                 ORDER BY ${orderBy}`,
                [category]
            );
            const ids = await readAllPages(`/api/products?sort=${sort}&limit=7${category ? `&category=${category}` : ''}`);
            assert.deepEqual(ids, rows.map(row => row.id));
        });
    }
}

test('order history returns every order once, newest first', async () => {
    const { rows } = await pool.query('SELECT id FROM orders WHERE user_id = 1 ORDER BY created_at DESC, id DESC');
    // 25 orders with a limit of 5: the last page is full and must still report hasMore = false.
    assert.deepEqual(await readAllPages('/api/orders?user_id=1&limit=5'), rows.map(row => row.id));
});

test('invalid query values get a 400', async () => {
    const { body } = await get('/api/products?sort=price_asc&limit=5');
    const tampered = Buffer.from('["newest","not a date",1]').toString('base64url');

    for (const url of [
        '/api/products/abc',
        '/api/products/99999999999',
        '/api/products?limit=-5',
        '/api/products?category=x',
        '/api/products?sort=name',
        '/api/products?sort=constructor',
        '/api/products?cursor=123',
        `/api/products?cursor=${tampered}`,
        `/api/products?sort=price_desc&cursor=${body.pagination.nextCursor}`,
        '/api/products/search?q=a&q=b',
        '/api/orders',
        '/api/orders?user_id=x',
        '/api/dashboard/daily-revenue?days=-1',
    ]) {
        assert.equal((await get(url)).status, 400, url);
    }
    assert.equal((await get('/api/products/999999')).status, 404);
});

test('search finds products by name', async () => {
    const { status, body } = await get('/api/products/search?q=wireless+mouse&limit=5');
    assert.equal(status, 200);
    assert.equal(body.data.length, 5);
});

test('checkout saves the order and reduces the stock', async () => {
    const first = await addProduct(10, '19.99');
    const second = await addProduct(10, '0.10');
    const { status, body } = await checkout({
        user_id: 2,
        items: [{ product_id: second, quantity: 3 }, { product_id: first, quantity: 2 }],
    });

    assert.equal(status, 201);
    assert.equal(body.data.total_amount, '40.28');
    assert.equal(await stockOf(first), 8);
    assert.equal(await stockOf(second), 7);

    const { rows } = await pool.query(
        'SELECT product_id, quantity, unit_price FROM order_items WHERE order_id = $1 ORDER BY product_id',
        [body.data.order_id]
    );
    assert.deepEqual(rows, [
        { product_id: first, quantity: 2, unit_price: '19.99' },
        { product_id: second, quantity: 3, unit_price: '0.10' },
    ]);
});

test('checkout rejects bad input and changes nothing', async () => {
    const id = await addProduct(10);
    const item = quantity => ({ user_id: 2, items: [{ product_id: id, quantity }] });
    const countOrders = async () => (await pool.query('SELECT COUNT(*)::int AS n FROM orders')).rows[0].n;
    const before = await countOrders();

    for (const [body, status] of [
        [item(-2), 400],
        [item(0), 400],
        [item(1.5), 400],
        [item('1, 1.00); COMMIT; CREATE TABLE injected (x int); --'), 400],
        [{ user_id: 2, items: [null] }, 400],
        [{ user_id: 2, items: [] }, 400],
        [{ user_id: 999999, items: [{ product_id: id, quantity: 1 }] }, 400],
        [{ user_id: 2, items: [{ product_id: 999999, quantity: 1 }] }, 400],
        ['{not json', 400],
        [item(11), 409],
        // The same product twice: each line fits the stock, the sum does not.
        [{ user_id: 2, items: [{ product_id: id, quantity: 6 }, { product_id: id, quantity: 6 }] }, 409],
    ]) {
        assert.equal((await checkout(body)).status, status, JSON.stringify(body));
    }

    assert.equal(await countOrders(), before);
    assert.equal(await stockOf(id), 10);
    assert.equal((await pool.query("SELECT to_regclass('injected') AS t")).rows[0].t, null);
});

test('concurrent checkouts do not oversell or deadlock', async () => {
    const [a, b] = [await addProduct(5), await addProduct(100)];
    const lines = [{ product_id: a, quantity: 1 }, { product_id: b, quantity: 1 }];

    const results = await Promise.all(Array.from({ length: 15 }, (_, i) =>
        checkout({ user_id: 2, items: i % 2 ? lines : [...lines].reverse() })
    ));

    assert.equal(results.filter(r => r.status === 201).length, 5);
    assert.equal(results.filter(r => r.status === 409).length, 10);
    assert.equal(await stockOf(a), 0);
    assert.equal(await stockOf(b), 95);
});
