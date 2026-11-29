ALTER TABLE users ADD COLUMN account_status TEXT NOT NULL DEFAULT 'approved' CHECK (account_status IN ('pending', 'approved', 'deactivated'));
CREATE INDEX idx_users_status ON users(account_status, is_active);
CREATE INDEX idx_research_records_created ON research_records(created_at DESC);
CREATE INDEX idx_services_county ON services(county, type);
