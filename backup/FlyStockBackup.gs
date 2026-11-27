/**
 * FlyStock – automatic weekly backup to Google Drive and copy-request e-mails
 * (free, runs on Google Apps Script).
 *
 * What it does every week:
 *   • "Stocks"  tab: all stocks (active, nursery, archived), rewritten each run
 *   • "Stocks YYYY-MM-DD" tabs: weekly snapshots (the last 8 are kept)
 *   • "History" tab: every activity-log entry, new entries appended each run
 *   • "Members" tab: lab members and roles
 *   • "Backup log" tab: one line per run
 * and tells the app (Admin page) when the last backup ran.
 *
 * Setup (once, ~5 minutes) – see README "Automatic backup":
 *   1. Go to https://script.google.com with the Google account that OWNS the Firebase project.
 *   2. New project → paste this file → paste appsscript.json (Project settings → show manifest).
 *   3. Put your Firebase project ID below.
 *   4. Select the function "installEverything" → Run → allow the permissions.
 *      (installEverything = weekly backup + copy-request e-mails every 5 minutes.
 *       Use "installWeeklyBackup" instead if you only want the backup.)
 *
 * Copy requests: every 5 minutes, new requests from viewers are e-mailed to the PI (Admin → "Copy requests are
 * e-mailed to", or all admins), with the requester as reply-to; answers given in the app are e-mailed to the requester.
 * Restore: download the backup sheet as .xlsx (File → Download) and use FlyStock's Import page
 * with "Keep the codes from my spreadsheet".
 */

// >>> EDIT THIS <<<
const PROJECT_ID = 'YOUR-FIREBASE-PROJECT-ID';

const SNAPSHOTS_TO_KEEP = 8;
// Same column names as FlyStock's import template, so the sheet can be imported back.
const STOCK_COLUMNS = [
  ['Code', 'code'], ['Previous ID', 'legacyCode'], ['Name', 'name'], ['Genotype', 'genotype'], ['Type', 'kind'],
  ['Status', 'status'], ['Source', 'source'], ['Source stock #', 'sourceId'], ['Chromosome', 'chromosomes'],
  ['Balancers', 'balancers'], ['Markers', 'markers'], ['Tags', 'tags'], ['Location', 'location'], ['Position', 'position'],
  ['Temperature (°C)', 'temperature'], ['Flip every (days)', 'flipIntervalDays'], ['Last flipped', 'lastFlipped'],
  ['Vials', 'vials'], ['Responsible (e-mail or name)', '_owner'], ['Health', 'health'], ['Notes', 'notes'],
  ['Next flip due', 'nextFlipDue'], ['Flip count', 'flipCount'], ['Copy of', 'parentCode'], ['Created', 'createdAt'],
  ['Created by', 'createdByName'], ['Last change', 'updatedAt'],
];
const HISTORY_COLUMNS = ['Date', 'Stock code', 'Stock name', 'Action', 'By', 'Note', 'Details', 'Event ID'];

// Overridable for local testing
var FIRESTORE_BASE = 'https://firestore.googleapis.com/v1';

/** Run this once: weekly backup + copy-request e-mails. Safe to run again (it replaces its own schedules). */
function installEverything() {
  installWeeklyBackup();
  installRequestEmails();
}

/** Schedules the weekly backup (Mondays ~03:00) and makes a first backup now. */
function installWeeklyBackup() {
  removeTriggers_('backupNow');
  ScriptApp.newTrigger('backupNow').timeBased().everyWeeks(1).onWeekDay(ScriptApp.WeekDay.MONDAY).atHour(3).create();
  backupNow();
}

/** Checks for copy requests every 5 minutes and e-mails them. */
function installRequestEmails() {
  removeTriggers_('sendRequestEmails');
  ScriptApp.newTrigger('sendRequestEmails').timeBased().everyMinutes(5).create();
  sendRequestEmails();
}

function removeTriggers_(fn) {
  ScriptApp.getProjectTriggers()
    .filter(function (t) { return t.getHandlerFunction() === fn; })
    .forEach(function (t) { ScriptApp.deleteTrigger(t); });
}

