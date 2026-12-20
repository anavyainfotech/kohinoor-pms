-- Expand database schema for Audit, Transactions, and Inventory

-- 1. Audit Logs (Adding columns to existing entities if not present, creating audit log table)
CREATE TABLE IF NOT EXISTS audit_logs (
    id SERIAL PRIMARY KEY,
    entity_type TEXT NOT NULL,
    entity_id INT NOT NULL,
    action TEXT NOT NULL,
    changes JSONB,
    performed_by TEXT,
    created_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP
);

-- 2. Enhanced Transaction Ledger (Replacing/Augmenting simple payment records)
CREATE TABLE IF NOT EXISTS transactions (
    id SERIAL PRIMARY KEY,
    booking_id INT NOT NULL,
    amount DECIMAL(12, 2) NOT NULL,
    transaction_type TEXT NOT NULL, -- 'CREDIT' (Payment) or 'DEBIT' (Charge)
    payment_method TEXT, -- 'UPI', 'CARD', 'CASH', 'OTA'
    reference_id TEXT, -- Transaction/Auth ID
    service_type TEXT, -- 'ROOM', 'RESTAURANT', 'LAUNDRY', 'MISC'
    created_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP,
    created_by TEXT
);

-- 3. Room Inventory (Crucial for OTA/Dynamic Pricing integration)
CREATE TABLE IF NOT EXISTS room_inventory (
    id SERIAL PRIMARY KEY,
    room_id INT NOT NULL,
    inventory_date DATE NOT NULL,
    status TEXT NOT NULL, -- 'AVAILABLE', 'SOLD', 'BLOCKED'
    source TEXT DEFAULT 'PMS', -- 'PMS', 'OTA', 'DIRECT'
    rate_applied DECIMAL(12, 2),
    UNIQUE(room_id, inventory_date)
);

-- 4. POS Integration
CREATE TABLE IF NOT EXISTS pos_charges (
    id SERIAL PRIMARY KEY,
    booking_id INT,
    room_id INT,
    item_name TEXT,
    amount DECIMAL(10, 2),
    posted_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP,
    is_settled BOOLEAN DEFAULT FALSE
);
