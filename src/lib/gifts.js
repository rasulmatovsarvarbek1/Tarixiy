import { supabase } from './supabase';
import { updateHolatTanga } from './faollik';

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
      ?? payload.hadya_sotib_olish;
    if (candidate === null || candidate === undefined || candidate === '') return null;
    const value = Number(candidate);
    return Number.isFinite(value) && value >= 0 ? value : null;
  }
  return null;
}

function normalizeMyGifts(data) {
  const payload = Array.isArray(data) ? data[0] : data;
  const rawList = Array.isArray(payload?.hadyalar) ? payload.hadyalar : [];
  const rawCounts = payload?.xarid_soni && typeof payload.xarid_soni === 'object'
    ? payload.xarid_soni
    : {};

  const ownedGifts = rawList
    .filter((item) => item && typeof item === 'object' && item.hadya_id)
    .map((item) => ({
      hadya_id: String(item.hadya_id),
      sana: item.sana ?? null,
      sovga: Boolean(item.sovga),
      kimdan_ism: item.kimdan_ism ? String(item.kimdan_ism) : '',
      kimdan_tahallus: item.kimdan_tahallus ? String(item.kimdan_tahallus) : '',
    }));

  const purchaseCounts = {};
  for (const [id, value] of Object.entries(rawCounts)) {
    const count = Number(value);
    if (Number.isFinite(count) && count >= 0) {
      purchaseCounts[String(id)] = count;
    }
  }

  return { ownedGifts, purchaseCounts };
}

async function ensureAuthenticated() {
  if (!supabase) throw new Error('Supabase ulanishi sozlanmagan.');
  const { data, error } = await supabase.auth.getSession();
  if (error) throw new Error(error.message || 'Sessiyani tekshirib bo‘lmadi.');
  if (!data.session?.user?.id) throw new Error('Hadyalarni ko‘rish uchun tizimga kiring.');
  return data.session.user.id;
}

export async function loadMyGifts() {
  if (!supabase) {
    return { ownedGifts: [], purchaseCounts: {} };
  }
  await ensureAuthenticated();
  const { data, error } = await supabase.rpc('mening_hadyalarim');
  if (error) {
    throw new Error(error.message || 'Hadyalaringizni yuklab bo‘lmadi.');
  }
  return normalizeMyGifts(data);
}

export async function loadGiftsState() {
  if (!supabase) {
    return {
      pricesById: {},
      activeIds: [],
      ownedGifts: [],
      purchaseCounts: {},
    };
  }

  await ensureAuthenticated();
  const [catalogRes, myGiftsRes] = await Promise.all([
    supabase
      .from('hadyalar')
      .select('id,narx')
      .eq('faol', true),
    supabase.rpc('mening_hadyalarim'),
  ]);

  if (catalogRes.error) {
    throw new Error(catalogRes.error.message || 'Hadya narxlarini yuklab bo‘lmadi.');
  }
  if (myGiftsRes.error) {
    throw new Error(myGiftsRes.error.message || 'Hadyalaringizni yuklab bo‘lmadi.');
  }

  const pricesById = {};
  const activeIds = [];
  for (const row of catalogRes.data || []) {
    if (!row?.id) continue;
    const id = String(row.id);
    const price = Number(row.narx);
    if (Number.isFinite(price) && price >= 0) {
      pricesById[id] = price;
    }
    activeIds.push(id);
  }

  const { ownedGifts, purchaseCounts } = normalizeMyGifts(myGiftsRes.data);

  return {
    pricesById,
    activeIds: [...new Set(activeIds)],
    ownedGifts,
    purchaseCounts,
  };
}

export async function findGiftRecipient(query) {
  if (!supabase) {
    throw new Error('Foydalanuvchini qidirish uchun Supabase ulanishi kerak.');
  }
  await ensureAuthenticated();
  const trimmed = String(query || '').trim().replace(/^@+/, '').trim();
  if (!trimmed) {
    throw new Error('ID yoki tahallus kiriting.');
  }

  const { data, error } = await supabase.rpc('foydalanuvchi_topish', {
    p_qidiruv: trimmed,
  });
  if (error) {
    throw new Error(error.message || 'Foydalanuvchini qidirib bo‘lmadi.');
  }

  const user = Array.isArray(data) ? data[0] : data;
  if (!user || typeof user !== 'object' || user.raqam == null) {
    return null;
  }

  return {
    raqam: user.raqam,
    ism: user.ism ? String(user.ism) : '',
    tahallus: user.tahallus ? String(user.tahallus) : '',
    avatar_url: user.avatar_url ? String(user.avatar_url) : '',
  };
}

export async function purchaseGift(giftId, recipientRaqam = null) {
  if (!supabase) {
    throw new Error('Hadya sotib olish uchun Supabase orqali tizimga kiring.');
  }
  const id = String(giftId || '').trim();
  if (!id) {
    throw new Error('Noto‘g‘ri hadya tanlandi.');
  }

  await ensureAuthenticated();
  const { data, error } = await supabase.rpc('hadya_sotib_olish', {
    p_hadya: id,
    p_raqam: recipientRaqam == null ? null : recipientRaqam,
  });
  if (error) {
    throw new Error(error.message || 'Hadyani sotib olib bo‘lmadi.');
  }

  const tanga = parseReturnedTanga(data);
  if (tanga !== null) {
    updateHolatTanga(tanga);
  }

  return {
    giftId: id,
    recipientRaqam: recipientRaqam == null ? null : recipientRaqam,
    tanga,
  };
}
