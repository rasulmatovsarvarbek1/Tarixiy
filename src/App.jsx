import React, { useCallback, useState, useEffect, useRef, useSyncExternalStore } from 'react';
import { createPortal } from 'react-dom';
import RegisterWizard from './components/auth/RegisterWizard';
import HomePage from './pages/HomePage';
import RoadmapPage from './pages/RoadmapPage';
import ResourcesPage from './pages/ResourcesPage';
import ProfilePage from './pages/ProfilePage';
import BottomNav from './components/layout/BottomNav';
import AdminPage from './pages/AdminPage';
import { preloadAdminDataForSession } from './lib/lessons';
import { LanguageProvider } from './lib/language';
import Onboarding from './components/Onboarding';
import { fetchWithTimeout, supabase } from './lib/supabase';
import {
  checkUsernameAvailability,
  getUsernameFormatError,
  normalizeUsername,
  saveUsernameProfile,
} from './lib/username';
import { getTelegramDisplayName } from './lib/telegramDisplayName';
import FaollikPage from './pages/FaollikPage';
import { preloadFaollikForSession } from './lib/faollik';
import SplashScreen from './components/SplashScreen';
import {
  getLoadDiagnosticsSnapshot,
  getLoadDiagnosticsText,
  isLoadDebugEnabled,
  setLoadDiagnosticSession,
  subscribeToLoadDiagnostics,
  trackLoadStep,
} from './lib/loadDiagnostics';
import QuizPage from './pages/QuizPage';
import {
  clearHighlightsCache,
  ensureHighlightAuthListener,
  migrateLegacyHighlights,
  loadAll,
} from './lib/highlights';
import { loadProfileBackgroundState, saveProfileBackground } from './lib/profileBackgrounds';
import { normalizeProfileBackgroundId } from './data/profileBackgrounds';
import { loadGiftsState } from './lib/gifts';
import { clearRankingCache, setRankingAccount } from './lib/rankingStore';

const PENDING_SELECTION_KEY = 'tarixiy:pending-selection';
const ONBOARDING_SEEN_KEY = 'onboarding_seen';
const LOGIN_TOKEN_KEY = 'tarixiy:telegram-login-token';
const LOGIN_TOKEN_STARTED_KEY = 'tarixiy:telegram-login-token-started';

function clearStudentCaches() {
  const keys = [
    PENDING_SELECTION_KEY,
    'roadmap:progress',
    'roadmap:unlocked',
    'roadmap:completed',
    'roadmap:last-read-level',
    'tarixiy:quiz-session',
    'tarixiy_current_user',
    LOGIN_TOKEN_KEY,
    LOGIN_TOKEN_STARTED_KEY,
  ];
  keys.forEach((key) => window.localStorage.removeItem(key));
  clearHighlightsCache();
}

function getPendingSelection() {
  try {
    const saved = window.localStorage.getItem(PENDING_SELECTION_KEY);
    if (!saved) return null;
    const selection = JSON.parse(saved);
    if (selection?.yonalish === 'dtm') return { sinf: null, yonalish: 'dtm' };
    if (selection?.yonalish === 'maktab' && [6, 7, 8, 9, 10, 11].includes(selection.sinf)) {
      return { sinf: selection.sinf, yonalish: 'maktab' };
    }
    return null;
  } catch (error) {
    console.error('Saqlangan sinf tanlovini o‘qib bo‘lmadi:', error);
    return null;
  }
}

function removePendingSelection() {
  window.localStorage.removeItem(PENDING_SELECTION_KEY);
}

function navigateToHome() {
  if (window.location.pathname !== '/home') {
    window.history.replaceState(null, '', '/home');
  }
}

function navigateToEntry() {
  if (window.location.pathname !== '/') {
    window.history.replaceState(null, '', '/');
  }
}

function userDataFromProfile(profile, user = null) {
  const username = normalizeProfileUsername(profile?.tahallus);

  return {
    fullName: getTelegramDisplayName(profile, user),
    phone: '',
    gradeLevel: profile?.sinf || 9,
    sinf: profile?.sinf ?? null,
    yonalish: profile?.yonalish || '',
    track: profile?.yonalish === 'dtm' ? 'national_certificate' : 'full_history',
    avatarUrl: profile?.avatar_url || '',
    premiumUntil: profile?.premium_gacha || null,
    username,
    profileId: profile?.raqam == null ? '' : String(profile.raqam),
    selectedBackgroundId: profile?.tanlangan_fon ?? null,
  };
}

function normalizeProfileUsername(value) {
  return String(value || '').trim().replace(/^@+/, '').toLowerCase();
}

async function loadUserProfile(user) {
  if (!supabase || !user?.id) {
    throw new Error('Foydalanuvchi profili uchun sessiya topilmadi.');
  }

  return trackLoadStep('profiles', async () => {
    const { data: profile, error } = await supabase
      .from('profillar')
      .select('raqam, tahallus, ism, sinf, yonalish, avatar_url, tanlangan_fon, premium_gacha')
      .eq('user_id', user.id)
      .maybeSingle();
    if (error) throw error;
    return profile;
  });
}

function isFaollikPath(pathname) {
  return pathname === '/faollik' || pathname === '/faollik/kalendar';
}

const APP_THEME_STORAGE_KEY = 'tarixiy:display-theme';
const APP_THEMES = ['system', 'light'];

function getInitialAppTheme() {
  try {
    const savedTheme = window.localStorage.getItem(APP_THEME_STORAGE_KEY);
    return APP_THEMES.includes(savedTheme) ? savedTheme : 'light';
  } catch {
    return 'light';
  }
}

export default function App() {
  const [splash, setSplash] = useState(true);
  const isAdminRoute = window.location.pathname.startsWith('/admin');
  const [entryReady, setEntryReady] = useState(isAdminRoute);
  const handleEntryReady = useCallback(() => setEntryReady(true), []);
  const handleSplashDone = useCallback(() => setSplash(false), []);

  useEffect(() => {
    void preloadAdminDataForSession();
  }, []);

  return (
    <>
      {splash && <SplashScreen canFinish={entryReady} onDone={handleSplashDone} />}
      <LanguageProvider>
        {isAdminRoute
          ? <AdminPage />
          : <AppEntry onReady={handleEntryReady} splashComplete={!splash} />}
      </LanguageProvider>
    </>
  );
}

