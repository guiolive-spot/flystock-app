// Full backup as an Excel file (Stocks + History + Members).
// The "Stocks" sheet uses the same column names as the import template, so a backup can be
// restored with the Import page (choose "Keep the codes from my spreadsheet").
import { state, loadArchived, getAllEvents } from './data.js';
import { db, doc, getDoc } from './firebase.js';
import { isoDay, toDate } from './ui.js';
import { loadXLSX, TEMPLATE_HEADERS, TEMPLATE_KEYS } from './views/import.js';

export const BACKUP_EXTRA = ['Next flip due', 'Flip count', 'Copy of', 'Created', 'Created by', 'Last change'];

export function stockToRow(s, emailOf) {
  const base = TEMPLATE_KEYS.map((k) => {
    switch (k) {
      case 'tags': return (s.tags || []).join(', ');
      case 'owner': return emailOf(s.ownerUid) || s.ownerName || s.ownerHint || '';
      case 'lastFlipped': return toDate(s.lastFlipped) || '';
      case 'status': return s.status || '';
      default: return s[k] ?? '';
    }
  });
  return [...base, toDate(s.nextFlipDue) || '', s.flipCount || 0, s.parentCode || '', toDate(s.createdAt) || '',
    s.createdByName || '', toDate(s.updatedAt) || ''];
}

export async function downloadBackup(onStatus = () => {}) {
  const XLSX = await loadXLSX();
  onStatus('Loading stocks…');
  await loadArchived();
  const emailOf = (uid) => state.users.find((u) => u.id === uid)?.email || '';
  const stocks = [...state.stocks].sort((a, b) => a.code.localeCompare(b.code, undefined, { numeric: true }));
  onStatus('Loading history…');
  const events = await getAllEvents((n) => onStatus(`Loading history… ${n}`));

  const wb = XLSX.utils.book_new();
  const ws = XLSX.utils.aoa_to_sheet([[...TEMPLATE_HEADERS, ...BACKUP_EXTRA], ...stocks.map((s) => stockToRow(s, emailOf))], { cellDates: true });
  ws['!cols'] = [...TEMPLATE_HEADERS, ...BACKUP_EXTRA].map((h) => ({ wch: h === 'Genotype' ? 40 : Math.max(12, h.length + 2) }));
  XLSX.utils.book_append_sheet(wb, ws, 'Stocks');

  const hist = XLSX.utils.aoa_to_sheet([
    ['Date', 'Stock code', 'Stock name', 'Action', 'By', 'Note', 'Details'],
    ...events.map((e) => [toDate(e.at) || '', e.stockCode, e.stockName, e.type, e.byName, e.note, JSON.stringify(e.details || {})]),
  ], { cellDates: true });
  hist['!cols'] = [{ wch: 18 }, { wch: 12 }, { wch: 20 }, { wch: 14 }, { wch: 18 }, { wch: 40 }, { wch: 60 }];
  XLSX.utils.book_append_sheet(wb, hist, 'History');

  XLSX.utils.book_append_sheet(wb, XLSX.utils.aoa_to_sheet([
    ['Name', 'E-mail', 'Role'], ...state.users.map((u) => [u.name, u.email, u.role]),
  ]), 'Members');

  XLSX.utils.book_append_sheet(wb, XLSX.utils.aoa_to_sheet([
    ['FlyStock backup'], ['Lab', state.settings.labName], ['Created', new Date().toLocaleString()],
    ['Stocks', stocks.length], ['History entries', events.length],
    [], ['To restore: Admin → Import a spreadsheet → choose this file → “Keep the codes from my spreadsheet”.'],
  ]), 'About');

  XLSX.writeFile(wb, `flystock-backup-${isoDay()}.xlsx`, { cellDates: true });
  onStatus(`Backup downloaded: ${stocks.length} stocks, ${events.length} history entries.`);
  return { stocks: stocks.length, events: events.length };
}

/** Status written by the automatic Google Drive backup script (settings/backup) */
export async function getAutoBackupStatus() {
  const snap = await getDoc(doc(db, 'settings', 'backup'));
  return snap.exists() ? snap.data() : null;
}
