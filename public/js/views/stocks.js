import { state, dueStatus, DUE_LABEL, DUE_CLASS, STATUS, KINDS, HEALTH, flipStocks, activeUsers, locationsInUse, isAdmin, archiveStock, loadArchived, archivedAreLoaded, can } from '../data.js';
import { esc, fmtDate, relDays, icons, options, toast, showError, downloadFile, toCSV, toDate, modal, isoDay, parseDay } from '../ui.js';
import { live, queryParams, navigate } from '../app.js';

/** One stock row, used on several pages */
export function stockRow(s, { selectable = false, selected = false, showFlip = true } = {}) {
  const due = dueStatus(s);
  const cls = s.status === 'nursery' ? 'nursery' : (due || '');
  return `
    <div class="stock-row ${cls}" data-id="${s.id}">
      ${selectable ? `<input type="checkbox" data-select="${s.id}" ${selected ? 'checked' : ''} aria-label="Select ${esc(s.code)}">` : '<span></span>'}
      <a class="main" href="#/stock/${s.id}">
        <div><span class="code">${esc(s.code)}</span> <span class="title">${esc(s.name)}</span></div>
        <div class="geno" title="${esc(s.genotype)}">${esc(s.genotype) || '<i>no genotype</i>'}</div>
        <div class="meta">
          ${s.status !== 'active' ? `<span class="badge ${STATUS[s.status]?.cls}">${STATUS[s.status]?.label}</span>` : ''}
          ${due && s.status !== 'archived' ? `<span class="badge ${DUE_CLASS[due]}">${DUE_LABEL[due]} · ${relDays(s.nextFlipDue)}</span>` : ''}
          ${s.kind === 'personal' ? '<span class="badge info">Copy / personal</span>' : ''}
          ${s.health && s.health !== 'good' ? `<span class="badge warn">${esc(HEALTH[s.health] || s.health)}</span>` : ''}
          <span>📍 ${esc(s.location || '—')}${s.position ? ' / ' + esc(s.position) : ''}${s.temperature != null ? ` · ${s.temperature} °C` : ''}</span>
          ${s.ownerName ? `<span>👤 ${esc(s.ownerName)}</span>` : (s.ownerHint ? `<span title="Not a FlyStock user yet">👤 ${esc(s.ownerHint)}?</span>` : '')}
          ${s.legacyCode ? `<span>prev. ID ${esc(s.legacyCode)}</span>` : ''}
        </div>
      </a>
      <div class="actions">
        ${showFlip && s.status !== 'archived' && can('flip', s) ? `<button class="btn sm" data-flip="${s.id}" title="Mark as flipped today">${icons.flip}<span class="hide-sm">Flip</span></button>` : ''}
      </div>
    </div>`;
}

/** Attach the quick "Flip" button handler to a container */
export function bindQuickFlip(container) {
  container.addEventListener('click', async (e) => {
    const b = e.target.closest('[data-flip]');
    if (!b) return;
    e.preventDefault();
    const s = state.stocksById.get(b.dataset.flip);
    if (!s) return;
    b.disabled = true;
    try { await flipStocks([s]); toast(`${s.code} flipped ✓`); }
    catch (err) { showError(err); b.disabled = false; }
  });
}

export async function flipDialog(stocks) {
  const r = await modal({
    title: stocks.length === 1 ? `Flip ${stocks[0].code}` : `Flip ${stocks.length} stocks`,
    submitLabel: 'Mark as flipped',
    body: `
      <div class="form-grid">
        <label class="field"><span>Date flipped</span><input type="date" name="date" value="${isoDay()}" max="${isoDay()}" required></label>
        <label class="field"><span>Number of vials now</span><input type="number" name="vials" min="0" placeholder="unchanged"></label>
        <label class="field full"><span>Note (optional)</span><input name="note" placeholder="e.g. lots of larvae, added yeast"></label>
      </div>`,
  });
  if (!r) return false;
  await flipStocks(stocks, { date: parseDay(r.date), vials: r.vials, note: r.note });
  toast(`${stocks.length} stock(s) flipped ✓`);
  return true;
}

const SORTS = {
  due: ['Next flip date', (a, b) => (toDate(a.nextFlipDue)?.getTime() || 0) - (toDate(b.nextFlipDue)?.getTime() || 0)],
  code: ['Code', (a, b) => a.code.localeCompare(b.code, undefined, { numeric: true })],
  name: ['Name', (a, b) => (a.name || '').localeCompare(b.name || '')],
  created: ['Newest', (a, b) => (toDate(b.createdAt)?.getTime() || 0) - (toDate(a.createdAt)?.getTime() || 0)],
  location: ['Location', (a, b) => `${a.location}${a.position}`.localeCompare(`${b.location}${b.position}`, undefined, { numeric: true })],
};

/**
 * Normalise a location text so that "BOX 4", "Box-4", "box4" and "Caixa 4" written differently still compare well:
 * lower case, no accents, punctuation → spaces, a space between letters and digits.
 */
