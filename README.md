# Commerce Performance Engine

> A PostgreSQL performance-focused backend case study demonstrating production-grade query optimization, index design, keyset pagination, and transactional checkout — all benchmarked with EXPLAIN ANALYZE on 100k+ row datasets.

---

## Architecture

```
commerce-performance-engine/
├── src/
│   ├── server.js                  # Express entry point
│   ├── config/
│   │   └── database.js            # pg.Pool + query helpers
│   ├── controllers/
│   │   ├── product.controller.js  # Keyset pagination, full-text search
│   │   ├── order.controller.js    # Transactional checkout, order history
│   │   └── dashboard.controller.js# Aggregation dashboards
│   ├── routes/
│   │   ├── product.routes.js
│   │   ├── order.routes.js
│   │   └── dashboard.routes.js
│   ├── middleware/
│   │   └── queryTimer.js          # X-Query-Time header
│   ├── database/
│   │   ├── migrations/
│   │   │   ├── 001_schema.sql     # Tables + triggers
│   │   │   └── 002_indexes.sql    # Intentional index design
│   │   ├── migrate.js             # Migration runner
│   │   └── seed.js                # 100k+ row seeder
│   ├── benchmarks/
│   │   └── run.js                 # EXPLAIN ANALYZE benchmark suite
│   └── utils/
│       └── benchmark.js           # Benchmark helpers
├── benchmarks/
│   └── results.json               # Generated benchmark output
├── PROJECT_CONTEXT.md
└── README.md
```

---

## Tech Stack

| Layer      | Technology         |
|------------|--------------------|
| Runtime    | Node.js            |
| Framework  | Express            |
| Database   | PostgreSQL         |
| Driver     | pg (raw SQL)       |
| ORM        | None (by design)   |

---

## Quick Start

### Prerequisites
- Node.js v16+
- PostgreSQL 14+

### Setup

```bash
# 1. Install dependencies
npm install

# 2. Configure environment
cp .env.example .env
# Edit .env with your PostgreSQL connection string

# 3. Create database
createdb commerce_engine

# 4. Run migrations
npm run db:migrate

# 5. Seed data (100k products, 200k orders, 400k+ order items)
npm run db:seed

# 6. Start development server
npm run dev
```

---

## API Reference

### Health
```
GET /api/health
```

### Products
```
GET /api/products                → Keyset-paginated listing
    ?limit=20&cursor=<id>&category=<id>&sort=price_asc|price_desc|newest

GET /api/products/search         → Full-text search
    ?q=wireless+premium&limit=20

GET /api/products/:id            → Product detail
```

### Orders
```
POST /api/checkout               → Transactional checkout
     Body: { "user_id": 1, "items": [{ "product_id": 1, "quantity": 2 }] }

GET  /api/orders                 → Order history (keyset pagination)
     ?user_id=1&limit=20&cursor=<id>
```

### Dashboard
```
GET /api/dashboard/summary              → Revenue, order count, averages
GET /api/dashboard/top-products         → Best-selling products
GET /api/dashboard/revenue-by-category  → Revenue per category
GET /api/dashboard/daily-revenue        → Daily revenue (last 30 days)
```

---

## Dataset Scale

| Table         | Row Count   |
|---------------|-------------|
| categories    | 20          |
| products      | 100,000     |
| users         | 1,000       |
| orders        | 200,000     |
| order_items   | ~400,000    |

---

## Performance Engineering

### Index Design

| Index | Type | Target Query |
|-------|------|--------------|
| `idx_products_category_price` | Composite B-tree | Category filter + price sort |
| `idx_products_created_at_id` | Composite B-tree | Keyset pagination |
| `idx_products_search` | GIN (tsvector) | Full-text search |
| `idx_products_active_stock` | Partial | Active & in-stock filtering |
| `idx_orders_user_created` | Composite B-tree | User order history |
| `idx_order_items_order_id` | B-tree | JOIN performance |
| `idx_order_items_product_id` | B-tree | Aggregation queries |

### Run Benchmarks

```bash
npm run benchmark
```

Outputs EXPLAIN ANALYZE results for every key query with:
- Execution time (ms)
- Scan type (Index Scan vs Seq Scan)
- Row count

### Key Optimizations
- **Keyset pagination** instead of OFFSET (constant-time regardless of page depth)
- **Partial indexes** for active+in-stock products (smaller index, faster scans)
- **GIN index** on tsvector for sub-millisecond full-text search
- **Composite indexes** matching exact query patterns
- **SELECT FOR UPDATE** row-level locking in checkout (no race conditions)
- **Transaction atomicity** with explicit BEGIN/COMMIT/ROLLBACK

---

## Engineering Standards

- ✅ No `SELECT *` — explicit column selection everywhere
- ✅ No OFFSET pagination — keyset (cursor-based) only
- ✅ No heavy ORM — raw SQL for full control and transparency
- ✅ Parameterized queries — SQL injection prevention
- ✅ EXPLAIN ANALYZE — every query is benchmarked
- ✅ Transaction safety — checkout is atomic
- ✅ Intentional indexes — each index has a documented purpose

---

## License

MIT
