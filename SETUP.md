# Setup Guide

## Environment Variables

Create a `.env.local` file in the root directory with the following variables:

```env
# Supabase Configuration
NEXT_PUBLIC_SUPABASE_URL=your_supabase_project_url_here
NEXT_PUBLIC_SUPABASE_ANON_KEY=your_supabase_anon_key_here
SUPABASE_SERVICE_ROLE_KEY=your_supabase_service_role_key_here

# Google Safe Browsing API (Optional)
NEXT_PUBLIC_GOOGLE_SAFE_BROWSING_API_KEY=your_google_safe_browsing_api_key_here

# Encryption Key (32+ characters recommended)
NEXT_PUBLIC_ENCRYPTION_KEY=your_32_character_encryption_key_here
```

## Quick Start

1. **Install dependencies**
   ```bash
   npm install
   ```

2. **Set up environment variables** (see above)

3. **Set up Supabase database**
   - Run the SQL commands from `supabase-schema.sql`
   - Enable Row Level Security on all tables

4. **Start development server**
   ```bash
   npm run dev
   ```

5. **Open browser**
   Navigate to [http://localhost:3000](http://localhost:3000)

## Supabase Setup

1. Go to [supabase.com](https://supabase.com)
2. Create a new project
3. Enable Authentication with email/password
4. Run the SQL schema in the SQL editor
5. Copy your project URL and API keys
6. Update your `.env.local` file

## Google Safe Browsing API (Optional)

1. Go to [Google Cloud Console](https://console.cloud.google.com/)
2. Enable Safe Browsing API
3. Create API credentials
4. Add the API key to your environment variables

## Troubleshooting

- **Build errors**: Make sure all dependencies are installed
- **Database errors**: Verify Supabase connection and schema
- **Authentication issues**: Check Supabase auth settings
- **QR generation fails**: Verify encryption key is set
