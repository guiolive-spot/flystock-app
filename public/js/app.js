// App shell: authentication gate, layout, router, reminders
import { configured, auth, onAuthStateChanged, googleSignIn, signOut, getRedirectResult } from './firebase.js';
import { state, startData, startViewerData, stopData, watchProfile, touchLogin, subscribe, isAdmin, isViewer, myDueStocks, loadArchived, archivedAreLoaded, ROLES } from './data.js';
import { esc, icons, showError, toast } from './ui.js';
import { renderDashboard } from './views/dashboard.js';
import { renderStocks } from './views/stocks.js';
import { renderStock } from './views/stock.js';
import { renderStockForm } from './views/forms.js';
import { renderNursery } from './views/nursery.js';
import { renderActivity } from './views/activity.js';
import { renderAdmin } from './views/admin.js';
import { renderImport } from './views/import.js';
import { renderProfile } from './views/profile.js';
import { renderLabels } from './views/labels.js';
import { renderCatalog } from './views/catalog.js';
import { renderRequests } from './views/requests.js';

const app = document.getElementById('app');
export let swRegistration = null;

// Shown in the profile page and sidebar, so you can tell which version a device is running
export const APP_VERSION = '2026.11.27.2';

if ('serviceWorker' in navigator) {
  // updateViaCache 'none': always ask the server for a newer sw.js
  navigator.serviceWorker.register('sw.js', { updateViaCache: 'none' }).then((r) => {
    swRegistration = r;
    r.update().catch(() => {});
  }).catch((e) => console.warn('SW', e));
  // When a new version of the app takes over, reload once so the new code is used straight away
  const hadController = !!navigator.serviceWorker.controller;
  navigator.serviceWorker.addEventListener('controllerchange', () => {
    if (!hadController) return; // first install: nothing old to replace
    try { if (sessionStorage.getItem('flystock-reloaded')) return; sessionStorage.setItem('flystock-reloaded', '1'); } catch { /* */ }
    location.reload();
  });
}

// ------------------------------------------------------------------ routes
const routes = [
  [/^\/$/, renderDashboard],
  [/^\/stocks$/, renderStocks],
  [/^\/stock\/([^/]+)$/, renderStock],
  [/^\/new$/, (el) => renderStockForm(el, null)],
  [/^\/edit\/([^/]+)$/, (el, id) => renderStockForm(el, id)],
  [/^\/nursery$/, renderNursery],
  [/^\/activity$/, renderActivity],
  [/^\/admin$/, renderAdmin, true],
  [/^\/import$/, renderImport, true],
  [/^\/requests$/, renderRequests, true],
  [/^\/me$/, renderProfile],
  [/^\/labels$/, renderLabels],
  // QR codes on labels point to #/c/<CODE>
  [/^\/c\/(.+)$/, (el, code) => {
    const want = decodeURIComponent(code).toLowerCase();
    const s = [...state.stocksById.values()].find((x) => (x.code || '').toLowerCase() === want);
    if (s) { location.replace(`#/stock/${s.id}`); return; }
    if (!archivedAreLoaded()) { el.innerHTML = '<div class="empty">Looking up…</div>'; loadArchived().then(route).catch(() => {}); return; }
    el.innerHTML = `<div class="empty">No stock with code <b>${esc(decodeURIComponent(code))}</b>.</div>`;
  }],
];

// Viewers only see the genotype catalog and their own copy requests
const viewerRoutes = [
  [/^\/$/, renderCatalog],
  [/^\/requests$/, renderRequests],
  [/^\/me$/, renderProfile],
];
const APP_ROLES = ['admin', 'user', 'viewer'];

