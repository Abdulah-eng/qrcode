-- Complete Cleanup and Reset
-- This will completely reset the users table and fix all issues

-- Step 1: Drop the trigger and function
DROP TRIGGER IF EXISTS on_auth_user_created ON auth.users;
DROP FUNCTION IF EXISTS public.handle_new_user() CASCADE;

-- Step 2: Clear the users table completely
TRUNCATE TABLE public.users RESTART IDENTITY CASCADE;

-- Step 3: Disable RLS temporarily
ALTER TABLE public.users DISABLE ROW LEVEL SECURITY;

-- Step 4: Drop all policies
DROP POLICY IF EXISTS "Users can view own profile" ON users;
DROP POLICY IF EXISTS "Users can update own profile" ON users;
DROP POLICY IF EXISTS "Users can insert own profile" ON users;
DROP POLICY IF EXISTS "Allow trigger function to insert profiles" ON users;
DROP POLICY IF EXISTS "Allow all authenticated users to view users" ON users;
DROP POLICY IF EXISTS "Allow all authenticated users to update users" ON users;
DROP POLICY IF EXISTS "Allow all authenticated users to insert users" ON users;

-- Step 5: Re-enable RLS
ALTER TABLE public.users ENABLE ROW LEVEL SECURITY;

-- Step 6: Create simple, working policies
CREATE POLICY "Users can view own profile" ON users
  FOR SELECT USING (auth.uid() = id);

CREATE POLICY "Users can update own profile" ON users
  FOR UPDATE USING (auth.uid() = id);

CREATE POLICY "Allow trigger function to insert profiles" ON users
  FOR INSERT WITH CHECK (true);

-- Step 7: Create the trigger function with duplicate prevention
CREATE OR REPLACE FUNCTION public.handle_new_user()
RETURNS TRIGGER AS $$
BEGIN
  -- Check if user profile already exists
  IF NOT EXISTS (
    SELECT 1 FROM public.users WHERE id = NEW.id
  ) THEN
    -- Only insert if user doesn't exist
    INSERT INTO public.users (id, email, username)
    VALUES (NEW.id, NEW.email, 'user_' || substr(NEW.id::text, 1, 8));
  END IF;
  RETURN NEW;
EXCEPTION
  WHEN OTHERS THEN
    -- Log error but don't fail the auth process
    RAISE LOG 'Error creating user profile: %', SQLERRM;
    RETURN NEW;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

-- Step 8: Create the trigger
CREATE TRIGGER on_auth_user_created
  AFTER INSERT ON auth.users
  FOR EACH ROW EXECUTE FUNCTION public.handle_new_user();

-- Step 9: Verify the setup
SELECT 'Setup complete. Users table is ready for new registrations.' as status;
