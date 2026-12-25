import React, { useState, useEffect, useCallback, useMemo } from 'react';
import { Lock, Sparkles, AlertCircle, DoorClosed } from 'lucide-react';
import BookReader from '../components/BookReader';
import AccountValue from '../components/AccountValue';
import {
  getCachedLevel,
  getCachedLevels,
  getLevel,
  getLevels,
  getPublicDataError,
  refreshPublicData,
  subscribeToLessonData,
} from '../lib/lessons';
import {
  getCompleted,
  getLastReadLevelId,
  saveCompleted,
} from '../lib/readerStorage';
import { useLanguage } from '../lib/language';
import { useAccountStats } from '../lib/useAccountStats';
import QuizPage from './QuizPage';
import { imtihonHolati } from '../services/quizService';

// SVG 4-burchakli yulduz (#FFD800)
function GoldenStar({ size = 24, className = "" }) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="#FFD800"
      className={`shrink-0 drop-shadow-[0_0_8px_rgba(255,216,0,0.6)] ${className}`}
    >
      <path d="M12 0 L14.5 8.5 L24 12 L14.5 15.5 L12 24 L9.5 15.5 L0 12 L9.5 8.5 Z" />
    </svg>
  );
}

// SVG Yumshoq bulutlar guruhi (#93B7FF)
function CloudCluster({ className = "" }) {
  return (
    <svg width="76" height="42" viewBox="0 0 76 42" fill="none" className={className}>
      <ellipse cx="28" cy="24" rx="20" ry="14" fill="#88B0FA" opacity="0.9" />
      <ellipse cx="50" cy="20" rx="22" ry="16" fill="#A4C4FF" opacity="0.95" />
      <circle cx="36" cy="14" r="14" fill="#BBD4FF" />
      <ellipse cx="64" cy="26" rx="10" ry="8" fill="#88B0FA" opacity="0.8" />
    </svg>
  );
}

