import {
  state, dueStatus, DUE_LABEL, DUE_CLASS, STATUS, KINDS, HEALTH, watchStockEvents, childrenOf, isAdmin, can,
  moveStock, sendToNursery, returnFromNursery, archiveStock, deleteStock, addNote, setHealth, effectiveInterval,
  locationsInUse, createStock, activeUsers, intervalFor, fetchStock,
} from '../data.js';
import { esc, icons, fmtDate, relDays, modal, confirmDialog, toast, showError, options, toDate } from '../ui.js';
import { live, navigate } from '../app.js';
import { flipDialog } from './stocks.js';

const EVENT_TEXT = {
  created: 'Stock created', copied: 'Created as a copy', copy_made: 'Copy made', flipped: 'Flipped', edited: 'Edited',
  moved: 'Moved', to_nursery: 'Sent to nursery', from_nursery: 'Returned from nursery', archived: 'Archived',
  restored: 'Restored', deleted: 'Deleted', imported: 'Imported from spreadsheet', note: 'Note', health: 'Health updated',
};

export function eventLine(e, { withStock = false } = {}) {
  const det = e.details || {};
  const links = [];
  if (det.toId) links.push(`→ <a href="#/stock/${esc(det.toId)}">${esc(det.toCode)}</a>${det.owner ? ' for ' + esc(det.owner) : ''}`);
  if (det.fromId) links.push(`from <a href="#/stock/${esc(det.fromId)}">${esc(det.fromCode)}</a>`);
  if (det.from || det.to) links.push(`${esc(det.from || '—')} → ${esc(det.to || '—')}`);
  if (det.reason) links.push(`reason: ${esc(det.reason)}`);
  if (det.daysInNursery != null) links.push(`after ${det.daysInNursery} day(s)`);
  if (det.health) links.push(esc(det.health));
  if (det.previousId) links.push(`previous ID ${esc(det.previousId)}`);
  if (e.type === 'flipped' && det.date) links.push(`on ${esc(det.date)}${det.vials != null ? `, ${det.vials} vial(s)` : ''}`);
  if (e.type === 'edited') {
    const keys = Object.keys(det);
    if (keys.length) links.push(keys.map((k) => `${esc(k)}: <i>${esc(det[k])}</i>`).join('; '));
  }
  return `
    <li class="t-${esc(e.type)}">
      <div><b>${EVENT_TEXT[e.type] || esc(e.type)}</b>
        ${withStock ? ` · <a class="mono" href="#/stock/${esc(e.stockId)}">${esc(e.stockCode)}</a> ${esc(e.stockName || '')}` : ''}
        ${links.length ? `<span class="small"> ${links.join(' · ')}</span>` : ''}</div>
      ${e.note ? `<div class="small">“${esc(e.note)}”</div>` : ''}
      <div class="small muted">${esc(e.byName || '')} · ${fmtDate(e.at, true)}</div>
    </li>`;
}