let cleanup = null;
function currentPath() { return (location.hash.replace(/^#/, '').split('?')[0]) || '/'; }
export function queryParams() { return new URLSearchParams(location.hash.split('?')[1] || ''); }
export function navigate(path) { location.hash = path; }

function route() {
  if (!state.profile || !APP_ROLES.includes(state.profile.role)) return;
  if (!document.querySelector('main')) renderLayout();
  const path = currentPath();
  // Fresh <main> per page so event listeners from the previous page never pile up
  const old = document.querySelector('main');
  const main = old.cloneNode(false);
  old.replaceWith(main);
  if (typeof cleanup === 'function') { try { cleanup(); } catch { /* */ } }
  cleanup = null;
  updateNav(path);
  for (const [re, fn, adminOnly] of (isViewer() ? viewerRoutes : routes)) {
    const m = path.match(re);
    if (m) {
      if (adminOnly && !isAdmin()) { main.innerHTML = '<div class="empty">Admins only.</div>'; return; }
      if (!state.loaded) { main.innerHTML = `<div class="empty">Loading ${isViewer() ? 'catalog' : 'stocks'}…</div>`; return; }
      try { cleanup = fn(main, ...m.slice(1)); } catch (e) { showError(e); }
      window.scrollTo(0, 0);
      return;
    }
  }
  main.innerHTML = '<div class="empty">Page not found. <a href="#/">Go home</a></div>';
}
window.addEventListener('hashchange', route);

// Views re-render themselves on data changes via this helper
export function live(render) {
  render();
  return subscribe(() => render());
}

// ------------------------------------------------------------------ layout
const NAV = [
  ['/', 'Home', 'home'],
  ['/stocks', 'Stocks', 'vial'],
  ['/nursery', 'Nursery', 'nursery'],
  ['/activity', 'Activity', 'activity'],
  ['/requests', 'Requests', 'inbox', true],
  ['/admin', 'Admin', 'settings', true],
  ['/import', 'Import', 'upload', true, true],
];
const VIEWER_NAV = [
  ['/', 'Catalog', 'vial'],
  ['/requests', 'My requests', 'inbox'],
  ['/me', 'Me', 'admin'],
];

function renderLayout() {
  const p = state.profile;
  const nav = isViewer() ? VIEWER_NAV : NAV;
  const navLinks = (mobile) => nav.filter(([href, , , a, sideOnly]) => (!a || isAdmin()) && !(mobile && sideOnly)
    // the phone's bottom bar has room for 5 items: admins reach Requests from the Admin page there
    && !(mobile && href === '/requests' && isAdmin())).map(([href, label, icon]) =>
    `<a href="#${href}" data-path="${href}">${icons[icon]}<span>${label}</span><span class="badge count" data-badge="${href}" hidden></span></a>`).join('')
    + (mobile && !isAdmin() && !isViewer() ? `<a href="#/me" data-path="/me">${icons.admin}<span>Me</span></a>` : '');
  app.innerHTML = `
    <div class="layout">
      <aside class="sidebar">
        <div class="brand"><img src="icons/icon.svg" alt=""><div>FlyStock<small data-labname>${esc(state.settings.labName)}</small></div></div>
        <nav class="nav">${navLinks(false)}</nav>
        <a class="me" href="#/me" style="text-decoration:none;color:inherit">
          ${p.photoURL ? `<img class="avatar" src="${esc(p.photoURL)}" alt="" referrerpolicy="no-referrer">` : '<span class="avatar"></span>'}
          <div style="min-width:0"><div style="font-weight:600;overflow:hidden;text-overflow:ellipsis;white-space:nowrap">${esc(p.name)}</div>
          <div class="small muted">${esc(ROLES[p.role] || p.role)}</div><div class="small muted" style="opacity:.7">v${APP_VERSION}</div></div>
        </a>
      </aside>
      <div>
        <header class="topbar">
          <div class="brand"><img src="icons/icon.svg" alt=""><div>FlyStock</div></div>
          <span class="spacer"></span>
          <a href="#/me" aria-label="My profile">${p.photoURL ? `<img class="avatar" src="${esc(p.photoURL)}" alt="" referrerpolicy="no-referrer">` : icons.admin}</a>
        </header>
        <main></main>
      </div>
      <nav class="bottomnav">${navLinks(true)}</nav>
    </div>`;
}

function updateNav(path) {
  document.querySelectorAll('[data-path]').forEach((a) => {
    const p = a.dataset.path;
    a.classList.toggle('active', p === '/' ? path === '/' : path.startsWith(p) || (p === '/stocks' && /^\/(stock|new|edit)/.test(path)) || (p === '/admin' && path === '/import' && window.innerWidth <= 760));
  });
}

function updateBadges() {
  if (isViewer()) { document.querySelectorAll('[data-labname]').forEach((e) => { e.textContent = state.settings.labName; }); return; }
  const due = myDueStocks().length;
  const nursery = state.stocks.filter((s) => s.status === 'nursery').length;
  const pending = state.users.filter((u) => u.role === 'pending').length;
  const set = (key, n) => document.querySelectorAll(`[data-badge="${key}"]`).forEach((b) => { b.hidden = !n; b.textContent = n; });
  set('/', due); set('/nursery', nursery);
  set('/requests', isAdmin() ? state.pendingRequests : 0);
  // on phones the Requests item is reached via Admin, so count both there
  set('/admin', isAdmin() ? pending + (window.innerWidth <= 760 ? state.pendingRequests : 0) : 0);
  document.querySelectorAll('[data-labname]').forEach((e) => { e.textContent = state.settings.labName; });
  if ('setAppBadge' in navigator) { (due ? navigator.setAppBadge(due) : navigator.clearAppBadge()).catch(() => {}); }
}

// Local reminder (once a day) when the app is opened and something needs flipping
function dailyLocalReminder() {
  const due = myDueStocks();
  if (!due.length || !('Notification' in window) || Notification.permission !== 'granted') return;
  const key = `flystock-reminded-${new Date().toDateString()}`;
  try { if (localStorage.getItem(key)) return; localStorage.setItem(key, '1'); } catch { /* */ }
  const body = due.slice(0, 6).map((s) => s.code).join(', ') + (due.length > 6 ? '…' : '');
  const opts = { body, icon: 'icons/icon-192.png', tag: 'flystock-due', data: { link: './#/?due=1' } };
  if (swRegistration) swRegistration.showNotification(`${due.length} stock(s) need flipping`, opts);
  else new Notification(`${due.length} stock(s) need flipping`, opts);
}

// ------------------------------------------------------------------ auth screens
function renderLogin(error) {
  app.innerHTML = `
    <div class="login"><div class="card">
      <img src="icons/icon.svg" alt="">
      <h1>FlyStock</h1>
      <p class="muted">Drosophila stock manager. Sign in with your Google account to continue.</p>
      ${error ? `<p class="badge danger" style="white-space:normal">${esc(error)}</p>` : ''}
      <button class="btn primary gbtn" id="signin">
        <svg viewBox="0 0 48 48" width="18" height="18"><path fill="#FFC107" d="M43.6 20.5H42V20H24v8h11.3C33.7 32.7 29.2 36 24 36c-6.6 0-12-5.4-12-12s5.4-12 12-12c3.1 0 5.8 1.2 7.9 3.1l5.7-5.7C34 6.1 29.3 4 24 4 12.9 4 4 12.9 4 24s8.9 20 20 20 20-8.9 20-20c0-1.3-.1-2.4-.4-3.5z"/><path fill="#FF3D00" d="M6.3 14.7l6.6 4.8C14.7 15.1 19 12 24 12c3.1 0 5.8 1.2 7.9 3.1l5.7-5.7C34 6.1 29.3 4 24 4 16.3 4 9.7 8.3 6.3 14.7z"/><path fill="#4CAF50" d="M24 44c5.2 0 9.9-2 13.4-5.2l-6.2-5.2C29.2 35.1 26.7 36 24 36c-5.2 0-9.6-3.3-11.3-8l-6.5 5C9.5 39.6 16.2 44 24 44z"/><path fill="#1976D2" d="M43.6 20.5H42V20H24v8h11.3c-.8 2.2-2.2 4.2-4.1 5.6l6.2 5.2C37 39.2 44 34 44 24c0-1.3-.1-2.4-.4-3.5z"/></svg>
        Sign in with Google
      </button>
    </div></div>`;
  document.getElementById('signin').onclick = () => googleSignIn().catch((e) => renderLogin(e.message));
}

function renderWaiting(profile) {
  const disabled = profile.role === 'disabled';
  app.innerHTML = `
    <div class="login"><div class="card">
      <img src="icons/icon.svg" alt="">
      <h1>${disabled ? 'Access disabled' : 'Waiting for approval'}</h1>
      <p class="muted">${disabled
        ? 'Your access to FlyStock has been disabled by an administrator.'
        : `Hi ${esc(profile.name)}! Your account (<b>${esc(profile.email)}</b>) was registered. An administrator must approve it before you can see the stocks. This page will update automatically.`}</p>
      <button class="btn gbtn" id="signout">Sign out</button>
    </div></div>`;
  document.getElementById('signout').onclick = () => signOut(auth);
}

function renderNotConfigured() {
  app.innerHTML = `<div class="login"><div class="card"><img src="icons/icon.svg" alt=""><h1>FlyStock is not configured</h1>
    <p class="muted">Edit <code>public/config.js</code> and paste your Firebase project's web configuration. See README.md.</p></div></div>`;
}

// ------------------------------------------------------------------ boot
let unsubProfile = null;
let unsubBadges = null;
let reminded = false;

if (!configured) {
  renderNotConfigured();
} else {
  getRedirectResult(auth).catch((e) => renderLogin(e.message));
  onAuthStateChanged(auth, (user) => {
    unsubProfile?.(); unsubProfile = null;
    unsubBadges?.(); unsubBadges = null;
    stopData();
    state.authUser = user; state.profile = null; state.loaded = false; reminded = false;
    if (!user) { renderLogin(); return; }
    app.innerHTML = '<div class="splash"><p>Signing in…</p></div>';
    let first = true;
    unsubProfile = watchProfile(user, (profile, err) => {
      if (err) { renderLogin(`Could not load your profile: ${err.message}`); return; }
      const prevRole = state.profile?.role;
      state.profile = profile;
      if (!APP_ROLES.includes(profile.role)) { stopData(); state.loaded = false; renderWaiting(profile); return; }
      if (first) { first = false; touchLogin(user); }
      if (prevRole !== profile.role || !document.querySelector('main')) {
        if (prevRole && prevRole !== profile.role) toast(`Your role is now: ${ROLES[profile.role] || profile.role}`);
        state.loaded = false;
        renderLayout();
        if (profile.role === 'viewer') startViewerData(); else startData();
        unsubBadges?.();
        unsubBadges = subscribe(() => {
          updateBadges();
          if (state.loaded && !reminded) { reminded = true; if (!isViewer()) dailyLocalReminder(); route(); }
        });
        route();
      }
    });
  });
}

export function logout() { return signOut(auth); }
