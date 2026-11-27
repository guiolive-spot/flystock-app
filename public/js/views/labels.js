import { state } from '../data.js';
import { esc, icons, fmtDate } from '../ui.js';
import { stockUrl, qrSvg } from './stock.js';

export function renderLabels(el) {
  let ids = [];
  try { ids = JSON.parse(sessionStorage.getItem('flystock-labels') || '[]'); } catch { /* */ }
  const stocks = ids.map((id) => state.stocksById.get(id)).filter(Boolean);
  let copies = 1;
  const draw = () => {
    el.innerHTML = `
      <div class="page-head no-print">
        <a class="btn icon" href="javascript:history.back()" aria-label="Back">${icons.back}</a>
        <div class="grow"><h1>Print labels</h1><div class="muted small">${stocks.length} stock(s). Scan the QR code with a phone to open the stock.</div></div>
        <label class="small">Copies each <input type="number" id="copies" min="1" max="20" value="${copies}" style="width:70px"></label>
        <button class="btn primary" id="print">${icons.print}Print</button>
      </div>
      ${stocks.length ? `<div class="labels">${stocks.flatMap((s) => Array(copies).fill(s)).map((s) => `
        <div class="label">
          <div style="min-width:0">
            <div class="lc">${esc(s.code)}</div>
            <div class="ln">${esc(s.name)}</div>
            <div class="lg">${esc(s.genotype)}</div>
            <div class="lm">${esc(s.ownerName || '')} · ${s.temperature ?? ''}°C · ${fmtDate(s.lastFlipped)}</div>
          </div>
          ${qrSvg(stockUrl(s), 2)}
        </div>`).join('')}</div>` : '<div class="empty">No stocks selected. Select stocks in the <a href="#/stocks">stock list</a> and press “Labels”.</div>'}`;
    el.querySelector('#print').onclick = () => window.print();
    el.querySelector('#copies').onchange = (e) => { copies = Math.max(1, Math.min(20, Number(e.target.value) || 1)); draw(); };
  };
  draw();
}
