const DEBUG_STORAGE_KEY = 'tarixiy:load-debug';
const STEP_NAMES = ['getSession', 'profiles', 'admins', 'lessons', 'levels', 'saved_highlights'];
const STEP_LABELS = {
  getSession: 'getSession',
  profiles: 'Profillar',
  admins: 'Admins',
  lessons: 'Lessons',
  levels: 'Levels',
  saved_highlights: 'Saved highlights',
};

let debugEnabled = false;
if (typeof window !== 'undefined') {
  try {
    if (new URLSearchParams(window.location.search).get('debug') === '1') {
      window.sessionStorage.setItem(DEBUG_STORAGE_KEY, '1');
    }
    debugEnabled = window.sessionStorage.getItem(DEBUG_STORAGE_KEY) === '1';
  } catch (error) {
    console.warn('Diagnostika belgisini saqlab bo‘lmadi:', error);
  }
}

const listeners = new Set();
let snapshot = {
  steps: Object.fromEntries(STEP_NAMES.map((name) => [name, {
    name,
    label: STEP_LABELS[name],
    status: 'kutilmoqda',
    durationMs: 0,
    startedAt: null,
    error: '',
  }])),
  hasSession: null,
  expiresAt: null,
};

function notify() {
  listeners.forEach((listener) => listener());
}

function updateStep(name, changes) {
  snapshot = {
    ...snapshot,
    steps: {
      ...snapshot.steps,
      [name]: {
        ...snapshot.steps[name],
        ...changes,
      },
    },
  };
  notify();
}

function safeErrorMessage(error) {
  let message = error instanceof Error ? error.message : String(error || 'Noma’lum xato');
  message = message
    .replace(/\beyJ[a-zA-Z0-9_-]+\.[a-zA-Z0-9_-]+\.[a-zA-Z0-9_-]+\b/g, '[yashirilgan]')
    .replace(/\bBearer\s+[^\s,;]+/gi, 'Bearer [yashirilgan]')
    .replace(/\b(?:sb_secret_|sb_publishable_)[a-zA-Z0-9_-]+\b/g, '[yashirilgan]')
    .replace(/([?&](?:token|token_hash|key|apikey|access_token|refresh_token)=)[^&\s]+/gi, '$1[yashirilgan]')
    .replace(/\b(token|token_hash|access_token|refresh_token|apikey|api_key|key|phone|telefon|authorization)\b\s*[:=]\s*[^\s,;]+/gi, '$1=[yashirilgan]')
    .replace(/\+?\d[\d\s().-]{7,}\d/g, '[yashirilgan]');
  return message.slice(0, 500);
}

export function isLoadDebugEnabled() {
  return debugEnabled;
}

export function subscribeToLoadDiagnostics(listener) {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

export function getLoadDiagnosticsSnapshot() {
  return snapshot;
}

export async function trackLoadStep(name, action) {
  const step = snapshot.steps[name];
  if (!step) return action();
  const startedAt = Date.now();
  updateStep(name, {
    status: 'kutilmoqda',
    durationMs: 0,
    startedAt,
    error: '',
  });

  try {
    const result = await action();
    updateStep(name, {
      status: 'tayyor',
      durationMs: Date.now() - startedAt,
      startedAt: null,
    });
    return result;
  } catch (error) {
    updateStep(name, {
      status: 'xato',
      durationMs: Date.now() - startedAt,
      startedAt: null,
      error: safeErrorMessage(error),
    });
    throw error;
  }
}

export function setLoadDiagnosticSession(session) {
  snapshot = {
    ...snapshot,
    hasSession: Boolean(session),
    expiresAt: session?.expires_at
      ? new Date(session.expires_at * 1000).toISOString()
      : null,
  };
  notify();
}

export function getLoadDiagnosticsText(now = Date.now()) {
  const steps = Object.values(snapshot.steps).map((step) => ({
    qadam: step.label,
    holat: step.status,
    ms: step.startedAt ? now - step.startedAt : step.durationMs,
    xato: step.error || undefined,
  }));
  return JSON.stringify({
    sessiya: snapshot.hasSession === null ? 'tekshirilmagan' : snapshot.hasSession ? 'bor' : 'yo‘q',
    muddatiTugaydi: snapshot.expiresAt,
    userAgent: typeof navigator === 'undefined' ? '' : navigator.userAgent,
    onLine: typeof navigator === 'undefined' ? null : navigator.onLine,
    qadamlar: steps,
  }, null, 2);
}
