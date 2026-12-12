const state = {
  questions: [],
  byId: new Map(),
  categories: [],
  categoryFilter: '',
  progress: {
    answered: {}, // { [id]: { selected: ['A'], correct: true } }
    lastQuestionId: 1,
    examHistory: [],
    favorites: []
  },
  isAdmin: false,
  laws: null,
  videoSearch: '',
  activeVideoId: null,
  view: 'home', // 'adminHub' | 'home' | 'study' | 'exam' | 'browse' | 'videos' | 'admin'
  categoryOrder: 'sequential', // 'sequential' | 'random'
  study: {
    filter: 'ALL', // 'ALL' | 'UNSEEN' | 'MISTAKES' | 'WITH_IMAGES' | 'CATEGORY'
    category: null,
    pool: [],
    index: 0,
    selected: new Set(),
    checked: false,
    excludeAnswered: true,
    shuffled: false,
    resetConfirmOpen: false
  },
  exam: {
    active: false,
    finished: false,
    isArchive: false,
    archiveDate: null,
    archiveDurationSec: null,
    slots: [], // { question, points, selected: Set, checked: bool }
    index: 0,
    secondsLeft: 30 * 60,
    timerId: null,
    filterMistakesOnly: false
  },
  browse: {
    query: '',
    category: 'ALL',
    filter: 'ALL', // 'ALL' | 'FAVORITES' | 'MISTAKES' | 'WITH_IMAGES'
    onlyImages: false,
    limit: 60
  }
};

const mainEl = document.getElementById('mainContent');
const authScreenEl = document.getElementById('authScreen');
const appShellEl = document.getElementById('app');
const loginFormEl = document.getElementById('loginForm');
const loginInputEl = document.getElementById('loginInput');
const passwordInputEl = document.getElementById('passwordInput');
const rememberMeInputEl = document.getElementById('rememberMeInput');
const authErrorEl = document.getElementById('authError');
const authSuccessEl = document.getElementById('authSuccess');
const loginSubmitBtnEl = document.getElementById('loginSubmitBtn');
const openResetBtnEl = document.getElementById('openResetBtn');
const resetSectionEl = document.getElementById('resetSection');
const resetRequestFormEl = document.getElementById('resetRequestForm');
const resetLoginInputEl = document.getElementById('resetLoginInput');
const resetRequestBtnEl = document.getElementById('resetRequestBtn');
const resetConfirmFormEl = document.getElementById('resetConfirmForm');
const resetTargetInfoEl = document.getElementById('resetTargetInfo');
const resetCodeInputEl = document.getElementById('resetCodeInput');
const resetNewPasswordInputEl = document.getElementById('resetNewPasswordInput');
const resetConfirmPasswordInputEl = document.getElementById('resetConfirmPasswordInput');
const resetConfirmBtnEl = document.getElementById('resetConfirmBtn');
const resetErrorEl = document.getElementById('resetError');
const resetSuccessEl = document.getElementById('resetSuccess');
const backToLoginBtnEl = document.getElementById('backToLoginBtn');
const userBadgeEl = document.getElementById('userBadge');
const userAvatarEl = document.getElementById('userAvatar');
const settingsBtnEl = document.getElementById('settingsBtn');
const settingsModalEl = document.getElementById('settingsModal');
const settingsModalBackdropEl = document.getElementById('settingsModalBackdrop');
const settingsModalCloseBtnEl = document.getElementById('settingsModalCloseBtn');
const settingsUserNameEl = document.getElementById('settingsUserName');
const resetProgressBtnEl = document.getElementById('resetProgressBtn');
const adminNavBtnEl = document.getElementById('adminNavBtn');
const checkUpdateBtnEl = document.getElementById('checkUpdateBtn');
const changePasswordBtnEl = document.getElementById('changePasswordBtn');
const logoutBtnEl = document.getElementById('logoutBtn');
const passwordModalEl = document.getElementById('passwordModal');
const passwordModalBackdropEl = document.getElementById('passwordModalBackdrop');
const passwordModalCloseBtnEl = document.getElementById('passwordModalCloseBtn');
const changePasswordFormEl = document.getElementById('changePasswordForm');
const newPasswordInputEl = document.getElementById('newPasswordInput');
const confirmNewPasswordInputEl = document.getElementById('confirmNewPasswordInput');
const changePasswordErrorEl = document.getElementById('changePasswordError');
const changePasswordSuccessEl = document.getElementById('changePasswordSuccess');
const changePasswordSubmitBtnEl = document.getElementById('changePasswordSubmitBtn');
const confirmModalEl = document.getElementById('confirmModal');
const confirmModalBackdropEl = document.getElementById('confirmModalBackdrop');
const confirmModalTitleEl = document.getElementById('confirmModalTitle');
const confirmModalMessageEl = document.getElementById('confirmModalMessage');
const confirmModalCloseBtnEl = document.getElementById('confirmModalCloseBtn');
const confirmModalCancelBtnEl = document.getElementById('confirmModalCancelBtn');
const confirmModalOkBtnEl = document.getElementById('confirmModalOkBtn');

let globalEventsBound = false;
let saveProgressTimer = null;
let pendingResetEmail = '';
let confirmModalResolver = null;

/* ===== Theme & Font Size Preferences ===== */
function applyAppearance(theme, fontSize) {
  const t = theme === 'light' ? 'light' : 'dark';
  const f = ['normal', 'large', 'xlarge'].includes(fontSize) ? fontSize : 'normal';
  document.documentElement.setAttribute('data-theme', t);
  document.documentElement.setAttribute('data-font', f);

  document.querySelectorAll('.theme-seg-btn[data-theme-opt]').forEach(btn => {
    btn.classList.toggle('active', btn.dataset.themeOpt === t);
  });
  document.querySelectorAll('.seg-btn[data-font-size]').forEach(btn => {
    btn.classList.toggle('active', btn.dataset.fontSize === f);
  });

  try {
    localStorage.setItem('apka_theme', t);
    localStorage.setItem('apka_font', f);
  } catch {}
}

function initAppearance() {
  let savedTheme = 'dark';
  let savedFont = 'normal';
  try {
    savedTheme = localStorage.getItem('apka_theme') || 'dark';
    savedFont = localStorage.getItem('apka_font') || 'normal';
  } catch {}
  applyAppearance(savedTheme, savedFont);

  document.querySelectorAll('.theme-seg-btn[data-theme-opt]').forEach(btn => {
    btn.addEventListener('click', () => {
      const f = document.documentElement.getAttribute('data-font') || 'normal';
      applyAppearance(btn.dataset.themeOpt, f);
    });
  });

  document.querySelectorAll('.seg-btn[data-font-size]').forEach(btn => {
    btn.addEventListener('click', () => {
      const cur = document.documentElement.getAttribute('data-theme') || 'dark';
      applyAppearance(cur, btn.dataset.fontSize);
    });
  });
}

function openSettingsModal() {
  if (settingsModalEl) settingsModalEl.classList.remove('hidden');
}

function closeSettingsModal() {
  if (settingsModalEl) settingsModalEl.classList.add('hidden');
}

function closeConfirmModal(result = false) {
  if (confirmModalEl) confirmModalEl.classList.add('hidden');
  if (confirmModalResolver) {
    const resolve = confirmModalResolver;
    confirmModalResolver = null;
    resolve(Boolean(result));
  }
}

function showConfirmModal({
  title = 'Potwierdzenie',
  message = '',
  confirmText = 'Potwierdź',
  cancelText = 'Anuluj',
  confirmClass = 'btn-danger'
} = {}) {
  if (confirmModalResolver) {
    const prevResolve = confirmModalResolver;
    confirmModalResolver = null;
    prevResolve(false);
  }
  if (!confirmModalEl) {
    return Promise.resolve(false);
  }
  if (confirmModalTitleEl) confirmModalTitleEl.textContent = title;
  if (confirmModalMessageEl) confirmModalMessageEl.textContent = message;
  if (confirmModalOkBtnEl) {
    confirmModalOkBtnEl.textContent = confirmText;
    confirmModalOkBtnEl.className = `btn ${confirmClass}`;
  }
  if (confirmModalCancelBtnEl) confirmModalCancelBtnEl.textContent = cancelText;
  confirmModalEl.classList.remove('hidden');
  return new Promise(resolve => {
    confirmModalResolver = resolve;
  });
}

function showAuthScreen(errorMessage, successMessage) {
  if (appShellEl) appShellEl.classList.add('hidden');
  if (authScreenEl) authScreenEl.classList.remove('hidden');
  if (loginFormEl) loginFormEl.classList.remove('hidden');
  if (resetSectionEl) resetSectionEl.classList.add('hidden');
  if (userBadgeEl) {
    userBadgeEl.textContent = '';
    userBadgeEl.classList.add('hidden');
  }
  if (userAvatarEl) userAvatarEl.textContent = 'U';
  if (settingsUserNameEl) settingsUserNameEl.textContent = '';
  if (adminNavBtnEl) adminNavBtnEl.classList.add('hidden');
  if (changePasswordBtnEl) changePasswordBtnEl.classList.add('hidden');
  if (logoutBtnEl) logoutBtnEl.classList.add('hidden');
  if (passwordModalEl) passwordModalEl.classList.add('hidden');
  closeSettingsModal();

  if (authErrorEl) {
    if (errorMessage) {
      authErrorEl.textContent = errorMessage;
      authErrorEl.classList.remove('hidden');
    } else {
      authErrorEl.textContent = '';
      authErrorEl.classList.add('hidden');
    }
  }
  if (authSuccessEl) {
    if (successMessage) {
      authSuccessEl.textContent = successMessage;
      authSuccessEl.classList.remove('hidden');
    } else {
      authSuccessEl.textContent = '';
      authSuccessEl.classList.add('hidden');
    }
  }

  const remembered = window.apkaAuth.getRememberedCredentials();
  if (remembered) {
    if (loginInputEl && !loginInputEl.value) loginInputEl.value = remembered.login;
    if (passwordInputEl && !passwordInputEl.value) passwordInputEl.value = remembered.password;
    if (rememberMeInputEl) rememberMeInputEl.checked = true;
  }

  if (loginInputEl) loginInputEl.focus();
}

function showResetScreen() {
  if (loginFormEl) loginFormEl.classList.add('hidden');
  if (resetSectionEl) resetSectionEl.classList.remove('hidden');
  if (resetConfirmFormEl) resetConfirmFormEl.classList.add('hidden');
  if (resetErrorEl) { resetErrorEl.textContent = ''; resetErrorEl.classList.add('hidden'); }
  if (resetSuccessEl) { resetSuccessEl.textContent = ''; resetSuccessEl.classList.add('hidden'); }
  pendingResetEmail = '';
  if (resetLoginInputEl) {
    resetLoginInputEl.value = loginInputEl ? loginInputEl.value.trim() : '';
    resetLoginInputEl.focus();
  }
}

function showAppShell(loginName) {
  const displayName = loginName || 'Użytkownik';
  if (authScreenEl) authScreenEl.classList.add('hidden');
  if (appShellEl) appShellEl.classList.remove('hidden');
  if (userBadgeEl) {
    userBadgeEl.textContent = displayName;
    userBadgeEl.classList.remove('hidden');
  }
  if (userAvatarEl) {
    userAvatarEl.textContent = displayName.charAt(0).toUpperCase() || 'U';
  }
  if (settingsUserNameEl) {
    settingsUserNameEl.textContent = `Zalogowano jako ${displayName}`;
  }
  if (adminNavBtnEl) adminNavBtnEl.classList.toggle('hidden', !state.isAdmin);
  const adminModuleSwitchBtn = document.getElementById('adminModuleSwitchBtn');
  if (adminModuleSwitchBtn) adminModuleSwitchBtn.classList.toggle('hidden', !state.isAdmin);
  if (changePasswordBtnEl) changePasswordBtnEl.classList.remove('hidden');
  if (logoutBtnEl) logoutBtnEl.classList.remove('hidden');
}

async function handleLogout(errorMessage) {
  if (state.exam.timerId) {
    clearInterval(state.exam.timerId);
    state.exam.timerId = null;
  }
  if (saveProgressTimer) {
    clearTimeout(saveProgressTimer);
    saveProgressTimer = null;
  }

  await window.apkaAuth.signOut();

  state.questions = [];
  state.byId = new Map();
  state.categories = [];
  state.isAdmin = false;
  state.laws = null;
  state.activeVideoId = null;
  state.progress = { answered: {}, lastQuestionId: 1, examHistory: [], favorites: [] };
  state.view = 'home';
  state.study.pool = [];
  state.exam.active = false;
  state.exam.finished = false;
  state.exam.slots = [];

  if (passwordInputEl) passwordInputEl.value = '';
  showAuthScreen(errorMessage);
}

async function loadAuthenticatedApp() {
  const session = window.apkaAuth.getSession();
  const fallbackLogin = (session?.user?.email || '').split('@')[0] || 'Użytkownik';
  showAppShell(fallbackLogin);
  mainEl.innerHTML = '<div class="loading-box">Weryfikacja dostępu i ładowanie bazy pytań...</div>';

  try {
    const deviceRes = await window.apkaAuth.verifyAndBindDevice();
    if (!deviceRes || !deviceRes.allowed) {
      await handleLogout(deviceRes?.reason || 'Brak dostępu z tego urządzenia.');
      return;
    }

    state.isAdmin = Boolean(deviceRes.is_admin);
    showAppShell(deviceRes.login || fallbackLogin);

    const [questionsData, loadedProgress] = await Promise.all([
      window.apkaAuth.fetchQuestions(),
      window.apkaAuth.fetchProgress()
    ]);

    state.questions = Array.isArray(questionsData) ? questionsData : [];
    state.byId = new Map(state.questions.map(q => [q.id, q]));

    const catMap = new Map();
    for (const q of state.questions) {
      const c = q.category || 'Inne';
      catMap.set(c, (catMap.get(c) || 0) + 1);
    }
    state.categories = Array.from(catMap.entries())
      .map(([name, count]) => ({ name, count }))
      .sort((a, b) => b.count - a.count);

    if (loadedProgress && typeof loadedProgress === 'object') {
      const validAnswered = {};
      for (const [idStr, val] of Object.entries(loadedProgress.answered || {})) {
        if (state.byId.has(Number(idStr))) validAnswered[idStr] = val;
      }
      const lastId = state.byId.has(loadedProgress.lastQuestionId) ? loadedProgress.lastQuestionId : 1;
      const validFavs = Array.isArray(loadedProgress.favorites)
        ? loadedProgress.favorites.map(Number).filter(id => state.byId.has(id))
        : [];
      state.progress = {
        answered: validAnswered,
        lastQuestionId: lastId,
        examHistory: Array.isArray(loadedProgress.examHistory) ? loadedProgress.examHistory : [],
        favorites: Array.from(new Set(validFavs))
      };
    }
  } catch (err) {
    mainEl.innerHTML = `<div class="card"><h3>Błąd ładowania danych</h3><p>${escapeHtml(err.message)}</p></div>`;
    return;
  }

  bindGlobalEvents();
  if (state.isAdmin) {
    loadLawsData();
    setView('adminHub');
  } else {
    setView('home');
  }
}

