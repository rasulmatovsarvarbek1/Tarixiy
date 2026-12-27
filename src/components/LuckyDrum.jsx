import React, { useEffect, useRef, useState } from 'react';
import { ArrowLeft } from 'lucide-react';
import { supabase } from '../lib/supabase';
import { refreshHolat, updateHolatSnapshot } from '../lib/faollik';
import { useAccountStats } from '../lib/useAccountStats';
import { resolveProfileBackground } from '../data/profileBackgrounds';

const SECTORS = [
  { label: ['10', 'TANGA'], color: 'gold' },
  { label: ['20', 'XP'], color: 'dark' },
  { label: ['20', 'TANGA'], color: 'gold' },
  { label: ['50', 'XP'], color: 'dark' },
  { label: ['10', 'TANGA'], color: 'gold' },
  { label: ['1', 'MUZ'], color: 'dark' },
  { label: ['20', 'XP'], color: 'gold' },
  { label: ['BANNER', '100 TANGA'], color: 'banner' },
];

function rpcPayload(value) {
  return Array.isArray(value) ? value[0] : value;
}

function polarPoint(radius, degrees) {
  const angle = (degrees * Math.PI) / 180;
  return { x: 200 + radius * Math.cos(angle), y: 200 + radius * Math.sin(angle) };
}

function rewardSector(reward) {
  const prize = String(reward?.sovrin || '').toLocaleLowerCase();
  const amount = Number(reward?.miqdor);
  if (prize.includes('banner') || reward?.fon_id != null || amount === 100) return 7;
  if (prize.includes('muz') || prize.includes('ice') || amount === 1) return 5;
  if (prize.includes('xp')) return amount === 50 ? 3 : 1;
  if (prize.includes('tanga') || prize.includes('coin')) return amount === 20 ? 2 : 0;
  if (amount === 10) return 0;
  if (amount === 20) return 2;
  if (amount === 50) return 3;
  throw new Error('Baraban sovrini noto‘g‘ri qaytdi.');
}

function DrumWheel({ rotation, onTransitionEnd }) {
  return (
    <div className="relative mx-auto w-full max-w-[360px] px-2 pt-4">
      <div className="pointer-events-none absolute left-1/2 top-0 z-20 -translate-x-1/2">
        <svg width="34" height="42" viewBox="0 0 34 42" aria-hidden="true">
          <defs><linearGradient id="pointer-gold" x1="0" y1="0" x2="1" y2="1"><stop stopColor="#FFE98A" /><stop offset="1" stopColor="#D48F00" /></linearGradient></defs>
          <path d="M17 40 3 8Q2 3 8 3h18q6 0 5 5L17 40Z" fill="url(#pointer-gold)" stroke="#754900" strokeWidth="2" />
        </svg>
      </div>
      <svg viewBox="0 0 400 400" className="block h-auto w-full overflow-visible" role="img" aria-label="Omad barabani">
        <defs>
          <linearGradient id="drum-ring" x1="0" y1="0" x2="1" y2="1"><stop stopColor="#FFF1A5" /><stop offset="0.35" stopColor="#F5B301" /><stop offset="0.7" stopColor="#A85B05" /><stop offset="1" stopColor="#FFD957" /></linearGradient>
          <linearGradient id="drum-gold-sector" x1="0" y1="0" x2="0.7" y2="1"><stop stopColor="#FFD21A" /><stop offset="1" stopColor="#F5A30B" /></linearGradient>
          <linearGradient id="drum-banner-sector" x1="0" y1="0" x2="1" y2="1"><stop stopColor="#2ECC4F" /><stop offset="1" stopColor="#C6DE4A" /></linearGradient>
          <radialGradient id="drum-cap"><stop stopColor="#FFE98A" /><stop offset="0.65" stopColor="#F5B301" /><stop offset="1" stopColor="#A85B05" /></radialGradient>
        </defs>
        <g
          style={{
            transform: `rotate(${rotation}deg)`,
            transformBox: 'view-box',
            transformOrigin: 'center',
            transition: 'transform 5s cubic-bezier(.12,.72,.08,1)',
            willChange: 'transform',
          }}
          onTransitionEnd={onTransitionEnd}
        >
          {SECTORS.map((sector, index) => {
            const center = -90 + index * 45;
            const start = polarPoint(176, center - 22.5);
            const end = polarPoint(176, center + 22.5);
            const labelPoint = polarPoint(119, center);
            let textRotation = (center + 90 + 360) % 360;
            if (textRotation > 90 && textRotation < 270) textRotation -= 180;
            const fill = sector.color === 'banner'
              ? 'url(#drum-banner-sector)'
              : sector.color === 'dark' ? '#3A3028' : 'url(#drum-gold-sector)';
            const textFill = sector.color === 'dark' ? '#FFF4D8' : '#382817';
            return (
              <g key={`${sector.label.join('-')}-${index}`}>
                <path d={`M200 200 L${start.x} ${start.y} A176 176 0 0 1 ${end.x} ${end.y} Z`} fill={fill} stroke="#161616" strokeWidth="2" />
                <g transform={`translate(${labelPoint.x} ${labelPoint.y}) rotate(${textRotation})`} fill={textFill} textAnchor="middle" fontWeight="900">
                  <text y="-3" fontSize={sector.color === 'banner' ? '13' : '17'}>{sector.label[0]}</text>
                  <text y="16" fontSize="13">{sector.label[1]}</text>
                </g>
              </g>
            );
          })}
        </g>
        <circle cx="200" cy="200" r="188" fill="none" stroke="url(#drum-ring)" strokeWidth="18" />
        <circle cx="200" cy="200" r="176" fill="none" stroke="#FFE98A" strokeWidth="3" />
        <circle cx="200" cy="200" r="39" fill="url(#drum-ring)" stroke="#704000" strokeWidth="4" />
        <circle cx="200" cy="200" r="29" fill="url(#drum-cap)" stroke="#FFF0A0" strokeWidth="2" />
        <circle cx="200" cy="200" r="7" fill="#FFF4C2" />
      </svg>
    </div>
  );
}

