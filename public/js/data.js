// Data layer: live state + all operations on stocks, users and settings
import {
  db, collection, doc, getDoc, setDoc, updateDoc, deleteDoc, onSnapshot, query, where, orderBy,
  limit, runTransaction, serverTimestamp, Timestamp, writeBatch, getDocs, arrayUnion, getDocsFromCache, startAfter,
} from './firebase.js';
import { DAY, toDate, toast } from './ui.js';

export const DEFAULT_SETTINGS = {
  labName: 'My Fly Lab',
  codePrefix: 'DM',          // stock codes look like DM-0001; copies DM-0001.1, DM-0001.2 …
  codeDigits: 4,
  // Default flip interval (days) by temperature
  intervals: { '18': 28, '21': 21, '25': 14, '29': 10 },
  defaultTemperature: 25,
  nurseryFlipDays: 7,        // stocks in the nursery are checked/flipped more often
  dueSoonDays: 2,            // "due soon" window
  locations: ['Incubator 1 (25 °C)', 'Incubator 2 (18 °C)', 'Bench rack', 'Nursery'],
  nurseryLocation: 'Nursery',
  emailNotifications: false, // needs the Firebase "Trigger Email" extension
  requestEmails: '',         // who gets copy-request e-mails (comma separated); empty = all admins
};

export const ROLES = {
  admin: 'Admin (PI / IT / stock manager)',
  user: 'User',
  viewer: 'Viewer',
  pending: 'Pending approval',
  disabled: 'Disabled',
};

export const STATUS = {
  active: { label: 'Active', cls: 'ok' },
  nursery: { label: 'In nursery', cls: 'nursery' },
  archived: { label: 'Archived', cls: '' },
};
export const KINDS = { lab: 'Lab stock', personal: 'Personal / student copy' };
export const HEALTH = {
  good: 'Good', weak: 'Weak / few flies', contaminated: 'Contaminated (mold/bacteria)',
  mites: 'Mites', dry: 'Food dried out', lost_marker: 'Marker/phenotype lost?', other: 'Other problem',
};

export const state = {
  authUser: null,
  profile: null,
  settings: { ...DEFAULT_SETTINGS },
  stocks: [],
  stocksById: new Map(),
  users: [],
  catalog: [],          // viewers: genotype-only list of lab stocks
  pendingRequests: 0,   // admins: copy requests waiting for an answer
  loaded: false,
};

const listeners = new Set();
export function subscribe(fn) { listeners.add(fn); return () => listeners.delete(fn); }
function emit() { listeners.forEach((fn) => fn(state)); }

let unsubs = [];
export function stopData() { unsubs.forEach((u) => u()); unsubs = []; }

// ---------------------------------------------------------------- stock sync (read-saving)
// Firestore bills one read per document returned. Instead of downloading every stock each time
// the app opens, each device keeps its copy (Firestore offline cache) and only asks the server for
// stocks changed since its last visit. Archived stocks are only downloaded when someone asks for them.
// Deleted stocks are kept as tiny "tombstones" (status 'deleted') so other devices learn about deletions.
const known = new Map();      // every stock document this device knows (incl. archived / tombstones)
let archivedLoaded = false;
const FULL_RELOAD_DAYS = 7;   // self-healing: full download at most once a week per device
const OVERLAP_MS = 10 * 60000;

const syncKey = () => `flystock-sync:${db.app.options.projectId}:${state.authUser?.uid}`;
function readMarker() { try { return JSON.parse(localStorage.getItem(syncKey()) || 'null'); } catch { return null; } }
function writeMarker(m) { try { localStorage.setItem(syncKey(), JSON.stringify(m)); } catch { /* private mode */ } }

const isLive = (s) => s.status === 'active' || s.status === 'nursery';
function upsertDoc(d) { known.set(d.id, { id: d.id, ...d.data() }); }
function rebuild() {
  const visible = [...known.values()].filter((s) => s.status !== 'deleted');
  state.stocks = visible.filter((s) => isLive(s) || (archivedLoaded && s.status === 'archived'));
  state.stocksById = new Map(visible.map((s) => [s.id, s]));
}
function maxUpdated(snapDocs) {
  let m = 0;
  for (const d of snapDocs) {
    if (d.metadata?.hasPendingWrites) continue;
    const t = d.get('updatedAt');
    if (t?.toMillis) m = Math.max(m, t.toMillis());
  }
  return m;
}
/** How the stocks were loaded this session: 'full' or 'delta', and how many came from the server */
export const syncStats = { mode: '', serverDocs: 0, reason: '' };

