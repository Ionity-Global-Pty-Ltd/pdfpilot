/* PDFPilot auth - optional Google sign-in via Firebase Auth (project ionity-taxpilot).
   The tools stay fully usable without signing in; signing in only adds a name, the saved-tools count in GA
   and unlocks MCP tool calls from ai.ionity.co.za / scope.ionity.co.za / mcp.ionity.co.za. */

const FIREBASE_VERSION = '12.19.0';
const FIREBASE_JS = `https://www.gstatic.com/firebasejs/${FIREBASE_VERSION}`;

export const AUTH = {
  user: null,            // firebase user or null
  ready: false,
  listeners: [],
};

function notify() {
  for (const fn of AUTH.listeners) { try { fn(AUTH.user); } catch { /* ignore */ } }
}

export function onAuth(fn) { AUTH.listeners.push(fn); if (AUTH.ready) fn(AUTH.user); }
export function isSignedIn() { return !!AUTH.user; }
export async function getIdToken(force = false) {
  if (!AUTH.user) return null;
  try { return await AUTH.user.getIdToken(force); } catch { return null; }
}

let fb = null;   // { app, auth, provider, mod }
async function loadFirebase() {
  if (fb) return fb;
  const [appMod, authMod] = await Promise.all([
    import(`${FIREBASE_JS}/firebase-app.js`),
    import(`${FIREBASE_JS}/firebase-auth.js`),
  ]);
  // Firebase Hosting serves /__/firebase/init.json automatically on Firebase-hosted domains
  let config;
  try {
    const res = await fetch('/__/firebase/init.json', { cache: 'no-store' });
    if (!res.ok) throw new Error('no init');
    config = await res.json();
  } catch {
    config = {
      apiKey: 'AIzaSyAHH-So7eGTmEtfCUfKPMpMf76iXcGr6h4',
      authDomain: 'ionity-taxpilot.firebaseapp.com',
      projectId: 'ionity-taxpilot',
      storageBucket: 'ionity-taxpilot.firebasestorage.app',
      messagingSenderId: '386945546851',
      appId: '1:386945546851:web:0bf8afefb9f34f7cdad656',
    };
  }
  const app = appMod.initializeApp(config);
  const auth = authMod.getAuth(app);
  auth.languageCode = 'en';
  const provider = new authMod.GoogleAuthProvider();
  provider.setCustomParameters({ prompt: 'select_account' });
  fb = { app, auth, provider, mod: authMod };
  return fb;
}

export async function initAuth() {
  try {
    const { auth, mod } = await loadFirebase();
    await mod.getRedirectResult(auth).catch(() => null);
    mod.onAuthStateChanged(auth, (user) => {
      AUTH.user = user || null;
      AUTH.ready = true;
      notify();
    });
  } catch (e) {
    AUTH.ready = true;
    notify();
    console.warn('Auth init failed:', e);
  }
}

export async function signInWithGoogle() {
  const { auth, provider, mod } = await loadFirebase();
  try {
    const cred = await mod.signInWithPopup(auth, provider);
    return cred.user;
  } catch (e) {
    const code = e?.code || '';
    if (['auth/popup-blocked', 'auth/operation-not-supported-in-this-environment', 'auth/cancelled-popup-request', 'auth/web-storage-unsupported'].includes(code)) {
      await mod.signInWithRedirect(auth, provider);
      return null;
    }
    if (code === 'auth/popup-closed-by-user') return null;
    throw e;
  }
}

export async function signOutGoogle() {
  const { auth, mod } = await loadFirebase();
  await mod.signOut(auth);
}

