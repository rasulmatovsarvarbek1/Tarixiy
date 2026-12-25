import { supabase } from './supabase';
import { profileBackgrounds } from '../data/profileBackgrounds';

const freeBackgroundIds = profileBackgrounds
  .filter((background) => background.id < 10)
  .map((background) => background.id);
const validBackgroundIds = new Set(profileBackgrounds.map((background) => background.id));
const paidBackgroundIds = new Set(profileBackgrounds
  .filter((background) => background.id >= 10)
  .map((background) => background.id));

function getOwnedBackgroundStorageKey(userId) {
  return `tarixiy:owned-profile-backgrounds:${userId}`;
}

function readOwnedBackgroundIds(userId) {
  try {
    const stored = window.localStorage.getItem(getOwnedBackgroundStorageKey(userId));
    if (!stored) return [];
    const ids = JSON.parse(stored);
    if (!Array.isArray(ids)) throw new Error('Saqlangan fonlar ro‘yxati noto‘g‘ri.');
    return [...new Set(ids.map(Number).filter((id) => paidBackgroundIds.has(id)))];
  } catch (error) {
    console.warn('Sotib olingan fonlar ro‘yxatini o‘qib bo‘lmadi:', error);
    return [];
  }
}

function cacheOwnedBackgroundIds(userId, ids) {
  try {
    window.localStorage.setItem(
      getOwnedBackgroundStorageKey(userId),
      JSON.stringify([...new Set(ids.filter((id) => paidBackgroundIds.has(id)))]),
    );
  } catch (error) {
    console.error('Sotib olingan fonlar ro‘yxatini saqlab bo‘lmadi:', error);
  }
}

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
    return { selectedId: null, ownedIds: freeBackgroundIds };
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

  const ownedIds = readOwnedBackgroundIds(userId);
  if (storedSelectedId !== null && paidBackgroundIds.has(storedSelectedId)) {
    ownedIds.push(storedSelectedId);
  }
  return {
    selectedId: storedSelectedId,
    ownedIds: [...new Set([...freeBackgroundIds, ...ownedIds])],
  };
}

export async function saveProfileBackground(backgroundId, ownedIds = []) {
  if (!supabase) {
    throw new Error('Profil fonini akkountga saqlash uchun tizimga Supabase orqali kirish kerak.');
  }
  if (
    backgroundId !== null
    && (!Number.isInteger(backgroundId)
      || (!freeBackgroundIds.includes(backgroundId) && !ownedIds.includes(backgroundId)))
  ) {
    throw new Error('Bu profil fonini tanlash uchun avval sotib oling.');
  }

  const { error } = await supabase.rpc('fon_tanlash', { p_fon: backgroundId });
  if (error) {
    throw new Error(`Profil fonini saqlab bo‘lmadi: ${error.message}`);
  }
}

export async function purchaseProfileBackground(backgroundId) {
  if (!supabase) {
    throw new Error('Fon sotib olish uchun Supabase orqali tizimga kiring.');
  }
  if (!paidBackgroundIds.has(backgroundId)) {
    throw new Error('Noto‘g‘ri profil foni tanlandi.');
  }

  const userId = await getCurrentUserId();
  const { data, error } = await supabase.rpc('purchase_profile_background', {
    background_id: backgroundId,
  });
  if (error) {
    throw new Error(error.message || 'Profil fonini sotib olib bo‘lmadi.');
  }

  const result = Array.isArray(data) ? data[0] : data;
  const ownedIds = Array.isArray(result?.owned_ids)
    ? result.owned_ids.map(Number)
    : [...readOwnedBackgroundIds(userId), backgroundId];
  if (
    ownedIds.some((id) => !validBackgroundIds.has(id))
    || !ownedIds.includes(backgroundId)
  ) {
    throw new Error('Xarid natijasida fonlar ro‘yxati noto‘g‘ri qaytdi.');
  }

  const selectedId = result?.selected_id == null ? null : Number(result.selected_id);
  if (selectedId !== null && !validBackgroundIds.has(selectedId)) {
    throw new Error('Xarid natijasida tanlangan fon ID’si noto‘g‘ri qaytdi.');
  }
  cacheOwnedBackgroundIds(userId, ownedIds);
  return {
    selectedId,
    ownedIds: [...new Set([...freeBackgroundIds, ...ownedIds])],
  };
}