// Qadimiy Sharqona Eshik / Darvoza (Class Gateway Portal)
function ClassGatePortal({ gradeNumber, gradeTitle }) {
  const { t } = useLanguage();
  return (
    <div className="relative my-8 min-[360px]:my-10 px-1 min-[360px]:px-2 flex flex-col items-center select-none w-full">
      {/* Nurlar va nur taralishi */}
      <div className="absolute inset-0 bg-gradient-to-b from-[#FFD800]/10 via-transparent to-transparent blur-xl pointer-events-none" />

      {/* Eshik / Ark konteyneri */}
      <div className="relative w-full max-w-[305px] min-[360px]:max-w-[340px] bg-gradient-to-b from-[#1C2333]/95 to-[#121622]/95 border-2 border-[#D4921A]/70 rounded-2xl min-[360px]:rounded-3xl pt-6 min-[360px]:pt-7 pb-3.5 min-[360px]:pb-4 px-3 min-[360px]:px-4 shadow-[0_10px_35px_rgba(0,0,0,0.8),0_0_20px_rgba(212,146,26,0.25)] flex flex-col items-center">

        {/* Yuqori Ark Naqshi (Oriental Crown) - Darvoza ustida, hech narsa uni to'sib qo'ymaydi */}
        <div className="absolute -top-4 min-[360px]:-top-5 z-20 px-3.5 min-[360px]:px-5 py-1 min-[360px]:py-1.5 rounded-full bg-gradient-to-r from-[#8A5507] via-[#D4921A] to-[#8A5507] border-2 border-[#FFE885] shadow-[0_6px_20px_rgba(212,146,26,0.7)] flex items-center gap-1.5 min-[360px]:gap-2">
          <Sparkles className="w-3 h-3 min-[360px]:w-3.5 min-[360px]:h-3.5 text-white animate-spin shrink-0" style={{ animationDuration: '4s' }} />
          <span className="text-[11px] min-[360px]:text-[13px] font-extrabold uppercase tracking-wider text-white drop-shadow whitespace-nowrap">
            {t('{grade}-sinf Darvozasi', { grade: gradeNumber })}
          </span>
          <Sparkles className="w-3 h-3 min-[360px]:w-3.5 min-[360px]:h-3.5 text-white animate-spin shrink-0" style={{ animationDuration: '4s' }} />
        </div>

        {/* Ark / Eshik grafikasi (SVG Sharqona Qasr Eshigi) */}
        <div className="relative w-full flex flex-col items-center justify-center mt-1">
          <svg width="220" height="95" viewBox="0 0 220 95" fill="none" className="drop-shadow-lg max-w-[190px] min-[360px]:max-w-[220px] w-full h-auto">
            {/* Tashqi arka devori */}
            <path
              d="M 20 95 L 20 50 Q 20 15, 110 8 Q 200 15, 200 50 L 200 95 Z"
              fill="#161B26"
              stroke="#D4921A"
              strokeWidth="2.5"
            />
            {/* Ichki qadimiy yog'och eshik */}
            <path
              d="M 38 95 L 38 52 Q 38 24, 110 18 Q 182 24, 182 52 L 182 95 Z"
              fill="#261A0E"
              stroke="#8A5507"
              strokeWidth="2"
            />
            {/* Eshik bo'linmasi (ikkita qanot) */}
            <line x1="110" y1="18" x2="110" y2="95" stroke="#8A5507" strokeWidth="2.5" strokeDasharray="3 3" />

            {/* Eshik halqalari / dastaklari */}
            <circle cx="95" cy="62" r="6" stroke="#FFD800" strokeWidth="2" fill="#3D2914" />
            <circle cx="125" cy="62" r="6" stroke="#FFD800" strokeWidth="2" fill="#3D2914" />

            {/* Naqshlar */}
            <path d="M 60 76 Q 110 58, 160 76" stroke="#D4921A" strokeWidth="1.2" strokeDasharray="4 4" fill="none" />
            <path d="M 60 44 Q 110 28, 160 44" stroke="#D4921A" strokeWidth="1.2" strokeDasharray="4 4" fill="none" />
          </svg>

          {/* Markaziy mavzu nishoni - Sal pastroqqa tushirilgan va markazlashgan */}
          <div className="absolute top-[44px] min-[360px]:top-[48px] z-10 flex items-center justify-center">
            <div className="px-2.5 min-[360px]:px-3.5 py-1 min-[360px]:py-1.5 rounded-lg min-[360px]:rounded-xl bg-[#0C0F18]/95 border border-[#FFD800]/70 shadow-[0_4px_12px_rgba(0,0,0,0.8)] flex items-center gap-1.5 backdrop-blur-md">
              <DoorClosed className="w-3.5 h-3.5 min-[360px]:w-4 min-[360px]:h-4 text-[#FFD800] shrink-0" />
              <span className="text-[10px] min-[360px]:text-[11px] font-bold text-white tracking-wide whitespace-nowrap">
                {gradeTitle.replace(/(\d+)\s+Level/i, (_, number) => `${number} ${t('Level')}`)}
              </span>
            </div>
          </div>
        </div>

        {/* Burchak bezaklari */}
        <div className="absolute top-2 left-2 text-[#D4921A] text-xs">✦</div>
        <div className="absolute top-2 right-2 text-[#D4921A] text-xs">✦</div>
      </div>
    </div>
  );
}

