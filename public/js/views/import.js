// Spreadsheet import: upload/paste → map columns → set defaults → preview → import (→ undo)
import { state, importStocks, watchImports, undoImport, intervalFor, activeUsers, saveSettings, locationsInUse, HEALTH, KINDS, loadArchived, allKnownStocks } from '../data.js';
import { esc, icons, options, toast, showError, fmtDate, isoDay, parseCSV, confirmDialog, toDate } from '../ui.js';
import { navigate } from '../app.js';

export const XLSX_URL = 'https://cdnjs.cloudflare.com/ajax/libs/xlsx/0.18.5/xlsx.full.min.js';
let xlsxPromise = null;
export function loadXLSX() {
  if (window.XLSX) return Promise.resolve(window.XLSX);
  xlsxPromise ??= new Promise((resolve, reject) => {
    const sc = document.createElement('script');
    sc.src = XLSX_URL;
    sc.onload = () => resolve(window.XLSX);
    sc.onerror = () => { xlsxPromise = null; reject(new Error('Could not load the Excel reader. Check the internet connection, or save the sheet as CSV.')); };
    document.head.appendChild(sc);
  });
  return xlsxPromise;
}

// ------------------------------------------------------------------ target fields
// multi: several spreadsheet columns can feed this field (values are joined)
export const FIELDS = [
  { key: 'code', label: 'Stock code', help: 'Your lab code (e.g. DM-0001). Leave empty to let FlyStock generate one.', ex: 'DM-0001',
    syn: ['code', 'stockcode', 'codigo', 'cod', 'flystockcode'] },
  { key: 'legacyCode', label: 'Previous ID', help: 'Old number/ID used in your lab before FlyStock. Kept and searchable.', ex: '137',
    syn: ['previousid', 'oldid', 'oldcode', 'oldnumber', 'id', 'labid', 'stockid', 'no', 'n', 'nr', 'num', 'number', 'stocknumber', 'stockno', 'stock', 'labnumber', 'numero', 'identificacao', 'line', 'lineid'] },
  { key: 'name', label: 'Name', help: 'Short name / nickname of the line.', ex: 'UAS-GFP', req: true,
    syn: ['name', 'shortname', 'nickname', 'stockname', 'nome', 'linename', 'alias', 'apelido', 'strain', 'linhagem'] },
  { key: 'genotype', label: 'Genotype', help: 'Full genotype (FlyBase notation).', ex: 'w[1118]; P{UAS-GFP}attP2', req: true,
    syn: ['genotype', 'genotypes', 'fullgenotype', 'genotipo', 'genotipos'] },
  { key: 'kind', label: 'Type', help: '“lab” or “personal/student”. Words like student, personal, copy, aluno → personal.', ex: 'lab',
    syn: ['type', 'kind', 'tipo', 'collection', 'colecao'] },
  { key: 'status', label: 'Status', help: 'Rows saying dead, lost, discarded, morto, perdido… are imported as archived.', ex: 'active',
    syn: ['status', 'situacao', 'alive', 'vivo', 'state'] },
  { key: 'source', label: 'Source', help: 'Where the stock came from.', ex: 'BDSC',
    syn: ['source', 'origin', 'from', 'origem', 'fonte', 'procedencia', 'stockcenter', 'center', 'centro', 'obtainedfrom', 'donor', 'doador'] },
  { key: 'sourceId', label: 'Source stock #', help: 'Stock-centre number (Bloomington, VDRC, Kyoto…).', ex: '32186',
    syn: ['sourceid', 'sourcestock', 'sourcenumber', 'bdsc', 'bdscnumber', 'bl', 'blnumber', 'bloomington', 'bloomingtonnumber', 'vdrc', 'vdrcid', 'kyoto', 'dgrc', 'catalog', 'catalogo', 'centerid', 'stockcenterid', 'stockcenternumber'] },
  { key: 'chromosomes', label: 'Chromosome(s)', help: 'Chromosome(s) carrying the insertion.', ex: '3',
    syn: ['chromosome', 'chromosomes', 'chr', 'chrom', 'cromossomo', 'cromossomos'] },
  { key: 'balancers', label: 'Balancers', help: '', ex: 'TM6B',
    syn: ['balancer', 'balancers', 'balanceador', 'balanceadores'] },
  { key: 'markers', label: 'Markers', help: '', ex: 'w+',
    syn: ['marker', 'markers', 'marcador', 'marcadores'] },
  { key: 'tags', label: 'Tags', help: 'Keywords separated by commas or semicolons. Several columns can be tags.', ex: 'GAL4, reporter', multi: true,
    syn: ['tags', 'tag', 'keywords', 'category', 'categoria', 'project', 'projeto', 'group', 'grupo', 'class', 'classe'] },
  { key: 'location', label: 'Location', help: 'Incubator / room / shelf. Several columns are joined with “ / ”.', ex: 'Incubator 1', multi: true,
    syn: ['location', 'local', 'localizacao', 'incubator', 'incubadora', 'estufa', 'room', 'sala', 'shelf', 'prateleira', 'storage'] },
  { key: 'position', label: 'Position', help: 'Rack / box / slot. Several columns (e.g. Box + Slot) are joined.', ex: 'Box 3, slot 12', multi: true,
    syn: ['position', 'posicao', 'box', 'caixa', 'rack', 'slot', 'tray', 'bandeja', 'well', 'row', 'col'] },
  { key: 'temperature', label: 'Temperature (°C)', help: 'Number like 25, “25 °C”, or RT (room temperature).', ex: '25',
    syn: ['temperature', 'temp', 'temperatura', 'c', 'degrees', 'graus'] },
  { key: 'flipIntervalDays', label: 'Flip every (days)', help: 'Empty → default for the temperature.', ex: '14',
    syn: ['flipevery', 'flipinterval', 'interval', 'intervalo', 'frequency', 'frequencia', 'days', 'dias', 'transferinterval'] },
  { key: 'lastFlipped', label: 'Last flipped', help: 'Date of the last flip/transfer (Excel date, 2026-11-20, 20/11/2026…).', ex: '2026-11-20',
    syn: ['lastflipped', 'lastflip', 'flipped', 'dateflipped', 'flipdate', 'lasttransfer', 'transferred', 'transfer', 'transferdate', 'date', 'data', 'troca', 'datatroca', 'ultimatroca', 'repique', 'ultimorepique', 'datarepique', 'changed', 'lastchanged'] },
  { key: 'vials', label: 'Vials', help: 'Number of vials/bottles kept.', ex: '2',
    syn: ['vials', 'vial', 'tubes', 'tubos', 'frascos', 'bottles', 'copies', 'numberofvials', 'nvials'] },
  { key: 'owner', label: 'Responsible', help: 'E-mail or name of a lab member. Unknown names are kept and can be linked later.', ex: 'ana@uni.br',
    syn: ['responsible', 'owner', 'person', 'keeper', 'maintainer', 'user', 'student', 'responsavel', 'dono', 'aluno', 'pessoa', 'email', 'who', 'quem', 'curator'] },
  { key: 'health', label: 'Health', help: 'good, weak, mites, contaminated, dry… (other text → “Other problem”).', ex: 'good',
    syn: ['health', 'condition', 'condicao', 'saude', 'estado', 'quality'] },
  { key: 'notes', label: 'Notes', help: 'Several columns can go to notes; each is prefixed with its column name.', ex: 'balancer: Tb', multi: true,
    syn: ['notes', 'note', 'comments', 'comment', 'remarks', 'obs', 'observacoes', 'observacao', 'observations', 'description', 'descricao', 'phenotype', 'fenotipo', 'info', 'details', 'reference', 'referencia', 'publication'] },
];
const FIELD = Object.fromEntries(FIELDS.map((f) => [f.key, f]));