function AppEntry({ onReady, splashComplete }) {
  const [entryState, setEntryState] = useState('checking');
  const [entryMessage, setEntryMessage] = useState('');
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [selectionUserId, setSelectionUserId] = useState(null);
  const [userData, setUserData] = useState(null);
  const [profileLoaded, setProfileLoaded] = useState(false);
  const [profileExists, setProfileExists] = useState(false);
  const [retryAttempt, setRetryAttempt] = useState(0);
  const diagnostics = useSyncExternalStore(
    subscribeToLoadDiagnostics,
    getLoadDiagnosticsSnapshot,
    getLoadDiagnosticsSnapshot,
  );
  const [diagnosticNow, setDiagnosticNow] = useState(0);
  const [copyStatus, setCopyStatus] = useState('');
  const profileRequestIdRef = useRef(0);
  const loggingOutRef = useRef(false);
  const pollActiveRef = useRef(false);
  const pollTimeoutRef = useRef(null);
  const pollInFlightRef = useRef(false);
  const pollTokenRef = useRef('');
  const pollDeadlineRef = useRef(0);
  const verifiedRef = useRef(false);

  useEffect(() => {
    if (!isLoadDebugEnabled() || entryState !== 'error') return undefined;
    const intervalId = window.setInterval(() => setDiagnosticNow(Date.now()), 500);
    return () => window.clearInterval(intervalId);
  }, [entryState]);

  useEffect(() => {
    let active = true;
    const timeoutId = window.setTimeout(() => {
      active = false;
      setEntryMessage('Ma’lumotlarni yuklash 25 soniyadan oshdi.');
      setEntryState('error');
      onReady();
    }, 25000);

    const resolveEntryState = async () => {
      try {
        if (supabase) {
          const { data } = await trackLoadStep('getSession', async () => {
            const result = await supabase.auth.getSession();
            if (result.error) throw result.error;
            setLoadDiagnosticSession(result.data.session);
            return result;
          });
          if (data.session) {
            const profile = await loadUserProfile(data.session.user);
            if (active) {
              window.clearTimeout(timeoutId);
              void migrateLegacyHighlights()
                .catch((migrationError) => {
                  console.error('Eski saqlangan belgilarni ko‘chirib bo‘lmadi:', migrationError);
                })
                .finally(() => {
                  void loadAll().catch((highlightError) => {
                    console.error('Saqlangan belgilarni yuklab bo‘lmadi:', highlightError);
                  });
                });
              navigateToHome();
              setProfileLoaded(true);
              setProfileExists(Boolean(profile));
              setUserData(userDataFromProfile(profile, data.session.user));
              setEntryState('app');
              onReady();
            }
            return;
          }
        } else {
          setLoadDiagnosticSession(null);
        }

        const onboardingSeen = window.localStorage.getItem(ONBOARDING_SEEN_KEY) === '1';
        const savedLoginToken = window.localStorage.getItem(LOGIN_TOKEN_KEY);
        if (savedLoginToken) {
          const savedStarted = Number(window.localStorage.getItem(LOGIN_TOKEN_STARTED_KEY));
          pollTokenRef.current = savedLoginToken;
          pollDeadlineRef.current = Number.isFinite(savedStarted) && savedStarted > 0
            ? savedStarted + (5 * 60 * 1000)
            : Date.now() + (5 * 60 * 1000);
          verifiedRef.current = false;
          if (active) {
            window.clearTimeout(timeoutId);
            setEntryState('waiting');
            onReady();
          }
          return;
        }
        if (active) {
          window.clearTimeout(timeoutId);
          setEntryState(onboardingSeen ? 'register' : 'onboarding');
          onReady();
        }
      } catch (error) {
        console.error('Kirish holatini tekshirib bo‘lmadi:', error);
        if (!active) return;
        window.clearTimeout(timeoutId);
        setEntryMessage('Sessiyani tekshirib bo‘lmadi. Qayta kirib ko‘ring.');
        setEntryState('error');
        onReady();
      }
    };

    void resolveEntryState();
    return () => {
      active = false;
      window.clearTimeout(timeoutId);
    };
  }, [onReady, retryAttempt]);

  useEffect(() => {
    if (!supabase) return undefined;
    ensureHighlightAuthListener();
    const { data: { subscription } } = supabase.auth.onAuthStateChange((event, session) => {
      setLoadDiagnosticSession(session);
      if (session?.user?.id) setRankingAccount(session.user.id);
      else if (event === 'SIGNED_OUT' || event === 'USER_DELETED') clearRankingCache();
      if (event === 'SIGNED_OUT' || ((event === 'TOKEN_REFRESHED' || event === 'USER_DELETED') && !session)) {
        profileRequestIdRef.current += 1;
        clearStudentCaches();
        setUserData(null);
        setProfileLoaded(false);
        setProfileExists(false);
        setSelectionUserId(null);
        setEntryMessage(loggingOutRef.current ? '' : 'Sessiya tugadi. Telegram orqali qayta kiring.');
        navigateToEntry();
        setEntryState('register');
      }
    });
    return () => subscription.unsubscribe();
  }, []);

  const finishOnboarding = () => {
    try {
      window.localStorage.setItem(ONBOARDING_SEEN_KEY, '1');
    } catch (error) {
      console.error('Onboarding holatini saqlab bo‘lmadi:', error);
    }
    setEntryState('selection');
  };

  const startLogin = () => {
    try {
      window.localStorage.setItem(ONBOARDING_SEEN_KEY, '1');
    } catch (error) {
      console.error('Onboarding holatini saqlab bo‘lmadi:', error);
    }
    setEntryMessage('');
    setEntryState('register');
  };

  const finishSelection = (selection) => {
    try {
      window.localStorage.setItem(PENDING_SELECTION_KEY, JSON.stringify(selection));
    } catch (error) {
      console.error('Sinf tanlovini saqlab bo‘lmadi:', error);
      setEntryMessage('Tanlovni telefonda saqlab bo‘lmadi. Qayta urinib ko‘ring.');
      return;
    }
    setEntryMessage('');
    setEntryState('register');
  };

  const updateProfileSelection = async (userId, selection) => {
    const { error } = await supabase
      .from('profillar')
      .update({ sinf: selection.sinf, yonalish: selection.yonalish })
      .eq('user_id', userId);
    if (error) throw error;
    removePendingSelection();
    navigateToHome();
    setUserData((current) => ({
      ...(current || userDataFromProfile(null)),
      gradeLevel: selection.sinf || 9,
      track: selection.yonalish === 'dtm' ? 'national_certificate' : 'full_history',
    }));
    setSelectionUserId(null);
    setEntryMessage('');
    setEntryState('app');
  };

  const handleSelectionAfterLogin = async (selection) => {
    if (!selectionUserId) return;
    setIsSubmitting(true);
    try {
      await updateProfileSelection(selectionUserId, selection);
    } catch (error) {
      console.error('Profil tanlovini saqlab bo‘lmadi:', error);
      setEntryMessage('Tanlovni saqlab bo‘lmadi. Internetni tekshirib, qayta urinib ko‘ring.');
    } finally {
      setIsSubmitting(false);
    }
  };

  const stopPolling = useCallback((clearToken = true) => {
    pollActiveRef.current = false;
    if (pollTimeoutRef.current) {
      window.clearTimeout(pollTimeoutRef.current);
      pollTimeoutRef.current = null;
    }
    if (clearToken) {
      pollTokenRef.current = '';
      pollDeadlineRef.current = 0;
      window.localStorage.removeItem(LOGIN_TOKEN_KEY);
      window.localStorage.removeItem(LOGIN_TOKEN_STARTED_KEY);
    }
  }, []);

  const pollLoginStatus = useCallback(async (tokenOverride = '') => {
    const token = tokenOverride || pollTokenRef.current;
    if (!token || pollInFlightRef.current || verifiedRef.current) return;
    if (Date.now() >= pollDeadlineRef.current) {
      stopPolling(true);
      setEntryMessage('Vaqt tugadi, qaytadan urinib ko‘ring');
      setEntryState('register');
      return;
    }

    pollInFlightRef.current = true;
    setEntryMessage('');
    try {
      const supabaseUrl = (import.meta.env.VITE_SUPABASE_URL || '').trim().replace(/\/+$/, '');
      const anonKey = (import.meta.env.VITE_SUPABASE_ANON_KEY || '').trim();
      if (!supabaseUrl) throw new Error('Supabase ulanishi sozlanmagan.');

      const response = await fetchWithTimeout(`${supabaseUrl}/functions/v1/kirish`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          ...(anonKey ? { apikey: anonKey } : {}),
        },
        body: JSON.stringify({ amal: 'holat', token }),
      });
      let payload = {};
      try {
        payload = await response.json();
      } catch {
        payload = {};
      }

      if (!response.ok) {
        if (response.status === 400) {
          throw new Error(payload?.xato || 'Kirish so‘rovini tekshirib bo‘lmadi.');
        }
        if (response.status === 429) {
          throw new Error('Juda ko‘p urinish. Birozdan so‘ng qayta urinib ko‘ring.');
        }
        throw new Error(payload?.xato || 'Kirish holatini tekshirib bo‘lmadi.');
      }

      if (payload?.holat === 'eskirgan') {
        stopPolling(true);
        setEntryMessage('Vaqt tugadi, qaytadan urinib ko‘ring');
        setEntryState('register');
        return;
      }

      if (payload?.holat === 'kutilmoqda' || payload?.holat === 'kontakt_kutilmoqda') {
        return;
      }

      if (payload?.holat === 'tasdiqlangan') {
        if (!payload?.token_hash || payload?.type !== 'magiclink') {
          throw new Error(payload?.xato || 'Kirish tasdig‘ini ololmadi. Qayta urinib ko‘ring.');
        }

        verifiedRef.current = true;
        stopPolling(false);
        const { data: authData, error: verifyError } = await supabase.auth.verifyOtp({
          token_hash: payload.token_hash,
          type: 'magiclink',
        });
        if (verifyError) throw verifyError;

        const currentUser = authData.session?.user || authData.user;
        const currentUserId = authData.session?.user?.id || authData.user?.id;
        if (!currentUserId) throw new Error('Kirish sessiyasi yaratilmadi. Qayta urinib ko‘ring.');

        setLoadDiagnosticSession(authData.session);
        window.localStorage.removeItem(LOGIN_TOKEN_KEY);
        window.localStorage.removeItem(LOGIN_TOKEN_STARTED_KEY);
        verifiedRef.current = false;

        const profileRequestId = ++profileRequestIdRef.current;
        setProfileLoaded(false);
        setProfileExists(false);
        setUserData(userDataFromProfile(null, currentUser));
        navigateToHome();
        setEntryMessage('');
        setEntryState('app');
        void loadUserProfile(currentUser)
          .then((profile) => {
            if (profileRequestId !== profileRequestIdRef.current) return;
            setProfileLoaded(true);
            setProfileExists(Boolean(profile));
            setUserData(userDataFromProfile(profile, currentUser));
            if (!profile?.yonalish) {
              setSelectionUserId(currentUserId);
              setEntryState('selection');
            } else {
              removePendingSelection();
            }
          })
          .catch((profileError) => {
            if (profileRequestId !== profileRequestIdRef.current) return;
            console.error('Kirishdan keyin profil yuklanmadi:', profileError);
            setEntryMessage('Profilni yuklab bo‘lmadi. Qayta kirib ko‘ring.');
            setEntryState('error');
          });
      }
    } catch (error) {
      verifiedRef.current = false;
      const message = error instanceof TypeError
        ? 'Internetga ulanib qayta urinib ko‘ring'
        : error?.message || 'Kirish amalga oshmadi. Qayta urinib ko‘ring.';
      setEntryMessage(message);
    } finally {
      pollInFlightRef.current = false;
    }
  }, [stopPolling]);

  useEffect(() => {
    if (entryState !== 'waiting') return undefined;

    const token = pollTokenRef.current;
    if (!token) {
      setEntryState('register');
      return undefined;
    }

    pollActiveRef.current = true;
    let disposed = false;

    const scheduleNext = () => {
      if (disposed || !pollActiveRef.current) return;
      pollTimeoutRef.current = window.setTimeout(() => {
        pollTimeoutRef.current = null;
        void pollLoginStatus(token).finally(scheduleNext);
      }, 2000);
    };

    scheduleNext();

    const handleVisibleChange = () => {
      if (document.visibilityState === 'visible') void pollLoginStatus(token);
    };
    const handleFocus = () => void pollLoginStatus(token);

    document.addEventListener('visibilitychange', handleVisibleChange);
    window.addEventListener('focus', handleFocus);

    return () => {
      disposed = true;
      pollActiveRef.current = false;
      if (pollTimeoutRef.current) {
        window.clearTimeout(pollTimeoutRef.current);
        pollTimeoutRef.current = null;
      }
      document.removeEventListener('visibilitychange', handleVisibleChange);
      window.removeEventListener('focus', handleFocus);
    };
  }, [entryState, pollLoginStatus]);

  const handleBeginLogin = async (selection = null) => {
    if (!supabase) {
      setEntryMessage('Supabase ulanishi sozlanmagan.');
      return;
    }
    const supabaseUrl = (import.meta.env.VITE_SUPABASE_URL || '').trim().replace(/\/+$/, '');
    const anonKey = (import.meta.env.VITE_SUPABASE_ANON_KEY || '').trim();
    if (!supabaseUrl) {
      setEntryMessage('Supabase ulanishi sozlanmagan.');
      return;
    }

    setIsSubmitting(true);
    setEntryMessage('');
    try {
      const response = await fetchWithTimeout(`${supabaseUrl}/functions/v1/kirish`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          ...(anonKey ? { apikey: anonKey } : {}),
        },
        body: JSON.stringify(
          selection?.yonalish === 'maktab'
            ? { amal: 'boshlash', yonalish: 'maktab', sinf: selection.sinf }
            : selection?.yonalish === 'dtm'
              ? { amal: 'boshlash', yonalish: 'dtm' }
              : { amal: 'boshlash' }
        ),
      });
      let payload;
      try {
        payload = await response.json();
      } catch {
        payload = {};
      }
      if (!response.ok) {
        if (response.status === 400) {
          throw new Error(payload?.xato || 'Kirishni boshlab bo‘lmadi.');
        }
        if (response.status === 429) {
          throw new Error('Juda ko‘p urinish. Birozdan so‘ng qayta urinib ko‘ring.');
        }
        throw new Error(payload?.xato || 'Kirishni boshlab bo‘lmadi. Qayta urinib ko‘ring.');
      }
      if (!payload?.token || !payload?.bot) {
        throw new Error(payload?.xato || 'Telegram kirish tokenini ololmadi.');
      }

      window.localStorage.setItem(LOGIN_TOKEN_KEY, payload.token);
      window.localStorage.setItem(LOGIN_TOKEN_STARTED_KEY, String(Date.now()));
      pollTokenRef.current = payload.token;
      pollDeadlineRef.current = Date.now() + (5 * 60 * 1000);
      verifiedRef.current = false;
      setEntryMessage('');
      setEntryState('waiting');

      const bot = String(payload.bot).replace(/^@/, '').trim();
      window.open(`https://t.me/${bot}?start=${encodeURIComponent(payload.token)}`, '_blank', 'noopener,noreferrer');
    } catch (error) {
      const message = error instanceof TypeError
        ? 'Internetga ulanib qayta urinib ko‘ring'
        : error?.message || 'Kirish amalga oshmadi. Qayta urinib ko‘ring.';
      setEntryMessage(message);
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleLogout = async () => {
    if (!supabase) {
      throw new Error('Supabase ulanishi sozlanmagan.');
    }
    loggingOutRef.current = true;
    try {
      const { error } = await supabase.auth.signOut({ scope: 'local' });
      if (error) throw error;
      clearRankingCache();
      clearStudentCaches();
      navigateToEntry();
      setUserData(null);
      setProfileLoaded(false);
      setProfileExists(false);
      setSelectionUserId(null);
      setEntryMessage('');
      setEntryState('register');
    } catch (error) {
      console.error('Hisobdan chiqib bo‘lmadi:', error);
      throw new Error('Hisobdan chiqib bo‘lmadi. Qayta urinib ko‘ring.');
    } finally {
      loggingOutRef.current = false;
    }
  };

  if (entryState === 'checking') {
    return (
      <main
        className="flex min-h-dvh items-center justify-center bg-[#F8FAFC] px-4 text-[#1E293B]"
        aria-busy="true"
      >
        <div role="status" aria-live="polite" className="flex flex-col items-center gap-3">
          <span
            aria-hidden="true"
            className="h-10 w-10 animate-spin rounded-full border-4 border-[#E2E8F0] border-t-[#E8B84B]"
          />
          <span className="text-sm font-semibold">Tarixiy yuklanmoqda...</span>
        </div>
      </main>
    );
  }
  if (entryState === 'error') {
    return (
      <main className="flex min-h-dvh flex-col items-center justify-center gap-4 overflow-y-auto bg-[#F8FAFC] px-4 py-6 text-center text-[#1E293B]">
        <p role="alert" className="text-sm font-semibold">{entryMessage}</p>
        {isLoadDebugEnabled() && (
          <section className="w-full max-w-md rounded-2xl border border-[#E2E8F0] bg-white p-4 text-left shadow-sm">
            <h2 className="text-sm font-bold text-[#0F172A]">Yuklash diagnostikasi</h2>
            <div className="mt-3 space-y-2 text-xs text-[#334155]">
              {Object.values(diagnostics.steps).map((step) => (
                <div key={step.name} className="rounded-xl bg-[#F8FAFC] p-2">
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-semibold">{step.label}</span>
                    <span>
                      {step.status} · {step.startedAt
                        ? Math.max(0, diagnosticNow - step.startedAt)
                        : step.durationMs} ms
                    </span>
                  </div>
                  {step.error && <p className="mt-1 break-words text-[#B91C1C]">{step.error}</p>}
                </div>
              ))}
            </div>
            <div className="mt-3 space-y-1 break-words text-xs text-[#475569]">
              <p>Sessiya: {diagnostics.hasSession === null ? 'tekshirilmagan' : diagnostics.hasSession ? 'bor' : 'yo‘q'}</p>
              <p>Muddati tugaydi: {diagnostics.expiresAt || 'noma’lum'}</p>
              <p>navigator.onLine: {String(navigator.onLine)}</p>
              <p>User-Agent: {navigator.userAgent}</p>
            </div>
            <button
              type="button"
              onClick={async () => {
                const text = getLoadDiagnosticsText(diagnosticNow || Date.now());
                try {
                  if (!navigator.clipboard?.writeText) throw new Error('clipboard unavailable');
                  await navigator.clipboard.writeText(text);
                  setCopyStatus('Nusxalandi');
                } catch {
                  try {
                    const textarea = document.createElement('textarea');
                    textarea.value = text;
                    textarea.style.position = 'fixed';
                    textarea.style.opacity = '0';
                    document.body.appendChild(textarea);
                    textarea.select();
                    const copiedToClipboard = document.execCommand('copy');
                    textarea.remove();
                    setCopyStatus(copiedToClipboard ? 'Nusxalandi' : 'Nusxalab bo‘lmadi');
                  } catch (error) {
                    console.error('Diagnostikani nusxalab bo‘lmadi:', error);
                    setCopyStatus('Nusxalab bo‘lmadi');
                  }
                }
              }}
              className="mt-3 w-full rounded-xl border border-[#CBD5E1] bg-white px-4 py-2.5 text-sm font-semibold text-[#1E293B] active:scale-[0.99]"
            >
              Nusxalash{copyStatus ? ` · ${copyStatus}` : ''}
            </button>
          </section>
        )}
        <button
          type="button"
          onClick={() => {
            setEntryMessage('');
            setEntryState('checking');
            setRetryAttempt((attempt) => attempt + 1);
          }}
          className="rounded-xl bg-[#E8B84B] px-5 py-3 text-sm font-bold text-[#0F172A] active:scale-95"
        >
          Qayta urinish
        </button>
        <button
          type="button"
          onClick={() => {
            void handleLogout().catch((error) => setEntryMessage(error.message));
          }}
          className="rounded-xl border border-[#CBD5E1] bg-white px-5 py-3 text-sm font-bold text-[#1E293B] active:scale-95"
        >
          Chiqish va qayta kirish
        </button>
      </main>
    );
  }
  if (entryState === 'onboarding') {
    return <Onboarding onComplete={finishOnboarding} onLogin={startLogin} />;
  }
  if (entryState === 'selection') {
    return (
      <div className="min-h-screen bg-white flex flex-col justify-center items-center p-4 page-transition">
        <RegisterWizard
          mode="selection"
          initialSelection={getPendingSelection() || undefined}
          error={entryMessage}
          busy={isSubmitting}
          onSelectionComplete={selectionUserId
            ? handleSelectionAfterLogin
            : finishSelection}
        />
      </div>
    );
  }
  if (entryState === 'waiting') {
    return (
      <div className="min-h-screen bg-white flex flex-col justify-center items-center p-4 page-transition">
        <RegisterWizard
          mode="waiting"
          error={entryMessage}
          busy={isSubmitting}
          onManualCheck={async () => {
            setIsSubmitting(true);
            try {
              await pollLoginStatus(pollTokenRef.current);
            } finally {
              setIsSubmitting(false);
            }
          }}
          onCancel={() => {
            stopPolling(true);
            setEntryMessage('');
            setEntryState('register');
          }}
        />
      </div>
    );
  }
  if (entryState === 'register') {
    return (
      <div className="min-h-screen bg-white flex flex-col justify-center items-center p-4 page-transition">
        <RegisterWizard
          mode="selection"
          error={entryMessage}
          busy={isSubmitting}
          onSelectionComplete={handleBeginLogin}
          onExistingAccount={() => handleBeginLogin(null)}
        />
      </div>
    );
  }

  return (
    <MainApp
      userData={userData || userDataFromProfile(null)}
      profileLoaded={profileLoaded}
      profileExists={profileExists}
      splashComplete={splashComplete}
      onLogout={handleLogout}
    />
  );
}

