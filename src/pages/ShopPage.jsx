import React, { useState } from 'react';
import { createPortal } from 'react-dom';
import {
  ArrowLeft,
  ArrowUpRight,
  X,
  Check,
  AlertCircle,
  ChevronRight,
  BookOpen
} from 'lucide-react';
import { giftsData } from '../data/giftsData';
import { profileBackgrounds } from '../data/profileBackgrounds';
import { purchaseProfileBackground } from '../lib/profileBackgrounds';
import '../styles/giftAnimations.css';
import { useLanguage } from '../lib/language';
import { refreshHolat } from '../lib/faollik';
import { useAccountStats } from '../lib/useAccountStats';
import AccountValue from '../components/AccountValue';

function GoldCoin({ size = 18, className = '' }) {
  return (
    <span
      className={`inline-flex items-center justify-center rounded-full border-[2px] border-[#E9B63B] ${className}`}
      style={{
        width: size,
        height: size,
        background: 'radial-gradient(circle at 35% 30%, #fff9d9 0%, #f8df72 20%, #f2bb16 46%, #d8920d 72%, #a75c09 100%)',
        boxShadow: 'inset 0 2px 3px rgba(255,255,255,0.9), inset 0 -6px 8px rgba(127,67,0,0.16), 0 2px 8px rgba(217,119,6,0.12)'
      }}
      aria-label="coin"
    />
  );
}

const baseShopBackgrounds = profileBackgrounds.filter(
  (background) => background.id >= 10 && background.id !== 18,
);

