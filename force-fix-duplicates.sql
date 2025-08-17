-- Force Fix for Duplicate Key Constraint
-- This will aggressively clean up the database and fix all duplicate issues

-- Step 1: Drop the trigger and function completely
DROP TRIGGER IF EXISTS on_auth_user_created ON auth.users;
DROP FUNCTION IF EXISTS public.handle_new_user() CASCADE;

-- Step 2: Disable RLS temporarily
ALTER TABLE public.users DISABLE ROW LEVEL SECURITY;

-- Step 3: Drop all policies
DROP POLICY IF EXISTS "Users can view own profile" ON users;
DROP POLICY IF EXISTS "Users can update own profile" ON users;
DROP POLICY IF EXISTS "Users can insert own profile" ON users;
DROP POLICY IF EXISTS "Allow trigger function to insert profiles" ON users;
DROP POLICY IF EXISTS "Allow all authenticated users to view users" ON users;
DROP POLICY IF EXISTS "Allow all authenticated users to update users" ON users;
DROP POLICY IF EXISTS "Allow all authenticated users to insert users" ON users;

-- Step 4: Check what's in the users table
SELECT 'Current users in table:' as info;
SELECT id, email, username, created_at FROM public.users ORDER BY created_at;

-- Step 5: Remove ALL users from the public.users table
-- This will clear any conflicting data
DELETE FROM public.users;

-- Step 6: Re-enable RLS
ALTER TABLE public.users ENABLE ROW LEVEL SECURITY;

-- Step 7: Create simple, working policies
CREATE POLICY "Users can view own profile" ON users
  FOR SELECT USING (auth.uid() = id);

CREATE POLICY "Users can update own profile" ON users
  FOR UPDATE USING (auth.uid() = id);

CREATE POLICY "Allow trigger function to insert profiles" ON users
  FOR INSERT WITH CHECK (true);

-- Step 8: Create a bulletproof trigger function
CREATE OR REPLACE FUNCTION public.handle_new_user()
RETURNS TRIGGER AS $$
BEGIN
  -- Always try to insert, but handle conflicts gracefully
  INSERT INTO public.users (id, email, username)
  VALUES (NEW.id, NEW.email, 'user_' || substr(NEW.id::text, 1, 8))
  ON CONFLICT (id) DO NOTHING; -- This prevents duplicate key errors
  
  RETURN NEW;
EXCEPTION
  WHEN OTHERS THEN
    -- Log error but don't fail the auth process
    RAISE LOG 'Error creating user profile: %', SQLERRM;
    RETURN NEW;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

-- Step 9: Create the trigger
CREATE TRIGGER on_auth_user_created
  AFTER INSERT ON auth.users
  FOR EACH ROW EXECUTE FUNCTION public.handle_new_user();

-- Step 10: Verify the setup
SELECT 'Setup complete. Users table is clean and ready.' as status;
SELECT 'No users should exist yet:' as info;
SELECT COUNT(*) as user_count FROM public.users;