// ------------------------------------------------------------------ copy-request e-mails
/** E-mails new copy requests to the PI, and the lab's answers to the requesters. */
function sendRequestEmails() {
  if (PROJECT_ID.indexOf('YOUR-') === 0) throw new Error('Set PROJECT_ID at the top of the script first.');
  const settings = getDoc_('settings/lab') || {};
  const appUrl = settings.appUrl || ('https://' + PROJECT_ID + '.web.app');
  const lab = settings.labName || 'FlyStock';
  let sent = 0;

  // 1) new requests → PI
  const fresh = runQuery_('requests', 'emailed', false);
  if (fresh.length) {
    let to = String(settings.requestEmails || '').split(/[,;\s]+/).filter(function (x) { return x.indexOf('@') > 0; });
    if (!to.length) {
      to = listCollection_('users').filter(function (u) { return u.role === 'admin' && u.email; }).map(function (u) { return u.email; });
    }
    fresh.forEach(function (r) {
      if (r.status !== 'pending' || !to.length) return;
      if (MailApp.getRemainingDailyQuota() < 1) return;
      const items = r.items || [];
      const rows = items.map(function (i) {
        return '<tr><td><b>' + esc_(i.code) + '</b></td><td>' + esc_(i.name) + '</td><td><code>' + esc_(i.genotype) + '</code></td></tr>';
      }).join('');
      MailApp.sendEmail({
        to: to.join(','),
        replyTo: r.requesterEmail || '',
        subject: '[' + lab + '] Stock copy request from ' + (r.requesterName || r.requesterEmail) + ' (' + items.length + ' stock' + (items.length === 1 ? '' : 's') + ')',
        body: (r.requesterName || '') + ' <' + (r.requesterEmail || '') + '> requests copies of:\n' +
          items.map(function (i) { return '- ' + i.code + ' ' + i.name + ' — ' + i.genotype; }).join('\n') +
          (r.message ? '\n\nMessage: ' + r.message : '') + '\n\nReply to this e-mail to answer them. Mark it as done in FlyStock: ' + appUrl + '/#/requests',
        htmlBody: '<p><b>' + esc_(r.requesterName) + '</b> &lt;<a href="mailto:' + esc_(r.requesterEmail) + '">' + esc_(r.requesterEmail) + '</a>&gt; requests copies of:</p>' +
          '<table border="1" cellpadding="4" cellspacing="0"><tr><th>Code</th><th>Name</th><th>Genotype</th></tr>' + rows + '</table>' +
          (r.message ? '<p>Message: “' + esc_(r.message) + '”</p>' : '') +
          '<p>Reply to this e-mail to answer them directly. When it is done, mark it in <a href="' + appUrl + '/#/requests">FlyStock → Copy requests</a> (they will be told by e-mail).</p>',
      });
      patch_('requests/' + r._id, { emailed: { booleanValue: true }, emailedAt: { timestampValue: new Date().toISOString() } });
      sent++;
    });
  }

  // 2) answered requests → requester
  runQuery_('requests', 'requesterNotified', false).forEach(function (r) {
    if (r.status === 'pending' || !r.requesterEmail || MailApp.getRemainingDailyQuota() < 1) return;
    const done = r.status === 'sent';
    const codes = (r.items || []).map(function (i) { return i.code; }).join(', ');
    MailApp.sendEmail({
      to: r.requesterEmail,
      replyTo: r.handledByEmail || '',
      subject: '[' + lab + '] Your stock request: ' + (done ? 'done' : 'declined') + ' (' + codes + ')',
      body: 'Hello ' + (r.requesterName || '') + ',\n\nYour request for ' + codes + ' was ' +
        (done ? 'marked as done by the lab' : 'declined') + (r.handledBy ? ' (' + r.handledBy + ')' : '') + '.' +
        (r.reply ? '\n\nMessage: ' + r.reply : '') + '\n\n' + appUrl + '/#/requests',
    });
    patch_('requests/' + r._id, { requesterNotified: { booleanValue: true }, requesterNotifiedAt: { timestampValue: new Date().toISOString() } });
    sent++;
  });
  if (sent) Logger.log('Copy-request e-mails sent: %s', sent);
  return sent;
}