async function startStockSync(onReady) {
  const col = collection(db, 'stocks');
  known.clear(); archivedLoaded = false;
  let marker = readMarker();
  let reason = !marker ? 'first visit on this device' : (Date.now() - (marker.fullAt || 0)) > FULL_RELOAD_DAYS * DAY ? 'weekly refresh' : '';
  if (!reason) {
    try {
      const cached = await getDocsFromCache(col);
      cached.docs.forEach(upsertDoc);
      // Local copy incomplete (e.g. browser data cleared)? Compare the TOTAL number of stock documents:
      // deletions are tombstones and archived stocks stay cached, so this number never shrinks legitimately
      // (another open tab may already have applied newer changes to the shared copy).
      if (cached.size < (marker.total || 0)) reason = `device copy incomplete (${cached.size} of ${marker.total})`;
    } catch (e) { reason = `device copy unreadable (${e.code || e.message})`; }
  }
  const full = !!reason;
  syncStats.reason = reason;
  if (full) {
    known.clear();
    const snap = await getDocs(query(col, where('status', 'in', ['active', 'nursery'])));
    snap.docs.forEach(upsertDoc);
    marker = { lastSync: maxUpdated(snap.docs), fullAt: Date.now(), total: snap.size };
    writeMarker(marker);
    syncStats.mode = 'full'; syncStats.serverDocs = snap.size;
  } else {
    syncStats.mode = 'delta';
  }
  rebuild();
  const since = Timestamp.fromMillis(Math.max(0, (marker.lastSync || 0) - OVERLAP_MS));
  let first = true;
  const unsub = onSnapshot(query(col, where('updatedAt', '>', since)), (snap) => {
    // 'removed' only means "left this query window" (e.g. a pending local write) – never a deletion
    snap.docChanges().forEach((ch) => { if (ch.type !== 'removed') upsertDoc(ch.doc); });
    if (first && syncStats.mode === 'delta') syncStats.serverDocs = snap.size;
    const cur = readMarker() || marker;
    writeMarker({ ...cur, lastSync: Math.max(cur.lastSync || 0, maxUpdated(snap.docs)), total: known.size });
    rebuild();
    if (first) { first = false; onReady(); } else emit();
  }, (e) => { console.error('stocks', e); if (first) { first = false; onReady(); } });
  unsubs.push(unsub);
}

/** Download archived stocks (only when someone asks to see them) */
export async function loadArchived() {
  if (archivedLoaded) return;
  const snap = await getDocs(query(collection(db, 'stocks'), where('status', '==', 'archived')));
  snap.docs.forEach(upsertDoc);
  archivedLoaded = true;
  const m = readMarker(); if (m) writeMarker({ ...m, total: Math.max(m.total || 0, known.size) });
  rebuild(); emit();
}
export const archivedAreLoaded = () => archivedLoaded;

/** Fetch one stock that is not in memory (e.g. an archived stock opened from a link) */
export async function fetchStock(id) {
  const d = await getDoc(doc(db, 'stocks', id));
  if (d.exists()) { upsertDoc(d); rebuild(); emit(); }
  return state.stocksById.get(id) || null;
}

/** Every stock this device knows (incl. archived & deleted) – for code uniqueness checks */
export const allKnownStocks = () => [...known.values()];

// ---------------------------------------------------------------- viewer catalog
// Firestore rules work per document, so viewers cannot be shown "only some fields" of a stock.
// Instead admins' devices keep a separate genotype-only copy of every living lab stock in "catalog".
export const CATALOG_VERSION = 1;
const CATALOG_FIELDS = ['code', 'name', 'genotype', 'chromosomes', 'balancers', 'markers'];
export function catalogEntry(st) {
  if (!st || (st.kind || 'lab') !== 'lab' || !isLive(st)) return null;
  const o = {};
  CATALOG_FIELDS.forEach((k) => { o[k] = st[k] ?? ''; });
  return o;
}
const sameEntry = (a, b) => JSON.stringify(a) === JSON.stringify(b);

// Make problems visible to the admin instead of failing silently
function catalogError(e) {
  console.error('catalog', e);
  toast(`Could not publish the viewer catalog: ${e?.code === 'permission-denied'
    ? 'permission denied. Deploy the latest firestore.rules (firebase deploy --only hosting,firestore).'
    : (e?.message || e)}`, 'error');
}

/** Admins: make the catalog match the living lab stocks (first run, or the Admin page button). */
export async function syncCatalog() {
  if (!isAdmin()) return 0;
  const existing = new Map((await getDocs(collection(db, 'catalog'))).docs.map((d) => [d.id, d.data()]));
  const ops = [];
  for (const st of known.values()) {
    const want = catalogEntry(st);
    const have = existing.get(st.id);
    const strip = have ? Object.fromEntries(CATALOG_FIELDS.map((k) => [k, have[k] ?? ''])) : null;
    if (want && !sameEntry(want, strip)) ops.push(['set', st.id, want]);
    existing.delete(st.id);
  }
  for (const id of existing.keys()) {
    const st = known.get(id);
    if (!st || !catalogEntry(st)) ops.push(['delete', id]);
  }
  for (let i = 0; i < ops.length; i += 400) {
    const b = writeBatch(db);
    ops.slice(i, i + 400).forEach(([op, id, data]) => (op === 'set'
      ? b.set(doc(db, 'catalog', id), { ...data, updatedAt: serverTimestamp() })
      : b.delete(doc(db, 'catalog', id))));
    await b.commit();
  }
  if (state.settings.catalogVersion !== CATALOG_VERSION) await saveSettings({ catalogVersion: CATALOG_VERSION });
  return ops.length;
}

