import React, { useEffect, useState } from 'react';
import { ArrowLeft, RefreshCw, Trophy, Zap } from 'lucide-react';
import { supabase } from '../lib/supabase';
import { useLanguage } from '../lib/language';
import PublicProfilePage from './PublicProfilePage';

function parseRankingResponse(value) {
  if (!value || typeof value !== 'object' || Array.isArray(value) || !Array.isArray(value.top)) {
    throw new Error('Reyting javobi noto‘g‘ri formatda keldi.');
  }

  const participants = value.qatnashchilar;
  if (typeof participants !== 'number' || !Number.isSafeInteger(participants) || participants < 0) {
    throw new Error('Reyting qatnashchilari soni noto‘g‘ri.');
  }

  const top = value.top.slice(0, 50).map((entry) => {
    const orin = entry?.orin;
    const xp = entry?.xp;
    if (
      !entry
      || typeof entry !== 'object'
      || typeof entry.ism !== 'string'
      || typeof orin !== 'number'
      || !Number.isSafeInteger(orin)
      || orin < 1
      || typeof xp !== 'number'
      || !Number.isFinite(xp)
      || xp < 0
    ) {
      throw new Error('Reyting ishtirokchisi ma’lumotlari noto‘g‘ri.');
    }

    return {
      orin,
      raqam: entry.raqam ?? null,
      ism: entry.ism,
      tahallus: typeof entry.tahallus === 'string' && entry.tahallus.trim()
        ? entry.tahallus.trim()
        : null,
      avatar_url: typeof entry.avatar_url === 'string' && entry.avatar_url
        ? entry.avatar_url
        : null,
      xp,
      men: entry.men === true,
    };
  });

  let mening = null;
  if (value.mening !== null) {
    const orin = value.mening?.orin;
    const xp = value.mening?.xp;
    if (
      !value.mening
      || typeof value.mening !== 'object'
      || typeof orin !== 'number'
      || !Number.isSafeInteger(orin)
      || orin < 1
      || typeof xp !== 'number'
      || !Number.isFinite(xp)
      || xp < 0
    ) {
      throw new Error('Shaxsiy reyting ma’lumotlari noto‘g‘ri.');
    }
    mening = { orin, xp };
  }

  return { participants, top, mening };
}

function RankingAvatar({ entry, imageAllowed, size = 'normal' }) {
  const [imageFailed, setImageFailed] = useState(false);
  const imageUrl = imageAllowed ? entry.avatar_url : null;
  const dimensions = size === 'large' ? 'h-12 w-12 text-lg' : 'h-10 w-10 text-sm';

  if (imageUrl && !imageFailed) {
    return (
      <img
        src={imageUrl}
        alt=""
        aria-hidden="true"
        onError={() => setImageFailed(true)}
        className={`${dimensions} shrink-0 rounded-full object-cover`}
      />
    );
  }

  const initial = entry.ism.trim().charAt(0).toLocaleUpperCase() || '?';
  return (
    <span className={`${dimensions} flex shrink-0 items-center justify-center rounded-full bg-[#F1F5F9] font-bold text-[#475569]`}>
      {initial}
    </span>
  );
}

function RankingRow({ entry, index, featured = false, onSelect, t }) {
  const rowStyle = entry.men
    ? 'border-[#E8B84B] bg-[#FFFBEB]'
    : featured
      ? 'border-[#FDE68A] bg-[#FFFBEB]'
      : 'border-[#E2E8F0] bg-white';
  const clickable = entry.raqam != null && typeof onSelect === 'function';

  const rowContent = (
    <>
      <span className="w-9 shrink-0 text-center text-sm font-black tabular-nums text-[#475569]">
        #{entry.orin}
      </span>
      <RankingAvatar
        key={`${index}-${entry.avatar_url || ''}`}
        entry={entry}
        imageAllowed={index < 20}
        size={featured ? 'large' : 'normal'}
      />
      <div className="min-w-0 flex-1 text-left">
        <div className="flex min-w-0 items-center gap-1.5">
          <p className="truncate text-sm font-bold text-[#0F172A]">{entry.ism}</p>
          {entry.men && (
            <span className="shrink-0 rounded-full bg-[#E8B84B]/25 px-2 py-0.5 text-[10px] font-bold text-[#7C5B12]">
              {t('Siz')}
            </span>
          )}
        </div>
        {entry.tahallus && (
          <p className="truncate text-xs text-[#64748B]">@{entry.tahallus}</p>
        )}
      </div>
      <div className="shrink-0 text-right">
        <p className="flex items-center justify-end gap-1 text-sm font-black tabular-nums text-[#9A7A3B]">
          <Zap className="h-3.5 w-3.5 fill-[#E8B84B] text-[#E8B84B]" />
          {entry.xp.toLocaleString()}
        </p>
        <span className="text-[10px] font-semibold text-[#64748B]">{t('XP')}</span>
      </div>
    </>
  );

  if (clickable) {
    return (
      <button
        type="button"
        onClick={() => onSelect(entry)}
        className={`flex w-full min-w-0 items-center gap-2.5 rounded-2xl border p-3 shadow-sm transition hover:border-[#CBD5E1] active:scale-[0.98] cursor-pointer ${rowStyle}`}
      >
        {rowContent}
      </button>
    );
  }

  return (
    <article className={`flex min-w-0 items-center gap-2.5 rounded-2xl border p-3 shadow-sm ${rowStyle}`}>
      {rowContent}
    </article>
  );
}