/** Makes a backup right now (also called by the weekly schedule). */
function backupNow() {
  if (PROJECT_ID.indexOf('YOUR-') === 0) throw new Error('Set PROJECT_ID at the top of the script first.');
  const props = PropertiesService.getScriptProperties();
  const ss = getBackupSpreadsheet_(props);
  const started = new Date();

  // ---- stocks
  const stocks = listCollection_('stocks').filter(function (s) { return s.status !== 'deleted'; });
  const users = listCollection_('users');
  const emailOf = {};
  users.forEach(function (u) { emailOf[u._id] = u.email; });

  const stockSheet = getSheet_(ss, 'Stocks');
  const previousRows = Math.max(0, stockSheet.getLastRow() - 1);
  if (stocks.length === 0 && previousRows > 0) {
    // Safety: never overwrite a good backup with an empty result
    throw new Error('Firestore returned no stocks although the last backup had ' + previousRows + '. Backup not overwritten.');
  }
  stocks.sort(function (a, b) { return String(a.code).localeCompare(String(b.code), undefined, { numeric: true }); });
  const stockRows = stocks.map(function (s) {
    return STOCK_COLUMNS.map(function (c) {
      const k = c[1];
      if (k === '_owner') return emailOf[s.ownerUid] || s.ownerName || s.ownerHint || '';
      const v = s[k];
      if (Array.isArray(v)) return v.join(', ');
      return v === undefined || v === null ? '' : v;
    });
  });
  writeTable_(stockSheet, STOCK_COLUMNS.map(function (c) { return c[0]; }), stockRows);

  // weekly snapshot tab
  const snapName = 'Stocks ' + Utilities.formatDate(started, Session.getScriptTimeZone(), 'yyyy-MM-dd');
  const old = ss.getSheetByName(snapName);
  if (old) ss.deleteSheet(old);
  stockSheet.copyTo(ss).setName(snapName);
  const snaps = ss.getSheets().filter(function (sh) { return /^Stocks \d{4}-\d{2}-\d{2}$/.test(sh.getName()); })
    .sort(function (a, b) { return a.getName() < b.getName() ? 1 : -1; });
  snaps.slice(SNAPSHOTS_TO_KEEP).forEach(function (sh) { ss.deleteSheet(sh); });

  // ---- history (only entries newer than the last backup)
  const lastEventAt = props.getProperty('lastEventAt') || '1970-01-01T00:00:00Z';
  const events = queryEventsSince_(lastEventAt);
  const histSheet = getSheet_(ss, 'History');
  if (histSheet.getLastRow() === 0) histSheet.appendRow(HISTORY_COLUMNS);
  // skip entries already written (same timestamp at the boundary)
  const seen = {};
  const lastIds = (props.getProperty('lastEventIds') || '').split(',');
  lastIds.forEach(function (id) { if (id) seen[id] = true; });
  const newEvents = events.filter(function (e) { return !seen[e._id]; });
  if (newEvents.length) {
    const rows = newEvents.map(function (e) {
      return [e.at || '', e.stockCode || '', e.stockName || '', e.type || '', e.byName || '', e.note || '',
        JSON.stringify(e.details || {}), e._id];
    });
    histSheet.getRange(histSheet.getLastRow() + 1, 1, rows.length, HISTORY_COLUMNS.length).setValues(rows);
    const maxAt = events[events.length - 1]._atRaw;
    props.setProperty('lastEventAt', maxAt);
    props.setProperty('lastEventIds', events.filter(function (e) { return e._atRaw === maxAt; }).map(function (e) { return e._id; }).join(','));
  }

  // ---- members
  writeTable_(getSheet_(ss, 'Members'), ['Name', 'E-mail', 'Role', 'Last login'],
    users.map(function (u) { return [u.name || '', u.email || '', u.role || '', u.lastLogin || '']; }));

  // ---- log + tell the app
  const log = getSheet_(ss, 'Backup log');
  if (log.getLastRow() === 0) log.appendRow(['Date', 'Stocks', 'New history entries', 'Seconds']);
  log.appendRow([started, stocks.length, newEvents.length, Math.round((new Date() - started) / 1000)]);
  orderTabs_(ss);
  writeStatus_(started, stocks.length, newEvents.length, ss.getUrl());
  Logger.log('Backup OK: %s stocks, %s new history entries → %s', stocks.length, newEvents.length, ss.getUrl());
  return { stocks: stocks.length, events: newEvents.length, url: ss.getUrl() };
}

// ------------------------------------------------------------------ Firestore REST helpers
function api_(method, path, body) {
  const options = {
    method: method,
    contentType: 'application/json',
    muteHttpExceptions: true,
    headers: {
      Authorization: 'Bearer ' + ScriptApp.getOAuthToken(),
      // bill the API call to the Firebase project (not to the hidden Apps Script project)
      'X-Goog-User-Project': PROJECT_ID,
    },
  };
  if (body) options.payload = JSON.stringify(body);
  const res = UrlFetchApp.fetch(FIRESTORE_BASE + '/projects/' + PROJECT_ID + '/databases/(default)/documents' + path, options);
  const code = res.getResponseCode();
  const text = res.getContentText();
  if (code >= 300) throw new Error('Firestore ' + method + ' ' + path + ' → ' + code + ': ' + text.slice(0, 500));
  return text ? JSON.parse(text) : {};
}

function listCollection_(name) {
  const out = [];
  let token = '';
  do {
    const r = api_('get', '/' + name + '?pageSize=300' + (token ? '&pageToken=' + encodeURIComponent(token) : ''));
    (r.documents || []).forEach(function (d) { out.push(docToObj_(d)); });
    token = r.nextPageToken || '';
  } while (token);
  return out;
}

