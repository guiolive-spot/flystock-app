import { state, setUserRole, saveSettings, deleteUser, syncCounter, DEFAULT_SETTINGS, loadArchived } from '../data.js';
import { esc, options, toast, showError, fmtDate, confirmDialog, icons, toDate } from '../ui.js';
import { live } from '../app.js';
import { exportCSV } from './stocks.js';
import { downloadBackup, getAutoBackupStatus } from '../backup.js';

const ROLES = [['admin', 'Admin'], ['user', 'Lab member'], ['pending', 'Pending approval'], ['disabled', 'Disabled']];

export function renderAdmin(el) {
  el.innerHTML = `
    <div class="page-head"><div class="grow"><h1>Administration</h1></div></div>
    <div class="card"><h3>Users</h3>
      <p class="small muted">Anyone in the lab can sign in with Google; new accounts stay <b>pending</b> until you approve them here.
      Admins can manage users and settings and delete stocks. Lab members can add, edit, flip, copy and move stocks.</p>
      <div class="table-wrap" id="users"></div></div>
    <div class="card" id="backup-card"><h3>Backups</h3>
      <div id="autobackup" class="small muted">Checking automatic backup…</div>
      <div class="btn-row" style="margin-top:10px">
        <button class="btn primary" id="dl-backup">${icons.download}Download full backup (Excel)</button>
      </div>
      <p class="small muted" id="backup-msg">The Excel file has every stock (including archived), the full history and the member list.
        It can be restored through <a href="#/import">Import</a> (choose “Keep the codes from my spreadsheet”).</p>
    </div>
    <form class="card" id="settings"></form>
    <div class="card"><h3>Import / export</h3>
      <p class="small muted">Bring your existing stock spreadsheet (Excel or CSV, any layout) into FlyStock, or export everything.</p>
      <div class="btn-row">
        <a class="btn primary" href="#/import">${icons.upload}Import a spreadsheet…</a>
        <button class="btn" id="exportall">${icons.download}Export all stocks (CSV)</button>
      </div>
    </div>`;

  // ---- users (live)
  const drawUsers = () => {
    el.querySelector('#users').innerHTML = `<table class="table"><thead><tr><th>User</th><th>Role</th><th class="hide-sm">Last login</th><th class="hide-sm">Stocks</th><th></th></tr></thead><tbody>
      ${[...state.users].sort((a, b) => (a.role === 'pending' ? -1 : 0) - (b.role === 'pending' ? -1 : 0)).map((u) => `
        <tr>
          <td><div style="display:flex;gap:8px;align-items:center">${u.photoURL ? `<img class="avatar" src="${esc(u.photoURL)}" alt="" referrerpolicy="no-referrer">` : '<span class="avatar"></span>'}
            <div><b>${esc(u.name)}</b>${u.id === state.authUser.uid ? ' <span class="badge">you</span>' : ''}<div class="small muted">${esc(u.email)}</div></div></div></td>
          <td><select data-role="${u.id}" style="min-width:150px">${options(ROLES, u.role)}</select>
            ${u.role === 'pending' ? `<button class="btn sm primary" data-approve="${u.id}" style="margin-top:4px">Approve</button>` : ''}</td>
          <td class="hide-sm small">${fmtDate(u.lastLogin, true)}</td>
          <td class="hide-sm">${state.stocks.filter((s) => s.ownerUid === u.id && s.status !== 'archived').length}</td>
          <td>${u.id !== state.authUser.uid ? `<button class="btn sm icon danger" data-del="${u.id}" title="Remove user">${icons.trash}</button>` : ''}</td>
        </tr>`).join('')}</tbody></table>`;
  };
  el.querySelector('#users').addEventListener('change', async (e) => {
    const uid = e.target.dataset.role;
    if (!uid) return;
    try { await setUserRole(uid, e.target.value); toast('Role updated ✓'); }
    catch (err) { showError(err); drawUsers(); }
  });
  el.querySelector('#users').addEventListener('click', async (e) => {
    const ap = e.target.closest('[data-approve]')?.dataset.approve;
    const del = e.target.closest('[data-del]')?.dataset.del;
    try {
      if (ap) { await setUserRole(ap, 'user'); toast('User approved ✓'); }
      if (del) {
        const u = state.users.find((x) => x.id === del);
        if (await confirmDialog('Remove user?', `Remove <b>${esc(u.name)}</b>? They can sign in again but will be pending approval. (To block someone, set the role to “Disabled” instead.)`, 'Remove', 'danger')) {
          await deleteUser(del); toast('User removed');
        }
      }
    } catch (err) { showError(err); }
  });

  // ---- settings (rendered once so typing is not interrupted)
  const s = state.settings;
  const form = el.querySelector('#settings');
  form.innerHTML = `
    <h3>Lab settings</h3>
    <div class="form-grid">
      <label class="field"><span>Lab name</span><input name="labName" value="${esc(s.labName)}"></label>
      <label class="field"><span>Stock code prefix</span><input name="codePrefix" value="${esc(s.codePrefix)}" pattern="[A-Za-z0-9]{1,8}" required>
        <small>Codes look like ${esc(s.codePrefix)}-0001; copies ${esc(s.codePrefix)}-0001.1</small></label>
      <label class="field"><span>Digits in code</span><input type="number" name="codeDigits" min="2" max="6" value="${s.codeDigits}"></label>
      <label class="field"><span>Default temperature (°C)</span><input type="number" step="0.5" name="defaultTemperature" value="${s.defaultTemperature}"></label>
      <label class="field full"><span>Flip interval by temperature</span>
        <input name="intervals" value="${esc(Object.entries(s.intervals || {}).map(([t, d]) => `${t}=${d}`).join(', '))}">
        <small>temperature=days, comma separated. e.g. 18=28, 25=14</small></label>
      <label class="field"><span>Nursery flip interval (days)</span><input type="number" min="1" name="nurseryFlipDays" value="${s.nurseryFlipDays}"></label>
      <label class="field"><span>Nursery location</span><input name="nurseryLocation" value="${esc(s.nurseryLocation)}"></label>
      <label class="field"><span>“Due soon” window (days)</span><input type="number" min="0" name="dueSoonDays" value="${s.dueSoonDays}"></label>
      <label class="field full"><span>Locations (one per line)</span><textarea name="locations">${esc((s.locations || []).join('\n'))}</textarea></label>
      <label class="field full" style="display:flex;gap:8px;align-items:center"><input type="checkbox" name="emailNotifications" ${s.emailNotifications ? 'checked' : ''}>
        Allow daily e-mail summaries (requires the “Trigger Email” Firebase extension — see README)</label>
    </div>
    <div class="btn-row" style="margin-top:12px"><button class="btn primary" type="submit">Save settings</button>
      <button class="btn" type="button" id="defaults">Reset to defaults</button></div>`;
  form.addEventListener('submit', async (e) => {
    e.preventDefault();
    const f = form;
    const intervals = {};
    f.intervals.value.split(/[,;\n]/).forEach((p) => { const [t, d] = p.split('=').map((x) => Number(x.trim())); if (!Number.isNaN(t) && d > 0) intervals[String(t)] = d; });
    try {
      await saveSettings({
        labName: f.labName.value.trim(), codePrefix: f.codePrefix.value.trim().toUpperCase(), codeDigits: Number(f.codeDigits.value) || 4,
        defaultTemperature: Number(f.defaultTemperature.value) || 25, intervals,
        nurseryFlipDays: Number(f.nurseryFlipDays.value) || 7, nurseryLocation: f.nurseryLocation.value.trim(),
        dueSoonDays: Number(f.dueSoonDays.value) || 0,
        locations: f.locations.value.split('\n').map((x) => x.trim()).filter(Boolean),
        emailNotifications: f.emailNotifications.checked,
      });
      // settings doc uses merge, so replace the intervals map fully
      toast('Settings saved ✓');
      await syncCounter().catch(() => {});
    } catch (err) { showError(err); }
  });
  form.querySelector('#defaults').onclick = async () => {
    if (await confirmDialog('Reset settings?', 'Restore all lab settings to their default values?')) {
      try { await saveSettings({ ...DEFAULT_SETTINGS }); toast('Defaults restored'); renderAdmin(el); } catch (err) { showError(err); }
    }
  };

  // ---- backups
  const msg = el.querySelector('#backup-msg');
  el.querySelector('#dl-backup').onclick = async (e) => {
    e.target.disabled = true;
    try { await downloadBackup((t) => { msg.textContent = t; }); } catch (err) { showError(err); }
    e.target.disabled = false;
  };
  getAutoBackupStatus().then((b) => {
    const box = el.querySelector('#autobackup');
    const last = b?.lastBackupAt ? toDate(b.lastBackupAt) : null;
    const days = last ? Math.floor((Date.now() - last) / 86400000) : null;
    box.innerHTML = last
      ? `<span class="badge ${days > 8 ? 'warn' : 'ok'}">Automatic Google Drive backup: ${days > 8 ? 'last run' : 'OK'} ${fmtDate(last, true)}</span>
         ${b.stocks != null ? ` · ${b.stocks} stocks, ${b.events ?? 0} new history entries` : ''}
         ${b.sheetUrl ? ` · <a href="${esc(b.sheetUrl)}" target="_blank" rel="noopener">Open backup sheet</a>` : ''}
         ${days > 8 ? '<br>The weekly backup has not run for more than a week — check the backup script (see README, “Automatic backup”).' : ''}`
      : '<span class="badge warn">No automatic backup yet</span> Set up the free weekly backup to your Google Drive — see README, section “Automatic backup”. Until then, download a backup now and then.';
  }).catch(() => { el.querySelector('#autobackup').textContent = ''; });

  // ---- import / export
  el.querySelector('#exportall').onclick = () => loadArchived().then(() => exportCSV(state.stocks)).catch(showError);
  return live(drawUsers);
}
