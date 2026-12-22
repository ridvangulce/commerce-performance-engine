/**
 * @swagger
 * components:
 *   schemas:
 *     ProductListItem:
 *       type: object
 *       properties:
 *         id:
 *           type: integer
 *           example: 99998
 *         name:
 *           type: string
 *           example: "Premium Wireless Headphones 42"
 *         slug:
 *           type: string
 *           example: "premium-wireless-headphones-42"
 *         price:
 *           type: string
 *           example: "149.99"
 *         stock:
 *           type: integer
 *           example: 84
 *         category_id:
 *           type: integer
 *           example: 1
 *         category_name:
 *           type: string
 *           example: "Electronics"
 *         created_at:
 *           type: string
 *           format: date-time
 *
 *     ProductDetail:
 *       allOf:
 *         - $ref: '#/components/schemas/ProductListItem'
 *         - type: object
 *           properties:
 *             description:
 *               type: string
 *               example: "High-quality premium wireless headphones for electronics enthusiasts."
 *             is_active:
 *               type: boolean
 *               example: true
 *
 *     SearchResult:
 *       type: object
 *       properties:
 *         id:
 *           type: integer
 *         name:
 *           type: string
 *         slug:
 *           type: string
 *         price:
 *           type: string
 *         stock:
 *           type: integer
 *         category_name:
 *           type: string
 *         relevance:
 *           type: number
 *           description: "ts_rank relevance score"
 *           example: 0.0607927
 *
 *     CheckoutRequest:
 *       type: object
 *       required:
 *         - user_id
 *         - items
 *       properties:
 *         user_id:
 *           type: integer
 *           example: 1
 *         items:
 *           type: array
 *           minItems: 1
 *           items:
 *             type: object
 *             required:
 *               - product_id
 *               - quantity
 *             properties:
 *               product_id:
 *                 type: integer
 *                 example: 1
 *               quantity:
 *                 type: integer
 *                 minimum: 1
 *                 example: 2
 *
 *     CheckoutResponse:
 *       type: object
 *       properties:
 *         order_id:
 *           type: integer
 *           example: 200001
 *         user_id:
 *           type: integer
 *           example: 1
 *         total_amount:
 *           type: string
 *           example: "299.98"
 *         items_count:
 *           type: integer
 *           example: 2
 *         created_at:
 *           type: string
 *           format: date-time
 *
 *     OrderListItem:
 *       type: object
 *       properties:
 *         id:
 *           type: integer
 *         status:
 *           type: string
 *           enum: [pending, completed, cancelled, refunded]
 *         total_amount:
 *           type: string
 *           example: "459.97"
 *         created_at:
 *           type: string
 *           format: date-time
 *         item_count:
 *           type: string
 *           example: "3"
 *
 *     DashboardSummary:
 *       type: object
 *       properties:
 *         total_orders:
 *           type: integer
 *           example: 200000
 *         total_revenue:
 *           type: string
 *           example: "600125430.50"
 *         avg_order_value:
 *           type: string
 *           example: "3000.63"
 *         completed_orders:
 *           type: integer
 *           example: 133200
 *         pending_orders:
 *           type: integer
 *           example: 33400
 *         cancelled_orders:
 *           type: integer
 *           example: 33400
 *
 *     TopProduct:
 *       type: object
 *       properties:
 *         id:
 *           type: integer
 *         name:
 *           type: string
 *         price:
 *           type: string
 *         total_sold:
 *           type: integer
 *           example: 156
 *         total_revenue:
 *           type: string
 *           example: "23400.00"
 *
 *     CategoryRevenue:
 *       type: object
 *       properties:
 *         category_id:
 *           type: integer
 *         category_name:
 *           type: string
 *           example: "Electronics"
 *         order_count:
 *           type: integer
 *         items_sold:
 *           type: integer
 *         total_revenue:
 *           type: string
 *           example: "15230456.78"
 *
 *     DailyRevenue:
 *       type: object
 *       properties:
 *         date:
 *           type: string
 *           format: date
 *           example: "2026-02-15"
 *         order_count:
 *           type: integer
 *           example: 245
 *         revenue:
 *           type: string
 *           example: "735000.50"
 *
 *     Pagination:
 *       type: object
 *       description: "Keyset pagination metadata — use nextCursor for the next page."
 *       properties:
 *         limit:
 *           type: integer
 *           example: 20
 *         nextCursor:
 *           type: string
 *           nullable: true
 *           description: "Pass this as `cursor` param for the next page. Null if no more results."
 *           example: "WyJwcmljZV9hc2MiLCIxOS45OSIsMTIzXQ"
 *         hasMore:
 *           type: boolean
 *           example: true
 *
 *     QueryMeta:
 *       type: object
 *       properties:
 *         queryTimeMs:
 *           type: number
 *           description: "Database query execution time in milliseconds"
 *           example: 3.45
 *
 *     Error:
 *       type: object
 *       properties:
 *         error:
 *           type: string
 *           example: "Resource not found."
 */