// ---------------------------------------------------------------- permissions
export const role = () => state.profile?.role;
export const isViewer = () => role() === 'viewer';
export const isOwnPersonal = (st) => !!st && st.kind === 'personal' && st.ownerUid === state.authUser?.uid;
/**
 * What the signed-in person may do with a stock. Mirrors firestore.rules (which is what really enforces it).
 * actions: view, note, copy, label, create, flip, move, edit, nursery, health, archive, delete
 */
export function can(action, st) {
  if (isAdmin()) return true;
  if (role() !== 'user') return false;
  if (['view', 'note', 'copy', 'label', 'create'].includes(action)) return true;
  return isOwnPersonal(st);
}

// Show our own changes immediately (also offline); the server copy replaces them when it arrives.
function applyLocal(id, data, replace) {
  const resolved = {};
  for (const [k, v] of Object.entries(data)) {
    if (v && typeof v === 'object' && v._methodName === 'serverTimestamp') resolved[k] = Timestamp.now();
    else resolved[k] = v;
  }
  known.set(id, { ...(replace ? {} : known.get(id) || {}), id, ...resolved });
}
function stockBatch() {
  const b = writeBatch(db);
  const local = [];
  return {
    set(ref, data, opts) { b.set(ref, data, opts); if (ref.parent.id === 'stocks') local.push([ref.id, data, !opts?.merge]); return this; },
    update(ref, data) { b.update(ref, data); if (ref.parent.id === 'stocks') local.push([ref.id, data, false]); return this; },
    async commit() {
      const ids = [...new Set(local.map(([id]) => id))];
      const before = new Map(ids.map((id) => [id, catalogEntry(known.get(id))]));
      local.forEach(([id, d, r]) => applyLocal(id, d, r));
      if (isAdmin()) {
        for (const id of ids) {
          const after = catalogEntry(known.get(id));
          if (sameEntry(before.get(id), after)) continue;
          if (after) b.set(doc(db, 'catalog', id), { ...after, updatedAt: serverTimestamp() });
          else b.delete(doc(db, 'catalog', id));
        }
      }
      if (local.length) { rebuild(); emit(); }
      try { await b.commit(); } catch (e) {
        // undo the optimistic change by re-reading the server copy
        for (const [id] of local) {
          try { const d = await getDoc(doc(db, 'stocks', id)); if (d.exists()) upsertDoc(d); else known.delete(id); } catch { /* offline */ }
        }
        rebuild(); emit();
        throw e;
      }
    },
  };
}

export function startData() {
  stopData();
  let gotStocks = false, gotUsers = false;
  const ready = () => { if (gotStocks && gotUsers && !state.loaded) { state.loaded = true; } emit(); };
  startStockSync(() => { gotStocks = true; ready(); }).catch((e) => { console.error('sync', e); gotStocks = true; ready(); });
  unsubs.push(onSnapshot(collection(db, 'users'), (snap) => {
    state.users = snap.docs.map((d) => ({ id: d.id, ...d.data() }))
      .sort((a, b) => (a.name || a.email || '').localeCompare(b.name || b.email || ''));
    gotUsers = true; ready();
  }, (e) => console.error('users', e)));
  settingsLoaded = false;
  // includeMetadataChanges: also hear "confirmed by the server" when nothing changed (needed for the catalog check)
  unsubs.push(onSnapshot(doc(db, 'settings', 'lab'), { includeMetadataChanges: true }, (snap) => {
    state.settings = { ...DEFAULT_SETTINGS, ...(snap.data() || {}) };
    if (!snap.metadata.fromCache) settingsLoaded = true;
    emit();
  }, (e) => console.error('settings', e)));
  if (isAdmin()) {
    unsubs.push(onSnapshot(query(collection(db, 'requests'), where('status', '==', 'pending')), (snap) => {
      state.pendingRequests = snap.size; emit();
    }, (e) => console.error('requests', e)));
    // First time after the roles update: build the viewers' catalog from the existing stocks
    let catalogChecked = false;
    const stopCheck = subscribe(() => {
      if (catalogChecked || !state.loaded || !snapSettingsLoaded()) return;
      catalogChecked = true;
      if (state.settings.catalogVersion !== CATALOG_VERSION) syncCatalog().catch(catalogError);
    });
    unsubs.push(stopCheck);
  }
}
let settingsLoaded = false;
const snapSettingsLoaded = () => settingsLoaded;

/** Viewers: only the settings and the genotype catalog */
export function startViewerData() {
  stopData();
  unsubs.push(onSnapshot(doc(db, 'settings', 'lab'), (snap) => {
    state.settings = { ...DEFAULT_SETTINGS, ...(snap.data() || {}) };
    emit();
  }, (e) => console.error('settings', e)));
  unsubs.push(onSnapshot(collection(db, 'catalog'), (snap) => {
    state.catalog = snap.docs.map((d) => ({ id: d.id, ...d.data() }))
      .sort((a, b) => String(a.code).localeCompare(String(b.code), undefined, { numeric: true }));
    state.loaded = true;
    emit();
  }, (e) => { console.error('catalog', e); state.loaded = true; emit(); }));
}

