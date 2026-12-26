import React, { useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import {
  ArrowLeft,
  ArrowUpRight,
  X,
  Check,
  AlertCircle,
  BookOpen,
  Gift,
  Search,
  Send,
} from 'lucide-react';
import { giftsData } from '../data/giftsData';
import { findGiftRecipient, purchaseGift } from '../lib/gifts';
import { isPaidProfileBackgroundId, profileBackgrounds } from '../data/profileBackgrounds';
import PublicProfilePage from './PublicProfilePage';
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
  (background) => isPaidProfileBackgroundId(background.id) && background.id !== 18,
);

const MAX_GIFT_PURCHASES = 3;

export default function ShopPage({
  userData,
  onBack,
  onNavigateToLessons,
  onBackgroundPurchased,
  profileBackgroundState = { ownedIds: [], pricesById: {}, activeIds: [], loading: false, error: '' },
  giftsState = { pricesById: {}, activeIds: [], ownedGifts: [], purchaseCounts: {}, loading: false, error: '' },
  onGiftPurchased,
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
  const giftPricesById = giftsState.pricesById || {};
  const activeGiftIds = giftsState.activeIds || [];
  const giftPurchaseCounts = giftsState.purchaseCounts || {};
  const shopGifts = giftsState.error
    ? []
    : giftsData
      .filter((gift) => (
        giftsState.loading || activeGiftIds.includes(gift.id)
      ))
      .map((gift) => ({
        ...gift,
        price: Number.isFinite(giftPricesById[gift.id]) ? giftPricesById[gift.id] : null,
        purchaseCount: giftPurchaseCounts[gift.id] ?? 0,
      }));
  const [activeCategory, setActiveCategory] = useState('gifts');
  const [selectedGift, setSelectedGift] = useState(null);
  const [giftModalMode, setGiftModalMode] = useState('choose'); // 'choose' | 'gift'
  const [giftPurchaseBusy, setGiftPurchaseBusy] = useState(false);
  const [giftPurchaseTarget, setGiftPurchaseTarget] = useState(null); // 'self' | 'gift' | null
  const [giftPurchaseStatus, setGiftPurchaseStatus] = useState(null); // null | 'self_success' | 'gift_success'
  const [giftPurchaseError, setGiftPurchaseError] = useState('');
  const [recipientQuery, setRecipientQuery] = useState('');
  const [recipientSearching, setRecipientSearching] = useState(false);
  const [recipientResult, setRecipientResult] = useState(null);
  const [recipientSearched, setRecipientSearched] = useState(false);
  const [recipientError, setRecipientError] = useState('');
  const [recipientAvatarFailed, setRecipientAvatarFailed] = useState(false);
  const [viewingProfileRaqam, setViewingProfileRaqam] = useState(null);
  const [tappedId, setTappedId] = useState(null);
  const [selectedBackground, setSelectedBackground] = useState(null);
  const [backgroundPurchaseStatus, setBackgroundPurchaseStatus] = useState(null);
  const [backgroundPurchaseBusy, setBackgroundPurchaseBusy] = useState(false);
  const [backgroundInsufficient, setBackgroundInsufficient] = useState(false);
  const giftCloseTimerRef = useRef(null);

  const clearGiftCloseTimer = () => {
    if (giftCloseTimerRef.current) {
      window.clearTimeout(giftCloseTimerRef.current);
      giftCloseTimerRef.current = null;
    }
  };

  const resetGiftModalState = () => {
    clearGiftCloseTimer();
    setGiftModalMode('choose');
    setGiftPurchaseBusy(false);
    setGiftPurchaseTarget(null);
    setGiftPurchaseStatus(null);
    setGiftPurchaseError('');
    setRecipientQuery('');
    setRecipientSearching(false);
    setRecipientResult(null);
    setRecipientSearched(false);
    setRecipientError('');
    setRecipientAvatarFailed(false);
  };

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
    resetGiftModalState();
    setSelectedGift(gift);
  };

  const handleSearchRecipient = async (event) => {
    event?.preventDefault();
    if (recipientSearching || giftPurchaseBusy) return;
    const trimmed = recipientQuery.trim();
    if (!trimmed) {
      setRecipientError(t('ID yoki tahallus kiriting'));
      setRecipientResult(null);
      setRecipientSearched(false);
      return;
    }
    setRecipientSearching(true);
    setRecipientError('');
    setRecipientResult(null);
    setRecipientSearched(false);
    setRecipientAvatarFailed(false);
    try {
      const found = await findGiftRecipient(trimmed);
      setRecipientResult(found);
      setRecipientSearched(true);
    } catch (error) {
      console.error('Foydalanuvchini qidirib bo‘lmadi:', error);
      setRecipientError(error?.message || 'Foydalanuvchini qidirib bo‘lmadi');
    } finally {
      setRecipientSearching(false);
    }
  };

  const handleBuyGift = async (gift, recipientRaqam = null) => {
    if (!gift || giftPurchaseBusy || statsLoading || giftsState.loading || tanga === null || gift.price === null) {
      return;
    }
    const count = giftPurchaseCounts[gift.id] ?? 0;
    if (count >= MAX_GIFT_PURCHASES) return;

    setGiftPurchaseBusy(true);
    setGiftPurchaseTarget(recipientRaqam == null ? 'self' : 'gift');
    setGiftPurchaseStatus(null);
    setGiftPurchaseError('');
    try {
      const result = await purchaseGift(gift.id, recipientRaqam);
      onGiftPurchased?.(result);
      setGiftPurchaseStatus(recipientRaqam == null ? 'self_success' : 'gift_success');
      await refreshHolat().catch((error) => {
        console.error('Hadya xarididan keyin tangalar yangilanmadi:', error);
      });
      clearGiftCloseTimer();
      giftCloseTimerRef.current = window.setTimeout(() => {
        setSelectedGift(null);
        resetGiftModalState();
      }, 1800);
    } catch (error) {
      console.error('Hadyani sotib olib bo‘lmadi:', error);
      const message = error?.message || 'Hadyani sotib olib bo‘lmadi';
      setGiftPurchaseError(message);
      if (/tanga.*yetarli|yetarli.*tanga|insufficient|not enough/i.test(message)) {
        await refreshHolat().catch((refreshError) => {
          console.error('Tanga miqdorini yangilab bo‘lmadi:', refreshError);
        });
      }
    } finally {
      setGiftPurchaseBusy(false);
      setGiftPurchaseTarget(null);
    }
  };

  const handleCloseModal = () => {
    if (giftPurchaseBusy) return;
    setSelectedGift(null);
    resetGiftModalState();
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

  const selectedGiftLive = selectedGift
    ? shopGifts.find((gift) => gift.id === selectedGift.id) || {
      ...selectedGift,
      price: Number.isFinite(giftPricesById[selectedGift.id]) ? giftPricesById[selectedGift.id] : selectedGift.price,
      purchaseCount: giftPurchaseCounts[selectedGift.id] ?? 0,
    }
    : null;
  const selectedGiftCount = selectedGiftLive ? (giftPurchaseCounts[selectedGiftLive.id] ?? 0) : 0;
  const selectedGiftLimitReached = selectedGiftCount >= MAX_GIFT_PURCHASES;
  const isNotEnough = selectedGiftLive
    ? tanga !== null && selectedGiftLive.price !== null && tanga < selectedGiftLive.price
    : false;
  const giftActionsDisabled = !selectedGiftLive
    || giftPurchaseBusy
    || statsLoading
    || giftsState.loading
    || tanga === null
    || selectedGiftLive.price === null
    || isNotEnough
    || selectedGiftLimitReached
    || Boolean(giftPurchaseStatus);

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

        <div className="flex items-center justify-end">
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
              resetGiftModalState();
            }}
            aria-pressed={activeCategory === category.id}
            className={`rounded-xl border px-3 py-2.5 text-sm font-bold transition active:scale-[0.98] ${activeCategory === category.id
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
              {shopGifts.length} {t('ta')}
            </span>
          </div>

          {giftsState.error && (
            <p role="alert" className="mx-4 mb-3 rounded-xl border border-red-200 bg-red-50 p-3 text-xs text-red-700">
              {giftsState.error}
            </p>
          )}
          {giftsState.loading && (
            <p role="status" className="mx-4 mb-3 text-xs text-[#64748B]">{t('Hadyalar yuklanmoqda...')}</p>
          )}

          {/* ── 2 TALIK GRID ── */}
          <div className="px-4 pt-2">
            <div className="grid grid-cols-2 gap-3.5">
              {shopGifts.map((gift) => (
                <div
                  key={gift.id}
                  onClick={() => handleTap(gift)}
                  className="group relative bg-white border-2 border-[#F1F5F9] hover:border-[#CBD5E1] rounded-3xl p-3 flex flex-col justify-between transition-all duration-200 shadow-[0_4px_16px_rgba(0,0,0,0.03)] hover:shadow-md cursor-pointer active:scale-[0.98]"
                >
                  {/* Rasm konteyneri */}
                  <div className="relative w-full aspect-square bg-gradient-to-b from-[#F8FAFC] to-[#F1F5F9] rounded-2xl p-3 flex items-center justify-center overflow-hidden border border-[#E2E8F0]">
                    {gift.purchaseCount > 0 && (
                      <span
                        className={`absolute top-2 left-2 z-10 rounded-full border px-2 py-0.5 text-[10px] font-black shadow-xs ${
                          gift.purchaseCount >= MAX_GIFT_PURCHASES
                            ? 'border-red-200 bg-red-50 text-red-700'
                            : 'border-[#E2E8F0] bg-white/95 text-[#475569]'
                        }`}
                      >
                        {gift.purchaseCount}/{MAX_GIFT_PURCHASES}
                      </span>
                    )}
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
                        {gift.price === null ? '—' : gift.price.toLocaleString()}
                      </span>
                    </div>
                  </div>
                </div>
              ))}
            </div>
          </div>

          {/* ── BOTTOM SHEET MODAL (Portal orqali ekran pastidan) ── */}
          {selectedGiftLive && typeof document !== 'undefined' && createPortal(
            <div className="fixed inset-0 z-[9999] flex items-end justify-center pointer-events-none">
              {/* Orqa fon — ozgina shadow */}
              <div
                onClick={handleCloseModal}
                className="fixed inset-0 bg-black/30 backdrop-blur-[2px] transition-opacity duration-200 pointer-events-auto"
              />

              {/* Pastdan chiqadigan oyna */}
              <div
                onClick={(e) => e.stopPropagation()}
                className="relative z-10 w-full max-w-[430px] bg-white border-t border-[#E2E8F0] rounded-t-[32px] p-5 pb-8 shadow-[0_-12px_40px_rgba(0,0,0,0.2)] text-[#1E293B] pointer-events-auto flex flex-col items-center overflow-y-auto"
                style={{ maxHeight: '85vh', animation: 'gift-sheet-up 0.28s cubic-bezier(0.22,1,0.36,1) both' }}
              >
                {/* Drag bar + close */}
                <div className="w-full flex items-center justify-between relative mb-3">
                  {giftModalMode === 'gift' ? (
                    <button
                      type="button"
                      onClick={() => {
                        if (giftPurchaseBusy) return;
                        setGiftModalMode('choose');
                        setGiftPurchaseError('');
                        setRecipientError('');
                      }}
                      disabled={giftPurchaseBusy}
                      className="absolute left-0 top-0 w-7 h-7 rounded-full bg-[#F1F5F9] hover:bg-[#E2E8F0] flex items-center justify-center text-[#64748B] hover:text-[#0F172A] cursor-pointer disabled:opacity-50"
                      aria-label={t('Orqaga')}
                    >
                      <ArrowLeft className="w-4 h-4" />
                    </button>
                  ) : null}
                  <div className="w-10 h-1 bg-[#CBD5E1] rounded-full mx-auto" />
                  <button
                    type="button"
                    onClick={handleCloseModal}
                    disabled={giftPurchaseBusy}
                    className="absolute right-0 top-0 w-7 h-7 rounded-full bg-[#F1F5F9] hover:bg-[#E2E8F0] flex items-center justify-center text-[#64748B] hover:text-[#0F172A] cursor-pointer disabled:opacity-50"
                    aria-label={t('Yopish')}
                  >
                    <X className="w-4 h-4" />
                  </button>
                </div>

                {/* Modal ichidagi sovg'a rasmi — animatsiya bilan */}
                <div className="w-24 h-24 my-1 flex items-center justify-center">
                  <img
                    src={selectedGiftLive.image}
                    alt={selectedGiftLive.title}
                    className={`w-full h-full object-contain drop-shadow-xl ${selectedGiftLive.animClass || ''}`}
                    style={{ animationDelay: selectedGiftLive.animDelay || '0s' }}
                  />
                </div>

                <h2 className="text-base font-black text-[#0F172A] mt-1">{selectedGiftLive.title}</h2>

                <div className="mt-1.5 flex items-center gap-2">
                  <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-[#FFFBEB] border border-[#FDE68A] text-xs font-black text-[#92400E]">
                    <GoldCoin size={15} />
                    {selectedGiftLive.price === null ? '—' : selectedGiftLive.price.toLocaleString()}
                  </span>
                  <span
                    className={`inline-flex items-center px-2.5 py-1 rounded-full border text-xs font-black ${
                      selectedGiftLimitReached
                        ? 'border-red-200 bg-red-50 text-red-700'
                        : 'border-[#E2E8F0] bg-[#F8FAFC] text-[#475569]'
                    }`}
                  >
                    {selectedGiftCount}/{MAX_GIFT_PURCHASES}
                  </span>
                </div>

                {giftModalMode === 'choose' && (
                  <p className="text-xs text-[#64748B] font-medium text-center mt-2 px-4 leading-relaxed">
                    {t('Bu hadyani sahifangizda namoyish qiling')}
                  </p>
                )}

                {/* Muvaffaqiyatli xarid */}
                {giftPurchaseStatus && (
                  <div className="w-full mt-3 flex items-center justify-center gap-2 rounded-2xl border border-emerald-200 bg-emerald-50 p-3 text-xs font-bold text-emerald-800">
                    <Check className="w-4 h-4 text-emerald-600 shrink-0" />
                    <span>
                      {giftPurchaseStatus === 'gift_success'
                        ? t('Hadya muvaffaqiyatli yuborildi!')
                        : t('Hadya muvaffaqiyatli sotib olindi!')}
                    </span>
                  </div>
                )}

                {/* Server xatosi */}
                {giftPurchaseError && (
                  <div role="alert" className="w-full mt-3 flex items-start gap-2 rounded-2xl border border-red-200 bg-red-50 p-3 text-red-800">
                    <AlertCircle className="mt-0.5 w-4 h-4 shrink-0 text-red-600" />
                    <span className="text-xs font-semibold break-words">{giftPurchaseError}</span>
                  </div>
                )}

                {/* Limitga yetildi */}
                {selectedGiftLimitReached && !giftPurchaseStatus && (
                  <div className="w-full mt-3 p-3 rounded-2xl bg-red-50 border border-red-200 text-red-800 flex items-center justify-center gap-1.5 text-xs font-bold text-center">
                    <AlertCircle className="w-4 h-4 text-red-600 shrink-0" />
                    <span>3/{MAX_GIFT_PURCHASES}</span>
                  </div>
                )}

                {/* Status: Tanga yetarli emas */}
                {isNotEnough && !selectedGiftLimitReached && !giftPurchaseStatus && (
                  <div className="w-full mt-3 p-3 rounded-2xl bg-amber-50 border border-amber-200/90 text-amber-900 flex flex-col items-center gap-1 text-center">
                    <div className="flex items-center gap-1.5 font-black text-xs text-amber-800">
                      <AlertCircle className="w-4 h-4 text-amber-600 flex-shrink-0" />
                      <span>{t('Tanga yetarli emas')}</span>
                    </div>
                    <p className="text-[11.5px] text-amber-700/90 font-medium">
                      {t('Tanga to‘plash uchun darslikni ko‘rishingiz mumkin')}
                    </p>
                    <button
                      type="button"
                      onClick={() => {
                        handleCloseModal();
                        onNavigateToLessons?.();
                      }}
                      className="mt-1 inline-flex items-center gap-1 text-xs font-bold text-[#2563EB] hover:underline cursor-pointer"
                    >
                      <BookOpen className="w-3.5 h-3.5" />
                      <span>{t('Darsni ko‘rish')}</span>
                    </button>
                  </div>
                )}

                {/* Sovg'a qilish: qidiruv formasi */}
                {giftModalMode === 'gift' && !giftPurchaseStatus && (
                  <div className="w-full mt-3 space-y-3">
                    <form onSubmit={handleSearchRecipient} className="flex gap-2">
                      <div className="relative flex-1">
                        <Search className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-[#94A3B8]" />
                        <input
                          type="text"
                          value={recipientQuery}
                          onChange={(e) => {
                            setRecipientQuery(e.target.value);
                            setRecipientError('');
                          }}
                          disabled={recipientSearching || giftPurchaseBusy}
                          placeholder={t('ID yoki tahallus')}
                          className="w-full rounded-xl border border-[#CBD5E1] bg-[#F8FAFC] py-2.5 pl-9 pr-3 text-sm font-medium text-[#0F172A] placeholder:text-[#94A3B8] focus:border-[#3B82F6] focus:bg-white focus:outline-none disabled:opacity-60"
                        />
                      </div>
                      <button
                        type="submit"
                        disabled={recipientSearching || giftPurchaseBusy || !recipientQuery.trim()}
                        className="shrink-0 rounded-xl bg-[#0F172A] px-4 py-2.5 text-sm font-bold text-white transition hover:bg-[#1E293B] active:scale-[0.98] disabled:cursor-not-allowed disabled:opacity-50"
                      >
                        {recipientSearching ? t('Qidirilmoqda...') : t('Qidirish')}
                      </button>
                    </form>

                    {recipientError && (
                      <div role="alert" className="flex items-start gap-2 rounded-2xl border border-red-200 bg-red-50 p-3 text-red-800">
                        <AlertCircle className="mt-0.5 w-4 h-4 shrink-0 text-red-600" />
                        <span className="text-xs font-semibold break-words">{recipientError}</span>
                      </div>
                    )}

                    {recipientSearched && !recipientSearching && !recipientResult && !recipientError && (
                      <div className="rounded-2xl border border-[#E2E8F0] bg-[#F8FAFC] p-3 text-center text-xs font-semibold text-[#64748B]">
                        {t('Foydalanuvchi topilmadi')}
                      </div>
                    )}

                    {recipientResult && (
                      <button
                        type="button"
                        onClick={() => setViewingProfileRaqam(recipientResult.raqam)}
                        disabled={giftPurchaseBusy}
                        className="w-full rounded-2xl border border-[#CBD5E1] bg-[#F8FAFC] p-3 flex items-center gap-3 text-left transition hover:border-[#94A3B8] hover:bg-[#F1F5F9] active:scale-[0.98] cursor-pointer disabled:cursor-not-allowed disabled:opacity-60"
                      >
                        <div className="w-12 h-12 rounded-full border-2 border-[#E8B84B] bg-[#FFFBEB] overflow-hidden flex items-center justify-center shrink-0">
                          {recipientResult.avatar_url && !recipientAvatarFailed ? (
                            <img
                              src={recipientResult.avatar_url}
                              alt={recipientResult.ism || t('Profil rasmi')}
                              className="h-full w-full object-cover"
                              onError={() => setRecipientAvatarFailed(true)}
                            />
                          ) : (
                            <span className="text-sm font-black text-[#D97706] uppercase">
                              {getInitials(recipientResult.ism || recipientResult.tahallus || 'U')}
                            </span>
                          )}
                        </div>
                        <div className="min-w-0 flex-1">
                          <p className="text-sm font-black text-[#0F172A] truncate">
                            {recipientResult.ism || `ID: ${recipientResult.raqam}`}
                          </p>
                          <p className="text-xs font-medium text-[#64748B] truncate">
                            {recipientResult.tahallus ? `@${recipientResult.tahallus}` : ''}
                            {recipientResult.tahallus ? ' · ' : ''}
                            ID: {recipientResult.raqam}
                          </p>
                        </div>
                      </button>
                    )}
                  </div>
                )}

                {/* Asosiy tugmalar */}
                <div className="w-full mt-4">
                  {giftModalMode === 'choose' ? (
                    <div className="grid grid-cols-2 gap-2.5">
                      <button
                        type="button"
                        onClick={() => handleBuyGift(selectedGiftLive, null)}
                        disabled={giftActionsDisabled}
                        className="w-full py-3.5 px-3 rounded-2xl text-white font-black text-sm shadow-md transition flex items-center justify-center gap-1.5 cursor-pointer active:scale-[0.98] bg-[#3B82F6] hover:bg-[#2563EB] disabled:cursor-not-allowed disabled:opacity-50"
                      >
                        <Gift className="w-4 h-4 shrink-0" />
                        <span>
                          {giftPurchaseBusy && giftPurchaseTarget === 'self'
                            ? t('Saqlanmoqda...')
                            : t('O‘zimga')}
                        </span>
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          setGiftPurchaseError('');
                          setRecipientError('');
                          setGiftModalMode('gift');
                        }}
                        disabled={giftActionsDisabled}
                        className="w-full py-3.5 px-3 rounded-2xl border-2 border-[#E8B84B] bg-[#FFFBEB] hover:bg-[#FEF3C7] text-[#92400E] font-black text-sm shadow-sm transition flex items-center justify-center gap-1.5 cursor-pointer active:scale-[0.98] disabled:cursor-not-allowed disabled:opacity-50"
                      >
                        <Send className="w-4 h-4 shrink-0" />
                        <span>{t('Sovg‘a qilish')}</span>
                      </button>
                    </div>
                  ) : (
                    <button
                      type="button"
                      onClick={() => handleBuyGift(selectedGiftLive, recipientResult?.raqam)}
                      disabled={giftActionsDisabled || !recipientResult || recipientSearching}
                      className="w-full py-3.5 px-4 rounded-2xl text-white font-black text-sm shadow-lg transition flex items-center justify-center gap-2 cursor-pointer active:scale-[0.98] bg-[#3B82F6] hover:bg-[#2563EB] disabled:cursor-not-allowed disabled:opacity-50"
                    >
                      <Send className="w-4 h-4 shrink-0" />
                      <span>
                        {giftPurchaseBusy && giftPurchaseTarget === 'gift'
                          ? t('Yuborilmoqda...')
                          : t('Shu odamga yuborish')}
                      </span>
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
      {viewingProfileRaqam !== null && (
        <PublicProfilePage
          raqam={viewingProfileRaqam}
          onBack={() => setViewingProfileRaqam(null)}
        />
      )}
    </div>
  );
}
