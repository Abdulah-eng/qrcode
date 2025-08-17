-- Fix RLS Policies for Trigger Function
-- Run this in your Supabase SQL Editor to fix the RLS violation

-- First, disable RLS temporarily to fix the issue
ALTER TABLE users DISABLE ROW LEVEL SECURITY;

-- Drop existing policies
DROP POLICY IF EXISTS "Users can view own profile" ON users;
DROP POLICY IF EXISTS "Users can update own profile" ON users;
DROP POLICY IF EXISTS "Users can insert own profile" ON users;

-- Re-enable RLS
ALTER TABLE users ENABLE ROW LEVEL SECURITY;

-- Create policies that work with the trigger function
CREATE POLICY "Users can view own profile" ON users
  FOR SELECT USING (auth.uid() = id);

CREATE POLICY "Users can update own profile" ON users
  FOR UPDATE USING (auth.uid() = id);

-- Allow the trigger function to insert user profiles
CREATE POLICY "Allow trigger function to insert profiles" ON users
  FOR INSERT WITH CHECK (true);

-- Alternative: Create a more specific policy
-- CREATE POLICY "Allow trigger function to insert profiles" ON users
--   FOR INSERT WITH CHECK (
--     EXISTS (
--       SELECT 1 FROM auth.users WHERE id = users.id
--     )
--   );