function queryEventsSince_(isoTime) {
  const out = [];
  let after = isoTime;
  for (;;) {
    const r = api_('post', ':runQuery', {
      structuredQuery: {
        from: [{ collectionId: 'events' }],
        where: { fieldFilter: { field: { fieldPath: 'at' }, op: 'GREATER_THAN_OR_EQUAL', value: { timestampValue: after } } },
        orderBy: [{ field: { fieldPath: 'at' }, direction: 'ASCENDING' }],
        limit: 1000,
      },
    });
    const docs = (r || []).filter(function (x) { return x.document; }).map(function (x) { return docToObj_(x.document); });
    docs.forEach(function (d) { out.push(d); });
    if (docs.length < 1000) break;
    const next = docs[docs.length - 1]._atRaw;
    if (next === after) break; // >1000 entries with the same timestamp: stop instead of looping
    after = next;
  }
  // de-duplicate (page boundaries overlap on equal timestamps)
  const seen = {};
  return out.filter(function (e) { if (seen[e._id]) return false; seen[e._id] = true; return true; });
}

function getDoc_(path) {
  try { return docToObj_(api_('get', '/' + path)); } catch (e) { if (String(e).indexOf('404') >= 0) return null; throw e; }
}

function runQuery_(collection, field, equals) {
  const r = api_('post', ':runQuery', {
    structuredQuery: {
      from: [{ collectionId: collection }],
      where: { fieldFilter: { field: { fieldPath: field }, op: 'EQUAL', value: { booleanValue: equals } } },
      limit: 200,
    },
  });
  return (r || []).filter(function (x) { return x.document; }).map(function (x) { return docToObj_(x.document); });
}

/** Update only the given fields of a document */
function patch_(path, fields) {
  const mask = Object.keys(fields).map(function (k) { return 'updateMask.fieldPaths=' + encodeURIComponent(k); }).join('&');
  api_('patch', '/' + path + '?' + mask, { fields: fields });
}

function esc_(s) {
  return String(s === undefined || s === null ? '' : s).replace(/[&<>"]/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]; });
}

function writeStatus_(when, stocks, events, url) {
  api_('patch', '/settings/backup', {
    fields: {
      lastBackupAt: { timestampValue: when.toISOString() },
      stocks: { integerValue: String(stocks) },
      events: { integerValue: String(events) },
      sheetUrl: { stringValue: url },
    },
  });
}

function docToObj_(d) {
  const o = valueOf_({ mapValue: { fields: d.fields || {} } });
  o._id = d.name.split('/').pop();
  if (d.fields && d.fields.at && d.fields.at.timestampValue) o._atRaw = d.fields.at.timestampValue;
  return o;
}

function valueOf_(v) {
  if (v === undefined || v === null) return '';
  if ('stringValue' in v) return v.stringValue;
  if ('integerValue' in v) return Number(v.integerValue);
  if ('doubleValue' in v) return Number(v.doubleValue);
  if ('booleanValue' in v) return v.booleanValue;
  if ('timestampValue' in v) return new Date(v.timestampValue);
  if ('nullValue' in v) return '';
  if ('arrayValue' in v) return (v.arrayValue.values || []).map(valueOf_);
  if ('mapValue' in v) {
    const o = {};
    const f = v.mapValue.fields || {};
    Object.keys(f).forEach(function (k) { o[k] = valueOf_(f[k]); });
    return o;
  }
  if ('referenceValue' in v) return v.referenceValue;
  return '';
}

// ------------------------------------------------------------------ spreadsheet helpers
function getBackupSpreadsheet_(props) {
  const id = props.getProperty('sheetId');
  if (id) {
    try { return SpreadsheetApp.openById(id); } catch (e) { /* deleted → create a new one */ }
  }
  const ss = SpreadsheetApp.create('FlyStock backup');
  props.setProperty('sheetId', ss.getId());
  return ss;
}

function getSheet_(ss, name) {
  return ss.getSheetByName(name) || ss.insertSheet(name);
}

function writeTable_(sheet, header, rows) {
  sheet.clearContents();
  sheet.getRange(1, 1, 1, header.length).setValues([header]).setFontWeight('bold');
  if (rows.length) sheet.getRange(2, 1, rows.length, header.length).setValues(rows);
  sheet.setFrozenRows(1);
}

function orderTabs_(ss) {
  ['Stocks', 'History', 'Members', 'Backup log'].forEach(function (n, i) {
    const sh = ss.getSheetByName(n);
    if (sh) { ss.setActiveSheet(sh); ss.moveActiveSheet(i + 1); }
  });
  const def = ss.getSheetByName('Sheet1') || ss.getSheetByName('Página1');
  if (def && def.getLastRow() === 0 && ss.getSheets().length > 1) ss.deleteSheet(def);
}
