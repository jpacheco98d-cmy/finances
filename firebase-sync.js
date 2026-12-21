import { initializeApp } from 'https://www.gstatic.com/firebasejs/13.5.1/firebase-app.js';
import {
  getAuth,
  GoogleAuthProvider,
  signInWithPopup,
  signInWithRedirect,
  getRedirectResult,
  onAuthStateChanged,
  signOut,
} from 'https://www.gstatic.com/firebasejs/13.5.1/firebase-auth.js';
import {
  getFirestore,
  doc,
  setDoc,
  onSnapshot,
  getDocFromServer,
  serverTimestamp,
} from 'https://www.gstatic.com/firebasejs/13.5.1/firebase-firestore.js';

const firebaseConfig = {
  apiKey: 'AIzaSyBXyXVqTE5g75z8wVbQCC2IlUa61JnKado',
  authDomain: 'finances-app-jp98-426ee.firebaseapp.com',
  projectId: 'finances-app-jp98-426ee',
  storageBucket: 'finances-app-jp98-426ee.firebasestorage.app',
  messagingSenderId: '744630025250',
  appId: '1:744630025250:web:ed5f8695c9868f2dda9e7b',
};

const SCHEMA_VERSION = 4;
const MAX_PAYLOAD_CHARS = 900000;

const sync = {
  ready: false,
  user: null,
  status: 'idle', // 'idle' | 'syncing' | 'synced' | 'offline' | 'error'
  error: '',
  lastSyncAt: 0,
  lastSyncedSavedAt: 0,
  pendingPush: false,
  unsubSnap: null,
  initialResolved: false,
  signIn,
  signOut: doSignOut,
  push,
  syncNow,
};

window.FinancesSync = sync;

let auth = null;
let db = null;
let currentUid = null;
let lastKnownUidKey = 'finances_last_uid';

function emit() {
  if (typeof window.__financesSyncRender === 'function') {
    window.__financesSyncRender();
  }
}

function getLocalState() {
  return typeof window.__financesGetState === 'function' ? window.__financesGetState() : null;
}

function isBlankState(s) {
  if (!s) return true;
  const savedAt = Number(s.savedAt) || 0;
  const billsLen = Array.isArray(s.bills) ? s.bills.length : 0;
  const checksLen = s.checks ? Object.keys(s.checks).length : 0;
  return !!s.setup && savedAt === 0 && billsLen === 0 && checksLen === 0;
}

function applyRemote(remoteState, remoteSavedAt, notify) {
  if (typeof window.__financesApplyRemote === 'function') {
    sync.lastSyncedSavedAt = remoteSavedAt;
    sync.lastSyncAt = Date.now();
    sync.pendingPush = false;
    sync.status = 'synced';
    sync.error = '';
    window.__financesApplyRemote(remoteState, notify);
    emit();
  }
}

function stateRef(uid) {
  return doc(db, 'users', uid, 'app', 'state');
}

async function push(stateObj, opts = {}) {
  if (!sync.user || !db) return false;
  const s = stateObj || getLocalState();
  if (!s) return false;

  const savedAt = Math.max(0, Math.floor(Number(s.savedAt) || Date.now()));
  const payload = JSON.stringify(s);
  if (!payload || payload.length > MAX_PAYLOAD_CHARS) {
    sync.status = 'error';
    sync.error = 'Your data is too large to sync right now.';
    emit();
    return false;
  }

  if (!navigator.onLine) {
    sync.pendingPush = true;
    sync.status = 'offline';
    sync.error = '';
    emit();
    return false;
  }

  sync.status = 'syncing';
  sync.error = '';
  emit();

  try {
    await setDoc(stateRef(sync.user.uid), {
      payload,
      savedAt,
      updatedAt: serverTimestamp(),
      schemaVersion: SCHEMA_VERSION,
    });
    sync.lastSyncedSavedAt = savedAt;
    sync.lastSyncAt = Date.now();
    sync.pendingPush = false;
    sync.status = 'synced';
    sync.error = '';
    emit();
    if (opts.toast && typeof window.__financesToast === 'function') {
      window.__financesToast('Synced to cloud.');
    }
    return true;
  } catch (err) {
    sync.pendingPush = true;
    const code = String(err?.code || '');
    if (!navigator.onLine || code === 'unavailable') {
      sync.status = 'offline';
      sync.error = '';
    } else if (code === 'permission-denied') {
      sync.status = 'error';
      sync.error = 'Sign-in email must be verified to sync.';
    } else {
      sync.status = 'error';
      sync.error = 'Could not sync right now. Saved on this device.';
    }
    emit();
    return false;
  }
}

