import React, { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { ArrowLeft, Gift, Coins, Zap, Snowflake, RefreshCw, X } from 'lucide-react';
import { supabase } from '../lib/supabase';
import { refreshHolat, updateHolatSnapshot } from '../lib/faollik';
import { resolveProfileBackground } from '../data/profileBackgrounds';

const SECTORS = [
  { label: ['10', 'TANGA'], color: 'orange' },
  { label: ['20', 'XP'], color: 'cream' },
  { label: ['20', 'TANGA'], color: 'orange' },
  { label: ['50', 'XP'], color: 'cream' },
  { label: ['10', 'TANGA'], color: 'orange' },
  { label: ['1', 'MUZ'], color: 'cream' },
  { label: ['20', 'XP'], color: 'orange' },
  { label: ['SUPER', ''], color: 'super' },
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
          <path d="M17 40 3 8Q2 3 8 3h18q6 0 5 5L17 40Z" fill="#F5B301" stroke="#FFFFFF" strokeWidth="2" />
        </svg>
      </div>
      <svg viewBox="0 0 400 400" className="block h-auto w-full overflow-visible" role="img" aria-label="Omad barabani">
        <defs>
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
            const fill = sector.color === 'super' ? '#16A34A' : sector.color === 'orange' ? '#F97C16' : '#FFF1D6';
            const textFill = sector.color === 'orange' || sector.color === 'super' ? '#FFFFFF' : '#9A3412';
            return (
              <g key={`${sector.label.join('-')}-${index}`}>
                <path d={`M200 200 L${start.x} ${start.y} A176 176 0 0 1 ${end.x} ${end.y} Z`} fill={fill} stroke="#FFF7E6" strokeWidth="2" />
                <g transform={`translate(${labelPoint.x} ${labelPoint.y}) rotate(${textRotation})`} fill={textFill} textAnchor="middle" fontWeight="900">
                  <text y={sector.color === 'super' ? '5' : '-3'} fontSize="17">{sector.label[0]}</text>
                  {sector.label[1] && <text y="16" fontSize="13">{sector.label[1]}</text>}
                </g>
              </g>
            );
          })}
        </g>
        <circle cx="200" cy="200" r="188" fill="none" stroke="#F5A30B" strokeWidth="18" />
        <circle cx="200" cy="200" r="176" fill="none" stroke="#FFF7E6" strokeWidth="3" />
        <circle cx="200" cy="200" r="39" fill="#FFFFFF" stroke="#F5A30B" strokeWidth="6" />
      </svg>
    </div>
  );
}