async function init() {
  initAppearance();

  if (settingsBtnEl) {
    settingsBtnEl.addEventListener('click', openSettingsModal);
  }
  if (settingsModalBackdropEl) {
    settingsModalBackdropEl.addEventListener('click', closeSettingsModal);
  }
  if (settingsModalCloseBtnEl) {
    settingsModalCloseBtnEl.addEventListener('click', closeSettingsModal);
  }
  if (adminNavBtnEl) {
    adminNavBtnEl.addEventListener('click', () => {
      closeSettingsModal();
      setView('admin');
    });
  }
  if (confirmModalBackdropEl) {
    confirmModalBackdropEl.addEventListener('click', () => closeConfirmModal(false));
  }
  if (confirmModalCloseBtnEl) {
    confirmModalCloseBtnEl.addEventListener('click', () => closeConfirmModal(false));
  }
  if (confirmModalCancelBtnEl) {
    confirmModalCancelBtnEl.addEventListener('click', () => closeConfirmModal(false));
  }
  if (confirmModalOkBtnEl) {
    confirmModalOkBtnEl.addEventListener('click', () => closeConfirmModal(true));
  }
  if (resetProgressBtnEl) {
    resetProgressBtnEl.addEventListener('click', async () => {
      const ok = await showConfirmModal({
        title: 'Reset postępów nauki',
        message: 'Czy na pewno chcesz zresetować cały postęp nauki? Tej operacji nie można cofnąć.',
        confirmText: 'Resetuj postępy',
        cancelText: 'Anuluj',
        confirmClass: 'btn-danger'
      });
      if (!ok) return;
      state.progress = {
        answered: {},
        lastQuestionId: 1,
        examHistory: state.progress.examHistory,
        favorites: state.progress.favorites || []
      };
      saveProgress();
      closeSettingsModal();
      render();
    });
  }

  if (logoutBtnEl) {
    logoutBtnEl.addEventListener('click', () => {
      closeSettingsModal();
      handleLogout();
    });
  }

  if (checkUpdateBtnEl) {
    checkUpdateBtnEl.addEventListener('click', () => {
      closeSettingsModal();
      if (window.ApkaNative && typeof window.ApkaNative.checkForUpdatesManual === 'function') {
        window.ApkaNative.checkForUpdatesManual();
      } else if (window.chrome?.webview && typeof window.chrome.webview.postMessage === 'function') {
        window.chrome.webview.postMessage('check-update');
      }
    });
  }

  const closePasswordModal = () => {
    if (passwordModalEl) passwordModalEl.classList.add('hidden');
  };
  if (changePasswordBtnEl) {
    changePasswordBtnEl.addEventListener('click', () => {
      closeSettingsModal();
      if (changePasswordErrorEl) changePasswordErrorEl.classList.add('hidden');
      if (changePasswordSuccessEl) changePasswordSuccessEl.classList.add('hidden');
      if (newPasswordInputEl) newPasswordInputEl.value = '';
      if (confirmNewPasswordInputEl) confirmNewPasswordInputEl.value = '';
      if (passwordModalEl) passwordModalEl.classList.remove('hidden');
      if (newPasswordInputEl) newPasswordInputEl.focus();
    });
  }
  if (passwordModalBackdropEl) passwordModalBackdropEl.addEventListener('click', closePasswordModal);
  if (passwordModalCloseBtnEl) passwordModalCloseBtnEl.addEventListener('click', closePasswordModal);

  if (changePasswordFormEl) {
    changePasswordFormEl.addEventListener('submit', async e => {
      e.preventDefault();
      if (changePasswordErrorEl) changePasswordErrorEl.classList.add('hidden');
      if (changePasswordSuccessEl) changePasswordSuccessEl.classList.add('hidden');

      const newPass = newPasswordInputEl ? newPasswordInputEl.value : '';
      const confirmPass = confirmNewPasswordInputEl ? confirmNewPasswordInputEl.value : '';
      if (newPass.length < 6) {
        if (changePasswordErrorEl) {
          changePasswordErrorEl.textContent = 'Nowe hasło musi mieć co najmniej 6 znaków.';
          changePasswordErrorEl.classList.remove('hidden');
        }
        return;
      }
      if (newPass !== confirmPass) {
        if (changePasswordErrorEl) {
          changePasswordErrorEl.textContent = 'Hasła nie są identyczne.';
          changePasswordErrorEl.classList.remove('hidden');
        }
        return;
      }

      if (changePasswordSubmitBtnEl) {
        changePasswordSubmitBtnEl.disabled = true;
        changePasswordSubmitBtnEl.textContent = 'Zapisywanie...';
      }
      try {
        await window.apkaAuth.changePassword(newPass);
        if (newPasswordInputEl) newPasswordInputEl.value = '';
        if (confirmNewPasswordInputEl) confirmNewPasswordInputEl.value = '';
        if (changePasswordSuccessEl) {
          changePasswordSuccessEl.textContent = 'Hasło zostało zmienione.';
          changePasswordSuccessEl.classList.remove('hidden');
        }
      } catch (err) {
        if (changePasswordErrorEl) {
          changePasswordErrorEl.textContent = err.message || 'Nie udało się zmienić hasła.';
          changePasswordErrorEl.classList.remove('hidden');
        }
      } finally {
        if (changePasswordSubmitBtnEl) {
          changePasswordSubmitBtnEl.disabled = false;
          changePasswordSubmitBtnEl.textContent = 'Zapisz nowe hasło';
        }
      }
    });
  }

  if (loginFormEl) {
    loginFormEl.addEventListener('submit', async e => {
      e.preventDefault();
      if (!window.apkaAuth.isConfigured()) {
        showAuthScreen('Aplikacja nie jest jeszcze skonfigurowana. Uzupełnij SUPABASE_URL i SUPABASE_ANON_KEY w pliku public/config.js zgodnie z supabase/SETUP_SUPABASE.md.');
        return;
      }
      const login = loginInputEl ? loginInputEl.value : '';
      const password = passwordInputEl ? passwordInputEl.value : '';
      const remember = rememberMeInputEl ? rememberMeInputEl.checked : true;

      if (authErrorEl) authErrorEl.classList.add('hidden');
      if (authSuccessEl) authSuccessEl.classList.add('hidden');
      if (loginSubmitBtnEl) {
        loginSubmitBtnEl.disabled = true;
        loginSubmitBtnEl.textContent = 'Logowanie...';
      }

      try {
        await window.apkaAuth.signIn(login, password, remember);
        if (remember) {
          window.apkaAuth.saveRememberedCredentials(login, password);
        } else {
          window.apkaAuth.clearRememberedCredentials();
        }
        await loadAuthenticatedApp();
      } catch (err) {
        showAuthScreen(err.message || 'Nie udało się zalogować.');
      } finally {
        if (loginSubmitBtnEl) {
          loginSubmitBtnEl.disabled = false;
          loginSubmitBtnEl.textContent = 'Zaloguj się';
        }
      }
    });
  }

  if (openResetBtnEl) {
    openResetBtnEl.addEventListener('click', showResetScreen);
  }
  if (backToLoginBtnEl) {
    backToLoginBtnEl.addEventListener('click', () => showAuthScreen());
  }

  if (resetRequestFormEl) {
    resetRequestFormEl.addEventListener('submit', async e => {
      e.preventDefault();
      if (resetErrorEl) resetErrorEl.classList.add('hidden');
      if (resetSuccessEl) resetSuccessEl.classList.add('hidden');

      const loginOrEmail = resetLoginInputEl ? resetLoginInputEl.value : '';
      if (resetRequestBtnEl) {
        resetRequestBtnEl.disabled = true;
        resetRequestBtnEl.textContent = 'Wysyłanie...';
      }

      try {
        const { email } = await window.apkaAuth.requestPasswordReset(loginOrEmail);
        pendingResetEmail = email;
        if (resetTargetInfoEl) {
          resetTargetInfoEl.textContent = `Wysłano wiadomość na adres: ${email}. Sprawdź skrzynkę (także SPAM).`;
        }
        if (resetSuccessEl) {
          resetSuccessEl.textContent = 'Wiadomość z kodem / linkiem została wysłana.';
          resetSuccessEl.classList.remove('hidden');
        }
        if (resetConfirmFormEl) resetConfirmFormEl.classList.remove('hidden');
        if (resetCodeInputEl) resetCodeInputEl.focus();
      } catch (err) {
        if (resetErrorEl) {
          resetErrorEl.textContent = err.message || 'Nie udało się wysłać wiadomości.';
          resetErrorEl.classList.remove('hidden');
        }
      } finally {
        if (resetRequestBtnEl) {
          resetRequestBtnEl.disabled = false;
          resetRequestBtnEl.textContent = 'Wyślij kod / link na e-mail';
        }
      }
    });
  }

  if (resetConfirmFormEl) {
    resetConfirmFormEl.addEventListener('submit', async e => {
      e.preventDefault();
      if (resetErrorEl) resetErrorEl.classList.add('hidden');
      if (resetSuccessEl) resetSuccessEl.classList.add('hidden');

      const codeOrLink = resetCodeInputEl ? resetCodeInputEl.value : '';
      const newPass = resetNewPasswordInputEl ? resetNewPasswordInputEl.value : '';
      const confirmPass = resetConfirmPasswordInputEl ? resetConfirmPasswordInputEl.value : '';

      if (newPass !== confirmPass) {
        if (resetErrorEl) {
          resetErrorEl.textContent = 'Hasła nie są identyczne.';
          resetErrorEl.classList.remove('hidden');
        }
        return;
      }

      if (resetConfirmBtnEl) {
        resetConfirmBtnEl.disabled = true;
        resetConfirmBtnEl.textContent = 'Zapisywanie...';
      }

      try {
        await window.apkaAuth.confirmPasswordReset(pendingResetEmail, codeOrLink, newPass);
        window.apkaAuth.clearRememberedCredentials();
        if (loginInputEl && resetLoginInputEl) loginInputEl.value = resetLoginInputEl.value.trim();
        if (passwordInputEl) passwordInputEl.value = '';
        if (resetCodeInputEl) resetCodeInputEl.value = '';
        if (resetNewPasswordInputEl) resetNewPasswordInputEl.value = '';
        if (resetConfirmPasswordInputEl) resetConfirmPasswordInputEl.value = '';
        showAuthScreen(null, 'Hasło zostało zmienione. Możesz się teraz zalogować nowym hasłem.');
      } catch (err) {
        if (resetErrorEl) {
          resetErrorEl.textContent = err.message || 'Nie udało się zmienić hasła.';
          resetErrorEl.classList.remove('hidden');
        }
      } finally {
        if (resetConfirmBtnEl) {
          resetConfirmBtnEl.disabled = false;
          resetConfirmBtnEl.textContent = 'Ustaw nowe hasło';
        }
      }
    });
  }

  if (!window.apkaAuth.isConfigured()) {
    showAuthScreen('Aplikacja nie jest jeszcze skonfigurowana. Uzupełnij SUPABASE_URL i SUPABASE_ANON_KEY w pliku public/config.js zgodnie z supabase/SETUP_SUPABASE.md.');
    return;
  }

  const session = await window.apkaAuth.ensureValidSession();
  if (session) {
    await loadAuthenticatedApp();
  } else {
    showAuthScreen(window.apkaAuth.consumeExpiredReason());
  }
}

function saveProgress() {
  window.apkaAuth.touchActivity();
  if (saveProgressTimer) clearTimeout(saveProgressTimer);
  saveProgressTimer = setTimeout(() => {
    window.apkaAuth.saveProgress(state.progress).catch(() => {});
  }, 350);
}

