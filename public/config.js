// FlyStock configuration.
// 1. Paste your Firebase web app config below (Firebase console > Project settings > Your apps > Web app).
// 2. Optional: paste a Web Push certificate key (VAPID) to enable push notifications
//    (Firebase console > Project settings > Cloud Messaging > Web Push certificates).
// This file is loaded both by the app and by the service worker.
self.APP_CONFIG = {
  firebase: {
    apiKey: "PASTE_API_KEY",
    authDomain: "YOUR-PROJECT-ID.firebaseapp.com",
    projectId: "YOUR-PROJECT-ID",
    storageBucket: "YOUR-PROJECT-ID.firebasestorage.app",
    messagingSenderId: "PASTE_SENDER_ID",
    appId: "PASTE_APP_ID"
  },
  vapidKey: "",          // optional, for push notifications
  useEmulators: false    // true only for local testing with `firebase emulators:start`
};
