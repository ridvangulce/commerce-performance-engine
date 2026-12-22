/**
 * @swagger
 * /api/health:
 *   get:
 *     tags: [Health]
 *     summary: Server health check
 *     description: Returns server uptime and current timestamp.
 *     responses:
 *       200:
 *         description: Server is healthy
 *         content:
 *           application/json:
 *             schema:
 *               type: object
 *               properties:
 *                 status:
 *                   type: string
 *                   example: ok
 *                 uptime:
 *                   type: number
 *                   example: 123.456
 *                 timestamp:
 *                   type: string
 *                   format: date-time
 */

/**
 * @swagger
 * /api/products:
 *   get:
 *     tags: [Products]
 *     summary: List products (keyset pagination)
 *     description: |
 *       Returns a paginated list of active, in-stock products using **keyset (cursor-based) pagination**.
 *
 *       **Why keyset?** Unlike OFFSET pagination which slows down linearly with page depth,
 *       keyset pagination maintains constant performance regardless of how deep you paginate.
 *
 *       **Index used:** `idx_products_created_at_id` for newest, `idx_products_listing_price` or `idx_products_listing_category_price` for price sorts.
 *     parameters:
 *       - in: query
 *         name: limit
 *         schema:
 *           type: integer
 *           default: 20
 *           maximum: 100
 *         description: Number of products to return (max 100)
 *       - in: query
 *         name: cursor
 *         schema:
 *           type: string
 *         description: `nextCursor` from the previous response. Only valid for the same `sort`.
 *       - in: query
 *         name: category
 *         schema:
 *           type: integer
 *         description: Filter by category ID
 *       - in: query
 *         name: sort
 *         schema:
 *           type: string
 *           enum: [newest, price_asc, price_desc]
 *           default: newest
 *         description: Sort order
 *     responses:
 *       200:
 *         description: Paginated product list
 *         headers:
 *           X-Query-Time:
 *             description: Database query execution time
 *             schema:
 *               type: string
 *               example: "3.45ms"
 *         content:
 *           application/json:
 *             schema:
 *               type: object
 *               properties:
 *                 data:
 *                   type: array
 *                   items:
 *                     $ref: '#/components/schemas/ProductListItem'
 *                 pagination:
 *                   $ref: '#/components/schemas/Pagination'
 *                 meta:
 *                   $ref: '#/components/schemas/QueryMeta'
 *             example:
 *               data:
 *                 - id: 99998
 *                   name: "Premium Wireless Headphones 42"
 *                   slug: "premium-wireless-headphones-42"
 *                   price: "149.99"
 *                   stock: 84
 *                   category_id: 1
 *                   category_name: "Electronics"
 *                   created_at: "2025-06-15T10:30:00.000Z"
 *               pagination:
 *                 limit: 20
 *                 nextCursor: "WyJuZXdlc3QiLCIyMDI1LTA2LTE1IDEwOjMwOjAwKzAwIiw5OTk3OF0"
 *                 hasMore: true
 *               meta:
 *                 queryTimeMs: 3.45
 */

/**
 * @swagger
 * /api/products/search:
 *   get:
 *     tags: [Products]
 *     summary: Full-text search products
 *     description: |
 *       Searches products using PostgreSQL's **full-text search** with `tsvector` and `ts_rank` scoring.
 *
 *       **Index used:** `idx_products_search` (GIN index on `search_vector` column).
 *
 *       The `search_vector` is auto-updated via a trigger on INSERT/UPDATE.
 *     parameters:
 *       - in: query
 *         name: q
 *         required: true
 *         schema:
 *           type: string
 *         description: Search query (e.g., "wireless mouse")
 *         example: wireless mouse
 *       - in: query
 *         name: limit
 *         schema:
 *           type: integer
 *           default: 20
 *           maximum: 100
 *         description: Max results to return
 *     responses:
 *       200:
 *         description: Search results ranked by relevance
 *         content:
 *           application/json:
 *             schema:
 *               type: object
 *               properties:
 *                 data:
 *                   type: array
 *                   items:
 *                     $ref: '#/components/schemas/SearchResult'
 *                 meta:
 *                   type: object
 *                   properties:
 *                     query:
 *                       type: string
 *                     resultCount:
 *                       type: integer
 *                     queryTimeMs:
 *                       type: number
 *       400:
 *         description: Missing search query
 *         content:
 *           application/json:
 *             schema:
 *               $ref: '#/components/schemas/Error'
 */

/**
 * @swagger
 * /api/products/{id}:
 *   get:
 *     tags: [Products]
 *     summary: Get product by ID
 *     description: Returns a single product with full details. Uses primary key index scan.
 *     parameters:
 *       - in: path
 *         name: id
 *         required: true
 *         schema:
 *           type: integer
 *         description: Product ID
 *         example: 50000
 *     responses:
 *       200:
 *         description: Product detail
 *         content:
 *           application/json:
 *             schema:
 *               type: object
 *               properties:
 *                 data:
 *                   $ref: '#/components/schemas/ProductDetail'
 *                 meta:
 *                   $ref: '#/components/schemas/QueryMeta'
 *       404:
 *         description: Product not found
 *         content:
 *           application/json:
 *             schema:
 *               $ref: '#/components/schemas/Error'
 */

