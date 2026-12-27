import React, { useEffect, useState, useSyncExternalStore } from 'react';
import { createPortal } from 'react-dom';
import { ArrowLeft, RefreshCw } from 'lucide-react';
import { useLanguage } from '../lib/language';
import PublicProfilePage from './PublicProfilePage';
import PremiumAvatar from '../components/PremiumAvatar';
import { getRankingSnapshot, loadRanking, subscribeToRanking } from '../lib/rankingStore';

function parseRankingResponse(value) {
  if (!value || typeof value !== 'object' || Array.isArray(value) || !Array.isArray(value.top)) {
    throw new Error('Reyting javobi noto‘g‘ri formatda keldi.');
  }
  if (typeof value.qatnashchilar !== 'number' || !Number.isSafeInteger(value.qatnashchilar) || value.qatnashchilar < 0) {
    throw new Error('Reyting qatnashchilari soni noto‘g‘ri.');
  }
  const top = value.top.slice(0, 50).map((entry) => {
    if (!entry || typeof entry.ism !== 'string' || !Number.isSafeInteger(entry.orin) || entry.orin < 1 || !Number.isFinite(entry.xp) || entry.xp < 0) {
      throw new Error('Reyting ishtirokchisi ma’lumotlari noto‘g‘ri.');
    }
    return {
      orin: entry.orin,
      raqam: entry.raqam ?? null,
      ism: entry.ism,
      tahallus: typeof entry.tahallus === 'string' && entry.tahallus.trim() ? entry.tahallus.trim() : null,
      avatar_url: typeof entry.avatar_url === 'string' && entry.avatar_url ? entry.avatar_url : null,
      premium: entry.premium === true,
      xp: entry.xp,
      men: entry.men === true,
    };
  });
  let mening = null;
  if (value.mening != null) {
    if (!Number.isSafeInteger(value.mening.orin) || value.mening.orin < 1 || !Number.isFinite(value.mening.xp) || value.mening.xp < 0) {
      throw new Error('Shaxsiy reyting ma’lumotlari noto‘g‘ri.');
    }
    mening = { orin: value.mening.orin, xp: value.mening.xp };
  }
  return { tugash: value.tugash, participants: value.qatnashchilar, top, mening };
}

function remainingLabel(tugash, now) {
  const end = new Date(tugash).getTime();
  if (!Number.isFinite(end)) return '';
  const remaining = Math.max(0, end - now);
  if (remaining < 24 * 60 * 60 * 1000) {
    return `${Math.ceil(remaining / (60 * 60 * 1000))} soat qoldi`;
  }
  return `${Math.floor(remaining / (24 * 60 * 60 * 1000))} kun qoldi`;
}

function RankingAvatar({ entry, size = 40 }) {
  const initial = entry.ism.trim().charAt(0).toLocaleUpperCase() || '?';
  const sizeClass = {
    40: 'h-10 w-10 text-sm',
    56: 'h-14 w-14 text-base',
    68: 'h-[68px] w-[68px] text-xl',
    92: 'h-[92px] w-[92px] text-2xl',
  }[size] || 'h-10 w-10 text-sm';
  return (
    <PremiumAvatar
      src={entry.avatar_url}
      alt=""
      fallback={initial}
      premium={entry.premium}
      className={`shrink-0 ${sizeClass}`}
      fallbackClassName="bg-[#F1F5F9] font-bold text-[#0F172A]"
    />
  );
}

function RankingMedal({ place }) {
  const medal = {
    1: { fill: '#F5B301', stroke: '#D48F00' },
    2: { fill: '#C0C8D4', stroke: '#8E9AAB' },
    3: { fill: '#D08A4E', stroke: '#A8642C' },
  }[place];
  return (
    <svg aria-label={`${place}-o‘rin`} role="img" width="36" height="36" viewBox="0 0 36 36" className="shrink-0">
      <path d="M7 2h10l2 14-7-4-6 4L7 2Z" fill="#2563EB" />
      <path d="M19 2h10l-1 14-6-4-7 4 2-14Z" fill="#EF4444" />
      <circle cx="18" cy="24" r="10" fill={medal.fill} stroke={medal.stroke} strokeWidth="2" />
      <text x="18" y="28.5" textAnchor="middle" fontSize="13" fontWeight="800" fill="#fff">{place}</text>
    </svg>
  );
}