// ---------------------------------------------------------------- profile / auth
/** Watch the signed-in user's own profile; creates it on first sign-in. */
export function watchProfile(authUser, cb) {
  const ref = doc(db, 'users', authUser.uid);
  let creating = false;
  return onSnapshot(ref, { includeMetadataChanges: true }, async (snap) => {
    // Wait until the server has confirmed the profile: security rules read the server copy
    if (snap.metadata.hasPendingWrites) return;
    if (!snap.exists()) {
      if (snap.metadata.fromCache) return; // not known yet – wait for the server answer
      if (creating) return;
      creating = true;
      const base = {
        email: authUser.email, name: authUser.displayName || authUser.email,
        photoURL: authUser.photoURL || '', createdAt: serverTimestamp(), lastLogin: serverTimestamp(),
        notify: 'mine', emailNotify: false,
      };
      // Try as bootstrap admin first (allowed only for e-mails listed in firestore.rules), else pending.
      try { await setDoc(ref, { ...base, role: 'admin', notify: 'all' }); }
      catch { try { await setDoc(ref, { ...base, role: 'pending' }); } catch (e) { cb(null, e); } }
      return;
    }
    cb({ id: snap.id, ...snap.data() });
  }, (e) => cb(null, e));
}

export async function touchLogin(authUser) {
  try {
    await updateDoc(doc(db, 'users', authUser.uid), {
      lastLogin: serverTimestamp(), name: authUser.displayName || authUser.email, photoURL: authUser.photoURL || '',
    });
  } catch { /* ignore */ }
}

export const isAdmin = () => state.profile?.role === 'admin';
export const me = () => ({ uid: state.authUser?.uid, name: state.profile?.name || state.authUser?.displayName || state.authUser?.email });
export const userName = (uid) => state.users.find((u) => u.id === uid)?.name || '';
export const activeUsers = () => state.users.filter((u) => u.role === 'admin' || u.role === 'user');

// ---------------------------------------------------------------- flip logic
export function intervalFor(temperature) {
  const iv = state.settings.intervals || {};
  return Number(iv[String(temperature)]) || Number(iv[String(state.settings.defaultTemperature)]) || 14;
}

export function effectiveInterval(stock) {
  return stock.status === 'nursery' ? Number(state.settings.nurseryFlipDays) || 7 : Number(stock.flipIntervalDays) || intervalFor(stock.temperature);
}

/** 'overdue' | 'today' | 'soon' | 'ok' | null */
export function dueStatus(stock, now = new Date()) {
  if (stock.status === 'archived') return null;
  const due = toDate(stock.nextFlipDue);
  if (!due) return 'overdue';
  const today = new Date(now); today.setHours(0, 0, 0, 0);
  const dueDay = new Date(due); dueDay.setHours(0, 0, 0, 0);
  const days = Math.round((dueDay - today) / DAY);
  if (days < 0) return 'overdue';
  if (days === 0) return 'today';
  if (days <= (Number(state.settings.dueSoonDays) || 2)) return 'soon';
  return 'ok';
}

export const DUE_LABEL = { overdue: 'Overdue', today: 'Flip today', soon: 'Due soon', ok: 'OK' };
export const DUE_CLASS = { overdue: 'danger', today: 'warn', soon: 'warn', ok: 'ok' };

/** Stocks the current user should be reminded about, according to their notify preference */
export function myDueStocks() {
  const pref = state.profile?.notify || 'mine';
  if (pref === 'none') return [];
  return state.stocks.filter((s) => {
    const st = dueStatus(s);
    if (!['overdue', 'today'].includes(st)) return false;
    return pref === 'all' || s.ownerUid === state.authUser?.uid;
  });
}

const ts = (d) => Timestamp.fromDate(d instanceof Date ? d : toDate(d));
const addDays = (d, n) => new Date(toDate(d).getTime() + n * DAY);

// ---------------------------------------------------------------- events (activity log)
function eventRef() { return doc(collection(db, 'events')); }
function eventData(stock, type, note = '', details = {}) {
  return {
    stockId: stock.id, stockCode: stock.code || '', stockName: stock.name || '',
    type, note: note || '', details, at: serverTimestamp(), by: me().uid, byName: me().name,
  };
}

export function watchStockEvents(stockId, n, cb) {
  const q = query(collection(db, 'events'), where('stockId', '==', stockId), orderBy('at', 'desc'), limit(n));
  return onSnapshot(q, (snap) => cb(snap.docs.map((d) => ({ id: d.id, ...d.data() })), snap.size >= n), (e) => { console.error(e); cb([], false); });
}

export function watchActivity(n, cb) {
  const q = query(collection(db, 'events'), orderBy('at', 'desc'), limit(n));
  return onSnapshot(q, (snap) => cb(snap.docs.map((d) => ({ id: d.id, ...d.data() })), snap.size >= n), (e) => { console.error(e); cb([], false); });
}

