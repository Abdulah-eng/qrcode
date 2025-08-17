import { createClient } from '@supabase/supabase-js'

const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL!
const supabaseAnonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!

export const supabase = createClient(supabaseUrl, supabaseAnonKey)

// Database types
export interface User {
  id: string
  email: string
  username: string
  created_at: string
  is_admin: boolean
}

export interface QRCode {
  id: string
  user_id: string
  original_data: string
  encrypted_data: string
  encryption_algorithm: string
  error_correction_level: string
  created_at: string
  is_suspicious: boolean
  threat_level: string
}

export interface QRScan {
  id: string
  user_id: string
  qr_data: string
  decrypted_data: string
  is_suspicious: boolean
  threat_level: string
  scanned_at: string
}

export interface ThreatLog {
  id: string
  user_id: string
  qr_id?: string
  scan_id?: string
  threat_type: string
  threat_level: string
  description: string
  created_at: string
  status: string
}