function RankingSkeleton() {
  return (
    <div aria-label="Yuklanmoqda" aria-busy="true" className="space-y-4">
      <div className="rounded-3xl border border-[#E2E8F0] bg-white p-3 shadow-sm">
        <div className="mb-3 h-4 w-24 animate-pulse rounded bg-[#E2E8F0]" />
        <div className="space-y-2">
          {[0, 1, 2].map((item) => (
            <div key={item} className="flex items-center gap-3 rounded-2xl border border-[#E2E8F0] p-3">
              <div className="h-4 w-8 animate-pulse rounded bg-[#E2E8F0]" />
              <div className="h-10 w-10 animate-pulse rounded-full bg-[#E2E8F0]" />
              <div className="flex-1 space-y-2">
                <div className="h-3 w-2/3 animate-pulse rounded bg-[#E2E8F0]" />
                <div className="h-3 w-1/3 animate-pulse rounded bg-[#F1F5F9]" />
              </div>
              <div className="h-4 w-12 animate-pulse rounded bg-[#E2E8F0]" />
            </div>
          ))}
        </div>
      </div>
      {[0, 1, 2].map((item) => (
        <div key={item} className="h-[66px] animate-pulse rounded-2xl border border-[#E2E8F0] bg-white" />
      ))}
    </div>
  );
}

