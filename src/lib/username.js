import { supabase } from './supabase';

export function normalizeUsername(value = '') {
  return String(value)
    .trim()
    .replace(/^@+/, '')
    .toLowerCase();
}

export function getUsernameFormatError(value = '') {
  const normalized = normalizeUsername(value);
  if (!normalized) return null;
  if (!/^[a-z][a-z0-9_]{3,19}$/.test(normalized)) {
    return '4-20 belgi; lotin harfi bilan boshlang';
  }
  if (/^user\d+$/i.test(normalized)) {
    return 'Bu nom avtomatik beriladi';
  }
  return null;
}

export async function checkUsernameAvailability(value) {
  if (!supabase) {
    throw new Error('Tahallusni tekshirish uchun Supabase ulanishi kerak');
  }
  const normalized = normalizeUsername(value);
  const { data, error } = await supabase.rpc('tahallus_tekshir', {
    p_tahallus: normalized,
  });
  if (error) throw error;
  return Boolean(data);
}

export async function saveUsernameProfile(fullName, username) {
  if (!supabase) {
    throw new Error('Profilni saqlash uchun Supabase ulanishi kerak');
  }
  const { data, error } = await supabase.rpc('profil_saqlash', {
    p_ism: String(fullName).trim(),
    p_tahallus: normalizeUsername(username),
  });
  if (error) throw error;
  return Array.isArray(data) ? data[0] : data;
}
