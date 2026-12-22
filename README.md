# Commerce Performance Engine

An e-commerce backend in Node.js and PostgreSQL, written in raw SQL without an ORM. I built it to work on indexing, keyset pagination, full-text search and safe checkout with a realistic amount of data: 100,000 products, 200,000 orders and about 500,000 order items.

## Getting started

You need Node.js 18+ and PostgreSQL. If you don't have PostgreSQL running, Docker works:

```bash
docker run -d --name commerce-pg -p 5432:5432 -e POSTGRES_PASSWORD=postgres -e POSTGRES_DB=commerce_engine postgres:17
```

```bash
git clone https://github.com/ridvangulce/commerce-performance-engine.git
cd commerce-performance-engine
npm install
cp .env.example .env
npm run db:migrate
npm run db:seed
npm run dev
```

Seeding takes about 20 seconds. The API runs on `http://localhost:3000`, with Swagger docs at `/api-docs`.

## Benchmarks

Reading 20 products from the same page, 50,000 products deep:

| Sort | `OFFSET` | Keyset |
|---|---|---|
| Newest | 26.4 ms | 0.02 ms |
| Price | 24.4 ms | 0.03 ms |

Other queries:

| Query | Time |
|---|---|
| Category sorted by price, first page | 0.02 ms |
| Search with 165 matches ("wireless mouse") | 0.3 ms |
| Search with 4,897 matches ("premium") | 2.8 ms |
| Order history of a user | 0.04 ms |
| Daily revenue, last 30 days | 1.6 ms |
| Order summary | 12.4 ms |
| Revenue by category | 91 ms |
| Top 10 products | 301 ms |

These are execution times from `EXPLAIN ANALYZE`, so network and Node.js time are not included. Each one is the median of 5 runs with a warm cache, on PostgreSQL 17.9 in Docker on an Apple M2. The seed data is random, so your numbers will differ a little.

The last three aggregate whole tables on every request. A summary table or materialized view would be the next step there.

Run them yourself with `npm run benchmark`.

## How it works

**Pagination.** Lists are sorted by a value plus the id, for example `(price, id)`, and the next page starts after the last row of the previous one:

```sql
WHERE (p.price, p.id) > ($1, $2)
ORDER BY p.price ASC, p.id ASC
LIMIT 20
```

The id keeps products with the same price in a fixed order, so none are skipped or repeated. `OFFSET` has to read and throw away every earlier row, while this goes straight to the right place in the index.

**Indexes.** Listings use partial indexes that only contain active products in stock. Search uses a GIN index on a `tsvector` column that a trigger keeps up to date.

**Checkout.** Everything runs in one transaction. The products are locked with `SELECT ... FOR UPDATE` in id order, so concurrent checkouts can't oversell and don't deadlock when they share products.

## API

| Endpoint | Parameters |
|---|---|
| `GET /api/products` | `limit`, `cursor`, `category`, `sort` (`newest`, `price_asc`, `price_desc`) |
| `GET /api/products/search` | `q`, `limit` |
| `GET /api/products/:id` | |
| `POST /api/checkout` | `{ "user_id": 1, "items": [{ "product_id": 1, "quantity": 2 }] }` |
| `GET /api/orders` | `user_id`, `limit`, `cursor` |
| `GET /api/dashboard/summary` | |
| `GET /api/dashboard/top-products` | `limit` |
| `GET /api/dashboard/revenue-by-category` | |
| `GET /api/dashboard/daily-revenue` | `days` |
| `GET /api/health` | |

For the next page, send `nextCursor` from the response as `cursor`, with the same `sort`.

There is no authentication. This project is about the database side, so `user_id` is taken from the request as is.

## Tests

```bash
npm test
```

The tests use the database in `DATABASE_URL`, but create their own temporary schema and remove it at the end.

## License

[MIT](LICENSE)