function StandingMark({ place }) {
  if (place <= 3) return <span className="flex h-11 w-11 shrink-0 items-center justify-center"><RankingMedal place={place} /></span>;
  return <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-[#EEF2F6] text-sm font-bold tabular-nums text-[#64748B]">{place}</span>;
}

function RankingRow({ entry, onSelect }) {
  const clickable = entry.raqam != null && typeof onSelect === 'function';
  const content = <>
    {entry.orin <= 3
      ? <span className="flex h-9 w-9 shrink-0 items-center justify-center"><RankingMedal place={entry.orin} /></span>
      : <span className="flex h-8 w-8 shrink-0 items-center justify-center text-sm font-semibold tabular-nums text-[#94A3B8]">{entry.orin}</span>}
    <RankingAvatar entry={entry} size={56} />
    <span className="min-w-0 flex-1 truncate text-left text-sm font-semibold text-[#0F172A]">{entry.ism}</span>
    <span className="shrink-0 text-right text-sm font-bold tabular-nums text-[#F5B301]">{entry.xp.toLocaleString()} <span className="text-xs">XP</span></span>
  </>;
  const style = `flex w-full min-w-0 items-center gap-3 rounded-2xl px-2 py-3 ${entry.men ? 'bg-[#FFFBEB]' : 'bg-white'} ${clickable ? 'cursor-pointer text-left' : ''}`;
  return clickable
    ? <button type="button" onClick={() => onSelect(entry)} className={style}>{content}</button>
    : <article className={style}>{content}</article>;
}

function Podium({ entries, onSelect }) {
  const byPlace = new Map(entries.map((entry) => [entry.orin, entry]));
  const places = [2, 1, 3];
  const heights = { 1: 'h-36', 2: 'h-28', 3: 'h-24' };
  return (
    <section className="relative isolate px-3 pt-8 text-white">
      <style>{`
        .podium-rays{position:absolute;left:50%;top:75%;width:1200px;height:1200px;margin:-600px 0 0 -600px;pointer-events:none;background:repeating-conic-gradient(rgba(255,255,255,.2) 0 12deg,transparent 12deg 24deg);-webkit-mask:radial-gradient(circle,#000 10%,transparent 65%);mask:radial-gradient(circle,#000 10%,transparent 65%);animation:rays-spin 24s linear infinite}
        @keyframes rays-spin{to{transform:rotate(360deg)}}
        @media (prefers-reduced-motion:reduce){.podium-rays{animation:none}}
      `}</style>
      <div className="podium-rays z-0" aria-hidden="true" />
      <div className="relative z-[1] grid grid-cols-3 items-end gap-0">
        {places.map((place) => {
          const entry = byPlace.get(place);
          const center = place === 1;
          const person = entry || { orin: place, ism: '', avatar_url: null, premium: false, xp: 0 };
          const avatarSize = center ? 92 : 68;
          const avatar = <RankingAvatar entry={person} size={avatarSize} />;
          return (
            <div key={place} className="flex min-w-0 flex-col items-center text-center">
              {entry && entry.raqam != null ? (
                <button type="button" onClick={() => onSelect(entry)} className={`relative z-[1] flex min-w-0 flex-col items-center text-white ${center ? 'pb-2' : ''}`}>
                  {avatar}
                  <span className="mt-2 line-clamp-2 min-h-10 w-full break-words text-xs font-bold leading-5">{entry.ism}</span>
                  <span className="mt-0.5 text-xs font-semibold tabular-nums">{entry.xp.toLocaleString()} XP</span>
                </button>
              ) : entry ? (
                <div className={`relative z-[1] flex min-w-0 flex-col items-center text-white ${center ? 'pb-2' : ''}`}>
                  {avatar}
                  <span className="mt-2 line-clamp-2 min-h-10 w-full break-words text-xs font-bold leading-5">{entry.ism}</span>
                  <span className="mt-0.5 text-xs font-semibold tabular-nums">{entry.xp.toLocaleString()} XP</span>
                </div>
              ) : (
                <div className={`relative z-[1] flex min-w-0 flex-col items-center text-white ${center ? 'pb-2' : ''}`}>
                  <span className="flex items-center justify-center rounded-full border-2 border-white/40 bg-white/10" style={{ width: avatarSize, height: avatarSize }} />
                  <span className="mt-2 line-clamp-2 min-h-10 w-full text-xs font-bold leading-5">{entry?.ism || '\u00a0'}</span>
                  <span className="mt-0.5 text-xs font-semibold tabular-nums">{entry ? `${entry.xp.toLocaleString()} XP` : '\u00a0'}</span>
                </div>
              )}
              <div className={`relative z-[1] mt-3 w-full ${heights[place]}`}>
                <div className="absolute -top-3 left-[8%] z-[2] h-4 w-[84%] bg-[#FFF4D5] [clip-path:polygon(12%_0,88%_0,100%_100%,0_100%)]" />
                <div className="relative flex h-full items-start justify-center border-t border-white/80 bg-gradient-to-b from-white/90 to-[#FFF0C2]/90 pt-1 text-3xl font-black tabular-nums text-[#94A3B8]">
                  {place}
                </div>
              </div>
            </div>
          );
        })}
      </div>
    </section>
  );
}

function PodiumSkeleton() {
  return (
    <div aria-hidden="true" className="grid grid-cols-3 items-end gap-0 px-3 pt-8">
      {[['h-28', 'h-28'], ['h-36', 'h-36'], ['h-24', 'h-24']].map(([stage], index) => (
        <div key={index} className="flex flex-col items-center">
          <span className={`rounded-full bg-white/25 ${index === 1 ? 'h-[92px] w-[92px]' : 'h-[68px] w-[68px]'}`} />
          <span className="mt-3 h-3 w-4/5 rounded bg-white/25" />
          <span className="mt-2 h-3 w-1/2 rounded bg-white/25" />
          <span className={`mt-3 w-full ${stage} bg-gradient-to-b from-white/60 to-white/25`} />
        </div>
      ))}
    </div>
  );
}

export default function RankingPage({ onBack, userData }) {
  const { t } = useLanguage();
  const [now, setNow] = useState(Date.now());
  const [viewingProfileRaqam, setViewingProfileRaqam] = useState(null);
  const request = useSyncExternalStore(subscribeToRanking, getRankingSnapshot, getRankingSnapshot);

  useEffect(() => { void loadRanking({ refresh: true }); }, []);

  useEffect(() => {
    const timer = window.setInterval(() => setNow(Date.now()), 60_000);
    return () => window.clearInterval(timer);
  }, []);

  const ranking = request.data;
  const top = ranking?.top ?? [];
  const isMeInTop = top.some((entry) => entry.men);
  const outsideEntry = ranking?.mening && !isMeInTop ? {
    orin: ranking.mening.orin,
    raqam: userData?.profileId ? Number(userData.profileId) : null,
    ism: userData?.fullName || 'Foydalanuvchi',
    avatar_url: userData?.avatarUrl || null,
    premium: Boolean(userData?.premiumUntil && new Date(userData.premiumUntil).getTime() > now),
    xp: ranking.mening.xp,
    men: true,
  } : null;

  return (
    <div className="mx-auto flex min-h-[100dvh] w-full max-w-[430px] flex-col bg-white text-[#0F172A] page-transition">
      <section className="relative left-1/2 isolate w-screen -translate-x-1/2 overflow-hidden bg-[linear-gradient(115deg,#F5A30B,#F97A18)] pt-[calc(env(safe-area-inset-top)+0.5rem)]">
        <header className="mx-auto flex w-full max-w-[430px] items-center gap-3 px-5 pb-1 text-white">
          <button type="button" onClick={onBack} aria-label={t('Ortga')} className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full text-white">
            <ArrowLeft className="h-5 w-5" />
          </button>
          <h1 className="min-w-0 flex-1 text-xl font-bold">Top reyting</h1>
          {ranking?.tugash && <span className="shrink-0 rounded-full bg-white/20 px-3 py-1.5 text-xs font-semibold text-white">{remainingLabel(ranking.tugash, now)}</span>}
        </header>
        {ranking && top.length > 0
          ? <div className="mx-auto w-full max-w-[430px]"><Podium entries={top.slice(0, 3)} onSelect={(entry) => setViewingProfileRaqam(entry.raqam)} /></div>
          : !ranking && request.loading && <div className="mx-auto w-full max-w-[430px]"><PodiumSkeleton /></div>}
      </section>

      <main className="relative z-[2] -mt-6 flex-1 rounded-t-[24px] bg-white px-5 pb-[calc(env(safe-area-inset-bottom)+7rem)] pt-5">
        {!ranking && request.loading ? (
          <div aria-label="Yuklanmoqda" aria-busy="true" className="divide-y divide-[#E2E8F0]">
            {[0, 1, 2, 3, 4].map((item) => <div key={item} className="flex h-[84px] items-center gap-3 px-2">
              <div className="h-9 w-9 animate-pulse rounded-full bg-[#F1F5F9]" />
              <div className="h-14 w-14 animate-pulse rounded-full bg-[#F1F5F9]" />
              <div className="flex-1 space-y-2"><div className="h-3 w-2/3 animate-pulse rounded bg-[#E2E8F0]" /><div className="h-3 w-1/3 animate-pulse rounded bg-[#F1F5F9]" /></div>
              <div className="h-4 w-12 animate-pulse rounded bg-[#F1F5F9]" />
            </div>)}
          </div>
        ) : !ranking && request.error ? (
          <div role="alert" className="py-10 text-center">
            <p className="text-sm text-[#64748B]">{t(request.error)}</p>
            <button type="button" onClick={() => { void loadRanking({ refresh: true }); }} className="mt-3 inline-flex items-center gap-2 text-sm font-semibold text-[#0F172A]"><RefreshCw className="h-4 w-4" />{t('Qayta urinish')}</button>
          </div>
        ) : top.length === 0 ? (
          <p className="py-16 text-center text-sm font-medium text-[#64748B]">Yangi mavsum boshlandi. Birinchi bo‘ling!</p>
        ) : (
          <div className="divide-y divide-[#E2E8F0]">
            {top.map((entry) => <RankingRow key={`${entry.orin}-${entry.raqam ?? entry.ism}`} entry={entry} onSelect={(selected) => setViewingProfileRaqam(selected.raqam)} />)}
            {outsideEntry && <div className="pt-2"><RankingRow entry={outsideEntry} onSelect={(selected) => selected.raqam && setViewingProfileRaqam(selected.raqam)} /></div>}
          </div>
        )}
      </main>
      {createPortal(<footer className="fixed bottom-0 left-1/2 z-30 w-full max-w-[430px] -translate-x-1/2 bg-white px-5 pb-[calc(env(safe-area-inset-bottom)+0.75rem)] pt-3">
        <div className="flex min-h-[68px] items-center justify-between gap-3 rounded-2xl bg-[#F8FAFC] px-4 py-3">
          {ranking?.mening && <StandingMark place={ranking.mening.orin} />}
          <div className="min-w-0 flex-1">
            <p className="text-xs font-bold uppercase tracking-wide text-[#64748B]">SIZNING O‘RNINGIZ</p>
            {request.loading && !ranking
              ? <span className="mt-2 block h-4 w-28 animate-pulse rounded bg-[#E2E8F0]" />
              : ranking?.mening
                ? <p className="mt-1 truncate text-sm font-semibold tabular-nums text-[#0F172A]">{ranking.mening.xp.toLocaleString()} XP</p>
                : <p className="mt-1 text-sm font-semibold text-[#64748B]">XP to‘plang va reytingga qo‘shiling</p>}
          </div>
          <RankingAvatar entry={{ ism: userData?.fullName || 'Foydalanuvchi', avatar_url: userData?.avatarUrl || null, premium: Boolean(userData?.premiumUntil && new Date(userData.premiumUntil).getTime() > now) }} size={40} />
        </div>
      </footer>, document.body)}
      {viewingProfileRaqam !== null && <PublicProfilePage raqam={viewingProfileRaqam} onBack={() => setViewingProfileRaqam(null)} />}
    </div>
  );
}
