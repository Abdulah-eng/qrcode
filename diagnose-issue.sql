-- Diagnostic Script - Check What's Happening
-- Run this to understand the current state of your database

-- Check 1: See what's in the users table
SELECT '=== USERS TABLE CONTENTS ===' as section;
SELECT id, email, username, created_at FROM public.users ORDER BY created_at;

-- Check 2: Check for duplicate IDs
SELECT '=== DUPLICATE ID CHECK ===' as section;
SELECT id, COUNT(*) as count
FROM public.users 
GROUP BY id 
HAVING COUNT(*) > 1;

-- Check 3: Check for duplicate emails
SELECT '=== DUPLICATE EMAIL CHECK ===' as section;
SELECT email, COUNT(*) as count
FROM public.users 
GROUP BY email 
HAVING COUNT(*) > 1;

-- Check 4: Check auth.users table
SELECT '=== AUTH.USERS TABLE CONTENTS ===' as section;
SELECT id, email, created_at FROM auth.users ORDER BY created_at;

-- Check 5: Check if trigger exists
SELECT '=== TRIGGER CHECK ===' as section;
SELECT 
    trigger_name,
    event_manipulation,
    action_statement
FROM information_schema.triggers 
WHERE trigger_name = 'on_auth_user_created';

-- Check 6: Check if function exists
SELECT '=== FUNCTION CHECK ===' as section;
SELECT 
    routine_name,
    routine_type,
    security_type
FROM information_schema.routines 
WHERE routine_name = 'handle_new_user';

-- Check 7: Check RLS status
SELECT '=== RLS STATUS ===' as section;
SELECT 
    schemaname,
    tablename,
    rowsecurity
FROM pg_tables 
WHERE tablename = 'users';

-- Check 8: Check RLS policies
SELECT '=== RLS POLICIES ===' as section;
SELECT 
    schemaname,
    tablename,
    policyname,
    permissive,
    roles,
    cmd,
    qual,
    with_check
FROM pg_policies 
WHERE tablename = 'users';