function MainApp({
  userData: initialUserData,
  profileLoaded,
  profileExists,
  splashComplete,
  onLogout,
}) {
  const [activeTab, setActiveTab] = useState('home');
  const [homeSubPage, setHomeSubPage] = useState(null);
  const [activityPath, setActivityPath] = useState(() => (
    isFaollikPath(window.location.pathname) ? window.location.pathname : null
  ));
  const [quizPath, setQuizPath] = useState(() => window.location.pathname === '/quiz');
  const activityPathRef = useRef(activityPath);
  const resumeReaderRef = useRef(null);
  const [profileSubPage, setProfileSubPage] = useState('main');
  const [premiumLaunch, setPremiumLaunch] = useState(null);
  const [userData, setUserData] = useState(initialUserData);
  const [appTheme, setAppTheme] = useState(getInitialAppTheme);
  const [profileBackgroundState, setProfileBackgroundState] = useState({
    selectedId: normalizeProfileBackgroundId(initialUserData?.selectedBackgroundId),
    ownedIds: [],
    pricesById: {},
    activeIds: [],
    loading: true,
    error: '',
  });
  const [giftsState, setGiftsState] = useState({
    pricesById: {},
    activeIds: [],
    ownedGifts: [],
    purchaseCounts: {},
    loading: true,
    error: '',
  });
  const [usernameSheetDismissed, setUsernameSheetDismissed] = useState(false);
  const [setupName, setSetupName] = useState(
    initialUserData?.fullName ? String(initialUserData.fullName).split(' ')[0] : '',
  );
  const [setupUsername, setSetupUsername] = useState('');
  const [usernameStatus, setUsernameStatus] = useState('idle');
  const [usernameStatusText, setUsernameStatusText] = useState('');
  const [usernameSaveError, setUsernameSaveError] = useState('');
  const [isSavingUsername, setIsSavingUsername] = useState(false);
  const usernameCheckRef = useRef(0);
  useEffect(() => {
    setUserData(initialUserData);
    setSetupName(
      initialUserData?.fullName ? String(initialUserData.fullName).split(' ')[0] : '',
    );
  }, [initialUserData]);
  const isUsernameSheetOpen = splashComplete
    && profileLoaded
    && profileExists
    && activeTab === 'home'
    && !homeSubPage
    && !activityPath
    && !quizPath
    && !userData?.username
    && !usernameSheetDismissed;

  useEffect(() => {
    if (!isUsernameSheetOpen) return undefined;
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => {
      document.body.style.overflow = previousOverflow;
    };
  }, [isUsernameSheetOpen]);

  useEffect(() => {
    if (!isUsernameSheetOpen) return undefined;
    const normalized = normalizeUsername(setupUsername);
    const requestId = ++usernameCheckRef.current;

    if (!normalized) {
      setUsernameStatus('idle');
      setUsernameStatusText('');
      return undefined;
    }

    const formatError = getUsernameFormatError(normalized);
    if (formatError) {
      setUsernameStatus('invalid');
      setUsernameStatusText(formatError === 'Bu nom avtomatik beriladi'
        ? 'Noto‘g‘ri format'
        : 'Noto‘g‘ri format');
      return undefined;
    }

    setUsernameStatus('checking');
    setUsernameStatusText('Tekshirilmoqda...');
    const timeoutId = window.setTimeout(async () => {
      try {
        const isAvailable = await checkUsernameAvailability(normalized);
        if (requestId !== usernameCheckRef.current) return;
        setUsernameStatus(isAvailable ? 'available' : 'taken');
        setUsernameStatusText(isAvailable ? 'Bo‘sh ✓' : 'Band');
      } catch (error) {
        if (requestId !== usernameCheckRef.current) return;
        setUsernameStatus('error');
        setUsernameStatusText(error?.message || 'Tahallusni tekshirib bo‘lmadi');
      }
    }, 400);

    return () => window.clearTimeout(timeoutId);
  }, [setupUsername, isUsernameSheetOpen]);

  const handleSaveInitialUsername = async () => {
    const name = setupName.trim();
    if (!name) {
      setUsernameSaveError('Ismingizni kiriting');
      return;
    }

    const normalized = normalizeUsername(setupUsername);
    if (normalized && getUsernameFormatError(normalized)) {
      setUsernameStatus('invalid');
      setUsernameStatusText('Noto‘g‘ri format');
      return;
    }

    setIsSavingUsername(true);
    setUsernameSaveError('');
    try {
      const savedProfile = await saveUsernameProfile(name, normalized);
      const savedUsername = normalizeUsername(savedProfile?.tahallus);
      setUserData((current) => ({
        ...current,
        fullName: savedProfile?.ism
          || savedProfile?.full_name
          || name,
        username: savedUsername,
      }));
      setUsernameSheetDismissed(true);
    } catch (error) {
      const message = String(error?.message || '');
      setUsernameSaveError(
        /band|occupied|taken|exists/i.test(message)
          ? 'Bu tahallus band'
          : message || 'Profilni saqlab bo‘lmadi',
      );
    } finally {
      setIsSavingUsername(false);
    }
  };

  useEffect(() => {
    void preloadFaollikForSession();
  }, []);

  useEffect(() => {
    let active = true;
    loadProfileBackgroundState()
      .then((state) => {
        if (active) setProfileBackgroundState({ ...state, loading: false, error: '' });
      })
      .catch((error) => {
        console.error('Profil fonlari yuklanmadi:', error);
        if (active) {
          setProfileBackgroundState({
            selectedId: normalizeProfileBackgroundId(initialUserData?.selectedBackgroundId),
            ownedIds: [],
            pricesById: {},
            activeIds: [],
            loading: false,
            error: error.message,
          });
        }
      });

    return () => {
      active = false;
    };
  }, [profileExists, initialUserData?.profileId, initialUserData?.selectedBackgroundId]);

  const handleApplyProfileBackground = async (backgroundId) => {
    const savedId = await saveProfileBackground(backgroundId, profileBackgroundState.ownedIds);
    setProfileBackgroundState((current) => ({
      ...current,
      selectedId: savedId,
      error: '',
    }));
  };

  const handleRefreshProfileBackgrounds = async () => {
    try {
      const state = await loadProfileBackgroundState();
      setProfileBackgroundState({ ...state, loading: false, error: '' });
    } catch (error) {
      console.error('Profil fonlarini yangilab bo‘lmadi:', error);
    }
  };

  const handleBackgroundPurchased = (state) => {
    if (!state) return;
    setProfileBackgroundState((current) => ({
      ...current,
      selectedId: state.selectedId !== undefined ? state.selectedId : current.selectedId,
      ownedIds: Array.isArray(state.ownedIds)
        ? state.ownedIds
        : state.purchasedId !== undefined
          ? [...new Set([...current.ownedIds, state.purchasedId])]
          : current.ownedIds,
      pricesById: state.pricesById !== undefined ? state.pricesById : current.pricesById,
      activeIds: state.activeIds !== undefined ? state.activeIds : current.activeIds,
      error: '',
    }));
    void handleRefreshProfileBackgrounds();
  };

  useEffect(() => {
    let active = true;
    loadGiftsState()
      .then((state) => {
        if (active) setGiftsState({ ...state, loading: false, error: '' });
      })
      .catch((error) => {
        console.error('Hadyalar yuklanmadi:', error);
        if (active) {
          setGiftsState({
            pricesById: {},
            activeIds: [],
            ownedGifts: [],
            purchaseCounts: {},
            loading: false,
            error: error?.message || 'Hadyalarni yuklab bo‘lmadi.',
          });
        }
      });

    return () => {
      active = false;
    };
  }, []);

  const handleRefreshGifts = async () => {
    try {
      const state = await loadGiftsState();
      setGiftsState({ ...state, loading: false, error: '' });
    } catch (error) {
      console.error('Hadyalarni yangilab bo‘lmadi:', error);
    }
  };

  const handleGiftPurchased = (result) => {
    if (!result?.giftId) return;
    setGiftsState((current) => ({
      ...current,
      purchaseCounts: {
        ...current.purchaseCounts,
        [result.giftId]: (current.purchaseCounts?.[result.giftId] ?? 0) + 1,
      },
      ownedGifts: result.recipientRaqam == null
        ? [
          {
            hadya_id: result.giftId,
            sana: new Date().toISOString(),
            sovga: false,
            kimdan_ism: '',
            kimdan_tahallus: '',
          },
          ...current.ownedGifts,
        ]
        : current.ownedGifts,
      error: '',
    }));
    void handleRefreshGifts();
  };

  useEffect(() => {
    if (activeTab === 'profile') {
      void handleRefreshGifts();
    }
  }, [activeTab]);

  useEffect(() => {
    const handlePopState = () => {
      const pathname = window.location.pathname;
      if (pathname === '/quiz') {
        setQuizPath(true);
        activityPathRef.current = null;
        setActivityPath(null);
        setActiveTab('home');
        setHomeSubPage(null);
        return;
      }
      setQuizPath(false);
      if (isFaollikPath(pathname)) {
        activityPathRef.current = pathname;
        setActivityPath(pathname);
      } else if (activityPathRef.current) {
        activityPathRef.current = null;
        setActivityPath(null);
        setActiveTab('home');
        setHomeSubPage(null);
      }
    };
    window.addEventListener('popstate', handlePopState);
    return () => window.removeEventListener('popstate', handlePopState);
  }, []);

  useEffect(() => {
    document.documentElement.dataset.appTheme = appTheme;
    try {
      window.localStorage.setItem(APP_THEME_STORAGE_KEY, appTheme);
    } catch {
      // Theme remains active for this session when storage is unavailable.
    }
  }, [appTheme]);

  const scrollContainerRef = useRef(null);
  const prevTabRef = useRef(activeTab);
  const homeEnterFromLeftRef = useRef(false);

  if (prevTabRef.current !== activeTab) {
    homeEnterFromLeftRef.current = prevTabRef.current === 'profile' && activeTab === 'home';
    prevTabRef.current = activeTab;
  }

  // Tab yoki sub-page almashganda scrollni eng tepaga qaytarish (bir sahifaning scrolli boshqasiga ta'sir qilmasligi uchun)
  useEffect(() => {
    if (scrollContainerRef.current) {
      scrollContainerRef.current.scrollTop = 0;
    }
  }, [activeTab, homeSubPage, profileSubPage, activityPath, quizPath]);

  const handleTabChange = (tab) => {
    setActiveTab(tab);
    setHomeSubPage(null);
    setProfileSubPage('main');
    setIsLessonOpen(false);
    if (activityPathRef.current) {
      activityPathRef.current = null;
      setActivityPath(null);
      if (window.location.pathname !== '/home') {
        window.history.pushState(null, '', '/home');
      }
    }
  };

  const navigateHomeReplace = () => {
    window.history.replaceState(null, '', '/home');
    activityPathRef.current = null;
    setActivityPath(null);
    setQuizPath(false);
    setActiveTab('home');
    setHomeSubPage(null);
    setProfileSubPage('main');
  };

  const navigateActivity = (path) => {
    setQuizPath(false);
    const nextPath = isFaollikPath(path) ? path : null;
    const destination = nextPath || '/home';
    if (window.location.pathname !== destination) {
      window.history.pushState({ activityPath: nextPath }, '', destination);
    }
    activityPathRef.current = nextPath;
    setActivityPath(nextPath);
    setActiveTab('home');
    setHomeSubPage(null);
  };

  const navigateQuiz = () => {
    if (window.location.pathname !== '/quiz') {
      window.history.pushState(null, '', '/quiz');
    }
    setQuizPath(true);
    activityPathRef.current = null;
    setActivityPath(null);
    setActiveTab('home');
    setHomeSubPage(null);
  };

  const leaveQuiz = () => {
    if (window.location.pathname === '/quiz') {
      window.history.replaceState(null, '', '/home');
    }
    setQuizPath(false);
    setActiveTab('home');
    setHomeSubPage(null);
  };

  const continueReading = () => {
    navigateActivity('/home');
    setActiveTab('lessons');
    resumeReaderRef.current?.();
  };

  const [isLessonOpen, setIsLessonOpen] = useState(false);
  const [isResourcesGamesOpen, setIsResourcesGamesOpen] = useState(false);

  // Reader/quiz, resurslar o'yinlari va maxsus sub-sahifalarda pastki navbar yashiriladi.
  const isResourcesTab = activeTab === 'resources' || activeTab === 'more';
  const homeSubPageHidesBottomNav = activeTab === 'home' && [
    'suhbatlar',
    'support-chat',
    'referral-page',
    '/calendar',
    '/bilimdonlar',
    '/ranking',
    'magazin',
  ].includes(homeSubPage);
  const shouldHideBottomNav = isLessonOpen
    || quizPath
    || Boolean(activityPath)
    || (isResourcesTab && isResourcesGamesOpen)
    || homeSubPageHidesBottomNav
    || (activeTab === 'profile' && profileSubPage !== 'main');

  return (
    <div className="min-h-screen bg-[#F1F5F9] text-[#1E293B] flex justify-center selection:bg-[#E8B84B] selection:text-[#0D1117]">
      {/* ── ASOSIY SMARTFON KONTEYNERI ── */}
      <div className="w-full max-w-[430px] min-h-screen bg-white relative shadow-[0_10px_40px_rgba(0,0,0,0.08)] sm:border-x border-[#E2E8F0] flex flex-col overflow-x-hidden">

        {/* APP — barcha sahifalar mounted bo'lib turadi, faqat ko'rinishi o'zgaradi */}
        <>
          <main ref={scrollContainerRef} className={`flex-1 ${shouldHideBottomNav ? 'pb-0' : 'pb-20'} bg-white relative overflow-y-auto`}>

            {/* HOME */}
            <div key={`home-${activeTab}`} style={{ display: activeTab === 'home' && !activityPath && !quizPath ? 'block' : 'none' }} className={`page-transition book-page${homeEnterFromLeftRef.current ? ' page-transition-back' : ''}`}>
              <HomePage
                userData={userData}
                onNavigateTab={handleTabChange}
                activeSubPage={homeSubPage}
                setActiveSubPage={setHomeSubPage}
                profileBackgroundState={profileBackgroundState}
                onBackgroundPurchased={handleBackgroundPurchased}
                giftsState={giftsState}
                onGiftPurchased={handleGiftPurchased}
                onNavigateActivity={navigateActivity}
                onNavigateQuiz={navigateQuiz}
                onNavigatePremium={(intent) => {
                  if (intent?.promoCode) {
                    setPremiumLaunch({
                      token: Date.now(),
                      planId: intent.planId || '1oy',
                      promoCode: intent.promoCode,
                    });
                  }
                  setActiveTab('profile');
                  setProfileSubPage('premium');
                }}
              />
            </div>

            {/* LESSONS */}
            <div key={`lessons-${activeTab}`} style={{ display: activeTab === 'lessons' && !activityPath && !quizPath ? 'block' : 'none' }} className="page-transition book-page">
              <RoadmapPage
                onLevelOpenChange={setIsLessonOpen}
                resumeActionRef={resumeReaderRef}
                onNavigate={(dest) => {
                  if (dest === 'magazin') {
                    setActiveTab('home');
                    setHomeSubPage('magazin');
                    window.scrollTo({ top: 0, left: 0, behavior: 'instant' });
                  } else if (dest === 'ranking') {
                    setActiveTab('home');
                    setHomeSubPage('/ranking');
                    window.scrollTo({ top: 0, left: 0, behavior: 'instant' });
                  }
                }}
              />
            </div>

            {/* RESOURCES / MORE */}
            <div key={`resources-${activeTab}`} style={{ display: !activityPath && !quizPath && (activeTab === 'resources' || activeTab === 'more') ? 'block' : 'none' }} className="page-transition book-page">
              <ResourcesPage onGamesOpenChange={setIsResourcesGamesOpen} />
            </div>

            {/* PROFILE */}
            <div key={`profile-${activeTab}`} style={{ display: activeTab === 'profile' && !activityPath && !quizPath ? 'block' : 'none' }} className="page-transition book-page">
              <ProfilePage
                userData={userData}
                onUpdateUserData={setUserData}
                profileBackgroundState={profileBackgroundState}
                onApplyProfileBackground={handleApplyProfileBackground}
                giftsState={giftsState}
                currentPage={profileSubPage}
                setCurrentPage={setProfileSubPage}
                premiumLaunch={premiumLaunch}
                onNavigateHome={navigateHomeReplace}
                appTheme={appTheme}
                onAppThemeChange={setAppTheme}
                onLogout={onLogout}
              />
            </div>

            {activityPath && !quizPath && (
              <FaollikPage
                route={activityPath}
                onNavigate={navigateActivity}
                onContinueReading={continueReading}
              />
            )}

            {quizPath && <QuizPage onNavigateHome={leaveQuiz} />}

          </main>

          {!shouldHideBottomNav && (
            <BottomNav activeTab={activeTab} onTabChange={handleTabChange} />
          )}
        </>
        {isUsernameSheetOpen && createPortal(
          <div className="pointer-events-none fixed inset-0 z-[10000] flex items-end justify-center">
            <div className="pointer-events-auto fixed inset-0 bg-black/30 backdrop-blur-[2px]" />
            <div
              className="pointer-events-auto relative z-10 w-full max-w-[430px] rounded-t-[32px] border-t border-[#E2E8F0] bg-white px-5 pb-[calc(1.5rem+env(safe-area-inset-bottom))] pt-3 shadow-[0_-12px_40px_rgba(0,0,0,0.2)]"
              style={{ maxHeight: '85dvh', animation: 'gift-sheet-up 0.28s cubic-bezier(0.22,1,0.36,1) both' }}
            >
              <div className="mx-auto h-1 w-10 rounded-full bg-[#CBD5E1]" />
              <h2 className="mt-4 text-xl font-black text-[#0F172A]">Profilni to‘ldiring</h2>
              <p className="mt-1 text-xs text-[#64748B]">Ismingiz va takrorlanmas tahallusni kiriting</p>

              <div className="mt-4 space-y-3 overflow-y-auto" style={{ maxHeight: 'calc(85dvh - 180px)' }}>
                <div>
                  <label className="mb-1 block text-xs font-medium text-[#64748B]">Ismingiz</label>
                  <input
                    type="text"
                    value={setupName}
                    onChange={(event) => setSetupName(event.target.value)}
                    placeholder="Ismingiz"
                    autoComplete="name"
                    className="w-full rounded-xl border border-[#E2E8F0] bg-white px-4 py-3 text-sm text-[#0F172A] outline-none transition focus:border-[#E8B84B]"
                  />
                </div>

                <div>
                  <label className="mb-1 block text-xs font-medium text-[#64748B]">Tahallus <span className="text-[#94A3B8]">(ixtiyoriy)</span></label>
                  <div className="relative">
                    <span className="absolute left-4 top-1/2 -translate-y-1/2 text-sm font-bold text-[#64748B]">@</span>
                    <input
                      type="text"
                      value={setupUsername}
                      onChange={(event) => setSetupUsername(normalizeUsername(event.target.value))}
                      placeholder="Tahallus"
                      autoComplete="username"
                      maxLength={20}
                      className="w-full rounded-xl border border-[#E2E8F0] bg-white py-3 pl-8 pr-4 text-sm text-[#0F172A] outline-none transition focus:border-[#E8B84B]"
                    />
                  </div>
                  {usernameStatusText && (
                    <p
                      role="status"
                      className={`mt-1.5 text-xs font-bold ${usernameStatus === 'available'
                          ? 'text-emerald-600'
                          : usernameStatus === 'taken' || usernameStatus === 'invalid' || usernameStatus === 'error'
                            ? 'text-red-600'
                            : 'text-[#64748B]'
                        }`}
                    >
                      {usernameStatusText}
                    </p>
                  )}
                  {usernameSaveError && (
                    <p role="alert" className="mt-1.5 text-xs font-bold text-red-600">{usernameSaveError}</p>
                  )}
                </div>
              </div>

              <button
                type="button"
                onClick={handleSaveInitialUsername}
                disabled={
                  !setupName.trim()
                  || isSavingUsername
                  || ['checking', 'taken', 'invalid', 'error'].includes(usernameStatus)
                }
                className="mt-4 flex h-14 w-full items-center justify-center rounded-2xl bg-[#E8B84B] text-base font-black text-[#0C0F18] shadow-lg shadow-[#E8B84B]/20 transition active:scale-[0.98] disabled:cursor-not-allowed disabled:opacity-50"
              >
                {isSavingUsername ? 'Saqlanmoqda...' : 'Davom etish'}
              </button>
            </div>
          </div>,
          document.body
        )}
      </div>
    </div>
  );
}