/**
 * @swagger
 * /api/checkout:
 *   post:
 *     tags: [Orders]
 *     summary: Transactional checkout
 *     description: |
 *       Creates an order atomically using a PostgreSQL transaction:
 *
 *       1. `BEGIN` transaction
 *       2. `SELECT ... FOR UPDATE` — locks product rows to prevent race conditions
 *       3. Validates stock availability
 *       4. `INSERT` order record
 *       5. `INSERT` order items
 *       6. `UPDATE` product stock
 *       7. `COMMIT` (or `ROLLBACK` on any failure)
 *
 *       **Key Feature:** Uses `SELECT FOR UPDATE` for pessimistic locking — concurrent checkout
 *       requests for the same product will queue rather than oversell.
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema:
 *             $ref: '#/components/schemas/CheckoutRequest'
 *           example:
 *             user_id: 1
 *             items:
 *               - product_id: 1
 *                 quantity: 2
 *               - product_id: 42
 *                 quantity: 1
 *     responses:
 *       201:
 *         description: Order created successfully
 *         content:
 *           application/json:
 *             schema:
 *               type: object
 *               properties:
 *                 data:
 *                   $ref: '#/components/schemas/CheckoutResponse'
 *                 meta:
 *                   type: object
 *                   properties:
 *                     transactionTimeMs:
 *                       type: number
 *                       example: 12.45
 *       400:
 *         description: Invalid request body, or user or product not found
 *         content:
 *           application/json:
 *             schema:
 *               $ref: '#/components/schemas/Error'
 *       409:
 *         description: Insufficient stock
 *         content:
 *           application/json:
 *             schema:
 *               $ref: '#/components/schemas/Error'
 *             example:
 *               error: 'Insufficient stock for "Premium Headphones". Available: 3, requested: 10.'
 */

/**
 * @swagger
 * /api/orders:
 *   get:
 *     tags: [Orders]
 *     summary: User order history (keyset pagination)
 *     description: |
 *       Returns a user's order history with keyset pagination.
 *
 *       **Index used:** `idx_orders_user_created` (Composite B-tree on user_id + created_at DESC).
 *     parameters:
 *       - in: query
 *         name: user_id
 *         required: true
 *         schema:
 *           type: integer
 *         description: User ID to fetch orders for
 *         example: 1
 *       - in: query
 *         name: limit
 *         schema:
 *           type: integer
 *           default: 20
 *           maximum: 100
 *       - in: query
 *         name: cursor
 *         schema:
 *           type: string
 *         description: `nextCursor` from the previous response
 *     responses:
 *       200:
 *         description: Paginated order list
 *         content:
 *           application/json:
 *             schema:
 *               type: object
 *               properties:
 *                 data:
 *                   type: array
 *                   items:
 *                     $ref: '#/components/schemas/OrderListItem'
 *                 pagination:
 *                   $ref: '#/components/schemas/Pagination'
 *                 meta:
 *                   $ref: '#/components/schemas/QueryMeta'
 *       400:
 *         description: Missing user_id
 *         content:
 *           application/json:
 *             schema:
 *               $ref: '#/components/schemas/Error'
 */

/**
 * @swagger
 * /api/dashboard/summary:
 *   get:
 *     tags: [Dashboard]
 *     summary: Order summary statistics
 *     description: |
 *       Aggregates total revenue, order count, and average order value across **200k+ orders**.
 *
 *       Uses `COUNT(*) FILTER (WHERE ...)` for status breakdown in a single table scan.
 *     responses:
 *       200:
 *         description: Summary statistics
 *         content:
 *           application/json:
 *             schema:
 *               type: object
 *               properties:
 *                 data:
 *                   $ref: '#/components/schemas/DashboardSummary'
 *                 meta:
 *                   $ref: '#/components/schemas/QueryMeta'
 */

/**
 * @swagger
 * /api/dashboard/top-products:
 *   get:
 *     tags: [Dashboard]
 *     summary: Top-selling products
 *     description: |
 *       Returns the best-selling products by total quantity sold.
 *       Aggregates across **500k order_items** with a JOIN to products.
 *     parameters:
 *       - in: query
 *         name: limit
 *         schema:
 *           type: integer
 *           default: 10
 *           maximum: 50
 *         description: Number of top products to return
 *     responses:
 *       200:
 *         description: Top products list
 *         content:
 *           application/json:
 *             schema:
 *               type: object
 *               properties:
 *                 data:
 *                   type: array
 *                   items:
 *                     $ref: '#/components/schemas/TopProduct'
 *                 meta:
 *                   $ref: '#/components/schemas/QueryMeta'
 */

/**
 * @swagger
 * /api/dashboard/revenue-by-category:
 *   get:
 *     tags: [Dashboard]
 *     summary: Revenue grouped by category
 *     description: |
 *       Multi-JOIN aggregation: `order_items → products → categories`.
 *       Groups revenue, item count, and order count by product category.
 *     responses:
 *       200:
 *         description: Revenue by category
 *         content:
 *           application/json:
 *             schema:
 *               type: object
 *               properties:
 *                 data:
 *                   type: array
 *                   items:
 *                     $ref: '#/components/schemas/CategoryRevenue'
 *                 meta:
 *                   $ref: '#/components/schemas/QueryMeta'
 */

/**
 * @swagger
 * /api/dashboard/daily-revenue:
 *   get:
 *     tags: [Dashboard]
 *     summary: Daily revenue over time
 *     description: |
 *       Returns day-by-day revenue for completed orders within a configurable time window.
 *
 *       **Index used:** `idx_orders_created_at` + `idx_orders_status`.
 *     parameters:
 *       - in: query
 *         name: days
 *         schema:
 *           type: integer
 *           default: 30
 *           maximum: 365
 *         description: Number of days to look back
 *     responses:
 *       200:
 *         description: Daily revenue data
 *         content:
 *           application/json:
 *             schema:
 *               type: object
 *               properties:
 *                 data:
 *                   type: array
 *                   items:
 *                     $ref: '#/components/schemas/DailyRevenue'
 *                 meta:
 *                   type: object
 *                   properties:
 *                     days:
 *                       type: integer
 *                     queryTimeMs:
 *                       type: number
 */
