import { useSyncExternalStore } from 'react';
import { getFaollikSnapshot, subscribeToFaollik } from './faollik';

function readStat(value) {
  if (value === null || value === undefined || value === '') return null;
  const number = Number(value);
  return Number.isFinite(number) ? number : null;
}

export function useAccountStats() {
  const snapshot = useSyncExternalStore(
    subscribeToFaollik,
    getFaollikSnapshot,
    getFaollikSnapshot,
  );
  const tanga = readStat(snapshot.holat?.tanga);
  const xp = readStat(snapshot.holat?.xp);
  const hasStats = tanga !== null && xp !== null;
  const loading = snapshot.holatLoading
    || (!hasStats && snapshot.authenticated !== false && !snapshot.error);

  return {
    snapshot,
    holat: snapshot.holat,
    tanga,
    xp,
    loading,
    error: snapshot.error,
  };
}