export default function RankingPage({ onBack }) {
  const { t } = useLanguage();
  const [period, setPeriod] = useState('hafta');
  const [retryToken, setRetryToken] = useState(0);
  const [viewingProfileRaqam, setViewingProfileRaqam] = useState(null);
  const [request, setRequest] = useState({
    period: 'hafta',
    status: 'loading',
    data: null,
    error: '',
  });

  useEffect(() => {
    const controller = new AbortController();
    let active = true;

    const loadRanking = async () => {
      try {
        if (!supabase) throw new Error('Supabase ulanishi sozlanmagan.');
        const { data, error } = await supabase
          .rpc('reyting_olish', { p_davr: period })
          .abortSignal(controller.signal);
        if (error) throw error;
        const ranking = parseRankingResponse(data);
        if (active) {
          setRequest({ period, status: 'ready', data: ranking, error: '' });
        }
      } catch (error) {
        if (active && !controller.signal.aborted) {
          console.error('Reyting ma’lumotlarini yuklab bo‘lmadi:', error);
          setRequest({
            period,
            status: 'error',
            data: null,
            error: typeof error?.message === 'string' && error.message
              ? error.message
              : 'Reytingni yuklab bo‘lmadi.',
          });
        }
      }
    };

    void loadRanking();
    return () => {
      active = false;
      controller.abort();
    };
  }, [period, retryToken]);

  const requestIsCurrent = request.period === period;
  const isLoading = !requestIsCurrent || request.status === 'loading';
  const ranking = requestIsCurrent && request.status === 'ready' ? request.data : null;
  const errorMessage = requestIsCurrent && request.status === 'error' ? request.error : '';
  const topThree = ranking?.top.slice(0, 3) ?? [];
  const remainingEntries = ranking?.top.slice(3) ?? [];

  return (
    <div className="mx-auto flex min-h-[100dvh] w-full max-w-[430px] flex-col bg-[#F8FAFC] text-[#1E293B] page-transition">
      <header className="sticky top-0 z-10 border-b border-[#E2E8F0] bg-[#F8FAFC]/95 px-4 pb-3 pt-8 backdrop-blur sm:pt-10">
        <div className="flex items-center gap-3">
          <button
            type="button"
            onClick={onBack}
            aria-label={t('Ortga')}
            className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-[#E2E8F0] bg-white text-[#1E293B] shadow-sm transition active:scale-95"
          >
            <ArrowLeft className="h-5 w-5" />
          </button>
          <h1 className="min-w-0 flex-1 truncate text-lg font-extrabold tracking-wide text-[#0F172A]">
            {t('TOP REYTING')}
          </h1>
          <Trophy className="h-5 w-5 shrink-0 text-[#E8B84B]" />
        </div>

        <div
          role="group"
          aria-label={t('Reyting davri')}
          className="mt-4 grid grid-cols-2 rounded-xl border border-[#E2E8F0] bg-white p-1 shadow-sm"
        >
          {[
            { value: 'hafta', label: 'Haftalik' },
            { value: 'umumiy', label: 'Umumiy' },
          ].map((option) => (
            <button
              key={option.value}
              type="button"
              aria-pressed={period === option.value}
              onClick={() => setPeriod(option.value)}
              className={`rounded-lg px-3 py-2.5 text-sm font-bold transition active:scale-[0.98] ${
                period === option.value
                  ? 'bg-[#E8B84B] text-[#0F172A] shadow-sm'
                  : 'text-[#64748B] hover:bg-[#F8FAFC]'
              }`}
            >
              {t(option.label)}
            </button>
          ))}
        </div>

        <div className="mt-2 flex min-h-5 items-center justify-between gap-2 text-xs text-[#64748B]">
          {period === 'hafta'
            ? <span>{t('Har dushanba yangilanadi')}</span>
            : <span />}
          {ranking && (
            <span className="shrink-0 tabular-nums">
              {ranking.participants.toLocaleString()} {t('Qatnashchilar')}
            </span>
          )}
        </div>
      </header>

      <main className="flex-1 space-y-4 px-4 py-4 pb-6">
        {isLoading ? (
          <RankingSkeleton />
        ) : errorMessage ? (
          <div role="alert" className="rounded-2xl border border-red-200 bg-red-50 p-4 text-center">
            <p className="break-words text-sm font-semibold text-[#B91C1C]">{t(errorMessage)}</p>
            <button
              type="button"
              onClick={() => {
                setRequest({ period, status: 'loading', data: null, error: '' });
                setRetryToken((current) => current + 1);
              }}
              className="mt-3 inline-flex items-center justify-center gap-2 rounded-xl bg-[#1E40AF] px-4 py-2.5 text-sm font-bold text-white transition active:scale-[0.98]"
            >
              <RefreshCw className="h-4 w-4" />
              {t('Qayta urinish')}
            </button>
          </div>
        ) : ranking.top.length === 0 ? (
          <div className="flex min-h-64 flex-col items-center justify-center rounded-3xl border border-dashed border-[#CBD5E1] bg-white p-6 text-center shadow-sm">
            <span className="mb-3 flex h-14 w-14 items-center justify-center rounded-2xl bg-[#FEF3C7] text-[#9A7A3B]">
              <Trophy className="h-7 w-7" />
            </span>
            <h2 className="text-lg font-extrabold text-[#0F172A]">{t('Birinchi bo‘ling!')}</h2>
          </div>
        ) : (
          <>
            {topThree.length > 0 && (
              <section className="rounded-3xl border border-[#FDE68A] bg-white p-3 shadow-sm">
                <div className="mb-3 flex items-center justify-between px-1">
                  <h2 className="text-xs font-extrabold uppercase tracking-[0.12em] text-[#9A7A3B]">
                    TOP 3
                  </h2>
                  <Trophy className="h-4 w-4 text-[#E8B84B]" />
                </div>
                <div className="space-y-2">
                  {topThree.map((entry, index) => (
                    <RankingRow
                      key={`${entry.orin}-${index}`}
                      entry={entry}
                      index={index}
                      featured={index === 0}
                      onSelect={(selected) => setViewingProfileRaqam(selected.raqam)}
                      t={t}
                    />
                  ))}
                </div>
              </section>
            )}

            {remainingEntries.length > 0 && (
              <section className="space-y-2">
                {remainingEntries.map((entry, index) => {
                  const globalIndex = index + 3;
                  return (
                    <RankingRow
                      key={`${entry.orin}-${globalIndex}`}
                      entry={entry}
                      index={globalIndex}
                      onSelect={(selected) => setViewingProfileRaqam(selected.raqam)}
                      t={t}
                    />
                  );
                })}
              </section>
            )}
          </>
        )}
      </main>

      <footer className="sticky bottom-0 z-10 mt-auto border-t border-[#E2E8F0] bg-[#F8FAFC]/95 px-4 pb-[calc(env(safe-area-inset-bottom)+0.75rem)] pt-3 backdrop-blur">
        {isLoading ? (
          <div aria-hidden="true" className="h-[68px] animate-pulse rounded-2xl border border-[#E2E8F0] bg-white" />
        ) : (
          <div className="flex min-h-[68px] items-center justify-between gap-3 rounded-2xl border border-[#E2E8F0] bg-white px-4 py-3 shadow-sm">
            <div className="min-w-0">
              <p className="text-xs font-bold uppercase tracking-wide text-[#64748B]">
                {t('Sizning o‘rningiz')}
              </p>
              {ranking?.mening ? (
                <p className="mt-1 truncate text-sm font-semibold text-[#0F172A]">
                  #{ranking.mening.orin} <span className="text-[#64748B]">·</span>{' '}
                  {ranking.mening.xp.toLocaleString()} XP
                </p>
              ) : (
                <p className="mt-1 text-sm font-semibold text-[#475569]">
                  {ranking
                    ? t('XP to‘plang va reytingga qo‘shiling')
                    : t('Reyting yuklanmadi')}
                </p>
              )}
            </div>
            {ranking?.mening && (
              <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-[#FEF3C7] text-[#9A7A3B]">
                <Zap className="h-5 w-5 fill-[#E8B84B] text-[#E8B84B]" />
              </span>
            )}
          </div>
        )}
      </footer>

      {viewingProfileRaqam !== null && (
        <PublicProfilePage
          raqam={viewingProfileRaqam}
          onBack={() => setViewingProfileRaqam(null)}
        />
      )}
    </div>
  );
}