/** All events, oldest first, in pages (for backups) */
export async function getAllEvents(onProgress) {
  const out = [];
  let last = null;
  for (;;) {
    const base = [collection(db, 'events'), orderBy('at')];
    const q = last ? query(...base, startAfter(last), limit(1000)) : query(...base, limit(1000));
    const snap = await getDocs(q);
    snap.docs.forEach((d) => out.push({ id: d.id, ...d.data() }));
    onProgress?.(out.length);
    if (snap.size < 1000) return out;
    last = snap.docs[snap.docs.length - 1];
  }
}

// ---------------------------------------------------------------- stock operations
function cleanStockInput(data) {
  const temperature = data.temperature === '' || data.temperature == null ? state.settings.defaultTemperature : Number(data.temperature);
  const owner = state.users.find((u) => u.id === data.ownerUid);
  return {
    name: data.name || '',
    genotype: data.genotype || '',
    kind: data.kind === 'personal' ? 'personal' : 'lab',
    source: data.source || '',
    sourceId: data.sourceId || '',
    chromosomes: data.chromosomes || '',
    balancers: data.balancers || '',
    markers: data.markers || '',
    tags: Array.isArray(data.tags) ? data.tags : String(data.tags || '').split(',').map((t) => t.trim()).filter(Boolean),
    location: data.location || '',
    position: data.position || '',
    temperature,
    flipIntervalDays: Number(data.flipIntervalDays) || intervalFor(temperature),
    vials: data.vials == null || data.vials === '' ? 2 : Number(data.vials),
    ownerUid: data.ownerUid || '',
    ownerName: owner?.name || '',
    // name of a responsible person who is not (yet) a FlyStock user, e.g. from an imported spreadsheet
    ownerHint: owner ? '' : (data.ownerHint || ''),
    legacyCode: data.legacyCode || '',
    notes: data.notes || '',
    health: data.health || 'good',
  };
}

export async function createStock(data, { parent = null, eventNote = '' } = {}) {
  if (!isAdmin()) data = { ...data, kind: 'personal', ownerUid: me().uid };
  const clean = cleanStockInput(data);
  const lastFlipped = data.lastFlipped ? toDate(data.lastFlipped) : new Date();
  const stockRef = doc(collection(db, 'stocks'));
  const evRef = eventRef();
  const s = state.settings;
  let code, created, parentCopyCount;
  await runTransaction(db, async (tx) => {
    if (parent) {
      const pRef = doc(db, 'stocks', parent.id);
      const pSnap = await tx.get(pRef);
      const n = (pSnap.data()?.copyCount || 0) + 1;
      code = `${pSnap.data().code}.${n}`;
      parentCopyCount = n;
      tx.update(pRef, { copyCount: n, updatedAt: serverTimestamp() });
    } else if (data.code) {
      code = data.code;  // imported with an existing code
    } else {
      const cRef = doc(db, 'counters', 'stocks');
      const cSnap = await tx.get(cRef);
      const n = (cSnap.data()?.next || 1);
      code = `${s.codePrefix}-${String(n).padStart(Number(s.codeDigits) || 4, '0')}`;
      tx.set(cRef, { next: n + 1 }, { merge: true });
    }
    const stock = {
      ...clean, code, status: 'active', copyCount: 0,
      parentId: parent?.id || '', parentCode: parent?.code || '',
      lastFlipped: ts(lastFlipped),
      nextFlipDue: ts(addDays(lastFlipped, clean.flipIntervalDays)),
      flipCount: 0,
      createdAt: serverTimestamp(), createdBy: me().uid, createdByName: me().name,
      updatedAt: serverTimestamp(), updatedBy: me().uid,
    };
    tx.set(stockRef, stock);
    if (isAdmin() && catalogEntry(stock)) tx.set(doc(db, 'catalog', stockRef.id), { ...catalogEntry(stock), updatedAt: serverTimestamp() });
    created = stock;
    tx.set(evRef, eventData({ id: stockRef.id, code, name: clean.name }, parent ? 'copied' : 'created', eventNote,
      parent ? { fromId: parent.id, fromCode: parent.code, owner: clean.ownerName, location: clean.location } : {}));
  });
  applyLocal(stockRef.id, created, true);
  if (parent) applyLocal(parent.id, { copyCount: parentCopyCount, updatedAt: Timestamp.now() }, false);
  rebuild(); emit();
  if (parent) {
    // also log on the parent's history
    await setDoc(eventRef(), eventData(parent, 'copy_made', eventNote, { toId: stockRef.id, toCode: code, owner: clean.ownerName, location: clean.location }));
  }
  return { id: stockRef.id, code };
}

