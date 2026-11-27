/**
 * FlyStock Cloud Function (optional, needs the Firebase "Blaze" pay-as-you-go plan;
 * a lab-sized usage stays inside the free quota).
 *
 * Every morning it finds stocks that are overdue or due today and sends each lab
 * member a push notification (and, if enabled, an e-mail through the
 * "Trigger Email from Firestore" extension) according to their preferences.
 */
const { onSchedule } = require('firebase-functions/v2/scheduler');
const { initializeApp } = require('firebase-admin/app');
const { getFirestore, Timestamp, FieldValue } = require('firebase-admin/firestore');
const { getMessaging } = require('firebase-admin/messaging');

initializeApp();
const db = getFirestore();

exports.dailyFlipReminder = onSchedule(
  // >>> EDIT: when reminders are sent, your time zone, and the region closest to your Firestore location <<<
  { schedule: '0 8 * * *', timeZone: 'America/Sao_Paulo', region: 'southamerica-east1' },
  async () => {
    const settings = (await db.doc('settings/lab').get()).data() || {};
    const endOfToday = new Date();
    endOfToday.setHours(23, 59, 59, 999);
    const snap = await db.collection('stocks').where('nextFlipDue', '<=', Timestamp.fromDate(endOfToday)).get();
    const due = snap.docs.map((d) => ({ id: d.id, ...d.data() })).filter((s) => s.status === 'active' || s.status === 'nursery');
    if (!due.length) return;

    const appUrl = settings.appUrl || `https://${process.env.GCLOUD_PROJECT}.web.app`;
    const users = (await db.collection('users').get()).docs
      .map((d) => ({ id: d.id, ...d.data() }))
      .filter((u) => u.role === 'admin' || u.role === 'user');

    for (const u of users) {
      const pref = u.notify || 'mine';
      if (pref === 'none') continue;
      const list = pref === 'all' ? due : due.filter((s) => s.ownerUid === u.id);
      if (!list.length) continue;
      const now = Date.now();
      const overdue = list.filter((s) => s.nextFlipDue.toMillis() < now - 86400000);
      const nursery = list.filter((s) => s.status === 'nursery');
      const title = `${list.length} fly stock${list.length > 1 ? 's' : ''} to flip today`;
      const parts = [];
      if (overdue.length) parts.push(`${overdue.length} overdue`);
      if (nursery.length) parts.push(`${nursery.length} in nursery`);
      const codes = list.slice(0, 8).map((s) => s.code).join(', ') + (list.length > 8 ? '…' : '');
      const body = (parts.length ? parts.join(', ') + ' · ' : '') + codes;

      // Push
      const tokens = u.fcmTokens || [];
      if (tokens.length) {
        const res = await getMessaging().sendEachForMulticast({
          tokens,
          notification: { title, body },
          webpush: { fcmOptions: { link: `${appUrl}/#/` }, notification: { icon: `${appUrl}/icons/icon-192.png`, tag: 'flystock-due' } },
          data: { link: `${appUrl}/#/` },
        });
        const bad = [];
        res.responses.forEach((r, i) => {
          const code = r.error && r.error.code;
          if (code === 'messaging/registration-token-not-registered' || code === 'messaging/invalid-registration-token') bad.push(tokens[i]);
        });
        if (bad.length) await db.doc(`users/${u.id}`).update({ fcmTokens: FieldValue.arrayRemove(...bad) });
      }

      // E-mail (only if the admin enabled it and the Trigger Email extension is installed)
      if (settings.emailNotifications && u.emailNotify && u.email) {
        const rows = list.map((s) => `<tr><td><a href="${appUrl}/#/stock/${s.id}">${s.code}</a></td><td>${escapeHtml(s.name || '')}</td>`
          + `<td>${escapeHtml(s.location || '')} ${escapeHtml(s.position || '')}</td><td>${s.nextFlipDue.toDate().toISOString().slice(0, 10)}</td>`
          + `<td>${s.status === 'nursery' ? 'nursery' : ''}</td></tr>`).join('');
        await db.collection('mail').add({
          to: u.email,
          message: {
            subject: `[FlyStock] ${title}`,
            text: `${body}\n\nOpen FlyStock: ${appUrl}`,
            html: `<p>${escapeHtml(title)}:</p><table border="1" cellpadding="4" cellspacing="0"><tr><th>Code</th><th>Name</th><th>Location</th><th>Due</th><th></th></tr>${rows}</table><p><a href="${appUrl}">Open FlyStock</a></p>`,
          },
        });
      }
    }
  },
);

function escapeHtml(s) {
  return String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
}