export const norm = (h) => String(h ?? '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase()
  .replace(/\(.*?\)/g, '').replace(/[^a-z0-9]/g, '');

/** Guess the target field for a header. Saved mappings from earlier imports win. */
export function guessField(header, saved = {}) {
  const h = norm(header);
  if (!h) return '';
  if (saved[h] !== undefined) return saved[h];
  for (const f of FIELDS) if (f.syn.includes(h)) return f.key;
  for (const f of FIELDS) if (f.syn.some((s) => s.length >= 4 && (h.startsWith(s) || h.endsWith(s)))) return f.key;
  for (const f of FIELDS) if (f.syn.some((s) => s.length >= 5 && h.includes(s))) return f.key;
  return '';
}

// ------------------------------------------------------------------ value parsing
export function parseDate(v, order = 'DMY') {
  if (v == null || v === '') return null;
  if (v instanceof Date) return Number.isNaN(v.getTime()) ? undefined : new Date(v.getFullYear(), v.getMonth(), v.getDate(), 12);
  if (typeof v === 'number') { // Excel serial date
    if (v > 20000 && v < 80000) { const d = new Date(Math.round((v - 25569) * 86400000)); return new Date(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate(), 12); }
    return undefined;
  }
  const s = String(v).trim();
  let m = s.match(/^(\d{4})[-/.](\d{1,2})[-/.](\d{1,2})/);
  if (m) return mk(+m[1], +m[2], +m[3]);
  m = s.match(/^(\d{1,2})[-/.](\d{1,2})[-/.](\d{2,4})$/);
  if (m) {
    let [a, b, y] = [+m[1], +m[2], +m[3]];
    if (y < 100) y += 2000;
    if (order === 'MDY' || (a <= 12 && b > 12)) [a, b] = [b, a];
    return mk(y, b, a);
  }
  // written-out dates: "23 de novembro de 2026", "23 nov 2026", "23 November 2026", "November 23, 2026"
  const low = s.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[.,]/g, ' ');
  m = low.match(/^(\d{1,2})\s+(?:de\s+)?([a-z]+)\s+(?:de\s+)?(\d{4})$/) || low.match(/^([a-z]+)\s+(\d{1,2})\s+(\d{4})$/);
  if (m) {
    const [d, name] = /^\d/.test(m[1]) ? [+m[1], m[2]] : [+m[2], m[1]];
    const mo = monthNumber(name);
    if (mo) return mk(+m[3], mo, d);
  }
  const t = Date.parse(s);
  return Number.isNaN(t) ? undefined : parseDate(new Date(t));
  function mk(y, mo, d) {
    const dt = new Date(y, mo - 1, d, 12);
    return dt.getMonth() === mo - 1 && dt.getDate() === d ? dt : undefined;
  }
}

const MONTHS = [
  ['jan', 'janeiro', 'january', 'enero'], ['fev', 'fevereiro', 'feb', 'february', 'febrero'], ['mar', 'marco', 'march', 'marzo'],
  ['abr', 'abril', 'apr', 'april'], ['mai', 'maio', 'may', 'mayo'], ['jun', 'junho', 'june', 'junio'], ['jul', 'julho', 'july', 'julio'],
  ['ago', 'agosto', 'aug', 'august'], ['set', 'setembro', 'sep', 'sept', 'september', 'septiembre'], ['out', 'outubro', 'oct', 'october', 'octubre'],
  ['nov', 'novembro', 'november', 'noviembre'], ['dez', 'dezembro', 'dec', 'december', 'dic', 'diciembre'],
];
function monthNumber(name) {
  const i = MONTHS.findIndex((names) => names.includes(name));
  return i >= 0 ? i + 1 : 0;
}

function parseTemp(v) {
  if (v == null || v === '') return null;
  if (typeof v === 'number') return v;
  const s = String(v).toLowerCase();
  if (/\b(rt|room|ambient|ambiente|bancada|bench)\b/.test(s)) return 22;
  const m = s.replace(',', '.').match(/-?\d+(\.\d+)?/);
  return m ? Number(m[0]) : undefined;
}