export async function updateStock(stock, data, note = '') {
  if (!isAdmin()) data = { ...data, kind: 'personal', ownerUid: stock.ownerUid };
  const clean = cleanStockInput({ ...stock, ...data });
  const changed = {};
  for (const [k, v] of Object.entries(clean)) {
    if (JSON.stringify(v) !== JSON.stringify(stock[k] ?? (Array.isArray(v) ? [] : ''))) changed[k] = v;
  }
  if (!Object.keys(changed).length) return;
  if ('flipIntervalDays' in changed && stock.status !== 'nursery') {
    changed.nextFlipDue = ts(addDays(stock.lastFlipped || new Date(), clean.flipIntervalDays));
  }
  const batch = stockBatch();
  batch.update(doc(db, 'stocks', stock.id), { ...changed, updatedAt: serverTimestamp(), updatedBy: me().uid });
  const shown = Object.fromEntries(Object.entries(changed).filter(([k]) => !['nextFlipDue', 'ownerUid'].includes(k)).map(([k, v]) => [k, Array.isArray(v) ? v.join(', ') : v]));
  batch.set(eventRef(), eventData(stock, 'edited', note, shown));
  await batch.commit();
}

export async function flipStocks(stocks, { date = new Date(), vials = null, note = '' } = {}) {
  // Firestore batches are limited to 500 writes (2 per stock here)
  for (let i = 0; i < stocks.length; i += 200) {
    const batch = stockBatch();
    for (const s of stocks.slice(i, i + 200)) {
      const interval = effectiveInterval(s);
      const upd = {
        lastFlipped: ts(date), nextFlipDue: ts(addDays(date, interval)),
        flipCount: (s.flipCount || 0) + 1, lastFlippedBy: me().name,
        updatedAt: serverTimestamp(), updatedBy: me().uid,
      };
      if (vials != null && vials !== '') upd.vials = Number(vials);
      batch.update(doc(db, 'stocks', s.id), upd);
      batch.set(eventRef(), eventData(s, 'flipped', note, { date: date.toISOString().slice(0, 10), ...(upd.vials != null ? { vials: upd.vials } : {}) }));
    }
    await batch.commit();
  }
}

export async function moveStock(stock, { location, position, temperature, note }) {
  const temp = temperature === '' || temperature == null ? stock.temperature : Number(temperature);
  const changes = { location: location || '', position: position || '', temperature: temp };
  // Auto-adjust interval when the temperature changes and the interval was the default for the old temperature
  if (temp !== stock.temperature && Number(stock.flipIntervalDays) === intervalFor(stock.temperature)) {
    changes.flipIntervalDays = intervalFor(temp);
    if (stock.status !== 'nursery') changes.nextFlipDue = ts(addDays(stock.lastFlipped || new Date(), changes.flipIntervalDays));
  }
  const batch = stockBatch();
  batch.update(doc(db, 'stocks', stock.id), { ...changes, updatedAt: serverTimestamp(), updatedBy: me().uid });
  batch.set(eventRef(), eventData(stock, 'moved', note, {
    from: [stock.location, stock.position].filter(Boolean).join(' / ') + (stock.temperature != null ? ` (${stock.temperature} °C)` : ''),
    to: [changes.location, changes.position].filter(Boolean).join(' / ') + ` (${temp} °C)`,
  }));
  await batch.commit();
}

export async function sendToNursery(stock, { reason, note, flipped = true }) {
  const now = new Date();
  const s = state.settings;
  const upd = {
    status: 'nursery', health: reason || 'weak',
    nursery: {
      since: ts(now), reason: reason || 'weak', note: note || '', by: me().name,
      prevLocation: stock.location || '', prevPosition: stock.position || '', prevTemperature: stock.temperature ?? null,
    },
    nurseryCount: (stock.nurseryCount || 0) + 1,
    updatedAt: serverTimestamp(), updatedBy: me().uid,
  };
  if (s.nurseryLocation) upd.location = s.nurseryLocation;
  if (flipped) { upd.lastFlipped = ts(now); upd.flipCount = (stock.flipCount || 0) + 1; }
  upd.nextFlipDue = ts(addDays(flipped ? now : (stock.lastFlipped || now), Number(s.nurseryFlipDays) || 7));
  const batch = stockBatch();
  batch.update(doc(db, 'stocks', stock.id), upd);
  batch.set(eventRef(), eventData(stock, 'to_nursery', note, { reason: HEALTH[reason] || reason, flipped: flipped ? 'yes' : 'no' }));
  await batch.commit();
}

export async function returnFromNursery(stock, { note, restoreLocation = true }) {
  const n = stock.nursery || {};
  const upd = {
    status: 'active', health: 'good', nursery: null,
    updatedAt: serverTimestamp(), updatedBy: me().uid,
  };
  if (restoreLocation) {
    upd.location = n.prevLocation || stock.location || '';
    upd.position = n.prevPosition || stock.position || '';
    if (n.prevTemperature != null) upd.temperature = n.prevTemperature;
  }
  const interval = Number(stock.flipIntervalDays) || intervalFor(upd.temperature ?? stock.temperature);
  upd.nextFlipDue = ts(addDays(stock.lastFlipped || new Date(), interval));
  const days = n.since ? Math.round((Date.now() - toDate(n.since).getTime()) / DAY) : null;
  const batch = stockBatch();
  batch.update(doc(db, 'stocks', stock.id), upd);
  batch.set(eventRef(), eventData(stock, 'from_nursery', note, { daysInNursery: days, location: upd.location || '' }));
  await batch.commit();
}

