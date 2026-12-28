// In-memory stand-in for Supabase, used only by the public demo (Bloom Nails sample studio).
// Nothing is saved anywhere. A refresh resets it.
import { makeSeed } from './seed.js';

const store = makeSeed();
let counter = 1000;
const newId = () => 'demo-' + (counter++);
const DEFAULTS = {
  todos: () => ({ done: false }),
  appointments: () => ({ status: 'confirmed', deposit_paid: false, source: 'manual' }),
  services: () => ({ active: true }),
  accounting_messages: () => ({ read_by_client: false, read_by_admin: false }),
  accounting_periods: () => ({ files_deleted: false }),
};

function cmp(a, b) {
  if (a == null && b == null) return 0;
  if (a == null) return 1;
  if (b == null) return -1;
  if (typeof a === 'number' && typeof b === 'number') return a - b;
  return String(a) < String(b) ? -1 : String(a) > String(b) ? 1 : 0;
}

class Query {
  constructor(table) {
    this.t = table; this.op = 'select'; this.filters = []; this.orders = []; this.lim = null;
    this.mode = null; this.payload = null; this.returning = false; this.count = false; this.head = false; this.conflict = null;
  }
  select(_cols, opts = {}) {
    if (this.op === 'select') { this.count = !!opts.count; this.head = !!opts.head; } else this.returning = true;
    return this;
  }
  insert(p) { this.op = 'insert'; this.payload = p; return this; }
  update(p) { this.op = 'update'; this.payload = p; return this; }
  delete() { this.op = 'delete'; return this; }
  upsert(p, o = {}) { this.op = 'upsert'; this.payload = p; this.conflict = o.onConflict || 'id'; return this; }
  eq(c, v) { this.filters.push(r => r[c] === v); return this; }
  neq(c, v) { this.filters.push(r => (v === null ? r[c] != null : r[c] !== v)); return this; }
  not(c, _op, v) { this.filters.push(r => (v === null ? r[c] != null : r[c] !== v)); return this; }
  gte(c, v) { this.filters.push(r => r[c] != null && cmp(r[c], v) >= 0); return this; }
  lte(c, v) { this.filters.push(r => r[c] != null && cmp(r[c], v) <= 0); return this; }
  gt(c, v) { this.filters.push(r => r[c] != null && cmp(r[c], v) > 0); return this; }
  lt(c, v) { this.filters.push(r => r[c] != null && cmp(r[c], v) < 0); return this; }
  in(c, vs) { this.filters.push(r => vs.includes(r[c])); return this; }
  match(o) { Object.entries(o).forEach(([c, v]) => this.eq(c, v)); return this; }
  order(c, o = {}) { this.orders.push([c, o.ascending !== false]); return this; }
  limit(n) { this.lim = n; return this; }
  single() { this.mode = 'single'; return this; }
  maybeSingle() { this.mode = 'maybe'; return this; }
  then(resolve, reject) { try { resolve(this.run()); } catch (e) { reject ? reject(e) : resolve({ data: null, error: { message: e.message } }); } }

  run() {
    const rows = (store[this.t] = store[this.t] || []);
    const match = r => this.filters.every(f => f(r));
    const finish = (list, extra = {}) => {
      let out = list.slice();
      this.orders.slice().reverse().forEach(([c, asc]) => { out.sort((a, b) => (asc ? 1 : -1) * cmp(a[c], b[c])); });
      if (this.lim != null) out = out.slice(0, this.lim);
      out = out.map(r => ({ ...r }));
      if (this.mode === 'single') return out.length === 1 ? { data: out[0], error: null } : { data: null, error: { message: 'Row not found' } };
      if (this.mode === 'maybe') return { data: out[0] || null, error: null };
      return { data: out, error: null, ...extra };
    };

    if (this.op === 'select') {
      const hits = rows.filter(match);
      if (this.head) return { data: null, error: null, count: hits.length };
      return finish(hits, this.count ? { count: hits.length } : {});
    }
    if (this.op === 'insert' || this.op === 'upsert') {
      const list = Array.isArray(this.payload) ? this.payload : [this.payload];
      const added = [];
      for (const p of list) {
        if (this.op === 'upsert') {
          const keys = this.conflict.split(',');
          const hit = rows.find(r => keys.every(k => r[k] === p[k]));
          if (hit) { Object.assign(hit, p); added.push(hit); continue; }
        }
        const row = { id: newId(), created_at: new Date().toISOString(), ...(DEFAULTS[this.t] ? DEFAULTS[this.t]() : {}), ...p };
        if (this.t === 'appointments' && rows.some(r => r.studio_id === row.studio_id && r.appointment_date === row.appointment_date && String(r.appointment_time).slice(0, 5) === String(row.appointment_time).slice(0, 5) && r.status !== 'cancelled')) {
          return { data: null, error: { code: '23505', message: 'duplicate key value violates unique constraint' } };
        }
        rows.push(row); added.push(row);
      }
      return this.returning ? finish(added) : { data: null, error: null };
    }
    if (this.op === 'update') {
      const hits = rows.filter(match);
      hits.forEach(r => Object.assign(r, this.payload));
      return this.returning ? finish(hits) : { data: null, error: null };
    }
    if (this.op === 'delete') {
      store[this.t] = rows.filter(r => !match(r));
      return { data: null, error: null };
    }
    return { data: null, error: null };
  }
}

export const mockSupabase = {
  from: table => new Query(table),
  rpc: async name => {
    if (name === 'mark_accounting_read') (store.accounting_messages || []).forEach(m => { if (m.sender !== 'client') m.read_by_client = true; });
    return { data: null, error: null };
  },
  storage: {
    from: () => ({
      upload: async path => ({ data: { path }, error: null }),
      createSignedUrl: async () => ({ data: { signedUrl: 'about:blank' }, error: null }),
      remove: async () => ({ data: null, error: null }),
    }),
  },
  auth: {
    getSession: async () => ({ data: { session: { user: { email: 'demo@naildesk.shop' }, access_token: 'demo' } } }),
    onAuthStateChange: () => ({ data: { subscription: { unsubscribe() {} } } }),
    signOut: async () => { window.location.href = 'https://naildesk.shop/#pricing'; return { error: null }; },
    updateUser: async () => ({ data: null, error: null }),
    signInWithPassword: async () => ({ error: { message: 'This is a demo. Get your own studio at naildesk.shop.' } }),
    signUp: async () => ({ error: { message: 'This is a demo. Get your own studio at naildesk.shop.' } }),
    resetPasswordForEmail: async () => ({ error: null }),
  },
};

// The demo must not call the real server: every /api/ request gets a harmless "ok".
export function installDemoFetch() {
  if (window.__demoFetchInstalled) return;
  window.__demoFetchInstalled = true;
  const real = window.fetch.bind(window);
  window.fetch = (url, opts) => {
    if (typeof url === 'string' && url.startsWith('/api/')) {
      return Promise.resolve(new Response(JSON.stringify({ ok: true, url: '#' }), { status: 200, headers: { 'Content-Type': 'application/json' } }));
    }
    return real(url, opts);
  };
}
