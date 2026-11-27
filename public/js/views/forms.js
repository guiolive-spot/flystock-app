import { state, createStock, updateStock, intervalFor, activeUsers, locationsInUse, KINDS, HEALTH, nextCodePreview, isAdmin, can } from '../data.js';
import { esc, icons, options, formValues, toast, showError, isoDay, parseDay } from '../ui.js';
import { navigate } from '../app.js';

export function renderStockForm(el, id) {
  const s = id ? state.stocksById.get(id) : null;
  if (id && !s) { el.innerHTML = '<div class="empty">Stock not found.</div>'; return; }
  if (s && !can('edit', s)) {
    el.innerHTML = `<div class="empty">Only the lab admins can edit this stock. You can add notes or make your own copy on the
      <a href="#/stock/${s.id}">stock page</a>.</div>`;
    return;
  }
  const admin = isAdmin();
  const v = s || {
    kind: admin ? 'lab' : 'personal', temperature: state.settings.defaultTemperature, vials: 2, ownerUid: state.authUser.uid,
    flipIntervalDays: intervalFor(state.settings.defaultTemperature), health: 'good',
  };
  const temps = Object.keys(state.settings.intervals || {}).map(Number).sort((a, b) => a - b);

  el.innerHTML = `
    <div class="page-head">
      <a class="btn icon" href="${s ? `#/stock/${s.id}` : '#/stocks'}" aria-label="Back">${icons.back}</a>
      <div class="grow"><h1>${s ? `Edit ${esc(s.code)}` : 'New stock'}</h1>
        <div class="muted small" id="codeprev">${s ? '' : 'A unique code will be assigned automatically.'}</div></div>
    </div>
    <form class="card" id="f" autocomplete="off">
      <div class="form-grid">
        <label class="field"><span>Short name *</span><input name="name" required value="${esc(v.name)}" placeholder="e.g. UAS-GFP, elav-GAL4"></label>
        ${admin ? `<label class="field"><span>Type</span><select name="kind">${options(Object.entries(KINDS), v.kind)}</select></label>`
          : '<div class="field"><span class="small"><b>Type</b></span><div class="small" style="padding:9px 0">Your personal stock</div></div>'}
        <label class="field full"><span>Genotype *</span><input name="genotype" required class="mono" value="${esc(v.genotype)}" placeholder="w[1118]; P{UAS-GFP}attP2 / TM6B, Tb"></label>
        <label class="field"><span>Source</span><input name="source" list="sources" value="${esc(v.source)}" placeholder="BDSC, VDRC, Kyoto, gift from…, made in lab"></label>
        <label class="field"><span>Source stock #</span><input name="sourceId" value="${esc(v.sourceId)}" placeholder="e.g. 458"></label>
        <label class="field"><span>Chromosome(s)</span><input name="chromosomes" value="${esc(v.chromosomes)}" placeholder="X, 2, 3, 4"></label>
        <label class="field"><span>Balancers</span><input name="balancers" value="${esc(v.balancers)}" placeholder="CyO, TM6B…"></label>
        <label class="field"><span>Markers</span><input name="markers" value="${esc(v.markers)}" placeholder="w+, y+, Tb, Sb…"></label>
        <label class="field"><span>Previous ID</span><input name="legacyCode" value="${esc(v.legacyCode)}" placeholder="old lab number, if any"></label>
        <label class="field"><span>Tags</span><input name="tags" value="${esc((v.tags || []).join(', '))}" placeholder="comma separated: GAL4, RNAi, project-X"></label>
      </div>

      <h2>Location & care</h2>
      <div class="form-grid">
        <label class="field"><span>Location *</span><input name="location" list="locs" required value="${esc(v.location)}" placeholder="Incubator 1"></label>
        <label class="field"><span>Position</span><input name="position" value="${esc(v.position)}" placeholder="Rack A, box 3, slot 12"></label>
        <label class="field"><span>Temperature (°C)</span><input type="number" step="0.5" name="temperature" value="${v.temperature ?? ''}" list="temps"></label>
        <label class="field"><span>Flip every (days)</span><input type="number" min="1" max="365" name="flipIntervalDays" value="${v.flipIntervalDays ?? ''}" required>
          <small>Default for this temperature: <span id="defint">${intervalFor(v.temperature)}</span> days</small></label>
        <label class="field"><span>Number of vials</span><input type="number" min="0" name="vials" value="${v.vials ?? 2}"></label>
        ${!admin ? '' : `<label class="field"><span>Responsible person</span><select name="ownerUid">${options([['', '— nobody —'], ...activeUsers().map((u) => [u.id, u.name])], v.ownerUid)}</select>
          ${v.ownerHint && !v.ownerUid ? `<small>Imported as “${esc(v.ownerHint)}” — pick the matching person.</small><input type="hidden" name="ownerHint" value="${esc(v.ownerHint)}">` : ''}</label>`}
        ${s ? `<label class="field"><span>Health</span><select name="health">${options(Object.entries(HEALTH), v.health || 'good')}</select></label>`
            : `<label class="field"><span>Last flipped</span><input type="date" name="lastFlipped" value="${isoDay()}" max="${isoDay()}"></label>`}
        <label class="field full"><span>Notes</span><textarea name="notes" placeholder="Phenotype, how to recognise the balancer, special care…">${esc(v.notes)}</textarea></label>
        ${s ? '<label class="field full"><span>Reason for the change (optional, goes to history)</span><input name="_note"></label>' : ''}
      </div>
      <datalist id="locs">${locationsInUse().map((l) => `<option value="${esc(l)}">`).join('')}</datalist>
      <datalist id="temps">${temps.map((t) => `<option value="${t}">`).join('')}</datalist>
      <datalist id="sources">${['Bloomington (BDSC)', 'VDRC', 'Kyoto (DGRC)', 'NIG-Fly', 'FlyORF', 'Made in lab', 'Gift'].map((x) => `<option value="${x}">`).join('')}</datalist>
      <div class="btn-row" style="margin-top:16px;justify-content:flex-end">
        <a class="btn" href="${s ? `#/stock/${s.id}` : '#/stocks'}">Cancel</a>
        <button class="btn primary" type="submit">${s ? 'Save changes' : 'Create stock'}</button>
      </div>
    </form>`;

  const form = el.querySelector('#f');
  if (!s) nextCodePreview().then((c) => { el.querySelector('#codeprev').innerHTML = `Next code: <b class="mono">${esc(c)}</b>`; }).catch(() => {});

  // When the temperature changes and the interval is still the default, follow the new default
  const tIn = form.temperature, iIn = form.flipIntervalDays;
  let lastDefault = intervalFor(tIn.value);
  tIn.addEventListener('input', () => {
    const d = intervalFor(tIn.value);
    el.querySelector('#defint').textContent = d;
    if (Number(iIn.value) === lastDefault || !iIn.value) iIn.value = d;
    lastDefault = d;
  });

  form.addEventListener('submit', async (e) => {
    e.preventDefault();
    const btn = form.querySelector('[type=submit]');
    btn.disabled = true;
    const data = formValues(form);
    try {
      if (s) {
        const note = data._note; delete data._note;
        await updateStock(s, data, note);
        toast('Saved ✓');
        navigate(`/stock/${s.id}`);
      } else {
        data.lastFlipped = parseDay(data.lastFlipped);
        const res = await createStock(data);
        toast(`Stock ${res.code} created ✓`);
        navigate(`/stock/${res.id}`);
      }
    } catch (err) { showError(err); btn.disabled = false; }
  });
}