function escapeHtml(str) {
  return String(str ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function setsEqual(a, b) {
  if (a.size !== b.size) return false;
  for (const x of a) if (!b.has(x)) return false;
  return true;
}

function evaluateAnswer(q, selectedSet) {
  const correctSet = new Set(q.correctAnswers || []);
  const exactMatch = setsEqual(selectedSet, correctSet);
  if (exactMatch) {
    return { status: 'correct', isCorrect: true, isLegacyCorrect: false };
  }
  if (q.legacyQuestion && selectedSet.size > 0) {
    return { status: 'legacy-correct', isCorrect: true, isLegacyCorrect: true };
  }
  return { status: 'wrong', isCorrect: false, isLegacyCorrect: false };
}

function setView(view) {
  window.apkaAuth.touchActivity();
  state.view = view;
  const hideQuestionNav = view === 'adminHub' || view === 'videos';
  document.querySelectorAll('.topnav, #mobileBottomNav').forEach(el => {
    el.classList.toggle('hidden', hideQuestionNav);
  });
  document.querySelectorAll('.nav-btn[data-view]').forEach(btn => {
    btn.classList.toggle('active', btn.dataset.view === view);
  });
  window.scrollTo(0, 0);
  render();
}

function bindGlobalEvents() {
  if (globalEventsBound) return;
  globalEventsBound = true;
  document.getElementById('brandHome').addEventListener('click', () => setView(state.isAdmin ? 'adminHub' : 'home'));
  const adminModuleSwitchBtn = document.getElementById('adminModuleSwitchBtn');
  if (adminModuleSwitchBtn) {
    adminModuleSwitchBtn.addEventListener('click', () => setView('adminHub'));
  }
  const lawModal = document.getElementById('lawModal');
  if (lawModal) {
    const closeLaw = () => lawModal.classList.add('hidden');
    document.getElementById('lawModalBackdrop').addEventListener('click', closeLaw);
    document.getElementById('lawModalCloseBtn').addEventListener('click', closeLaw);
  }
  document.addEventListener('click', e => {
    const lawTrigger = e.target.closest('[data-law-basis]');
    if (lawTrigger && state.isAdmin) {
      e.stopPropagation();
      openLawModal(lawTrigger.dataset.lawBasis, lawTrigger.dataset.questionId || null);
    }
  });
  document.querySelectorAll('.nav-btn[data-view]').forEach(btn => {
    btn.addEventListener('click', () => {
      const v = btn.dataset.view;
      if (v === 'study' && state.study.pool.length === 0) {
        startStudy('ALL', null, state.progress.lastQuestionId);
        return;
      }
      setView(v);
    });
  });

  // Modal events
  const modal = document.getElementById('imageModal');
  const modalImg = document.getElementById('modalImg');
  const zoomBtn = document.getElementById('modalZoomBtn');
  const closeModal = () => {
    modal.classList.add('hidden');
    modalImg.classList.remove('zoomed');
    zoomBtn.textContent = 'Powiększ 2.5×';
  };
  document.getElementById('modalBackdrop').addEventListener('click', closeModal);
  document.getElementById('modalCloseBtn').addEventListener('click', closeModal);
  zoomBtn.addEventListener('click', () => {
    const z = modalImg.classList.toggle('zoomed');
    zoomBtn.textContent = z ? 'Resetuj zoom' : 'Powiększ 2.5×';
  });
  modalImg.addEventListener('click', () => zoomBtn.click());

  // Keyboard shortcuts
  document.addEventListener('keydown', e => {
    if (confirmModalEl && !confirmModalEl.classList.contains('hidden')) {
      if (e.key === 'Escape') closeConfirmModal(false);
      return;
    }
    if (settingsModalEl && !settingsModalEl.classList.contains('hidden')) {
      if (e.key === 'Escape') closeSettingsModal();
      return;
    }
    if (passwordModalEl && !passwordModalEl.classList.contains('hidden')) {
      if (e.key === 'Escape') passwordModalEl.classList.add('hidden');
      return;
    }
    if (!modal.classList.contains('hidden')) {
      if (e.key === 'Escape') closeModal();
      return;
    }
    if (['INPUT', 'TEXTAREA', 'SELECT'].includes(document.activeElement?.tagName)) return;

    if (state.view === 'study') {
      if (e.key === '1' || e.key.toLowerCase() === 'a') toggleStudyOption('A');
      else if (e.key === '2' || e.key.toLowerCase() === 'b') toggleStudyOption('B');
      else if (e.key === '3' || e.key.toLowerCase() === 'c') toggleStudyOption('C');
      else if (e.key === 'Enter') {
        e.preventDefault();
        if (!state.study.checked) checkStudyAnswer();
        else moveStudy(1);
      } else if (e.key === 'ArrowRight') moveStudy(1);
      else if (e.key === 'ArrowLeft') moveStudy(-1);
      else if (e.key.toLowerCase() === 'r' && !e.ctrlKey && !e.metaKey && !e.altKey) {
        e.preventDefault();
        pickRandomInStudy();
      }
    } else if (state.view === 'exam' && state.exam.active && !state.exam.finished) {
      if (e.key === '1' || e.key.toLowerCase() === 'a') toggleExamOption('A');
      else if (e.key === '2' || e.key.toLowerCase() === 'b') toggleExamOption('B');
      else if (e.key === '3' || e.key.toLowerCase() === 'c') toggleExamOption('C');
      else if (e.key === 'ArrowRight') moveExam(1);
      else if (e.key === 'ArrowLeft') moveExam(-1);
    }
  });
}

function openImageModal(imageFile, questionId) {
  const modal = document.getElementById('imageModal');
  const modalImg = document.getElementById('modalImg');
  document.getElementById('modalTitle').textContent = `Ilustracja do pytania nr ${questionId}`;
  modalImg.src = `/images/${imageFile}`;
  modalImg.classList.remove('zoomed');
  document.getElementById('modalZoomBtn').textContent = 'Powiększ 2.5×';
  modal.classList.remove('hidden');
}

function getStats() {
  const total = state.questions.length;
  const entries = Object.entries(state.progress.answered);
  const answeredCount = entries.length;
  const correctCount = entries.filter(([, v]) => v.correct).length;
  const mistakeCount = entries.filter(([, v]) => !v.correct).length;
  const unseenCount = total - answeredCount;
  const withImageCount = state.questions.filter(q => q.imageFile).length;
  return { total, answeredCount, correctCount, mistakeCount, unseenCount, withImageCount };
}

function isFavorite(qId) {
  return Array.isArray(state.progress.favorites) && state.progress.favorites.includes(qId);
}

function toggleFavorite(qId) {
  if (!Array.isArray(state.progress.favorites)) state.progress.favorites = [];
  const idx = state.progress.favorites.indexOf(qId);
  if (idx >= 0) {
    state.progress.favorites.splice(idx, 1);
  } else {
    state.progress.favorites.push(qId);
  }
  saveProgress();
  return idx < 0;
}

function buildStudyPool(filter, category = null, excludeAnswered = false) {
  let pool = state.questions;
  if (filter === 'UNSEEN') {
    pool = state.questions.filter(q => !state.progress.answered[q.id]);
  } else if (filter === 'MISTAKES') {
    pool = state.questions.filter(q => state.progress.answered[q.id] && !state.progress.answered[q.id].correct);
  } else if (filter === 'WITH_IMAGES') {
    pool = state.questions.filter(q => Boolean(q.imageFile));
  } else if (filter === 'FAVORITES') {
    const favSet = new Set(state.progress.favorites || []);
    pool = state.questions.filter(q => favSet.has(q.id));
  } else if (filter === 'CATEGORY' && category) {
    pool = state.questions.filter(q => (q.category || 'Inne') === category);
  }

  if (excludeAnswered && filter !== 'MISTAKES') {
    pool = pool.filter(q => !state.progress.answered[q.id]);
  }
  return pool;
}

function startStudy(filter, category = null, startQuestionId = null, shuffled = false) {
  const excludeAnswered = filter === 'UNSEEN' ? true : state.study.excludeAnswered;
  let pool = buildStudyPool(filter, category, excludeAnswered);

  if (shuffled) {
    pool = shuffle(pool);
  }

  state.study.filter = filter;
  state.study.category = category;
  state.study.excludeAnswered = excludeAnswered;
  state.study.shuffled = shuffled;
  state.study.resetConfirmOpen = false;
  state.study.pool = pool;
  let idx = 0;
  if (startQuestionId != null) {
    const found = pool.findIndex(q => q.id === startQuestionId);
    if (found >= 0) idx = found;
  }
  state.study.index = idx;
  state.study.selected = new Set();
  state.study.checked = false;
  setView('study');
}

function startRandomStudy(category = 'ALL', subFilter = 'ALL') {
  const filter = category && category !== 'ALL' ? 'CATEGORY' : subFilter;
  const cat = category && category !== 'ALL' ? category : null;
  const excludeAnswered = subFilter === 'UNSEEN' ? true : state.study.excludeAnswered;
  const pool = shuffle(buildStudyPool(filter, cat, excludeAnswered));

  state.study.filter = filter;
  state.study.category = cat;
  state.study.excludeAnswered = excludeAnswered;
  state.study.shuffled = true;
  state.study.resetConfirmOpen = false;
  state.study.pool = pool;
  state.study.index = 0;
  state.study.selected = new Set();
  state.study.checked = false;
  setView('study');
}

function toggleStudyExcludeAnswered() {
  state.study.excludeAnswered = !state.study.excludeAnswered;
  if (!state.study.excludeAnswered && state.study.filter === 'UNSEEN') {
    state.study.filter = 'ALL';
  }
  const currentQ = state.study.pool[state.study.index];
  let pool = buildStudyPool(state.study.filter, state.study.category, state.study.excludeAnswered);
  if (state.study.shuffled) {
    pool = shuffle(pool);
  }
  state.study.pool = pool;
  let nextIdx = 0;
  if (currentQ) {
    const found = pool.findIndex(q => q.id === currentQ.id);
    if (found >= 0) nextIdx = found;
  }
  state.study.index = nextIdx;
  state.study.selected = new Set();
  state.study.checked = false;
  state.study.resetConfirmOpen = false;
  render();
}

function resetStudyProgress() {
  if (state.study.filter === 'CATEGORY' && state.study.category) {
    for (const q of state.questions) {
      if ((q.category || 'Inne') === state.study.category) {
        delete state.progress.answered[q.id];
      }
    }
  } else {
    state.progress.answered = {};
  }

  let pool = buildStudyPool(state.study.filter, state.study.category, state.study.excludeAnswered);
  if (state.study.shuffled) {
    pool = shuffle(pool);
  }
  state.study.pool = pool;
  state.study.index = 0;
  state.study.selected = new Set();
  state.study.checked = false;
  state.study.resetConfirmOpen = false;
  state.progress.lastQuestionId = pool[0] ? pool[0].id : 1;
  saveProgress();
  render();
}

function pickRandomInStudy() {
  if (state.study.excludeAnswered && state.study.checked) {
    state.study.pool = buildStudyPool(state.study.filter, state.study.category, true);
    state.study.index = 0;
  }
  const len = state.study.pool.length;
  if (len === 0) {
    state.study.selected = new Set();
    state.study.checked = false;
    render();
    return;
  }
  if (len === 1) {
    state.study.index = 0;
    state.study.selected = new Set();
    state.study.checked = false;
    render();
    return;
  }
  let next = state.study.index;
  while (next === state.study.index) {
    next = Math.floor(Math.random() * len);
  }
  state.study.index = next;
  state.study.selected = new Set();
  state.study.checked = false;
  const q = state.study.pool[next];
  if (q) {
    state.progress.lastQuestionId = q.id;
    saveProgress();
  }
  render();
}

function toggleStudyOption(letter) {
  if (state.study.checked || state.study.pool.length === 0) return;
  if (state.study.selected.has(letter)) state.study.selected.delete(letter);
  else state.study.selected.add(letter);
  render();
}

function checkStudyAnswer() {
  const q = state.study.pool[state.study.index];
  if (!q || state.study.selected.size === 0) return;
  const evalRes = evaluateAnswer(q, state.study.selected);
  state.study.checked = true;
  state.progress.answered[q.id] = {
    selected: Array.from(state.study.selected),
    correct: evalRes.isCorrect,
    legacyCorrect: evalRes.isLegacyCorrect
  };
  state.progress.lastQuestionId = q.id;
  saveProgress();
  render();
}

function moveStudy(delta) {
  if (state.study.excludeAnswered && state.study.checked) {
    const updatedPool = buildStudyPool(state.study.filter, state.study.category, true);
    state.study.pool = state.study.shuffled ? shuffle(updatedPool) : updatedPool;
    const len = state.study.pool.length;
    if (len === 0) {
      state.study.index = 0;
      state.study.selected = new Set();
      state.study.checked = false;
      render();
      return;
    }
    const nextIdx = delta > 0
      ? Math.min(state.study.index, len - 1)
      : Math.max(0, state.study.index - 1);
    state.study.index = nextIdx;
    state.study.selected = new Set();
    state.study.checked = false;
    const q = state.study.pool[nextIdx];
    if (q) {
      state.progress.lastQuestionId = q.id;
      saveProgress();
    }
    render();
    return;
  }

  const next = state.study.index + delta;
  if (next < 0 || next >= state.study.pool.length) return;
  state.study.index = next;
  state.study.selected = new Set();
  state.study.checked = false;
  const q = state.study.pool[next];
  if (q) {
    state.progress.lastQuestionId = q.id;
    saveProgress();
  }
  render();
}

function shuffle(arr) {
  const copy = [...arr];
  for (let i = copy.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [copy[i], copy[j]] = [copy[j], copy[i]];
  }
  return copy;
}

function startExam() {
  if (state.exam.timerId) clearInterval(state.exam.timerId);
  const p3 = shuffle(state.questions.filter(q => (q.points || 1) === 3)).slice(0, 7);
  const p2 = shuffle(state.questions.filter(q => (q.points || 1) === 2)).slice(0, 6);
  const p1 = shuffle(state.questions.filter(q => (q.points || 1) === 1)).slice(0, 7);
  const picked = [...p3, ...p2, ...p1];
  state.exam.slots = picked.map(q => ({
    question: q,
    points: q.points || 1,
    selected: new Set()
  }));
  state.exam.index = 0;
  state.exam.secondsLeft = 30 * 60;
  state.exam.active = true;
  state.exam.finished = false;
  state.exam.isArchive = false;
  state.exam.archiveDate = null;
  state.exam.archiveDurationSec = null;
  state.exam.filterMistakesOnly = false;

  state.exam.timerId = setInterval(() => {
    if (!state.exam.active || state.exam.finished) return;
    state.exam.secondsLeft -= 1;
    const timerEl = document.getElementById('examTimer');
    if (timerEl) {
      timerEl.textContent = formatTime(state.exam.secondsLeft);
      timerEl.classList.toggle('low', state.exam.secondsLeft <= 300);
    }
    if (state.exam.secondsLeft <= 0) {
      finishExam();
    }
  }, 1000);

  setView('exam');
}

function toggleExamOption(letter) {
  if (!state.exam.active || state.exam.finished) return;
  const slot = state.exam.slots[state.exam.index];
  if (!slot) return;
  if (slot.selected.has(letter)) slot.selected.delete(letter);
  else slot.selected.add(letter);
  render();
}

function moveExam(delta) {
  const next = state.exam.index + delta;
  if (next < 0 || next >= state.exam.slots.length) return;
  state.exam.index = next;
  render();
}

function finishExam() {
  if (state.exam.timerId) {
    clearInterval(state.exam.timerId);
    state.exam.timerId = null;
  }
  state.exam.finished = true;
  let score = 0;
  let correctQuestions = 0;
  for (const slot of state.exam.slots) {
    const evalRes = evaluateAnswer(slot.question, slot.selected);
    slot.isCorrect = evalRes.isCorrect;
    slot.isLegacyCorrect = evalRes.isLegacyCorrect;
    if (evalRes.isCorrect) {
      score += slot.points;
      correctQuestions += 1;
    }
  }
  const passed = score >= 34;
  state.progress.examHistory.unshift({
    id: Date.now(),
    date: new Date().toLocaleString('pl-PL'),
    score,
    maxScore: 40,
    correctQuestions,
    passed,
    durationSec: Math.max(0, 30 * 60 - state.exam.secondsLeft),
    slots: state.exam.slots.map(s => ({
      questionId: s.question.id,
      points: s.points,
      selected: Array.from(s.selected).sort(),
      isCorrect: Boolean(s.isCorrect),
      isLegacyCorrect: Boolean(s.isLegacyCorrect)
    }))
  });
  state.progress.examHistory = state.progress.examHistory.slice(0, 50);
  saveProgress();
  render();
}

function openHistoryExam(historyIndex) {
  const entry = state.progress.examHistory[historyIndex];
  if (!entry || !Array.isArray(entry.slots) || entry.slots.length === 0) return;
  if (state.exam.timerId) {
    clearInterval(state.exam.timerId);
    state.exam.timerId = null;
  }
  const reconstructed = entry.slots
    .map(item => {
      const q = state.byId.get(Number(item.questionId));
      if (!q) return null;
      const selSet = new Set(item.selected || []);
      const evalRes = evaluateAnswer(q, selSet);
      return {
        question: q,
        points: item.points,
        selected: selSet,
        isCorrect: item.isCorrect !== undefined ? Boolean(item.isCorrect) : evalRes.isCorrect,
        isLegacyCorrect: item.isLegacyCorrect !== undefined ? Boolean(item.isLegacyCorrect) : evalRes.isLegacyCorrect
      };
    })
    .filter(Boolean);

  state.exam.slots = reconstructed;
  state.exam.index = 0;
  state.exam.active = true;
  state.exam.finished = true;
  state.exam.isArchive = true;
  state.exam.archiveDate = entry.date || '';
  state.exam.archiveDurationSec = entry.durationSec ?? null;
  state.exam.filterMistakesOnly = false;
  setView('exam');
}

function renderHistoryListHtml(list, maxItems = null) {
  const items = maxItems ? list.slice(0, maxItems) : list;
  return items.map((h, idx) => {
    const hasSlots = Array.isArray(h.slots) && h.slots.length > 0;
    const totalQ = hasSlots ? h.slots.length : 20;
    const correctPart = typeof h.correctQuestions === 'number' ? ` • ${h.correctQuestions}/${totalQ} pyt.` : '';
    const durPart = typeof h.durationSec === 'number' ? ` • czas ${formatTime(h.durationSec)}` : '';
    return `
      <div class="history-item ${hasSlots ? 'clickable' : ''}" ${hasSlots ? `data-history-idx="${idx}" title="Kliknij, aby zobaczyć swoje odpowiedzi"` : ''}>
        <div class="history-meta">
          <span class="muted-text">${escapeHtml(h.date)}${escapeHtml(durPart)}</span>
        </div>
        <div class="history-right">
          <span>
            <strong>${h.score} / ${h.maxScore} pkt</strong>${escapeHtml(correctPart)} •
            <span class="${h.passed ? 'val-success' : 'val-danger'}" style="font-weight:700">${h.passed ? 'ZALICZONY' : 'NIEZALICZONY'}</span>
          </span>
          ${hasSlots
            ? `<span class="history-action">Podgląd →</span>`
            : `<span class="muted-text" style="font-size:12px">Brak zapisanych pytań</span>`}
        </div>
      </div>
    `;
  }).join('');
}

function formatTime(totalSec) {
  const s = Math.max(0, totalSec);
  const m = Math.floor(s / 60);
  const r = s % 60;
  return `${String(m).padStart(2, '0')}:${String(r).padStart(2, '0')}`;
}

function renderLegalBasisBadge(legalBasis, className = 'badge badge-primary') {
  if (!legalBasis) return '';
  if (state.isAdmin) {
    return `<button type="button" class="${className} law-link-btn" data-law-basis="${escapeHtml(legalBasis)}" title="Kliknij, aby otworzyć treść przepisu">📖 ${escapeHtml(legalBasis)}</button>`;
  }
  return `<span class="${className}">${escapeHtml(legalBasis)}</span>`;
}

function renderExplanationHtml(q, includeOptionText = false) {
  const correctSet = new Set(q.correctAnswers || []);
  const hasReasons = Boolean(q.reasonA || q.reasonB || q.reasonC);
  const items = ['A', 'B', 'C']
    .map(letter => {
      const reason = q['reason' + letter];
      if (!reason) return '';
      const isRight = correctSet.has(letter);
      const label = includeOptionText && q['option' + letter]
        ? `${letter} (${escapeHtml(q['option' + letter])})`
        : letter;
      return `
        <div class="reason-item ${isRight ? 'reason-correct' : 'reason-wrong'}">
          <strong>${label}:</strong> ${escapeHtml(reason)}
        </div>
      `;
    })
    .join('');

  return `
    <div class="explanation-box">
      <h4>Uzasadnienie prawne • ${state.isAdmin && q.legalBasis ? `<button type="button" class="law-inline-link" data-law-basis="${escapeHtml(q.legalBasis)}" data-question-id="${q.id}">📖 ${escapeHtml(q.legalBasis)}</button>` : escapeHtml(q.legalBasis || 'PoRD')}</h4>
      ${items}
      ${q.ruleComment ? `<div class="rule-comment"><strong>Komentarz przepisu:</strong> ${escapeHtml(q.ruleComment)}</div>` : ''}
      ${!hasReasons && q.explanation ? `<div class="muted-text" style="margin-top:8px; white-space:pre-line">${escapeHtml(q.explanation)}</div>` : ''}
    </div>
  `;
}

function render() {
  if (state.view === 'adminHub') renderAdminHub();
  else if (state.view === 'home') renderHome();
  else if (state.view === 'study') renderStudy();
  else if (state.view === 'exam') renderExam();
  else if (state.view === 'browse') renderBrowse();
  else if (state.view === 'favorites') renderFavorites();
  else if (state.view === 'videos') renderVideos();
  else if (state.view === 'admin') renderAdmin();
}

function renderCategoryGrid() {
  const container = document.getElementById('categoryListWrap');
  if (!container) return;
  const q = state.categoryFilter.trim().toLowerCase();
  const list = q
    ? state.categories.filter(c => c.name.toLowerCase().includes(q))
    : state.categories;

  if (list.length === 0) {
    container.innerHTML = `<div class="muted-text" style="padding:12px 0">Brak działów pasujących do „${escapeHtml(state.categoryFilter)}”.</div>`;
    return;
  }

  container.innerHTML = `
    <div class="category-list">
      ${list.map(cat => {
        const catQuestions = state.questions.filter(item => (item.category || 'Inne') === cat.name);
        const done = catQuestions.filter(item => state.progress.answered[item.id]).length;
        const pctCat = Math.round((done / cat.count) * 100);
        return `
          <div class="cat-item" data-cat="${escapeHtml(cat.name)}">
            <div class="cat-top">
              <span>${escapeHtml(cat.name)}</span>
              <span class="cat-count">${done} / ${cat.count}</span>
            </div>
            <div class="progress-bar progress-bar-sm">
              <div class="progress-fill" style="width:${pctCat}%"></div>
            </div>
          </div>
        `;
      }).join('')}
    </div>
  `;

  container.querySelectorAll('.cat-item').forEach(el => {
    el.addEventListener('click', () => startStudy('CATEGORY', el.dataset.cat, null, state.categoryOrder === 'random'));
  });
}

function renderHome() {
  const st = getStats();
  const pct = st.total ? Math.round((st.answeredCount / st.total) * 100) : 0;
  const favCount = (state.progress.favorites || []).length;

  mainEl.innerHTML = `
    <div class="home-hero-grid">
      <div class="card home-progress-card">
        <div class="home-card-header">
          <h2>Twój postęp nauki</h2>
          <span class="badge badge-primary">${st.answeredCount} / ${st.total} (${pct}%)</span>
        </div>
        <div class="progress-bar" style="margin: 12px 0">
          <div class="progress-fill" style="width:${pct}%"></div>
        </div>
        <div class="stat-row">
          <div class="stat-pill"><div class="val val-success">${st.correctCount}</div><div class="lbl">Poprawne</div></div>
          <div class="stat-pill"><div class="val val-danger">${st.mistakeCount}</div><div class="lbl">Błędne</div></div>
          <div class="stat-pill"><div class="val">${st.unseenCount}</div><div class="lbl">Pozostało</div></div>
        </div>
        <button class="btn btn-primary home-cta-btn" id="btnContinue">▶ Kontynuuj od pytania nr ${state.progress.lastQuestionId}</button>
      </div>

      <div class="card home-exam-card">
        <div>
          <div class="home-exam-title">🎓 Egzamin państwowy</div>
          <p class="muted-text" style="margin: 6px 0 0">
            <strong>20 pytań</strong> · <strong>30 minut</strong> · próg <strong>34 / 40 pkt</strong>. Pełna symulacja komisji oraz historia podejść.
          </p>
        </div>
        <button class="btn btn-success home-cta-btn" id="btnGoExam">Przejdź do egzaminu →</button>
      </div>
    </div>

    <div class="section-gap">
      <div class="section-label">Szybka powtórka</div>
      <div class="quick-grid">
        <button class="quick-card quick-mistakes" data-quick="MISTAKES">
          <div class="quick-card-top">
            <span class="quick-title val-danger">✕ Błędne</span>
            <span class="quick-count">${st.mistakeCount}</span>
          </div>
          <div class="quick-desc">Powtórz pomyłki</div>
        </button>
        <button class="quick-card" data-quick="FAVORITES">
          <div class="quick-card-top">
            <span class="quick-title val-warning">★ Ulubione</span>
            <span class="quick-count">${favCount}</span>
          </div>
          <div class="quick-desc">Zapisane gwiazdką</div>
        </button>
        <button class="quick-card" data-quick="RANDOM">
          <div class="quick-card-top">
            <span class="quick-title quick-primary">🔀 Losuj</span>
            <span class="quick-count">${st.total}</span>
          </div>
          <div class="quick-desc">Losowa kolejność</div>
        </button>
        <button class="quick-card" data-quick="WITH_IMAGES">
          <div class="quick-card-top">
            <span class="quick-title">🖼️ Z grafiką</span>
            <span class="quick-count">${st.withImageCount}</span>
          </div>
          <div class="quick-desc">Znaki i sytuacje</div>
        </button>
      </div>
    </div>

    <div class="card section-gap">
      <div class="cat-header-row">
        <div class="cat-title-group">
          <h3 style="margin:0">Ćwicz według działu (${state.categories.length})</h3>
          <div class="segmented" role="group" aria-label="Kolejność pytań w dziale">
            <button type="button" class="seg-btn ${state.categoryOrder === 'sequential' ? 'active' : ''}" id="btnCatOrderSeq">Po kolei</button>
            <button type="button" class="seg-btn ${state.categoryOrder === 'random' ? 'active' : ''}" id="btnCatOrderRnd">🔀 Losowo</button>
          </div>
        </div>
        <input type="text" id="catFilterInput" value="${escapeHtml(state.categoryFilter)}" placeholder="Filtruj działy..." style="min-width:200px" />
      </div>
      <div id="categoryListWrap"></div>
    </div>
  `;

  renderCategoryGrid();

  document.getElementById('catFilterInput').addEventListener('input', e => {
    state.categoryFilter = e.target.value;
    renderCategoryGrid();
  });

  document.getElementById('btnCatOrderSeq').addEventListener('click', () => {
    state.categoryOrder = 'sequential';
    renderHome();
  });
  document.getElementById('btnCatOrderRnd').addEventListener('click', () => {
    state.categoryOrder = 'random';
    renderHome();
  });

  document.getElementById('btnContinue').addEventListener('click', () => {
    startStudy('ALL', null, state.progress.lastQuestionId);
  });

  document.getElementById('btnGoExam').addEventListener('click', () => {
    setView('exam');
  });

  mainEl.querySelectorAll('.quick-card').forEach(el => {
    el.addEventListener('click', () => {
      const mode = el.dataset.quick;
      if (mode === 'RANDOM') startRandomStudy('ALL', 'ALL');
      else startStudy(mode);
    });
  });
}

function renderStudy() {
  const pool = state.study.pool;
  if (pool.length === 0) {
    const isUnseenEmpty = state.study.excludeAnswered;
    mainEl.innerHTML = `
      <div class="card" style="text-align:center; padding:48px 24px">
        <h3>${isUnseenEmpty ? '✓ Wszystkie pytania w tej puli rozwiązane!' : 'Brak pytań spełniających wybrany filtr'}</h3>
        <p class="muted-text" style="margin-bottom:18px">
          ${isUnseenEmpty
            ? 'Odpowiedziałeś już na wszystkie pytania z wybranego zakresu. Możesz zresetować postęp lub pokazać też rozwiązane pytania.'
            : 'Wszystkie pytania w tej kategorii zostały już opanowane lub filtr jest pusty.'}
        </p>
        <div style="display:flex; justify-content:center; gap:10px; flex-wrap:wrap">
          ${isUnseenEmpty ? `<button class="btn btn-primary" id="btnEmptyReset">↺ Resetuj postęp i zacznij od nowa</button>` : ''}
          ${isUnseenEmpty ? `<button class="btn btn-secondary" id="btnEmptyShowAll">Pokaż też rozwiązane</button>` : ''}
          <button class="btn ${isUnseenEmpty ? 'btn-secondary' : 'btn-primary'}" id="btnBackHome">Wróć do menu głównego</button>
        </div>
      </div>
    `;
    const btnEmptyReset = document.getElementById('btnEmptyReset');
    if (btnEmptyReset) btnEmptyReset.addEventListener('click', resetStudyProgress);
    const btnEmptyShowAll = document.getElementById('btnEmptyShowAll');
    if (btnEmptyShowAll) btnEmptyShowAll.addEventListener('click', toggleStudyExcludeAnswered);
    document.getElementById('btnBackHome').addEventListener('click', () => setView('home'));
    return;
  }

  const q = pool[state.study.index];
  const correctSet = new Set(q.correctAnswers || []);
  const evalRes = state.study.checked ? evaluateAnswer(q, state.study.selected) : null;
  const sessionPct = Math.round(((state.study.index + 1) / pool.length) * 100);
  const filterLabel = state.study.filter === 'CATEGORY'
    ? state.study.category
    : ({ ALL: 'Wszystkie pytania', UNSEEN: 'Nierozwiązane', MISTAKES: 'Błędne do poprawy', WITH_IMAGES: 'Z ilustracją / znakiem', FAVORITES: 'Ulubione' }[state.study.filter] || 'Nauka');
  const favActive = isFavorite(q.id);
  const isAlreadyAnswered = Boolean(state.progress.answered[q.id]);

  mainEl.innerHTML = `
    <div class="study-toolbar">
      <div class="toolbar-group">
        ${state.study.filter !== 'ALL' ? `<span class="badge badge-primary">${escapeHtml(filterLabel)}</span>` : ''}
        <span class="badge">Pyt. ${state.study.index + 1} / ${pool.length}</span>
        <span class="badge">Nr ${q.id}${isAlreadyAnswered ? ' ✓' : ''}</span>
        <button class="fav-btn ${favActive ? 'active' : ''}" id="btnStudyFav" title="Dodaj lub usuń z ulubionych">${favActive ? '★ Ulubione' : '☆ Zapisz'}</button>
      </div>
      <div class="toolbar-group toolbar-group-actions">
        <button type="button" class="unseen-toggle-btn ${state.study.excludeAnswered ? 'active' : ''}" id="btnStudyToggleUnseen" title="Wyklucz pytania, na które już odpowiedziałeś">
          <span class="unseen-toggle-dot"></span>
          <span>Tylko nierozwiązane</span>
          <span class="unseen-toggle-state">${state.study.excludeAnswered ? 'WŁ' : 'WYŁ'}</span>
        </button>
        <form class="jump-form" id="jumpForm">
          <input type="number" id="jumpInput" min="1" max="${state.questions.length}" placeholder="Nr (1–${state.questions.length})" style="width:110px" />
          <button type="submit" class="btn btn-secondary btn-sm"># Skocz</button>
        </form>
        <button class="btn btn-primary btn-sm" id="btnStudyRandom" title="Wylosuj inne pytanie z bieżącej puli (R)">🔀 Losuj</button>
        <button class="btn btn-danger-outline btn-sm" id="btnStudyReset" title="Zresetuj postęp nauki w bieżącej puli">↺ Reset</button>
      </div>
    </div>

    ${state.study.resetConfirmOpen ? `
      <div class="reset-confirm-bar" id="studyResetConfirm">
        <span>Zresetować zapisane odpowiedzi ${state.study.filter === 'CATEGORY' && state.study.category ? `w dziale „${escapeHtml(state.study.category)}”` : 'w nauce'} i wrócić do pytania 1?</span>
        <div class="reset-confirm-actions">
          <button type="button" class="btn btn-secondary btn-sm" id="btnCancelStudyReset">Anuluj</button>
          <button type="button" class="btn btn-danger btn-sm" id="btnConfirmStudyReset">Tak, resetuj</button>
        </div>
      </div>
    ` : ''}

    <div class="progress-bar progress-bar-sm session-progress">
      <div class="progress-fill" style="width:${sessionPct}%"></div>
    </div>

    <div class="card">
      <div class="question-layout ${q.imageFile ? 'with-image' : ''}">
        ${q.imageFile ? `
          <div class="question-image-box" id="studyImgBox">
            <img src="/images/${escapeHtml(q.imageFile)}" alt="Ilustracja do pytania ${q.id}" />
            <div class="image-hint">🔍 Kliknij, aby powiększyć ilustrację</div>
          </div>
        ` : ''}
        <div>
          <div class="question-meta">
            <span class="badge">Dział: ${escapeHtml(q.category)}</span>
            ${state.study.checked && q.legalBasis ? renderLegalBasisBadge(q.legalBasis) : ''}
            <span class="badge badge-warning question-points-badge" title="Wartość punktowa pytania na egzaminie">Wartość: ${q.points || 1} pkt</span>
          </div>
          <div class="question-text">${escapeHtml(q.question)}</div>
          <div class="shortcuts-hint">
            <span>Zaznacz wszystkie poprawne odpowiedzi</span>
            <span class="kbd-hints">
              <span>•</span>
              <span><kbd>A</kbd> <kbd>B</kbd> <kbd>C</kbd> wybór</span>
              <span><kbd>Enter</kbd> sprawdź / dalej</span>
              <span><kbd>←</kbd> <kbd>→</kbd> nawigacja</span>
              <span><kbd>R</kbd> losuj</span>
            </span>
          </div>

          ${state.study.checked ? `
            <div class="result-banner ${evalRes.status === 'legacy-correct' ? 'is-legacy-correct' : (evalRes.isCorrect ? 'is-correct' : 'is-wrong')}">
              <span>${evalRes.status === 'legacy-correct'
                ? '⚠ Odpowiedź uznana za poprawną, ALE...'
                : (evalRes.isCorrect ? '✓ Odpowiedź w pełni prawidłowa!' : '✕ Odpowiedź błędna lub niepełna — sprawdź wyjaśnienie poniżej')}</span>
              <span>${evalRes.status === 'legacy-correct' ? 'Klucz historyczny' : 'Poprawne'}: ${Array.from(correctSet).sort().join(', ')}</span>
            </div>
            ${evalRes.isLegacyCorrect ? `
              <div class="legacy-alert-box">
                <div class="legacy-alert-title">⚠ Odpowiedź poprawna, ALE — powód oznaczenia:</div>
                <div>${escapeHtml(q.legacyQuestion.reason)}</div>
              </div>
            ` : ''}
          ` : ''}

          <div class="options-list">
            ${['A', 'B', 'C'].map(letter => {
              const text = q['option' + letter];
              if (!text) return '';
              const isSel = state.study.selected.has(letter);
              const isRight = correctSet.has(letter);
              let cls = isSel ? 'selected' : '';
              let checkIcon = isSel ? '✓' : '';
              let statusText = '';
              if (state.study.checked) {
                if (isRight && isSel) {
                  cls = 'state-correct-selected';
                  checkIcon = '✓';
                  statusText = '✓ PRAWIDŁOWA (zaznaczona poprawnie)';
                } else if (isRight && !isSel) {
                  cls = 'state-correct-missed';
                  checkIcon = '!';
                  statusText = '! PRAWIDŁOWA (pominięta)';
                } else if (!isRight && isSel && evalRes.isLegacyCorrect) {
                  cls = 'state-legacy-selected';
                  checkIcon = '⚠';
                  statusText = '⚠ UZNANA ZA POPRAWNĄ, ALE (stary klucz bez aktualnych wariantów)';
                } else if (!isRight && isSel) {
                  cls = 'state-wrong-selected';
                  checkIcon = '✕';
                  statusText = '✕ NIEPRAWIDŁOWA (błędnie zaznaczona)';
                } else {
                  cls = 'state-wrong-rejected';
                  checkIcon = '';
                  statusText = 'Nieprawidłowa (słusznie odrzucona)';
                }
              }
              return `
                <button class="option-btn ${cls}" data-opt="${letter}" ${state.study.checked ? 'disabled' : ''}>
                  <span class="option-check" aria-hidden="true">${checkIcon}</span>
                  <span class="option-letter">${letter}</span>
                  <div class="option-body">
                    <div>${escapeHtml(text)}</div>
                    ${statusText ? `<div class="option-status">${statusText}</div>` : ''}
                  </div>
                </button>
              `;
            }).join('')}
          </div>

          <div class="action-bar">
            <button class="btn btn-secondary" id="btnPrev" ${state.study.index === 0 ? 'disabled' : ''}>← Poprzednie</button>
            ${!state.study.checked
              ? `<button class="btn btn-primary" id="btnCheck" ${state.study.selected.size === 0 ? 'disabled' : ''}>Sprawdź odpowiedź (${state.study.selected.size})</button>`
              : `<button class="btn btn-success" id="btnNext" ${state.study.index >= pool.length - 1 ? 'disabled' : ''}>Następne pytanie →</button>`
            }
          </div>

          ${state.study.checked ? renderExplanationHtml(q, false) : ''}
        </div>
      </div>
    </div>
  `;

  document.getElementById('btnStudyFav').addEventListener('click', e => {
    const nowFav = toggleFavorite(q.id);
    e.currentTarget.classList.toggle('active', nowFav);
    e.currentTarget.textContent = nowFav ? '★ Ulubione' : '☆ Zapisz';
  });
  document.getElementById('btnStudyRandom').addEventListener('click', pickRandomInStudy);
  document.getElementById('btnStudyToggleUnseen').addEventListener('click', toggleStudyExcludeAnswered);
  document.getElementById('btnStudyReset').addEventListener('click', () => {
    state.study.resetConfirmOpen = !state.study.resetConfirmOpen;
    render();
  });
  const btnCancelStudyReset = document.getElementById('btnCancelStudyReset');
  if (btnCancelStudyReset) {
    btnCancelStudyReset.addEventListener('click', () => {
      state.study.resetConfirmOpen = false;
      render();
    });
  }
  const btnConfirmStudyReset = document.getElementById('btnConfirmStudyReset');
  if (btnConfirmStudyReset) {
    btnConfirmStudyReset.addEventListener('click', resetStudyProgress);
  }
  if (q.imageFile) {
    document.getElementById('studyImgBox').addEventListener('click', () => openImageModal(q.imageFile, q.id));
  }
  mainEl.querySelectorAll('.option-btn').forEach(btn => {
    btn.addEventListener('click', () => toggleStudyOption(btn.dataset.opt));
  });
  document.getElementById('btnPrev').addEventListener('click', () => moveStudy(-1));
  const btnCheck = document.getElementById('btnCheck');
  if (btnCheck) btnCheck.addEventListener('click', checkStudyAnswer);
  const btnNext = document.getElementById('btnNext');
  if (btnNext) btnNext.addEventListener('click', () => moveStudy(1));

  document.getElementById('jumpForm').addEventListener('submit', e => {
    e.preventDefault();
    const val = parseInt(document.getElementById('jumpInput').value, 10);
    if (!Number.isNaN(val)) {
      const idxInPool = state.study.pool.findIndex(item => item.id === val);
      if (idxInPool >= 0) {
        state.study.index = idxInPool;
        state.study.selected = new Set();
        state.study.checked = false;
        render();
      } else if (state.byId.has(val)) {
        startStudy('ALL', null, val);
      }
    }
  });
}

function renderExam() {
  if (!state.exam.active) {
    mainEl.innerHTML = `
      <div class="card" style="max-width:860px; margin:16px auto; text-align:center; padding:34px 28px">
        <h2>Symulacja Egzaminu Państwowego (Kat. B)</h2>
        <p class="muted-text" style="margin: 12px 0 22px">
          Egzamin składa się z <strong>20 losowych pytań</strong> wielokrotnego wyboru:<br>
          7 pytań za 3 pkt • 6 pytań za 2 pkt • 7 pytań za 1 pkt (łącznie 40 pkt).<br>
          Czas trwania: <strong>30 minut</strong>. Próg zaliczenia: <strong>34 / 40 pkt</strong>.
        </p>
        <button class="btn btn-success" id="btnLaunchExam">Rozpocznij egzamin</button>
      </div>

      <div class="card" style="max-width:860px; margin:18px auto">
        <h3 style="margin-bottom:6px">Historia testów (${state.progress.examHistory.length})</h3>
        <p class="muted-text" style="margin:0 0 14px">
          Kliknij zapisane podejście, aby otworzyć pełny arkusz pytań i sprawdzić, jakich odpowiedzi udzieliłeś.
        </p>
        ${state.progress.examHistory.length === 0
          ? `<div class="muted-text" style="padding:14px 0">Nie masz jeszcze zapisanych egzaminów. Po ukończeniu testu tutaj pojawi się jego pełny arkusz z Twoimi odpowiedziami.</div>`
          : `<div class="history-list history-list-full">${renderHistoryListHtml(state.progress.examHistory)}</div>`
        }
      </div>
    `;
    document.getElementById('btnLaunchExam').addEventListener('click', startExam);
    mainEl.querySelectorAll('.history-item[data-history-idx]').forEach(el => {
      el.addEventListener('click', () => openHistoryExam(Number(el.dataset.historyIdx)));
    });
    return;
  }

  if (state.exam.finished) {
    const totalSlots = state.exam.slots.length;
    const score = state.exam.slots.reduce((acc, s) => acc + (s.isCorrect ? s.points : 0), 0);
    const passed = score >= 34;
    const correctCnt = state.exam.slots.filter(s => s.isCorrect).length;
    const shownSlots = state.exam.filterMistakesOnly
      ? state.exam.slots.map((s, idx) => ({ s, idx })).filter(x => !x.s.isCorrect)
      : state.exam.slots.map((s, idx) => ({ s, idx }));

    mainEl.innerHTML = `
      <div class="card" style="margin-bottom:20px; text-align:center">
        ${state.exam.isArchive ? `
          <div style="margin-bottom:10px">
            <span class="badge badge-primary">
              📜 TEST HISTORYCZNY • ${escapeHtml(state.exam.archiveDate || '')}${typeof state.exam.archiveDurationSec === 'number' ? ` • czas ${formatTime(state.exam.archiveDurationSec)}` : ''}
            </span>
          </div>
        ` : ''}
        <div class="badge ${passed ? 'badge-success' : 'badge-danger'}" style="font-size:15px; padding:8px 20px; margin-bottom:12px">
          ${passed ? '✓ EGZAMIN ZALICZONY' : '✕ EGZAMIN NIEZALICZONY'}
        </div>
        <h2>Wynik: ${score} / 40 pkt (próg: 34 pkt)</h2>
        <p class="muted-text" style="margin: 4px 0 18px">Poprawne odpowiedzi: <strong>${correctCnt} z ${totalSlots}</strong> pytań</p>
        <div class="toolbar-group" style="justify-content:center">
          ${state.exam.isArchive ? `<button class="btn btn-primary" id="btnBackToHistory">← Wróć do historii testów</button>` : ''}
          <button class="btn btn-success" id="btnExamAgain">Nowy egzamin</button>
          <button class="btn btn-secondary" id="btnToggleMistakes">${state.exam.filterMistakesOnly ? `Pokaż wszystkie (${totalSlots})` : `Pokaż tylko błędne (${totalSlots - correctCnt})`}</button>
          <button class="btn btn-secondary" id="btnExamHome">Menu główne</button>
        </div>
      </div>

      <h3 style="margin-bottom:14px">Szczegółowy arkusz odpowiedzi z wyjaśnieniami:</h3>
      ${shownSlots.map(({ s, idx }) => {
        const q = s.question;
        const userAns = Array.from(s.selected).sort().join(', ') || 'Brak';
        const keyAns = (q.correctAnswers || []).slice().sort().join(', ');
        return `
          <div class="card exam-result-card ${s.isLegacyCorrect ? 'is-legacy-correct' : (s.isCorrect ? 'is-correct' : 'is-wrong')}">
            <div style="display:flex; justify-content:space-between; gap:10px; flex-wrap:wrap; margin-bottom:10px">
              <span class="badge ${s.isLegacyCorrect ? 'badge-warning' : (s.isCorrect ? 'badge-success' : 'badge-danger')}">
                Pytanie ${idx + 1} z ${totalSlots} • ${s.points} pkt • ${s.isLegacyCorrect ? 'POPRAWNA, ALE...' : (s.isCorrect ? 'POPRAWNE' : 'BŁĘDNE')}
              </span>
              <span class="badge">Nr ${q.id} • ${escapeHtml(q.legalBasis || '')}</span>
            </div>
            <div class="exam-result-layout ${q.imageFile ? 'with-image' : ''}">
              ${q.imageFile ? `
                <div class="exam-result-image-box" data-img="${escapeHtml(q.imageFile)}" data-qid="${q.id}">
                  <img src="/images/${escapeHtml(q.imageFile)}" alt="Ilustracja do pytania ${q.id}" />
                  <div class="image-hint">🔍 Powiększ ilustrację</div>
                </div>
              ` : ''}
              <div>
                <div class="question-text" style="font-size:calc(17px * var(--font-scale)); margin:6px 0 10px">${escapeHtml(q.question)}</div>
                <div style="margin-bottom:10px">
                  Twoja odpowiedź: <strong>${escapeHtml(userAns)}</strong> &nbsp;|&nbsp;
                  ${q.legacyQuestion
                    ? `Klucz historyczny: <strong class="val-warning">${escapeHtml(keyAns)}</strong>`
                    : `Klucz prawidłowy: <strong class="val-success">${escapeHtml(keyAns)}</strong>`}
                </div>
                ${s.isLegacyCorrect ? `
                  <div class="legacy-alert-box">
                    <div class="legacy-alert-title">⚠ Odpowiedź uznana za poprawną, ALE — powód oznaczenia:</div>
                    <div>${escapeHtml(q.legacyQuestion.reason)}</div>
                  </div>
                ` : ''}
                ${renderExplanationHtml(q, true)}
              </div>
            </div>
          </div>
        `;
      }).join('')}
    `;

    const btnBackToHistory = document.getElementById('btnBackToHistory');
    if (btnBackToHistory) {
      btnBackToHistory.addEventListener('click', () => {
        state.exam.active = false;
        state.exam.finished = false;
        state.exam.isArchive = false;
        render();
      });
    }
    document.getElementById('btnExamAgain').addEventListener('click', startExam);
    document.getElementById('btnExamHome').addEventListener('click', () => setView('home'));
    document.getElementById('btnToggleMistakes').addEventListener('click', () => {
      state.exam.filterMistakesOnly = !state.exam.filterMistakesOnly;
      render();
    });
    mainEl.querySelectorAll('.exam-result-image-box').forEach(box => {
      box.addEventListener('click', () => openImageModal(box.dataset.img, box.dataset.qid));
    });
    return;
  }

  const slot = state.exam.slots[state.exam.index];
  const q = slot.question;
  const answeredTotal = state.exam.slots.filter(s => s.selected.size > 0).length;

  mainEl.innerHTML = `
    <div class="study-toolbar">
      <div class="toolbar-group">
        <span class="badge badge-primary">EGZAMIN PAŃSTWOWY (KAT. B)</span>
        <span class="badge">Pytanie ${state.exam.index + 1} / 20</span>
        <span class="badge badge-warning">Wartość: ${slot.points} pkt</span>
        <span class="badge">Udzielono odp.: ${answeredTotal} / 20</span>
      </div>
      <div class="toolbar-group">
        <div id="examTimer" class="timer-pill ${state.exam.secondsLeft <= 300 ? 'low' : ''}">${formatTime(state.exam.secondsLeft)}</div>
        <button class="btn btn-danger btn-sm" id="btnFinishExam">Zakończ i oceń test</button>
      </div>
    </div>

    <div class="exam-palette">
      ${state.exam.slots.map((s, i) => `
        <button class="palette-slot ${i === state.exam.index ? 'current' : ''} ${s.selected.size > 0 ? 'answered' : ''}" data-slot="${i}">
          <strong>${i + 1}</strong><br><span class="muted-text" style="font-size:11px">${s.points} pkt</span>
        </button>
      `).join('')}
    </div>

    <div class="card">
      <div class="question-layout ${q.imageFile ? 'with-image' : ''}">
        ${q.imageFile ? `
          <div class="question-image-box" id="examImgBox">
            <img src="/images/${escapeHtml(q.imageFile)}" alt="Ilustracja do pytania ${q.id}" />
            <div class="image-hint">🔍 Kliknij, aby powiększyć ilustrację</div>
          </div>
        ` : ''}
        <div>
          <div class="question-text">${escapeHtml(q.question)}</div>
          <div class="shortcuts-hint">
            <span>Zaznacz wszystkie poprawne odpowiedzi</span>
            <span>•</span>
            <span><kbd>A</kbd> <kbd>B</kbd> <kbd>C</kbd> wybór</span>
            <span><kbd>←</kbd> <kbd>→</kbd> zmiana pytania</span>
          </div>
          <div class="options-list">
            ${['A', 'B', 'C'].map(letter => {
              const text = q['option' + letter];
              if (!text) return '';
              const isSel = slot.selected.has(letter);
              return `
                <button class="option-btn ${isSel ? 'selected' : ''}" data-opt="${letter}">
                  <span class="option-check" aria-hidden="true">${isSel ? '✓' : ''}</span>
                  <span class="option-letter">${letter}</span>
                  <div class="option-body">${escapeHtml(text)}</div>
                </button>
              `;
            }).join('')}
          </div>
          <div class="action-bar">
            <button class="btn btn-secondary" id="btnExamPrev" ${state.exam.index === 0 ? 'disabled' : ''}>← Poprzednie</button>
            <button class="btn btn-primary" id="btnExamNext" ${state.exam.index === 19 ? 'disabled' : ''}>Następne →</button>
          </div>
        </div>
      </div>
    </div>
  `;

  if (q.imageFile) {
    document.getElementById('examImgBox').addEventListener('click', () => openImageModal(q.imageFile, q.id));
  }
  mainEl.querySelectorAll('.palette-slot').forEach(btn => {
    btn.addEventListener('click', () => {
      state.exam.index = parseInt(btn.dataset.slot, 10);
      render();
    });
  });
  mainEl.querySelectorAll('.option-btn').forEach(btn => {
    btn.addEventListener('click', () => toggleExamOption(btn.dataset.opt));
  });
  document.getElementById('btnExamPrev').addEventListener('click', () => moveExam(-1));
  document.getElementById('btnExamNext').addEventListener('click', () => moveExam(1));
  document.getElementById('btnFinishExam').addEventListener('click', async () => {
    const ok = await showConfirmModal({
      title: 'Zakończyć egzamin?',
      message: 'Czy na pewno chcesz zakończyć egzamin i wyświetlić wynik?',
      confirmText: 'Zakończ i oceń',
      cancelText: 'Wróć do testu',
      confirmClass: 'btn-danger'
    });
    if (ok) {
      finishExam();
    }
  });
}

function getBrowseFilteredQuestions() {
  const qLower = state.browse.query.trim().toLowerCase();
  const favSet = new Set(state.progress.favorites || []);
  return state.questions.filter(q => {
    if (state.browse.category !== 'ALL' && (q.category || 'Inne') !== state.browse.category) return false;
    if (state.browse.filter === 'FAVORITES' && !favSet.has(q.id)) return false;
    if (state.browse.filter === 'MISTAKES' && !(state.progress.answered[q.id] && !state.progress.answered[q.id].correct)) return false;
    if (state.browse.filter === 'WITH_IMAGES' && !q.imageFile) return false;
    if (!qLower) return true;
    return String(q.id) === qLower ||
      (q.question || '').toLowerCase().includes(qLower) ||
      (q.legalBasis || '').toLowerCase().includes(qLower) ||
      (q.optionA || '').toLowerCase().includes(qLower) ||
      (q.optionB || '').toLowerCase().includes(qLower) ||
      (q.optionC || '').toLowerCase().includes(qLower);
  });
}

function updateBrowseResults() {
  const wrap = document.getElementById('browseResultsWrap');
  const countEl = document.getElementById('browseCount');
  const studyBtn = document.getElementById('btnStudyFiltered');
  if (!wrap) return;

  const filtered = getBrowseFilteredQuestions();

  if (countEl) countEl.textContent = `(${filtered.length})`;
  if (studyBtn) {
    studyBtn.textContent = `Ucz się (${filtered.length})`;
    studyBtn.disabled = filtered.length === 0;
  }
  const shown = filtered.slice(0, state.browse.limit);

  if (shown.length === 0) {
    wrap.innerHTML = `<div class="muted-text" style="padding:20px 0; text-align:center">Brak pytań pasujących do podanych kryteriów.</div>`;
    return;
  }

  wrap.innerHTML = `
    <div id="browseResults">
      ${shown.map(q => {
        const st = state.progress.answered[q.id];
        return `
          <div class="browse-item" data-qid="${q.id}">
            <div>
              <div class="toolbar-group">
                <span class="badge">Nr ${q.id}</span>
                <span class="badge">${escapeHtml(q.category)}</span>
                ${q.legalBasis ? renderLegalBasisBadge(q.legalBasis) : ''}
                ${q.imageFile ? `<span class="badge badge-warning">Grafika</span>` : ''}
                ${st ? `<span class="badge ${st.correct ? 'badge-success' : 'badge-danger'}">${st.correct ? 'Zaliczone' : 'Błędne'}</span>` : ''}
              </div>
              <div class="browse-q-text">${escapeHtml(q.question)}</div>
            </div>
            <div style="display:flex; gap:8px; align-items:center; flex-shrink:0;">
              <button class="fav-btn browse-fav-btn ${isFavorite(q.id) ? 'active' : ''}" data-fav-qid="${q.id}" title="Ulubione">${isFavorite(q.id) ? '★' : '☆'}</button>
              <button class="btn btn-primary btn-sm">Otwórz</button>
            </div>
          </div>
        `;
      }).join('')}
    </div>
    ${filtered.length > shown.length ? `
      <div style="text-align:center; margin-top:16px">
        <button class="btn btn-secondary" id="btnLoadMore">Pokaż więcej (${filtered.length - shown.length} pozostałych)</button>
      </div>
    ` : ''}
  `;

  const moreBtn = document.getElementById('btnLoadMore');
  if (moreBtn) {
    moreBtn.addEventListener('click', () => {
      state.browse.limit += 80;
      updateBrowseResults();
    });
  }

  wrap.querySelectorAll('.browse-fav-btn').forEach(btn => {
    btn.addEventListener('click', e => {
      e.stopPropagation();
      const qid = parseInt(btn.dataset.favQid, 10);
      const nowFav = toggleFavorite(qid);
      btn.classList.toggle('active', nowFav);
      btn.textContent = nowFav ? '★' : '☆';
      if (state.browse.filter === 'FAVORITES') {
        updateBrowseResults();
      }
    });
  });

  wrap.querySelectorAll('.browse-item').forEach(el => {
    el.addEventListener('click', () => {
      const qid = parseInt(el.dataset.qid, 10);
      const pool = getBrowseFilteredQuestions();
      state.study.filter = state.browse.filter === 'FAVORITES' ? 'FAVORITES' : (state.browse.category !== 'ALL' ? 'CATEGORY' : 'ALL');
      state.study.category = state.browse.category !== 'ALL' ? state.browse.category : null;
      state.study.pool = pool;
      const idx = pool.findIndex(item => item.id === qid);
      state.study.index = idx >= 0 ? idx : 0;
      state.study.selected = new Set();
      state.study.checked = false;
      setView('study');
    });
  });
}

function renderBrowse() {
  const pills = [
    { id: 'ALL', label: 'Wszystkie' },
    { id: 'FAVORITES', label: '★ Ulubione' },
    { id: 'MISTAKES', label: '✕ Błędne' },
    { id: 'WITH_IMAGES', label: '🖼️ Z grafiką' }
  ];

  mainEl.innerHTML = `
    <div class="card">
      <div class="browse-header-row">
        <h2 style="margin:0">Baza pytań i wyszukiwarka <span id="browseCount" class="muted-text" style="font-weight:600"></span></h2>
        <button class="btn btn-primary btn-sm" id="btnStudyFiltered">Ucz się</button>
      </div>
      <div class="browse-filters" style="margin-top:12px">
        <input type="text" id="browseSearch" value="${escapeHtml(state.browse.query)}" placeholder="Szukaj po numerze pytania, słowie lub art. PoRD..." style="flex:1; min-width:220px" />
        <select id="browseCat" style="max-width:340px">
          <option value="ALL">Wszystkie działy (${state.questions.length})</option>
          ${state.categories.map(c => `<option value="${escapeHtml(c.name)}" ${state.browse.category === c.name ? 'selected' : ''}>${escapeHtml(c.name)} (${c.count})</option>`).join('')}
        </select>
      </div>
      <div class="browse-pills" role="group" aria-label="Filtry bazy pytań">
        ${pills.map(p => `
          <button type="button" class="pill-btn ${state.browse.filter === p.id ? 'active' : ''}" data-browse-filter="${p.id}">${p.label}</button>
        `).join('')}
      </div>
      <div id="browseResultsWrap"></div>
    </div>
  `;

  updateBrowseResults();

  document.getElementById('btnStudyFiltered').addEventListener('click', () => {
    const pool = getBrowseFilteredQuestions();
    if (pool.length === 0) return;
    state.study.filter = state.browse.filter === 'FAVORITES' ? 'FAVORITES' : (state.browse.category !== 'ALL' ? 'CATEGORY' : state.browse.filter);
    state.study.category = state.browse.category !== 'ALL' ? state.browse.category : null;
    state.study.pool = pool;
    state.study.index = 0;
    state.study.selected = new Set();
    state.study.checked = false;
    setView('study');
  });

  const searchInput = document.getElementById('browseSearch');
  searchInput.addEventListener('input', e => {
    state.browse.query = e.target.value;
    state.browse.limit = 60;
    updateBrowseResults();
  });

  document.getElementById('browseCat').addEventListener('change', e => {
    state.browse.category = e.target.value;
    state.browse.limit = 60;
    updateBrowseResults();
  });

  mainEl.querySelectorAll('.pill-btn[data-browse-filter]').forEach(btn => {
    btn.addEventListener('click', () => {
      state.browse.filter = btn.dataset.browseFilter;
      state.browse.limit = 60;
      renderBrowse();
    });
  });
}

function renderFavorites() {
  state.browse.filter = 'FAVORITES';
  setView('browse');
}

async function renderAdmin() {
  if (!state.isAdmin) {
    setView('home');
    return;
  }
  mainEl.innerHTML = '<div class="loading-box">Ładowanie panelu administratora...</div>';

  try {
    const users = await window.apkaAuth.adminListUsers();
    const list = Array.isArray(users) ? users : [];
    const activeCount = list.filter(u => u.is_active).length;

    mainEl.innerHTML = `
      <div class="card">
        <div style="display:flex; flex-wrap:wrap; justify-content:space-between; align-items:center; gap:12px;">
          <div>
            <h2>Panel Admina</h2>
            <p class="muted-text" style="margin:4px 0 0;">Użytkowników: <strong>${list.length}</strong> • Aktywnych: <strong>${activeCount}</strong></p>
          </div>
          <div class="toolbar-group">
            <button class="btn btn-secondary btn-sm" id="btnAdminBack">← Wróć</button>
            <button class="btn btn-secondary btn-sm" id="btnAdminRefresh">Odśwież</button>
          </div>
        </div>

        <div class="admin-list">
          ${list.map(u => {
            const answeredObj = u.progress?.answered || {};
            const ansEntries = Object.values(answeredObj);
            const ansCount = ansEntries.length;
            const okCount = ansEntries.filter(v => v && v.correct).length;
            const acc = ansCount > 0 ? Math.round((okCount / ansCount) * 100) : 0;
            const exams = Array.isArray(u.progress?.examHistory) ? u.progress.examHistory : [];
            const passedExams = exams.filter(e => e && e.passed).length;
            const lastSeen = u.last_seen_at ? new Date(u.last_seen_at).toLocaleString('pl-PL') : 'nigdy';
            const expVal = u.expires_at ? String(u.expires_at).slice(0, 10) : '';

            return `
              <div class="admin-user-card" data-uid="${escapeHtml(u.id)}">
                <div class="admin-user-top">
                  <div>
                    <strong>${escapeHtml(u.login)}</strong>
                    <span class="muted-text" style="margin-left:8px;">${escapeHtml(u.email || '')}</span>
                  </div>
                  <div class="toolbar-group">
                    ${u.is_admin ? '<span class="badge badge-primary">Admin</span>' : ''}
                    ${u.mobile_only ? '<span class="badge badge-warning">Tylko telefon</span>' : ''}
                    <span class="badge ${u.is_active ? 'badge-success' : 'badge-danger'}">${u.is_active ? 'Aktywny' : 'Zablokowany'}</span>
                  </div>
                </div>
                <div class="admin-user-meta">
                  <span>Pytania: <strong>${ansCount}</strong> (skuteczność <strong>${acc}%</strong>)</span>
                  <span>Egzaminy: <strong>${passedExams}/${exams.length}</strong> zdanych</span>
                  <span>Ostatnio: <strong>${escapeHtml(lastSeen)}</strong></span>
                  ${u.bound_device_label ? `<span>Telefon: <strong>${escapeHtml(u.bound_device_label)}</strong></span>` : ''}
                </div>
                <div class="admin-user-controls">
                  <label style="display:inline-flex; align-items:center; gap:6px; cursor:pointer;">
                    <input type="checkbox" class="admin-active-cb" ${u.is_active ? 'checked' : ''} ${u.is_admin ? 'disabled' : ''} />
                    <span>Konto aktywne</span>
                  </label>
                  <label style="display:inline-flex; align-items:center; gap:6px;">
                    <span>Ważne do:</span>
                    <input type="date" class="admin-date-input" value="${escapeHtml(expVal)}" ${u.is_admin ? 'disabled' : ''} />
                  </label>
                  <button class="btn btn-primary btn-sm admin-save-btn" ${u.is_admin ? 'disabled' : ''}>Zapisz</button>
                  <span class="admin-save-msg muted-text" style="font-size:12px;"></span>
                </div>
              </div>
            `;
          }).join('')}
        </div>
      </div>
    `;

    document.getElementById('btnAdminBack').addEventListener('click', () => setView('home'));
    document.getElementById('btnAdminRefresh').addEventListener('click', renderAdmin);
    mainEl.querySelectorAll('.admin-user-card').forEach(card => {
      const uid = card.dataset.uid;
      const cb = card.querySelector('.admin-active-cb');
      const dateInput = card.querySelector('.admin-date-input');
      const saveBtn = card.querySelector('.admin-save-btn');
      const msgEl = card.querySelector('.admin-save-msg');
      if (!saveBtn) return;
      saveBtn.addEventListener('click', async () => {
        saveBtn.disabled = true;
        msgEl.textContent = 'Zapisywanie...';
        try {
          const expIso = dateInput.value ? `${dateInput.value}T23:59:59Z` : null;
          await window.apkaAuth.adminUpdateUser(uid, cb.checked, expIso);
          msgEl.textContent = 'Zapisano!';
          setTimeout(() => { if (state.view === 'admin') renderAdmin(); }, 500);
        } catch (err) {
          msgEl.textContent = err.message || 'Błąd zapisu';
          saveBtn.disabled = false;
        }
      });
    });
  } catch (err) {
    mainEl.innerHTML = `<div class="card"><h3>Panel Admina</h3><p>${escapeHtml(err.message)}</p></div>`;
  }
}

const ADMIN_VIDEOS = [
  { id: '01', driveId: '1htjVZGjNjsRgdju1FDakVzaIkdfhgPGO', title: '01. Podstawy', desc: 'Wprowadzenie do kursu i rola instruktora oraz egzaminatora', size: '325 MB' },
  { id: '02', driveId: '12NMs3F1qLqmISuBV2kuJDD0Ofi-86Nek', title: '02. Test', desc: 'Omówienie zasad części teoretycznej i rozwiązywania testów', size: '118 MB' },
  { id: '03', driveId: '1sEAXRSgaGR42mAwPyuPAJDDSGsmlkP0S', title: '03. Pokaz zajęć teoretycznych', desc: 'Wzór prowadzenia wykładu i prezentacji tematu', size: '337 MB' },
  { id: '04', driveId: '1rPDxO2-9sRqxOqC_6bjqxbZ00voh9UiE', title: '04. Ćwiczenia do pokazu', desc: 'Praktyczne ćwiczenia z metodyki nauczania', size: '281 MB' },
  { id: '05', driveId: '1PycdQ5WSImoDaW_gQf8zjYfGaoGlQz-q', title: '05. Podstawy do części trzeciej', desc: 'Przygotowanie do części praktycznej na placu i w ruchu', size: '105 MB' },
  { id: '06', driveId: '1uwW07CgcVkFX0loECOiyGHqEoR95UsL2', title: '06. Zadanie nr 1 na placu (Cz. 1)', desc: 'Przygotowanie do jazdy, sprawdzenie płynów i świateł', size: '961 MB' },
  { id: '07', driveId: '1NtcynDT4lEGz65IXf1l-6TkAVQCWE-55', title: '07. Zadanie nr 1 na placu (Cz. 2)', desc: 'Ustawienie fotela, lusterek, pasów i ruszanie', size: '840 MB' },
  { id: '08', driveId: '1X4idbTVOxvYQeZ_zlclm2_1fZGoTU1MH', title: '08. Zadanie nr 2 na placu', desc: 'Jazda pasem ruchu do przodu i do tyłu (łuk)', size: '1006 MB' },
  { id: '09', driveId: '1Nhx_z99nTkPfYLqnqT5G2p_kiTrNoGYv', title: '09. Zadanie nr 3 na placu', desc: 'Ruszanie z miejsca do przodu na wzniesieniu (górka)', size: '342 MB' },
  { id: '10', driveId: '1ofuFCC1S5Iyp6Ntz-IuAvnFZyTn2m9r9', title: '10. Egzamin na mieście', desc: 'Zadania w ruchu drogowym, ocena błędów i trasa', size: '1016 MB' },
  { id: '11', driveId: '1eWU1_E9AK12AoBLdcW808oynVhNvBWhR', title: '11. Ćwiczenia do egzaminu praktycznego', desc: 'Najczęstsze błędy i wskazówki egzaminacyjne', size: '296 MB' }
];

const ADMIN_DOCS = [
  { driveId: '1vc13I00VcUO4ArKzPjnIni-n-AsQWbb4', title: '1. Rozporządzenie ws. egzaminowania', desc: 'Rozporządzenie ws. egzaminowania osób ubiegających się o uprawnienia (Dz.U. 2023 poz. 2659)' },
  { driveId: '1STGA9PsdHFo2TBbIinwMweEvcLD2rHS4', title: '1b. Rozporządzenie ws. uzyskiwania uprawnień przez instruktorów', desc: 'Rozporządzenie ws. uzyskiwania uprawnień przez instruktorów i wykładowców (Dz.U. 2019 poz. 1200)' },
  { driveId: '1msCSRSI5gUZVcsiIrq1LDVD0yUb4HRas', title: '2. Tematy do pokazu przeprowadzenia zajęć', desc: 'Wykaz tematów na egzamin teoretyczny/pokaz (PDF)' },
  { driveId: '1VeUvVqZQu4mnwnxBDHbDr9LKf4GQ4eL1', title: '3. Zadanie egzaminacyjne na placu manewrowym', desc: 'Kryteria i opis zadań na placu (PDF)' },
  { driveId: '1byB0GJ7FPt4-1iEf5pAsgfVYlO4D9Vhm', title: '4. Zadanie egzaminacyjne w ruchu drogowym', desc: 'Kryteria oceny jazdy w ruchu miejskim (PDF)' },
  { driveId: '1sbm4wB_E7MpFg05hxwW9i5yTz3qLhA9W', title: '5. Metodyka nauczania', desc: 'Podstawy dydaktyki i metodyki nauczania (PDF)' },
  { driveId: '1uK59FuKyvZ0eg23WkqgwyssIK7x0uxxZ', title: '6. Cele kształcenia', desc: 'Cele kształcenia i taksonomia (PDF)' },
  { driveId: '1vdaq0nH4AvhNoLj0-7GtHRCkqaP20OPv', title: '7. Metody nauczania', desc: 'Klasyfikacja metod nauczania wg W. Okonia (PDF)' },
  { driveId: '1Kmmg2tJDZ1bA9VEDBY-NC3T021uw9iri', title: '8. Zasady kształcenia', desc: 'Zasady dydaktyczne i kształcenia (PDF)' },
  { driveId: '1gu2NZ9BBz1p2IqP9UpHDYPTleYy08JuH', title: '9. Środki dydaktyczne', desc: 'Klasyfikacja i funkcje środków dydaktycznych (PDF)' },
  { driveId: '1qO2GbNuOoapS-by6BSjdvVAA_szbW86U', title: '10. Psychologia', desc: 'Psychologia transportu, stres, osobowość, andragogika (PDF)' },
  { driveId: '1nl7cB2oR9B2dD-lei6gYdBJG947Yx0H7', title: '11. Szczególna ostrożność', desc: 'Zasady zachowania szczególnej ostrożności (PDF)' }
];

async function loadLawsData() {
  if (state.laws) return state.laws;
  try {
    const res = await fetch('/laws.json');
    if (res.ok) {
      state.laws = await res.json();
    }
  } catch {
    state.laws = null;
  }
  return state.laws;
}

function detectActKey(text) {
  const low = String(text || '').toLowerCase();
  if (low.includes('warunk') && low.includes('techniczn')) return 'WarunkiTechniczne';
  if (low.includes('wzorów dokumentów')) return 'WzoryDokumentow';
  if (low.includes('kodeks cywiln') || low.includes('kodeksu cywiln')) return 'KodeksCywilny';
  if (low.includes('ubezpiecz')) return 'Ubezpieczenia';
  if (low.includes('znaków') || low.includes('znaki') || low.includes('2310') || low.includes('2311')) return 'Znaki';
  if (low.includes('kierujących') || low.includes('uokp')) return 'UoKP';
  if (low.includes('egzamin') && (low.includes('rozp') || low.includes('§') || low.includes('załącznik'))) return 'Egzaminowanie';
  if (low.includes('szkolen') && (low.includes('rozp') || low.includes('§') || low.includes('załącznik'))) return 'Szkolenie';
  if (low.includes('pord') || low.includes('prawo o ruchu drogowym') || low.includes('prawa o ruchu drogowym')) return 'PoRD';
  if (low.includes('szczególn') && low.includes('ostrożno')) return 'SzczegolnaOstroznosc';
  if (low.includes('cele kształcenia') || low.includes('celów kształcenia') || low.includes('celach kształcenia') || low.includes('taksonomi')) return 'CeleKsztalcenia';
  if (low.includes('środk') && low.includes('dydaktyczn')) return 'SrodkiDydaktyczne';
  if (low.includes('zasady dydaktyczn') || low.includes('zasada ') || low.includes('zasadach kształcenia') || low.includes('zasady kształcenia')) return 'ZasadyKsztalcenia';
  if (low.includes('metody nauczania') || low.includes('metod nauczania') || low.includes('okonia') || low.includes('burza mózgów') || low.includes('pogadank')) return 'MetodyNauczania';
  if (low.includes('psycholog') || low.includes('temperament') || low.includes('andragog') || low.includes('stres') || low.includes('motywacj') || low.includes('spostrzegani') || low.includes('percepcj')) return 'Psychologia';
  if (low.includes('dydaktyk') || low.includes('metodyk') || low.includes('pedagog') || low.includes('pokaz') || low.includes('instruktaż')) return 'Metodyka';
  return null;
}

function parseLegalReferences(basis) {
  const fullText = String(basis || '').trim();
  const fallbackAct = detectActKey(fullText);
  const clauses = fullText.split(/\s+oraz\s+|;\s*/i).map(s => s.trim()).filter(Boolean);
  const refs = [];
  const seen = new Set();

  for (const clause of clauses) {
    const clauseAct = detectActKey(clause) || fallbackAct;
    const zalMatch = clause.match(/Załącznik(?:u|a|owi|iem)?\s+(?:nr\s+)?(\d+[a-z]*)/i);
    const tabMatch = clause.match(/Tabel(?:a|i|ę|ą)\s+(?:nr\s+)?(\d+[a-z]*)/i);
    const secRe = /(Art\.|§)\s*(\d+[a-z]*)/gi;
    const matches = [...clause.matchAll(secRe)];
    if (matches.length === 0) {
      const k = `${clauseAct || 'NONE'}:zal:${zalMatch ? zalMatch[1] : ''}:tab:${tabMatch ? tabMatch[1] : ''}`;
      if (!seen.has(k)) {
        seen.add(k);
        refs.push({
          actKey: clauseAct,
          secKey: null,
          ust: null,
          pkt: null,
          zalacznik: zalMatch ? zalMatch[1].toLowerCase() : null,
          tabela: tabMatch ? tabMatch[1].toLowerCase() : null,
          label: clause
        });
      }
      continue;
    }
    for (let i = 0; i < matches.length; i++) {
      const m = matches[i];
      const start = m.index;
      const end = i + 1 < matches.length ? matches[i + 1].index : clause.length;
      const sub = clause.slice(start, end).trim();
      const secKey = m[2].toLowerCase();
      const ustMatch = sub.match(/ust\.\s*(\d+[a-z]*)/i);
      const pktMatch = sub.match(/pkt\s*(\d+[a-z]*)/i);
      const key = `${clauseAct || 'NONE'}:${secKey}:${ustMatch ? ustMatch[1] : ''}:${pktMatch ? pktMatch[1] : ''}`;
      if (!seen.has(key)) {
        seen.add(key);
        refs.push({
          actKey: clauseAct,
          secKey,
          ust: ustMatch ? ustMatch[1] : null,
          pkt: pktMatch ? pktMatch[1] : null,
          label: sub
        });
      }
    }
  }

  return refs.length ? refs : [{ actKey: fallbackAct, secKey: null, ust: null, pkt: null, label: fullText }];
}

function buildSearchStems(legalBasis, q) {
  const stopWords = new Set([
    'podstawy', 'ogólnej', 'ogólne', 'zasady', 'transportu', 'oraz', 'ruchu', 'drogowym',
    'pojazdem', 'teoretycznego', 'praktycznego', 'komunikacja', 'komunikacji', 'kierujący',
    'kierującego', 'uczestnik', 'prawidłowa', 'odpowiedź', 'ponieważ', 'który', 'która',
    'które', 'przez', 'jego', 'jest', 'może', 'należy', 'jako', 'tego', 'przy', 'podczas'
  ]);
  const extract = (str, weight) =>
    String(str || '')
      .toLowerCase()
      .split(/[\s,.;:!?–\-()\/„”"']+/)
      .filter(w => w.length >= 4 && !stopWords.has(w))
      .map(w => ({ stem: w.slice(0, Math.min(w.length, 7)), weight }));

  const stems = [...extract(legalBasis, 2)];
  const lowBasis = String(legalBasis || '').toLowerCase();
  if (lowBasis.includes('spostrzegani')) stems.push({ stem: 'percepcj', weight: 2 });
  if (lowBasis.includes('pawłowa') || lowBasis.includes('temperament')) {
    stems.push({ stem: 'choleryk', weight: 2 }, { stem: 'temperament', weight: 2 });
  }
  if (q) {
    stems.push(...extract(q.question, 2));
    for (const letter of q.correctAnswers || []) {
      stems.push(...extract(q['option' + letter], 3));
      stems.push(...extract(q['reason' + letter], 2));
    }
  }
  return stems;
}

function renderLawRefBlock(container, ref, laws, legalBasis, q, isMulti) {
  if (!ref.actKey) {
    container.innerHTML = `<p class="muted-text">To pytanie odwołuje się do zagadnienia ogólnego („${escapeHtml(ref.label || legalBasis)}”), a nie do konkretnego artykułu aktu prawnego.</p>`;
    return;
  }

  const act = laws && laws[ref.actKey];
  if (!act) {
    container.innerHTML = `<p class="muted-text">Nie znaleziono automatycznego dopasowania dla „${escapeHtml(ref.label || legalBasis)}” w lokalnej bazie aktów prawnych.</p>`;
    return;
  }

  const secPage = act.sectionPages && ref.secKey ? act.sectionPages[ref.secKey] : null;
  const pageLabel = secPage && act.totalPages ? `strona ${secPage} z ${act.totalPages}` : null;
  const rawSection = ref.secKey && act.sections ? act.sections[ref.secKey] : null;

  let drivePage = null;
  if (ref.actKey === 'Znaki' && act.signPages) {
    const searchPool = [
      ref.label,
      legalBasis,
      q ? q.question : '',
      ...(q && q.correctAnswers ? q.correctAnswers.map(l => (q['option' + l] || '') + ' ' + (q['reason' + l] || '')) : [])
    ].join(' ');
    const codeMatches = [...searchPool.matchAll(/\b([ABCDFGPRST]-\d+[a-z]?)\b/gi)].map(m => m[1].toUpperCase());
    for (const c of codeMatches) {
      if (act.signPages[c]) {
        drivePage = act.signPages[c];
        break;
      }
    }
    if (!drivePage && act.driveSectionPages && ref.secKey) {
      drivePage = act.driveSectionPages[ref.secKey] || null;
    }
  }

  const drivePageLabel = drivePage && act.driveTotalPages ? `str. ${drivePage} z ${act.driveTotalPages}` : null;
  const pdfBtnHtml = act.driveUrl
    ? `<a class="btn btn-secondary btn-sm" href="${escapeHtml(act.driveUrl)}" target="_blank" rel="noopener">${act.driveUrl.includes('sejm.gov.pl') ? `Pełny PDF (ISAP${pageLabel ? `, ${pageLabel}` : ''}) ↗` : (ref.actKey === 'Znaki' ? `Rysunki znaków (Drive${drivePageLabel ? `, ${drivePageLabel}` : ''}) ↗` : `Pełny PDF (Drive${pageLabel ? `, ${pageLabel}` : ''}) ↗`)}</a>`
    : '';
  const extraIsapBtnHtml = act.isapUrl
    ? `<a class="btn btn-secondary btn-sm" href="${escapeHtml(act.isapUrl)}" target="_blank" rel="noopener">Tekst rozporządzenia (ISAP${pageLabel ? `, ${pageLabel}` : ''}) ↗</a>`
    : '';

  if (Array.isArray(act.pages) && act.pages.length > 0) {
    const stems = buildSearchStems(legalBasis, q);
    const entries = [];
    for (const p of act.pages) {
      for (const line of p.text.split('\n')) {
        if (!line.trim()) continue;
        const lowLine = line.toLowerCase();
        let score = 0;
        for (const s of stems) {
          if (lowLine.includes(s.stem)) score += s.weight;
        }
        entries.push({ page: p.page, line, score });
      }
    }

    let bestIdx = 0;
    let bestScore = -1;
    entries.forEach((e, idx) => {
      if (e.score > bestScore) {
        bestScore = e.score;
        bestIdx = idx;
      }
    });

    const hitPage = entries[bestIdx] ? entries[bestIdx].page : 1;
    const totalPages = act.totalPages || act.pages.length;
    const startIdx = Math.max(0, bestIdx - 1);
    const endIdx = Math.min(entries.length - 1, bestIdx + 2);
    const excerptEntries = entries.slice(startIdx, endIdx + 1);

    const renderExcerpt = () => {
      container.innerHTML = `
        <div class="law-notice" style="margin-bottom:10px; display:flex; justify-content:space-between; align-items:center; gap:8px; flex-wrap:wrap">
          <span>${isMulti ? `<strong>${escapeHtml(act.title)}</strong> • ` : ''}📄 <strong>Źródło: strona ${hitPage} z ${totalPages}</strong> (dopasowany fragment)</span>
          <div style="display:flex; gap:6px; flex-wrap:wrap">
            ${isMulti ? pdfBtnHtml : ''}
            <button type="button" class="btn btn-secondary btn-sm js-expand-law">Pokaż cały dokument (${totalPages} str.)</button>
          </div>
        </div>
        ${excerptEntries.map((e, i) => {
          const isHit = (startIdx + i) === bestIdx && bestScore > 0;
          return `<p class="law-line ${isHit ? 'is-highlighted' : ''}">${escapeHtml(e.line)}</p>`;
        }).join('')}
      `;
      container.querySelector('.js-expand-law')?.addEventListener('click', renderFullDoc);
    };

    const renderFullDoc = () => {
      let lastPage = null;
      container.innerHTML = `
        <div class="law-notice" style="margin-bottom:10px; display:flex; justify-content:space-between; align-items:center; gap:8px; flex-wrap:wrap">
          <span>${isMulti ? `<strong>${escapeHtml(act.title)}</strong> • ` : ''}📄 Pełny dokument (${totalPages} str.) — trafienie na <strong>str. ${hitPage}</strong></span>
          <div style="display:flex; gap:6px; flex-wrap:wrap">
            ${isMulti ? pdfBtnHtml : ''}
            <button type="button" class="btn btn-secondary btn-sm js-collapse-law">Pokaż tylko cytat</button>
          </div>
        </div>
        ${entries.map((e, idx) => {
          const pageHeader = e.page !== lastPage ? `<div class="muted-text" style="font-size:12px; font-weight:700; margin:12px 0 4px; border-bottom:1px solid var(--border); padding-bottom:2px">Strona ${e.page}</div>` : '';
          lastPage = e.page;
          const isHit = idx === bestIdx && bestScore > 0;
          return `${pageHeader}<p class="law-line ${isHit ? 'is-highlighted' : ''}">${escapeHtml(e.line)}</p>`;
        }).join('')}
      `;
      container.querySelector('.js-collapse-law')?.addEventListener('click', renderExcerpt);
      container.querySelector('.law-line.is-highlighted')?.scrollIntoView({ block: 'center', behavior: 'smooth' });
    };

    renderExcerpt();
    return { title: `${act.title} • strona ${hitPage} z ${totalPages}`, act };
  }

  if (!rawSection) {
    const attachPage = act.attachmentPages
      ? ((ref.tabela && act.attachmentPages[`tabela_${ref.tabela}`]) ||
         (ref.zalacznik && act.attachmentPages[`zalacznik_${ref.zalacznik}`]) ||
         null)
      : null;
    const attachLabel = attachPage && act.totalPages ? `strona ${attachPage} z ${act.totalPages}` : pageLabel;
    container.innerHTML = `
      <div class="law-notice" style="margin-bottom:10px; display:flex; justify-content:space-between; align-items:center; gap:8px; flex-wrap:wrap">
        <span><strong>${escapeHtml(act.title)}</strong>${attachLabel ? ` • 📄 <strong>Źródło: ${attachLabel}</strong>` : ''}</span>
        <div style="display:flex; gap:6px; flex-wrap:wrap">${pdfBtnHtml}${extraIsapBtnHtml}</div>
      </div>
      ${attachLabel
        ? `<p class="muted-text">Odniesienie do <strong>${escapeHtml(ref.label || legalBasis)}</strong> znajduje się na <strong>${attachLabel}</strong> w powyższym dokumencie PDF.</p>`
        : `<p class="muted-text">Nie znaleziono konkretnego artykułu/paragrafu dla „${escapeHtml(ref.label || legalBasis)}”. Możesz otworzyć pełny PDF powyżej.</p>`}
    `;
    return { title: attachLabel ? `${act.title} • ${attachLabel}` : act.title, act };
  }

  const lines = rawSection.split('\n');
  const ustPrefix = ref.ust ? new RegExp(`^${ref.ust}\\.\\s`) : null;
  const pktPrefix = ref.pkt ? new RegExp(`^${ref.pkt}\\)\\s`) : null;
  const hitIndices = [];
  lines.forEach((line, idx) => {
    if ((ustPrefix && ustPrefix.test(line)) || (pktPrefix && pktPrefix.test(line))) {
      hitIndices.push(idx);
    }
  });

  if (hitIndices.length === 0 && q && lines.length > 6) {
    const stems = buildSearchStems(legalBasis, q);
    let bestLineIdx = -1;
    let bestLineScore = 0;
    lines.forEach((line, idx) => {
      const lowLine = line.toLowerCase();
      let sc = 0;
      for (const s of stems) {
        if (lowLine.includes(s.stem)) sc += s.weight;
      }
      if (sc > bestLineScore) {
        bestLineScore = sc;
        bestLineIdx = idx;
      }
    });
    if (bestLineIdx >= 0) hitIndices.push(bestLineIdx);
  }

  const hitSet = new Set(hitIndices);
  const renderFullSection = () => {
    container.innerHTML = `
      <div class="law-notice" style="margin-bottom:10px; display:flex; justify-content:space-between; align-items:center; gap:8px; flex-wrap:wrap">
        <span>${isMulti ? `<strong>${escapeHtml(act.title)}</strong> • ` : ''}${pageLabel ? `📄 <strong>Źródło: ${pageLabel}</strong> • ` : ''}Pełny tekst przepisu (${lines.length} linii)</span>
        <div style="display:flex; gap:6px; flex-wrap:wrap">
          ${isMulti ? `${pdfBtnHtml}${extraIsapBtnHtml}` : extraIsapBtnHtml}
          ${hitIndices.length > 0 && lines.length > 8 ? `<button type="button" class="btn btn-secondary btn-sm js-collapse-law">Pokaż tylko cytat</button>` : ''}
        </div>
      </div>
      ${lines.map((line, idx) => `<p class="law-line ${hitSet.has(idx) ? 'is-highlighted' : ''}">${escapeHtml(line)}</p>`).join('')}
    `;
    container.querySelector('.js-collapse-law')?.addEventListener('click', renderExcerptSection);
    container.querySelector('.law-line.is-highlighted')?.scrollIntoView({ block: 'center', behavior: 'smooth' });
  };

  const renderExcerptSection = () => {
    const firstHit = hitIndices[0];
    const lastHit = hitIndices[hitIndices.length - 1];
    const sliceStart = Math.max(1, firstHit);
    let sliceEnd = lastHit;
    while (sliceEnd + 1 < lines.length && sliceEnd - sliceStart < 8 && !/^\d+[\.\)]\s/.test(lines[sliceEnd + 1])) {
      sliceEnd++;
    }
    const shown = [0];
    for (let i = sliceStart; i <= sliceEnd; i++) {
      if (i !== 0) shown.push(i);
    }
    container.innerHTML = `
      <div class="law-notice" style="margin-bottom:10px; display:flex; justify-content:space-between; align-items:center; gap:8px; flex-wrap:wrap">
        <span>${isMulti ? `<strong>${escapeHtml(act.title)}</strong> • ` : ''}${pageLabel ? `📄 <strong>Źródło: ${pageLabel}</strong> (dopasowany fragment)` : 'Dopasowany fragment przepisu'}</span>
        <div style="display:flex; gap:6px; flex-wrap:wrap">
          ${isMulti ? `${pdfBtnHtml}${extraIsapBtnHtml}` : extraIsapBtnHtml}
          <button type="button" class="btn btn-secondary btn-sm js-expand-law">Pokaż cały przepis (${lines.length} linii)</button>
        </div>
      </div>
      ${shown.map(idx => `<p class="law-line ${hitSet.has(idx) ? 'is-highlighted' : ''}">${escapeHtml(lines[idx])}</p>`).join('')}
    `;
    container.querySelector('.js-expand-law')?.addEventListener('click', renderFullSection);
  };

  if (hitIndices.length > 0 && lines.length > 8) {
    renderExcerptSection();
  } else {
    renderFullSection();
  }

  return { title: pageLabel ? `${act.title} • ${pageLabel}` : act.title, act };
}

async function openLawModal(legalBasis, questionId = null) {
  if (!state.isAdmin) return;
  const modal = document.getElementById('lawModal');
  const titleEl = document.getElementById('lawModalTitle');
  const subEl = document.getElementById('lawModalSubtitle');
  const driveLinkEl = document.getElementById('lawModalDriveLink');
  const bodyEl = document.getElementById('lawModalBody');
  if (!modal || !bodyEl) return;

  titleEl.textContent = legalBasis || 'Podstawa prawna';
  subEl.textContent = 'Ładowanie tekstu aktu prawnego...';
  bodyEl.innerHTML = '<div class="loading-box">Ładowanie przepisu...</div>';
  modal.classList.remove('hidden');

  const q = questionId
    ? state.questions.find(x => String(x.id) === String(questionId))
    : (state.view === 'study' ? state.study.pool[state.study.index] : null);

  const laws = await loadLawsData();
  const refs = parseLegalReferences(legalBasis);

  if (refs.length === 1) {
    const res = renderLawRefBlock(bodyEl, refs[0], laws, legalBasis, q, false);
    if (res && res.act) {
      subEl.textContent = res.title;
      if (res.act.driveUrl) {
        driveLinkEl.href = res.act.driveUrl;
        driveLinkEl.textContent = res.act.driveUrl.includes('sejm.gov.pl') ? 'Pełny PDF (ISAP) ↗' : 'Pełny PDF (Drive) ↗';
        driveLinkEl.classList.remove('hidden');
      } else {
        driveLinkEl.classList.add('hidden');
      }
    } else {
      subEl.textContent = refs[0].actKey ? 'Brak zindeksowanego tekstu' : 'Zagadnienie ogólne / metodyka / technika jazdy';
      driveLinkEl.classList.add('hidden');
    }
    return;
  }

  subEl.textContent = `Powiązane podstawy prawne (${refs.length}) — linki do każdego dokumentu poniżej`;
  driveLinkEl.classList.add('hidden');
  bodyEl.innerHTML = '';
  refs.forEach((ref, idx) => {
    const block = document.createElement('div');
    if (idx > 0) block.style.cssText = 'margin-top:16px; padding-top:14px; border-top:1px solid var(--border);';
    bodyEl.appendChild(block);
    renderLawRefBlock(block, ref, laws, legalBasis, q, true);
  });
}

function renderAdminHub() {
  if (!state.isAdmin) {
    setView('home');
    return;
  }
  const st = getStats();
  mainEl.innerHTML = `
    <div class="admin-hub-wrap">
      <div class="card" style="margin-bottom:18px">
        <h2 style="margin-bottom:6px">Wybierz moduł administratora</h2>
        <p class="muted-text" style="margin:0">Zwykli użytkownicy widzą wyłącznie moduł pytań. Poniższy wybór jest dostępny tylko dla Twojego konta.</p>
      </div>

      <div class="admin-hub-grid">
        <button type="button" class="card admin-hub-card" id="hubGoQuestions">
          <div class="admin-hub-icon">📘</div>
          <h3>Baza pytań i egzaminy</h3>
          <p class="muted-text">Nauka ${st.total} pytań (w tym tryb po kolei, wykluczanie rozwiązanych i klikalne podstawy prawne), egzaminy próbne oraz panel użytkowników.</p>
          <span class="admin-hub-cta">Otwórz moduł pytań →</span>
        </button>

        <button type="button" class="card admin-hub-card" id="hubGoVideos">
          <div class="admin-hub-icon">🎬</div>
          <h3>Filmy instruktażowe i materiały</h3>
          <p class="muted-text">11 prywatnych filmów szkoleniowych z Google Drive (od podstaw po egzamin na mieście) oraz 4 dokumenty PDF z folderu FilmyInstruktor.</p>
          <span class="admin-hub-cta">Otwórz bibliotekę wideo →</span>
        </button>
      </div>
    </div>
  `;
  document.getElementById('hubGoQuestions').addEventListener('click', () => setView('home'));
  document.getElementById('hubGoVideos').addEventListener('click', () => setView('videos'));
}

function renderVideos() {
  if (!state.isAdmin) {
    setView('home');
    return;
  }
  const q = state.videoSearch.trim().toLowerCase();
  const filteredVideos = ADMIN_VIDEOS.filter(v => !q || (v.title + ' ' + v.desc).toLowerCase().includes(q));
  const activeVideo = ADMIN_VIDEOS.find(v => v.id === state.activeVideoId) || null;

  mainEl.innerHTML = `
    <div class="study-toolbar">
      <div class="toolbar-group">
        <button type="button" class="btn btn-secondary btn-sm" id="btnVideosBackHub">← Wróć do wyboru modułu</button>
        <span class="badge badge-primary">Prywatne · konto Google</span>
      </div>
      <div class="toolbar-group">
        <input type="text" id="videoSearchInput" class="admin-date-input" placeholder="Szukaj filmu (np. plac, egzamin)..." value="${escapeHtml(state.videoSearch)}" style="min-width:220px" />
      </div>
    </div>

    ${activeVideo ? `
      <div class="card" style="margin-bottom:16px">
        <div style="display:flex; justify-content:space-between; align-items:center; gap:10px; flex-wrap:wrap; margin-bottom:10px">
          <div>
            <strong>${escapeHtml(activeVideo.title)}</strong>
            <div class="muted-text" style="font-size:12px">${escapeHtml(activeVideo.desc)} • ${escapeHtml(activeVideo.size)}</div>
          </div>
          <div style="display:flex; gap:8px; flex-wrap:wrap">
            <a class="btn btn-primary btn-sm" href="https://drive.google.com/file/d/${activeVideo.driveId}/view" target="_blank" rel="noopener">Otwórz w Google Drive ↗</a>
            <button type="button" class="btn btn-secondary btn-sm" id="btnCloseActiveVideo">Zamknij odtwarzacz</button>
          </div>
        </div>
        <div class="video-embed-frame">
          <iframe src="https://drive.google.com/file/d/${activeVideo.driveId}/preview" allow="autoplay; fullscreen" allowfullscreen></iframe>
        </div>
        <p class="muted-text" style="font-size:12px; margin:8px 0 0">
          Jeśli zamiast filmu widzisz logo Google, plik jest prywatny na Dysku Google i wymaga zalogowania — kliknij <strong>Otwórz w Google Drive ↗</strong> powyżej.
        </p>
      </div>
    ` : ''}

    <div class="card" style="margin-bottom:16px">
      <h3 style="margin-bottom:10px">Filmy instruktażowe (${filteredVideos.length} / ${ADMIN_VIDEOS.length})</h3>
      <div class="videos-grid">
        ${filteredVideos.map(v => `
          <div class="video-card ${state.activeVideoId === v.id ? 'is-active' : ''}">
            <div class="video-card-body">
              <div class="video-card-title">${escapeHtml(v.title)}</div>
              <div class="muted-text" style="font-size:13px">${escapeHtml(v.desc)}</div>
              <div class="muted-text" style="font-size:12px; margin-top:4px">Rozmiar: ${escapeHtml(v.size)}</div>
            </div>
            <div class="video-card-actions">
              <button type="button" class="btn btn-primary btn-sm" data-play-video="${v.id}">▶ Odtwórz</button>
              <a class="btn btn-secondary btn-sm" href="https://drive.google.com/file/d/${v.driveId}/view" target="_blank" rel="noopener">Drive ↗</a>
            </div>
          </div>
        `).join('')}
      </div>
    </div>

    <div class="card">
      <h3 style="margin-bottom:10px">Dokumenty i instrukcje PDF (${ADMIN_DOCS.length})</h3>
      <div class="videos-grid">
        ${ADMIN_DOCS.map(d => `
          <div class="video-card">
            <div class="video-card-body">
              <div class="video-card-title">📄 ${escapeHtml(d.title)}</div>
              <div class="muted-text" style="font-size:13px">${escapeHtml(d.desc)}</div>
            </div>
            <div class="video-card-actions">
              <a class="btn btn-secondary btn-sm" href="https://drive.google.com/file/d/${d.driveId}/view" target="_blank" rel="noopener">Otwórz PDF ↗</a>
            </div>
          </div>
        `).join('')}
      </div>
    </div>
  `;

  document.getElementById('btnVideosBackHub').addEventListener('click', () => setView('adminHub'));
  const searchEl = document.getElementById('videoSearchInput');
  searchEl.addEventListener('input', e => {
    state.videoSearch = e.target.value;
    renderVideos();
    const restored = document.getElementById('videoSearchInput');
    if (restored) {
      restored.focus();
      restored.setSelectionRange(restored.value.length, restored.value.length);
    }
  });
  const closeVidBtn = document.getElementById('btnCloseActiveVideo');
  if (closeVidBtn) {
    closeVidBtn.addEventListener('click', () => {
      state.activeVideoId = null;
      renderVideos();
    });
  }
  mainEl.querySelectorAll('[data-play-video]').forEach(btn => {
    btn.addEventListener('click', () => {
      state.activeVideoId = btn.dataset.playVideo;
      renderVideos();
    });
  });
}

init();
