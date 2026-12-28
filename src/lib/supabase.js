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
