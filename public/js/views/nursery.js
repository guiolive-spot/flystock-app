import { state, HEALTH, returnFromNursery, can } from '../data.js';
import { esc, icons, fmtDate, relDays, toDate, toast, showError } from '../ui.js';
import { live } from '../app.js';
import { stockRow, bindQuickFlip } from './stocks.js';

export function renderNursery(el) {
  const draw = () => {
    const list = state.stocks.filter((s) => s.status === 'nursery')
      .sort((a, b) => (toDate(a.nursery?.since)?.getTime() || 0) - (toDate(b.nursery?.since)?.getTime() || 0));
    el.innerHTML = `
      <div class="page-head"><div class="grow"><h1>Nursery</h1>
        <div class="muted small">Stocks that need special care. They are flipped every ${state.settings.nurseryFlipDays} days
        and go back to their original place when they recover.</div></div></div>
      <div class="list">${list.length ? list.map((s) => `
        <div>
          ${stockRow(s)}
          <div class="small" style="padding:4px 12px 0;display:flex;flex-wrap:wrap;gap:8px;align-items:center">
            <span>🩺 <b>${esc(HEALTH[s.nursery?.reason] || s.nursery?.reason || '?')}</b>${s.nursery?.note ? ' – ' + esc(s.nursery.note) : ''}</span>
            <span class="muted">since ${fmtDate(s.nursery?.since)} (${relDays(s.nursery?.since)}) by ${esc(s.nursery?.by || '?')}</span>
            ${can('nursery', s) ? `<button class="btn sm nursery" data-return="${s.id}" style="margin-left:auto">${icons.nursery}Recovered – return</button>` : ''}
          </div>
        </div>`).join('') : '<div class="card empty">The nursery is empty 🌱 — all stocks are healthy.</div>'}
      </div>`;
  };
  bindQuickFlip(el);
  el.addEventListener('click', async (e) => {
    const id = e.target.closest('[data-return]')?.dataset.return;
    if (!id) return;
    const s = state.stocksById.get(id);
    try { await returnFromNursery(s, { note: '', restoreLocation: true }); toast(`${s.code} returned to ${s.nursery?.prevLocation || 'collection'} ✓`); }
    catch (err) { showError(err); }
  });
  return live(draw);
}
