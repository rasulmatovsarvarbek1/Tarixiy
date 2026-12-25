import { supabase } from './supabase';
import { profileBackgrounds } from '../data/profileBackgrounds';
import { updateHolatTanga } from './faollik';

const freeBackgroundIds = profileBackgrounds
  .filter((background) => background.id < 10)
  .map((background) => background.id);
const validBackgroundIds = new Set(profileBackgrounds.map((background) => background.id));
const paidBackgroundIds = new Set(profileBackgrounds
  .filter((background) => background.id >= 10)
  .map((background) => background.id));

function parseReturnedTanga(data) {
  const payload = Array.isArray(data) ? data[0] : data;
  if (payload === null || payload === undefined) return null;
  if (typeof payload === 'number' || typeof payload === 'string') {
    const trimmed = String(payload).trim();
    if (!trimmed) return null;
    const value = Number(trimmed);
    return Number.isFinite(value) && value >= 0 ? value : null;
  }
  if (typeof payload === 'object') {
    const candidate = payload.tanga
      ?? payload.yangi_tanga
      ?? payload.new_balance
      ?? payload.fon_sotib_olish;
    if (candidate === null || candidate === undefined || candidate === '') return null;
    const value = Number(candidate);
    return Number.isFinite(value) && value >= 0 ? value : null;
  }
  return null;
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
    return {
      selectedId: null,
      ownedIds: freeBackgroundIds,
      pricesById: {},
      activeIds: [],
    };
  }

  const userId = await getCurrentUserId();
  const [profileRes, fonlarRes, ownedRes] = await Promise.all([
    supabase
      .from('profillar')
      .select('tanlangan_fon')
      .eq('user_id', userId)
      .maybeSingle(),
    supabase
      .from('fonlar')
      .select('id, narx, faol'),
    supabase
      .from('sotib_olingan_fonlar')
      .select('fon_id'),
  ]);

  if (profileRes.error) {
    throw new Error(`Profil fonlarini yuklab bo‘lmadi: ${profileRes.error.message}`);
  }
  if (fonlarRes.error) {
    throw new Error(`Fon narxlarini yuklab bo‘lmadi: ${fonlarRes.error.message}`);
  }
  if (ownedRes.error) {
    throw new Error(`Sotib olingan fonlarni yuklab bo‘lmadi: ${ownedRes.error.message}`);
  }

  const storedSelectedId = profileRes.data?.tanlangan_fon == null
    ? null
    : Number(profileRes.data.tanlangan_fon);
  if (
    storedSelectedId !== null
    && (!Number.isInteger(storedSelectedId) || !validBackgroundIds.has(storedSelectedId))
  ) {
    throw new Error('Profil fonlari server javobida yaroqsiz ID bor.');
  }

  const pricesById = {};
  const activeIds = [];
  for (const row of fonlarRes.data || []) {
    const id = Number(row?.id);
    if (!Number.isInteger(id) || !paidBackgroundIds.has(id)) continue;
    const price = Number(row?.narx);
    if (Number.isFinite(price) && price >= 0) {
      pricesById[id] = price;
    }
    if (row?.faol === true) {
      activeIds.push(id);
    }
  }

  const purchasedIds = [];
  for (const row of ownedRes.data || []) {
    const id = Number(row?.fon_id);
    if (Number.isInteger(id) && paidBackgroundIds.has(id)) {
      purchasedIds.push(id);
    }
  }

  return {
    selectedId: storedSelectedId,
    ownedIds: [...new Set([...freeBackgroundIds, ...purchasedIds])],
    pricesById,
    activeIds: [...new Set(activeIds)],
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

  const pFon = backgroundId === null ? null : String(backgroundId);
  const { error } = await supabase.rpc('fon_tanlash', { p_fon: pFon });
  if (error) {
    throw new Error(`Profil fonini saqlab bo‘lmadi: ${error.message}`);
  }
}

export async function purchaseProfileBackground(backgroundId) {
  if (!supabase) {
    throw new Error('Fon sotib olish uchun Supabase orqali tizimga kiring.');
  }
  const id = Number(backgroundId);
  if (!Number.isInteger(id) || !paidBackgroundIds.has(id)) {
    throw new Error('Noto‘g‘ri profil foni tanlandi.');
  }

  await getCurrentUserId();
  const { data, error } = await supabase.rpc('fon_sotib_olish', {
    p_fon: String(id),
  });
  if (error) {
    throw new Error(error.message || 'Profil fonini sotib olib bo‘lmadi.');
  }

  const tanga = parseReturnedTanga(data);
  if (tanga !== null) {
    updateHolatTanga(tanga);
  }

  return {
    purchasedId: id,
    tanga,
  };
}
