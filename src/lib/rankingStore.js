import { supabase } from './supabase';

let accountId = null;
let requestId = 0;
let inFlight = null;
let controller = null;
let snapshot = { data: null, loading: false, refreshing: false, error: '' };
const listeners = new Set();

function publish(next) {
  snapshot = next;
  listeners.forEach((listener) => listener());
}

export function getRankingSnapshot() {
  return snapshot;
}

export function subscribeToRanking(listener) {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

export function setRankingAccount(nextAccountId) {
  const next = nextAccountId || null;
  if (accountId === next) return;
  accountId = next;
  requestId += 1;
  controller?.abort();
  controller = null;
  inFlight = null;
  publish({ data: null, loading: false, refreshing: false, error: '' });
}

export function clearRankingCache() {
  accountId = null;
  requestId += 1;
  controller?.abort();
  controller = null;
  inFlight = null;
  publish({ data: null, loading: false, refreshing: false, error: '' });
}

function parseRankingResponse(value) {
  if (!value || typeof value !== 'object' || Array.isArray(value) || !Array.isArray(value.top)) {
    throw new Error('Reyting javobi noto‘g‘ri formatda keldi.');
  }
  if (typeof value.qatnashchilar !== 'number' || !Number.isSafeInteger(value.qatnashchilar) || value.qatnashchilar < 0) {
    throw new Error('Reyting qatnashchilari soni noto‘g‘ri.');
  }
  const top = value.top.slice(0, 50).map((entry) => {
    if (!entry || typeof entry.ism !== 'string' || !Number.isSafeInteger(entry.orin) || entry.orin < 1 || !Number.isFinite(entry.xp) || entry.xp < 0) {
      throw new Error('Reyting ishtirokchisi ma’lumotlari noto‘g‘ri.');
    }
    return {
      orin: entry.orin,
      raqam: entry.raqam ?? null,
      ism: entry.ism,
      tahallus: typeof entry.tahallus === 'string' && entry.tahallus.trim() ? entry.tahallus.trim() : null,
      avatar_url: typeof entry.avatar_url === 'string' && entry.avatar_url ? entry.avatar_url : null,
      premium: entry.premium === true,
      xp: entry.xp,
      men: entry.men === true,
    };
  });
  let mening = null;
  if (value.mening != null) {
    if (!Number.isSafeInteger(value.mening.orin) || value.mening.orin < 1 || !Number.isFinite(value.mening.xp) || value.mening.xp < 0) {
      throw new Error('Shaxsiy reyting ma’lumotlari noto‘g‘ri.');
    }
    mening = { orin: value.mening.orin, xp: value.mening.xp };
  }
  return { tugash: value.tugash, participants: value.qatnashchilar, top, mening };
}

function preloadTopAvatars(data) {
  if (typeof Image === 'undefined') return;
  data.top.slice(0, 3).forEach(({ avatar_url }) => {
    if (!avatar_url) return;
    const image = new Image();
    image.decoding = 'async';
    image.src = avatar_url;
  });
}

export function loadRanking({ refresh = false } = {}) {
  if (!refresh && snapshot.data) return Promise.resolve(snapshot.data);
  if (inFlight) return inFlight;

  const currentRequestId = ++requestId;
  controller = new AbortController();
  publish({
    data: snapshot.data,
    loading: !snapshot.data,
    refreshing: Boolean(snapshot.data),
    error: '',
  });

  inFlight = (async () => {
    try {
      if (!supabase) throw new Error('Supabase ulanishi sozlanmagan.');
      const { data, error } = await supabase
        .rpc('reyting_olish', { p_davr: 'mavsum' })
        .abortSignal(controller.signal);
      if (error) throw error;
      if (currentRequestId !== requestId) return null;
      const ranking = parseRankingResponse(data);
      preloadTopAvatars(ranking);
      publish({ data: ranking, loading: false, refreshing: false, error: '' });
      return ranking;
    } catch (error) {
      if (currentRequestId !== requestId) return null;
      const message = error?.message || 'Reytingni yuklab bo‘lmadi.';
      console.error('Reyting ma’lumotlarini yuklab bo‘lmadi:', error);
      publish({ data: snapshot.data, loading: false, refreshing: false, error: message });
      return null;
    } finally {
      if (currentRequestId === requestId) {
        inFlight = null;
        controller = null;
      }
    }
  })();
  return inFlight;
}
