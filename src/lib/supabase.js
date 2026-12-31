import { createClient } from '@supabase/supabase-js'
import { auth, firebaseReady } from './firebase.js'

// These are public browser credentials. Supabase Row Level Security must protect all data.
const supabaseUrl = import.meta.env.VITE_SUPABASE_URL
const supabasePublishableKey =
  import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY ||
  import.meta.env.VITE_SUPABASE_ANON_KEY

export const supabaseReady = Boolean(supabaseUrl && supabasePublishableKey && firebaseReady)
export const supabase = supabaseReady ? createClient(supabaseUrl, supabasePublishableKey, {
  accessToken: async () => (await auth.currentUser?.getIdToken()) ?? null
}) : null


// Chuka House Connect uses its dedicated Supabase project so its newer
// schema remains separate from legacy hostel tables in the main app database.
const hostelSupabaseUrl = import.meta.env.VITE_HOSTEL_SUPABASE_URL
const hostelSupabasePublishableKey =
  import.meta.env.VITE_HOSTEL_SUPABASE_PUBLISHABLE_KEY ||
  import.meta.env.VITE_HOSTEL_SUPABASE_ANON_KEY

export const hostelSupabaseReady = Boolean(hostelSupabaseUrl && hostelSupabasePublishableKey && firebaseReady)
export const hostelSupabase = hostelSupabaseReady ? createClient(hostelSupabaseUrl, hostelSupabasePublishableKey, {
  accessToken: async () => (await auth.currentUser?.getIdToken()) ?? null
}) : null
