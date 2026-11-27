import { state, watchActivity } from '../data.js';
import { esc, options, downloadFile, toCSV, isoDay, fmtDate } from '../ui.js';
import { eventLine } from './stock.js';

const TYPES = [['', 'All actions'], ['flipped', 'Flips'], ['created', 'New stocks'], ['copied', 'Copies'], ['moved', 'Moves'],
  ['to_nursery', 'To nursery'], ['from_nursery', 'From nursery'], ['edited', 'Edits'], ['archived', 'Archived'], ['deleted', 'Deleted'], ['note', 'Notes']];

export function renderActivity(el) {
  let events = [];
  let type = '', who = '', n = 50, more = false;
  el.innerHTML = `
    <div class="page-head"><div class="grow"><h1>Activity log</h1><div class="muted small">Everything that happened to the stocks, by whom and when.</div></div>
      <button class="btn" id="csv">Export CSV</button></div>
    <div class="filters">
      <select id="type">${options(TYPES, '')}</select>
      <select id="who">${options([['', 'Everyone'], ...state.users.map((u) => [u.id, u.name])], '')}</select>
    </div>
    <div class="card"><ul class="timeline" id="tl"></ul>
    <div style="text-align:center;margin-top:8px"><button class="btn sm" id="more">Load more</button></div></div>`;
  const tl = el.querySelector('#tl');
  const draw = () => {
    const list = events.filter((e) => (!type || e.type === type) && (!who || e.by === who));
    el.querySelector('#more').hidden = !more;
    tl.innerHTML = list.length ? list.map((e) => eventLine(e, { withStock: true })).join('') : '<li class="muted">No activity.</li>';
  };
  const listen = () => watchActivity(n, (ev, m) => { events = ev; more = m; draw(); });
  let unsub = listen();
  el.querySelector('#type').onchange = (e) => { type = e.target.value; draw(); };
  el.querySelector('#who').onchange = (e) => { who = e.target.value; draw(); };
  el.querySelector('#more').onclick = () => { unsub(); n += 100; unsub = listen(); };
  el.querySelector('#csv').onclick = () => downloadFile(`flystock-activity-${isoDay()}.csv`, '﻿' + toCSV([
    ['date', 'stock', 'name', 'action', 'by', 'note', 'details'],
    ...events.map((e) => [fmtDate(e.at, true), e.stockCode, e.stockName, e.type, e.byName, e.note, JSON.stringify(e.details || {})]),
  ]));
  return () => unsub();
}
