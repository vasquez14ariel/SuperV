export const APP_NAME = 'Ultimate IT Supervisor Command Center';
/** Only set for GitHub Pages project sites, e.g. /it-command-center */
export const BASE = process.env.NEXT_PUBLIC_BASE_PATH || '';
export const SUPABASE_URL = process.env.NEXT_PUBLIC_SUPABASE_URL || '';
export const SUPABASE_KEY = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY || '';
/** When false the app runs fully offline in Demo Mode (local data + role switcher). */
export const SUPABASE_ENABLED = !!(SUPABASE_URL && SUPABASE_KEY);
