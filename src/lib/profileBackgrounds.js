import { supabase } from './supabase';
import { profileBackgrounds } from '../data/profileBackgrounds';

const freeBackgroundIds = profileBackgrounds
  .filter((background) => background.id < 10)
  .map((background) => background.id);
const validBackgroundIds = new Set(profileBackgrounds.map((background) => background.id));

async function getCurrentUserId() {
  if (!supabase) throw new Error('Supabase ulanishi sozlanmagan.');
  const { data, error } = await supabase.auth.getSession();
  if (error) throw new Error(`Profil fonlarini yuklab bo‘lmadi: ${error.message}`);
  const userId = data.session?.user?.id;
  if (!userId) throw new Error('Profil fonlarini ko‘rish uchun tizimga kiring.');
  return userId;
}

export async function loadProfileBackgroundState() {
  if (!supabase) {
    return { selectedId: null };
  }

  const userId = await getCurrentUserId();
  const { data, error } = await supabase
    .from('profillar')
    .select('tanlangan_fon')
    .eq('user_id', userId)
    .maybeSingle();
  if (error) {
    throw new Error(`Profil fonlarini yuklab bo‘lmadi: ${error.message}`);
  }

  const storedSelectedId = data?.tanlangan_fon == null
    ? null
    : Number(data.tanlangan_fon);
  if (
    storedSelectedId !== null
    && (!Number.isInteger(storedSelectedId) || !validBackgroundIds.has(storedSelectedId))
  ) {
    throw new Error('Profil fonlari server javobida yaroqsiz ID bor.');
  }

  return { selectedId: storedSelectedId };
}

export async function saveProfileBackground(backgroundId) {
  if (!supabase) {
    throw new Error('Profil fonini akkountga saqlash uchun tizimga Supabase orqali kirish kerak.');
  }
  if (
    backgroundId !== null
    && (!Number.isInteger(backgroundId)
      || !freeBackgroundIds.includes(backgroundId))
  ) {
    throw new Error('Faqat bepul profil fonlarini tanlash mumkin.');
  }

  const { error } = await supabase.rpc('fon_tanlash', { p_fon: backgroundId });
  if (error) {
    throw new Error(`Profil fonini saqlab bo‘lmadi: ${error.message}`);
  }
}
