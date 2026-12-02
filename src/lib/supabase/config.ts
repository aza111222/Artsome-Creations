// Public values (safe in the browser; data is protected by row level security).
// Written to .env.local by `npm run db:env`.
export const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL ?? "";
export const supabaseKey = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY ?? "";
// A mistyped URL counts as "not configured", so the site shows its notice instead of crashing.
export const isSupabaseConfigured = Boolean(supabaseKey) && URL.canParse(supabaseUrl);
