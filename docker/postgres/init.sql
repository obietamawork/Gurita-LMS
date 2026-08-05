-- ===========================================
-- Gurita LMS Database Initialization Script
-- SMK Negeri 1 Sragen
-- ===========================================

-- Enable extensions
CREATE EXTENSION IF NOT EXISTS "uuid-ossp";
CREATE EXTENSION IF NOT EXISTS "pgcrypto";

-- Create additional schemas if needed
CREATE SCHEMA IF NOT EXISTS audit;

-- Grant permissions to gurita_admin user (created by docker-compose)
GRANT ALL PRIVILEGES ON SCHEMA public TO gurita_admin;
GRANT ALL PRIVILEGES ON SCHEMA audit TO gurita_admin;

-- Create audit log table for security tracking
CREATE TABLE IF NOT EXISTS audit.activity_logs (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    user_id UUID,
    action VARCHAR(100) NOT NULL,
    entity_type VARCHAR(100),
    entity_id UUID,
    old_values JSONB,
    new_values JSONB,
    ip_address INET,
    user_agent TEXT,
    created_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP
);

-- Create index for faster queries
CREATE INDEX idx_activity_logs_user_id ON audit.activity_logs(user_id);
CREATE INDEX idx_activity_logs_action ON audit.activity_logs(action);
CREATE INDEX idx_activity_logs_created_at ON audit.activity_logs(created_at);
CREATE INDEX idx_activity_logs_entity ON audit.activity_logs(entity_type, entity_id);

-- Create AI query logs table
CREATE TABLE IF NOT EXISTS audit.ai_query_logs (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    user_id UUID,
    query_type VARCHAR(50) NOT NULL,
    prompt_hash VARCHAR(64),
    model_used VARCHAR(100),
    tokens_used INTEGER,
    response_time_ms INTEGER,
    is_cached BOOLEAN DEFAULT FALSE,
    flagged BOOLEAN DEFAULT FALSE,
    flag_reason TEXT,
    created_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP
);

CREATE INDEX idx_ai_query_logs_user_id ON audit.ai_query_logs(user_id);
CREATE INDEX idx_ai_query_logs_created_at ON audit.ai_query_logs(created_at);
CREATE INDEX idx_ai_query_logs_flagged ON audit.ai_query_logs(flagged);

-- Create login attempts table for security
CREATE TABLE IF NOT EXISTS audit.login_attempts (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    email VARCHAR(255),
    ip_address INET,
    user_agent TEXT,
    success BOOLEAN DEFAULT FALSE,
    failure_reason TEXT,
    created_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP
);

CREATE INDEX idx_login_attempts_email ON audit.login_attempts(email);
CREATE INDEX idx_login_attempts_ip ON audit.login_attempts(ip_address);
CREATE INDEX idx_login_attempts_created_at ON audit.login_attempts(created_at);

COMMENT ON SCHEMA audit IS 'Schema for storing all audit and security logs';
COMMENT ON TABLE audit.activity_logs IS 'Tracks all user activities in the system';
COMMENT ON TABLE audit.ai_query_logs IS 'Tracks all AI service queries for monitoring and compliance';
COMMENT ON TABLE audit.login_attempts IS 'Tracks login attempts for security monitoring';
