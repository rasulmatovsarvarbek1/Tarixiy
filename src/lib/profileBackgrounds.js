import { supabase } from './supabase';
import { profileBackgrounds } from '../data/profileBackgrounds';

export async function loadProfileBackgroundState() {
  if (!supabase) {
    return { selectedId: null, ownedIds: profileBackgrounds.filter((background) => background.id < 10).map((background) => background.id) };
  }

  const { data, error } = await supabase.auth.getUser();
  if (error) {
    throw new Error(`Profil fonlarini yuklab bo‘lmadi: ${error.message}`);
  }

  const metadata = data?.user?.user_metadata || {};
  const storedOwnedIds = Array.isArray(metadata.owned_profile_background_ids)
    ? metadata.owned_profile_background_ids.map(Number)
    : [];
  const storedSelectedId = metadata.selected_profile_background_id === null
    || metadata.selected_profile_background_id === undefined
    ? null
    : Number(metadata.selected_profile_background_id);

  const freeIds = profileBackgrounds
    .filter((background) => background.id < 10)
    .map((background) => background.id);
  const ownedIds = [...new Set([...freeIds, ...storedOwnedIds])];
  const validBackgroundIds = new Set(profileBackgrounds.map((background) => background.id));
  const selectedId = storedSelectedId;
  if (
    (selectedId !== null && (!Number.isInteger(selectedId) || !validBackgroundIds.has(selectedId)))
    || ownedIds.some((id) => !Number.isInteger(id) || !validBackgroundIds.has(id))
  ) {
    throw new Error('Profil fonlari server javobida yaroqsiz ID bor.');
  }

  return {
    selectedId,
    ownedIds,
  };
}

export async function saveProfileBackground(backgroundId) {
  if (!supabase) {
    throw new Error('Profil fonini akkountga saqlash uchun tizimga Supabase orqali kirish kerak.');
  }
  const background = profileBackgrounds.find((item) => item.id === backgroundId);
  if (!background) {
    throw new Error('Noto‘g‘ri profil foni tanlandi.');
  }

  const { data, error: userError } = await supabase.auth.getUser();
  if (userError) {
    throw new Error(`Profil fonini saqlab bo‘lmadi: ${userError.message}`);
  }

  const metadata = data?.user?.user_metadata || {};
  const storedOwnedIds = Array.isArray(metadata.owned_profile_background_ids)
    ? metadata.owned_profile_background_ids.map(Number)
    : [];
  const freeIds = profileBackgrounds
    .filter((item) => item.id < 10)
    .map((item) => item.id);
  const ownedIds = [...new Set([...freeIds, ...storedOwnedIds])];

  if (!ownedIds.includes(backgroundId)) {
    throw new Error('Bu profil foni hali sotib olinmagan.');
  }

  const { error } = await supabase.auth.updateUser({
    data: {
      ...metadata,
      selected_profile_background_id: backgroundId,
      owned_profile_background_ids: storedOwnedIds,
    },
  });
  if (error) {
    throw new Error(`Profil fonini saqlab bo‘lmadi: ${error.message}`);
  }
}

export async function purchaseProfileBackground(backgroundId) {
  if (!supabase) {
    throw new Error('Xarid uchun tizimga Supabase orqali kirish kerak.');
  }

  const background = profileBackgrounds.find((item) => item.id === backgroundId);
  if (!background || background.id < 10) {
    throw new Error('Bu profil fonini sotib olib bo‘lmaydi.');
  }

  const { data, error } = await supabase.rpc('purchase_profile_background', {
    background_id: backgroundId,
  });
  if (error) {
    throw new Error(error.message || 'Profil fonini sotib olib bo‘lmadi.');
  }

  const result = Array.isArray(data) ? data[0] : data;
  if (result?.owned_ids) {
    return {
      selectedId: result.selected_id === null || result.selected_id === undefined
        ? null
        : Number(result.selected_id),
      ownedIds: result.owned_ids.map(Number),
    };
  }

  return loadProfileBackgroundState();
}
