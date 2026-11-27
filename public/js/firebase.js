// Firebase initialisation (modular SDK loaded from Google's CDN – no build step needed)
const V = '10.12.2';
const base = `https://www.gstatic.com/firebasejs/${V}`;

export const { initializeApp } = await import(`${base}/firebase-app.js`);
export const {
  getAuth, GoogleAuthProvider, signInWithPopup, signInWithRedirect, getRedirectResult,
  signOut, onAuthStateChanged, connectAuthEmulator,
} = await import(`${base}/firebase-auth.js`);
export const {
  initializeFirestore, persistentLocalCache, persistentMultipleTabManager, connectFirestoreEmulator,
  collection, doc, getDoc, getDocs, setDoc, addDoc, updateDoc, deleteDoc, onSnapshot, query, where,
  orderBy, limit, runTransaction, serverTimestamp, Timestamp, writeBatch, arrayUnion, arrayRemove,
  deleteField, increment, getDocsFromCache, startAfter,
} = await import(`${base}/firebase-firestore.js`);

export const config = self.APP_CONFIG || {};
export const configured = config.firebase && !String(config.firebase.apiKey || '').startsWith('PASTE');

export let app, auth, db;
if (configured) {
  app = initializeApp(config.firebase);
  auth = getAuth(app);
  const emulated = config.useEmulators && ['localhost', '127.0.0.1'].includes(location.hostname);
  db = initializeFirestore(app, {
    // Offline copy on the device: works without Wi‑Fi and lets the app download only what changed
    localCache: persistentLocalCache({ tabManager: persistentMultipleTabManager() }),
  });
  if (emulated) {
    connectAuthEmulator(auth, `http://${location.hostname}:9099`, { disableWarnings: true });
    connectFirestoreEmulator(db, location.hostname, 8080);
  }
}

export async function googleSignIn() {
  const provider = new GoogleAuthProvider();
  provider.setCustomParameters({ prompt: 'select_account' });
  try {
    await signInWithPopup(auth, provider);
  } catch (err) {
    if (['auth/popup-blocked', 'auth/operation-not-supported-in-this-environment'].includes(err.code)) {
      await signInWithRedirect(auth, provider);
    } else if (err.code !== 'auth/popup-closed-by-user' && err.code !== 'auth/cancelled-popup-request') {
      throw err;
    }
  }
}

// Push notifications (optional – requires vapidKey in config.js)
export async function enablePush(swRegistration) {
  if (!config.vapidKey) throw new Error('Push notifications are not configured (vapidKey missing in config.js).');
  const { getMessaging, getToken, onMessage, isSupported } = await import(`${base}/firebase-messaging.js`);
  if (!(await isSupported())) throw new Error('This browser does not support push notifications. On iPhone, first add FlyStock to the Home Screen.');
  const messaging = getMessaging(app);
  const token = await getToken(messaging, { vapidKey: config.vapidKey, serviceWorkerRegistration: swRegistration });
  onMessage(messaging, (payload) => {
    const n = payload.notification || {};
    if (Notification.permission === 'granted') {
      swRegistration.showNotification(n.title || 'FlyStock', { body: n.body, icon: 'icons/icon-192.png', data: payload.data });
    }
  });
  return token;
}
