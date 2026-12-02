(function () {
  const SESSION_KEY = 'apka_supabase_session';
  const DEFAULT_PROGRESS = { answered: {}, lastQuestionId: 1, examHistory: [] };
  const INACTIVITY_LIMIT_MS = 48 * 60 * 60 * 1000;
  let lastTouchWrite = 0;
  let sessionExpiredReason = null;

  function getConfig() {
    const cfg = window.APKA_CONFIG || {};
    return {
      url: String(cfg.SUPABASE_URL || '').replace(/\/+$/, ''),
      anonKey: String(cfg.SUPABASE_ANON_KEY || '').trim(),
      loginDomain: String(cfg.LOGIN_DOMAIN || 'apka-instruktor.local').trim(),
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

  function loginToEmail(login) {
    const clean = String(login || '').trim().toLowerCase();
    if (!clean) return '';
    if (clean.includes('@')) return clean;
    const { loginDomain } = getConfig();
    return `${clean}@${loginDomain}`;
  }

  function getSession() {
    try {
      const raw = localStorage.getItem(SESSION_KEY);
      if (!raw) return null;
      const parsed = JSON.parse(raw);
      if (!parsed || !parsed.access_token || !parsed.user?.id) return null;
      return parsed;
    } catch {
      return null;
    }
  }

  function saveSession(data) {
    if (!data || !data.access_token || !data.user) return null;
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
    try {
      localStorage.setItem(SESSION_KEY, JSON.stringify(session));
    } catch {}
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
    try {
      localStorage.setItem(SESSION_KEY, JSON.stringify(session));
    } catch {}
  }

  function consumeExpiredReason() {
    const reason = sessionExpiredReason;
    sessionExpiredReason = null;
    return reason;
  }

  function clearSession() {
    try {
      localStorage.removeItem(SESSION_KEY);
    } catch {}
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

  async function signIn(login, password) {
    const email = loginToEmail(login);
    if (!email || !password) {
      throw new Error('Podaj login i hasło.');
    }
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
    return saveSession(payload);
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

  window.apkaAuth = {
    isConfigured,
    getSession,
    clearSession,
    signIn,
    signOut,
    ensureValidSession,
    touchActivity,
    consumeExpiredReason,
    fetchProfile,
    fetchQuestions,
    fetchProgress,
    saveProgress
  };
})();
