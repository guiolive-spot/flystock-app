import { state, updateMyPrefs, addPushToken, myDueStocks, ROLES, isViewer } from '../data.js';
import { esc, icons, options, toast, showError, fmtDate } from '../ui.js';
import { enablePush, config } from '../firebase.js';
import { logout, swRegistration, APP_VERSION } from '../app.js';

export function renderProfile(el) {
  const p = state.profile;
  const perm = 'Notification' in window ? Notification.permission : 'unsupported';
  const mine = state.stocks.filter((s) => s.ownerUid === state.authUser.uid && s.status !== 'archived');
  el.innerHTML = `
    <div class="page-head"><div class="grow"><h1>My profile</h1></div>
      <button class="btn" id="logout">${icons.logout}Sign out</button></div>
    <p class="small muted" style="margin:-8px 0 12px">FlyStock version ${APP_VERSION}</p>
    <div class="card" style="display:flex;gap:12px;align-items:center">
      ${p.photoURL ? `<img class="avatar" style="width:56px;height:56px" src="${esc(p.photoURL)}" alt="" referrerpolicy="no-referrer">` : ''}
      <div><b>${esc(p.name)}</b><div class="muted small">${esc(p.email)}</div>
      <span class="badge ${p.role === 'admin' ? 'ok' : 'info'}">${esc(ROLES[p.role] || p.role)}</span>
      <span class="small muted">${isViewer() ? '' : `· responsible for ${mine.length} living stock(s) `}· member since ${fmtDate(p.createdAt)}</span></div>
    </div>
    ${isViewer() ? `<div class="card small muted">As a viewer you can browse the lab's genotype catalog and request copies.
      If you need more access, ask the lab's PI or stock manager.</div>` : ''}

    <form class="card" id="prefs" ${isViewer() ? 'hidden' : ''}>
      <h3>${icons.bell} Flip reminders</h3>
      <div class="form-grid">
        <label class="field"><span>Remind me about</span>
          <select name="notify">${options([['mine', 'Stocks I am responsible for'], ['all', 'All lab stocks'], ['none', 'Nothing (no reminders)']], p.notify || 'mine')}</select></label>
        <label class="field" style="display:flex;gap:8px;align-items:center;margin-top:22px">
          <input type="checkbox" name="emailNotify" ${p.emailNotify ? 'checked' : ''} ${state.settings.emailNotifications ? '' : 'disabled'}>
          Daily e-mail summary ${state.settings.emailNotifications ? '' : '<span class="small muted">(not enabled by the admin)</span>'}</label>
      </div>
      <div class="btn-row" style="margin-top:12px"><button class="btn primary" type="submit">Save preferences</button></div>
      <hr style="border:0;border-top:1px solid var(--border);margin:16px 0">
      <p class="small">Notifications on this device: <b id="perm">${perm}</b></p>
      <div class="btn-row">
        <button class="btn" type="button" id="enable">Enable notifications on this device</button>
        <button class="btn" type="button" id="test">Send test notification</button>
      </div>
      <p class="small muted">${config.vapidKey
        ? 'Push is configured: you will get a daily reminder even when the app is closed.'
        : 'Reminders are shown when you open the app. (Ask the admin to configure push to get them even when the app is closed.)'}
        On iPhone, first use Share → “Add to Home Screen”, then open FlyStock from the home screen.</p>
    </form>`;

  el.querySelector('#logout').onclick = () => logout();
  el.querySelector('#prefs').addEventListener('submit', async (e) => {
    e.preventDefault();
    const f = e.target;
    try { await updateMyPrefs({ notify: f.notify.value, emailNotify: f.emailNotify.checked }); toast('Preferences saved ✓'); }
    catch (err) { showError(err); }
  });
  el.querySelector('#enable').onclick = async () => {
    try {
      if (!('Notification' in window)) throw new Error('This browser does not support notifications.');
      const r = await Notification.requestPermission();
      el.querySelector('#perm').textContent = r;
      if (r !== 'granted') throw new Error('Permission was not granted. Check the browser/site settings.');
      if (config.vapidKey) {
        const reg = swRegistration || await navigator.serviceWorker.ready;
        const token = await enablePush(reg);
        await addPushToken(token);
        toast('Push notifications enabled on this device ✓');
      } else toast('Notifications enabled ✓');
    } catch (err) { showError(err); }
  };
  el.querySelector('#test').onclick = async () => {
    try {
      if (Notification.permission !== 'granted') throw new Error('Enable notifications first.');
      const n = myDueStocks().length;
      const reg = swRegistration || await navigator.serviceWorker.ready;
      await reg.showNotification('FlyStock test', { body: n ? `${n} stock(s) need flipping now.` : 'Notifications work! Nothing to flip right now.', icon: 'icons/icon-192.png', data: { link: './#/' } });
    } catch (err) { showError(err); }
  };
}
