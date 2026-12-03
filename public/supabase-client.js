(function () {
  const SESSION_KEY = 'apka_supabase_session';
  const REMEMBER_CREDS_KEY = 'apka_remembered_credentials';
  const DEFAULT_PROGRESS = { answered: {}, lastQuestionId: 1, examHistory: [] };
  const INACTIVITY_LIMIT_MS = 48 * 60 * 60 * 1000;
  let lastTouchWrite = 0;
  let sessionExpiredReason = null;

  function getConfig() {
    const cfg = window.APKA_CONFIG || {};
    return {
      url: String(cfg.SUPABASE_URL || '').replace(/\/+$/, ''),
      anonKey: String(cfg.SUPABASE_ANON_KEY || '').trim(),
      questionsBucket: String(cfg.QUESTIONS_BUCKET || 'apka-data').trim(),
      questionsPath: String(cfg.QUESTIONS_PATH || 'questions.json').replace(/^\/+/, '')
    };
  }

  function isConfigured() {
    const { url, anonKey } = getConfig();
    if (!url || !anonKey) return false;
    if (url.includes('TWOJ-PROJEKT') || anonKey.includes('TWOJ-KLUCZ-ANON')) return false;
    return /^https?:\/\//i.test(url);
  }

  function readSessionFrom(storage) {
    try {
      const raw = storage.getItem(SESSION_KEY);
      if (!raw) return null;
      const parsed = JSON.parse(raw);
      if (!parsed || !parsed.access_token || !parsed.user?.id) return null;
      return parsed;
    } catch {
      return null;
    }
  }

  function getSession() {
    return readSessionFrom(localStorage) || readSessionFrom(sessionStorage);
  }

  function getSessionStorageTarget() {
    if (readSessionFrom(localStorage)) return localStorage;
    if (readSessionFrom(sessionStorage)) return sessionStorage;
    return localStorage;
  }

  function saveSession(data, remember) {
    if (!data || !data.access_token || !data.user) return null;
    const usePersistent = typeof remember === 'boolean'
      ? remember
      : (getSessionStorageTarget() === localStorage);
    const target = usePersistent ? localStorage : sessionStorage;
    const other = usePersistent ? sessionStorage : localStorage;

    const expiresAt = typeof data.expires_at === 'number'
      ? data.expires_at
      : Math.floor(Date.now() / 1000) + Number(data.expires_in || 3600);
    const session = {
      access_token: data.access_token,
      refresh_token: data.refresh_token || '',
      expires_at: expiresAt,
      last_active_at: Date.now(),
      user: {
        id: data.user.id,
        email: data.user.email || ''
      }
    };
    sessionExpiredReason = null;
    lastTouchWrite = Date.now();
    try { other.removeItem(SESSION_KEY); } catch {}
    try { target.setItem(SESSION_KEY, JSON.stringify(session)); } catch {}
    return session;
  }

  function isSessionInactive(session) {
    if (!session) return true;
    if (typeof session.last_active_at !== 'number') return false;
    return (Date.now() - session.last_active_at) > INACTIVITY_LIMIT_MS;
  }

  function touchActivity(force = false) {
    const now = Date.now();
    if (!force && (now - lastTouchWrite) < 60000) return;
    const session = getSession();
    if (!session) return;
    session.last_active_at = now;
    lastTouchWrite = now;
    const target = getSessionStorageTarget();
    try {
      target.setItem(SESSION_KEY, JSON.stringify(session));
    } catch {}
  }

  function consumeExpiredReason() {
    const reason = sessionExpiredReason;
    sessionExpiredReason = null;
    return reason;
  }

  function clearSession() {
    try { localStorage.removeItem(SESSION_KEY); } catch {}
    try { sessionStorage.removeItem(SESSION_KEY); } catch {}
  }

  function saveRememberedCredentials(login, password) {
    try {
      localStorage.setItem(REMEMBER_CREDS_KEY, JSON.stringify({
        login: String(login || '').trim(),
        password: String(password || '')
      }));
    } catch {}
  }

  function getRememberedCredentials() {
    try {
      const raw = localStorage.getItem(REMEMBER_CREDS_KEY);
      if (!raw) return null;
      const parsed = JSON.parse(raw);
      if (!parsed || !parsed.login) return null;
      return { login: String(parsed.login), password: String(parsed.password || '') };
    } catch {
      return null;
    }
  }

  function clearRememberedCredentials() {
    try { localStorage.removeItem(REMEMBER_CREDS_KEY); } catch {}
  }

  async function safeFetch(url, options) {
    try {
      return await fetch(url, options);
    } catch {
      throw new Error('Brak połączenia z serwerem. Sprawdź dostęp do internetu.');
    }
  }

  function buildAuthHeaders(token, extraHeaders) {
    const { anonKey } = getConfig();
    return Object.assign(
      {
        apikey: anonKey,
        Authorization: `Bearer ${token}`
      },
      extraHeaders || {}
    );
  }

  async function resolveEmail(loginOrEmail, notFoundMessage) {
    const clean = String(loginOrEmail || '').trim().toLowerCase();
    if (!clean) return '';
    if (clean.includes('@')) return clean;

    const { url, anonKey } = getConfig();
    const res = await safeFetch(`${url}/rest/v1/rpc/resolve_login_email`, {
      method: 'POST',
      headers: {
        apikey: anonKey,
        'Content-Type': 'application/json'
      },
      body: JSON.stringify({ p_login: clean })
    });
    if (!res.ok) {
      throw new Error(`Błąd weryfikacji loginu (${res.status}).`);
    }
    const email = await res.json();
    if (!email || typeof email !== 'string') {
      throw new Error(notFoundMessage || 'Nieprawidłowy login lub hasło.');
    }
    return email.trim().toLowerCase();
  }

  async function signIn(login, password, remember = true) {
    if (!String(login || '').trim() || !password) {
      throw new Error('Podaj login lub e-mail oraz hasło.');
    }
    const email = await resolveEmail(login, 'Nieprawidłowy login lub hasło.');
    const { url, anonKey } = getConfig();
    const res = await safeFetch(`${url}/auth/v1/token?grant_type=password`, {
      method: 'POST',
      headers: {
        apikey: anonKey,
        'Content-Type': 'application/json'
      },
      body: JSON.stringify({ email, password })
    });

    const payload = await res.json().catch(() => ({}));
    if (!res.ok) {
      if (res.status === 400 || res.status === 401) {
        throw new Error('Nieprawidłowy login lub hasło.');
      }
      throw new Error(payload.error_description || payload.msg || `Błąd logowania (${res.status}).`);
    }
    return saveSession(payload, remember);
  }

  async function requestPasswordReset(loginOrEmail) {
    if (!String(loginOrEmail || '').trim()) {
      throw new Error('Podaj swój login lub adres e-mail.');
    }
    const email = await resolveEmail(loginOrEmail, 'Nie znaleziono konta dla podanego loginu.');
    const { url, anonKey } = getConfig();
    const res = await safeFetch(`${url}/auth/v1/recover`, {
      method: 'POST',
      headers: {
        apikey: anonKey,
        'Content-Type': 'application/json'
      },
      body: JSON.stringify({ email })
    });
    if (!res.ok) {
      const payload = await res.json().catch(() => ({}));
      if (res.status === 429) {
        throw new Error('Zbyt wiele prób. Odczekaj minutę i spróbuj ponownie.');
      }
      throw new Error(payload.msg || payload.error_description || `Nie udało się wysłać wiadomości (${res.status}).`);
    }
    return { email };
  }

  async function confirmPasswordReset(email, codeOrLink, newPassword) {
    const raw = String(codeOrLink || '').trim();
    if (!raw) throw new Error('Wklej kod lub link z wiadomości e-mail.');
    if (!newPassword || newPassword.length < 6) {
      throw new Error('Nowe hasło musi mieć co najmniej 6 znaków.');
    }

    const { url, anonKey } = getConfig();
    let accessToken = null;

    if (/^https?:\/\//i.test(raw) || raw.includes('token_hash=') || raw.includes('access_token=') || raw.includes('token=')) {
      let queryParams = new URLSearchParams();
      let hashParams = new URLSearchParams();
      try {
        const parsed = new URL(raw);
        queryParams = parsed.searchParams;
        hashParams = new URLSearchParams(parsed.hash.replace(/^#/, ''));
      } catch {
        queryParams = new URLSearchParams(raw);
      }

      const directAccessToken = hashParams.get('access_token') || queryParams.get('access_token');
      const tokenHash = queryParams.get('token_hash') || hashParams.get('token_hash');
      const tokenParam = queryParams.get('token') || hashParams.get('token');

      if (directAccessToken) {
        accessToken = directAccessToken;
      } else if (tokenHash) {
        const vRes = await safeFetch(`${url}/auth/v1/verify`, {
          method: 'POST',
          headers: { apikey: anonKey, 'Content-Type': 'application/json' },
          body: JSON.stringify({ token_hash: tokenHash, type: 'recovery' })
        });
        const vData = await vRes.json().catch(() => ({}));
        if (!vRes.ok || !vData.access_token) {
          throw new Error('Link resetujący jest nieprawidłowy lub wygasł.');
        }
        accessToken = vData.access_token;
      } else if (tokenParam) {
        const vRes = await safeFetch(`${url}/auth/v1/verify`, {
          method: 'POST',
          headers: { apikey: anonKey, 'Content-Type': 'application/json' },
          body: JSON.stringify({ email, token: tokenParam, type: 'recovery' })
        });
        const vData = await vRes.json().catch(() => ({}));
        if (!vRes.ok || !vData.access_token) {
          throw new Error('Link resetujący jest nieprawidłowy lub wygasł.');
        }
        accessToken = vData.access_token;
      } else {
        throw new Error('Wklejony link nie zawiera tokenu resetu hasła.');
      }
    } else {
      const vRes = await safeFetch(`${url}/auth/v1/verify`, {
        method: 'POST',
        headers: { apikey: anonKey, 'Content-Type': 'application/json' },
        body: JSON.stringify({ email, token: raw, type: 'recovery' })
      });
      const vData = await vRes.json().catch(() => ({}));
      if (!vRes.ok || !vData.access_token) {
        throw new Error('Kod jest nieprawidłowy lub wygasł.');
      }
      accessToken = vData.access_token;
    }

    const updRes = await safeFetch(`${url}/auth/v1/user`, {
      method: 'PUT',
      headers: {
        apikey: anonKey,
        Authorization: `Bearer ${accessToken}`,
        'Content-Type': 'application/json'
      },
      body: JSON.stringify({ password: newPassword })
    });
    if (!updRes.ok) {
      const uData = await updRes.json().catch(() => ({}));
      throw new Error(uData.msg || uData.error_description || `Nie udało się zmienić hasła (${updRes.status}).`);
    }

    clearSession();
  }

  async function refreshSession() {
    const current = getSession();
    if (!current || !current.refresh_token) {
      clearSession();
      return null;
    }
    const { url, anonKey } = getConfig();
    try {
      const res = await safeFetch(`${url}/auth/v1/token?grant_type=refresh_token`, {
        method: 'POST',
        headers: {
          apikey: anonKey,
          'Content-Type': 'application/json'
        },
        body: JSON.stringify({ refresh_token: current.refresh_token })
      });
      if (!res.ok) {
        clearSession();
        return null;
      }
      const payload = await res.json();
      return saveSession(payload);
    } catch {
      return null;
    }
  }

  async function ensureValidSession() {
    let session = getSession();
    if (!session) return null;

    if (isSessionInactive(session)) {
      sessionExpiredReason = 'Sesja wygasła po 48 godzinach nieaktywności. Zaloguj się ponownie.';
      await signOut();
      return null;
    }

    const nowSec = Math.floor(Date.now() / 1000);
    if (session.expires_at - nowSec <= 60) {
      session = await refreshSession();
      if (!session) return null;
    }

    touchActivity(true);
    return session;
  }

  async function signOut() {
    const session = getSession();
    const { url } = getConfig();
    if (session && session.access_token && url) {
      try {
        await fetch(`${url}/auth/v1/logout`, {
          method: 'POST',
          headers: buildAuthHeaders(session.access_token)
        });
      } catch {}
    }
    clearSession();
  }

  async function authFetch(url, options) {
    let session = await ensureValidSession();
    if (!session) {
      throw new Error('Sesja wygasła. Zaloguj się ponownie.');
    }

    const opts = Object.assign({}, options);
    opts.headers = buildAuthHeaders(session.access_token, options && options.headers);

    let res = await safeFetch(url, opts);
    if (res.status === 401) {
      session = await refreshSession();
      if (!session) {
        throw new Error('Sesja wygasła. Zaloguj się ponownie.');
      }
      opts.headers = buildAuthHeaders(session.access_token, options && options.headers);
      res = await safeFetch(url, opts);
    }
    return res;
  }

  async function fetchProfile() {
    const session = getSession();
    if (!session) return null;
    const { url } = getConfig();
    const endpoint = `${url}/rest/v1/profiles?id=eq.${encodeURIComponent(session.user.id)}&select=login,is_active,expires_at`;
    const res = await authFetch(endpoint, { method: 'GET' });
    if (!res.ok) {
      throw new Error(`Nie udało się sprawdzić statusu konta (${res.status}).`);
    }
    const rows = await res.json();
    return Array.isArray(rows) && rows.length > 0 ? rows[0] : null;
  }

  async function fetchQuestions() {
    const { url, questionsBucket, questionsPath } = getConfig();
    const endpoint = `${url}/storage/v1/object/authenticated/${encodeURIComponent(questionsBucket)}/${questionsPath}`;
    const res = await authFetch(endpoint, { method: 'GET' });
    if (!res.ok) {
      if (res.status === 403 || res.status === 404) {
        throw new Error('Brak dostępu do bazy pytań na serwerze.');
      }
      throw new Error(`Nie udało się pobrać bazy pytań (${res.status}).`);
    }
    return await res.json();
  }

  async function fetchProgress() {
    const session = getSession();
    if (!session) return Object.assign({}, DEFAULT_PROGRESS);
    const { url } = getConfig();
    const endpoint = `${url}/rest/v1/user_progress?user_id=eq.${encodeURIComponent(session.user.id)}&select=data`;
    const res = await authFetch(endpoint, { method: 'GET' });
    if (!res.ok) {
      return Object.assign({}, DEFAULT_PROGRESS);
    }
    const rows = await res.json();
    if (Array.isArray(rows) && rows.length > 0 && rows[0].data) {
      return rows[0].data;
    }
    return Object.assign({}, DEFAULT_PROGRESS);
  }

  async function saveProgress(progressData) {
    const session = getSession();
    if (!session) return;
    const { url } = getConfig();
    const endpoint = `${url}/rest/v1/user_progress`;
    const res = await authFetch(endpoint, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Prefer: 'resolution=merge-duplicates'
      },
      body: JSON.stringify({
        user_id: session.user.id,
        data: progressData,
        updated_at: new Date().toISOString()
      })
    });
    if (!res.ok) {
      throw new Error(`Błąd zapisu postępu (${res.status}).`);
    }
  }

  async function changePassword(newPassword) {
    if (!newPassword || newPassword.length < 6) {
      throw new Error('Nowe hasło musi mieć co najmniej 6 znaków.');
    }
    const { url } = getConfig();
    const res = await authFetch(`${url}/auth/v1/user`, {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ password: newPassword })
    });
    if (!res.ok) {
      const payload = await res.json().catch(() => ({}));
      throw new Error(payload.msg || payload.error_description || `Nie udało się zmienić hasła (${res.status}).`);
    }
    const remembered = getRememberedCredentials();
    if (remembered) {
      saveRememberedCredentials(remembered.login, newPassword);
    }
  }

  function getDeviceInfo() {
    if (window.ApkaNative && typeof window.ApkaNative.getPlatform === 'function') {
      return {
        platform: String(window.ApkaNative.getPlatform() || 'android'),
        deviceId: String(window.ApkaNative.getDeviceId?.() || ''),
        deviceLabel: String(window.ApkaNative.getDeviceLabel?.() || 'Android')
      };
    }
    if (window.ApkaDesktop && window.ApkaDesktop.platform) {
      return {
        platform: String(window.ApkaDesktop.platform),
        deviceId: String(window.ApkaDesktop.deviceId || ''),
        deviceLabel: String(window.ApkaDesktop.deviceLabel || 'Windows PC')
      };
    }
    return {
      platform: 'windows',
      deviceId: '',
      deviceLabel: 'Windows PC'
    };
  }

  async function verifyAndBindDevice() {
    const { url } = getConfig();
    const dev = getDeviceInfo();
    const res = await authFetch(`${url}/rest/v1/rpc/verify_and_bind_device`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        p_platform: dev.platform,
        p_device_id: dev.deviceId,
        p_device_label: dev.deviceLabel
      })
    });
    if (!res.ok) {
      throw new Error(`Nie udało się zweryfikować urządzenia (${res.status}).`);
    }
    return await res.json();
  }

  async function adminListUsers() {
    const { url } = getConfig();
    const res = await authFetch(`${url}/rest/v1/rpc/admin_list_users`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: '{}'
    });
    if (!res.ok) {
      const payload = await res.json().catch(() => ({}));
      throw new Error(payload.message || `Błąd pobierania listy użytkowników (${res.status}).`);
    }
    return await res.json();
  }

  async function adminUpdateUser(userId, isActive, expiresAt) {
    const { url } = getConfig();
    const res = await authFetch(`${url}/rest/v1/rpc/admin_update_user`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        p_user_id: userId,
        p_is_active: Boolean(isActive),
        p_expires_at: expiresAt || null
      })
    });
    if (!res.ok) {
      const payload = await res.json().catch(() => ({}));
      throw new Error(payload.message || `Błąd zapisu zmian (${res.status}).`);
    }
    return await res.json();
  }

  window.apkaAuth = {
    isConfigured,
    getSession,
    clearSession,
    saveRememberedCredentials,
    getRememberedCredentials,
    clearRememberedCredentials,
    signIn,
    requestPasswordReset,
    confirmPasswordReset,
    changePassword,
    signOut,
    ensureValidSession,
    touchActivity,
    consumeExpiredReason,
    getDeviceInfo,
    verifyAndBindDevice,
    adminListUsers,
    adminUpdateUser,
    fetchProfile,
    fetchQuestions,
    fetchProgress,
    saveProgress
  };
})();