export function renderStock(el, id) {
  let events = [], moreEvents = false, nEvents = 20, fetching = false;
  let unsubEvents = watchStockEvents(id, nEvents, (ev, more) => { events = ev; moreEvents = more; draw(); });
  const loadMoreEvents = () => {
    unsubEvents(); nEvents += 50;
    unsubEvents = watchStockEvents(id, nEvents, (ev, more) => { events = ev; moreEvents = more; draw(); });
  };

  function draw() {
    const s = state.stocksById.get(id);
    if (!s && !fetching) {
      // e.g. an archived stock (not downloaded by default): fetch just this one
      fetching = true;
      el.innerHTML = '<div class="empty">Loading…</div>';
      fetchStock(id).then((x) => { if (!x) draw(); });
      return;
    }
    if (!s) { el.innerHTML = `<div class="empty">This stock does not exist (it may have been deleted). <a href="#/stocks">Back to stocks</a></div>`; return; }
    const due = dueStatus(s);
    const parent = s.parentId ? state.stocksById.get(s.parentId) : null;
    const kids = childrenOf(s);
    const n = s.nursery || {};
    el.innerHTML = `
      <div class="page-head no-print">
        <a class="btn icon" href="#/stocks" aria-label="Back">${icons.back}</a>
        <div class="grow"></div>
        ${can('edit', s) ? `<a class="btn" href="#/edit/${s.id}">${icons.edit}Edit</a>` : ''}
      </div>
      <div class="card">
        <div class="detail-head">
          <div style="flex:1;min-width:220px">
            <div class="codebig">${esc(s.code)}</div>
            <h1>${esc(s.name || '(no name)')}</h1>
            <div class="mono" style="font-size:.95rem;word-break:break-word">${esc(s.genotype) || '<i class="muted">no genotype entered</i>'}</div>
            <div class="btn-row" style="margin-top:8px">
              <span class="badge ${STATUS[s.status]?.cls}">${STATUS[s.status]?.label}</span>
              <span class="badge ${s.kind === 'personal' ? 'info' : ''}">${KINDS[s.kind] || s.kind}</span>
              ${due ? `<span class="badge ${DUE_CLASS[due]}">${DUE_LABEL[due]}</span>` : ''}
              ${s.health && s.health !== 'good' ? `<span class="badge warn">${esc(HEALTH[s.health] || s.health)}</span>` : ''}
              ${(s.tags || []).map((t) => `<a class="badge" href="#/stocks?q=${encodeURIComponent(t)}">#${esc(t)}</a>`).join('')}
            </div>
          </div>
          <div id="qr" title="QR code – scan to open this stock" style="width:96px"></div>
        </div>
        ${s.status !== 'archived' ? `
        <div class="btn-row" style="margin-top:16px">
          ${can('flip', s) ? `<button class="btn primary" data-act="flip">${icons.flip}Flip</button>` : ''}
          ${can('move', s) ? `<button class="btn" data-act="move">${icons.move}Move</button>` : ''}
          ${can('copy', s) ? `<button class="btn ${can('flip', s) ? '' : 'primary'}" data-act="copy">${icons.copy}Make a copy</button>` : ''}
          ${can('nursery', s) ? (s.status === 'nursery'
            ? `<button class="btn nursery" data-act="return">${icons.nursery}Return from nursery</button>`
            : `<button class="btn nursery" data-act="nursery">${icons.nursery}Send to nursery</button>`) : ''}
          ${can('health', s) ? '<button class="btn" data-act="health">Report problem</button>' : ''}
          ${can('note', s) ? '<button class="btn" data-act="note">Add note</button>' : ''}
          ${can('label', s) ? `<button class="btn" data-act="label">${icons.print}Label</button>` : ''}
          ${can('archive', s) ? `<button class="btn" data-act="archive">${icons.archive}Archive</button>` : ''}
        </div>
        ${!can('flip', s) ? `<p class="small muted" style="margin:10px 0 0">${s.kind === 'personal'
          ? `This is ${esc(s.ownerName || 'another person')}’s personal stock: you can add notes or make your own copy.`
          : 'This is a lab stock: you can add notes or make your own copy, which you can then manage fully. Other changes are made by the lab admins.'}</p>` : ''}` : `
        <div class="btn-row" style="margin-top:16px">
          ${can('archive', s) ? '<button class="btn" data-act="restore">Restore stock</button>' : ''}
          ${can('delete', s) ? `<button class="btn danger" data-act="delete">${icons.trash}Delete permanently</button>` : ''}
        </div>`}
      </div>

      <div class="two-col" style="margin-top:12px">
        <div>
          <div class="card">
            <h3>Flipping</h3>
            <dl class="kv">
              <dt>Last flipped</dt><dd>${fmtDate(s.lastFlipped)} <span class="muted small">(${relDays(s.lastFlipped)}${s.lastFlippedBy ? ', by ' + esc(s.lastFlippedBy) : ''})</span></dd>
              <dt>Next flip</dt><dd><b>${s.status === 'archived' ? '—' : fmtDate(s.nextFlipDue)}</b> ${s.status !== 'archived' ? `<span class="muted small">(${relDays(s.nextFlipDue)})</span>` : ''}</dd>
              <dt>Interval</dt><dd>every ${effectiveInterval(s)} days ${s.status === 'nursery' ? '<span class="small muted">(nursery schedule)</span>' : ''}</dd>
              <dt>Vials</dt><dd>${s.vials ?? '—'}</dd>
              <dt>Times flipped</dt><dd>${s.flipCount || 0}</dd>
            </dl>
          </div>
          <div class="card">
            <h3>Where is it</h3>
            <dl class="kv">
              <dt>Location</dt><dd>${esc(s.location || '—')}</dd>
              <dt>Position</dt><dd>${esc(s.position || '—')}</dd>
              <dt>Temperature</dt><dd>${s.temperature != null ? s.temperature + ' °C' : '—'}</dd>
              <dt>Responsible</dt><dd>${esc(s.ownerName || '') || (s.ownerHint ? `${esc(s.ownerHint)} <span class="small muted">(not a FlyStock user yet — choose a person in Edit)</span>` : '—')}</dd>
            </dl>
          </div>
          ${s.status === 'nursery' ? `<div class="card" style="border-color:var(--nursery)">
            <h3 style="color:var(--nursery)">In the nursery</h3>
            <dl class="kv">
              <dt>Since</dt><dd>${fmtDate(n.since)} (${relDays(n.since)})</dd>
              <dt>Reason</dt><dd>${esc(HEALTH[n.reason] || n.reason || '—')}${n.note ? ` – ${esc(n.note)}` : ''}</dd>
              <dt>Sent by</dt><dd>${esc(n.by || '—')}</dd>
              <dt>Returns to</dt><dd>${esc([n.prevLocation, n.prevPosition].filter(Boolean).join(' / ') || '—')}</dd>
            </dl></div>` : ''}
          <div class="card">
            <h3>Genetics & origin</h3>
            <dl class="kv">
              ${s.legacyCode ? `<dt>Previous ID</dt><dd class="mono">${esc(s.legacyCode)}</dd>` : ''}
              <dt>Source</dt><dd>${esc(s.source || '—')}${s.sourceId ? ` <span class="mono">#${esc(s.sourceId)}</span>` : ''}</dd>
              <dt>Chromosome(s)</dt><dd>${esc(s.chromosomes || '—')}</dd>
              <dt>Balancers</dt><dd>${esc(s.balancers || '—')}</dd>
              <dt>Markers</dt><dd>${esc(s.markers || '—')}</dd>
              <dt>Notes</dt><dd style="white-space:pre-wrap">${esc(s.notes || '—')}</dd>
              <dt>Created</dt><dd>${fmtDate(s.createdAt)} by ${esc(s.createdByName || '—')}</dd>
            </dl>
          </div>
          <div class="card lineage">
            <h3>Lineage</h3>
            ${parent || s.parentCode ? `<p>Copy of ${parent ? `<a href="#/stock/${parent.id}">${esc(parent.code)}</a> ${esc(parent.name || '')}` : `<span class="mono">${esc(s.parentCode)}</span> (deleted)`}</p>` : '<p class="muted small">Original stock (not a copy).</p>'}
            ${kids.length ? `<p><b>${kids.length} cop${kids.length === 1 ? 'y' : 'ies'}:</b></p><ul>${kids.map((k) =>
              `<li><a href="#/stock/${k.id}">${esc(k.code)}</a> – ${esc(k.ownerName || 'no owner')}, ${esc(k.location || '?')} <span class="badge ${STATUS[k.status]?.cls}">${STATUS[k.status]?.label}</span></li>`).join('')}</ul>` : ''}
          </div>
        </div>
        <div class="card">
          <h3>History</h3>
          <ul class="timeline">${events.length ? events.map((e) => eventLine(e)).join('') : '<li class="muted">No history yet.</li>'}</ul>
          ${moreEvents ? '<button class="btn sm" id="more-ev" style="margin-top:8px">Show older history</button>' : ''}
        </div>
      </div>`;

    drawQR(el.querySelector('#qr'), s);
    el.querySelector('#more-ev')?.addEventListener('click', loadMoreEvents);
    el.querySelectorAll('[data-act]').forEach((b) => { b.onclick = () => act(b.dataset.act, s).catch(showError); });
  }

  return (() => { const u = live(draw); return () => { u(); unsubEvents(); }; })();
}

export function stockUrl(s) {
  return `${location.origin}${location.pathname}#/c/${encodeURIComponent(s.code)}`;
}

export function qrSvg(text, cell = 3) {
  if (!window.qrcode) return '';
  const qr = window.qrcode(0, 'M');
  qr.addData(text);
  qr.make();
  return qr.createSvgTag({ cellSize: cell, margin: 0, scalable: true });
}

function drawQR(box, s) {
  if (!box) return;
  box.innerHTML = qrSvg(stockUrl(s));
  const svg = box.querySelector('svg');
  if (svg) { svg.style.width = '96px'; svg.style.height = '96px'; svg.style.background = '#fff'; svg.style.padding = '4px'; }
}

async function act(action, s) {
  if (action === 'flip') return flipDialog([s]);

  if (action === 'move') {
    const r = await modal({
      title: `Move ${s.code}`, submitLabel: 'Move',
      body: `<div class="form-grid">
        <label class="field"><span>Location</span><input name="location" list="locs" value="${esc(s.location)}" required></label>
        <label class="field"><span>Position (rack/box/slot)</span><input name="position" value="${esc(s.position)}"></label>
        <label class="field"><span>Temperature (°C)</span><input type="number" step="0.5" name="temperature" value="${s.temperature ?? ''}"></label>
        <label class="field full"><span>Note</span><input name="note"></label>
        <datalist id="locs">${locationsInUse().map((l) => `<option value="${esc(l)}">`).join('')}</datalist>
      </div>`,
    });
    if (r) { await moveStock(s, r); toast('Moved ✓'); }
  }

  if (action === 'copy') {
    const r = await modal({
      title: `Make a copy of ${s.code}`, submitLabel: 'Create copy',
      body: `<p class="small muted">Creates a new stock with its own code (<b>${esc(s.code)}.${(s.copyCount || 0) + 1}</b>) linked to this one — e.g. a copy for a student's own collection.</p>
      <div class="form-grid">
        ${isAdmin() ? `<label class="field"><span>Copy belongs to</span><select name="ownerUid" required>${options([['', '— choose person —'], ...activeUsers().map((u) => [u.id, u.name])], state.authUser.uid)}</select></label>
        <label class="field"><span>Type</span><select name="kind">${options([['personal', 'Personal / student copy'], ['lab', 'Lab stock (backup)']], 'personal')}</select></label>`
        : `<p class="small full" style="margin:0">The copy will be <b>your personal stock</b>: you can flip, move, edit and manage it yourself.</p>`}
        <label class="field"><span>Location</span><input name="location" list="locs" value="${esc(s.location)}" required></label>
        <label class="field"><span>Position</span><input name="position"></label>
        <label class="field"><span>Temperature (°C)</span><input type="number" step="0.5" name="temperature" value="${s.temperature ?? ''}"></label>
        <label class="field"><span>Vials</span><input type="number" min="1" name="vials" value="1"></label>
        <label class="field full"><span>Note</span><input name="note" placeholder="e.g. for the RNAi screen"></label>
        <datalist id="locs">${locationsInUse().map((l) => `<option value="${esc(l)}">`).join('')}</datalist>
      </div>`,
    });
    if (!r) return;
    const t = r.temperature ?? s.temperature;
    const res = await createStock({
      ...s, tags: s.tags, ownerUid: r.ownerUid, kind: r.kind, location: r.location, position: r.position,
      temperature: t, vials: r.vials, notes: s.notes, health: 'good',
      flipIntervalDays: t === s.temperature ? s.flipIntervalDays : intervalFor(t), lastFlipped: new Date(),
    }, { parent: s, eventNote: r.note });
    toast(`Copy ${res.code} created ✓`);
    navigate(`/stock/${res.id}`);
  }

  if (action === 'nursery') {
    const r = await modal({
      title: `Send ${s.code} to the nursery`, submitLabel: 'Send to nursery', submitClass: 'nursery',
      body: `<div class="form-grid">
        <label class="field"><span>Problem</span><select name="reason">${options(Object.entries(HEALTH).filter(([k]) => k !== 'good'), 'weak')}</select></label>
        <label class="field" style="display:flex;gap:8px;align-items:center;margin-top:22px"><input type="checkbox" name="flipped" checked> Flipped into fresh food now</label>
        <label class="field full"><span>Details</span><textarea name="note" placeholder="What is wrong? What was done (e.g. added yeast, extra vial)?"></textarea></label>
      </div>
      <p class="small muted">It will move to “${esc(state.settings.nurseryLocation || 'Nursery')}” and be scheduled every ${state.settings.nurseryFlipDays} days. When it recovers, use “Return from nursery” and it goes back to ${esc(s.location || 'its place')}.</p>`,
    });
    if (r) { await sendToNursery(s, r); toast('Sent to nursery'); }
  }

  if (action === 'return') {
    const n = s.nursery || {};
    const r = await modal({
      title: `Return ${s.code} from the nursery`, submitLabel: 'Return to stock collection',
      body: `<label class="field" style="display:flex;gap:8px;align-items:center"><input type="checkbox" name="restoreLocation" checked>
          Put back in its original place: <b>${esc([n.prevLocation, n.prevPosition].filter(Boolean).join(' / ') || '—')}</b></label>
        <label class="field" style="margin-top:12px"><span>Note</span><input name="note" placeholder="e.g. healthy, many adults"></label>`,
    });
    if (r) { await returnFromNursery(s, r); toast('Back in the collection ✓'); }
  }

  if (action === 'health') {
    const r = await modal({
      title: `Health of ${s.code}`, submitLabel: 'Save',
      body: `<label class="field"><span>Status</span><select name="health">${options(Object.entries(HEALTH), s.health || 'good')}</select></label>
        <label class="field" style="margin-top:12px"><span>Note</span><input name="note"></label>
        <p class="small muted">If the stock needs special care, use “Send to nursery” instead.</p>`,
    });
    if (r) { await setHealth(s, r.health, r.note); toast('Saved'); }
  }

  if (action === 'note') {
    const r = await modal({ title: `Note on ${s.code}`, submitLabel: 'Add note', body: '<textarea name="note" required placeholder="Anything worth remembering…"></textarea>' });
    if (r) { await addNote(s, r.note); toast('Note added'); }
  }

  if (action === 'label') {
    sessionStorage.setItem('flystock-labels', JSON.stringify([s.id]));
    navigate('/labels');
  }

  if (action === 'archive') {
    const r = await modal({
      title: `Archive ${s.code}?`, submitLabel: 'Archive', submitClass: 'danger',
      body: '<p>Archived stocks are kept for the record but no longer scheduled for flipping (e.g. the stock died or was discarded).</p><label class="field"><span>Reason</span><input name="note" placeholder="e.g. stock lost, no longer needed"></label>',
    });
    if (r) { await archiveStock(s, true, r.note); toast('Archived'); }
  }

  if (action === 'restore') { await archiveStock(s, false); toast('Restored – flip it soon!'); }

  if (action === 'delete') {
    if (await confirmDialog(`Delete ${s.code}?`, 'This permanently deletes the stock (its history entries remain in the activity log). Archiving is usually better.', 'Delete', 'danger')) {
      await deleteStock(s); toast('Deleted'); navigate('/stocks');
    }
  }
}

export { toDate };
