const swaggerJsdoc = require('swagger-jsdoc');

const options = {
    definition: {
        openapi: '3.0.0',
        info: {
            title: 'Commerce Performance Engine API',
            version: '1.0.0',
            description: `
## PostgreSQL Performance-Focused Backend

This API demonstrates production-grade backend engineering with a focus on **query performance optimization**.

### Key Technical Highlights

- **Keyset (Cursor-Based) Pagination** — Constant-time pagination regardless of page depth
- **Full-Text Search** — GIN-indexed tsvector search with relevance ranking
- **Transactional Checkout** — Atomic checkout with \`SELECT FOR UPDATE\` row-level locking
- **Aggregation Dashboards** — Optimized queries over 400k+ rows
- **Intentional Index Design** — Composite, partial, and GIN indexes

### Dataset Scale

| Table | Rows |
|-------|------|
| Products | 100,000 |
| Orders | 200,000 |
| Order Items | ~400,000 |

### Performance

Every response includes an \`X-Query-Time\` header showing actual database execution time.
      `,
            contact: {
                name: 'Rıdvan Gülce',
                url: 'https://github.com/ridvangulce',
            },
        },
        servers: [
            {
                url: 'http://localhost:3000',
                description: 'Development Server',
            },
        ],
        tags: [
            {
                name: 'Products',
                description: 'Product catalog with keyset pagination and full-text search',
            },
            {
                name: 'Orders',
                description: 'Transactional checkout and order history',
            },
            {
                name: 'Dashboard',
                description: 'Aggregation analytics over 400k+ rows',
            },
            {
                name: 'Health',
                description: 'Server health check',
            },
        ],
    },
    apis: ['./src/docs/*.js'],
};

const swaggerSpec = swaggerJsdoc(options);

module.exports = swaggerSpec;