async function handleSnapshot(snap) {
  if (!sync.user || snap.metadata.hasPendingWrites) return;
  const local = getLocalState();
  const localSavedAt = Math.floor(Number(local?.savedAt) || 0);
  const localBlank = isBlankState(local);

  if (!snap.exists()) {
    sync.initialResolved = true;
    if (!localBlank) {
      await push(local);
    } else {
      sync.status = navigator.onLine ? 'synced' : 'offline';
      sync.lastSyncAt = Date.now();
      emit();
    }
    return;
  }

  const data = snap.data();
  let remote = null;
  try {
    remote = JSON.parse(String(data?.payload || ''));
  } catch {
    sync.status = 'error';
    sync.error = 'Cloud backup could not be read.';
    emit();
    return;
  }

  const remoteSavedAt = Math.floor(Number(data?.savedAt ?? remote?.savedAt) || 0);
  const firstPull = !sync.initialResolved;
  sync.initialResolved = true;

  // Different Google account signed in on this device: always prefer cloud state
  const switchedAccount = (() => {
    try {
      const prev = localStorage.getItem(lastKnownUidKey);
      return !!prev && prev !== sync.user.uid;
    } catch {
      return false;
    }
  })();

  if (switchedAccount) {
    try { localStorage.setItem(lastKnownUidKey, sync.user.uid); } catch {}
    applyRemote(remote, remoteSavedAt, 'Loaded your cloud data.');
    return;
  }

  try { localStorage.setItem(lastKnownUidKey, sync.user.uid); } catch {}

  if (remoteSavedAt > localSavedAt || (localBlank && !remote?.setup)) {
    applyRemote(remote, remoteSavedAt, firstPull ? 'Synced from your account.' : 'Updated from another device.');
  } else if (localSavedAt > remoteSavedAt && !localBlank && localSavedAt > sync.lastSyncedSavedAt) {
    await push(local);
  } else {
    sync.lastSyncedSavedAt = Math.max(sync.lastSyncedSavedAt, remoteSavedAt);
    sync.lastSyncAt = Date.now();
    sync.pendingPush = false;
    sync.status = navigator.onLine ? 'synced' : 'offline';
    sync.error = '';
    emit();
  }
}

function attachListener(uid) {
  if (sync.unsubSnap) {
    sync.unsubSnap();
    sync.unsubSnap = null;
  }
  sync.initialResolved = false;
  sync.status = navigator.onLine ? 'syncing' : 'offline';
  sync.error = '';
  emit();

  sync.unsubSnap = onSnapshot(
    stateRef(uid),
    (snap) => {
      handleSnapshot(snap).catch(() => {});
    },
    (err) => {
      const code = String(err?.code || '');
      if (!navigator.onLine || code === 'unavailable') {
        sync.status = 'offline';
        sync.error = '';
      } else {
        sync.status = 'error';
        sync.error = code === 'permission-denied'
          ? 'Sign-in email must be verified to sync.'
          : 'Sync paused. Your data is still saved on this device.';
      }
      emit();
    },
  );
}

