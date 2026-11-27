// Viewers: genotype-only catalog of the lab's stocks, with multi-select "Request stock copy"
import { state, createRequest } from '../data.js';
import { esc, icons, modal, toast, showError } from '../ui.js';
import { live, navigate } from '../app.js';

export function renderCatalog(el) {
  const selected = new Set();
  let q = '';

  el.innerHTML = `
    <div class="page-head">
      <div class="grow"><h1>Stock catalog</h1>
        <div class="muted small" id="count"></div></div>
      <a class="btn" href="#/requests">${icons.inbox}My requests</a>
    </div>
    <p class="small muted" style="margin-top:-8px">Tick the stocks you are interested in and press <b>Request stock copy</b>.
      The lab will receive your name, e-mail and the list of stocks.</p>
    <div class="filters"><input type="search" id="q" placeholder="Search code, name, genotype, balancer, marker…" aria-label="Search"></div>
    <div id="bar"></div>
    <label class="selectall" id="selall-row"><input type="checkbox" id="selall"> <span id="selall-text">Select all</span></label>
    <div class="list" id="list"></div>`;

  const list = el.querySelector('#list');
  const bar = el.querySelector('#bar');

  const matches = () => {
    const terms = q.toLowerCase().split(/\s+/).filter(Boolean);
    return state.catalog.filter((s) => {
      if (!terms.length) return true;
      const hay = [s.code, s.name, s.genotype, s.chromosomes, s.balancers, s.markers].join(' ').toLowerCase();
      return terms.every((t) => hay.includes(t));
    });
  };

  const selAll = el.querySelector('#selall');
  selAll.addEventListener('change', () => {
    matches().forEach((s) => (selAll.checked ? selected.add(s.id) : selected.delete(s.id)));
    draw();
  });
  const drawBar = (shown) => {
    [...selected].forEach((id) => { if (!state.catalog.some((s) => s.id === id)) selected.delete(id); });
    const n = shown.filter((s) => selected.has(s.id)).length;
    el.querySelector('#selall-row').hidden = !shown.length;
    selAll.checked = !!shown.length && n === shown.length;
    selAll.indeterminate = n > 0 && n < shown.length;
    el.querySelector('#selall-text').textContent = `Select all ${shown.length} shown`;
    bar.innerHTML = selected.size ? `
      <div class="bulkbar">
        <b>${selected.size} selected</b>
        <button class="btn sm primary" id="req">${icons.send}Request stock copy</button>
        <button class="btn sm" id="all">Select all ${shown.length} shown</button>
        <button class="btn sm" id="none">Clear</button>
      </div>` : '';
    bar.querySelector('#req')?.addEventListener('click', request);
    bar.querySelector('#all')?.addEventListener('click', () => { shown.forEach((s) => selected.add(s.id)); draw(); });
    bar.querySelector('#none')?.addEventListener('click', () => { selected.clear(); draw(); });
  };

  const draw = () => {
    const shown = matches();
    el.querySelector('#count').textContent = `${shown.length} of ${state.catalog.length} stocks · ${esc(state.settings.labName)}`;
    list.innerHTML = shown.length ? shown.map((s) => `
      <label class="stock-row catalog-row">
        <input type="checkbox" data-select="${esc(s.id)}" ${selected.has(s.id) ? 'checked' : ''} aria-label="Select ${esc(s.code)}">
        <div class="main">
          <div><span class="code">${esc(s.code)}</span> <span class="title">${esc(s.name)}</span></div>
          <div class="geno" style="white-space:normal">${esc(s.genotype) || '<i>no genotype</i>'}</div>
          <div class="meta">
            ${s.chromosomes ? `<span>Chr. ${esc(s.chromosomes)}</span>` : ''}
            ${s.balancers ? `<span>Balancer: ${esc(s.balancers)}</span>` : ''}
            ${s.markers ? `<span>Markers: ${esc(s.markers)}</span>` : ''}
          </div>
        </div>
        <span></span>
      </label>`).join('')
      : `<div class="empty">${state.catalog.length ? 'No stocks match your search.'
        : 'No stocks are listed yet. The lab’s admin can publish the catalog by opening FlyStock (Admin → “Rebuild viewer catalog”).'}</div>`;
    drawBar(shown);
  };

  async function request() {
    const items = state.catalog.filter((s) => selected.has(s.id));
    const r = await modal({
      title: `Request ${items.length} stock cop${items.length === 1 ? 'y' : 'ies'}`,
      submitLabel: 'Send request',
      body: `
        <div class="small" style="max-height:180px;overflow:auto;border:1px solid var(--border);border-radius:10px;padding:8px;margin-bottom:12px">
          ${items.map((s) => `<div><b class="mono">${esc(s.code)}</b> ${esc(s.name)} <span class="muted mono">${esc(s.genotype)}</span></div>`).join('')}
        </div>
        <label class="field"><span>Message to the lab (optional)</span>
          <textarea name="message" placeholder="What you need them for, how many vials, when you can pick them up…"></textarea></label>
        <p class="small muted">Sent as <b>${esc(state.profile.name)}</b> &lt;${esc(state.authUser.email)}&gt;.</p>`,
    });
    if (!r) return;
    try {
      await createRequest(items, r.message);
      selected.clear();
      toast('Request sent ✓ The lab will contact you by e-mail.');
      navigate('/requests');
    } catch (err) { showError(err); }
  }

  el.querySelector('#q').addEventListener('input', (e) => { q = e.target.value; draw(); });
  list.addEventListener('change', (e) => {
    const id = e.target.dataset.select;
    if (!id) return;
    e.target.checked ? selected.add(id) : selected.delete(id);
    drawBar(matches());
  });
  return live(draw);
}
