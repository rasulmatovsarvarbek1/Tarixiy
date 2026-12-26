import React, { useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import {
  ArrowLeft,
  Gift,
  GraduationCap,
  RefreshCw,
  UserX,
} from 'lucide-react';
import { supabase } from '../lib/supabase';
import { useLanguage } from '../lib/language';
import { resolveProfileBackground } from '../data/profileBackgrounds';
import { giftsById } from '../data/giftsData';
import '../styles/giftAnimations.css';

function parseProfileResponse(data) {
  const payload = Array.isArray(data) ? data[0] : data;
  if (!payload || typeof payload !== 'object' || payload.raqam == null) {
    return null;
  }

  const gifts = Array.isArray(payload.hadyalar)
    ? payload.hadyalar
      .filter((item) => item && typeof item === 'object' && item.hadya_id)
      .map((item) => ({
        hadya_id: String(item.hadya_id),
        soni: Number.isFinite(Number(item.soni)) && Number(item.soni) > 0
          ? Number(item.soni)
          : 1,
      }))
    : [];

  return {
    raqam: payload.raqam,
    ism: typeof payload.ism === 'string' ? payload.ism.trim() : '',
    tahallus: typeof payload.tahallus === 'string' ? payload.tahallus.trim() : '',
    avatar_url: typeof payload.avatar_url === 'string' ? payload.avatar_url.trim() : '',
    tanlangan_fon: payload.tanlangan_fon == null ? null : String(payload.tanlangan_fon),
    sinf: payload.sinf ?? null,
    yonalish: typeof payload.yonalish === 'string' ? payload.yonalish.trim() : '',
    men: payload.men === true,
    hadyalar: gifts,
  };
}

function PublicProfileSkeleton({ onBack, t }) {
  return (
    <div aria-busy="true" aria-label={t('Yuklanmoqda')} className="relative flex min-h-[100dvh] w-full max-w-[430px] flex-col bg-white">
      <div className="flex items-center justify-between px-4 sm:px-5 pt-8 sm:pt-10 pb-4">
        <button
          type="button"
          onClick={onBack}
          aria-label={t('Orqaga')}
          className="flex h-9 w-9 sm:h-10 sm:w-10 items-center justify-center rounded-xl border border-[#E2E8F0] bg-[#F8FAFC] text-[#1E293B] shadow-sm transition active:scale-95 cursor-pointer"
        >
          <ArrowLeft className="h-4 w-4 sm:h-5 sm:w-5" />
        </button>
        <div className="h-5 w-20 animate-pulse rounded bg-[#E2E8F0]" />
        <div className="h-9 w-9 sm:h-10 sm:w-10" />
      </div>

      <div className="px-4 sm:px-5 pt-2">
        <div className="h-16 w-16 sm:h-20 sm:w-20 animate-pulse rounded-full bg-[#E2E8F0]" />
        <div className="mt-4 h-7 w-40 animate-pulse rounded bg-[#E2E8F0]" />
        <div className="mt-2 h-4 w-32 animate-pulse rounded bg-[#F1F5F9]" />
        <div className="mt-3 h-6 w-20 animate-pulse rounded-full bg-[#F1F5F9]" />
      </div>

      <div className="mt-7 px-4 sm:px-5">
        <div className="mb-3 h-5 w-24 animate-pulse rounded bg-[#E2E8F0]" />
        <div className="grid grid-cols-3 gap-2.5">
          {[0, 1, 2].map((item) => (
            <div key={item} className="flex flex-col items-center rounded-2xl border border-[#E2E8F0] bg-[#F8FAFC] p-2.5">
              <div className="h-16 w-16 animate-pulse rounded-xl bg-[#E2E8F0]" />
              <div className="mt-2 h-3 w-12 animate-pulse rounded bg-[#E2E8F0]" />
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}

export default function PublicProfilePage({ raqam, onBack }) {
  const { t } = useLanguage();
  const [retryToken, setRetryToken] = useState(0);
  const [avatarFailed, setAvatarFailed] = useState(false);
  const [state, setState] = useState({
    status: 'loading', // 'loading' | 'ready' | 'not_found' | 'error'
    profile: null,
    error: '',
  });

  useEffect(() => {
    const controller = new AbortController();
    let active = true;

    const loadProfile = async () => {
      try {
        if (!supabase) throw new Error('Supabase ulanishi sozlanmagan.');
        if (raqam == null || raqam === '') {
          if (active) setState({ status: 'not_found', profile: null, error: '' });
          return;
        }
        const { data, error } = await supabase
          .rpc('profil_korish', { p_raqam: raqam })
          .abortSignal(controller.signal);
        if (error) throw error;
        const parsed = parseProfileResponse(data);
        if (!active) return;
        setAvatarFailed(false);
        setState(
          parsed
            ? { status: 'ready', profile: parsed, error: '' }
            : { status: 'not_found', profile: null, error: '' },
        );
      } catch (error) {
        if (active && !controller.signal.aborted) {
          console.error('Foydalanuvchi profilini yuklab bo‘lmadi:', error);
          setState({
            status: 'error',
            profile: null,
            error: typeof error?.message === 'string' && error.message
              ? error.message
              : 'Profilni yuklab bo‘lmadi.',
          });
        }
      }
    };

    void loadProfile();
    return () => {
      active = false;
      controller.abort();
    };
  }, [raqam, retryToken]);

  const profile = state.profile;
  const selectedBackground = resolveProfileBackground(profile?.tanlangan_fon);
  const isLightText = selectedBackground?.textTone === 'light';

  const trackLabel = profile
    ? String(profile.yonalish).toLowerCase() === 'dtm'
      ? 'DTM'
      : profile.sinf != null && String(profile.sinf).trim() !== ''
        ? `${profile.sinf}-sinf`
        : ''
    : '';

  const totalGiftsCount = profile
    ? profile.hadyalar.reduce((sum, item) => sum + item.soni, 0)
    : 0;

  const initial = (profile?.ism || profile?.tahallus || '?').trim().charAt(0).toUpperCase() || '?';

  const content = (
    <div
      className="fixed inset-0 z-[10000] flex justify-center overflow-y-auto bg-[#F1F5F9]"
      role="dialog"
      aria-modal="true"
      aria-label={t('Profil')}
    >
      <div className="relative flex min-h-[100dvh] w-full max-w-[430px] flex-col bg-white text-[#1E293B] shadow-[0_10px_40px_rgba(0,0,0,0.12)] sm:border-x sm:border-[#E2E8F0] overflow-x-hidden pb-12 page-transition">
        {state.status === 'loading' ? (
          <PublicProfileSkeleton onBack={onBack} t={t} />
        ) : state.status === 'error' ? (
          <div className="flex flex-1 flex-col px-4 sm:px-5 pt-8 sm:pt-10">
            <div className="flex items-center justify-between mb-8">
              <button
                type="button"
                onClick={onBack}
                aria-label={t('Orqaga')}
                className="flex h-9 w-9 sm:h-10 sm:w-10 items-center justify-center rounded-xl border border-[#E2E8F0] bg-[#F8FAFC] text-[#1E293B] shadow-sm transition active:scale-95 cursor-pointer"
              >
                <ArrowLeft className="h-4 w-4 sm:h-5 sm:w-5" />
              </button>
              <h1 className="text-lg sm:text-xl font-bold tracking-wide text-[#0F172A]">{t('Profil')}</h1>
              <div className="h-9 w-9 sm:h-10 sm:w-10" />
            </div>
            <div role="alert" className="my-auto rounded-3xl border border-red-200 bg-red-50 p-6 text-center">
              <p className="break-words text-sm font-semibold text-red-700">{state.error}</p>
              <button
                type="button"
                onClick={() => {
                  setState({ status: 'loading', profile: null, error: '' });
                  setRetryToken((current) => current + 1);
                }}
                className="mt-4 inline-flex items-center justify-center gap-2 rounded-xl bg-[#1E40AF] px-4 py-2.5 text-sm font-bold text-white transition active:scale-[0.98] cursor-pointer"
              >
                <RefreshCw className="h-4 w-4" />
                {t('Qayta urinish')}
              </button>
            </div>
          </div>
        ) : state.status === 'not_found' || !profile ? (
          <div className="flex flex-1 flex-col px-4 sm:px-5 pt-8 sm:pt-10">
            <div className="flex items-center justify-between mb-8">
              <button
                type="button"
                onClick={onBack}
                aria-label={t('Orqaga')}
                className="flex h-9 w-9 sm:h-10 sm:w-10 items-center justify-center rounded-xl border border-[#E2E8F0] bg-[#F8FAFC] text-[#1E293B] shadow-sm transition active:scale-95 cursor-pointer"
              >
                <ArrowLeft className="h-4 w-4 sm:h-5 sm:w-5" />
              </button>
              <h1 className="text-lg sm:text-xl font-bold tracking-wide text-[#0F172A]">{t('Profil')}</h1>
              <div className="h-9 w-9 sm:h-10 sm:w-10" />
            </div>
            <div className="my-auto flex flex-col items-center justify-center rounded-3xl border border-dashed border-[#CBD5E1] bg-[#F8FAFC] p-8 text-center">
              <span className="mb-3 flex h-14 w-14 items-center justify-center rounded-2xl bg-[#E2E8F0] text-[#64748B]">
                <UserX className="h-7 w-7" />
              </span>
              <p className="text-base font-extrabold text-[#0F172A]">{t('Foydalanuvchi topilmadi')}</p>
            </div>
          </div>
        ) : (
          <div className="relative">
            {selectedBackground && (
              <>
                <img
                  src={selectedBackground.src}
                  alt=""
                  aria-hidden="true"
                  className="absolute inset-x-0 top-0 z-0 h-[340px] w-full object-cover"
                />
                <div
                  aria-hidden="true"
                  className="absolute inset-x-0 top-0 z-0 h-[340px]"
                  style={{
                    background: isLightText
                      ? 'linear-gradient(to bottom, rgba(15,23,42,0.48) 0%, rgba(15,23,42,0.22) 48%, rgba(255,255,255,0.82) 80%, #fff 100%)'
                      : 'linear-gradient(to bottom, rgba(255,255,255,0.18) 0%, transparent 48%, rgba(255,255,255,0.84) 80%, #fff 100%)',
                  }}
                />
              </>
            )}

            <div className="relative z-10">
              {/* ─── HEADER ─── */}
              <div className="flex items-center justify-between px-4 sm:px-5 pt-8 sm:pt-10 pb-3 sm:pb-4">
                <button
                  type="button"
                  onClick={onBack}
                  aria-label={t('Orqaga')}
                  className="flex h-9 w-9 sm:h-10 sm:w-10 items-center justify-center rounded-xl border border-[#E2E8F0] bg-[#F8FAFC]/95 hover:bg-[#F1F5F9] text-[#1E293B] shadow-sm transition active:scale-95 cursor-pointer"
                >
                  <ArrowLeft className="h-4 w-4 sm:h-5 sm:w-5" />
                </button>
                <h1 className={`text-lg sm:text-xl font-bold tracking-wide ${isLightText ? 'text-white drop-shadow-sm' : 'text-[#0F172A]'}`}>
                  {t('Profil')}
                </h1>
                <div className="h-9 w-9 sm:h-10 sm:w-10" />
              </div>

              {/* ─── AVATAR, ISM, @TAHALLUS, ID, YO‘NALISH ─── */}
              <div className="px-4 sm:px-5 pt-2 sm:pt-3 mb-6">
                <div className="h-16 w-16 sm:h-20 sm:w-20 rounded-full border-2 border-[#E8B84B] bg-[#FFFBEB] flex items-center justify-center overflow-hidden shadow-md shrink-0 select-none">
                  {profile.avatar_url && !avatarFailed ? (
                    <img
                      src={profile.avatar_url}
                      alt={profile.ism || t('Profil rasmi')}
                      onError={() => setAvatarFailed(true)}
                      className="h-full w-full object-cover"
                    />
                  ) : (
                    <span className="text-xl sm:text-2xl font-black text-[#D97706] tracking-wider uppercase">
                      {initial}
                    </span>
                  )}
                </div>

                <div className="mt-3 sm:mt-4">
                  <h2 className={`text-xl sm:text-2xl font-black tracking-tight break-words ${isLightText ? 'text-white drop-shadow-[0_1px_4px_rgba(0,0,0,0.6)]' : 'text-[#0F172A]'}`}>
                    {profile.ism || `ID: ${profile.raqam}`}
                  </h2>

                  <p className={`mt-1 text-xs font-semibold ${isLightText ? 'text-white/95 drop-shadow-[0_1px_3px_rgba(0,0,0,0.6)]' : 'text-[#0F172A]'}`}>
                    ID: {profile.raqam}
                    {profile.tahallus ? `  |  @${profile.tahallus}` : ''}
                  </p>

                  {trackLabel && (
                    <div className="mt-2.5">
                      <span className="inline-flex items-center gap-1.5 rounded-full bg-[#EEF2FF] px-3 py-1 text-xs font-bold text-[#4338CA] shadow-xs">
                        <GraduationCap className="h-3.5 w-3.5 shrink-0 text-[#4338CA]" />
                        <span>{trackLabel}</span>
                      </span>
                    </div>
                  )}
                </div>
              </div>

              <div
                aria-hidden="true"
                className="mx-4 sm:mx-5 my-5 h-px"
                style={{
                  background: 'linear-gradient(to right, transparent, #E5E7EB, transparent)',
                }}
              />

              {/* ─── HADYALAR BO‘LIMI ─── */}
              <section className="px-4 sm:px-5">
                <div className="mb-3 flex items-center justify-between">
                  <div className="flex items-center gap-2">
                    <span className="flex h-7 w-7 items-center justify-center rounded-lg bg-[#FFF7E6] text-[#B45309]">
                      <Gift className="h-4 w-4 text-[#B45309]" />
                    </span>
                    <h3 className="text-sm sm:text-base font-black text-[#0F172A]">{t('Hadyalar')}</h3>
                  </div>
                  <span className="rounded-full bg-[#FFF7E6] px-2.5 py-0.5 text-[11px] font-bold text-[#B45309]">
                    {totalGiftsCount} {t('ta')}
                  </span>
                </div>

                {profile.hadyalar.length === 0 ? (
                  <div className="rounded-2xl border border-dashed border-[#FDE9BF] bg-[#FFFBF2] p-6 text-center">
                    <Gift className="mx-auto mb-1.5 h-6 w-6 text-[#B45309]/70" />
                    <p className="text-xs font-medium text-[#64748B]">Hali hadya yo‘q</p>
                  </div>
                ) : (
                  <div className="grid grid-cols-3 gap-2.5">
                    {profile.hadyalar.map((item) => {
                      const meta = giftsById[item.hadya_id];
                      return (
                        <article
                          key={item.hadya_id}
                          className="relative flex flex-col items-center rounded-2xl border border-[#FDE9BF] bg-[#FFFBF2] p-2.5 text-center shadow-sm"
                        >
                          {item.soni > 1 && (
                            <span className="absolute right-1.5 top-1.5 z-10 rounded-full border border-[#FDE9BF] bg-[#FFF7E6] px-1.5 py-0.5 text-[10px] font-black text-[#B45309] shadow-xs">
                              x{item.soni}
                            </span>
                          )}
                          <div className="flex h-16 w-16 items-center justify-center rounded-xl border border-[#FDE9BF] bg-white p-1.5">
                            {meta ? (
                              <img
                                src={meta.image}
                                alt={meta.title}
                                className={`h-full w-full object-contain drop-shadow-sm ${meta.animClass || ''}`}
                                style={{ animationDelay: meta.animDelay || '0s' }}
                                loading="lazy"
                              />
                            ) : (
                              <Gift className="h-7 w-7 text-[#D97706]" />
                            )}
                          </div>
                          <p className="mt-1.5 w-full truncate text-[10px] sm:text-[11px] font-bold text-[#0F172A]">
                            {meta?.title || item.hadya_id}
                          </p>
                        </article>
                      );
                    })}
                  </div>
                )}
              </section>
            </div>
          </div>
        )}
      </div>
    </div>
  );

  if (typeof document !== 'undefined') {
    return createPortal(content, document.body);
  }
  return content;
}