export default function LuckyDrum({ onBack }) {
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
  const [history, setHistory] = useState([]);
  const [historyLoading, setHistoryLoading] = useState(false);
  const [historyError, setHistoryError] = useState(false);

  const refreshHistory = async () => {
    setHistoryLoading(true);
    setHistoryError(false);
    try {
      if (!supabase) throw new Error('Supabase ulanishi sozlanmagan.');
      const { data, error: rpcError } = await supabase.rpc('baraban_tarix_olish');
      if (rpcError) throw rpcError;
      const rows = Array.isArray(data) ? data : (data ? [data] : []);
      setHistory(rows.slice().sort((a, b) => new Date(b.sana).getTime() - new Date(a.sana).getTime()));
    } catch (loadError) {
      console.error('Baraban tarixini yuklab bo‘lmadi:', loadError);
      setHistoryError(true);
    } finally {
      setHistoryLoading(false);
    }
  };

  useEffect(() => {
    if (showOdds) void refreshHistory();
  }, [showOdds]);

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
    if (showOdds) void refreshHistory();
    setReward(result);
    void refreshStatus().catch((statusError) => setError(statusError?.message || 'Baraban holatini yangilab bo‘lmadi.'));
  };

  const background = reward?.fon_id == null ? null : resolveProfileBackground(reward.fon_id);
  const duplicateBanner = reward?.index === 7 && reward?.fon_id == null && Number(reward?.miqdor) === 100;

  return (
    <div className="mx-auto min-h-screen w-full max-w-md bg-[#FFF7E6] px-5 pb-28 pt-8 text-[#0F172A]">
      <button type="button" onClick={onBack} className="mb-5 flex items-center gap-1 rounded-xl px-2 py-2 text-sm font-semibold text-slate-600 transition-colors hover:bg-slate-100 active:scale-[0.98]">
        <ArrowLeft size={18} /> Resurslar
      </button>
      <h1 className="text-center text-2xl font-extrabold">Omad barabani</h1>
      <DrumWheel rotation={rotation} onTransitionEnd={finishSpin} />
      {status?.mumkin === false && <p className="mt-2 text-center text-sm font-semibold text-slate-600">Keyingi urinish: {countdown}</p>}
      {error && <p role="alert" className="mt-3 text-center text-sm font-semibold text-rose-600">{error}</p>}
      <button type="button" onClick={spin} disabled={statusLoading || requestingSpin || spinning || status?.mumkin !== true} className="mt-5 flex min-h-14 w-full items-center justify-center gap-2 rounded-2xl bg-gradient-to-r from-[#F5A30B] to-[#F97C16] px-5 text-lg font-extrabold text-white transition disabled:cursor-not-allowed disabled:bg-none disabled:bg-[#FDE7C7] disabled:text-[#B45309]">
        {requestingSpin && <span className="h-5 w-5 animate-spin rounded-full border-2 border-white/40 border-t-white" />}
        Aylantirish
      </button>
      <button type="button" onClick={() => setShowOdds(true)} className="mt-4 w-full py-2 text-sm font-semibold text-slate-600 underline decoration-slate-300 underline-offset-4">Yutuqlar tarixi</button>

      {showOdds && typeof document !== 'undefined' && createPortal(<div className="fixed inset-0 z-[90] flex items-end justify-center bg-black/45" onClick={() => setShowOdds(false)}>
        <section role="dialog" aria-modal="true" aria-label="Yutuqlar tarixi" onClick={(event) => event.stopPropagation()} className="w-full max-w-md max-h-[85vh] overflow-hidden rounded-t-[28px] bg-white shadow-2xl">
          <div className="flex justify-center pt-3"><span className="h-1 w-10 rounded-full bg-slate-300" /></div>
          <header className="flex items-center justify-between px-5 pb-3 pt-4"><h2 className="text-lg font-extrabold">Yutuqlar tarixi</h2><button type="button" onClick={() => setShowOdds(false)} aria-label="Yopish" className="rounded-full bg-slate-100 p-2 text-slate-500"><X size={18} /></button></header>
          <div className="max-h-[calc(85vh-132px)] overflow-y-auto px-5 pb-3">
            {historyLoading ? <div className="space-y-3" aria-label="Yuklanmoqda">{Array.from({ length: 4 }, (_, i) => <div key={i} className="flex items-center gap-3 rounded-2xl bg-slate-50 p-3"><span className="h-11 w-11 animate-pulse rounded-xl bg-slate-200" /><span className="flex-1"><i className="mb-2 block h-3 w-28 animate-pulse rounded bg-slate-200" /><i className="block h-2.5 w-20 animate-pulse rounded bg-slate-100" /></span></div>)}</div>
              : historyError ? <div className="py-8 text-center"><p className="mb-3 text-sm text-slate-500">Tarixni yuklab bo‘lmadi.</p><button type="button" onClick={refreshHistory} className="inline-flex items-center gap-2 rounded-xl bg-indigo-50 px-4 py-2 text-sm font-bold text-indigo-700"><RefreshCw size={15} />Qayta urinish</button></div>
                : history.length === 0 ? <p className="py-10 text-center text-sm font-medium text-slate-500">Hali yutuq yo‘q. Barabanni aylantiring!</p>
                  : <ul className="space-y-2">{history.map((row, index) => {
                    const prize = String(row.sovrin || '').toLocaleLowerCase();
                    const amount = Number(row.miqdor);
                    const isBanner = prize.includes('banner') || row.fon_id != null;
                    const isSuper = isBanner || amount === 100;
                    const backgroundItem = isBanner ? resolveProfileBackground(row.fon_id) : null;
                    const name = isSuper ? (isBanner ? 'Super sovg‘a' : '+100 tanga') : prize.includes('muz') || prize.includes('ice') ? '1 ta muz' : prize.includes('xp') ? `+${amount} XP` : `+${amount} tanga`;
                    const icon = backgroundItem ? <img src={backgroundItem.src} alt="" className="h-full w-full object-cover" /> : isSuper ? <Gift size={21} /> : prize.includes('muz') || prize.includes('ice') ? <Snowflake size={21} /> : prize.includes('xp') ? <Zap size={21} /> : <Coins size={21} />;
                    const date = new Date(row.sana);
                    const dateLabel = Number.isNaN(date.getTime()) ? '' : new Intl.DateTimeFormat('uz-UZ', { timeZone: 'Asia/Tashkent', day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit', hourCycle: 'h23' }).format(date);
                    return <li key={`${row.sana}-${index}`} className="flex items-center gap-3 rounded-2xl bg-slate-50 p-3"><span className={`flex h-11 w-11 shrink-0 items-center justify-center overflow-hidden rounded-xl ${isSuper ? 'bg-amber-100 text-amber-600' : 'bg-indigo-50 text-indigo-600'}`}>{icon}</span><span className="min-w-0 flex-1"><span className="block truncate text-sm font-bold text-slate-800">{name}</span><time className="mt-0.5 block text-xs text-slate-500">{dateLabel}</time></span></li>;
                  })}</ul>}
          </div>
          <p className="border-t border-slate-100 px-5 pb-[calc(env(safe-area-inset-bottom)+1rem)] pt-3 text-center text-[11px] leading-relaxed text-slate-400">Ehtimollar: 10 tanga 35%, 20 XP 25%, 20 tanga 20%, 50 XP 10%, 1 muz 7%, Super 3%</p>
        </section>
      </div>, document.body)}
      {reward && typeof document !== 'undefined' && createPortal(<div className="drum-reward-backdrop fixed inset-0 z-[100] flex items-center justify-center p-5" onClick={() => setReward(null)}>
        <section role="dialog" aria-modal="true" aria-label="Sovrin" onClick={(event) => event.stopPropagation()} className="drum-reward-card relative w-full max-w-sm overflow-hidden rounded-[28px] bg-white px-6 pb-6 pt-7 text-center shadow-2xl">
          <div className="drum-confetti" aria-hidden="true">{Array.from({ length: 24 }, (_, i) => <i key={i} style={{ '--i': i, '--left': `${50 + (i - 12) * 3}%`, '--x': `${(i - 12) * 9}px`, '--rot': `${i * 43}deg` }} />)}</div>
          <div className="drum-prize-orbit" aria-hidden="true" />
          <div className="drum-prize-icon relative mx-auto mb-4 flex h-[120px] w-[120px] items-center justify-center overflow-hidden rounded-full bg-indigo-50">
            {background ? <img src={background.src} alt={background.title} className="h-full w-full object-cover" /> : <PrizeIcon reward={reward} />}
          </div>
          <p className="text-sm font-bold uppercase tracking-[0.18em] text-indigo-600">Tabriklaymiz!</p>
          <h2 className="mt-2 text-3xl font-black text-slate-900">{reward.index === 7 ? 'Super sovg‘a' : `+${reward.miqdor} ${reward.index === 5 ? 'muz' : SECTORS[reward.index].label[1]}`}</h2>
          <p className="mt-2 text-sm text-slate-600">{duplicateBanner ? 'Bu banner sizda bor edi. O‘rniga 100 tanga qo‘shildi.' : background ? background.title : reward.index === 7 ? '+100 tanga sovrini' : 'Sovrin hisobingizga qo‘shildi.'}</p>
          <button type="button" onClick={() => setReward(null)} className="mt-6 w-full rounded-2xl bg-gradient-to-r from-[#4F46E5] to-[#7C3AED] px-4 py-3.5 font-extrabold text-white">Ajoyib</button>
        </section>
      </div>, document.body)}
      <style>{`
        .drum-reward-backdrop { background: rgb(15 23 42 / 45%); backdrop-filter: blur(6px); -webkit-backdrop-filter: blur(6px); }
        .drum-reward-card { animation: drum-pop .42s cubic-bezier(.2,.8,.2,1) both; }
        .drum-prize-orbit { position:absolute; width:142px; height:142px; left:calc(50% - 71px); top:17px; border-radius:50%; background: repeating-conic-gradient(from 0deg, #ffd75a 0deg 8deg, transparent 8deg 20deg); opacity:.48; animation: drum-rays 18s linear infinite; }
        .drum-prize-icon { z-index:1; box-shadow:0 0 0 7px #fff, 0 0 25px #f5c24466; }
        .drum-confetti { position:absolute; inset:0; overflow:hidden; pointer-events:none; }
        .drum-confetti i { position:absolute; left:var(--left); top:25%; width:7px; height:11px; border-radius:2px; background:hsl(calc(var(--i)*37),85%,58%); opacity:0; animation:drum-confetti 2s ease-out calc(var(--i)*12ms) both; }
        @keyframes drum-pop { from { opacity:0; transform:scale(.82); } to { opacity:1; transform:scale(1); } }
        @keyframes drum-rays { to { transform:rotate(360deg); } }
        @keyframes drum-confetti { 8% { opacity:1; } to { opacity:0; transform:translate(var(--x), 210px) rotate(var(--rot)); } }
        @media (prefers-reduced-motion: reduce) { .drum-reward-card,.drum-prize-orbit,.drum-confetti i { animation:none !important; } }
      `}</style>
    </div>
  );
}

function PrizeIcon({ reward }) {
  const isXp = reward.index === 1 || reward.index === 3;
  const isIce = reward.index === 5;
  return <svg viewBox="0 0 100 100" className="h-16 w-16" aria-hidden="true">
    {isXp ? <path d="M57 8 25 53h22l-5 39 34-51H54z" fill="#7C3AED" stroke="#4F46E5" strokeWidth="4" strokeLinejoin="round" />
      : isIce ? <path d="M50 7 77 23v32L50 87 23 55V23zm0 0v80M23 23l54 32M77 23 23 55" fill="#A5F3FC" stroke="#0891B2" strokeWidth="4" strokeLinejoin="round" />
        : <><ellipse cx="50" cy="50" rx="36" ry="36" fill="#FFD75A" stroke="#D18A00" strokeWidth="5" /><ellipse cx="50" cy="50" rx="25" ry="25" fill="none" stroke="#F5A30B" strokeWidth="4" /><path d="M55 31c-3-4-18-3-18 5 0 10 25 4 25 16 0 9-14 14-25 7m13-33v48" fill="none" stroke="#B56C00" strokeWidth="5" strokeLinecap="round" /></>}
  </svg>;
}
