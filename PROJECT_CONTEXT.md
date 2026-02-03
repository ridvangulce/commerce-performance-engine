# Commerce Performance Engine

This is NOT a simple CRUD e-commerce project.

This project is a PostgreSQL performance-focused backend case study.

## Objective

Demonstrate production-grade backend engineering skills:

- SQL query optimization
- EXPLAIN ANALYZE interpretation
- Index design (composite & partial indexes)
- Keyset pagination (cursor-based)
- Transaction safety (checkout flow)
- Aggregation dashboards
- Handling 100k+ rows efficiently

The goal is to reduce query latency using proper database design and prove it with benchmarks.

---

## Tech Stack

- Node.js
- Express
- PostgreSQL
- Raw SQL (pg driver)
- No heavy ORM (performance transparency is required)

---

## Dataset Assumptions

The system must support:

- 100,000+ products
- 200,000+ orders
- 400,000+ order_items

All queries must be designed for large datasets.

---

## Engineering Standards

- Avoid OFFSET pagination for large datasets
- Prefer keyset pagination
- Always analyze queries with EXPLAIN ANALYZE
- Design indexes intentionally (not randomly)
- Avoid SELECT *
- Avoid unnecessary JOINs
- Ensure transaction atomicity for checkout

---

## Performance Requirement

Each optimized endpoint should demonstrate:

- Before/after comparison
- Reduced execution time
- Proper index usage (Index Scan instead of Seq Scan)

---

## Project Philosophy

This project is built to:

- Pass senior backend interviews
- Demonstrate real PostgreSQL performance knowledge
- Show measurable optimization impact
