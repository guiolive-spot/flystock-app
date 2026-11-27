// Copy requests: admins answer them (inbox); viewers/users see their own
import { state, isAdmin, watchRequests, watchMyRequests, answerRequest } from '../data.js';
import { esc, icons, fmtDate, modal, toast, showError } from '../ui.js';

const STATUS = {
  pending: ['Waiting for the lab', 'warn'],
  sent: ['Done – copy prepared/sent', 'ok'],
  declined: ['Declined', 'danger'],
};

export function renderRequests(el) {
  const admin = isAdmin();
  let list = [];
  let show = admin ? 'pending' : 'all';

  const items = (r) => `<ul class="small" style="margin:6px 0 0;padding-left:18px">${(r.items || []).map((i) => `<li>
      ${admin && state.stocksById.get(i.id) ? `<a class="mono" href="#/stock/${esc(i.id)}">${esc(i.code)}</a>` : `<b class="mono">${esc(i.code)}</b>`}
      ${esc(i.name)} <span class="muted mono">${esc(i.genotype)}</span></li>`).join('')}</ul>`;

  const draw = () => {
    const shown = list.filter((r) => show === 'all' || r.status === show);
    el.innerHTML = `
      <div class="page-head">
        <div class="grow"><h1>${admin ? 'Copy requests' : 'My copy requests'}</h1>
          <div class="muted small">${admin
            ? 'Requests from viewers and lab members. Answering here also e-mails the requester (if the e-mail script is set up – see README).'
            : 'The lab answers by e-mail; the status is also shown here.'}</div></div>
        ${admin ? `<select id="show" style="width:auto">
          <option value="pending" ${show === 'pending' ? 'selected' : ''}>Waiting for an answer</option>
          <option value="all" ${show === 'all' ? 'selected' : ''}>All requests</option></select>`
          : `<a class="btn primary" href="#/">${icons.vial}Back to catalog</a>`}
      </div>
      <div class="list">${shown.length ? shown.map((r) => `
        <div class="card">
          <div style="display:flex;flex-wrap:wrap;gap:6px 12px;align-items:center">
            <span class="badge ${STATUS[r.status]?.[1] || ''}">${STATUS[r.status]?.[0] || esc(r.status)}</span>
            ${admin ? `<b>${esc(r.requesterName)}</b> <a href="mailto:${esc(r.requesterEmail)}">${esc(r.requesterEmail)}</a>` : ''}
            <span class="small muted">${fmtDate(r.createdAt, true)} · ${(r.items || []).length} stock(s)</span>
            ${admin && r.status === 'pending' ? `<span style="margin-left:auto" class="btn-row">
              <button class="btn sm primary" data-answer="sent" data-id="${esc(r.id)}">Mark as done</button>
              <button class="btn sm danger" data-answer="declined" data-id="${esc(r.id)}">Decline</button></span>` : ''}
          </div>
          ${items(r)}
          ${r.message ? `<p class="small" style="margin:8px 0 0">“${esc(r.message)}”</p>` : ''}
          ${r.status !== 'pending' ? `<p class="small muted" style="margin:8px 0 0">Answered by ${esc(r.handledBy || 'the lab')} · ${fmtDate(r.handledAt, true)}${r.reply ? ` — “${esc(r.reply)}”` : ''}</p>` : ''}
        </div>`).join('')
        : `<div class="card empty">${admin && show === 'pending' ? 'No requests waiting 🎉' : 'No requests yet.'}${!admin ? ' <a href="#/">Browse the catalog</a>' : ''}</div>`}
      </div>`;
    el.querySelector('#show')?.addEventListener('change', (e) => { show = e.target.value; draw(); });
  };

  el.addEventListener('click', async (e) => {
    const b = e.target.closest('[data-answer]');
    if (!b) return;
    const r = list.find((x) => x.id === b.dataset.id);
    const done = b.dataset.answer === 'sent';
    const ans = await modal({
      title: done ? `Mark the request from ${r.requesterName} as done` : `Decline the request from ${r.requesterName}`,
      submitLabel: done ? 'Mark as done' : 'Decline', submitClass: done ? 'primary' : 'danger',
      body: `<label class="field"><span>Message to ${esc(r.requesterName)} (optional, sent by e-mail)</span>
        <textarea name="reply" placeholder="${done ? 'e.g. The vials are ready to pick up in room 12.' : 'e.g. This line is not available at the moment.'}"></textarea></label>`,
    });
    if (!ans) return;
    try { await answerRequest(r.id, b.dataset.answer, ans.reply); toast('Saved ✓'); } catch (err) { showError(err); }
  });

  const unsub = (admin ? watchRequests : watchMyRequests)((l) => { list = l; draw(); });
  draw();
  return () => unsub();
}
