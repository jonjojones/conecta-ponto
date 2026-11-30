import { createClient } from '@supabase/supabase-js';

const url = import.meta.env.VITE_SUPABASE_URL;
const key = import.meta.env.VITE_SUPABASE_ANON_KEY;

export const configurationError = Boolean(url) !== Boolean(key) || (import.meta.env.PROD && !url);
export const supabase = url && key ? createClient(url, key) : null;
