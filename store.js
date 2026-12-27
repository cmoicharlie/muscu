// Données de l'appli : tout est gardé sur le téléphone, puis envoyé à la base dès qu'il y a internet.
const URL_ = 'https://kbgzkjwvnilzcmkueyam.supabase.co', KEY = 'sb_publishable_NRpMetBDdi4sz3PiXHz1OQ_VIvZBmF7'; // clé publique : la base ne répond qu'après connexion
const TABLES = ['sport_exercises', 'sport_workouts', 'sport_sessions', 'sport_sets', 'sport_weights', 'sport_meals', 'sport_targets'];
const data = Object.fromEntries(TABLES.map(t => [t, []])), status = { connected: false, online: false, loaded: false, waiting: 0 }, watchers = new Set();
let queue = [], db, channel, loading = null, sending = null, retry, soonTimer, pending = [];
const emit = what => { for (const f of watchers) f(what); }, watch = f => watchers.add(f);
const soon = () => { soonTimer ||= setTimeout(() => { soonTimer = 0; save(); emit('data'); }, 60); };

// Petite mémoire locale (IndexedDB) : localStorage serait trop juste après quelques années de séries.
const disk = new Promise((ok, no) => { const r = indexedDB.open('muscu', 1); r.onupgradeneeded = () => r.result.createObjectStore('kv'); r.onsuccess = () => ok(r.result); r.onerror = () => no(r.error); });
const kv = async (mode, run) => { const s = (await disk).transaction('kv', mode).objectStore('kv'), r = run(s); return new Promise((ok, no) => { r.onsuccess = () => ok(r.result); r.onerror = () => no(r.error); }); };
let saveTimer; const save = () => { clearTimeout(saveTimer); saveTimer = setTimeout(() => kv('readwrite', s => s.put(data, 'data')).catch(console.error), 400); };
const saveQueue = () => { status.waiting = queue.length; return kv('readwrite', s => s.put(queue, 'queue')).catch(console.error); };

const online = v => { if (status.online !== v) { status.online = v; emit('status'); } };
const signedOut = e => ['PGRST301', 'PGRST303', '42501'].includes(e.code) || e.status === 401;
const refused = e => /^(22|23)/.test(e.code || '');

async function start() {
  db = supabase.createClient(URL_, KEY, { auth: { persistSession: true, autoRefreshToken: true, detectSessionInUrl: false } });
  try { const [d, q] = [await kv('readonly', s => s.get('data')), await kv('readonly', s => s.get('queue'))]; if (d) { for (const t of TABLES) if (Array.isArray(d[t])) data[t] = d[t]; status.loaded = true; } queue = q || []; status.waiting = queue.length; } catch (e) { console.error(e); }
  // Sans internet, une session expirée ne se renouvelle pas : l'appli reste utilisable avec sa copie.
  const { data: { session } } = await db.auth.getSession(); status.connected = !!session || (status.loaded && !navigator.onLine);
  db.auth.onAuthStateChange((event, s) => setTimeout(() => {
    if (event === 'SIGNED_OUT') { status.connected = false; status.online = false; emit('status'); }
    else if (s && !status.connected) { status.connected = true; emit('status'); sync(); }
  }));
  addEventListener('online', sync); addEventListener('offline', () => online(false));
  document.addEventListener('visibilitychange', () => { if (!document.hidden) sync(); });
  navigator.storage?.persist?.().catch(() => {});
  if (session) sync();
}
async function login(code) {
  const { data: d, error } = await db.functions.invoke('connexion', { body: { code } });
  if (error) throw new Error([400, 403].includes(error.context?.status) ? 'Ce code n’est pas valable. Il a peut-être expiré ou déjà servi.' : 'Connexion impossible. Vérifie internet puis réessaie.');
  const r = await db.auth.verifyOtp({ token_hash: d.token_hash, type: 'magiclink' }); if (r.error) throw new Error('La connexion a échoué. Demande un nouveau code.');
  status.connected = true; emit('status'); await sync();
}
async function logout() {
  await db.auth.signOut({ scope: 'local' }); for (const t of TABLES) data[t] = []; queue = []; clearTimeout(saveTimer); status.loaded = false; await kv('readwrite', s => s.clear()); emit('data');
}

