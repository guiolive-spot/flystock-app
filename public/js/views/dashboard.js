import { state, dueStatus, myDueStocks, isAdmin, can } from '../data.js';
import { esc, icons, fmtDate, toDate } from '../ui.js';
import { live } from '../app.js';
import { stockRow, bindQuickFlip, flipDialog } from './stocks.js';

export function renderDashboard(el) {
  let scope = state.profile.notify === 'all' || isAdmin() ? 'all' : 'mine';

  const draw = () => {
    const uid = state.authUser.uid;
    const pool = state.stocks.filter((s) => scope === 'all' || s.ownerUid === uid);
    const live_ = pool.filter((s) => s.status !== 'archived');
    const by = (st) => live_.filter((s) => dueStatus(s) === st);
    const overdue = by('overdue'), today = by('today'), soon = by('soon');
    const nursery = live_.filter((s) => s.status === 'nursery');
    const pending = isAdmin() ? state.users.filter((u) => u.role === 'pending') : [];
    const sortDue = (a, b) => (toDate(a.nextFlipDue)?.getTime() || 0) - (toDate(b.nextFlipDue)?.getTime() || 0);
    const urgent = [...overdue, ...today].sort(sortDue);
    const flippable = urgent.filter((s) => can('flip', s));
    const longNursery = nursery.filter((s) => s.nursery?.since && (Date.now() - toDate(s.nursery.since)) > 21 * 86400000);

    el.innerHTML = `
      <div class="page-head">
        <div class="grow"><h1>Hello, ${esc((state.profile.name || '').split(' ')[0])} 👋</h1>
          <div class="muted small">${esc(state.settings.labName)} · ${fmtDate(new Date())}</div></div>
        <div class="btn-row">
          <select id="scope" aria-label="Scope" style="width:auto">
            <option value="all" ${scope === 'all' ? 'selected' : ''}>All lab stocks</option>
            <option value="mine" ${scope === 'mine' ? 'selected' : ''}>Only stocks I'm responsible for</option>
          </select>
          <a class="btn primary" href="#/new">${icons.plus}New stock</a>
        </div>
      </div>

      ${pending.length ? `<div class="card" style="border-color:var(--warn);margin-bottom:12px">
        <b>${pending.length} new user(s) waiting for approval:</b> ${pending.map((u) => esc(u.name || u.email)).join(', ')}.
        <a href="#/admin">Review in Admin →</a></div>` : ''}

      <div class="grid stats">
        <a class="card stat danger" href="#/stocks?due=overdue${scope === 'mine' ? '&owner=me' : ''}"><div class="num">${overdue.length}</div><div class="lbl">Overdue flips</div></a>
        <a class="card stat warn" href="#/stocks?due=due${scope === 'mine' ? '&owner=me' : ''}"><div class="num">${today.length + soon.length}</div><div class="lbl">Due today / soon</div></a>
        <a class="card stat nursery" href="#/nursery"><div class="num">${nursery.length}</div><div class="lbl">In nursery</div></a>
        <a class="card stat" href="#/stocks${scope === 'mine' ? '?owner=me' : ''}"><div class="num">${live_.length}</div><div class="lbl">Living stocks (${live_.filter((s) => s.kind === 'lab').length} lab · ${live_.filter((s) => s.kind === 'personal').length} copies)</div></a>
      </div>

      <h2 style="display:flex;align-items:center;gap:8px">${icons.flip} To flip now
        ${flippable.length > 1 ? `<button class="btn sm" id="flipall" style="margin-left:auto">Flip all ${flippable.length}…</button>` : ''}</h2>
      <div class="list" id="urgent">${urgent.length ? urgent.map((s) => stockRow(s)).join('') : '<div class="card empty">🎉 Nothing to flip today.</div>'}</div>

      ${soon.length ? `<h2>Coming up (next ${state.settings.dueSoonDays} days)</h2>
        <div class="list" id="soon">${soon.sort(sortDue).map((s) => stockRow(s)).join('')}</div>` : ''}

      ${longNursery.length ? `<h2>In the nursery for more than 3 weeks</h2>
        <div class="list">${longNursery.map((s) => stockRow(s)).join('')}</div>` : ''}

      ${notificationHint()}
    `;
    el.querySelector('#scope').onchange = (e) => { scope = e.target.value; draw(); };
    el.querySelector('#flipall')?.addEventListener('click', () => flipDialog(flippable));
  };

  bindQuickFlip(el);
  return live(draw);
}

function notificationHint() {
  if (!('Notification' in window) || Notification.permission === 'granted' || state.profile.notify === 'none') return '';
  return `<div class="card" style="margin-top:16px"><b>${icons.bell} Get reminders</b>
    <p class="small muted">Turn on notifications so FlyStock can remind you when stocks need flipping.</p>
    <a class="btn sm" href="#/me">Notification settings</a></div>`;
}

export { myDueStocks };