export function normLoc(t) {
  return ` ${String(t ?? '').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '')
    .replace(/º|°/g, ' ').replace(/([a-z])(\d)/g, '$1 $2').replace(/(\d)([a-z])/g, '$1 $2')
    .replace(/[^a-z0-9]+/g, ' ').trim()} `;
}

/**
 * True if the typed text appears in the stock's location or position.
 * Numbers must match whole numbers: "box 4" finds "BOX 4, slot 1A" but not "Box 40" or "Box 14".
 */
export function matchesLocation(stock, typed) {
  const q = normLoc(typed).trim();
  if (!q) return true;
  const hay = normLoc(`${stock.location || ''} ${stock.position || ''}`);
  const esc = q.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  const start = /^\d/.test(q) ? '(?<!\\d)' : '(?<![a-z])';
  const end = /\d$/.test(q) ? '(?!\\d)' : '';
  // After a number only another digit blocks the match, so "slot 1" still finds "slot 1A". Words may be typed partially ("incub").
  return new RegExp(start + esc + end).test(hay);
}

export function filterStocks(f) {
  const q = (f.q || '').toLowerCase().trim();
  const terms = q.split(/\s+/).filter(Boolean);
  return state.stocks.filter((s) => {
    if (f.status === 'all_but_archived') { if (s.status === 'archived') return false; }
    else if (f.status && s.status !== f.status) return false;
    if (f.kind && s.kind !== f.kind) return false;
    if (f.owner === 'me' && s.ownerUid !== state.authUser.uid) return false;
    if (f.owner && f.owner !== 'me' && s.ownerUid !== f.owner) return false;
    if (f.location && !matchesLocation(s, f.location)) return false;
    if (f.due) {
      const d = dueStatus(s);
      if (f.due === 'due' && !['overdue', 'today', 'soon'].includes(d)) return false;
      if (f.due === 'overdue' && d !== 'overdue') return false;
    }
    if (terms.length) {
      const hay = [s.code, s.legacyCode, s.ownerHint, s.name, s.genotype, s.source, s.sourceId, s.notes, s.ownerName, s.location, s.position, s.balancers, s.markers, s.chromosomes, ...(s.tags || [])].join(' ').toLowerCase();
      if (!terms.every((t) => hay.includes(t))) return false;
    }
    return true;
  }).sort(SORTS[f.sort || 'due'][1]);
}