/* Build the account chip + sign-in dialog; calls onUser(user|null) on change. */
export function mountAuthUI(host, onUser) {
  if (!host) return;
  const chip = document.createElement('button');
  chip.type = 'button';
  chip.className = 'auth-chip';
  chip.setAttribute('aria-haspopup', 'dialog');
  host.appendChild(chip);

  const dlg = document.createElement('dialog');
  dlg.className = 'auth-dialog';
  document.body.appendChild(dlg);

  function paint(user) {
    chip.classList.toggle('signed', !!user);
    if (user) {
      chip.innerHTML = '';
      if (user.photoURL) {
        const img = document.createElement('img');
        img.src = user.photoURL; img.alt = ''; img.referrerPolicy = 'no-referrer';
        chip.appendChild(img);
      } else {
        const ph = document.createElement('span'); ph.className = 'auth-ph';
        ph.textContent = (user.displayName || user.email || 'G').trim().slice(0, 1).toUpperCase();
        chip.appendChild(ph);
      }
      const nm = document.createElement('span'); nm.className = 'auth-name';
      nm.textContent = (user.displayName || user.email || 'Signed in').split(' ')[0];
      chip.appendChild(nm);
      chip.title = `Signed in as ${user.email || user.uid} - click to sign out`;
      chip.setAttribute('aria-label', `Account: ${user.email || user.displayName}. Click to manage.`);
    } else {
      chip.innerHTML = '';
      const ic = document.createElement('span'); ic.className = 'auth-g'; ic.setAttribute('aria-hidden', 'true');
      ic.innerHTML = '<svg width="15" height="15" viewBox="0 0 48 48"><path fill="#FFC107" d="M43.6 20.5H42V20H24v8h11.3C33.7 32.7 29.2 36 24 36c-6.6 0-12-5.4-12-12s5.4-12 12-12c3.1 0 5.9 1.2 8 3.1l5.7-5.7C34.1 6.1 29.3 4 24 4 12.9 4 4 12.9 4 24s8.9 20 20 20 20-8.9 20-20c0-1.3-.1-2.4-.4-3.5z"/><path fill="#FF3D00" d="M6.3 14.7l6.6 4.8C14.7 15.1 19 12 24 12c3.1 0 5.9 1.2 8 3.1l5.7-5.7C34.1 6.1 29.3 4 24 4 16.3 4 9.7 8.3 6.3 14.7z"/><path fill="#4CAF50" d="M24 44c5.2 0 9.9-2 13.4-5.2l-6.2-5.2C29.2 35.1 26.7 36 24 36c-5.2 0-9.6-3.3-11.3-7.9l-6.5 5C9.5 39.6 16.2 44 24 44z"/><path fill="#1976D2" d="M43.6 20.5H42V20H24v8h11.3c-.8 2.2-2.2 4.2-4.1 5.6l6.2 5.2C37 39.2 44 34 44 24c0-1.3-.1-2.4-.4-3.5z"/></svg>';
      chip.appendChild(ic);
      const t = document.createElement('span'); t.className = 'auth-t'; t.textContent = 'Sign in';
      chip.appendChild(t);
      chip.title = 'Sign in with Google (optional - tools work without it)';
    }
    onUser?.(user);
  }

  function openDialog() {
    if (AUTH.user) {
      const u = AUTH.user;
      dlg.innerHTML = '';
      const h = document.createElement('h3'); h.textContent = 'Your PDFPilot account';
      const who = document.createElement('p'); who.className = 'auth-who';
      who.textContent = `${u.displayName || 'Signed in'} · ${u.email || u.uid}`;
      const note = document.createElement('p'); note.className = 'auth-note';
      note.textContent = 'Signing in adds your name to the tools and lets the AI agents on ai.ionity.co.za, scope.ionity.co.za and mcp.ionity.co.za call PDFPilot on your behalf. Your files are still processed only in this browser unless you use the MCP.';
      const row = document.createElement('div'); row.className = 'row end';
      const outBtn = document.createElement('button'); outBtn.className = 'btn btn-ghost'; outBtn.type = 'button'; outBtn.textContent = 'Sign out';
      outBtn.addEventListener('click', async () => { await signOutGoogle(); dlg.close(); });
      const closeBtn = document.createElement('button'); closeBtn.className = 'btn btn-primary'; closeBtn.type = 'button'; closeBtn.textContent = 'Done';
      closeBtn.addEventListener('click', () => dlg.close());
      row.append(outBtn, closeBtn);
      const mcp = document.createElement('p'); mcp.className = 'auth-mcp';
      mcp.innerHTML = 'MCP endpoint: <code>https://mcp.ionity.co.za/pdfpilot/mcp</code> · <a href="/mcp/" target="_blank" rel="noopener">MCP docs</a>';
      dlg.append(h, who, note, mcp, row);
      dlg.showModal();
      return;
    }
    dlg.innerHTML = '';
    const h = document.createElement('h3'); h.textContent = 'Sign in with Google (optional)';
    const note = document.createElement('p'); note.className = 'auth-note';
    note.innerHTML = 'PDFPilot works without an account. Signing in with Google simply remembers your name, keeps a count of tools used, and lets you (and the Ionity AI tools on <b>ai.ionity.co.za</b>, <b>scope.ionity.co.za</b> and <b>mcp.ionity.co.za</b>) call the PDFPilot MCP with your Google ID token. No files are uploaded.';
    const err = document.createElement('p'); err.className = 'auth-err'; err.setAttribute('role', 'status');
    const row = document.createElement('div'); row.className = 'row end';
    const cancel = document.createElement('button'); cancel.className = 'btn btn-ghost'; cancel.type = 'button'; cancel.textContent = 'Not now';
    cancel.addEventListener('click', () => dlg.close());
    const go = document.createElement('button'); go.className = 'btn btn-primary auth-go'; go.type = 'button'; go.textContent = 'Continue with Google';
    go.addEventListener('click', async () => {
      go.disabled = true; err.textContent = '';
      try {
        await signInWithGoogle();
        dlg.close();
      } catch (e) {
        err.textContent = e?.code === 'auth/network-request-failed' ? 'Network error - check your connection and try again.' : (e?.message || 'Sign-in failed.');
      } finally { go.disabled = false; }
    });
    row.append(cancel, go);
    dlg.append(h, note, err, row);
    dlg.showModal();
  }

  chip.addEventListener('click', openDialog);
  onAuth((user) => paint(user));
}
