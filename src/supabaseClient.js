import { createClient } from '@supabase/supabase-js';
import { mockSupabase } from './demo/mockSupabase.js';

const SUPABASE_URL = 'https://uwafsgovfvpvpaqkkkwb.supabase.co';
const SUPABASE_ANON_KEY = 'sb_publishable_7-4_wvMJ5SoMdQ6u1Kl-Iw_fShKZTPH';

const real = createClient(SUPABASE_URL, SUPABASE_ANON_KEY);

// On the public demo page (window.__NAILDESK_DEMO__), every call goes to a harmless in-memory copy instead.
export const supabase = new Proxy(real, {
  get(target, prop) {
    const t = typeof window !== 'undefined' && window.__NAILDESK_DEMO__ === true ? mockSupabase : target;
    const v = t[prop];
    return typeof v === 'function' ? v.bind(t) : v;
  },
});