function parseHealth(v) {
  const s = norm(v);
  if (!s) return ['good'];
  if (/^(good|ok|bom|boa|healthy|saudavel|fine|normal)/.test(s)) return ['good'];
  if (/mite|acaro/.test(s)) return ['mites'];
  if (/mold|mould|fung|bacter|contam|mofo/.test(s)) return ['contaminated'];
  if (/dry|seco|seca/.test(s)) return ['dry'];
  if (/weak|few|fraco|fraca|poucas|sick|doente|nursery|bercario/.test(s)) return ['weak'];
  if (/marker|marcador|phenotype|fenotipo/.test(s)) return ['lost_marker'];
  return ['other', String(v)];
}

const isArchivedStatus = (v) => /dead|lost|discard|archiv|extinct|gone|morto|morta|perdid|descart|extint|inativ|inactive/.test(norm(v));
const isPersonalKind = (v) => /student|personal|copy|aluno|pessoal|copia|private|own/.test(norm(v));

function matchOwner(v) {
  const s = String(v ?? '').trim();
  if (!s) return { uid: '', hint: '' };
  const users = activeUsers().concat(state.users.filter((u) => u.role === 'pending'));
  const low = s.toLowerCase();
  let u = users.find((x) => (x.email || '').toLowerCase() === low);
  if (!u) u = users.find((x) => norm(x.name) === norm(s));
  if (!u) {
    // unique first-name / initials match ("Ana", "Ana B.")
    const first = norm(s.split(/[\s.]+/)[0]);
    const c = users.filter((x) => norm((x.name || '').split(' ')[0]) === first);
    if (first.length >= 3 && c.length === 1) u = c[0];
  }
  return u ? { uid: u.id, hint: '', matched: u.name } : { uid: '', hint: s };
}

const cellText = (v) => (v instanceof Date ? isoDay(v) : String(v ?? '').trim());