async function syncNow() {
  if (!sync.user || !db) return;
  if (!navigator.onLine) {
    sync.status = 'offline';
    emit();
    if (typeof window.__financesToast === 'function') window.__financesToast('You are offline.');
    return;
  }
  sync.status = 'syncing';
  sync.error = '';
  emit();
  try {
    const snap = await getDocFromServer(stateRef(sync.user.uid));
    if (snap.exists()) {
      const data = snap.data();
      const remote = JSON.parse(String(data?.payload || ''));
      const remoteSavedAt = Math.floor(Number(data?.savedAt ?? remote?.savedAt) || 0);
      const local = getLocalState();
      const localSavedAt = Math.floor(Number(local?.savedAt) || 0);
      if (remoteSavedAt > localSavedAt) {
        applyRemote(remote, remoteSavedAt, 'Synced latest changes.');
        return;
      }
      if (localSavedAt > remoteSavedAt && !isBlankState(local)) {
        await push(local, { toast: true });
        return;
      }
      sync.lastSyncedSavedAt = remoteSavedAt;
      sync.lastSyncAt = Date.now();
      sync.pendingPush = false;
      sync.status = 'synced';
      emit();
      if (typeof window.__financesToast === 'function') window.__financesToast('Already up to date.');
    } else {
      const local = getLocalState();
      if (!isBlankState(local)) {
        await push(local, { toast: true });
      } else {
        sync.status = 'synced';
        sync.lastSyncAt = Date.now();
        emit();
        if (typeof window.__financesToast === 'function') window.__financesToast('Already up to date.');
      }
    }
  } catch {
    sync.status = navigator.onLine ? 'error' : 'offline';
    sync.error = navigator.onLine ? 'Could not reach Firebase right now.' : '';
    emit();
  }
}

async function signIn() {
  if (!auth) {
    if (typeof window.__financesToast === 'function') {
      window.__financesToast('Connect to the internet once to sign in.');
    }
    return;
  }
  const provider = new GoogleAuthProvider();
  provider.setCustomParameters({ prompt: 'select_account' });
  sync.error = '';
  sync.status = 'syncing';
  emit();
  try {
    await signInWithPopup(auth, provider);
  } catch (err) {
    const code = String(err?.code || '');
    if (code === 'auth/popup-blocked' || code === 'auth/operation-not-supported-in-this-environment') {
      try {
        await signInWithRedirect(auth, provider);
      } catch (e2) {
        sync.status = 'error';
        sync.error = 'Could not open Google Sign-In.';
        emit();
      }
    } else if (code === 'auth/popup-closed-by-user' || code === 'auth/cancelled-popup-request') {
      sync.status = 'idle';
      sync.error = '';
      emit();
    } else if (code === 'auth/unauthorized-domain') {
      sync.status = 'error';
      sync.error = 'This site address is not authorized for sign-in yet.';
      emit();
    } else {
      sync.status = 'error';
      sync.error = 'Sign-in failed. Try again.';
      emit();
    }
  }
}

async function doSignOut() {
  if (sync.unsubSnap) {
    sync.unsubSnap();
    sync.unsubSnap = null;
  }
  try {
    if (auth) await signOut(auth);
  } catch {}
  sync.user = null;
  sync.status = 'idle';
  sync.error = '';
  sync.pendingPush = false;
  sync.lastSyncedSavedAt = 0;
  currentUid = null;
  emit();
  if (typeof window.__financesToast === 'function') {
    window.__financesToast('Signed out. Your data stays on this device.');
  }
}

function init() {
  const app = initializeApp(firebaseConfig);
  auth = getAuth(app);
  db = getFirestore(app);
  sync.ready = true;
  emit();

  getRedirectResult(auth).catch(() => {});

  onAuthStateChanged(auth, (user) => {
    sync.user = user || null;
    if (user) {
      if (currentUid !== user.uid) {
        currentUid = user.uid;
        attachListener(user.uid);
      }
    } else {
      currentUid = null;
      if (sync.unsubSnap) {
        sync.unsubSnap();
        sync.unsubSnap = null;
      }
      sync.status = 'idle';
      sync.error = '';
      emit();
    }
  });

  window.addEventListener('online', () => {
    if (sync.user) {
      if (sync.pendingPush) {
        push(getLocalState());
      } else {
        syncNow();
      }
    }
  });

  window.addEventListener('offline', () => {
    if (sync.user) {
      sync.status = 'offline';
      emit();
    }
  });
}

try {
  init();
} catch {
  sync.ready = false;
  sync.status = 'idle';
  emit();
}
