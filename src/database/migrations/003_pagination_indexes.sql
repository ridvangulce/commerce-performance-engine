-- =============================================
-- Indexes for keyset pagination by price
-- =============================================
-- The id is part of the key so that rows with the same price have a fixed order.
-- PostgreSQL can read a B-tree in both directions, so each index covers
-- price_asc and price_desc.

-- All products sorted by price
CREATE INDEX IF NOT EXISTS idx_products_listing_price
    ON products (price, id)
    WHERE is_active = TRUE AND stock > 0;

-- One category sorted by price (replaces idx_products_active_stock, which had no id)
CREATE INDEX IF NOT EXISTS idx_products_listing_category_price
    ON products (category_id, price, id)
    WHERE is_active = TRUE AND stock > 0;

DROP INDEX IF EXISTS idx_products_active_stock;