export async function setHealth(stock, health, note) {
  const batch = stockBatch();
  batch.update(doc(db, 'stocks', stock.id), { health, updatedAt: serverTimestamp(), updatedBy: me().uid });
  batch.set(eventRef(), eventData(stock, 'health', note, { health: HEALTH[health] || health }));
  await batch.commit();
}

export async function archiveStock(stock, archived, note = '') {
  const batch = stockBatch();
  const upd = { status: archived ? 'archived' : 'active', updatedAt: serverTimestamp(), updatedBy: me().uid };
  if (!archived) upd.nextFlipDue = ts(addDays(new Date(), 0));
  batch.update(doc(db, 'stocks', stock.id), upd);
  batch.set(eventRef(), eventData(stock, archived ? 'archived' : 'restored', note));
  await batch.commit();
}

export async function addNote(stock, note) {
  await setDoc(eventRef(), eventData(stock, 'note', note));
}

export async function deleteStock(stock) {
  // Keep a tiny tombstone so every device's local copy learns about the deletion
  const batch = stockBatch();
  batch.set(doc(db, 'stocks', stock.id), {
    code: stock.code, kind: stock.kind || 'lab', ownerUid: stock.ownerUid || '', status: 'deleted',
    deletedAt: serverTimestamp(), deletedBy: me().name, updatedAt: serverTimestamp(), updatedBy: me().uid,
  });
  batch.set(eventRef(), eventData(stock, 'deleted', '', { genotype: stock.genotype }));
  await batch.commit();
}

// ---------------------------------------------------------------- users & settings
export async function setUserRole(uid, role) {
  const admins = state.users.filter((u) => u.role === 'admin');
  if (role !== 'admin' && admins.length === 1 && admins[0].id === uid) {
    throw new Error('There must be at least one admin. Promote someone else first.');
  }
  await updateDoc(doc(db, 'users', uid), { role, roleChangedAt: serverTimestamp(), roleChangedBy: me().name });
}

export async function updateMyPrefs(prefs) {
  await updateDoc(doc(db, 'users', state.authUser.uid), prefs);
}

export async function addPushToken(token) {
  await updateDoc(doc(db, 'users', state.authUser.uid), { fcmTokens: arrayUnion(token) });
}

export async function saveSettings(settings) {
  await setDoc(doc(db, 'settings', 'lab'), { ...state.settings, ...settings, updatedAt: serverTimestamp(), updatedBy: me().name });
}

export async function deleteUser(uid) {
  if (uid === state.authUser.uid) throw new Error('You cannot remove yourself.');
  await deleteDoc(doc(db, 'users', uid));
}

// ---------------------------------------------------------------- helpers
export function stockLabel(s) { return `${s.code}${s.name ? ' · ' + s.name : ''}`; }

export function childrenOf(stock) {
  return state.stocks.filter((s) => s.parentId === stock.id).sort((a, b) => a.code.localeCompare(b.code, undefined, { numeric: true }));
}

export function locationsInUse() {
  const set = new Set(state.settings.locations || []);
  state.stocks.forEach((s) => s.location && set.add(s.location));
  return [...set].sort();
}

export async function nextCodePreview() {
  const snap = await getDoc(doc(db, 'counters', 'stocks'));
  const n = snap.data()?.next || 1;
  return `${state.settings.codePrefix}-${String(n).padStart(Number(state.settings.codeDigits) || 4, '0')}`;
}

export async function codeExists(code) {
  return state.stocks.some((s) => s.code.toLowerCase() === code.toLowerCase())
    || !(await getDocs(query(collection(db, 'stocks'), where('code', '==', code), limit(1)))).empty;
}

/** Make sure the automatic code counter is above every existing code with the lab prefix */
export async function syncCounter() {
  const prefix = `${state.settings.codePrefix}-`;
  let max = 0;
  for (const s of allKnownStocks()) {
    if ((s.code || '').startsWith(prefix)) {
      const n = parseInt(s.code.slice(prefix.length), 10);
      if (!Number.isNaN(n) && /^\d+$/.test(s.code.slice(prefix.length))) max = Math.max(max, n);
    }
  }
  await runTransaction(db, async (tx) => {
    const ref = doc(db, 'counters', 'stocks');
    const cur = (await tx.get(ref)).data()?.next || 1;
    if (cur <= max) tx.set(ref, { next: max + 1 }, { merge: true });
  });
}

// ---------------------------------------------------------------- spreadsheet import
/**
 * Import many stocks at once (fast batched writes).
 * rows: objects already cleaned by the import page; `code` may be empty (→ generated).
 * Every stock gets an importId so the whole import can be undone.
 */
