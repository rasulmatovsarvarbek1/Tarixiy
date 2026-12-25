import { createClient } from '@supabase/supabase-js';

const supabaseUrl = (import.meta.env.VITE_SUPABASE_URL || '').trim();
const supabaseAnonKey = (import.meta.env.VITE_SUPABASE_ANON_KEY || '').trim();
const REQUEST_TIMEOUT_MS = 8000;
const nativeFetch = globalThis.fetch.bind(globalThis);

export async function fetchWithTimeout(input, init = {}) {
  const requestSignal = typeof Request !== 'undefined' && input instanceof Request
    ? input.signal
    : null;
  const externalSignal = init.signal || requestSignal;
  const method = String(init.method || (
    typeof Request !== 'undefined' && input instanceof Request ? input.method : 'GET'
  )).toUpperCase();
  const attempts = method === 'GET' ? 2 : 1;

  for (let attempt = 0; attempt < attempts; attempt += 1) {
    if (externalSignal?.aborted) {
      throw new DOMException('So‘rov bekor qilindi.', 'AbortError');
    }

    const controller = new AbortController();
    let timedOut = false;
    const abortFromCaller = () => controller.abort();
    externalSignal?.addEventListener('abort', abortFromCaller, { once: true });
    const timeoutId = window.setTimeout(() => {
      timedOut = true;
      controller.abort();
    }, REQUEST_TIMEOUT_MS);

    try {
      const response = await nativeFetch(input, { ...init, signal: controller.signal });
      if (method === 'GET'
        && attempt + 1 < attempts
        && (response.status === 408 || response.status >= 500)) {
        continue;
      }
      return response;
    } catch (error) {
      if (externalSignal?.aborted && !timedOut) throw error;
      if (attempt + 1 === attempts) {
        if (timedOut) throw new Error('So‘rov 8 soniyada javob bermadi.');
        throw error;
      }
    } finally {
      window.clearTimeout(timeoutId);
      externalSignal?.removeEventListener('abort', abortFromCaller);
    }
  }

  throw new Error('So‘rov bajarilmadi.');
}

export const isSupabaseConfigured = Boolean(supabaseUrl && supabaseAnonKey);
export const supabase = isSupabaseConfigured
  ? createClient(supabaseUrl, supabaseAnonKey, {
    global: {
      fetch: fetchWithTimeout,
    },
    auth: {
      persistSession: true,
      autoRefreshToken: true,
      detectSessionInUrl: true,
    },
  })
  : null;

export function requireSupabase() {
  if (!supabase) {
    throw new Error('Supabase ulanishi sozlanmagan. VITE_SUPABASE_URL va VITE_SUPABASE_ANON_KEY qiymatlarini kiriting.');
  }
  return supabase;
}
