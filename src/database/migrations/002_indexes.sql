-- =============================================
-- Commerce Performance Engine — Indexes
-- Intentional, benchmarked index design
-- =============================================

-- 1. Products: category filter + price sort (composite)
--    Covers: WHERE category_id = $1 ORDER BY price
CREATE INDEX IF NOT EXISTS idx_products_category_price
    ON products (category_id, price);

-- 2. Products: keyset pagination (created_at, id)
--    Covers: WHERE (created_at, id) < ($1, $2) ORDER BY created_at DESC, id DESC
CREATE INDEX IF NOT EXISTS idx_products_created_at_id
    ON products (created_at DESC, id DESC);

-- 3. Products: GIN index for full-text search
CREATE INDEX IF NOT EXISTS idx_products_search
    ON products USING GIN (search_vector);

-- 4. Products: partial index for active + in-stock products
--    Only indexes rows where is_active = true AND stock > 0
CREATE INDEX IF NOT EXISTS idx_products_active_stock
    ON products (category_id, price)
    WHERE is_active = TRUE AND stock > 0;

-- 5. Orders: user order history with keyset pagination
CREATE INDEX IF NOT EXISTS idx_orders_user_created
    ON orders (user_id, created_at DESC, id DESC);

-- 6. Orders: status filtering for dashboard
CREATE INDEX IF NOT EXISTS idx_orders_status
    ON orders (status);

-- 7. Order Items: fast JOIN on order_id
CREATE INDEX IF NOT EXISTS idx_order_items_order_id
    ON order_items (order_id);

-- 8. Order Items: aggregation on product_id
CREATE INDEX IF NOT EXISTS idx_order_items_product_id
    ON order_items (product_id);

-- 9. Orders: created_at for time-range filtering on dashboard
CREATE INDEX IF NOT EXISTS idx_orders_created_at
    ON orders (created_at DESC);