export async function importStocks(rows, { fileName = '', mapping = {}, onProgress } = {}) {
  const s = state.settings;
  const importRef = doc(collection(db, 'imports'));
  const used = new Set(allKnownStocks().map((x) => (x.code || '').toLowerCase()));
  rows.forEach((r) => r.code && used.add(r.code.toLowerCase()));
  const digits = Number(s.codeDigits) || 4;

  // Reserve codes for rows without one, skipping any code that already exists
  const needCodes = rows.filter((r) => !r.code);
  if (needCodes.length) {
    await runTransaction(db, async (tx) => {
      const ref = doc(db, 'counters', 'stocks');
      let n = (await tx.get(ref)).data()?.next || 1;
      for (const r of needCodes) {
        let code;
        do { code = `${s.codePrefix}-${String(n).padStart(digits, '0')}`; n++; } while (used.has(code.toLowerCase()));
        used.add(code.toLowerCase());
        r.code = code;
      }
      tx.set(ref, { next: n }, { merge: true });
    });
  }

  await setDoc(importRef, {
    fileName, at: serverTimestamp(), by: me().uid, byName: me().name, total: rows.length, imported: 0, status: 'running', mapping,
  });

  let done = 0;
  for (let i = 0; i < rows.length; i += 150) {
    const batch = stockBatch();
    for (const r of rows.slice(i, i + 150)) {
      const clean = cleanStockInput(r);
      const lastFlipped = r.lastFlipped ? toDate(r.lastFlipped) : new Date();
      const ref = doc(collection(db, 'stocks'));
      batch.set(ref, {
        ...clean, code: r.code, status: r.status === 'archived' ? 'archived' : 'active', copyCount: 0,
        parentId: '', parentCode: '', lastFlipped: ts(lastFlipped),
        nextFlipDue: ts(addDays(lastFlipped, clean.flipIntervalDays)), flipCount: 0, importId: importRef.id,
        createdAt: serverTimestamp(), createdBy: me().uid, createdByName: me().name,
        updatedAt: serverTimestamp(), updatedBy: me().uid,
      });
      batch.set(eventRef(), eventData({ id: ref.id, code: r.code, name: clean.name }, 'imported', fileName,
        clean.legacyCode ? { previousId: clean.legacyCode } : {}));
    }
    await batch.commit();
    done = Math.min(rows.length, i + 150);
    onProgress?.(done, rows.length);
  }
  await updateDoc(importRef, { imported: done, status: 'done' });
  await syncCounter().catch(() => {});
  return { importId: importRef.id, count: done };
}

export function watchImports(cb) {
  const q = query(collection(db, 'imports'), orderBy('at', 'desc'), limit(20));
  return onSnapshot(q, (snap) => cb(snap.docs.map((d) => ({ id: d.id, ...d.data() }))), (e) => { console.error(e); cb([]); });
}

/** Delete every stock created by one import (admin only) */
export async function undoImport(importId) {
  const snap = await getDocs(query(collection(db, 'stocks'), where('importId', '==', importId)));
  const docs = snap.docs;
  for (let i = 0; i < docs.length; i += 200) {
    const batch = stockBatch();
    docs.slice(i, i + 200).filter((d) => d.get('status') !== 'deleted').forEach((d) => batch.set(d.ref, {
      code: d.get('code'), status: 'deleted', importId, deletedAt: serverTimestamp(), deletedBy: me().name,
      updatedAt: serverTimestamp(), updatedBy: me().uid,
    }));
    await batch.commit();
  }
  await updateDoc(doc(db, 'imports', importId), { status: 'undone', undoneAt: serverTimestamp(), undoneBy: me().name });
  return docs.length;
}

// ---------------------------------------------------------------- copy requests (viewers → PI)
export async function createRequest(stocks, message = '') {
  const ref = doc(collection(db, 'requests'));
  await setDoc(ref, {
    requesterUid: state.authUser.uid,
    requesterName: state.profile?.name || state.authUser.displayName || '',
    requesterEmail: state.authUser.email || '',
    items: stocks.map((x) => ({ id: x.id, code: x.code || '', name: x.name || '', genotype: x.genotype || '' })),
    message: message || '',
    status: 'pending',
    emailed: false,
    createdAt: serverTimestamp(),
  });
  return ref.id;
}

/** The signed-in person's own requests (newest first) */
export function watchMyRequests(cb) {
  const q = query(collection(db, 'requests'), where('requesterUid', '==', state.authUser.uid));
  return onSnapshot(q, (snap) => cb(snap.docs.map((d) => ({ id: d.id, ...d.data() }))
    .sort((a, b) => (toDate(b.createdAt)?.getTime() || Date.now()) - (toDate(a.createdAt)?.getTime() || Date.now()))),
  (e) => { console.error(e); cb([]); });
}

/** Admins: latest requests */
export function watchRequests(cb) {
  const q = query(collection(db, 'requests'), orderBy('createdAt', 'desc'), limit(100));
  return onSnapshot(q, (snap) => cb(snap.docs.map((d) => ({ id: d.id, ...d.data() }))), (e) => { console.error(e); cb([]); });
}

/** Admins: answer a request. The e-mail script tells the requester. */
export async function answerRequest(id, status, reply = '') {
  await updateDoc(doc(db, 'requests', id), {
    status, reply: reply || '', handledBy: me().name, handledByEmail: state.authUser.email || '',
    handledAt: serverTimestamp(), requesterNotified: false,
  });
}
