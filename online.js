// Zoutvoet-eiland — inloggen met Google en multiplayer (Firebase Auth + Realtime Database, project brennycc86-apps)
// Openbare configuratie: dit staat bij elke site met "Inloggen met Google" gewoon in de broncode.
const FIREBASE = {
  apiKey: 'AIzaSyAaA8n67JaBUmjMJfOJsxBGBOUS7foOfJA',
  authDomain: 'brennycc86-apps.firebaseapp.com',
  projectId: 'brennycc86-apps',
  storageBucket: 'brennycc86-apps.firebasestorage.app',
  messagingSenderId: '144197829489',
  appId: '1:144197829489:web:7ded3fe52355e9f9f92cd0',
};
// De Realtime Database kan in België (europe-west1) of de VS staan: het spel kijkt zelf welke bestaat.
const DB_URLS = ['https://brennycc86-apps-default-rtdb.europe-west1.firebasedatabase.app', 'https://brennycc86-apps-default-rtdb.firebaseio.com'];
const SDK = 'https://www.gstatic.com/firebasejs/10.14.1/';
const PAD = 'zoutvoet';

let A = null, D = null, auth = null, db = null, mijnRef = null;
export const staat = { geladen: false, gebruiker: null, dbUrl: null, verbonden: false, fout: '' };

async function vindDatabase() {
  for (const u of DB_URLS) {
    try { const r = await fetch(u + '/.json?shallow=true', { cache: 'no-store' }); if (r.status !== 404) return u; } catch { }
  }
  return null;
}

// Laadt Firebase en meldt de inlogstatus. Eerste aanroep van opInlog komt zodra bekend is of iemand al is ingelogd.
export async function start(opInlog) {
  try {
    const [app, a, d, url] = await Promise.all([import(SDK + 'firebase-app.js'), import(SDK + 'firebase-auth.js'), import(SDK + 'firebase-database.js'), vindDatabase()]);
    A = a; D = d;
    const fb = app.initializeApp(url ? { ...FIREBASE, databaseURL: url } : FIREBASE); // standaard-app: inlog gedeeld met de andere apps op brennyc86.github.io
    auth = a.getAuth(fb);
    if (url) { db = d.getDatabase(fb); staat.dbUrl = url; }
    staat.geladen = true;
    try { await a.getRedirectResult(auth); } catch (e) { staat.fout = e.code || e.message; }
    a.onAuthStateChanged(auth, u => { staat.gebruiker = u; opInlog(u); });
    return true;
  } catch (e) {
    staat.fout = 'Firebase kon niet laden: ' + (e.message || e);
    return false;
  }
}

export async function login() {
  const p = new A.GoogleAuthProvider(); p.setCustomParameters({ prompt: 'select_account' });
  try { await A.signInWithPopup(auth, p); }
  catch (e) {
    if (['auth/popup-blocked', 'auth/operation-not-supported-in-this-environment', 'auth/cancelled-popup-request'].includes(e.code)) return A.signInWithRedirect(auth, p);
    if (e.code !== 'auth/popup-closed-by-user') throw e;
  }
}
export async function logout() { if (mijnRef) { try { await D.remove(mijnRef); } catch { } } await A.signOut(auth); }

export const spelerNaam = u => (u?.displayName || u?.email?.split('@')[0] || 'Zeeman').slice(0, 32);

// ---------- voortgang per account ----------
export async function laadOpslag() {
  if (!db || !staat.gebruiker) return null;
  try { const s = await D.get(D.ref(db, `${PAD}/opslag/${staat.gebruiker.uid}`)); return s.exists() ? JSON.parse(s.val()) : null; }
  catch { return null; }
}
let laatsteOpslag = '';
export function bewaarOpslag(obj) {
  if (!db || !staat.gebruiker) return;
  const s = JSON.stringify(obj); if (s === laatsteOpslag) return; laatsteOpslag = s;
  D.set(D.ref(db, `${PAD}/opslag/${staat.gebruiker.uid}`), s).catch(() => { });
}
export function wisOpslag() { if (db && staat.gebruiker) return D.remove(D.ref(db, `${PAD}/opslag/${staat.gebruiker.uid}`)).catch(() => { }); }

// ---------- samen spelen ----------
// h = { opSpeler(uid, data), opWeg(uid), opChat({uid, naam, tekst, t}), opStatus(tekst) }
export function doeMee(h) {
  if (!db) { h.opStatus?.('Multiplayer staat nog niet aan (de database ontbreekt nog). Je speelt alleen.'); return false; }
  const uid = staat.gebruiker.uid;
  mijnRef = D.ref(db, `${PAD}/spelers/${uid}`);
  D.onValue(D.ref(db, '.info/connected'), s => {
    staat.verbonden = !!s.val();
    if (staat.verbonden) D.onDisconnect(mijnRef).remove().catch(() => { });
  });
  const spelers = D.ref(db, `${PAD}/spelers`);
  const fout = e => { staat.fout = e.code || e.message; h.opStatus?.(/permission/i.test(staat.fout) ? 'Multiplayer: de database weigert toegang (de regels zijn nog niet geplakt). Je speelt alleen.' : 'Multiplayer-fout: ' + staat.fout); };
  const wijzig = s => { if (s.key !== uid) h.opSpeler(s.key, s.val()); };
  D.onChildAdded(spelers, wijzig, fout);
  D.onChildChanged(spelers, wijzig);
  D.onChildRemoved(spelers, s => h.opWeg(s.key));
  const sinds = Date.now() - 5000;
  D.onChildAdded(D.query(D.ref(db, `${PAD}/chat`), D.limitToLast(15)), s => { const m = s.val(); if (m && m.t > sinds) h.opChat(m); }, () => { });
  return true;
}
export function stuur(data) {
  if (!mijnRef || !staat.verbonden) return;
  D.set(mijnRef, { ...data, t: D.serverTimestamp() }).catch(() => { });
}
export function chat(naam, tekst) {
  if (!db || !staat.gebruiker) return;
  D.push(D.ref(db, `${PAD}/chat`), { uid: staat.gebruiker.uid, naam, tekst: tekst.slice(0, 200), t: D.serverTimestamp() }).catch(() => { });
}

// ---------- samen bouwen ----------
export function luisterBouw(opNieuw, opWeg, opFout) {
  if (!db || !staat.gebruiker) return false;
  const r = D.ref(db, `${PAD}/bouw`);
  D.onChildAdded(r, s => opNieuw(s.key, s.val()), e => opFout?.(e));
  D.onChildRemoved(r, s => opWeg(s.key));
  return true;
}
export function bouwPlaats(d) { return D.push(D.ref(db, `${PAD}/bouw`), { ...d, uid: staat.gebruiker.uid, t: D.serverTimestamp() }).then(() => true, () => false); }
export function bouwWeg(id) { return D.remove(D.ref(db, `${PAD}/bouw/${id}`)).catch(() => { }); }