export function renderStocks(el) {
  const p = queryParams();
  const f = {
    q: p.get('q') || '', status: p.get('status') ?? 'all_but_archived', kind: p.get('kind') || '',
    owner: p.get('owner') || '', location: p.get('location') || '', due: p.get('due') || '', sort: p.get('sort') || 'due',
  };
  const selected = new Set();

  el.innerHTML = `
    <div class="page-head">
      <div class="grow"><h1>Stocks</h1><div class="muted small" id="count"></div></div>
      <div class="btn-row">
        <button class="btn" id="export">${icons.download}CSV</button>
        <a class="btn primary" href="#/new">${icons.plus}New stock</a>
      </div>
    </div>
    <div class="filters" id="filters">
      <input type="search" name="q" placeholder="Search code, name, genotype, BDSC #, owner, tag…" value="${esc(f.q)}" aria-label="Search">
      <button type="button" class="btn filters-toggle" id="ftoggle">Filters${[f.kind, f.owner, f.location, f.due].filter(Boolean).length ? ' •' : ''}</button>
      <select name="status" aria-label="Status">${options([['all_but_archived', 'Active + nursery'], ['active', 'Active'], ['nursery', 'In nursery'], ['archived', 'Archived'], ['', 'All']], f.status)}</select>
      <select name="kind" aria-label="Type">${options([['', 'Lab & copies'], ...Object.entries(KINDS)], f.kind)}</select>
      <select name="owner" aria-label="Responsible">${options([['', 'Everyone'], ['me', 'Mine'], ...activeUsers().map((u) => [u.id, u.name])], f.owner)}</select>
      <input type="search" name="location" class="locfilter" list="loc-suggest" placeholder="📍 Location / box, e.g. box 4" value="${esc(f.location)}" aria-label="Filter by location or box" autocomplete="off">
      <datalist id="loc-suggest">${locationsInUse().map((l) => `<option value="${esc(l)}">`).join('')}</datalist>
      <select name="due" aria-label="Flip status">${options([['', 'Any flip status'], ['due', 'Due / overdue'], ['overdue', 'Overdue only']], f.due)}</select>
      <select name="sort" aria-label="Sort">${options(Object.entries(SORTS).map(([k, v]) => [k, 'Sort: ' + v[0]]), f.sort)}</select>
    </div>
    <div id="bulk"></div>
    <label class="selectall" id="selall-row"><input type="checkbox" id="selall"> <span id="selall-text">Select all</span></label>
    <div class="list" id="list"></div>`;

  const list = el.querySelector('#list');
  const bulk = el.querySelector('#bulk');
  let current = [];

  const draw = () => {
    if ((f.status === 'archived' || f.status === '') && !archivedAreLoaded()) {
      list.innerHTML = '<div class="empty">Loading archived stocks…</div>';
      loadArchived().catch(showError); // emits → draw() runs again
      return;
    }
    current = filterStocks(f);
    el.querySelector('#count').textContent = `${current.length} of ${state.stocks.length} stocks`;
    list.innerHTML = current.length
      ? current.map((s) => stockRow(s, { selectable: true, selected: selected.has(s.id) })).join('')
      : '<div class="empty">No stocks match. <a href="#/new">Add a stock</a></div>';
    drawBulk();
  };
  // "Select all" checkbox above the list: ticks/unticks every stock currently shown (after filters)
  const selAll = el.querySelector('#selall');
  const syncSelectAll = () => {
    const n = current.filter((s) => selected.has(s.id)).length;
    el.querySelector('#selall-row').hidden = !current.length;
    selAll.checked = !!current.length && n === current.length;
    selAll.indeterminate = n > 0 && n < current.length;
    el.querySelector('#selall-text').textContent = `Select all ${current.length} shown`;
  };
  selAll.addEventListener('change', () => {
    current.forEach((s) => (selAll.checked ? selected.add(s.id) : selected.delete(s.id)));
    draw();
  });
  const drawBulk = () => {
    [...selected].forEach((id) => { if (!state.stocksById.has(id)) selected.delete(id); });
    syncSelectAll();
    bulk.innerHTML = selected.size ? `
      <div class="bulkbar">
        <b>${selected.size} selected</b>
        <button class="btn sm primary" data-bulk="flip">${icons.flip}Flip</button>
        <button class="btn sm" data-bulk="labels">${icons.print}Labels</button>
        ${isAdmin() ? `<button class="btn sm" data-bulk="archive">${icons.archive}Archive</button>` : ''}
        <button class="btn sm" data-bulk="all">Select all ${current.length}</button>
        <button class="btn sm" data-bulk="none">Clear</button>
      </div>` : '';
  };

  // Filters → URL (so filters survive navigation and can be bookmarked)
  let t;
  el.querySelector('#filters').addEventListener('input', (e) => {
    f[e.target.name] = e.target.value;
    clearTimeout(t);
    t = setTimeout(() => {
      const qp = new URLSearchParams(Object.entries(f).filter(([k, v]) => v && !(k === 'sort' && v === 'due')));
      if (f.status === '') qp.set('status', '');
      history.replaceState(null, '', `#/stocks${qp.toString() ? '?' + qp : ''}`);
      draw();
    }, e.target.type === 'search' ? 200 : 0);
  });

  list.addEventListener('change', (e) => {
    const id = e.target.dataset.select;
    if (!id) return;
    e.target.checked ? selected.add(id) : selected.delete(id);
    drawBulk();
  });
  bindQuickFlip(list);

  bulk.addEventListener('click', async (e) => {
    const action = e.target.closest('[data-bulk]')?.dataset.bulk;
    const stocks = [...selected].map((id) => state.stocksById.get(id)).filter(Boolean);
    try {
      if (action === 'flip') {
        const allowed = stocks.filter((x) => can('flip', x));
        if (!allowed.length) { toast('You can only flip your own personal stocks.', 'error'); return; }
        if (allowed.length < stocks.length) toast(`${stocks.length - allowed.length} lab stock(s) skipped – you can only flip your own personal stocks.`);
        if (await flipDialog(allowed)) { selected.clear(); draw(); }
      }
      if (action === 'labels') { sessionStorage.setItem('flystock-labels', JSON.stringify([...selected])); navigate('/labels'); }
      if (action === 'archive') {
        for (const s of stocks) await archiveStock(s, true, 'bulk archive');
        toast(`${stocks.length} archived`); selected.clear(); draw();
      }
      if (action === 'all') { current.forEach((s) => selected.add(s.id)); draw(); }
      if (action === 'none') { selected.clear(); draw(); }
    } catch (err) { showError(err); }
  });

  el.querySelector('#ftoggle').onclick = () => el.querySelector('#filters').classList.toggle('open');
  el.querySelector('#export').onclick = () => exportCSV(current);

  return live(draw);
}

export const CSV_COLUMNS = ['code', 'legacyCode', 'name', 'genotype', 'kind', 'status', 'source', 'sourceId', 'chromosomes', 'balancers', 'markers', 'tags',
  'location', 'position', 'temperature', 'flipIntervalDays', 'lastFlipped', 'nextFlipDue', 'vials', 'ownerEmail', 'parentCode', 'health', 'notes'];

export function exportCSV(stocks) {
  const emailOf = (uid) => state.users.find((u) => u.id === uid)?.email || '';
  const rows = [CSV_COLUMNS, ...stocks.map((s) => CSV_COLUMNS.map((c) => {
    if (c === 'tags') return (s.tags || []).join('; ');
    if (c === 'ownerEmail') return emailOf(s.ownerUid) || s.ownerHint || '';
    if (c === 'lastFlipped' || c === 'nextFlipDue') return s[c] ? isoDay(s[c]) : '';
    return s[c] ?? '';
  }))];
  downloadFile(`flystock-${isoDay()}.csv`, '﻿' + toCSV(rows));
}
