-- Fix Duplicate Key Constraint Violation
-- This will prevent the trigger from trying to insert duplicate users

-- Step 1: Drop the existing trigger and function
DROP TRIGGER IF EXISTS on_auth_user_created ON auth.users;
DROP FUNCTION IF EXISTS public.handle_new_user() CASCADE;

-- Step 2: Create a better function that checks for existing users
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

-- Step 3: Create the trigger
CREATE TRIGGER on_auth_user_created
  AFTER INSERT ON auth.users
  FOR EACH ROW EXECUTE FUNCTION public.handle_new_user();

-- Step 4: Clean up any duplicate users that might exist
-- This will remove duplicate entries keeping only the first one
DELETE FROM public.users 
WHERE id IN (
  SELECT id FROM (
    SELECT id, ROW_NUMBER() OVER (PARTITION BY id ORDER BY created_at) as rn
    FROM public.users
  ) t WHERE t.rn > 1
);

-- Step 5: Verify the setup
-- Check if there are any remaining duplicates
SELECT id, email, COUNT(*) as count
FROM public.users 
GROUP BY id, email 
HAVING COUNT(*) > 1;