const sync = async () => { if (!db || (!status.connected && !(await db.auth.getSession()).data.session)) return; await send(); await load(); };
async function readAll(table) {
  const out = []; for (let from = 0; ; from += 1000) { const r = await db.from(table).select('*').order('id').range(from, from + 999); if (r.error) throw r.error; out.push(...r.data); if (r.data.length < 1000) return out; }
}
function load() {
  return loading ||= (async () => {
    listen(); pending = [];
    try {
      const all = await Promise.all(TABLES.map(readAll)); TABLES.forEach((t, i) => data[t] = all[i].map(clean));
      for (const p of pending) apply(p.table, p.eventType, p.new, p.old); for (const q of queue) mine(q); // ce qui n'est pas encore parti reste visible
      status.loaded = true; status.connected = true; online(true); clearTimeout(retry); save(); emit('data');
    } catch (e) { console.error('lecture', e.message); online(false); emit('status'); again(); } finally { loading = null; pending = []; }
  })();
}
const again = () => { clearTimeout(retry); retry = setTimeout(sync, 15000); };
const clean = r => { for (const k of ['weight', 'kg', 'step', 'protein', 'carbs', 'fat']) if (r[k] != null) r[k] = +r[k]; return r; };
function apply(table, type, row, old) {
  const id = type === 'DELETE' ? old.id : row.id, list = data[table], i = list.findIndex(r => r.id === id);
  if (type === 'DELETE') { if (i >= 0) data[table] = list.filter(r => r.id !== id); if (table === 'sport_sessions') data.sport_sets = data.sport_sets.filter(s => s.session_id !== id); }
  else if (i < 0) data[table] = [...list, clean(row)]; else if (!(row.updated_at < list[i].updated_at)) data[table] = list.with(i, clean(row));
}
const mine = q => q.op === 'delete' ? apply(q.table, 'DELETE', null, { id: q.id }) : apply(q.table, 'INSERT', { ...data[q.table].find(r => r.id === q.id), ...q.row });
function listen() {
  if (channel) return; let first = true;
  channel = db.channel('muscu'); for (const table of TABLES) channel.on('postgres_changes', { event: '*', schema: 'public', table }, p => {
    if (queue.some(q => q.table === p.table && q.id === (p.new?.id || p.old?.id))) return; // un changement plus récent attend ici
    if (loading) pending.push(p); apply(p.table, p.eventType, p.new, p.old); soon();
  });
  channel.subscribe(s => { if (s === 'SUBSCRIBED') { if (!first) load(); first = false; } if (s === 'CLOSED') channel = null; });
}

// Chaque changement s'affiche tout de suite, puis part dans l'ordre. Le renvoyer deux fois ne crée jamais de doublon.
function put(table, row) {
  const { created_at, updated_at, ...full } = { ...data[table].find(r => r.id === row.id), ...row }; full.id ||= crypto.randomUUID();
  apply(table, 'INSERT', { ...full, created_at }); const wait = queue.findLast(q => q.table === table && q.id === full.id);
  if (wait && !wait.sent && wait.op === 'put') wait.row = full; else queue.push({ table, op: 'put', id: full.id, row: full });
  after(); return full;
}
function remove(table, id) { apply(table, 'DELETE', null, { id }); queue.push({ table, op: 'delete', id }); after(); }
function after() { saveQueue(); save(); emit('data'); send(); }
function send() {
  return sending ||= (async () => {
    await null; // sinon une file vide se termine avant que « sending » soit posé, et plus rien ne part
    try {
      while (queue.length && status.connected) {
        const q = queue[0]; q.sent = true; const r = await (q.op === 'delete' ? db.from(q.table).delete().eq('id', q.id) : db.from(q.table).upsert(q.row));
        if (r.error) { if (!refused(r.error)) throw Object.assign(new Error(r.error.message), { code: r.error.code, status: r.status }); console.error('refusé', q.table, r.error.message); emit('refused'); setTimeout(load, 0); }
        queue.shift(); await saveQueue(); if (!queue.length) { online(true); emit('status'); }
      }
    } catch (e) { console.error('envoi', e.message); online(false); if (signedOut(e)) { const s = await db.auth.getSession(); if (!s.data.session && navigator.onLine) { status.connected = false; } } emit('status'); again(); } finally { sending = null; }
  })();
}
export { data, status, watch, start, login, logout, sync, put, remove };