export default function ShopPage({
  userData,
  onBack,
  onNavigateToLessons,
  onNavigateToReferral,
  onBackgroundPurchased,
  profileBackgroundState = { ownedIds: [], pricesById: {}, activeIds: [], loading: false, error: '' },
}) {
  const { t } = useLanguage();
  const { tanga, loading: statsLoading } = useAccountStats();
  const pricesById = profileBackgroundState.pricesById || {};
  const activeIds = profileBackgroundState.activeIds || [];
  const shopBackgrounds = profileBackgroundState.error
    ? []
    : baseShopBackgrounds
      .filter((background) => (
        profileBackgroundState.loading || activeIds.includes(background.id)
      ))
      .map((background) => ({
        ...background,
        price: Number.isFinite(pricesById[background.id]) ? pricesById[background.id] : null,
      }));
  const [activeCategory, setActiveCategory] = useState('gifts');
  const [selectedGift, setSelectedGift] = useState(null);
  const [purchaseStatus, setPurchaseStatus] = useState(null);
  const [tappedId, setTappedId] = useState(null);
  const [selectedBackground, setSelectedBackground] = useState(null);
  const [backgroundPurchaseStatus, setBackgroundPurchaseStatus] = useState(null);
  const [backgroundPurchaseBusy, setBackgroundPurchaseBusy] = useState(false);
  const [backgroundInsufficient, setBackgroundInsufficient] = useState(false);

  const getInitials = (name = '') => {
    return name
      .trim()
      .split(' ')
      .slice(0, 2)
      .map((w) => w[0]?.toUpperCase() ?? '')
      .join('') || 'U';
  };

  const handleTap = (gift) => {
    // Tap animatsiyasi
    setTappedId(gift.id);
    setTimeout(() => setTappedId(null), 320);
    // Modal ochish
    setSelectedGift(gift);
    setPurchaseStatus(null);
  };

  const handleBuy = (gift) => {
    if (!gift || statsLoading || tanga === null) return;
    setPurchaseStatus(tanga < gift.price ? 'insufficient' : 'unavailable');
  };

  const handleCloseModal = () => {
    setSelectedGift(null);
    setPurchaseStatus(null);
  };

  const handleBackgroundTap = (background) => {
    setSelectedBackground(background);
    setBackgroundPurchaseStatus(null);
    setBackgroundInsufficient(false);
  };

  const handleCloseBackgroundModal = () => {
    setSelectedBackground(null);
    setBackgroundPurchaseStatus(null);
    setBackgroundInsufficient(false);
  };

  const isBackgroundNotEnough = selectedBackground
    ? !profileBackgroundState.ownedIds.includes(selectedBackground.id)
      && (backgroundInsufficient || (tanga !== null && selectedBackground.price !== null && tanga < selectedBackground.price))
    : false;

  const handleBuyBackground = async (background) => {
    if (
      !background
      || backgroundPurchaseBusy
      || statsLoading
      || profileBackgroundState.loading
      || tanga === null
      || background.price === null
      || profileBackgroundState.ownedIds.includes(background.id)
    ) return;
    setBackgroundPurchaseBusy(true);
    setBackgroundPurchaseStatus(null);
    setBackgroundInsufficient(false);
    try {
      const state = await purchaseProfileBackground(background.id);
      onBackgroundPurchased?.(state);
      setBackgroundPurchaseStatus('success');
      await refreshHolat().catch((error) => {
        console.error('Fon xarididan keyin tangalar yangilanmadi:', error);
      });
      setTimeout(() => {
        setSelectedBackground(null);
        setBackgroundPurchaseStatus(null);
      }, 1800);
    } catch (error) {
      console.error('Profil fonini sotib olib bo‘lmadi:', error);
      if (/tanga.*yetarli|yetarli.*tanga|insufficient|not enough/i.test(error?.message || '')) {
        setBackgroundInsufficient(true);
        await refreshHolat().catch((refreshError) => {
          console.error('Tanga miqdorini yangilab bo‘lmadi:', refreshError);
        });
      } else {
        setBackgroundPurchaseStatus(error?.message || 'Profil fonini sotib olib bo‘lmadi');
      }
    } finally {
      setBackgroundPurchaseBusy(false);
    }
  };

  // Har bir rasm uchun qaysi animatsiya class ishlatilishini aniqlash
  const getImgClass = (gift) => {
    if (tappedId === gift.id) return 'anim-tap-active';
    return gift.animClass || '';
  };

  const isNotEnough = selectedGift
    ? tanga !== null && tanga < selectedGift.price
    : false;
  const giftPurchaseUnavailable = selectedGift
    && !statsLoading
    && tanga !== null
    && tanga >= selectedGift.price
    && purchaseStatus === 'unavailable';

  return (
    <div className="w-full max-w-md mx-auto min-h-screen bg-white text-[#1E293B] flex flex-col select-none pb-12 relative">
      {/* ── YUQORI HEADER (FIXED) ── */}
      <header className="fixed top-0 left-1/2 -translate-x-1/2 w-full max-w-[430px] z-30 bg-white/95 backdrop-blur-md border-b border-[#E2E8F0] px-4 pt-10 pb-3.5 flex items-center justify-between shadow-xs">
        <button
          type="button"
          onClick={onBack}
          className="w-10 h-10 rounded-2xl bg-[#F8FAFC] border border-[#E2E8F0] flex items-center justify-center text-[#1E293B] hover:bg-[#F1F5F9] active:scale-95 transition cursor-pointer shadow-sm"
          aria-label={t('Orqaga')}
        >
          <ArrowLeft className="w-5 h-5" />
        </button>

        <div className="flex items-center gap-2">
          <div className="flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-[#FFFBEB] border border-[#FDE68A] shadow-sm">
            <GoldCoin size={20} />
            <AccountValue
              value={tanga?.toLocaleString()}
              loading={statsLoading}
              className="font-extrabold text-[#92400E] text-sm tracking-tight"
              skeletonClassName="h-3 w-8 bg-[#FDE68A]"
              loadingLabel={t('Tanga yuklanmoqda')}
            />
          </div>
          <div className="w-9 h-9 rounded-full bg-gradient-to-br from-[#3B82F6] to-[#1E40AF] border border-[#BFDBFE] flex items-center justify-center text-white font-bold text-xs shadow-sm">
            {getInitials(userData?.fullName || 'Jasur')}
          </div>
        </div>
      </header>

      {/* Header uchun bo'sh joy (spacer) */}
      <div className="h-[96px] w-full flex-shrink-0" />

      <div className="grid grid-cols-2 gap-2 px-4 pt-3">
        {[
          { id: 'backgrounds', label: t('Orqa fon') },
          { id: 'gifts', label: t('Hadyalar') },
        ].map((category) => (
          <button
            type="button"
            key={category.id}
            onClick={() => {
              setActiveCategory(category.id);
              setSelectedGift(null);
              setPurchaseStatus(null);
            }}
            aria-pressed={activeCategory === category.id}
            className={`rounded-xl border px-3 py-2.5 text-sm font-bold transition active:scale-[0.98] ${
              activeCategory === category.id
                ? 'border-[#E8B84B] bg-[#FEF3C7] text-[#92400E]'
                : 'border-[#E2E8F0] bg-white text-[#475569]'
            }`}
          >
            {category.label}
          </button>
        ))}
      </div>

      {activeCategory === 'backgrounds' && (
        <section className="px-4 pt-4">
          <div className="mb-3 flex items-center justify-between">
            <div>
              <h1 className="text-2xl font-black tracking-tight text-[#0F172A]">{t('Orqa fon')}</h1>
              <p className="mt-0.5 text-xs text-[#64748B]">{t('Profil uchun fon tanlang')}</p>
            </div>
            <span className="rounded-full border border-[#E2E8F0] bg-[#F1F5F9] px-2.5 py-1 text-xs font-bold text-[#64748B]">
              {shopBackgrounds.length} {t('ta')}
            </span>
          </div>
          {profileBackgroundState.error && (
            <p role="alert" className="mb-3 rounded-xl border border-red-200 bg-red-50 p-3 text-xs text-red-700">
              {profileBackgroundState.error}
            </p>
          )}
          {profileBackgroundState.loading && (
            <p role="status" className="mb-3 text-xs text-[#64748B]">{t('Fonlar yuklanmoqda...')}</p>
          )}
          <div className="grid grid-cols-2 gap-3.5">
            {shopBackgrounds.map((background) => {
              return (
                <article
                  key={background.id}
                  onClick={() => handleBackgroundTap(background)}
                  className="group relative flex cursor-pointer flex-col justify-between rounded-3xl border-2 border-[#F1F5F9] bg-white p-3 shadow-[0_4px_16px_rgba(0,0,0,0.03)] transition-all duration-200 hover:border-[#CBD5E1] hover:shadow-md active:scale-[0.98]"
                >
                  <div className="relative flex aspect-square w-full items-center justify-center overflow-hidden rounded-2xl border border-[#E2E8F0] bg-gradient-to-b from-[#F8FAFC] to-[#F1F5F9] p-3">
                    <img
                      src={background.src}
                      alt={t(background.title)}
                      className="h-full w-full object-cover drop-shadow-md"
                      loading="lazy"
                    />
                    <div className="absolute bottom-2 right-2 flex h-7 w-7 items-center justify-center rounded-xl border border-[#E2E8F0] bg-white/90 text-[#1E293B] shadow-sm transition-colors group-hover:bg-[#0F172A] group-hover:text-white">
                      <ArrowUpRight className="h-4 w-4" />
                    </div>
                  </div>
                  <div className="flex items-center justify-center pt-2.5">
                    {profileBackgroundState.ownedIds.includes(background.id) ? (
                      <div className="inline-flex items-center gap-1.5 rounded-full border border-emerald-200 bg-emerald-50 px-3 py-1">
                        <Check className="h-4 w-4 text-emerald-600" />
                        <span className="text-xs font-black text-emerald-700">{t('Olingan')}</span>
                      </div>
                    ) : (
                      <div className="inline-flex items-center gap-1.5 rounded-full border border-[#FDE68A] bg-[#FFFBEB] px-3 py-1">
                        <GoldCoin size={16} />
                        <span className="text-xs font-black text-[#92400E]">
                          {background.price === null ? '—' : background.price.toLocaleString()}
                        </span>
                      </div>
                    )}
                  </div>
                </article>
              );
            })}
          </div>
        </section>
      )}

      {activeCategory === 'gifts' && (
        <>
      {/* ── SARLAVHA ── */}
      <div className="px-4 pt-4 pb-2 flex items-center justify-between">
        <div>
          <h1 className="text-[#0F172A] font-black text-2xl tracking-tight">{t('Hadya')}</h1>
          <p className="text-xs text-[#64748B] mt-0.5">
            {t('O‘zingizga ma’qul bo‘lgan sovg‘ani tanlang')}
          </p>
        </div>
        <span className="text-xs font-bold text-[#64748B] bg-[#F1F5F9] px-2.5 py-1 rounded-full border border-[#E2E8F0]">
          {giftsData.length} {t('ta')}
        </span>
      </div>

      {/* ── 2 TALIK GRID ── */}
      <div className="px-4 pt-2">
        <div className="grid grid-cols-2 gap-3.5">
          {giftsData.map((gift) => (
            <div
              key={gift.id}
              onClick={() => handleTap(gift)}
              className="group relative bg-white border-2 border-[#F1F5F9] hover:border-[#CBD5E1] rounded-3xl p-3 flex flex-col justify-between transition-all duration-200 shadow-[0_4px_16px_rgba(0,0,0,0.03)] hover:shadow-md cursor-pointer active:scale-[0.98]"
            >
              {/* Rasm konteyneri */}
              <div className="relative w-full aspect-square bg-gradient-to-b from-[#F8FAFC] to-[#F1F5F9] rounded-2xl p-3 flex items-center justify-center overflow-hidden border border-[#E2E8F0]">
                <img
                  src={gift.image}
                  alt={gift.title}
                  className={`w-full h-full object-contain drop-shadow-md ${getImgClass(gift)}`}
                  style={{ animationDelay: gift.animDelay || '0s' }}
                  loading="lazy"
                />
                {/* ↗ icon */}
                <div className="absolute bottom-2 right-2 w-7 h-7 rounded-xl bg-white/90 backdrop-blur-sm border border-[#E2E8F0] flex items-center justify-center text-[#1E293B] shadow-sm group-hover:bg-[#0F172A] group-hover:text-white transition-colors">
                  <ArrowUpRight className="w-4 h-4" />
                </div>
              </div>

              {/* Narx */}
              <div className="pt-2.5 flex items-center justify-center">
                <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-[#FFFBEB] border border-[#FDE68A]">
                  <GoldCoin size={16} />
                  <span className="text-xs font-black text-[#92400E]">
                    {gift.price.toLocaleString()}
                  </span>
                </div>
              </div>
            </div>
          ))}
        </div>
      </div>

      {/* ── BOTTOM SHEET MODAL (Portal orqali ekran pastidan) ── */}
      {selectedGift && typeof document !== 'undefined' && createPortal(
        <div className="fixed inset-0 z-[9999] flex items-end justify-center pointer-events-none">
          {/* Orqa fon — ozgina shadow */}
          <div
            onClick={handleCloseModal}
            className="fixed inset-0 bg-black/30 backdrop-blur-[2px] transition-opacity duration-200 pointer-events-auto"
          />

          {/* Pastdan chiqadigan oyna */}
          <div
            onClick={(e) => e.stopPropagation()}
            className="relative z-10 w-full max-w-[430px] bg-white border-t border-[#E2E8F0] rounded-t-[32px] p-5 pb-8 shadow-[0_-12px_40px_rgba(0,0,0,0.2)] text-[#1E293B] pointer-events-auto flex flex-col items-center"
            style={{ maxHeight: '75vh', animation: 'gift-sheet-up 0.28s cubic-bezier(0.22,1,0.36,1) both' }}
          >
            {/* Drag bar + close */}
            <div className="w-full flex items-center justify-between relative mb-3">
              <div className="w-10 h-1 bg-[#CBD5E1] rounded-full mx-auto" />
              <button
                type="button"
                onClick={handleCloseModal}
                className="absolute right-0 top-0 w-7 h-7 rounded-full bg-[#F1F5F9] hover:bg-[#E2E8F0] flex items-center justify-center text-[#64748B] hover:text-[#0F172A] cursor-pointer"
                aria-label={t('Yopish')}
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {/* Modal ichidagi sovg'a rasmi — animatsiya bilan */}
            <div className="w-28 h-28 my-2 flex items-center justify-center">
              <img
                src={selectedGift.image}
                alt={t('Hadya')}
                className={`w-full h-full object-contain drop-shadow-xl ${selectedGift.animClass || ''}`}
                style={{ animationDelay: selectedGift.animDelay || '0s' }}
              />
            </div>

            {/* Tavsif matni */}
            <p className="text-xs text-[#64748B] font-medium text-center mt-1 px-4 leading-relaxed">
              {t('Bu hadyani sahifangizda namoyish qiling')}
            </p>

            {/* Status: Tanga yetarli emas */}
            {isNotEnough && (
              <div className="w-full mt-3 p-3 rounded-2xl bg-amber-50 border border-amber-200/90 text-amber-900 flex flex-col items-center gap-1 text-center">
                <div className="flex items-center gap-1.5 font-black text-xs text-amber-800">
                  <AlertCircle className="w-4 h-4 text-amber-600 flex-shrink-0" />
                  <span>{t('Tanga yetarli emas')}</span>
                </div>
                <p className="text-[11.5px] text-amber-700/90 font-medium">
                  {t('Tanga to‘plash uchun darslikni ko‘rishingiz mumkin')}
                </p>
              </div>
            )}
            {giftPurchaseUnavailable && (
              <div role="alert" className="w-full mt-3 p-3 rounded-2xl bg-amber-50 border border-amber-200/90 text-amber-900 text-xs font-semibold text-center">
                {t('Hadya xaridi serverga ulanmaguncha vaqtincha yopiq.')}
              </div>
            )}

            {/* Asosiy tugma */}
            <div className="w-full mt-4">
              {isNotEnough ? (
                <button
                  type="button"
                  onClick={() => {
                    handleCloseModal();
                    onNavigateToLessons?.();
                  }}
                  className="w-full py-4 rounded-2xl text-white font-black text-base shadow-lg transition flex items-center justify-center gap-2 cursor-pointer active:scale-[0.98] bg-[#3B82F6] hover:bg-[#2563EB]"
                >
                  <BookOpen className="w-5 h-5" />
                  <span>{t('Darsni ko‘rish')}</span>
                </button>
              ) : (
                <button
                  type="button"
                  onClick={() => handleBuy(selectedGift)}
                  disabled={statsLoading || tanga === null || giftPurchaseUnavailable}
                  className="w-full py-4 rounded-2xl text-white font-black text-base shadow-lg transition flex items-center justify-center gap-2 cursor-pointer active:scale-[0.98] bg-[#3B82F6] hover:bg-[#2563EB] disabled:cursor-not-allowed disabled:opacity-60"
                >
                  {giftPurchaseUnavailable ? (
                    <span>{t('Hozircha xarid qilib bo‘lmaydi')}</span>
                  ) : (
                    <>
                      <span>{t('Hadya sotib olish:')}</span>
                      <span className="flex items-center gap-1 bg-white/20 px-2.5 py-0.5 rounded-full text-sm font-black">
                        <GoldCoin size={16} className="shadow-[inset_0_2px_3px_rgba(255,255,255,0.8)]" />
                        {selectedGift.price.toLocaleString()}
                      </span>
                    </>
                  )}
                </button>
              )}
            </div>
          </div>
        </div>,
        document.body
      )}
        </>
      )}
      {selectedBackground && typeof document !== 'undefined' && createPortal(
        <div className="pointer-events-none fixed inset-0 z-[9999] flex items-end justify-center">
          <div
            onClick={handleCloseBackgroundModal}
            className="pointer-events-auto fixed inset-0 bg-black/30 backdrop-blur-[2px]"
          />
          <div
            onClick={(event) => event.stopPropagation()}
            className="pointer-events-auto relative z-10 flex w-full max-w-[430px] flex-col items-center rounded-t-[32px] border-t border-[#E2E8F0] bg-white p-5 pb-8 text-[#1E293B] shadow-[0_-12px_40px_rgba(0,0,0,0.2)]"
            style={{ maxHeight: '75vh', animation: 'gift-sheet-up 0.28s cubic-bezier(0.22,1,0.36,1) both' }}
          >
            <div className="relative mb-3 flex w-full items-center justify-between">
              <div className="mx-auto h-1 w-10 rounded-full bg-[#CBD5E1]" />
              <button
                type="button"
                onClick={handleCloseBackgroundModal}
                className="absolute right-0 top-0 flex h-7 w-7 items-center justify-center rounded-full bg-[#F1F5F9] text-[#64748B] hover:bg-[#E2E8F0] hover:text-[#0F172A]"
                aria-label={t('Yopish')}
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="my-2 w-full overflow-hidden rounded-2xl border border-[#E2E8F0]">
              <img
                src={selectedBackground.src}
                alt={t(selectedBackground.title)}
                className="h-28 w-full object-cover"
              />
            </div>
            <p className="mt-1 text-xs font-medium text-[#64748B]">
              {t('Bu fonni sahifangizda namoyish qiling')}
            </p>

            {backgroundPurchaseStatus === 'success' && (
              <div className="mt-3 flex w-full items-center justify-center gap-2 rounded-2xl border border-emerald-200 bg-emerald-50 p-3 text-xs font-bold text-emerald-800">
                <Check className="h-4 w-4 text-emerald-600" />
                <span>{t('Fon muvaffaqiyatli sotib olindi!')}</span>
              </div>
            )}
            {backgroundPurchaseStatus && backgroundPurchaseStatus !== 'success' && (
              <div className="mt-3 flex w-full items-start gap-2 rounded-2xl border border-amber-200/90 bg-amber-50 p-3 text-amber-900">
                <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-amber-600" />
                <span className="text-xs font-semibold">{t(backgroundPurchaseStatus)}</span>
              </div>
            )}
            {isBackgroundNotEnough && (
              <div className="mt-3 flex w-full flex-col items-center gap-1 rounded-2xl border border-amber-200/90 bg-amber-50 p-3 text-center text-amber-900">
                <div className="flex items-center gap-1.5 text-xs font-black text-amber-800">
                  <AlertCircle className="h-4 w-4 shrink-0 text-amber-600" />
                  <span>{t('Tanga yetarli emas')}</span>
                </div>
                <p className="text-[11.5px] font-medium text-amber-700/90">
                  {t('Tanga to‘plash uchun darslikni ko‘rishingiz mumkin')}
                </p>
              </div>
            )}

            <div className="mt-4 w-full">
              {profileBackgroundState.ownedIds.includes(selectedBackground.id) ? (
                <button
                  type="button"
                  disabled
                  className="flex w-full items-center justify-center gap-2 rounded-2xl border border-emerald-200 bg-emerald-50 py-4 text-base font-black text-emerald-700"
                >
                  <Check className="h-5 w-5" />
                  {t('Olingan')}
                </button>
              ) : isBackgroundNotEnough ? (
                <button
                  type="button"
                  onClick={() => {
                    handleCloseBackgroundModal();
                    onNavigateToLessons?.();
                  }}
                  className="flex w-full items-center justify-center gap-2 rounded-2xl bg-[#3B82F6] py-4 text-base font-black text-white shadow-lg transition hover:bg-[#2563EB] active:scale-[0.98]"
                >
                  <BookOpen className="h-5 w-5" />
                  <span>{t('Darsni ko‘rish')}</span>
                </button>
              ) : (
                <button
                  type="button"
                  onClick={() => handleBuyBackground(selectedBackground)}
                  disabled={
                    statsLoading
                    || profileBackgroundState.loading
                    || tanga === null
                    || selectedBackground.price === null
                    || backgroundPurchaseBusy
                    || backgroundPurchaseStatus === 'success'
                  }
                  className="flex w-full items-center justify-center gap-2 rounded-2xl bg-[#3B82F6] py-4 text-base font-black text-white shadow-lg transition hover:bg-[#2563EB] active:scale-[0.98] disabled:cursor-not-allowed disabled:opacity-60"
                >
                  <span>{backgroundPurchaseBusy ? t('Saqlanmoqda...') : t('Fon sotib olish:')}</span>
                  {!backgroundPurchaseBusy && (
                    <span className="flex items-center gap-1 rounded-full bg-white/20 px-2.5 py-0.5 text-sm font-black">
                      <GoldCoin size={16} />
                      {selectedBackground.price === null ? '—' : selectedBackground.price.toLocaleString()}
                    </span>
                  )}
                </button>
              )}
            </div>
          </div>
        </div>,
        document.body
      )}
    </div>
  );
}
