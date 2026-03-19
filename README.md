# Commerce Performance Engine

> A high-performance backend case study demonstrating real-world database optimization, scalable API design, and production-grade query engineering using PostgreSQL and Node.js.

---

## 🚀 Overview

This project simulates a production-scale e-commerce backend system designed to handle **100K+ products and 200K+ orders** with a strong focus on **database performance, query efficiency, and scalability**.

Instead of relying on ORMs, this system uses **raw SQL and intentional index design** to achieve predictable and optimized performance under load.

---

## ⚡ Key Highlights

- Handles **100,000+ products** with efficient filtering and sorting  
- Processes **200,000+ orders** with transactional integrity  
- Implements **keyset pagination (O(1))** instead of OFFSET  
- Achieves **sub-millisecond full-text search** with GIN indexing  
- Uses **EXPLAIN ANALYZE** to validate every critical query  
- Designed with **production-level constraints in mind**

---

## 🧠 What This Project Demonstrates

- Advanced SQL query optimization  
- Real-world index design strategies  
- Scalable API patterns for large datasets  
- Transaction-safe checkout systems  
- Performance-first backend architecture  

This is not a CRUD demo — it is a **performance engineering case study**.

---

## 🏗 Architecture

```
commerce-performance-engine/
├── src/
│   ├── server.js
│   ├── config/
│   │   └── database.js
│   ├── controllers/
│   │   ├── product.controller.js
│   │   ├── order.controller.js
│   │   └── dashboard.controller.js
│   ├── routes/
│   │   ├── product.routes.js
│   │   ├── order.routes.js
│   │   └── dashboard.routes.js
│   ├── middleware/
│   │   └── queryTimer.js
│   ├── database/
│   │   ├── migrations/
│   │   │   ├── 001_schema.sql
│   │   │   └── 002_indexes.sql
│   │   ├── migrate.js
│   │   └── seed.js
│   ├── benchmarks/
│   │   └── run.js
│   └── utils/
│       └── benchmark.js
├── benchmarks/
│   └── results.json
├── PROJECT_CONTEXT.md
└── README.md
```

---

## 🛠 Tech Stack

- Node.js (Express)
- PostgreSQL
- Raw SQL (pg)
- No ORM (intentional design choice)

---

## 📊 Dataset Scale

| Table         | Row Count   |
|---------------|-------------|
| categories    | 20          |
| products      | 100,000     |
| users         | 1,000       |
| orders        | 200,000     |
| order_items   | ~400,000    |

---

## ⚙️ Performance Engineering

### Indexing Strategy

- Composite indexes for filtering + sorting  
- Partial indexes for active/in-stock queries  
- GIN index for full-text search  
- Query-specific index alignment  

---

### 🔍 Example Optimization

#### ❌ Before (OFFSET pagination)

```sql
SELECT * FROM products
ORDER BY created_at DESC
LIMIT 20 OFFSET 50000;
```

- Sequential scan  
- Increasing cost with page depth  
- Poor scalability  

---

#### ✅ After (Keyset pagination)

```sql
SELECT id, name, price
FROM products
WHERE created_at < $cursor
ORDER BY created_at DESC
LIMIT 20;
```

- Index scan  
- Constant-time performance  
- Scalable to large datasets  

---

## 🧪 Benchmarking

Run performance benchmarks:

```bash
npm run benchmark
```

Each query is validated using:

- Execution time (ms)  
- Scan type (Index vs Sequential)  
- Row count  

---

## 🔐 Transaction Design

Checkout process ensures:

- Atomic operations (BEGIN / COMMIT / ROLLBACK)  
- Row-level locking (`SELECT FOR UPDATE`)  
- No race conditions in stock updates  

---

## 📡 API Reference

### Health
```
GET /api/health
```

### Products
```
GET /api/products
?limit=20&cursor=<id>&category=<id>&sort=price_asc|price_desc|newest

GET /api/products/search
?q=wireless+premium&limit=20

GET /api/products/:id
```

### Orders
```
POST /api/checkout
Body: { "user_id": 1, "items": [{ "product_id": 1, "quantity": 2 }] }

GET /api/orders
?user_id=1&limit=20&cursor=<id>
```

### Dashboard
```
GET /api/dashboard/summary
GET /api/dashboard/top-products
GET /api/dashboard/revenue-by-category
GET /api/dashboard/daily-revenue
```

---

## 🧩 Engineering Principles

- No `SELECT *` — explicit queries only  
- No OFFSET pagination — keyset only  
- No heavy ORM — full SQL control  
- Parameterized queries — secure by design  
- Query-first thinking — database is the core  
- Every query is measurable and explainable  

---

## 📌 Why This Project Matters

Most backend projects demonstrate CRUD operations.

This project demonstrates:

- How systems behave under real data scale  
- How to design for performance from day one  
- How to think like a backend engineer, not just a framework user  

---

## 👨‍💻 Author

Backend Developer focused on high-performance APIs and database-driven systems.

---

## License

MIT
