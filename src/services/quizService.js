import { requireSupabase } from '../lib/supabase';

const SESSION_KEY = 'tarixiy:quiz-session';
const EXAM_STATUS_CONCURRENCY = 4;
const examStatusCache = new Map();
const examStatusRequests = new Map();
const examStatusQueue = [];
let activeExamStatusRequests = 0;
let examStatusGeneration = 0;

function runExamStatusQueue() {
  while (activeExamStatusRequests < EXAM_STATUS_CONCURRENCY && examStatusQueue.length) {
    const request = examStatusQueue.shift();
    activeExamStatusRequests += 1;
    Promise.resolve()
      .then(() => request.client.rpc('imtihon_holati', { p_level_id: request.levelId }))
      .then(({ data, error }) => {
        if (error) throw error;
        if (request.generation === examStatusGeneration) {
          examStatusCache.set(request.cacheKey, { data });
        }
        request.resolve(data);
      })
      .catch((error) => {
        if (request.generation === examStatusGeneration) {
          examStatusCache.set(request.cacheKey, { error });
        }
        request.reject(error);
      })
      .finally(() => {
        activeExamStatusRequests -= 1;
        if (examStatusRequests.get(request.requestKey) === request.promise) {
          examStatusRequests.delete(request.requestKey);
        }
        runExamStatusQueue();
      });
  }
}

export function getStoredQuizSession() {
  try {
    return window.sessionStorage.getItem(SESSION_KEY);
  } catch {
    return null;
  }
}

export function storeQuizSession(sessionId) {
  if (!sessionId) return;
  window.sessionStorage.setItem(SESSION_KEY, String(sessionId));
}

export function clearQuizSession() {
  window.sessionStorage.removeItem(SESSION_KEY);
}

async function rpc(name, args) {
  const client = requireSupabase();
  const { data, error } = await client.rpc(name, args);
  if (error) throw error;
  return data;
}

export function testBoshlash({ tur, darsId = null, levelId = null }) {
  return rpc('test_boshlash', {
    p_tur: tur,
    p_dars_id: darsId,
    p_level_id: levelId,
  });
}

export function testHolat(sessiyaId) {
  return rpc('test_holat', { p_sessiya_id: sessiyaId });
}

export function testJavob({ sessiyaId, savolId, variant }) {
  return rpc('test_javob', {
    p_sessiya_id: sessiyaId,
    p_savol_id: savolId,
    p_variant: variant,
  });
}

export function testTugat(sessiyaId) {
  return rpc('test_tugat', { p_sessiya_id: sessiyaId });
}

export function imtihonHolati(levelId) {
  return (async () => {
    const client = requireSupabase();
    const { data: sessionData, error: sessionError } = await client.auth.getSession();
    if (sessionError) throw sessionError;

    const generation = examStatusGeneration;
    const userId = sessionData.session?.user?.id || 'anonymous';
    const cacheKey = `${generation}:${userId}:${levelId}`;
    const cached = examStatusCache.get(cacheKey);
    if (cached) {
      if (cached.error) throw cached.error;
      return cached.data;
    }

    const existingRequest = examStatusRequests.get(cacheKey);
    if (existingRequest) return existingRequest;

    let resolveRequest;
    let rejectRequest;
    const promise = new Promise((resolve, reject) => {
      resolveRequest = resolve;
      rejectRequest = reject;
    });
    examStatusRequests.set(cacheKey, promise);
    examStatusQueue.push({
      client,
      levelId,
      generation,
      cacheKey,
      requestKey: cacheKey,
      promise,
      resolve: resolveRequest,
      reject: rejectRequest,
    });
    runExamStatusQueue();
    return promise;
  })();
}

export function clearExamStatusCache() {
  examStatusGeneration += 1;
  examStatusCache.clear();
  examStatusQueue.splice(0).forEach((request) => {
    if (examStatusRequests.get(request.requestKey) === request.promise) {
      examStatusRequests.delete(request.requestKey);
    }
    request.resolve(null);
  });
}

export function kunlikTestHolati() {
  return rpc('kunlik_test_holati');
}