export default function RoadmapPage({ onNavigate, onLevelOpenChange, resumeActionRef }) {
  const { t } = useLanguage();
  const { tanga, xp, loading: statsLoading } = useAccountStats();
  const [toast, setToast] = useState(null);
  const [shakingId, setShakingId] = useState(null);
  const [levels, setLevels] = useState(() => getCachedLevels());
  const [levelsLoading, setLevelsLoading] = useState(() => (
    !getCachedLevels() && !getPublicDataError()
  ));
  const [levelsError, setLevelsError] = useState(() => (getCachedLevels() ? '' : getPublicDataError()));
  const [selectedLevel, setSelectedLevel] = useState(null);
  const [readerLevel, setReaderLevel] = useState(null);
  const [readerError, setReaderError] = useState('');
  const [quizLaunch, setQuizLaunch] = useState(null);

  const roadmapLevels = useMemo(
    () => (levels || [])
      .filter((level) => (
        level.sinf >= 6
        && level.sinf <= 11
        && Number.isInteger(Number(level.tartib))
        && Number(level.tartib) >= 1
        && Number(level.tartib) <= 12
      ))
      .sort((first, second) => first.sinf - second.sinf
        || Number(first.tartib) - Number(second.tartib))
      .map((level, index) => ({
        ...level,
        nom: /^(?:[1-9]|1[0-2]) Level$/.test(level.nom)
          ? level.nom
          : `${level.tartib} Level`,
        progressionId: index + 1,
      })),
    [levels],
  );
  const examStatusLevelIds = useMemo(
    () => [...new Set(roadmapLevels.slice(0, -1).map((level) => level.id))],
    [roadmapLevels],
  );

  useEffect(() => {
    const syncCache = () => {
      const cachedLevels = getCachedLevels();
      if (cachedLevels) setLevels(cachedLevels);
      setLevelsError(cachedLevels ? '' : getPublicDataError());
      setLevelsLoading(!cachedLevels && !getPublicDataError());
    };
    const unsubscribe = subscribeToLessonData(syncCache);
    if (!getCachedLevels() && !getPublicDataError()) {
      getLevels().catch((error) => {
        setLevelsError(error instanceof Error ? error.message : 'Levellarni yuklab bo‘lmadi.');
        setLevelsLoading(false);
      });
    }
    return unsubscribe;
  }, []);

  // ─── Completed holati (localStorage dan); faqat birinchi level ochiq ───
  const [completedIds, setCompletedIds] = useState(() => getCompleted());
  const [passedLevelIds, setPassedLevelIds] = useState([]);

  useEffect(() => {
    if (!examStatusLevelIds.length) return undefined;
    let active = true;
    let hasLoggedStatusError = false;
    Promise.all(examStatusLevelIds.map(async (levelId) => {
      try {
        const status = await imtihonHolati(levelId);
        return status?.ok && status.otgan ? String(levelId) : null;
      } catch (error) {
        if (!hasLoggedStatusError) {
          hasLoggedStatusError = true;
          console.error('Level imtihon holatini yuklab bo‘lmadi:', error);
        }
        return null;
      }
    })).then((ids) => active && setPassedLevelIds(ids.filter(Boolean)));
    return () => { active = false; };
  }, [examStatusLevelIds]);

  const getPrevLevelName = useCallback((progressionId) => {
    const previous = roadmapLevels.find((level) => level.progressionId === progressionId - 1);
    return previous?.nom || roadmapLevels[0]?.nom || t('oldingi level');
  }, [roadmapLevels, t]);
  const getLocalizedLevelName = (name) => name.replace(/(\d+)\s+Level/i, (_, number) => `${number} ${t('Level')}`);

  const isUnlocked = useCallback((progressionId) => {
    if (progressionId === 1) return true;
    const previous = roadmapLevels.find((level) => level.progressionId === progressionId - 1);
    return Boolean(previous && passedLevelIds.includes(String(previous.id)));
  }, [roadmapLevels, passedLevelIds]);
  const isCompleted = useCallback((levelId) => completedIds.includes(levelId), [completedIds]);

  const getProgress = useCallback((levelId) => {
    if (isCompleted(levelId)) return 100;
    if (isUnlocked(levelId)) return 0;
    return 0;
  }, [isCompleted, isUnlocked]);

  const handleCardClick = (level) => {
    if (!isUnlocked(level.progressionId)) {
      setShakingId(level.id);
      setToast(t('🔒 "{lesson}" qulflangan. Avval {previous} ni yakunlang!', {
        lesson: getLocalizedLevelName(level.nom),
        previous: getLocalizedLevelName(getPrevLevelName(level.progressionId)),
      }));
      setTimeout(() => setShakingId(null), 500);
      setTimeout(() => setToast(null), 3000);
      return;
    }

    setSelectedLevel(level);
    setReaderLevel(getCachedLevel(level.id));
    setReaderError('');
    onLevelOpenChange?.(true);
  };

  const handleClose = () => {
    setSelectedLevel(null);
    setReaderLevel(null);
    onLevelOpenChange?.(false);
  };

  const resumeLastRead = useCallback(() => {
    if (selectedLevel) return;
    const lastReadLevelId = getLastReadLevelId();
    const level = roadmapLevels.find((item) => String(item.id) === String(lastReadLevelId))
      || roadmapLevels[0];
    if (!level) return;
    setSelectedLevel(level);
    setReaderLevel(getCachedLevel(level.id));
    setReaderError('');
    onLevelOpenChange?.(true);
  }, [roadmapLevels, selectedLevel, onLevelOpenChange]);

  useEffect(() => {
    if (!resumeActionRef) return undefined;
    resumeActionRef.current = resumeLastRead;
    return () => {
      if (resumeActionRef.current === resumeLastRead) resumeActionRef.current = null;
    };
  }, [resumeActionRef, resumeLastRead]);

  useEffect(() => {
    if (selectedLevel || !roadmapLevels.length) return;
    let target = null;
    try {
      target = JSON.parse(window.sessionStorage.getItem('tarixiy-open-highlight') || 'null');
    } catch {
      target = null;
    }
    if (!target?.levelId) return;
    const level = roadmapLevels.find((item) => String(item.id) === String(target.levelId));
    if (!level) return;
    setSelectedLevel(level);
    setReaderLevel(getCachedLevel(level.id));
    setReaderError('');
    onLevelOpenChange?.(true);
  }, [roadmapLevels, selectedLevel, onLevelOpenChange]);

  useEffect(() => {
    if (!selectedLevel) return undefined;
    const cachedLevel = getCachedLevel(selectedLevel.id);
    if (cachedLevel) return undefined;
    let active = true;
    getLevel(selectedLevel.id)
      .then((level) => {
        if (active) setReaderLevel(level);
      })
      .catch((error) => {
        if (active) setReaderError(error instanceof Error ? error.message : 'Darslarni yuklab bo‘lmadi.');
      });
    return () => { active = false; };
  }, [selectedLevel]);

  const retryLoadingLevels = () => {
    setLevelsError('');
    setLevelsLoading(true);
    refreshPublicData().then((result) => {
      if (result) {
        setLevels(result);
        setLevelsError('');
      } else {
        setLevelsError(getPublicDataError() || 'Levellarni yuklab bo‘lmadi.');
      }
      setLevelsLoading(false);
    });
  };

  const handleFinish = useCallback(() => {
    const progressionId = selectedLevel?.progressionId;
    if (!progressionId) return;

    const newCompleted = [...completedIds];
    if (!newCompleted.includes(progressionId)) newCompleted.push(progressionId);
    setCompletedIds(newCompleted);
    saveCompleted(newCompleted);

    const lastLesson = readerLevel?.darslar?.[readerLevel.darslar.length - 1];
    setQuizLaunch(lastLesson?.id ? {
      tur: newCompleted.length > 0 && newCompleted.length % 3 === 0 ? 'imtihon' : 'mini',
      darsId: lastLesson.id,
      levelId: selectedLevel.id,
    } : null);
    setSelectedLevel(null);
    onLevelOpenChange?.(false);
  }, [completedIds, onLevelOpenChange, selectedLevel, readerLevel]);

  useEffect(() => {
    return () => {
      onLevelOpenChange?.(false);
    };
  }, [onLevelOpenChange]);

  if (quizLaunch) {
    return (
      <QuizPage
        tur={quizLaunch.tur}
        darsId={quizLaunch.darsId}
        levelId={quizLaunch.levelId}
        onNavigateHome={() => setQuizLaunch(null)}
      />
    );
  }

  if (selectedLevel) {
    if (readerError) {
      return (
        <div className="flex min-h-screen flex-col items-center justify-center gap-4 bg-white px-5 text-center">
          <p role="alert" className="text-sm text-red-700">{readerError}</p>
          <button type="button" onClick={handleClose} className="rounded-xl bg-[#E8B84B] px-4 py-2 font-semibold text-[#2A2A2A]">{t('Orqaga')}</button>
        </div>
      );
    }
    if (!readerLevel) {
      return (
        <div className="flex min-h-screen flex-col items-center justify-center gap-4 bg-white px-5 text-center text-sm text-[#6F6A62]">
          <p>{t('Yuklanmoqda...')}</p>
          <button type="button" onClick={handleClose} className="rounded-xl bg-[#E8B84B] px-4 py-2 font-semibold text-[#2A2A2A]">{t('Orqaga')}</button>
        </div>
      );
    }
    if (readerLevel.darslar.length === 0) {
      return (
        <div className="flex min-h-screen flex-col items-center justify-center gap-4 bg-white px-5 text-center">
          <p className="text-sm text-[#6F6A62]">{t('Bu levelda e’lon qilingan darslar mavjud emas.')}</p>
          <button type="button" onClick={handleClose} className="rounded-xl bg-[#E8B84B] px-4 py-2 font-semibold text-[#2A2A2A]">{t('Orqaga')}</button>
        </div>
      );
    }
    return (
      <BookReader
        level={readerLevel}
        onClose={handleClose}
        onFinish={handleFinish}
      />
    );
  }

  if (levelsLoading) {
    return <div className="flex min-h-screen items-center justify-center bg-white text-sm text-[#6F6A62]">{t('Yuklanmoqda...')}</div>;
  }
  if (levelsError) {
    return (
      <div className="flex min-h-screen flex-col items-center justify-center gap-4 bg-white px-5 text-center text-sm text-red-700">
        <p role="alert">{levelsError}</p>
        <button type="button" onClick={retryLoadingLevels} className="rounded-xl bg-[#E8B84B] px-4 py-2 font-semibold text-[#2A2A2A]">{t('Qayta urinish')}</button>
      </div>
    );
  }
  if (roadmapLevels.length === 0) {
    return <div className="flex min-h-screen items-center justify-center bg-white px-5 text-center text-sm text-[#6F6A62]">{t('Hozircha levellar mavjud emas.')}</div>;
  }

  return (
    <div className="text-[#1E293B] relative select-none pb-28 w-full overflow-x-hidden bg-white">

      {/* ── FIXED FROZEN BACKGROUND IMAGE (Telefon ramkasi ichida qoladi) ── */}
      <img
        src="/roadmap_bg.jpg"
        alt=""
        aria-hidden="true"
        className="fixed top-0 left-1/2 -translate-x-1/2 w-full max-w-[430px] h-screen object-cover z-0 pointer-events-none select-none"
      />

      {/* Scrollable content sits above fixed bg */}
      <div className="relative z-10 w-full">

        {/* ─── YUQORI SARLAVHA: Darslar + XP & Tanga (FIXED) ─── */}
        <header className="fixed top-0 left-1/2 -translate-x-1/2 w-full max-w-[430px] z-40 bg-[#0D1117] border-b border-[#21262D] pt-[calc(env(safe-area-inset-top)+0.75rem)] pb-3 px-4 shadow-sm">
          <div className="flex items-center justify-between">
            <h1 className="text-[18px] min-[360px]:text-[20px] sm:text-[22px] font-extrabold text-white tracking-tight truncate drop-shadow-md">
              {t('Darslar')}
            </h1>

            {/* O'ng tomon: XP (Top Reyting) + Tanga (Magazin) */}
            <div className="flex items-center gap-2 shrink-0">
              <button
                type="button"
                onClick={() => onNavigate?.('ranking')}
                className="flex items-center gap-1.5 bg-white/95 hover:bg-white border border-white/60 rounded-full px-2.5 py-1.5 transition-all active:scale-95 cursor-pointer group shadow-sm"
              >
                <span className="text-[11px] font-black text-[#1E40AF]">XP</span>
                <AccountValue
                  value={xp?.toLocaleString()}
                  loading={statsLoading}
                  className="text-[13px] font-black text-[#1E293B]"
                  skeletonClassName="h-3 w-8 bg-[#CBD5E1]"
                  loadingLabel={t('XP yuklanmoqda')}
                />
              </button>

              {/* Sariq Tanga → Magazin */}
              <button
                type="button"
                onClick={() => onNavigate?.('magazin')}
                className="flex items-center gap-1.5 bg-white/95 hover:bg-white border border-white/60 rounded-full px-2.5 py-1.5 transition-all active:scale-95 cursor-pointer group shadow-sm"
              >
                <svg width="18" height="18" viewBox="0 0 24 24" className="shrink-0 group-hover:scale-110 transition-transform">
                  <circle cx="12" cy="12" r="10" fill="#FFB800" />
                  <circle cx="12" cy="12" r="7.5" fill="#E6A200" />
                  <circle cx="12" cy="12" r="6" fill="#FFD54F" />
                  <text x="12" y="16" textAnchor="middle" fontSize="10" fontWeight="bold" fill="#B8860B">$</text>
                </svg>
                <AccountValue
                  value={tanga?.toLocaleString()}
                  loading={statsLoading}
                  className="text-[13px] font-black text-[#1E293B]"
                  skeletonClassName="h-3 w-8 bg-[#CBD5E1]"
                  loadingLabel={t('Tanga yuklanmoqda')}
                />
              </button>
            </div>
          </div>
        </header>

        {/* Header uchun bo'sh joy (spacer) */}
        <div className="h-[calc(64px+env(safe-area-inset-top))] w-full flex-shrink-0" />

        {/* Toast Alert */}
        {toast && (
          <div className="fixed top-[calc(env(safe-area-inset-top)+4rem)] left-1/2 -translate-x-1/2 w-[92%] max-w-[390px] z-50 p-3 min-[360px]:p-3.5 rounded-2xl bg-white border border-[#3B82F6]/50 text-[12px] min-[360px]:text-[13px] text-[#0F172A] shadow-2xl flex items-center gap-2.5 animate-bounce">
            <AlertCircle className="w-4 h-4 text-[#2563EB] shrink-0" />
            <span className="leading-snug font-medium">{toast}</span>
          </div>
        )}

        {/* ─── QUEST PATH CONTAINER ─── */}
        <main className="px-2 min-[360px]:px-3 pt-4 min-[360px]:pt-5 relative">

          {/* 1-10 Level dan oldin yo'lak tepasidagi 5-SINF SARLAVHASI / ESHIGI */}
          <div className="mb-6 min-[360px]:mb-8">
            <div className="relative w-full max-w-[305px] min-[360px]:max-w-[340px] mx-auto bg-gradient-to-r from-[#D4921A]/20 via-[#D4921A]/40 to-[#D4921A]/20 border-2 border-[#D4921A] rounded-2xl py-2.5 min-[360px]:py-3 px-3 min-[360px]:px-4 shadow-[0_4px_25px_rgba(212,146,26,0.3)] text-center">
              <div className="flex items-center justify-center gap-1.5 min-[360px]:gap-2">
                <Sparkles className="w-3.5 h-3.5 min-[360px]:w-4 min-[360px]:h-4 text-[#FFD800] shrink-0" />
                <h2 className="text-[14px] min-[360px]:text-[16px] sm:text-[17px] font-extrabold text-white tracking-wide uppercase drop-shadow">
                    {t('{first}–{last}-sinf', {
                      first: roadmapLevels[0].sinf,
                      last: roadmapLevels[roadmapLevels.length - 1].sinf,
                    })}
                </h2>
                <Sparkles className="w-3.5 h-3.5 min-[360px]:w-4 min-[360px]:h-4 text-[#FFD800] shrink-0" />
              </div>
              <p className="text-[10.5px] min-[360px]:text-[11px] font-medium text-white/75 mt-0.5">
                {roadmapLevels.length} {t('ta level')}
              </p>
            </div>
          </div>

          {/* 1 Level ustidagi to'g'ri qaratilgan "Sizning darsingiz shu yerda" ko'rsatkichi */}
          <div className="relative mb-2 pl-2 min-[360px]:pl-4 flex flex-col items-start z-30">
            <div className="flex items-center gap-1.5 min-[360px]:gap-2 bg-[#222634] border border-[#353B4F] text-white px-2.5 min-[360px]:px-3.5 py-1 min-[360px]:py-1.5 rounded-xl shadow-2xl animate-bounce">
              <span className="text-[11px] min-[360px]:text-[12px] font-bold tracking-wide whitespace-nowrap text-white">
                {t('Sizning darsingiz shu yerda')}
              </span>
              <div className="w-2 h-2 rounded-full bg-[#0080FF] animate-ping shrink-0" />
            </div>
            {/* Pastga qaratilgan kichik ko'rsatkich nayzasi */}
            <div className="w-0 h-0 border-l-[6px] border-l-transparent border-r-[6px] border-r-transparent border-t-[7px] border-t-[#222634] ml-6 min-[360px]:ml-8 -mt-0.5" />
          </div>

          {/* Bazadagi levellarning zigzag yo‘li */}
          <div className="space-y-10 min-[360px]:space-y-12 relative pt-2">
            {roadmapLevels.map((level, index) => {
              const isLeft = index % 2 === 0;
              const isShaking = shakingId === level.id;
              const isOpen = isUnlocked(level.progressionId);
              const progress = getProgress(level.progressionId);
              const nextLevel = roadmapLevels[index + 1];

              const isEndOfGrade = Boolean(nextLevel && nextLevel.sinf !== level.sinf);

              return (
                <div key={level.id} className="relative">

                  {/* ── KARTA SATRI ── */}
                  <div className={`flex items-center ${isLeft ? 'justify-start pl-1 min-[360px]:pl-3 sm:pl-4' : 'justify-end pr-1 min-[360px]:pr-3 sm:pr-4'}`}>

                    {/* 3D Duolingo uslubidagi Karta */}
                    <div
                      onClick={() => handleCardClick(level)}
                      className={`relative w-[138px] h-[138px] min-[360px]:w-[148px] min-[360px]:h-[148px] min-[390px]:w-[155px] min-[390px]:h-[155px] sm:w-[160px] sm:h-[160px] rounded-[22px] min-[360px]:rounded-[26px] p-3 min-[360px]:p-4 flex flex-col justify-between cursor-pointer transition-all duration-150 select-none group shrink-0 ${isShaking ? 'animate-shake' : ''} ${isOpen
                          ? 'bg-gradient-to-b from-[#D4921A] to-[#B8760A] border-b-[6px] min-[360px]:border-b-[8px] border-[#8A5507] shadow-[0_12px_28px_rgba(180,110,10,0.5)] active:translate-y-1 active:border-b-[3px]'
                          : 'bg-[#1A1C24] border-b-[6px] min-[360px]:border-b-[8px] border-[#111318] shadow-[0_8px_18px_rgba(0,0,0,0.7)] active:translate-y-1 active:border-b-[3px] hover:bg-[#1E2028]'
                        }`}
                    >
                      {/* Yuqori qism: Foiz va Qulf belgisi */}
                      <div className="flex items-center justify-between">
                        <span className={`text-[21px] min-[360px]:text-[24px] font-extrabold leading-none tracking-tight ${isOpen ? 'text-white' : 'text-white/80'
                          }`}>
                          {progress}%
                        </span>
                        {!isOpen ? (
                          <div className="w-6 h-6 min-[360px]:w-7 min-[360px]:h-7 rounded-full bg-[#181A24] flex items-center justify-center text-white/50">
                            <Lock className="w-3 h-3 min-[360px]:w-3.5 min-[360px]:h-3.5" />
                          </div>
                        ) : (
                          <div className="w-6 h-6 min-[360px]:w-7 min-[360px]:h-7 rounded-full bg-white/20 backdrop-blur-sm flex items-center justify-center text-white">
                            <Sparkles className="w-3.5 h-3.5 min-[360px]:w-4 min-[360px]:h-4" />
                          </div>
                        )}
                      </div>

                      {/* Pastki qism: Level raqami */}
                      <div>
                        <h3 className="text-[17px] min-[360px]:text-[19px] font-extrabold text-white leading-tight">
                          {getLocalizedLevelName(level.nom)}
                        </h3>
                      </div>

                      {/* Inner highlight effekti (Yuqori yaltirash chizig'i) */}
                      <div className="absolute top-1.5 inset-x-4 h-[3px] rounded-full bg-white/25 pointer-events-none" />
                    </div>

                    {/* Karta yonidagi bezaklar (Yulduzlar & Bulutlar) */}
                    <div className={`absolute pointer-events-none ${isLeft
                      ? 'left-[145px] min-[360px]:left-[162px] min-[390px]:left-[178px]'
                      : 'right-[145px] min-[360px]:right-[162px] min-[390px]:right-[178px]'
                      }`}>
                      {index % 3 === 0 && (
                        <div className="flex items-center gap-2 min-[360px]:gap-3">
                          <CloudCluster className="transform scale-75 min-[360px]:scale-90" />
                          <GoldenStar size={18} className="animate-pulse min-[360px]:w-[22px] min-[360px]:h-[22px]" />
                        </div>
                      )}
                      {index % 3 === 1 && (
                        <div className="flex flex-col gap-1.5 min-[360px]:gap-2 pt-1">
                          <GoldenStar size={22} className="transform rotate-12 min-[360px]:w-[26px] min-[360px]:h-[26px]" />
                          <GoldenStar size={14} className="transform -rotate-12 ml-3 min-[360px]:ml-4 min-[360px]:w-[16px] min-[360px]:h-[16px]" />
                        </div>
                      )}
                      {index % 3 === 2 && (
                        <div className="flex items-center gap-1.5 min-[360px]:gap-2">
                          <GoldenStar size={16} className="min-[360px]:w-[20px] min-[360px]:h-[20px]" />
                          <CloudCluster className="transform scale-65 min-[360px]:scale-75 opacity-80" />
                        </div>
                      )}
                    </div>

                  </div>

                  {/* ── BOG'LOVCHI CHIZIQLI YO'L (DASHED PATH) ── */}
                  {nextLevel && !isEndOfGrade && (
                    <div className="w-full h-11 min-[360px]:h-12 relative pointer-events-none my-1 flex justify-center">
                      <svg
                        width="100%"
                        height="56"
                        viewBox="0 0 340 56"
                        fill="none"
                        className="overflow-visible"
                      >
                        {isLeft ? (
                          /* Chapdagi kartadan o'ngdagi kartaga o'tish */
                          <path
                            d="M 80 0 C 80 35, 260 20, 260 56"
                            stroke="#FFD800"
                            strokeWidth="4.5"
                            strokeDasharray="8 8"
                            strokeLinecap="round"
                          />
                        ) : (
                          /* O'ngdagi kartadan chapdagi kartaga o'tish */
                          <path
                            d="M 260 0 C 260 35, 80 20, 80 56"
                            stroke="#FFD800"
                            strokeWidth="4.5"
                            strokeDasharray="8 8"
                            strokeLinecap="round"
                          />
                        )}
                      </svg>

                      {/* Chiziq o'rtasidagi yulduzcha */}
                      <div className="absolute top-2.5 min-[360px]:top-3 inset-x-0 flex justify-center pointer-events-none">
                        <GoldenStar size={index % 2 === 0 ? 16 : 20} className="opacity-90" />
                      </div>
                    </div>
                  )}

                  {/* ── 10, 20, 30, 40, 50, 60 LEVELDAN KEYIN YO'L USTIDAGI ESHIK / DARVOZA (GATE) ── */}
                  {isEndOfGrade && nextLevel && (
                    <div className="my-3 min-[360px]:my-4 w-full">
                      {/* Kartadan eshikka tushuvchi sariq yo'l */}
                      <div className="w-full h-9 min-[360px]:h-10 relative pointer-events-none flex justify-center">
                        <svg width="100%" height="45" viewBox="0 0 340 45" fill="none">
                          <path
                            d={isLeft ? "M 80 0 C 80 25, 170 15, 170 45" : "M 260 0 C 260 25, 170 15, 170 45"}
                            stroke="#FFD800"
                            strokeWidth="4.5"
                            strokeDasharray="8 8"
                            strokeLinecap="round"
                          />
                        </svg>
                        <div className="absolute top-1.5 inset-x-0 flex justify-center">
                          <GoldenStar size={18} />
                        </div>
                      </div>

                      {/* Sharqona Kirish Eshigi (Portal) */}
                      <ClassGatePortal
                        gradeNumber={nextLevel.sinf}
                        gradeTitle={nextLevel.nom}
                      />

                      {/* Eshikdan keyingi 1-kartaga ulovchi sariq yo'l */}
                      <div className="w-full h-9 min-[360px]:h-10 relative pointer-events-none flex justify-center">
                        <svg width="100%" height="45" viewBox="0 0 340 45" fill="none">
                          <path
                            d={(index + 1) % 2 === 0 ? "M 170 0 C 170 25, 80 20, 80 45" : "M 170 0 C 170 25, 260 20, 260 45"}
                            stroke="#FFD800"
                            strokeWidth="4.5"
                            strokeDasharray="8 8"
                            strokeLinecap="round"
                          />
                        </svg>
                        <div className="absolute top-1.5 inset-x-0 flex justify-center">
                          <GoldenStar size={18} />
                        </div>
                      </div>
                    </div>
                  )}

                </div>
              );
            })}
          </div>

          {/* Yakuniy bosqich bezagi */}
          <div className="mt-14 min-[360px]:mt-16 pt-7 min-[360px]:pt-8 pb-10 min-[360px]:pb-12 text-center border-t-2 border-[#D4921A]/40 flex flex-col items-center px-2">
            <div className="w-16 h-16 min-[360px]:w-20 min-[360px]:h-20 rounded-2xl min-[360px]:rounded-3xl bg-gradient-to-tr from-[#D4921A] to-[#FFE066] p-0.5 shadow-[0_0_30px_rgba(212,146,26,0.6)] mb-3 min-[360px]:mb-4 animate-pulse">
              <div className="w-full h-full bg-[#121622] rounded-[18px] min-[360px]:rounded-[22px] flex items-center justify-center text-3xl min-[360px]:text-4xl">
                👑
              </div>
            </div>
            <h4 className="text-[17px] min-[360px]:text-[19px] font-extrabold text-[#FFD800] mb-1">
              {t("Katta Tarixiy G'alaba & Sertifikat")}
            </h4>
            <p className="text-[12px] min-[360px]:text-[13px] text-white/70 max-w-[290px] min-[360px]:max-w-xs leading-relaxed">
              {t("{count} ta levelni yakunlab, tarixiy bilimlaringizni mustahkamlang va maxsus sertifikatga ega bo'ling!", { count: roadmapLevels.length })}
            </p>
          </div>

        </main>

      </div> {/* end scrollable content */}

    </div>
  );
}