export default function LuckyDrum({ onBack }) {
  const { tanga, xp } = useAccountStats();
  const [status, setStatus] = useState(null);
  const [statusLoading, setStatusLoading] = useState(true);
  const [now, setNow] = useState(Date.now());
  const [rotation, setRotation] = useState(0);
  const rotationRef = useRef(0);
  const pendingRewardRef = useRef(null);
  const spinningRef = useRef(false);
  const [requestingSpin, setRequestingSpin] = useState(false);
  const [spinning, setSpinning] = useState(false);
  const [error, setError] = useState('');
  const [reward, setReward] = useState(null);
  const [showOdds, setShowOdds] = useState(false);

  const refreshStatus = async () => {
    if (!supabase) throw new Error('Supabase ulanishi sozlanmagan.');
    const { data, error: rpcError } = await supabase.rpc('baraban_holati');
    if (rpcError) throw rpcError;
    const nextStatus = rpcPayload(data);
    if (!nextStatus || typeof nextStatus !== 'object') throw new Error('Baraban holati noto‘g‘ri qaytdi.');
    setStatus(nextStatus);
  };

  useEffect(() => {
    let active = true;
    refreshStatus()
      .catch((statusError) => { if (active) setError(statusError?.message || 'Baraban holatini yuklab bo‘lmadi.'); })
      .finally(() => { if (active) setStatusLoading(false); });
    const timer = window.setInterval(() => setNow(Date.now()), 1000);
    return () => { active = false; window.clearInterval(timer); };
  }, []);

  const nextTime = status?.keyingi ? new Date(status.keyingi).getTime() : NaN;
  const secondsLeft = Number.isFinite(nextTime) ? Math.max(0, Math.ceil((nextTime - now) / 1000)) : 0;
  const countdown = `${String(Math.floor(secondsLeft / 3600)).padStart(2, '0')}:${String(Math.floor((secondsLeft % 3600) / 60)).padStart(2, '0')}:${String(secondsLeft % 60).padStart(2, '0')}`;

  const spin = async () => {
    if (requestingSpin || spinning || status?.mumkin !== true) return;
    setError('');
    setRequestingSpin(true);
    try {
      if (!supabase) throw new Error('Supabase ulanishi sozlanmagan.');
      const { data, error: rpcError } = await supabase.rpc('baraban_aylantir');
      if (rpcError) throw rpcError;
      const result = rpcPayload(data);
      if (!result || typeof result !== 'object') throw new Error('Baraban natijasi noto‘g‘ri qaytdi.');
      const index = rewardSector(result);
      pendingRewardRef.current = { ...result, index };
      const target = (360 - index * 45) % 360;
      const current = rotationRef.current;
      const next = current + 6 * 360 + ((target - (current % 360) + 360) % 360);
      rotationRef.current = next;
      setRotation(next);
      spinningRef.current = true;
      setSpinning(true);
    } catch (spinError) {
      setError(spinError?.message || 'Barabanni aylantirib bo‘lmadi.');
    } finally {
      setRequestingSpin(false);
    }
  };

  const finishSpin = (event) => {
    if (event.propertyName !== 'transform' || !spinningRef.current) return;
    spinningRef.current = false;
    setSpinning(false);
    const result = pendingRewardRef.current;
    pendingRewardRef.current = null;
    if (!result) return;
    if (!updateHolatSnapshot(result.holat)) {
      void refreshHolat().catch((refreshError) => console.error('Hisob holatini yangilab bo‘lmadi:', refreshError));
    }
    setReward(result);
    void refreshStatus().catch((statusError) => setError(statusError?.message || 'Baraban holatini yangilab bo‘lmadi.'));
  };

  const background = reward?.fon_id == null ? null : resolveProfileBackground(reward.fon_id);
  const duplicateBanner = reward?.index === 7 && reward?.fon_id == null && Number(reward?.miqdor) === 100;

  return (
    <div className="mx-auto min-h-screen w-full max-w-md bg-white px-5 pb-28 pt-8 text-[#0F172A]">
      <button type="button" onClick={onBack} className="mb-5 flex items-center gap-1 rounded-xl px-2 py-2 text-sm font-semibold text-slate-600 transition-colors hover:bg-slate-100 active:scale-[0.98]">
        <ArrowLeft size={18} /> Resurslar
      </button>
      <h1 className="text-center text-2xl font-extrabold">Omad barabani</h1>
      <div className="mt-2 flex justify-center gap-4 text-sm font-semibold text-slate-600"><span>{tanga?.toLocaleString() ?? '—'} tanga</span><span>{xp?.toLocaleString() ?? '—'} XP</span></div>
      <DrumWheel rotation={rotation} onTransitionEnd={finishSpin} />
      {status?.mumkin === false && <p className="mt-2 text-center text-sm font-semibold text-slate-600">Keyingi urinish: {countdown}</p>}
      {error && <p role="alert" className="mt-3 text-center text-sm font-semibold text-rose-600">{error}</p>}
      <button type="button" onClick={spin} disabled={statusLoading || requestingSpin || spinning || status?.mumkin !== true} className="mt-5 flex min-h-14 w-full items-center justify-center gap-2 rounded-2xl bg-gradient-to-r from-[#F5B301] to-[#F97A18] px-5 text-lg font-extrabold text-white transition disabled:cursor-not-allowed disabled:opacity-50">
        {requestingSpin && <span className="h-5 w-5 animate-spin rounded-full border-2 border-white/40 border-t-white" />}
        Aylantirish
      </button>
      <button type="button" onClick={() => setShowOdds(true)} className="mt-4 w-full py-2 text-sm font-semibold text-slate-600 underline decoration-slate-300 underline-offset-4">Ehtimollar</button>

      {showOdds && <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/55 p-5" onClick={() => setShowOdds(false)}>
        <section role="dialog" aria-modal="true" aria-label="Ehtimollar" onClick={(event) => event.stopPropagation()} className="w-full max-w-sm rounded-3xl bg-white p-5">
          <div className="mb-4 flex items-center justify-between"><h2 className="text-lg font-extrabold">Ehtimollar</h2><button type="button" onClick={() => setShowOdds(false)} aria-label="Yopish" className="rounded-full px-3 py-1 text-xl text-slate-500">×</button></div>
          <ul className="space-y-3 text-sm font-semibold text-slate-700">{[['10 tanga', '35%'], ['20 XP', '25%'], ['20 tanga', '20%'], ['50 XP', '10%'], ['1 muz', '7%'], ['Banner', '3%']].map(([prize, chance]) => <li key={prize} className="flex justify-between"><span>{prize}</span><span className="tabular-nums">{chance}</span></li>)}</ul>
        </section>
      </div>}

      {reward && <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-5" onClick={() => setReward(null)}>
        <section role="dialog" aria-modal="true" aria-label="Sovrin" onClick={(event) => event.stopPropagation()} className="w-full max-w-sm overflow-hidden rounded-3xl bg-white text-center">
          {background && <img src={background.src} alt={background.title} className="h-48 w-full object-cover" />}
          <div className="p-6">
            <h2 className="text-xl font-extrabold">{duplicateBanner ? 'Bannerlar sizda bor, 100 tanga berildi' : `Sovrin: ${SECTORS[reward.index].label.join(' ')}`}</h2>
            {!duplicateBanner && background && <p className="mt-2 text-sm text-slate-600">{background.title}</p>}
            <button type="button" onClick={() => setReward(null)} className="mt-5 w-full rounded-xl bg-[#161616] px-4 py-3 font-bold text-white">Yopish</button>
          </div>
        </section>
      </div>}
    </div>
  );
}
