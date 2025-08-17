# Simple Supabase Setup Guide

## Quick Setup Steps

### 1. Create Supabase Project
1. Go to [supabase.com](https://supabase.com)
2. Sign up/Login and create a new project
3. Wait for the project to be ready

### 2. Enable Authentication
1. In your Supabase dashboard, go to **Authentication** → **Settings**
2. Enable **Email Auth** (this is enabled by default)
3. You can disable email confirmation if you want immediate access

### 3. Run Database Schema
1. Go to **SQL Editor** in your Supabase dashboard
2. Copy the entire content from `supabase-schema.sql`
3. Paste and run the SQL commands
4. This will create all necessary tables and policies

### 4. Get Your API Keys
1. Go to **Settings** → **API** in your Supabase dashboard
2. Copy these values:
   - **Project URL** (looks like: `https://your-project-id.supabase.co`)
   - **anon public** key (starts with `eyJ...`)
   - **service_role** key (starts with `eyJ...`)

### 5. Create Environment File
Create `.env.local` in your project root with:

```env
# Supabase Configuration
NEXT_PUBLIC_SUPABASE_URL=https://your-project-id.supabase.co
NEXT_PUBLIC_SUPABASE_ANON_KEY=your-anon-key-here
SUPABASE_SERVICE_ROLE_KEY=your-service-role-key-here

# Encryption Key (32+ characters)
NEXT_PUBLIC_ENCRYPTION_KEY=your-super-secure-32-character-key-here

# Google Safe Browsing API (Optional)
NEXT_PUBLIC_GOOGLE_SAFE_BROWSING_API_KEY=your-google-api-key-here
```

### 6. Test the Application
1. Run `npm run dev`
2. Open [http://localhost:3000](http://localhost:3000)
3. Try to register a new account
4. The user profile will be automatically created

## What This Setup Provides

✅ **Simple Authentication**: Email/password login without complex JWT setup
✅ **Automatic User Profiles**: User profiles are created automatically when they sign up
✅ **Secure Data Access**: Users can only see their own data
✅ **Row Level Security**: Built-in data protection
✅ **No JWT Configuration**: Uses Supabase's built-in auth system

## Troubleshooting

### Common Issues:

1. **"Permission denied" errors**: Make sure you're running the SQL as the postgres user in Supabase
2. **Authentication not working**: Check that Email Auth is enabled in Supabase
3. **Tables not found**: Make sure you ran the complete SQL schema
4. **RLS errors**: Verify that Row Level Security is enabled on all tables

### If You Get Stuck:

1. Check the Supabase logs in your dashboard
2. Verify your environment variables are correct
3. Make sure all SQL commands ran successfully
4. Check that your Supabase project is active and not paused

## Next Steps

Once everything is working:
1. Test user registration and login
2. Try generating a QR code
3. Test scanning functionality
4. Check that the dashboard loads with user data

The application will now work with simple Supabase authentication! 🎉
