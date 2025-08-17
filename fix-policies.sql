-- Fix RLS Policies Script
-- Run this in your Supabase SQL Editor to fix the infinite recursion issue

-- First, disable RLS temporarily
ALTER TABLE users DISABLE ROW LEVEL SECURITY;
ALTER TABLE qr_codes DISABLE ROW LEVEL SECURITY;
ALTER TABLE qr_scans DISABLE ROW LEVEL SECURITY;
ALTER TABLE threat_logs DISABLE ROW LEVEL SECURITY;

-- Drop all existing policies
DROP POLICY IF EXISTS "Users can view own profile" ON users;
DROP POLICY IF EXISTS "Users can update own profile" ON users;
DROP POLICY IF EXISTS "Users can insert own profile" ON users;

DROP POLICY IF EXISTS "Users can view own QR codes" ON qr_codes;
DROP POLICY IF EXISTS "Users can insert own QR codes" ON qr_codes;
DROP POLICY IF EXISTS "Users can update own QR codes" ON qr_codes;
DROP POLICY IF EXISTS "Users can delete own QR codes" ON qr_codes;

DROP POLICY IF EXISTS "Users can view own QR scans" ON qr_scans;
DROP POLICY IF EXISTS "Users can insert own QR scans" ON qr_scans;
DROP POLICY IF EXISTS "Users can update own QR scans" ON qr_scans;
DROP POLICY IF EXISTS "Users can delete own QR scans" ON qr_scans;

DROP POLICY IF EXISTS "Users can view own threat logs" ON threat_logs;
DROP POLICY IF EXISTS "Users can insert own threat logs" ON threat_logs;
DROP POLICY IF EXISTS "Users can update own threat logs" ON threat_logs;
DROP POLICY IF EXISTS "Users can delete own threat logs" ON threat_logs;

DROP POLICY IF EXISTS "Admins can view all QR codes" ON qr_codes;
DROP POLICY IF EXISTS "Admins can view all QR scans" ON qr_scans;
DROP POLICY IF EXISTS "Admins can view all threat logs" ON threat_logs;

-- Re-enable RLS
ALTER TABLE users ENABLE ROW LEVEL SECURITY;
ALTER TABLE qr_codes ENABLE ROW LEVEL SECURITY;
ALTER TABLE qr_scans ENABLE ROW LEVEL SECURITY;
ALTER TABLE threat_logs ENABLE ROW LEVEL SECURITY;

-- Create simple, non-recursive policies
CREATE POLICY "Users can view own profile" ON users
  FOR SELECT USING (auth.uid() = id);

CREATE POLICY "Users can update own profile" ON users
  FOR UPDATE USING (auth.uid() = id);

CREATE POLICY "Users can insert own profile" ON users
  FOR INSERT WITH CHECK (auth.uid() = id);

-- QR codes policies
CREATE POLICY "Users can view own QR codes" ON qr_codes
  FOR SELECT USING (auth.uid() = user_id);

CREATE POLICY "Users can insert own QR codes" ON qr_codes
  FOR INSERT WITH CHECK (auth.uid() = user_id);

CREATE POLICY "Users can update own QR codes" ON qr_codes
  FOR UPDATE USING (auth.uid() = user_id);

CREATE POLICY "Users can delete own QR codes" ON qr_codes
  FOR DELETE USING (auth.uid() = user_id);

-- QR scans policies
CREATE POLICY "Users can view own QR scans" ON qr_scans
  FOR SELECT USING (auth.uid() = user_id);

CREATE POLICY "Users can insert own QR scans" ON qr_scans
  FOR INSERT WITH CHECK (auth.uid() = user_id);

CREATE POLICY "Users can update own QR scans" ON qr_scans
  FOR UPDATE USING (auth.uid() = user_id);

CREATE POLICY "Users can delete own QR scans" ON qr_scans
  FOR DELETE USING (auth.uid() = user_id);

-- Threat logs policies
CREATE POLICY "Users can view own threat logs" ON threat_logs
  FOR SELECT USING (auth.uid() = user_id);

CREATE POLICY "Users can insert own threat logs" ON threat_logs
  FOR INSERT WITH CHECK (auth.uid() = user_id);

CREATE POLICY "Users can update own threat logs" ON threat_logs
  FOR UPDATE USING (auth.uid() = user_id);

CREATE POLICY "Users can delete own threat logs" ON threat_logs
  FOR DELETE USING (auth.uid() = user_id);

-- Simple admin policies (only for other tables, not users table)
CREATE POLICY "Admins can view all QR codes" ON qr_codes
  FOR ALL USING (
    EXISTS (
      SELECT 1 FROM users WHERE id = auth.uid() AND is_admin = TRUE
    )
  );

CREATE POLICY "Admins can view all QR scans" ON qr_scans
  FOR ALL USING (
    EXISTS (
      SELECT 1 FROM users WHERE id = auth.uid() AND is_admin = TRUE
    )
  );

CREATE POLICY "Admins can view all threat logs" ON threat_logs
  FOR ALL USING (
    EXISTS (
      SELECT 1 FROM users WHERE id = auth.uid() AND is_admin = TRUE
    )
  );