// ------------------------------------------------------------------ the page
export function renderImport(el) {
  const st = {
    fileName: '', workbook: null, sheetNames: [], sheet: '', grid: [], headerRow: 0,
    headers: [], mapping: [], dateOrder: (navigator.language || '').toLowerCase() === 'en-us' ? 'MDY' : 'DMY',
    codeMode: 'generate', skipDup: true, missingFlip: 'today', remember: true,
    defaults: { location: '', temperature: state.settings.defaultTemperature, ownerUid: '', kind: 'lab' },
    result: null, onlyIssues: false,
  };
  let unsubImports = () => {};
  loadArchived().catch(() => {}); // so duplicate detection also sees archived stocks

  el.innerHTML = `
    <div class="page-head">
      <a class="btn icon" href="#/admin" aria-label="Back">${icons.back}</a>
      <div class="grow"><h1>Import stocks</h1>
        <div class="muted small">Bring your existing stock list into FlyStock. Any spreadsheet layout works: you tell FlyStock which column is which.</div></div>
    </div>

    <div class="card">
      <h3>1 · Your spreadsheet</h3>
      <p class="small muted">Excel (.xlsx, .xls), OpenDocument (.ods) or CSV. Or copy the cells in Excel / Google Sheets and paste them below.
        Starting from scratch? Use the template — it already has the right columns and an instructions sheet.</p>
      <div class="btn-row">
        <label class="btn primary">${icons.upload}Choose file…<input type="file" id="file" accept=".xlsx,.xls,.xlsm,.ods,.csv,.tsv,.txt" hidden></label>
        <button class="btn" id="paste-toggle">Paste cells</button>
        <button class="btn" id="tpl-xlsx">${icons.download}Template (Excel)</button>
        <button class="btn" id="tpl-csv">${icons.download}Template (CSV)</button>
        <button class="btn" id="help-toggle">Column guide</button>
      </div>
      <div id="paste-box" hidden style="margin-top:12px">
        <textarea id="paste" placeholder="Paste here (include the header row)…" style="min-height:120px;font-family:ui-monospace,monospace;font-size:.8rem"></textarea>
        <div class="btn-row" style="margin-top:8px"><button class="btn primary" id="paste-go">Use pasted data</button></div>
      </div>
      <div id="dropzone" class="dropzone">…or drop a file here</div>
      <div id="help" hidden style="margin-top:12px">${fieldGuide()}</div>
    </div>

    <div id="work"></div>

    <div class="card" id="history-card"><h3>Previous imports</h3><div id="history" class="small muted">Loading…</div></div>`;

  // ---- step 1: input
  const fileIn = el.querySelector('#file');
  fileIn.onchange = () => { if (fileIn.files[0]) readFile(fileIn.files[0]); fileIn.value = ''; };
  el.querySelector('#paste-toggle').onclick = () => { const b = el.querySelector('#paste-box'); b.hidden = !b.hidden; if (!b.hidden) el.querySelector('#paste').focus(); };
  el.querySelector('#help-toggle').onclick = () => { const b = el.querySelector('#help'); b.hidden = !b.hidden; };
  el.querySelector('#paste-go').onclick = () => {
    const text = el.querySelector('#paste').value;
    if (!text.trim()) return toast('Nothing pasted yet', 'error');
    const grid = text.includes('\t') ? text.replace(/\r/g, '').split('\n').filter((l) => l.trim()).map((l) => l.split('\t')) : parseCSV(text);
    loadGrid(grid, 'pasted data');
  };
  el.querySelector('#tpl-xlsx').onclick = () => downloadTemplate('xlsx').catch(showError);
  el.querySelector('#tpl-csv').onclick = () => downloadTemplate('csv').catch(showError);
  const dz = el.querySelector('#dropzone');
  dz.addEventListener('dragover', (e) => { e.preventDefault(); dz.classList.add('over'); });
  dz.addEventListener('dragleave', () => dz.classList.remove('over'));
  dz.addEventListener('drop', (e) => { e.preventDefault(); dz.classList.remove('over'); if (e.dataTransfer.files[0]) readFile(e.dataTransfer.files[0]); });

  async function readFile(file) {
    try {
      st.fileName = file.name;
      if (/\.(csv|tsv|txt)$/i.test(file.name)) {
        const text = (await file.text()).replace(/^﻿/, '');
        const grid = /\.tsv$/i.test(file.name) || (text.split('\n')[0].includes('\t')) ? text.replace(/\r/g, '').split('\n').filter((l) => l.trim()).map((l) => l.split('\t')) : parseCSV(text);
        return loadGrid(grid, file.name);
      }
      const XLSX = await loadXLSX();
      const wb = XLSX.read(await file.arrayBuffer(), { type: 'array', cellDates: true });
      st.workbook = wb;
      st.sheetNames = wb.SheetNames.filter((n) => !/^(instru|readme|help|ajuda|leia)/i.test(n));
      if (!st.sheetNames.length) st.sheetNames = wb.SheetNames;
      // pick the sheet with most rows
      st.sheet = st.sheetNames.reduce((best, n) => (sheetGrid(n).length > sheetGrid(best).length ? n : best), st.sheetNames[0]);
      loadGrid(sheetGrid(st.sheet), file.name, true);
    } catch (err) { showError(err); }
  }

  function sheetGrid(name) {
    const ws = st.workbook.Sheets[name];
    const range = window.XLSX.utils.decode_range(ws['!ref'] || 'A1');
    const grid = window.XLSX.utils.sheet_to_json(ws, { header: 1, raw: true, defval: '', blankrows: true });
    // pad so that grid row i == spreadsheet row i+1
    return Array.from({ length: range.s.r }, () => []).concat(grid);
  }

  function loadGrid(grid, name, keepWorkbook = false) {
    if (!keepWorkbook) { st.workbook = null; st.sheetNames = []; }
    st.fileName = name;
    st.grid = grid;
    if (!grid.some((r) => r.some((c) => cellText(c) !== ''))) return toast('The sheet looks empty.', 'error');
    // header row = first row (within the first 15) with at least 2 filled text cells
    st.headerRow = Math.max(0, st.grid.slice(0, 15).findIndex((r) => r.filter((c) => typeof c === 'string' && c.trim()).length >= 2));
    setupHeaders();
    st.result = null;
    drawWork();
    el.querySelector('#work').scrollIntoView({ behavior: 'smooth', block: 'start' });
  }

  function setupHeaders() {
    const width = Math.max(...st.grid.map((r) => r.length));
    const hdr = st.grid[st.headerRow] || [];
    st.headers = Array.from({ length: width }, (_, i) => cellText(hdr[i]) || `Column ${colLetter(i)}`);
    const saved = state.settings.importMapping || {};
    const taken = new Set();
    st.mapping = st.headers.map((h) => {
      let f = guessField(h, saved);
      // non-multi fields: only the first matching column gets it
      if (f && !FIELD[f]?.multi && taken.has(f)) f = '';
      if (f) taken.add(f);
      return f;
    });
    detectDateOrder();
  }

  // Day/month order: look at the data itself (e.g. 31/10 can only be day-first)
  function detectDateOrder() {
    const col = st.mapping.indexOf('lastFlipped');
    st.dateHint = '';
    if (col < 0) return;
    let dmy = 0, mdy = 0;
    for (const r of dataRows()) {
      const m = String(r[col] ?? '').trim().match(/^(\d{1,2})[-/.](\d{1,2})[-/.]\d{2,4}$/);
      if (!m) continue;
      if (+m[1] > 12 && +m[2] <= 12) dmy++;
      if (+m[2] > 12 && +m[1] <= 12) mdy++;
    }
    if (dmy && !mdy) { st.dateOrder = 'DMY'; st.dateHint = 'Detected from your data: day/month/year.'; }
    else if (mdy && !dmy) { st.dateOrder = 'MDY'; st.dateHint = 'Detected from your data: month/day/year.'; }
    else if (dmy && mdy) st.dateHint = 'Your dates mix both orders — please check the preview.';
    else st.dateHint = 'Could not tell from the data — please check this setting.';
  }

  const dataRows = () => st.grid.slice(st.headerRow + 1);

  // ---- steps 2-4
  function drawWork() {
    const rows = dataRows();
    const work = el.querySelector('#work');
    const mappedKeys = new Set(st.mapping.filter(Boolean));
    work.innerHTML = `
      <div class="card">
        <h3>2 · Match your columns</h3>
        <p class="small muted"><b>${esc(st.fileName)}</b> · ${rows.filter((r) => r.some((c) => cellText(c))).length} data row(s).
          FlyStock guessed the matches below — check them and fix any that are wrong. Columns set to “Don’t import” are ignored.</p>
        <div class="form-grid" style="margin-bottom:12px">
          ${st.sheetNames.length > 1 ? `<label class="field"><span>Sheet</span><select id="sheet">${options(st.sheetNames, st.sheet)}</select></label>` : ''}
          <label class="field"><span>Header row</span><select id="hdr">${options(st.grid.slice(0, 15).map((r, i) => [i, r]).filter(([, r]) => r.some((c) => cellText(c))).map(([i, r]) => [i, `Row ${i + 1}: ${r.slice(0, 4).map(cellText).filter(Boolean).join(' | ').slice(0, 60)}`]), st.headerRow)}</select></label>
        </div>
        <div class="table-wrap"><table class="table map-table">
          <thead><tr><th>Your column</th><th>Example values</th><th>Goes into FlyStock field</th></tr></thead>
          <tbody>${st.headers.map((h, i) => {
            const samples = rows.map((r) => cellText(r[i])).filter(Boolean).slice(0, 3);
            return `<tr class="${st.mapping[i] ? 'mapped' : ''}">
              <td><b>${esc(h)}</b></td>
              <td class="small muted samples">${samples.map(esc).join('<br><span class="hide-wide"> · </span>') || '<i>empty</i>'}</td>
              <td><select data-col="${i}">${options([['', '— Don’t import —'], ...FIELDS.map((f) => [f.key, f.label + (f.req ? ' *' : '')])], st.mapping[i])}</select></td></tr>`;
          }).join('')}</tbody></table></div>
        <div class="btn-row" style="margin-top:8px">
          <button class="btn sm" id="rest-notes">Put all unmatched columns into Notes</button>
          <button class="btn sm" id="clear-map">Clear all matches</button>
        </div>
        ${!mappedKeys.has('name') && !mappedKeys.has('genotype') ? '<p class="badge danger" style="margin-top:8px">Match at least a Name or a Genotype column.</p>' : ''}
      </div>

      <div class="card">
        <h3>3 · Options</h3>
        <div class="form-grid">
          <label class="field"><span>Stock codes</span><select id="codeMode">${options([
            ['generate', `Generate new FlyStock codes (${state.settings.codePrefix}-0001…); keep old codes as “Previous ID”`],
            ['keep', 'Keep the codes from my spreadsheet (generate only where empty)']], st.codeMode)}</select></label>
          <label class="field"><span>Dates in my sheet are written as</span><select id="dateOrder">${options([['DMY', 'day/month/year (20/11/2026)'], ['MDY', 'month/day/year (11/20/2026)']], st.dateOrder)}</select>
            <small>${st.dateHint ? `<span class="badge ${/Detected/.test(st.dateHint) ? 'ok' : 'warn'}" style="white-space:normal">${esc(st.dateHint)}</span> ` : ''}ISO (2026-11-20) and real Excel dates are always understood.</small></label>
          <label class="field"><span>When “last flipped” is missing</span><select id="missingFlip">${options([['today', 'Assume flipped today'], ['due', 'Mark as due today (needs flipping)']], st.missingFlip)}</select></label>
          <label class="field"><span>Default location (empty cells)</span><input id="d-location" list="imp-locs" value="${esc(st.defaults.location)}" placeholder="e.g. Incubator 1"></label>
          <label class="field"><span>Default temperature (°C)</span><input id="d-temperature" type="number" step="0.5" value="${esc(st.defaults.temperature)}"></label>
          <label class="field"><span>Default responsible person</span><select id="d-owner">${options([['', '— nobody —'], ...activeUsers().map((u) => [u.id, u.name])], st.defaults.ownerUid)}</select></label>
          <label class="field"><span>Default type</span><select id="d-kind">${options(Object.entries(KINDS), st.defaults.kind)}</select></label>
          <label class="field" style="display:flex;gap:8px;align-items:center;margin-top:22px"><input type="checkbox" id="skipDup" ${st.skipDup ? 'checked' : ''}> Skip rows already in FlyStock (same code / previous ID)</label>
          <label class="field" style="display:flex;gap:8px;align-items:center;margin-top:22px"><input type="checkbox" id="remember" ${st.remember ? 'checked' : ''}> Remember these column matches for next time</label>
        </div>
        <datalist id="imp-locs">${locationsInUse().map((l) => `<option value="${esc(l)}">`).join('')}</datalist>
      </div>

      <div class="card" id="preview-card"></div>`;

    work.querySelector('#sheet')?.addEventListener('change', (e) => { st.sheet = e.target.value; loadGrid(sheetGrid(st.sheet), st.fileName, true); });
    work.querySelector('#hdr').onchange = (e) => { st.headerRow = Number(e.target.value); setupHeaders(); drawWork(); };
    work.querySelectorAll('[data-col]').forEach((s) => {
      s.onchange = () => {
        const i = Number(s.dataset.col), f = s.value;
        // a single-value field can only come from one column: unset the other one
        if (f && !FIELD[f].multi) st.mapping = st.mapping.map((m, j) => (m === f && j !== i ? '' : m));
        st.mapping[i] = f;
        if (f === 'lastFlipped') detectDateOrder();
        drawWork();
      };
    });
    work.querySelector('#rest-notes').onclick = () => {
      st.mapping = st.mapping.map((m, i) => m || (dataRows().some((r) => cellText(r[i])) ? 'notes' : ''));
      drawWork();
    };
    work.querySelector('#clear-map').onclick = () => { st.mapping = st.mapping.map(() => ''); drawWork(); };
    const bind = (id, fn) => { const x = work.querySelector(id); x.addEventListener('change', () => { fn(x); drawPreview(); }); };
    bind('#codeMode', (x) => { st.codeMode = x.value; });
    bind('#dateOrder', (x) => { st.dateOrder = x.value; });
    bind('#missingFlip', (x) => { st.missingFlip = x.value; });
    bind('#d-location', (x) => { st.defaults.location = x.value.trim(); });
    bind('#d-temperature', (x) => { st.defaults.temperature = x.value === '' ? state.settings.defaultTemperature : Number(x.value); });
    bind('#d-owner', (x) => { st.defaults.ownerUid = x.value; });
    bind('#d-kind', (x) => { st.defaults.kind = x.value; });
    bind('#skipDup', (x) => { st.skipDup = x.checked; });
    bind('#remember', (x) => { st.remember = x.checked; });
    drawPreview();
  }

  // ---- transform all rows
  function transform() {
    const known = allKnownStocks().filter((s) => s.status !== 'deleted');
    const existingCodes = new Set(known.map((s) => (s.code || '').toLowerCase()));
    const existingLegacy = new Set(known.map((s) => (s.legacyCode || '').toLowerCase()).filter(Boolean));
    const seenCodes = new Set();
    const today = new Date(); today.setHours(12, 0, 0, 0);
    const cols = (key) => st.mapping.map((m, i) => (m === key ? i : -1)).filter((i) => i >= 0);
    const raw = (r, key) => { const c = cols(key); return c.length ? r[c[0]] : ''; };
    const txt = (r, key, sep) => cols(key).map((i) => cellText(r[i])).filter(Boolean).join(sep);

    const seenLegacy = new Set();
    return dataRows().map((r, idx) => [r, st.headerRow + idx + 2]).filter(([r]) => r.some((c) => cellText(c) !== '')).map(([r, rowNo]) => {
      const out = { rowNo, warnings: [], skip: '' };
      const rec = {};
      rec.name = txt(r, 'name', ' ');
      rec.genotype = txt(r, 'genotype', ' ');
      if (!rec.name && !rec.genotype) { out.skip = 'no name or genotype'; out.rec = rec; return out; }
      if (!rec.name) rec.name = rec.genotype.length > 40 ? rec.genotype.slice(0, 40) + '…' : rec.genotype;
      if (!rec.genotype) out.warnings.push('no genotype');

      // codes
      let code = txt(r, 'code', '');
      rec.legacyCode = txt(r, 'legacyCode', ' ');
      if (st.codeMode === 'generate') {
        if (code && !rec.legacyCode) rec.legacyCode = code;
        code = '';
      } else if (code) {
        if (existingCodes.has(code.toLowerCase())) {
          if (st.skipDup) { out.skip = `code ${code} already in FlyStock`; }
          else { out.warnings.push(`code ${code} exists → new code`); if (!rec.legacyCode) rec.legacyCode = code; code = ''; }
        } else if (seenCodes.has(code.toLowerCase())) {
          out.warnings.push(`code ${code} repeated in sheet → new code`); if (!rec.legacyCode) rec.legacyCode = code; code = '';
        }
      }
      if (code) seenCodes.add(code.toLowerCase());
      rec.code = code;
      if (!out.skip && st.skipDup && rec.legacyCode && existingLegacy.has(rec.legacyCode.toLowerCase())) out.skip = `previous ID ${rec.legacyCode} already imported`;
      if (!out.skip && rec.legacyCode) {
        if (seenLegacy.has(rec.legacyCode.toLowerCase())) out.warnings.push(`previous ID ${rec.legacyCode} appears more than once in the sheet`);
        seenLegacy.add(rec.legacyCode.toLowerCase());
      }

      // simple text fields
      for (const k of ['source', 'sourceId', 'chromosomes', 'balancers', 'markers']) rec[k] = txt(r, k, ' ');
      rec.location = txt(r, 'location', ' / ') || st.defaults.location;
      rec.position = txt(r, 'position', ' / ');
      rec.tags = [...new Set(cols('tags').flatMap((i) => cellText(r[i]).split(/[;,]/)).map((t) => t.trim()).filter(Boolean))];

      // notes: several columns → "Column: value" lines
      const noteCols = cols('notes');
      rec.notes = noteCols.map((i) => {
        const v = cellText(r[i]);
        if (!v) return '';
        return noteCols.length > 1 || FIELD.notes.syn.every((s) => s !== norm(st.headers[i])) ? `${st.headers[i]}: ${v}` : v;
      }).filter(Boolean).join('\n');

      // numbers
      const t = parseTemp(raw(r, 'temperature'));
      if (t === undefined) out.warnings.push(`temperature “${cellText(raw(r, 'temperature'))}” not understood → ${st.defaults.temperature} °C`);
      rec.temperature = t ?? st.defaults.temperature;
      const iv = parseInt(cellText(raw(r, 'flipIntervalDays')), 10);
      rec.flipIntervalDays = iv > 0 && iv < 400 ? iv : intervalFor(rec.temperature);
      const vials = parseInt(cellText(raw(r, 'vials')), 10);
      rec.vials = Number.isNaN(vials) ? null : vials;

      // date
      const dRaw = raw(r, 'lastFlipped');
      let d = parseDate(dRaw, st.dateOrder);
      if (d === undefined) { out.warnings.push(`date “${cellText(dRaw)}” not understood`); d = null; }
      if (d && d > today) { out.warnings.push('last-flipped date is in the future → today'); d = today; }
      if (!d) d = st.missingFlip === 'due' ? new Date(today.getTime() - rec.flipIntervalDays * 86400000) : today;
      rec.lastFlipped = d;

      // people & status
      const ownerTxt = txt(r, 'owner', ' ');
      if (ownerTxt) {
        const m = matchOwner(ownerTxt);
        rec.ownerUid = m.uid; rec.ownerHint = m.hint;
        if (m.hint) out.warnings.push(`“${m.hint}” is not a FlyStock user yet (kept as text)`);
      } else rec.ownerUid = st.defaults.ownerUid;
      const kindTxt = txt(r, 'kind', ' ');
      rec.kind = kindTxt ? (isPersonalKind(kindTxt) ? 'personal' : 'lab') : st.defaults.kind;
      const statusTxt = txt(r, 'status', ' ');
      rec.status = statusTxt && isArchivedStatus(statusTxt) ? 'archived' : 'active';
      const [health, healthText] = parseHealth(txt(r, 'health', ' '));
      rec.health = health;
      if (healthText) rec.notes = [rec.notes, `Health: ${healthText}`].filter(Boolean).join('\n');
      if (!rec.location) out.warnings.push('no location');

      out.rec = rec;
      return out;
    });
  }

  function drawPreview() {
    const card = el.querySelector('#preview-card');
    if (!card) return;
    const mapped = new Set(st.mapping.filter(Boolean));
    if (!mapped.has('name') && !mapped.has('genotype')) { card.innerHTML = '<h3>4 · Preview</h3><p class="muted">Match a Name or Genotype column first.</p>'; return; }
    const res = transform();
    st.result = res;
    const ok = res.filter((r) => !r.skip);
    const skipped = res.filter((r) => r.skip);
    const warn = ok.filter((r) => r.warnings.length);
    const archived = ok.filter((r) => r.rec.status === 'archived').length;
    const shown = (st.onlyIssues ? res.filter((r) => r.skip || r.warnings.length) : res).slice(0, 200);
    const ownerOf = (rec) => (rec.ownerUid ? (state.users.find((u) => u.id === rec.ownerUid)?.name || '') : (rec.ownerHint ? `${rec.ownerHint} ?` : ''));
    card.innerHTML = `
      <h3>4 · Preview & import</h3>
      <div class="btn-row" style="margin-bottom:8px">
        <span class="badge ok">${ok.length} to import</span>
        ${archived ? `<span class="badge">${archived} as archived</span>` : ''}
        ${warn.length ? `<span class="badge warn">${warn.length} with warnings</span>` : ''}
        ${skipped.length ? `<span class="badge danger">${skipped.length} skipped</span>` : ''}
        <label class="small" style="display:flex;gap:6px;align-items:center;margin-left:auto"><input type="checkbox" id="only-issues" ${st.onlyIssues ? 'checked' : ''}> Show only rows with problems</label>
      </div>
      <div class="table-wrap preview-wrap"><table class="table small preview">
        <thead><tr><th>Row</th><th>Code</th><th>Prev. ID</th><th>Name</th><th>Genotype</th><th>Location / position</th><th>°C</th><th>Every</th><th>Last flipped</th><th>Responsible</th><th>Notes</th></tr></thead>
        <tbody>${shown.map((r) => `
          <tr class="${r.skip ? 'skip' : r.warnings.length ? 'warnrow' : ''}">
            <td>${r.rowNo}</td>
            ${r.skip ? `<td colspan="10"><span class="badge danger">skipped</span> ${esc(r.skip)}</td>` : `
            <td class="mono">${esc(r.rec.code) || '<span class="muted">new</span>'}</td>
            <td class="mono">${esc(r.rec.legacyCode)}</td>
            <td>${esc(r.rec.name)}${r.rec.status === 'archived' ? ' <span class="badge">archived</span>' : ''}${r.rec.kind === 'personal' ? ' <span class="badge info">personal</span>' : ''}</td>
            <td class="mono">${esc(r.rec.genotype)}</td>
            <td>${esc(r.rec.location)}${r.rec.position ? ' / ' + esc(r.rec.position) : ''}</td>
            <td>${r.rec.temperature}</td>
            <td>${r.rec.flipIntervalDays} d</td>
            <td>${fmtDate(r.rec.lastFlipped)}</td>
            <td>${esc(ownerOf(r.rec))}</td>
            <td class="notes-cell">${esc(r.rec.notes)}${r.rec.tags.length ? ` <span class="muted">#${r.rec.tags.map(esc).join(' #')}</span>` : ''}
              ${r.warnings.map((w) => `<div class="badge warn" style="white-space:normal;margin-top:2px">${esc(w)}</div>`).join('')}</td>`}
          </tr>`).join('')}</tbody></table></div>
      ${res.length > shown.length ? `<p class="small muted">Showing ${shown.length} of ${st.onlyIssues ? 'the rows with problems' : res.length + ' rows'}.</p>` : ''}
      <div class="btn-row" style="margin-top:12px;align-items:center">
        <button class="btn primary" id="go" ${ok.length ? '' : 'disabled'}>${icons.upload}Import ${ok.length} stock(s)</button>
        <span class="small muted" id="progress"></span>
      </div>`;
    card.querySelector('#only-issues').onchange = (e) => { st.onlyIssues = e.target.checked; drawPreview(); };
    card.querySelector('#go').onclick = () => runImport(ok);
  }

  async function runImport(ok) {
    if (!(await confirmDialog('Import stocks?', `Create <b>${ok.length}</b> stock(s) from <b>${esc(st.fileName)}</b>?<br><span class="small muted">You can undo the whole import afterwards from “Previous imports”.</span>`, 'Import'))) return;
    const btn = el.querySelector('#go');
    const prog = el.querySelector('#progress');
    btn.disabled = true;
    try {
      const mappingByHeader = Object.fromEntries(st.headers.map((h, i) => [norm(h), st.mapping[i]]).filter(([h]) => h && !h.startsWith('column')));
      if (st.remember) {
        await saveSettings({ importMapping: { ...(state.settings.importMapping || {}), ...mappingByHeader } }).catch(() => {});
      }
      const res = await importStocks(ok.map((r) => ({ ...r.rec })), {
        fileName: st.fileName,
        mapping: mappingByHeader,
        onProgress: (d, n) => { prog.textContent = `Imported ${d} of ${n}…`; },
      });
      toast(`${res.count} stocks imported ✓`);
      el.querySelector('#work').innerHTML = `<div class="card" style="border-color:var(--primary)"><h3>✓ Imported ${res.count} stock(s)</h3>
        <p>They are now in the <a href="#/stocks">stock list</a>. Stocks whose last flip is old will show up as overdue on the dashboard.</p>
        <div class="btn-row"><a class="btn primary" href="#/stocks">See stocks</a><button class="btn" id="again">Import another file</button></div></div>`;
      el.querySelector('#again').onclick = () => { el.querySelector('#work').innerHTML = ''; window.scrollTo(0, 0); };
    } catch (err) { showError(err); btn.disabled = false; prog.textContent = ''; }
  }

  // ---- import history with undo
  unsubImports = watchImports((list) => {
    const box = el.querySelector('#history');
    if (!box) return;
    box.classList.toggle('muted', !list.length);
    box.innerHTML = list.length ? `<div class="table-wrap"><table class="table"><thead><tr><th>When</th><th>File</th><th>By</th><th>Stocks</th><th></th></tr></thead><tbody>
      ${list.map((i) => `<tr><td>${fmtDate(i.at, true)}</td><td>${esc(i.fileName)}</td><td>${esc(i.byName)}</td>
        <td>${i.status === 'undone' ? `<span class="badge">undone</span>` : `${i.imported ?? 0}${i.status === 'running' ? ` / ${i.total} <span class="badge warn">incomplete</span>` : ''}`}</td>
        <td>${i.status !== 'undone' ? `<button class="btn sm danger" data-undo="${i.id}">Undo import</button>` : ''}</td></tr>`).join('')}
      </tbody></table></div>` : 'No imports yet.';
  });
  el.addEventListener('click', async (e) => {
    const id = e.target.closest('[data-undo]')?.dataset.undo;
    if (!id) return;
    const n = state.stocks.filter((s) => s.importId === id).length;
    if (!(await confirmDialog('Undo this import?', `This permanently deletes the <b>${n}</b> stock(s) created by this import, including any flips recorded on them since.`, 'Delete imported stocks', 'danger'))) return;
    try { const c = await undoImport(id); toast(`${c} imported stock(s) removed`); } catch (err) { showError(err); }
  });

  return () => unsubImports();
}

function colLetter(i) { let s = ''; i++; while (i) { const m = (i - 1) % 26; s = String.fromCharCode(65 + m) + s; i = Math.floor((i - 1) / 26); } return s; }

function fieldGuide() {
  return `<div class="table-wrap"><table class="table small"><thead><tr><th>FlyStock field</th><th>What to put there</th><th>Example</th><th>Recognised column names</th></tr></thead><tbody>
    ${FIELDS.map((f) => `<tr><td><b>${esc(f.label)}</b>${f.req ? ' *' : ''}</td><td>${esc(f.help)}</td><td class="mono">${esc(f.ex)}</td>
      <td class="muted">${esc(f.syn.slice(0, 8).join(', '))}…</td></tr>`).join('')}
    </tbody></table></div><p class="small muted">* Name or Genotype is required (at least one). Everything else is optional. Column names don’t have to match — you choose the matches in step 2.</p>`;
}

// ------------------------------------------------------------------ template
export const TEMPLATE_HEADERS = ['Code', 'Previous ID', 'Name', 'Genotype', 'Type', 'Status', 'Source', 'Source stock #', 'Chromosome',
  'Balancers', 'Markers', 'Tags', 'Location', 'Position', 'Temperature (°C)', 'Flip every (days)', 'Last flipped', 'Vials',
  'Responsible (e-mail or name)', 'Health', 'Notes'];
export const TEMPLATE_KEYS = ['code', 'legacyCode', 'name', 'genotype', 'kind', 'status', 'source', 'sourceId', 'chromosomes', 'balancers', 'markers', 'tags',
  'location', 'position', 'temperature', 'flipIntervalDays', 'lastFlipped', 'vials', 'owner', 'health', 'notes'];
const EXAMPLES = [
  ['', '12', 'UAS-mCD8-GFP', 'w[*]; P{UAS-mCD8::GFP.L}LL5, P{UAS-mCD8::GFP.L}2', 'lab', 'active', 'BDSC', '5137', '2', 'CyO', 'w+', 'reporter, GFP',
    'Incubator 1', 'Box 1, slot 3', 25, 14, '2026-11-20', 2, '', 'good', 'Membrane GFP'],
  ['', '45', 'elav-GAL4', 'P{GawB}elav[C155]', 'lab', 'active', 'BDSC', '458', 'X', '', 'w+', 'GAL4, neuronal',
    'Incubator 2', 'Box 4, slot 1', 18, 28, '2026-11-02', 2, '', 'weak', 'Keep 2 vials'],
  ['', 'S-3', 'UAS-Notch RNAi', 'y[1] v[1]; P{TRiP.HMS00009}attP2', 'student', 'active', 'BDSC', '33611', '3', '', 'v+', 'RNAi',
    'Student bench', 'Tray B', 25, 14, '2026-11-25', 1, 'student@university.edu', 'good', 'Copy for the Notch project'],
];

async function downloadTemplate(fmt) {
  const ex = EXAMPLES.map((r) => r.map((v, i) => (TEMPLATE_KEYS[i] === 'lastFlipped' ? isoDay(new Date()) : v)));
  if (fmt === 'csv') {
    const { toCSV, downloadFile } = await import('../ui.js');
    downloadFile('flystock-import-template.csv', '﻿' + toCSV([TEMPLATE_HEADERS, ...ex]));
    return;
  }
  const XLSX = await loadXLSX();
  const wb = XLSX.utils.book_new();
  const rows = ex.map((r) => r.map((v, i) => (TEMPLATE_KEYS[i] === 'lastFlipped' ? new Date() : v)));
  const ws = XLSX.utils.aoa_to_sheet([TEMPLATE_HEADERS, ...rows], { cellDates: true, dateNF: 'yyyy-mm-dd' });
  ws['!cols'] = TEMPLATE_HEADERS.map((h, i) => ({ wch: Math.max(h.length + 2, TEMPLATE_KEYS[i] === 'genotype' ? 40 : 12) }));
  ws['!freeze'] = { xSplit: 0, ySplit: 1 };
  XLSX.utils.book_append_sheet(wb, ws, 'Stocks');
  const guide = [
    ['FlyStock import template'],
    ['Fill one row per stock in the “Stocks” sheet. Delete the 3 example rows first. Only Name or Genotype is required.'],
    ['You can also import your own spreadsheet without this template: FlyStock lets you match your columns on the import page.'],
    [],
    ['Column', 'Field', 'Required', 'What to put there', 'Example'],
    ...TEMPLATE_HEADERS.map((h, i) => { const f = FIELD[TEMPLATE_KEYS[i]]; return [h, f.label, f.req ? 'Name or Genotype' : 'optional', f.help, f.ex]; }),
    [],
    ['Accepted values'],
    ['Type', Object.values(KINDS).join(' / ') + ' — anything containing “student”, “personal”, “copy”, “aluno” counts as personal'],
    ['Status', 'active (default) or dead / lost / discarded / archived → imported as archived'],
    ['Health', Object.keys(HEALTH).join(', ')],
    ['Dates', 'Excel dates, 2026-11-20, 20/11/2026 or 11/20/2026 (you choose the order when importing)'],
    ['Temperature', 'Number in °C (25, 18, 29) or RT for room temperature'],
    ['Responsible', 'E-mail (best) or full name of a lab member. People who have not signed in yet are kept as text.'],
  ];
  const gs = XLSX.utils.aoa_to_sheet(guide);
  gs['!cols'] = [{ wch: 30 }, { wch: 20 }, { wch: 18 }, { wch: 80 }, { wch: 30 }];
  XLSX.utils.book_append_sheet(wb, gs, 'Instructions');
  XLSX.writeFile(wb, 'flystock-import-template.xlsx');
}

export { toDate, saveSettings, navigate };
