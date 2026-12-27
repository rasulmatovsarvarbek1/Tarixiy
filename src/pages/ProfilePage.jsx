import React, { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import {
  Menu,
  Edit2,
  Share2,
  Calendar,
  Sparkles,
  Zap,
  Trophy,
  Clock,
  ChevronRight,
  ArrowLeft,
  User,
  Heart,
  Gift,
  Award,
  Crown,
  Moon,
  Globe,
  Bell,
  Info,
  CreditCard,
  Mail,
  X,
  Check,
  CheckCircle2,
  AlertCircle,
  Camera,
  Plus,
  Image as ImageIcon,
  GraduationCap,
} from 'lucide-react';
import { useLanguage } from '../lib/language';
import {
  isPaidProfileBackgroundId,
  profileBackgrounds,
  resolveProfileBackground,
} from '../data/profileBackgrounds';
import { giftsById } from '../data/giftsData';
import AppToast from '../components/AppToast';
import PremiumAvatar from '../components/PremiumAvatar';
import SuccessCheck from '../components/SuccessCheck';
import { supabase } from '../lib/supabase';
import '../styles/giftAnimations.css';
import {
  checkUsernameAvailability,
  getUsernameFormatError,
  normalizeUsername,
  saveUsernameProfile,
} from '../lib/username';

const PLAN_IDS = ['1oy', '3oy', '6oy', '12oy'];
const PLAN_FEATURES = {
  '1oy': [
    'Juda oddiy – har oy qayta to\'lov;',
    'Platformani sinab ko\'rish uchun qulay;',
  ],
  '3oy': [
    'Bir marta to\'lab, 3 oy tinch o\'qing;',
    'Bitta unitni tugatish uchun yetarli vaqt;',
  ],
  '6oy': [
    'Yarim yillik muntazam o\'qish uchun;',
    'Bir necha sinf mavzularini to\'liq o\'zlashtiring;',
  ],
  '12oy': [
    'Bir marta to\'lab, oyma-oy to\'lovni unuting;',
    'Barcha mavjud darslar',
  ],
};

function formatTariffPrice(value) {
  const amount = Math.round(Number(value));
  if (!Number.isFinite(amount)) return '';
  return String(amount).replace(/\B(?=(\d{3})+(?!\d))/g, ' ');
}

function savingsPercent(monthlyPrice, price, months) {
  const monthly = Number(monthlyPrice);
  const current = Number(price);
  const count = Number(months);
  if (!(monthly > 0) || !(count > 1) || !Number.isFinite(current)) return 0;
  return Math.max(0, Math.round((1 - current / (monthly * count)) * 100));
}

export default function ProfilePage({
  userData,
  onUpdateUserData,
  profileBackgroundState = { selectedId: null, ownedIds: [], loading: false, error: '' },
  onApplyProfileBackground,
  giftsState = { ownedGifts: [], loading: false, error: '' },
  onLogout,
  currentPage: externalCurrentPage,
  setCurrentPage: setExternalCurrentPage,
  appTheme = 'system',
  onAppThemeChange = () => {},
  premiumLaunch = null,
  onNavigateHome = () => {},
}) {
  const { language, setLanguage, t } = useLanguage();
  // Navigation stack state: 'main' | 'settings_menu' | 'edit_profile' | 'donate' | 'gifts' | 'send_gift' | 'empty_page'
  const [localCurrentPage, setLocalCurrentPage] = useState('main');
  const currentPage = externalCurrentPage !== undefined ? externalCurrentPage : localCurrentPage;
  const setCurrentPage = (val) => {
    if (setExternalCurrentPage) setExternalCurrentPage(val);
    setLocalCurrentPage(val);
  };
  const [editProfileSource, setEditProfileSource] = useState('main'); // 'main' | 'settings_menu'
  const [emptyPageTitle, setEmptyPageTitle] = useState('');
  const [logoutError, setLogoutError] = useState('');
  const [pendingBackgroundId, setPendingBackgroundId] = useState(undefined);
  const [isApplyingBackground, setIsApplyingBackground] = useState(false);
  const [backgroundError, setBackgroundError] = useState('');
  const [isBackgroundSheetOpen, setIsBackgroundSheetOpen] = useState(false);
  const [isAvatarSheetOpen, setIsAvatarSheetOpen] = useState(false);
  const [isSavingAvatar, setIsSavingAvatar] = useState(false);
  const avatarUrl = userData?.avatarUrl || '';
  const cameraInputRef = useRef(null);
  const galleryInputRef = useRef(null);

  // Har bir sahifaga kirilganda sahifa avtomatik eng tepasiga ko'tariladi
  const navigateTo = (page, source = null) => {
    if (page === 'premium') setPremiumStage('plans');
    if (page === 'edit_profile' && source) {
      setEditProfileSource(source);
    }
    if (currentPage === 'edit_profile' && page !== 'edit_profile') {
      setPendingBackgroundId(undefined);
    }
    setCurrentPage(page);
  };

  // Toast / Alert notification
  const [toastMessage, setToastMessage] = useState('');

  // Tillarni tanlash modali
  const [isLangModalOpen, setIsLangModalOpen] = useState(false);
  const [notificationsEnabled, setNotificationsEnabled] = useState(true);

  // Profil tahrirlash ma'lumotlari (Form state)
  const [profileForm, setProfileForm] = useState({
    firstName: userData?.fullName ? userData.fullName.split(' ')[0] : '',
    username: userData?.username || '',
    birthDate: '2005-04-12',
    gender: 'Erkak',
    phone: userData?.phone || '+998 90 771-02-91',
  });
  useEffect(() => {
    setProfileForm((current) => ({
      ...current,
      firstName: userData?.fullName?.trim().split(/\s+/)[0] || current.firstName,
      username: userData?.username || '',
      phone: userData?.phone || current.phone,
    }));
  }, [userData?.fullName, userData?.username, userData?.phone]);

  const profileId = userData?.profileId == null ? '' : String(userData.profileId);
  const [editUsernameStatus, setEditUsernameStatus] = useState('idle');
  const [editUsernameStatusText, setEditUsernameStatusText] = useState('');
  const [editUsernameSaveError, setEditUsernameSaveError] = useState('');
  const editUsernameCheckRef = useRef(0);

  // Donat formasi holati
  const [donateName, setDonateName] = useState(profileForm.firstName);
  const [donateAmount, setDonateAmount] = useState('50000');
  const [donatePayment, setDonatePayment] = useState('payme');

  // Sovg'a formasi holati
  const [giftSender, setGiftSender] = useState(profileForm.firstName);
  const [giftReceiver, setGiftReceiver] = useState('');
  const [giftType, setGiftType] = useState('month'); // 'month' | 'year'
  const [giftPayment, setGiftPayment] = useState('payme');
  const activeBackgroundId = pendingBackgroundId === undefined
    ? profileBackgroundState.selectedId
    : pendingBackgroundId;
  const selectedBackground = resolveProfileBackground(profileBackgroundState.selectedId);
  const freeEditBackgrounds = profileBackgrounds.filter(
    (background) => !isPaidProfileBackgroundId(background.id),
  );
  const purchasedEditBackgrounds = profileBackgrounds.filter((background) => (
    isPaidProfileBackgroundId(background.id)
    && (profileBackgroundState.ownedIds.includes(background.id)
      || background.id === profileBackgroundState.selectedId)
  ));
  const pendingBackground = resolveProfileBackground(activeBackgroundId);
  const editHeroBackground = pendingBackground;
  const profileTrackLabel = String(userData?.yonalish || '').trim().toLowerCase() === 'dtm'
    ? 'DTM'
    : userData?.sinf != null && String(userData.sinf).trim() !== ''
      ? `${userData.sinf}-sinf`
      : '';

  const languages = [
    { code: 'uz', name: "O'zbekcha", flag: '🇺🇿' },
    { code: 'en', name: 'English', flag: '🇬🇧' },
    { code: 'ru', name: 'Русский', flag: '🇷🇺' },
  ];

  const showToast = (msg) => {
    setToastMessage(msg);
    setTimeout(() => {
      setToastMessage('');
    }, 3000);
  };

  const handleShareProfile = async () => {
    if (!profileId) return;

    const shareText = [
      `ID: ${profileId}`,
      profileForm.username ? `@${profileForm.username}` : '',
    ].filter(Boolean).join(' | ');

    try {
      if (navigator.share) {
        await navigator.share({
          title: profileForm.firstName || 'Tarixiy profili',
          text: shareText,
        });
      } else if (navigator.clipboard?.writeText) {
        await navigator.clipboard.writeText(shareText);
        showToast(t('ID nusxalandi'));
      } else {
        throw new Error('Ulashish funksiyasi bu qurilmada mavjud emas.');
      }
    } catch (error) {
      if (error?.name === 'AbortError') return;
      console.error('Profilni ulashib bo‘lmadi:', error);
      showToast(t('Profilni ulashib bo‘lmadi'));
    }
  };

  useEffect(() => {
    if (currentPage !== 'edit_profile') return undefined;
    const normalized = normalizeUsername(profileForm.username);
    const requestId = ++editUsernameCheckRef.current;

    if (!normalized) {
      setEditUsernameStatus('idle');
      setEditUsernameStatusText('');
      setEditUsernameSaveError('');
      return undefined;
    }

    if (normalized === normalizeUsername(userData?.username || '')) {
      setEditUsernameStatus('available');
      setEditUsernameStatusText('Bo‘sh ✓');
      setEditUsernameSaveError('');
      return undefined;
    }

    const formatError = getUsernameFormatError(normalized);
    if (formatError) {
      setEditUsernameStatus('invalid');
      setEditUsernameStatusText('Noto‘g‘ri format');
      setEditUsernameSaveError('');
      return undefined;
    }

    setEditUsernameStatus('checking');
    setEditUsernameStatusText('Tekshirilmoqda...');
    setEditUsernameSaveError('');
    const timeoutId = window.setTimeout(async () => {
      try {
        const isAvailable = await checkUsernameAvailability(normalized);
        if (requestId !== editUsernameCheckRef.current) return;
        setEditUsernameStatus(isAvailable ? 'available' : 'taken');
        setEditUsernameStatusText(isAvailable ? 'Bo‘sh ✓' : 'Band');
      } catch (error) {
        if (requestId !== editUsernameCheckRef.current) return;
        setEditUsernameStatus('error');
        setEditUsernameStatusText(error?.message || 'Tahallusni tekshirib bo‘lmadi');
      }
    }, 400);

    return () => window.clearTimeout(timeoutId);
  }, [profileForm.username, currentPage, userData?.username]);

  const handleSaveProfile = (e) => {
    e.preventDefault();
    if (!profileForm.firstName.trim()) {
      setEditUsernameSaveError('Ismingizni kiriting');
      return;
    }
    if (['checking', 'taken', 'invalid', 'error'].includes(editUsernameStatus)) return;

    const username = normalizeUsername(profileForm.username);
    void (async () => {
      try {
        const savedProfile = await saveUsernameProfile(profileForm.firstName.trim(), username);
        const savedUsername = normalizeUsername(savedProfile?.tahallus);
        if (onUpdateUserData) {
          onUpdateUserData({
            ...userData,
            fullName: savedProfile?.ism || savedProfile?.full_name || profileForm.firstName.trim(),
            phone: profileForm.phone,
            avatarUrl,
            username: savedUsername,
          });
        }
        setProfileForm((current) => ({ ...current, username: savedUsername }));
        setEditUsernameSaveError('');
        showToast(t('Shaxsiy maʼlumotlar saqlandi!'));
        navigateTo(editProfileSource || 'main');
      } catch (error) {
        const message = String(error?.message || '');
        setEditUsernameSaveError(
          /band|occupied|taken|exists/i.test(message)
            ? 'Bu tahallus band'
            : message || 'Profilni saqlab bo‘lmadi',
        );
      }
    })();
  };

  const handleApplyBackground = async () => {
    if (activeBackgroundId === undefined || !onApplyProfileBackground) return;
    setIsApplyingBackground(true);
    setBackgroundError('');
    try {
      await onApplyProfileBackground(activeBackgroundId);
      showToast(t('Profil foni saqlandi'));
      setIsBackgroundSheetOpen(false);
    } catch (error) {
      console.error('Profil fonini saqlab bo‘lmadi:', error);
      setBackgroundError(error.message || t('Profil fonini saqlab bo‘lmadi'));
    } finally {
      setIsApplyingBackground(false);
    }
  };

  const resizeAvatarImage = (file) => new Promise((resolve, reject) => {
    if (!file || !file.type.startsWith('image/')) {
      reject(new Error('Rasm fayli tanlanmadi'));
      return;
    }

    const reader = new FileReader();
    reader.onerror = () => reject(new Error('Rasmni o‘qib bo‘lmadi'));
    reader.onload = () => {
      const image = new window.Image();
      image.onerror = () => reject(new Error('Rasmni ochib bo‘lmadi'));
      image.onload = () => {
        try {
          if (!image.width || !image.height) {
            throw new Error('Rasm o‘lchamini aniqlab bo‘lmadi.');
          }
          const canvas = document.createElement('canvas');
          const qualities = [0.82, 0.72, 0.62, 0.52, 0.42, 0.32, 0.22];
          const sizes = [256, 224, 192, 160, 128, 96];

          for (const size of sizes) {
            canvas.width = size;
            canvas.height = size;
            const context = canvas.getContext('2d');
            if (!context) throw new Error('Rasmni qayta ishlab bo‘lmadi');

            const scale = Math.max(size / image.width, size / image.height);
            const width = image.width * scale;
            const height = image.height * scale;
            context.drawImage(image, (size - width) / 2, (size - height) / 2, width, height);

            for (const quality of qualities) {
              let resized = canvas.toDataURL('image/webp', quality);
              if (!resized.startsWith('data:image/webp;')) {
                resized = canvas.toDataURL('image/jpeg', quality);
              }
              if (resized.length <= 60000) {
                resolve(resized);
                return;
              }
            }
          }

          throw new Error('Rasmni 60 000 belgidan kichik qilib siqib bo‘lmadi.');
        } catch (error) {
          reject(error);
        }
      };
      image.src = String(reader.result);
    };
    reader.readAsDataURL(file);
  });

  const persistAvatar = async (value) => {
    if (!supabase) throw new Error('Profil rasmini saqlash uchun Supabase ulanishi kerak.');
    setIsSavingAvatar(true);
    try {
      const { error } = await supabase.rpc('avatar_saqlash', { p_avatar: value });
      if (error) throw error;
      onUpdateUserData?.({ ...userData, avatarUrl: value || '' });
      setIsAvatarSheetOpen(false);
      showToast(value ? t('Profil rasmi saqlandi') : t('Profil rasmi olib tashlandi'));
    } finally {
      setIsSavingAvatar(false);
    }
  };

  const handleAvatarFile = async (event) => {
    const file = event.target.files?.[0];
    event.target.value = '';
    if (!file) return;

    try {
      const resizedAvatar = await resizeAvatarImage(file);
      await persistAvatar(resizedAvatar);
    } catch (error) {
      console.error('Profil rasmini yuklab bo‘lmadi:', error);
      showToast(error?.message || t('Rasmni yuklab bo‘lmadi'));
    }
  };

  const handleRemoveAvatar = async () => {
    try {
      await persistAvatar(null);
    } catch (error) {
      console.error('Profil rasmini olib tashlab bo‘lmadi:', error);
      showToast(error?.message || t('Profil rasmini olib tashlab bo‘lmadi'));
    }
  };

  const openEmptyPage = (title) => {
    setEmptyPageTitle(title);
    navigateTo('empty_page');
  };

  /* ═══════════════════════════════════════════════════════════════
     1. TOAST XABARLAR UCHUN KOMPONENT
  ═══════════════════════════════════════════════════════════════ */
  const renderToast = () => (
    <AppToast
      message={toastMessage}
      icon={<AlertCircle className="w-4 h-4 sm:w-5 sm:h-5 text-[#D97706] shrink-0" />}
    />
  );

  /* ═══════════════════════════════════════════════════════════════
     TIL TANLASH MODALI (barcha sahifalarda ishlaydi)
  ═══════════════════════════════════════════════════════════════ */
  const renderLangModal = () => {
    if (!isLangModalOpen) return null;
    return (
      <div className="fixed inset-0 z-[300] bg-black/50 backdrop-blur-sm flex items-center justify-center p-4">
        <div className="w-full max-w-sm bg-white border border-[#E2E8F0] rounded-3xl p-5 sm:p-6 shadow-2xl animate-in fade-in zoom-in-95 duration-200">
          <div className="flex items-center justify-between mb-4">
            <div className="flex items-center gap-2.5">
              <div className="w-8 h-8 rounded-xl bg-[#FFF7ED] flex items-center justify-center text-[#EA580C]">
                <Globe className="w-4 h-4" />
              </div>
              <h3 className="text-base sm:text-lg font-bold text-[#0F172A]">{t('Ilova tilini tanlang')}</h3>
            </div>
            <button
              type="button"
              onClick={() => setIsLangModalOpen(false)}
              className="w-7 h-7 sm:w-8 sm:h-8 rounded-full bg-[#F1F5F9] flex items-center justify-center text-[#64748B] hover:text-[#0F172A] cursor-pointer"
            >
              <X className="w-3.5 h-3.5 sm:w-4 sm:h-4" />
            </button>
          </div>

          <div className="space-y-2">
            {languages.map((l) => (
              <button
                key={l.code}
                type="button"
                onClick={() => {
                  setLanguage(l.code);
                  setIsLangModalOpen(false);
                  const languageName = l.code === 'uz' ? t("O'zbekcha") : t(l.name);
                  showToast(t('Til o‘zgartirildi: {language}', { language: languageName }));
                }}
                className={`w-full p-3 sm:p-3.5 rounded-xl sm:rounded-2xl border flex items-center justify-between transition cursor-pointer ${language === l.code
                    ? 'bg-[#FEF3C7] border-[#E8B84B] text-[#B4821A]'
                    : 'bg-[#F8FAFC] border-[#E2E8F0] text-[#1E293B] hover:bg-[#F1F5F9]'
                  }`}
              >
                <div className="flex items-center gap-3">
                  <span className="text-lg sm:text-xl">{l.flag}</span>
                    <span className="font-semibold text-xs sm:text-sm">{t(l.code === 'uz' ? "O'zbekcha" : l.name)}</span>
                </div>
                {language === l.code && <Check className="w-4 h-4 text-[#B4821A]" />}
              </button>
            ))}
          </div>

          <button
            type="button"
            onClick={() => setIsLangModalOpen(false)}
            className="w-full py-2.5 sm:py-3 mt-3 rounded-xl bg-[#F1F5F9] text-[#1E293B] text-[11px] sm:text-xs font-bold hover:bg-[#E2E8F0] transition cursor-pointer"
          >
            {t('Yopish')}
          </button>
        </div>
      </div>
    );
  };

  /* ═══════════════════════════════════════════════════════════════
     2. PREMIUM OBUNA SAHIFASI (Tarifni tanlang)
  ═══════════════════════════════════════════════════════════════ */
  const [selectedPlan, setSelectedPlan] = useState('12oy');
  const [premiumStage, setPremiumStage] = useState('plans');
  const [tariffs, setTariffs] = useState([]);
  const [tariffsLoading, setTariffsLoading] = useState(false);
  const [tariffsError, setTariffsError] = useState('');
  const [promoCode, setPromoCode] = useState('');
  const [promoError, setPromoError] = useState('');
  const [promoChecking, setPromoChecking] = useState(false);
  const [appliedPromo, setAppliedPromo] = useState(null);
  const [promoSuggestionsOpen, setPromoSuggestionsOpen] = useState(false);
  const [copiedCard, setCopiedCard] = useState('');
  const [receiptFile, setReceiptFile] = useState(null);
  const [receiptError, setReceiptError] = useState('');
  const [receiptSending, setReceiptSending] = useState(false);
  const [showReceiptSuccess, setShowReceiptSuccess] = useState(false);
  const [paymentStatus, setPaymentStatus] = useState('loading');
  const [premiumUntil, setPremiumUntil] = useState(userData?.premiumUntil || null);
  const receiptInputRef = useRef(null);
  const [receiptPreviewUrl, setReceiptPreviewUrl] = useState('');
  const consumedLaunchRef = useRef(null);
  const promoRequestRef = useRef(0);

  useEffect(() => {
    setPremiumUntil(userData?.premiumUntil || null);
  }, [userData?.premiumUntil]);
  const isPremiumActive = Boolean(premiumUntil && new Date(premiumUntil).getTime() > Date.now());

  const checkPromo = async (rawCode) => {
    const kod = String(rawCode ?? '').trim();
    const requestId = promoRequestRef.current + 1;
    promoRequestRef.current = requestId;
    if (!kod) {
      setAppliedPromo(null);
      setPromoError(t('Promokod kiriting'));
      return;
    }
    if (!supabase) {
      setAppliedPromo(null);
      setPromoError(t('Supabase ulanishi sozlanmagan.'));
      return;
    }
    setPromoChecking(true);
    setPromoError('');
    try {
      const { data, error } = await supabase.rpc('promokod_tekshir', { p_kod: kod });
      if (requestId !== promoRequestRef.current) return;
      if (error) throw error;
      const row = Array.isArray(data) ? data[0] : data;
      const narx = Number(row?.narx);
      if (!row?.tarif_id || !Number.isFinite(narx)) {
        setAppliedPromo(null);
        setPromoError(t('Promokod topilmadi'));
        return;
      }
      if (String(row.tarif_id) !== selectedPlan) {
        setAppliedPromo(null);
        setPromoError(t('Bu promokod tanlangan tarifga mos emas'));
        return;
      }
      const canonical = String(row.kod || kod);
      setPromoCode(canonical);
      setAppliedPromo({
        kod: canonical,
        tarif_id: String(row.tarif_id),
        narx,
      });
    } catch (error) {
      if (requestId !== promoRequestRef.current) return;
      setAppliedPromo(null);
      setPromoError(error?.message || t('Promokodni tekshirib bo‘lmadi'));
    } finally {
      if (requestId === promoRequestRef.current) setPromoChecking(false);
    }
  };

  useEffect(() => {
    if (currentPage !== 'premium') return undefined;
    let cancelled = false;
    setTariffsLoading(true);
    setTariffsError('');
    (async () => {
      try {
        if (!supabase) throw new Error(t('Supabase ulanishi sozlanmagan.'));
        const { data, error } = await supabase
          .from('tariflar')
          .select('id,oy,narx')
          .eq('faol', true);
        if (error) throw error;
        if (cancelled) return;
        const rank = Object.fromEntries(PLAN_IDS.map((id, index) => [id, index]));
        setTariffs((Array.isArray(data) ? data : [])
          .filter((row) => rank[row.id] != null)
          .sort((a, b) => rank[a.id] - rank[b.id]));
      } catch (error) {
        if (cancelled) return;
        setTariffs([]);
        setTariffsError(error?.message || t('Tariflar yuklanmadi'));
      } finally {
        if (!cancelled) setTariffsLoading(false);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [currentPage, t]);

  useEffect(() => {
    if (currentPage !== 'premium' || !premiumLaunch?.promoCode) return;
    if (consumedLaunchRef.current === premiumLaunch.token) return;
    consumedLaunchRef.current = premiumLaunch.token;
    setSelectedPlan(premiumLaunch.planId || '1oy');
    setPromoCode(premiumLaunch.promoCode);
    setPremiumStage('plans');
    setPromoError('');
  }, [currentPage, premiumLaunch]);

  useEffect(() => {
    if (currentPage !== 'premium' || premiumStage !== 'payment' || !premiumLaunch?.promoCode) return;
    if (consumedLaunchRef.current !== premiumLaunch.token) return;
    checkPromo(premiumLaunch.promoCode);
  }, [currentPage, premiumStage, premiumLaunch]);

  const copyPaymentCard = async (number, cardId) => {
    try {
      await navigator.clipboard.writeText(number.replaceAll(' ', ''));
      setCopiedCard(cardId);
      window.setTimeout(() => setCopiedCard((value) => value === cardId ? '' : value), 1800);
    } catch {
      setPromoError(t('Nusxalab bo\'lmadi'));
    }
  };

  useEffect(() => {
    if (!receiptFile) {
      setReceiptPreviewUrl('');
      return undefined;
    }
    const previewUrl = URL.createObjectURL(receiptFile);
    setReceiptPreviewUrl(previewUrl);
    return () => URL.revokeObjectURL(previewUrl);
  }, [receiptFile]);

  const refreshPaymentStatus = async () => {
    if (!supabase) {
      setPaymentStatus('idle');
      return;
    }
    setPaymentStatus('loading');
    try {
      const [{ data: applications, error: applicationsError }, { data: authData }] = await Promise.all([
        supabase
          .from('tolov_arizalari')
          .select('holat,summa,yaratilgan')
          .order('yaratilgan', { ascending: false })
          .limit(1),
        supabase.auth.getUser(),
      ]);
      if (applicationsError) throw applicationsError;
      const latestApplication = Array.isArray(applications) ? applications[0] : null;
      const userId = authData?.user?.id;
      if (userId) {
        const { data: profile, error: profileError } = await supabase
          .from('profillar')
          .select('premium_gacha')
          .eq('user_id', userId)
          .maybeSingle();
        if (profileError) throw profileError;
        setPremiumUntil(profile?.premium_gacha || null);
        onUpdateUserData?.({ ...userData, premiumUntil: profile?.premium_gacha || null });
      }
      if (latestApplication?.holat === 'kutilmoqda') {
        setPaymentStatus('pending');
      } else if (latestApplication?.holat === 'rad') {
        setPaymentStatus('rejected');
      } else {
        setPaymentStatus('idle');
      }
    } catch (error) {
      setPaymentStatus('idle');
      setReceiptError(error?.message || t('To\'lov holatini tekshirib bo\'lmadi'));
    }
  };

  useEffect(() => {
    if (currentPage === 'premium' && premiumStage === 'payment') {
      void refreshPaymentStatus();
    }
  }, [currentPage, premiumStage]);

  const handleReceiptSelection = (file) => {
    setReceiptError('');
    if (!file) {
      setReceiptFile(null);
      return;
    }
    const allowedTypes = ['image/jpeg', 'image/png', 'image/webp'];
    if (!allowedTypes.includes(file.type)) {
      setReceiptFile(null);
      setReceiptError(t('Chek jpg, png yoki webp bo\'lishi kerak'));
      return;
    }
    if (file.size > 5 * 1024 * 1024) {
      setReceiptFile(null);
      setReceiptError(t('Chek 5 MB dan oshmasligi kerak'));
      return;
    }
    setReceiptFile(file);
  };

  const submitReceipt = async () => {
    if (!receiptFile || receiptSending || promoChecking || paymentStatus === 'pending' || paymentStatus === 'loading') return;
    setReceiptSending(true);
    setReceiptError('');
    try {
      if (!supabase) throw new Error(t('Supabase ulanishi sozlanmagan.'));
      const formData = new FormData();
      formData.append('chek', receiptFile);
      formData.append('tarif', selectedPlan);
      formData.append('kod', appliedPromo?.tarif_id === selectedPlan ? appliedPromo.kod : '');
      const { error } = await supabase.functions.invoke('chek', { body: formData });
      if (error) {
        let message = error.message || t('Chekni yuborib bo\'lmadi');
        try {
          const responseBody = await error.context?.json?.();
          if (typeof responseBody?.error === 'string' && responseBody.error) message = responseBody.error;
        } catch {
          // Use the function error message when the response body is unavailable.
        }
        throw new Error(message);
      }
      setShowReceiptSuccess(true);
      window.dispatchEvent(new Event('tarixiy:receipt-sent'));
      await refreshPaymentStatus();
    } catch (error) {
      setReceiptError(error?.message || t('Chekni yuborib bo\'lmadi'));
    } finally {
      setReceiptSending(false);
    }
  };

  const monthlyPrice = tariffs.find((item) => item.id === '1oy')?.narx;
  const premiumPlans = tariffs.map((item) => {
    const percent = savingsPercent(monthlyPrice, item.narx, item.oy);
    const features = [...(PLAN_FEATURES[item.id] || [])];
    if (percent > 0) {
      features.push({ key: 'Oylik tarifga qaraganda {percent}% tejang;', percent });
    }
    return {
      ...item,
      percent,
      isBest: item.id === '12oy',
      features,
    };
  });

  if (currentPage === 'premium' && premiumStage === 'payment') {
    const selectedTariff = tariffs.find((item) => item.id === selectedPlan);
    const hasMatchingPromo = appliedPromo?.tarif_id === selectedPlan;
    return (
      <div className="w-full max-w-md mx-auto min-h-screen bg-white text-[#1E293B] flex flex-col page-transition">
        {showReceiptSuccess && <SuccessCheck onClose={() => { setShowReceiptSuccess(false); onNavigateHome(); }} />}
        {renderToast()}
        {renderLangModal()}
        <div className="px-4 sm:px-5 pt-10 sm:pt-12 pb-4">
          <div className="flex items-center gap-3">
            <button type="button" onClick={() => { setAppliedPromo(null); setPremiumStage('plans'); }} className="w-9 h-9 sm:w-10 sm:h-10 rounded-xl bg-[#F8FAFC] border border-[#E2E8F0] flex items-center justify-center text-[#1E293B] active:scale-95 transition cursor-pointer shrink-0 shadow-sm" aria-label={t('Orqaga')}>
              <ArrowLeft className="w-4 h-4 sm:w-5 sm:h-5" />
            </button>
            <h1 className="text-lg sm:text-xl font-bold text-[#0F172A]">{t('To\'lov')}</h1>
          </div>
        </div>
        <div className="px-4 sm:px-5 space-y-4">
          <div className="rounded-2xl border border-[#E2E8F0] bg-[#F8FAFC] p-4 flex items-center justify-between">
            <span className="font-bold text-[#0F172A]">{selectedTariff ? t(`${Number(selectedTariff.oy)} oy`) : ''}</span>
            <div className="flex items-baseline gap-2">
              {hasMatchingPromo && <span className="text-sm font-bold text-[#059669]">{formatTariffPrice(appliedPromo.narx)} so'm</span>}
              <span className={`${hasMatchingPromo ? 'text-xs text-[#D97706] line-through' : 'text-base'} font-black text-[#0F172A]`}>{formatTariffPrice(selectedTariff?.narx)} so'm</span>
            </div>
          </div>
          <div>
            <div className="flex gap-2">
              <input
                type="text"
                value={promoCode}
                onFocus={() => setPromoSuggestionsOpen(selectedPlan === '1oy')}
                onChange={(event) => {
                  const next = event.target.value;
                  setPromoCode(next);
                  setPromoError('');
                  setAppliedPromo((current) => current && current.kod.trim().toLowerCase() === next.trim().toLowerCase() ? current : null);
                }}
                onKeyDown={(event) => { if (event.key === 'Enter') checkPromo(promoCode); }}
                placeholder={t('Promokod')}
                autoCapitalize="characters"
                className="min-w-0 flex-1 px-3 sm:px-4 py-2.5 sm:py-3 bg-white border border-[#E2E8F0] focus:border-[#E8B84B] rounded-xl text-xs sm:text-sm text-[#0F172A] placeholder-[#94A3B8] outline-none transition"
              />
              <button type="button" onClick={() => checkPromo(promoCode)} disabled={promoChecking} className="shrink-0 px-4 rounded-xl bg-[#0F172A] text-white text-xs sm:text-sm font-bold disabled:opacity-60 cursor-pointer">{t("Qo'llash")}</button>
            </div>
            {promoSuggestionsOpen && selectedPlan === '1oy' && (
              <div className="mt-2 rounded-xl border border-[#E2E8F0] bg-white p-3 shadow-sm">
                <p className="text-xs text-[#64748B] mb-2">{t('Sizda 1 ta promokod bor')}</p>
                <button type="button" onClick={() => { setPromoCode('TARIXIY29'); setPromoSuggestionsOpen(false); checkPromo('TARIXIY29'); }} className="text-sm font-bold text-[#0F172A]">TARIXIY29</button>
              </div>
            )}
            {promoError && <p className="mt-1.5 text-[11px] sm:text-xs text-[#EF4444]">{promoError}</p>}
          </div>
          <div className="space-y-3">
            {[
              { id: 'uzcard', name: 'UZCARD', number: '5614 6821 1537 1017' },
              { id: 'visa', name: 'VISA', number: '4023 0605 3435 5028' },
            ].map((card) => (
              <div key={card.id} className="rounded-2xl border border-[#E2E8F0] p-4">
                <div className="flex items-center justify-between mb-2">
                  <span className="font-black text-[#0F172A]">{card.name}</span>
                  <button type="button" onClick={() => copyPaymentCard(card.number, card.id)} className="rounded-lg bg-[#F1F5F9] px-3 py-1.5 text-xs font-bold text-[#334155]">{copiedCard === card.id ? t('Nusxalandi') : t('Nusxalash')}</button>
                </div>
                <p className="font-mono text-base tracking-wide text-[#0F172A]">{card.number}</p>
                <p className="mt-2 text-xs text-[#64748B]">AKMALXON SAIDMURODOV</p>
              </div>
            ))}
          </div>
          <div className="rounded-2xl border border-[#E2E8F0] bg-white p-4">
            {premiumUntil && new Date(premiumUntil).getTime() > Date.now() ? (
              <p className="mb-3 text-sm font-bold text-[#059669]">
                {t('Premium {date} gacha faol', { date: new Date(premiumUntil).toLocaleDateString() })}
              </p>
            ) : paymentStatus === 'pending' ? (
              <p className="mb-3 text-sm font-bold text-[#D97706]">{t('Chek tekshirilmoqda')}</p>
            ) : paymentStatus === 'rejected' ? (
              <p className="mb-3 text-sm font-bold text-[#DC2626]">{t('Chek tasdiqlanmadi, qayta yuboring')}</p>
            ) : null}
            {paymentStatus === 'loading' && <p className="mb-3 text-xs text-[#64748B]">{t('Yuklanmoqda...')}</p>}
            <input
              ref={receiptInputRef}
              type="file"
              accept="image/jpeg,image/png,image/webp"
              className="hidden"
              onChange={(event) => handleReceiptSelection(event.target.files?.[0] || null)}
            />
            <button
              type="button"
              disabled={paymentStatus === 'pending' || paymentStatus === 'loading' || Boolean(premiumUntil && new Date(premiumUntil).getTime() > Date.now())}
              onClick={() => receiptInputRef.current?.click()}
              className="w-full rounded-xl border border-dashed border-[#CBD5E1] bg-[#F8FAFC] px-3 py-3 text-sm font-semibold text-[#334155] disabled:opacity-50"
            >
              {receiptFile ? receiptFile.name : t('Chek rasmini tanlang')}
            </button>
            {receiptPreviewUrl && (
              <img src={receiptPreviewUrl} alt={t('Chek rasmi oldindan ko\'rinishi')} className="mt-3 max-h-64 w-full rounded-xl border border-[#E2E8F0] object-contain" />
            )}
            {receiptError && <p className="mt-2 text-xs text-[#DC2626]">{receiptError}</p>}
            <button
              type="button"
              disabled={!receiptFile || receiptSending || promoChecking || paymentStatus === 'pending' || paymentStatus === 'loading' || Boolean(premiumUntil && new Date(premiumUntil).getTime() > Date.now())}
              onClick={submitReceipt}
              className="mt-3 w-full rounded-xl bg-[#0F766E] px-4 py-3 text-sm font-bold text-white disabled:cursor-not-allowed disabled:opacity-50"
            >
              {receiptSending ? t('Yuborilmoqda...') : t('Chekni yuborish')}
            </button>
          </div>
        </div>
      </div>
    );
  }

  if (currentPage === 'premium') {
    return (
      <div className="w-full max-w-md mx-auto min-h-screen bg-white text-[#1E293B] flex flex-col page-transition">
        {renderToast()}
        {renderLangModal()}

        {/* Header */}
        <div className="px-4 sm:px-5 pt-10 sm:pt-12 pb-3">
          <div className="flex items-center gap-3 mb-4">
            <button
              type="button"
              onClick={() => navigateTo('main')}
              className="w-9 h-9 sm:w-10 sm:h-10 rounded-xl bg-[#F8FAFC] border border-[#E2E8F0] flex items-center justify-center text-[#1E293B] active:scale-95 transition cursor-pointer shrink-0 shadow-sm"
            >
              <ArrowLeft className="w-4 h-4 sm:w-5 sm:h-5" />
            </button>
            <h1 className="text-lg sm:text-xl font-bold text-[#0F172A]">{t('Tarifni tanlang')}</h1>
          </div>
          <p className="text-[11px] sm:text-xs text-[#64748B] text-center leading-relaxed">
            {t("O'zingizga qulay muddatni tanlang va barcha darslardan to'liq cheklovlarsiz foydalaning")}
          </p>
        </div>

        {/* Plans list */}
        <div className="flex-1 px-4 sm:px-5 pb-4 space-y-3 overflow-y-auto">
          {tariffsLoading && premiumPlans.length === 0 && (
            <p className="text-center text-xs text-[#64748B] py-6">{t('Yuklanmoqda...')}</p>
          )}
          {tariffsError && (
            <p className="text-center text-xs text-[#EF4444] py-2">{tariffsError}</p>
          )}
          {premiumPlans.map((p) => {
            const discounted = appliedPromo?.tarif_id === p.id;
            const shownPrice = discounted ? appliedPromo.narx : p.narx;
            return (
            <div key={p.id} className="relative">
              {/* Eng yaxshi taklif badge */}
              {p.isBest && (
                <div className="absolute -top-3 left-1/2 -translate-x-1/2 z-10">
                  <span className="inline-flex items-center gap-1 bg-[#E8B84B] text-[#0C0F18] text-[10px] sm:text-[11px] font-bold px-3 py-1 rounded-full shadow">
                    {t('🔥 Eng yaxshi taklif')}
                  </span>
                </div>
              )}
              <button
                type="button"
                onClick={() => setSelectedPlan(p.id)}
                className={`w-full text-left rounded-2xl border-2 p-4 sm:p-5 transition cursor-pointer ${selectedPlan === p.id
                    ? 'border-[#E8B84B] bg-[#FFFBEB] shadow-md'
                    : 'border-[#E2E8F0] bg-[#F8FAFC] hover:border-[#CBD5E1]'
                  } ${p.isBest ? 'mt-2' : ''}`}
              >
                {/* Plan header row */}
                <div className="flex items-center justify-between mb-3">
                  <div className="flex items-center gap-2">
                    <span className="text-base sm:text-lg font-black text-[#0F172A]">{t(`${Number(p.oy)} oy`)}</span>
                    {p.percent > 0 && (
                      <span
                        className="text-[9px] sm:text-[10px] font-bold px-2 py-0.5 rounded-full text-white"
                        style={{ background: '#10B981' }}
                      >
                        {t('{percent}% Tejang', { percent: p.percent })}
                      </span>
                    )}
                  </div>
                  {/* Radio indicator */}
                  <div className={`w-5 h-5 rounded-full border-2 flex items-center justify-center transition ${selectedPlan === p.id
                      ? 'border-[#E8B84B] bg-[#E8B84B]'
                      : 'border-[#CBD5E1] bg-white'
                    }`}>
                    {selectedPlan === p.id && (
                      <div className="w-2 h-2 rounded-full bg-white" />
                    )}
                  </div>
                </div>

                {/* Features */}
                <ul className="space-y-1 mb-3">
                  {p.features.map((feature, index) => (
                    <li key={index} className="flex items-start gap-1.5">
                      <span className="text-[#E8B84B] text-[10px] mt-0.5">●</span>
                      <span className="text-[11px] sm:text-xs text-[#475569] leading-relaxed">
                        {typeof feature === 'string' ? t(feature) : t(feature.key, { percent: feature.percent })}
                      </span>
                    </li>
                  ))}
                </ul>

                {/* Price row */}
                <div className="flex items-center justify-end gap-2">
                  {discounted && (
                    <span className="text-[11px] sm:text-xs text-[#94A3B8] line-through">
                      {formatTariffPrice(p.narx)} UZS
                    </span>
                  )}
                  <span className="bg-[#0F172A] text-white text-sm sm:text-base font-black px-4 py-1.5 rounded-xl">
                    {formatTariffPrice(shownPrice)} UZS
                  </span>
                </div>
              </button>
            </div>
            );
          })}
        </div>

        {/* Bottom CTA */}
        <div className="px-4 sm:px-5 pb-8 pt-3 bg-white border-t border-[#F1F5F9]">
          <button
            type="button"
            onClick={() => setPremiumStage('payment')}
            className="w-full py-4 rounded-2xl bg-[#E8B84B] hover:bg-[#D4A437] text-[#0C0F18] font-bold text-sm sm:text-base shadow-lg shadow-[#E8B84B]/30 active:scale-[0.98] transition cursor-pointer flex items-center justify-center gap-2"
          >
            {t('Davom etish →')}
          </button>
        </div>
      </div>
    );
  }

  /* ═══════════════════════════════════════════════════════════════
     3. BO'SH SAHIFA KOMPONENTI (Medallar, Display va h.k.)
  ═══════════════════════════════════════════════════════════════ */
  if (currentPage === 'empty_page') {
    return (
      <div className="w-full max-w-md mx-auto min-h-screen bg-white text-[#1E293B] px-4 sm:px-5 pt-10 sm:pt-12 pb-24 sm:pb-28 flex flex-col page-transition">
        {renderToast()}
        {renderLangModal()}
        <div className="flex items-center gap-3 mb-6">
          <button
            type="button"
            onClick={() => navigateTo('settings_menu')}
            className="w-9 h-9 sm:w-10 sm:h-10 rounded-xl bg-[#F8FAFC] border border-[#E2E8F0] flex items-center justify-center text-[#1E293B] active:scale-95 transition cursor-pointer shrink-0 shadow-sm"
          >
            <ArrowLeft className="w-4 h-4 sm:w-5 sm:h-5" />
          </button>
          <h1 className="text-lg sm:text-xl font-bold text-[#0F172A] truncate">{t(emptyPageTitle)}</h1>
        </div>
        <div className="flex-1 flex flex-col items-center justify-center text-center p-4 sm:p-6">
          <div className="w-14 h-14 sm:w-16 sm:h-16 rounded-2xl bg-[#F8FAFC] border border-[#E2E8F0] flex items-center justify-center text-[#94A3B8] mb-4 shadow-sm">
            <Sparkles className="w-7 h-7 sm:w-8 sm:h-8" />
          </div>
          <h2 className="text-base sm:text-lg font-bold text-[#0F172A] mb-1">{t(emptyPageTitle)}</h2>
          <p className="text-[11px] sm:text-xs text-[#64748B] max-w-xs">
            {t('Ushbu sahifa hozirda ishlab chiqilmoqda. Tez orada to‘liq ishga tushiriladi.')}
          </p>
        </div>
      </div>
    );
  }

  if (currentPage === 'display_settings') {
    const themes = [
      { id: 'system', label: t('Tizim') },
      { id: 'light', label: t('Yorug‘') },
    ];

    return (
      <div className="display-settings-page min-h-screen px-5 pt-6 text-[#0F172A] page-transition">
        <div className="mb-8 flex items-center gap-3">
          <button
            type="button"
            onClick={() => navigateTo('settings_menu')}
            aria-label={t('Orqaga')}
            className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl text-current"
          >
            <ArrowLeft className="h-5 w-5" />
          </button>
          <h1 className="text-xl font-bold">{t('Display sozlamalari')}</h1>
        </div>

        <section className="display-settings-card rounded-[22px] p-5">
          <h2 className="mb-5 text-base font-semibold">{t('Ilova mavzusi')}</h2>
          <div className="grid grid-cols-3 gap-3">
            {themes.map(({ id, label }) => {
              const selected = appTheme === id;
              return (
                <button
                  type="button"
                  key={id}
                  aria-pressed={selected}
                  onClick={() => onAppThemeChange(id)}
                  className="flex min-w-0 flex-col items-center gap-2 text-sm font-medium"
                >
                  <span className={`display-theme-preview display-theme-preview-${id} ${selected ? 'is-selected' : ''}`}>
                    <span className="display-theme-preview-header">
                      <span />
                      <span />
                    </span>
                    <span className="display-theme-preview-content">
                      <span className="display-theme-preview-sidebar" />
                      <span className="display-theme-preview-lines">
                        <i />
                        <i />
                        <i />
                        <i />
                      </span>
                    </span>
                    {selected && <span className="display-theme-preview-check" aria-hidden="true">✓</span>}
                  </span>
                  <span>{label}</span>
                </button>
              );
            })}
          </div>
        </section>
      </div>
    );
  }

  /* ═══════════════════════════════════════════════════════════════
     3. PROFILNI TAHRIRLASH SAHIFASI (Edit Profile Page)
  ═══════════════════════════════════════════════════════════════ */
  if (currentPage === 'edit_profile') {
    return (
      <div className="w-full max-w-md mx-auto min-h-screen bg-white text-[#1E293B] px-4 sm:px-5 pt-10 sm:pt-12 pb-24 sm:pb-28 flex flex-col page-transition">
        {renderToast()}
        {renderLangModal()}

        {/* Tepa navigatsiya */}
        <div className="flex items-center justify-between mb-5 sm:mb-6">
          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={() => navigateTo(editProfileSource || 'main')}
              className="w-9 h-9 sm:w-10 sm:h-10 rounded-xl bg-[#F8FAFC] border border-[#E2E8F0] flex items-center justify-center text-[#1E293B] active:scale-95 transition cursor-pointer shrink-0 shadow-sm"
            >
              <ArrowLeft className="w-4 h-4 sm:w-5 sm:h-5" />
            </button>
            <h1 className="text-lg sm:text-xl font-bold text-[#0F172A]">{t('Profilni tahrirlash')}</h1>
          </div>
        </div>

        <div className="relative mb-24">
          <div className="relative h-44 overflow-hidden rounded-3xl bg-[#F1F5F9]">
            {editHeroBackground && (
              <img
                src={editHeroBackground.src}
                alt=""
                aria-hidden="true"
                className="absolute inset-0 h-full w-full object-cover"
              />
            )}
            <button
              type="button"
              onClick={() => setIsBackgroundSheetOpen(true)}
              className="absolute right-3 top-3 flex h-11 w-11 items-center justify-center rounded-full border border-white/40 bg-white/85 text-[#1E293B] shadow-sm backdrop-blur-md transition active:scale-95"
              aria-label={t('Orqa fonni o‘zgartirish')}
            >
              <Plus className="h-6 w-6" />
            </button>
          </div>

          <button
            type="button"
            onClick={() => setIsAvatarSheetOpen(true)}
            className="absolute -bottom-14 left-1/2 h-28 w-28 -translate-x-1/2 rounded-full border-4 border-white bg-[#F1F5F9] shadow-lg"
            aria-label={t('Profil rasmini o‘zgartirish')}
          >
            <PremiumAvatar
              src={avatarUrl}
              alt={t('Profil rasmi')}
              fallback={profileForm.firstName?.trim()?.[0]?.toUpperCase() || 'U'}
              premium={isPremiumActive}
              size={112}
              className="h-full w-full"
              fallbackClassName="text-4xl font-black text-[#1E40AF]"
            />
            <span className="absolute -right-1 -top-1 flex h-9 w-9 items-center justify-center rounded-full border-2 border-white bg-[#1E40AF] text-white shadow-md">
              <Camera className="h-4 w-4" />
            </span>
          </button>
        </div>

        <form onSubmit={handleSaveProfile} className="space-y-3 sm:space-y-4">
          {/* Asosiy ma'lumotlar */}
          <div className="bg-[#F8FAFC] border border-[#E2E8F0] rounded-2xl p-3.5 sm:p-4 space-y-3 sm:space-y-3.5 shadow-sm">
            <h3 className="text-[10px] sm:text-xs font-bold text-[#D97706] uppercase tracking-wider">
              {t("Asosiy ma'lumotlar")}
            </h3>

            <div>
              <label className="text-[10px] sm:text-xs text-[#64748B] block mb-1 font-medium">{t('Ism')}</label>
              <input
                type="text"
                value={profileForm.firstName}
                onChange={(e) => setProfileForm({ ...profileForm, firstName: e.target.value })}
                placeholder={t('Ismingiz')}
                className="w-full px-3 sm:px-4 py-2.5 sm:py-3 bg-white border border-[#E2E8F0] focus:border-[#E8B84B] rounded-xl text-xs sm:text-sm text-[#0F172A] placeholder-[#94A3B8] outline-none transition"
              />
            </div>

            <div>
              <label className="text-[10px] sm:text-xs text-[#64748B] block mb-1 font-medium">{t('Tahallus')}</label>
              <div className="relative">
                <span className="absolute left-3 top-1/2 -translate-y-1/2 text-xs font-bold text-[#64748B]">@</span>
                <input
                  type="text"
                  value={profileForm.username}
                  onChange={(e) => setProfileForm({ ...profileForm, username: normalizeUsername(e.target.value) })}
                  placeholder="Tahallus"
                  maxLength={20}
                  autoComplete="username"
                  className="w-full px-7 py-2.5 sm:py-3 bg-white border border-[#E2E8F0] focus:border-[#E8B84B] rounded-xl text-xs sm:text-sm text-[#0F172A] placeholder-[#94A3B8] outline-none transition"
                />
              </div>
              {editUsernameStatusText && (
                <p
                  role="status"
                  className={`mt-1.5 text-xs font-bold ${
                    editUsernameStatus === 'available'
                      ? 'text-emerald-600'
                      : editUsernameStatus === 'taken' || editUsernameStatus === 'invalid' || editUsernameStatus === 'error'
                        ? 'text-red-600'
                        : 'text-[#64748B]'
                  }`}
                >
                  {editUsernameStatusText}
                </p>
              )}
              {editUsernameSaveError && (
                <p role="alert" className="mt-1.5 text-xs font-bold text-red-600">{editUsernameSaveError}</p>
              )}
            </div>

            <div>
              <label className="text-[10px] sm:text-xs text-[#64748B] block mb-1 font-medium">{t('ID')}</label>
              {profileId ? (
                <input
                  type="text"
                  value={profileId}
                  readOnly
                  className="w-full px-3 sm:px-4 py-2.5 sm:py-3 bg-[#F1F5F9] border border-[#E2E8F0] rounded-xl text-xs sm:text-sm text-[#64748B] outline-none"
                />
              ) : (
                <div
                  aria-label="ID yuklanmoqda"
                  className="h-10 sm:h-11 w-full rounded-xl border border-[#E2E8F0] bg-[#F1F5F9] animate-pulse"
                />
              )}
            </div>

            <div>
              <label className="text-[10px] sm:text-xs text-[#64748B] block mb-1 font-medium">{t('Tug‘ilgan sana')}</label>
              <input
                type="date"
                value={profileForm.birthDate}
                onChange={(e) => setProfileForm({ ...profileForm, birthDate: e.target.value })}
                className="w-full px-3 sm:px-4 py-2.5 sm:py-3 bg-white border border-[#E2E8F0] focus:border-[#E8B84B] rounded-xl text-xs sm:text-sm text-[#0F172A] placeholder-[#94A3B8] outline-none transition"
              />
            </div>

            <div>
              <label className="text-[10px] sm:text-xs text-[#64748B] block mb-1.5 font-medium">{t('Jins')}</label>
              <div className="grid grid-cols-2 gap-2 sm:gap-3">
                {['Erkak', 'Ayol'].map((gender) => (
                  <button
                    key={gender}
                    type="button"
                    onClick={() => setProfileForm({ ...profileForm, gender })}
                    className={`py-2 sm:py-2.5 rounded-xl text-xs sm:text-sm font-semibold border transition cursor-pointer ${profileForm.gender === gender
                        ? 'bg-[#FEF3C7] border-[#E8B84B] text-[#B4821A]'
                        : 'bg-white border-[#E2E8F0] text-[#64748B] hover:text-[#0F172A]'
                      }`}
                  >
                    {t(gender)}
                  </button>
                ))}
              </div>
            </div>
          </div>

          {/* Aloqa ma'lumotlari */}
          <div className="bg-[#F8FAFC] border border-[#E2E8F0] rounded-2xl p-3.5 sm:p-4 space-y-3 sm:space-y-3.5 shadow-sm">
            <h3 className="text-[10px] sm:text-xs font-bold text-[#D97706] uppercase tracking-wider">
              {t("Aloqa ma'lumotlari")}
            </h3>

            <div>
              <label className="text-[10px] sm:text-xs text-[#64748B] block mb-1 font-medium">{t('Telefon raqam')}</label>
              <input
                type="text"
                value={profileForm.phone}
                onChange={(e) => setProfileForm({ ...profileForm, phone: e.target.value })}
                placeholder="+998 90 123-45-67"
                className="w-full px-3 sm:px-4 py-2.5 sm:py-3 bg-white border border-[#E2E8F0] focus:border-[#E8B84B] rounded-xl text-xs sm:text-sm text-[#0F172A] placeholder-[#94A3B8] outline-none transition"
              />
            </div>

          </div>

          {/* Saqlash tugmasi */}
          <button
            type="submit"
            disabled={
              !profileForm.firstName.trim()
              || ['checking', 'taken', 'invalid', 'error'].includes(editUsernameStatus)
            }
            className="w-full py-3.5 sm:py-4 rounded-2xl bg-[#E8B84B] hover:bg-[#D4A437] text-[#0C0F18] font-bold text-sm sm:text-base shadow-lg shadow-[#E8B84B]/20 active:scale-[0.98] transition cursor-pointer disabled:cursor-not-allowed disabled:opacity-50"
          >
            {t('Saqlash')}
          </button>
        </form>

        <input
          ref={cameraInputRef}
          type="file"
          accept="image/*"
          capture="environment"
          className="hidden"
          onChange={handleAvatarFile}
        />
        <input
          ref={galleryInputRef}
          type="file"
          accept="image/*"
          className="hidden"
          onChange={handleAvatarFile}
        />

        {isAvatarSheetOpen && createPortal(
          <div className="pointer-events-none fixed inset-0 z-[9999] flex items-end justify-center">
            <button
              type="button"
              onClick={() => setIsAvatarSheetOpen(false)}
              className="pointer-events-auto fixed inset-0 cursor-default bg-black/30 backdrop-blur-[2px]"
              aria-label={t('Yopish')}
            />
            <div
              className="pointer-events-auto relative z-10 w-full max-w-[430px] rounded-t-[32px] border-t border-[#E2E8F0] bg-white p-5 pb-8 shadow-[0_-12px_40px_rgba(0,0,0,0.2)]"
              style={{ animation: 'gift-sheet-up 0.28s cubic-bezier(0.22,1,0.36,1) both' }}
            >
              <div className="relative mb-4 flex items-center">
                <div className="mx-auto h-1 w-10 rounded-full bg-[#CBD5E1]" />
                <button
                  type="button"
                  onClick={() => setIsAvatarSheetOpen(false)}
                  className="absolute right-0 flex h-8 w-8 items-center justify-center rounded-full bg-[#F1F5F9] text-[#64748B]"
                  aria-label={t('Yopish')}
                >
                  <X className="h-4 w-4" />
                </button>
              </div>
              <h2 className="mb-3 text-center text-base font-black text-[#0F172A]">{t('Profil rasmini tanlang')}</h2>
              <div className="grid grid-cols-2 gap-3">
                <button
                  type="button"
                  onClick={() => cameraInputRef.current?.click()}
                  disabled={isSavingAvatar}
                  className="flex min-h-24 flex-col items-center justify-center gap-2 rounded-2xl border border-[#E2E8F0] bg-[#F8FAFC] text-sm font-bold text-[#1E293B] active:scale-[0.98] disabled:cursor-not-allowed disabled:opacity-50"
                >
                  <span className="flex h-10 w-10 items-center justify-center rounded-full bg-[#E0F2FE] text-[#0284C7]">
                    <Camera className="h-5 w-5" />
                  </span>
                  {t('Suratga olish')}
                </button>
                <button
                  type="button"
                  onClick={() => galleryInputRef.current?.click()}
                  disabled={isSavingAvatar}
                  className="flex min-h-24 flex-col items-center justify-center gap-2 rounded-2xl border border-[#E2E8F0] bg-[#F8FAFC] text-sm font-bold text-[#1E293B] active:scale-[0.98] disabled:cursor-not-allowed disabled:opacity-50"
                >
                  <span className="flex h-10 w-10 items-center justify-center rounded-full bg-[#FEF3C7] text-[#D97706]">
                    <ImageIcon className="h-5 w-5" />
                  </span>
                  {t('Galereya')}
                </button>
                {avatarUrl && (
                  <button
                    type="button"
                    onClick={handleRemoveAvatar}
                    disabled={isSavingAvatar}
                    className="col-span-2 rounded-xl border border-[#E2E8F0] bg-white px-4 py-3 text-sm font-semibold text-[#B91C1C] active:scale-[0.99] disabled:cursor-not-allowed disabled:opacity-50"
                  >
                    {isSavingAvatar ? t('Saqlanmoqda...') : t('Rasmni olib tashlash')}
                  </button>
                )}
              </div>
            </div>
          </div>,
          document.body
        )}

        {isBackgroundSheetOpen && createPortal(
          <div className="pointer-events-none fixed inset-0 z-[9999] flex items-end justify-center">
            <button
              type="button"
              onClick={() => setIsBackgroundSheetOpen(false)}
              className="pointer-events-auto fixed inset-0 cursor-default bg-black/30 backdrop-blur-[2px]"
              aria-label={t('Yopish')}
            />
            <div
              className="pointer-events-auto relative z-10 flex max-h-[78vh] w-full max-w-[430px] flex-col rounded-t-[32px] border-t border-[#E2E8F0] bg-white p-5 pb-8 shadow-[0_-12px_40px_rgba(0,0,0,0.2)]"
              style={{ animation: 'gift-sheet-up 0.28s cubic-bezier(0.22,1,0.36,1) both' }}
            >
              <div className="relative mb-4 flex items-center">
                <div className="mx-auto h-1 w-10 rounded-full bg-[#CBD5E1]" />
                <button
                  type="button"
                  onClick={() => setIsBackgroundSheetOpen(false)}
                  className="absolute right-0 flex h-8 w-8 items-center justify-center rounded-full bg-[#F1F5F9] text-[#64748B]"
                  aria-label={t('Yopish')}
                >
                  <X className="h-4 w-4" />
                </button>
              </div>
              <h2 className="mb-3 text-lg font-black text-[#0F172A]">{t('Orqa fonni o‘zgartirish')}</h2>
              {(backgroundError || profileBackgroundState.error) && (
                <p className="mb-3 text-xs text-red-600" role="alert">
                  {backgroundError || profileBackgroundState.error}
                </p>
              )}
              <div className="max-h-[52vh] space-y-4 overflow-y-auto pr-1">
                <section>
                  <h3 className="mb-2 text-[10px] font-bold uppercase tracking-wider text-[#64748B]">
                    {t('Bepul fonlar')}
                  </h3>
                  <div className="grid grid-cols-2 gap-3">
                    {freeEditBackgrounds.map((background) => (
                      <button
                        type="button"
                        key={background.id}
                        onClick={() => setPendingBackgroundId(background.id)}
                        aria-pressed={activeBackgroundId === background.id}
                        aria-label={t('Profil foni {id}', { id: background.id })}
                        className={`overflow-hidden rounded-2xl border-2 transition active:scale-[0.98] ${
                          activeBackgroundId === background.id
                            ? 'border-[#E8B84B] shadow-sm'
                            : 'border-[#E2E8F0]'
                        }`}
                      >
                        <img
                          src={background.src}
                          alt=""
                          className="aspect-[4/3] w-full object-cover"
                          loading="lazy"
                        />
                      </button>
                    ))}
                  </div>
                </section>
                {purchasedEditBackgrounds.length > 0 && (
                  <section>
                    <h3 className="mb-2 text-[10px] font-bold uppercase tracking-wider text-[#64748B]">
                      {t('Sotib olingan bannerlar')}
                    </h3>
                    <div className="grid grid-cols-2 gap-3">
                      {purchasedEditBackgrounds.map((background) => (
                        <button
                          type="button"
                          key={background.id}
                          onClick={() => setPendingBackgroundId(background.id)}
                          aria-pressed={activeBackgroundId === background.id}
                          aria-label={t('Profil foni {id}', { id: background.id })}
                          className={`overflow-hidden rounded-2xl border-2 transition active:scale-[0.98] ${
                            activeBackgroundId === background.id
                              ? 'border-[#E8B84B] shadow-sm'
                              : 'border-[#E2E8F0]'
                          }`}
                        >
                          <img
                            src={background.src}
                            alt=""
                            className="aspect-[4/3] w-full object-cover"
                            loading="lazy"
                          />
                        </button>
                      ))}
                    </div>
                  </section>
                )}
              </div>
              <button
                type="button"
                onClick={() => { void handleApplyBackground(); }}
                disabled={profileBackgroundState.loading || activeBackgroundId === undefined || isApplyingBackground}
                className="mt-4 w-full rounded-2xl bg-[#E8B84B] py-3.5 text-sm font-bold text-[#0C0F18] shadow-lg shadow-[#E8B84B]/20 transition active:scale-[0.98] disabled:cursor-not-allowed disabled:opacity-50"
              >
                {isApplyingBackground ? t('Saqlanmoqda...') : t('Qo‘llash')}
              </button>
            </div>
          </div>,
          document.body
        )}
      </div>
    );
  }

  /* ═══════════════════════════════════════════════════════════════
     4. DONAT SAHIFASI
  ═══════════════════════════════════════════════════════════════ */
  if (currentPage === 'donate') {
    return (
      <div className="w-full max-w-md mx-auto min-h-screen bg-white text-[#1E293B] px-4 sm:px-5 pt-10 sm:pt-12 pb-24 sm:pb-28 flex flex-col page-transition">
        {renderToast()}
        {renderLangModal()}

        {/* Tepa Header */}
        <div className="flex items-center gap-3 mb-4 sm:mb-5">
          <button
            type="button"
            onClick={() => setCurrentPage('settings_menu')}
            className="w-9 h-9 sm:w-10 sm:h-10 rounded-xl bg-[#F8FAFC] border border-[#E2E8F0] flex items-center justify-center text-[#1E293B] active:scale-95 transition cursor-pointer shrink-0 shadow-sm"
          >
            <ArrowLeft className="w-4 h-4 sm:w-5 sm:h-5" />
          </button>
          <h1 className="text-lg sm:text-xl font-bold text-[#0F172A]">{t('Donat')}</h1>
        </div>

        {/* Banner */}
        <div
          className="rounded-2xl sm:rounded-3xl p-4 sm:p-5 mb-4 sm:mb-5 relative overflow-hidden shadow-md"
          style={{ background: 'linear-gradient(135deg, #FF3366 0%, #FF6B35 100%)' }}
        >
          <div className="w-10 h-10 sm:w-12 sm:h-12 rounded-xl sm:rounded-2xl bg-white/20 backdrop-blur-md flex items-center justify-center mb-2 sm:mb-3">
            <Heart className="w-5 h-5 sm:w-6 sm:h-6 text-white fill-white" />
          </div>
          <h2 className="text-base sm:text-lg font-bold text-white leading-tight">{t("Qo'llab-quvvatlash")}</h2>
          <p className="text-[10px] sm:text-xs text-white/90 mt-1 sm:mt-1.5 leading-relaxed">
            {t('“Tarixiy” loyihasini qo‘llab-quvvatlang va ko‘proq foydali darslar, viktorinalar va manbalar yaratishimizga yordam bering.')}
          </p>
        </div>

        {/* Form elementlari */}
        <div className="space-y-3 sm:space-y-4">
          <div>
            <label className="text-[10px] sm:text-xs text-[#64748B] block mb-1 font-medium">{t('To‘liq ism')}</label>
            <input
              type="text"
              value={donateName}
              onChange={(e) => setDonateName(e.target.value)}
              placeholder={t('Ismingizni kiriting')}
              className="w-full px-3 sm:px-4 py-2.5 sm:py-3 bg-[#F8FAFC] border border-[#E2E8F0] rounded-xl text-xs sm:text-sm text-[#0F172A] placeholder-[#94A3B8] outline-none"
            />
          </div>

          <div>
            <label className="text-[10px] sm:text-xs text-[#64748B] block mb-1 font-medium">{t('Hissa turi')}</label>
            <input
              type="text"
              defaultValue={t('Tarixiy ta’lim')}
              readOnly
              className="w-full px-3 sm:px-4 py-2.5 sm:py-3 bg-[#F8FAFC] border border-[#E2E8F0] rounded-xl text-xs sm:text-sm text-[#0F172A] outline-none"
            />
          </div>

          <div>
            <label className="text-[10px] sm:text-xs text-[#64748B] block mb-1 font-medium">{t('Miqdor')}</label>
            <div className="relative">
              <input
                type="number"
                value={donateAmount}
                onChange={(e) => setDonateAmount(e.target.value)}
                className="w-full px-3 sm:px-4 py-2.5 sm:py-3 bg-[#F8FAFC] border border-[#E2E8F0] rounded-xl text-xs sm:text-sm text-[#0F172A] font-bold outline-none pr-14"
              />
              <span className="absolute right-3 sm:right-4 top-1/2 -translate-y-1/2 text-[10px] sm:text-xs font-bold text-[#64748B]">
                UZS
              </span>
            </div>
          </div>

          {/* Tezkor miqdorlar grid */}
          <div className="grid grid-cols-2 gap-2 sm:gap-2.5 pt-1">
            {[
              { val: '10000', label: '10 000 UZS', emoji: '😄' },
              { val: '20000', label: '20 000 UZS', emoji: '😊' },
              { val: '30000', label: '30 000 UZS', emoji: '🤗' },
              { val: '40000', label: '40 000 UZS', emoji: '😍' },
              { val: '50000', label: '50 000 UZS', emoji: '🤩' },
              { val: '100000', label: '100 000 UZS', emoji: '🤑' },
            ].map((item) => (
              <button
                key={item.val}
                type="button"
                onClick={() => setDonateAmount(item.val)}
                className={`py-2.5 sm:py-3 px-2 sm:px-3 rounded-xl sm:rounded-2xl border text-[10px] sm:text-xs font-bold flex items-center justify-center gap-1 sm:gap-1.5 transition cursor-pointer ${donateAmount === item.val
                    ? 'bg-[#FEF3C7] border-[#E8B84B] text-[#B4821A]'
                    : 'bg-[#F8FAFC] border-[#E2E8F0] text-[#1E293B] hover:border-[#CBD5E1]'
                  }`}
              >
                <span>{item.emoji}</span>
                <span>{item.label}</span>
              </button>
            ))}
          </div>

          {/* To'lov turi */}
          <div className="pt-1 sm:pt-2">
            <label className="text-[10px] sm:text-xs text-[#64748B] block mb-1.5 sm:mb-2 font-medium">{t('To‘lov turi')}</label>
            <div className="grid grid-cols-2 gap-2 sm:gap-3">
              <button
                type="button"
                onClick={() => {
                  setDonatePayment('payme');
                  showToast("Hozirda ta'mirlash ishlari olib borilmoqda");
                }}
                className={`py-3 sm:py-3.5 px-3 sm:px-4 rounded-xl sm:rounded-2xl border flex items-center justify-center gap-1.5 sm:gap-2 transition cursor-pointer font-bold text-xs sm:text-sm ${donatePayment === 'payme'
                    ? 'bg-[#E0F2FE] border-[#0284C7] text-[#0284C7]'
                    : 'bg-[#F8FAFC] border-[#E2E8F0] text-[#1E293B]'
                  }`}
              >
                <span>Pay</span><span className="text-[#0284C7]">me</span>
              </button>
              <button
                type="button"
                onClick={() => {
                  setDonatePayment('click');
                  showToast("Hozirda ta'mirlash ishlari olib borilmoqda");
                }}
                className={`py-3 sm:py-3.5 px-3 sm:px-4 rounded-xl sm:rounded-2xl border flex items-center justify-center gap-1.5 sm:gap-2 transition cursor-pointer font-bold text-xs sm:text-sm ${donatePayment === 'click'
                    ? 'bg-[#E0F2FE] border-[#0284C7] text-[#0284C7]'
                    : 'bg-[#F8FAFC] border-[#E2E8F0] text-[#1E293B]'
                  }`}
              >
                <span>💠 CLICK</span>
              </button>
            </div>
          </div>

          {/* Qo'llab-quvvatlash button */}
          <button
            type="button"
            onClick={() => showToast("Hozirda ta'mirlash ishlari olib borilmoqda")}
            className="w-full py-3.5 sm:py-4 mt-1 sm:mt-2 rounded-2xl bg-[#E8B84B] hover:bg-[#D4A437] text-[#0C0F18] font-bold text-sm sm:text-base shadow-lg shadow-[#E8B84B]/20 active:scale-[0.98] transition cursor-pointer"
          >
            {t("Qo'llab-quvvatlash")}
          </button>
        </div>
      </div>
    );
  }

  /* ═══════════════════════════════════════════════════════════════
     5. PREMIUM SOVG'ALAR SAHIFASI
  ═══════════════════════════════════════════════════════════════ */
  if (currentPage === 'gifts') {
    return (
      <div className="w-full max-w-md mx-auto min-h-screen bg-white text-[#1E293B] px-4 sm:px-5 pt-10 sm:pt-12 pb-24 sm:pb-28 flex flex-col page-transition">
        {renderToast()}
        {renderLangModal()}

        <div className="flex items-center gap-3 mb-6">
          <button
            type="button"
            onClick={() => navigateTo('settings_menu')}
            className="w-9 h-9 sm:w-10 sm:h-10 rounded-xl bg-[#F8FAFC] border border-[#E2E8F0] flex items-center justify-center text-[#1E293B] active:scale-95 transition cursor-pointer shrink-0 shadow-sm"
          >
            <ArrowLeft className="w-4 h-4 sm:w-5 sm:h-5" />
          </button>
          <h1 className="text-lg sm:text-xl font-bold text-[#0F172A]">{t('Premium sovg‘alar')}</h1>
        </div>

        <div className="flex-1 flex flex-col items-center justify-center text-center px-4">
          <div className="w-16 h-16 sm:w-20 sm:h-20 rounded-2xl sm:rounded-3xl bg-[#FFFBEB] border border-[#FDE68A] flex items-center justify-center text-[#D97706] mb-4 sm:mb-5 shadow-sm">
            <Gift className="w-8 h-8 sm:w-10 sm:h-10" />
          </div>
          <h2 className="text-xl sm:text-2xl font-black text-[#0F172A] tracking-wide mb-1.5 sm:mb-2">{t('Bo‘m-bo‘sh')}</h2>
          <p className="text-[11px] sm:text-xs text-[#64748B] max-w-xs leading-relaxed mb-6 sm:mb-8">
            {t('Tezroq sovg‘a berib yaqinlaringizni xursand qiling')}
          </p>

          <button
            type="button"
            onClick={() => navigateTo('send_gift')}
            className="w-full max-w-xs py-3.5 sm:py-4 rounded-2xl bg-[#E8B84B] hover:bg-[#D4A437] text-[#0C0F18] font-bold text-sm sm:text-base shadow-lg shadow-[#E8B84B]/20 active:scale-[0.98] transition cursor-pointer"
          >
            {t('Sovg‘a qilish')}
          </button>
        </div>
      </div>
    );
  }

  /* ═══════════════════════════════════════════════════════════════
     6. SOVG'A YUBORISH SAHIFASI
  ═══════════════════════════════════════════════════════════════ */
  if (currentPage === 'send_gift') {
    return (
      <div className="w-full max-w-md mx-auto min-h-screen bg-white text-[#1E293B] px-4 sm:px-5 pt-10 sm:pt-12 pb-24 sm:pb-28 flex flex-col page-transition">
        {renderToast()}
        {renderLangModal()}

        {/* Tepa Header */}
        <div className="flex items-center gap-3 mb-3 sm:mb-4">
          <button
            type="button"
            onClick={() => navigateTo('gifts')}
            className="w-9 h-9 sm:w-10 sm:h-10 rounded-xl bg-[#F8FAFC] border border-[#E2E8F0] flex items-center justify-center text-[#1E293B] active:scale-95 transition cursor-pointer shrink-0 shadow-sm"
          >
            <ArrowLeft className="w-4 h-4 sm:w-5 sm:h-5" />
          </button>
          <h1 className="text-lg sm:text-xl font-bold text-[#0F172A]">{t('“Premium” sovg‘a')}</h1>
        </div>

        {/* Info banner */}
        <div className="p-3 sm:p-3.5 bg-[#FFFBEB] border border-[#FDE68A] rounded-xl sm:rounded-2xl flex items-center justify-between mb-4 sm:mb-5">
          <div className="flex items-center gap-2 sm:gap-2.5">
            <Info className="w-3.5 h-3.5 sm:w-4 sm:h-4 text-[#D97706] shrink-0" />
            <span className="text-[10px] sm:text-xs font-semibold text-[#B45309]">{t('Bu qanday ishlaydi?')}</span>
          </div>
          <ChevronRight className="w-3.5 h-3.5 sm:w-4 sm:h-4 text-[#D97706]" />
        </div>

        <div className="space-y-3 sm:space-y-4">
          <div>
            <label className="text-[10px] sm:text-xs text-[#64748B] block mb-1 font-medium">{t('Sovg‘a yuboruvchi')}</label>
            <input
              type="text"
              value={giftSender}
              onChange={(e) => setGiftSender(e.target.value)}
              placeholder={t('Ismingiz...')}
              className="w-full px-3 sm:px-4 py-2.5 sm:py-3 bg-[#F8FAFC] border border-[#E2E8F0] rounded-xl text-xs sm:text-sm text-[#0F172A] outline-none"
            />
          </div>

          <div>
            <label className="text-[10px] sm:text-xs text-[#64748B] block mb-1 font-medium">{t('Sovg‘a qabul qilib oluvchi')}</label>
            <input
              type="text"
              value={giftReceiver}
              onChange={(e) => setGiftReceiver(e.target.value)}
              placeholder={t('Qabul qiluvchi...')}
              className="w-full px-3 sm:px-4 py-2.5 sm:py-3 bg-[#F8FAFC] border border-[#E2E8F0] rounded-xl text-xs sm:text-sm text-[#0F172A] outline-none"
            />
          </div>

          {/* Sovg'ani tanlang */}
          <div className="pt-1">
            <label className="text-[10px] sm:text-xs text-[#64748B] block mb-1.5 sm:mb-2 font-medium">{t('Sovg‘ani tanlang')}</label>
            <div className="grid grid-cols-2 gap-2 sm:gap-3">
              {/* Oylik */}
              <button
                type="button"
                onClick={() => setGiftType('month')}
                className={`p-3 sm:p-4 rounded-xl sm:rounded-2xl border text-center transition cursor-pointer flex flex-col items-center justify-center ${giftType === 'month'
                    ? 'bg-[#ECFDF5] border-[#10B981] shadow-sm'
                    : 'bg-[#F8FAFC] border-[#E2E8F0]'
                  }`}
              >
                <div className="w-11 h-11 sm:w-14 sm:h-14 rounded-xl sm:rounded-2xl bg-[#D1FAE5] flex items-center justify-center mb-2 sm:mb-3">
                  <Gift className="w-6 h-6 sm:w-8 sm:h-8 text-[#059669]" />
                </div>
                <span className="text-[10px] sm:text-xs font-bold text-[#0F172A] block">{t('Oylik premium')}</span>
                <span className="text-[10px] sm:text-xs font-black text-[#EA580C] mt-0.5 sm:mt-1 block">33 000 UZS</span>
              </button>

              {/* Yillik */}
              <button
                type="button"
                onClick={() => setGiftType('year')}
                className={`p-3 sm:p-4 rounded-xl sm:rounded-2xl border text-center transition cursor-pointer flex flex-col items-center justify-center ${giftType === 'year'
                    ? 'bg-[#FEF2F2] border-[#EF4444] shadow-sm'
                    : 'bg-[#F8FAFC] border-[#E2E8F0]'
                  }`}
              >
                <div className="w-11 h-11 sm:w-14 sm:h-14 rounded-xl sm:rounded-2xl bg-[#FEE2E2] flex items-center justify-center mb-2 sm:mb-3">
                  <Gift className="w-6 h-6 sm:w-8 sm:h-8 text-[#DC2626]" />
                </div>
                <span className="text-[10px] sm:text-xs font-bold text-[#0F172A] block">{t('Yillik premium')}</span>
                <span className="text-[10px] sm:text-xs font-black text-[#EA580C] mt-0.5 sm:mt-1 block">155 000 UZS</span>
              </button>
            </div>
          </div>

          {/* To'lov turi */}
          <div className="pt-1 sm:pt-2">
            <label className="text-[10px] sm:text-xs text-[#64748B] block mb-1.5 sm:mb-2 font-medium">{t('To‘lov turini tanlang')}</label>
            <div className="grid grid-cols-2 gap-2 sm:gap-3">
              <button
                type="button"
                onClick={() => {
                  setGiftPayment('payme');
                  showToast("Hozirda ta'mirlash ishlari olib borilmoqda");
                }}
                className={`py-3 sm:py-3.5 px-3 sm:px-4 rounded-xl sm:rounded-2xl border flex items-center justify-center gap-1.5 sm:gap-2 transition cursor-pointer font-bold text-xs sm:text-sm ${giftPayment === 'payme'
                    ? 'bg-[#E0F2FE] border-[#0284C7] text-[#0284C7]'
                    : 'bg-[#F8FAFC] border-[#E2E8F0] text-[#1E293B]'
                  }`}
              >
                <span>Pay</span><span className="text-[#0284C7]">me</span>
              </button>
              <button
                type="button"
                onClick={() => {
                  setGiftPayment('click');
                  showToast("Hozirda ta'mirlash ishlari olib borilmoqda");
                }}
                className={`py-3 sm:py-3.5 px-3 sm:px-4 rounded-xl sm:rounded-2xl border flex items-center justify-center gap-1.5 sm:gap-2 transition cursor-pointer font-bold text-xs sm:text-sm ${giftPayment === 'click'
                    ? 'bg-[#E0F2FE] border-[#0284C7] text-[#0284C7]'
                    : 'bg-[#F8FAFC] border-[#E2E8F0] text-[#1E293B]'
                  }`}
              >
                <span>💠 CLICK</span>
              </button>
            </div>
          </div>

          {/* Sovg'a qilish button */}
          <button
            type="button"
            onClick={() => showToast("Hozirda ta'mirlash ishlari olib borilmoqda")}
            className="w-full py-3.5 sm:py-4 mt-2 sm:mt-3 rounded-2xl bg-[#E8B84B] hover:bg-[#D4A437] text-[#0C0F18] font-bold text-sm sm:text-base shadow-lg shadow-[#E8B84B]/20 active:scale-[0.98] transition cursor-pointer"
          >
            {t('Sovg‘a qilish!')}
          </button>
        </div>
      </div>
    );
  }

  /* ═══════════════════════════════════════════════════════════════
     7. PROFIL TEPASIDAGI SOZLAMALAR (MENYU) SAHIFASI
  ═══════════════════════════════════════════════════════════════ */
  if (currentPage === 'settings_menu') {
    return (
      <div className="w-full max-w-md mx-auto min-h-screen bg-white text-[#1E293B] px-4 sm:px-5 pt-10 sm:pt-12 pb-24 sm:pb-28 flex flex-col page-transition">
        {renderToast()}
        {renderLangModal()}

        {/* Tepa navigatsiya */}
        <div className="flex items-center gap-3 mb-5 sm:mb-6">
          <button
            type="button"
            onClick={() => navigateTo('main')}
            className="w-9 h-9 sm:w-10 sm:h-10 rounded-xl bg-[#F8FAFC] border border-[#E2E8F0] flex items-center justify-center text-[#1E293B] active:scale-95 transition cursor-pointer shrink-0 shadow-sm"
          >
            <ArrowLeft className="w-4 h-4 sm:w-5 sm:h-5" />
          </button>
          <h1 className="text-lg sm:text-xl font-bold text-[#0F172A]">{t('Sozlamalar va hisob')}</h1>
        </div>

        <div className="space-y-3 sm:space-y-4">

          {/* 1. Shaxsiy hisob guruhi */}
          <div className="bg-[#F8FAFC] border border-[#E2E8F0] rounded-2xl overflow-hidden shadow-sm">
            <div className="px-3 sm:px-4 pt-2.5 sm:pt-3 pb-1 text-[10px] sm:text-[11px] font-bold text-[#64748B] uppercase tracking-wider">
              {t('Shaxsiy hisob')}
            </div>

            {/* Shaxsiy ma'lumotlar -> Edit profile ga o'tadi */}
            <button
              type="button"
              onClick={() => navigateTo('edit_profile', 'settings_menu')}
              className="w-full px-3 sm:px-4 py-3 sm:py-3.5 flex items-center justify-between hover:bg-[#F1F5F9] active:bg-[#E2E8F0] transition border-b border-[#E2E8F0]/80 text-left cursor-pointer"
            >
              <div className="flex items-center gap-2.5 sm:gap-3">
                <div className="w-7 h-7 sm:w-8 sm:h-8 rounded-full bg-[#D1FAE5] flex items-center justify-center text-[#059669] shrink-0">
                  <User className="w-3.5 h-3.5 sm:w-4 sm:h-4" />
                </div>
                <span className="text-xs sm:text-sm font-medium text-[#0F172A]">{t("Shaxsiy ma'lumotlar")}</span>
              </div>
              <ChevronRight className="w-3.5 h-3.5 sm:w-4 sm:h-4 text-[#94A3B8] shrink-0" />
            </button>

            {/* Donat */}
            <button
              type="button"
              onClick={() => navigateTo('donate')}
              className="w-full px-3 sm:px-4 py-3 sm:py-3.5 flex items-center justify-between hover:bg-[#F1F5F9] active:bg-[#E2E8F0] transition border-b border-[#E2E8F0]/80 text-left cursor-pointer"
            >
              <div className="flex items-center gap-2.5 sm:gap-3">
                <div className="w-7 h-7 sm:w-8 sm:h-8 rounded-full bg-[#FEE2E2] flex items-center justify-center text-[#DC2626] shrink-0">
                  <Heart className="w-3.5 h-3.5 sm:w-4 sm:h-4 fill-current" />
                </div>
                <span className="text-xs sm:text-sm font-medium text-[#0F172A]">{t('Donat')}</span>
              </div>
              <ChevronRight className="w-3.5 h-3.5 sm:w-4 sm:h-4 text-[#94A3B8] shrink-0" />
            </button>

            {/* Medallar / Bonuslarim */}
            <button
              type="button"
              onClick={() => openEmptyPage('Medallar va bonuslar')}
              className="w-full px-3 sm:px-4 py-3 sm:py-3.5 flex items-center justify-between hover:bg-[#F1F5F9] active:bg-[#E2E8F0] transition border-b border-[#E2E8F0]/80 text-left cursor-pointer"
            >
              <div className="flex items-center gap-2.5 sm:gap-3">
                <div className="w-7 h-7 sm:w-8 sm:h-8 rounded-full bg-[#CFFAFE] flex items-center justify-center text-[#0891B2] shrink-0">
                  <Award className="w-3.5 h-3.5 sm:w-4 sm:h-4" />
                </div>
                <span className="text-xs sm:text-sm font-medium text-[#0F172A]">{t('Bonuslarim / Medallar')}</span>
              </div>
              <ChevronRight className="w-3.5 h-3.5 sm:w-4 sm:h-4 text-[#94A3B8] shrink-0" />
            </button>

            {/* Premium sovg'alar */}
            <button
              type="button"
              onClick={() => navigateTo('gifts')}
              className="w-full px-3 sm:px-4 py-3 sm:py-3.5 flex items-center justify-between hover:bg-[#F1F5F9] active:bg-[#E2E8F0] transition border-b border-[#E2E8F0]/80 text-left cursor-pointer"
            >
              <div className="flex items-center gap-2.5 sm:gap-3">
                <div className="w-7 h-7 sm:w-8 sm:h-8 rounded-full bg-[#EDE9FE] flex items-center justify-center text-[#7C3AED] shrink-0">
                  <Gift className="w-3.5 h-3.5 sm:w-4 sm:h-4" />
                </div>
                <span className="text-xs sm:text-sm font-medium text-[#0F172A]">{t('Premium sovg‘alar')}</span>
              </div>
              <ChevronRight className="w-3.5 h-3.5 sm:w-4 sm:h-4 text-[#94A3B8] shrink-0" />
            </button>


          </div>

          {/* 2. Obuna guruhi */}
          <div className="bg-[#F8FAFC] border border-[#E2E8F0] rounded-2xl overflow-hidden shadow-sm">
            <div className="px-3 sm:px-4 pt-2.5 sm:pt-3 pb-1 text-[10px] sm:text-[11px] font-bold text-[#64748B] uppercase tracking-wider">
              {t('Obuna')}
            </div>

            <button
              type="button"
              onClick={() => navigateTo('premium')}
              className="w-full px-3 sm:px-4 py-3 sm:py-3.5 flex items-center justify-between hover:bg-[#F1F5F9] active:bg-[#E2E8F0] transition text-left cursor-pointer"
            >
              <div className="flex items-center gap-2.5 sm:gap-3">
                <div className="w-7 h-7 sm:w-8 sm:h-8 rounded-full bg-[#FFEDD5] flex items-center justify-center text-[#EA580C] shrink-0">
                  <Crown className="w-3.5 h-3.5 sm:w-4 sm:h-4" />
                </div>
                <span className="text-xs sm:text-sm font-medium text-[#0F172A]">{t('Premium')}</span>
              </div>
              <ChevronRight className="w-3.5 h-3.5 sm:w-4 sm:h-4 text-[#94A3B8] shrink-0" />
            </button>
          </div>

          {/* 3. Sozlamalar guruhi */}
          <div className="bg-[#F8FAFC] border border-[#E2E8F0] rounded-2xl overflow-hidden shadow-sm">
            <div className="px-3 sm:px-4 pt-2.5 sm:pt-3 pb-1 text-[10px] sm:text-[11px] font-bold text-[#64748B] uppercase tracking-wider">
              {t('Sozlamalar')}
            </div>

            {/* Displey sozlamalari */}
            <button
              type="button"
              onClick={() => navigateTo('display_settings')}
              className="w-full px-3 sm:px-4 py-3 sm:py-3.5 flex items-center justify-between hover:bg-[#F1F5F9] active:bg-[#E2E8F0] transition border-b border-[#E2E8F0]/80 text-left cursor-pointer"
            >
              <div className="flex items-center gap-2.5 sm:gap-3">
                <div className="w-7 h-7 sm:w-8 sm:h-8 rounded-full bg-[#D1FAE5] flex items-center justify-center text-[#059669] shrink-0">
                  <Moon className="w-3.5 h-3.5 sm:w-4 sm:h-4" />
                </div>
                <span className="text-xs sm:text-sm font-medium text-[#0F172A]">{t('Displey sozlamalari')}</span>
              </div>
              <ChevronRight className="w-3.5 h-3.5 sm:w-4 sm:h-4 text-[#94A3B8] shrink-0" />
            </button>

            {/* Ilova tili — MODAL ochadi */}
            <button
              type="button"
              onClick={() => setIsLangModalOpen(true)}
              className="w-full px-3 sm:px-4 py-3 sm:py-3.5 flex items-center justify-between hover:bg-[#F1F5F9] active:bg-[#E2E8F0] transition border-b border-[#E2E8F0]/80 text-left cursor-pointer"
            >
              <div className="flex items-center gap-2.5 sm:gap-3">
                <div className="w-7 h-7 sm:w-8 sm:h-8 rounded-full bg-[#FFF7ED] flex items-center justify-center text-[#EA580C] shrink-0">
                  <Globe className="w-3.5 h-3.5 sm:w-4 sm:h-4" />
                </div>
                <span className="text-xs sm:text-sm font-medium text-[#0F172A]">{t('Ilova tili')}</span>
              </div>
              <div className="flex items-center gap-1.5 sm:gap-2 shrink-0">
                <span className="text-[10px] sm:text-xs font-semibold text-[#64748B]">{t(language === 'uz' ? "O'zbekcha" : language === 'en' ? 'English' : 'Русский')}</span>
                <ChevronRight className="w-3.5 h-3.5 sm:w-4 sm:h-4 text-[#94A3B8]" />
              </div>
            </button>

            {/* Bildirishnoma (Noma / Notifications) */}
            <div className="w-full px-3 sm:px-4 py-2.5 sm:py-3 flex items-center justify-between border-b border-[#E2E8F0]/80">
              <div className="flex items-center gap-2.5 sm:gap-3">
                <div className="w-7 h-7 sm:w-8 sm:h-8 rounded-full bg-[#E0F2FE] flex items-center justify-center text-[#0284C7] shrink-0">
                  <Bell className="w-3.5 h-3.5 sm:w-4 sm:h-4" />
                </div>
                <span className="text-xs sm:text-sm font-medium text-[#0F172A]">{t('Bildirishnoma')}</span>
              </div>

              {/* Uiverse.io Switcher */}
              <label className="switch">
                <input
                  type="checkbox"
                  checked={notificationsEnabled}
                  onChange={(e) => setNotificationsEnabled(e.target.checked)}
                />
                <div className="slider">
                  <div className="circle">
                    <svg
                      className="cross"
                      xmlSpace="preserve"
                      style={{ enableBackground: 'new 0 0 512 512' }}
                      viewBox="0 0 365.696 365.696"
                      height="6"
                      width="6"
                      version="1.1"
                      xmlns="http://www.w3.org/2000/svg"
                    >
                      <g>
                        <path
                          fill="currentColor"
                          d="M243.188 182.86 356.32 69.726c12.5-12.5 12.5-32.766 0-45.247L341.238 9.398c-12.504-12.503-32.77-12.503-45.25 0L182.86 122.528 69.727 9.374c-12.5-12.5-32.766-12.5-45.247 0L9.375 24.457c-12.5 12.504-12.5 32.77 0 45.25l113.152 113.152L9.398 295.99c-12.503 12.503-12.503 32.769 0 45.25L24.48 356.32c12.5 12.5 32.766 12.5 45.247 0l113.132-113.132L295.99 356.32c12.503 12.5 32.769 12.5 45.25 0l15.081-15.082c12.5-12.504 12.5-32.77 0-45.25zm0 0"
                        />
                      </g>
                    </svg>
                    <svg
                      className="checkmark"
                      xmlSpace="preserve"
                      style={{ enableBackground: 'new 0 0 512 512' }}
                      viewBox="0 0 24 24"
                      height="10"
                      width="10"
                      version="1.1"
                      xmlns="http://www.w3.org/2000/svg"
                    >
                      <g>
                        <path
                          fill="currentColor"
                          d="M9.707 19.121a.997.997 0 0 1-1.414 0l-5.646-5.647a1.5 1.5 0 0 1 0-2.121l.707-.707a1.5 1.5 0 0 1 2.121 0L9 14.171l9.525-9.525a1.5 1.5 0 0 1 2.121 0l.707.707a1.5 1.5 0 0 1 0 2.121z"
                        />
                      </g>
                    </svg>
                  </div>
                </div>
              </label>
            </div>

            {/* Ilova haqida */}
            <button
              type="button"
              onClick={() => openEmptyPage('Ilova haqida')}
              className="w-full px-3 sm:px-4 py-3 sm:py-3.5 flex items-center justify-between hover:bg-[#F1F5F9] active:bg-[#E2E8F0] transition border-b border-[#E2E8F0]/80 text-left cursor-pointer"
            >
              <div className="flex items-center gap-2.5 sm:gap-3">
                <div className="w-7 h-7 sm:w-8 sm:h-8 rounded-full bg-[#F1F5F9] flex items-center justify-center text-[#64748B] shrink-0">
                  <Info className="w-3.5 h-3.5 sm:w-4 sm:h-4" />
                </div>
                <span className="text-xs sm:text-sm font-medium text-[#0F172A]">{t('Ilova haqida')}</span>
              </div>
              <ChevronRight className="w-3.5 h-3.5 sm:w-4 sm:h-4 text-[#94A3B8] shrink-0" />
            </button>

            {/* Tariflar */}
            <button
              type="button"
              onClick={() => openEmptyPage('Tariflar')}
              className="w-full px-3 sm:px-4 py-3 sm:py-3.5 flex items-center justify-between hover:bg-[#F1F5F9] active:bg-[#E2E8F0] transition border-b border-[#E2E8F0]/80 text-left cursor-pointer"
            >
              <div className="flex items-center gap-2.5 sm:gap-3">
                <div className="w-7 h-7 sm:w-8 sm:h-8 rounded-full bg-[#FEF3C7] flex items-center justify-center text-[#D97706] shrink-0">
                  <CreditCard className="w-3.5 h-3.5 sm:w-4 sm:h-4" />
                </div>
                <span className="text-xs sm:text-sm font-medium text-[#0F172A]">{t('Tariflar')}</span>
              </div>
              <ChevronRight className="w-3.5 h-3.5 sm:w-4 sm:h-4 text-[#94A3B8] shrink-0" />
            </button>

            {/* Biz bilan bog'lanish */}
            <button
              type="button"
              onClick={() => openEmptyPage("Biz bilan bog'lanish")}
              className="w-full px-3 sm:px-4 py-3 sm:py-3.5 flex items-center justify-between hover:bg-[#F1F5F9] active:bg-[#E2E8F0] transition text-left cursor-pointer"
            >
              <div className="flex items-center gap-2.5 sm:gap-3">
                <div className="w-7 h-7 sm:w-8 sm:h-8 rounded-full bg-[#E0F2FE] flex items-center justify-center text-[#0284C7] shrink-0">
                  <Mail className="w-3.5 h-3.5 sm:w-4 sm:h-4" />
                </div>
                <span className="text-xs sm:text-sm font-medium text-[#0F172A]">{t("Biz bilan bog'lanish")}</span>
              </div>
              <ChevronRight className="w-3.5 h-3.5 sm:w-4 sm:h-4 text-[#94A3B8] shrink-0" />
            </button>
          </div>

          {/* Chiqish (Logout) animatsiyali tugmasi */}
          <div className="pt-3 sm:pt-4 pb-2 flex justify-center">
            <button
              type="button"
              onClick={async () => {
                setLogoutError('');
                try {
                  await onLogout?.();
                } catch (error) {
                  setLogoutError(error?.message || 'Hisobdan chiqib bo‘lmadi. Qayta urinib ko‘ring.');
                }
              }}
              className="group flex items-center justify-start w-11 h-11 bg-red-600 rounded-full cursor-pointer relative overflow-hidden transition-all duration-200 shadow-lg hover:w-32 hover:rounded-lg active:translate-x-1 active:translate-y-1"
            >
              <div
                className="flex items-center justify-center w-full transition-all duration-300 group-hover:justify-start group-hover:px-3"
              >
                <svg className="w-4 h-4 shrink-0" viewBox="0 0 512 512" fill="white">
                  <path
                    d="M377.9 105.9L500.7 228.7c7.2 7.2 11.3 17.1 11.3 27.3s-4.1 20.1-11.3 27.3L377.9 406.1c-6.4 6.4-15 9.9-24 9.9c-18.7 0-33.9-15.2-33.9-33.9l0-62.1-128 0c-17.7 0-32-14.3-32-32l0-64c0-17.7 14.3-32 32-32l128 0 0-62.1c0-18.7 15.2-33.9 33.9-33.9c9 0 17.6 3.6 24 9.9zM160 96L96 96c-17.7 0-32 14.3-32 32l0 256c0 17.7 14.3 32 32 32l64 0c17.7 0 32 14.3 32 32s-14.3 32-32 32l-64 0c-53 0-96-43-96-96L0 128C0 75 43 32 96 32l64 0c17.7 0 32 14.3 32 32s-14.3 32-32 32z"
                  />
                </svg>
              </div>
              <div
                className="absolute right-5 transform translate-x-full opacity-0 text-white text-base font-semibold transition-all duration-300 group-hover:translate-x-0 group-hover:opacity-100 whitespace-nowrap"
              >
                {t('Chiqish')}
              </div>
            </button>
          </div>
          {logoutError && (
            <p role="alert" className="pb-2 text-center text-sm text-red-600">
              {logoutError}
            </p>
          )}

        </div>
      </div>
    );
  }

  /* ═══════════════════════════════════════════════════════════════
     8. PROFIL ASOSIY SAHIFA
  ═══════════════════════════════════════════════════════════════ */
  return (
    <div className="w-full max-w-md mx-auto min-h-screen bg-white text-[#1E293B] pb-24 sm:pb-28 relative overflow-hidden page-transition">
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
              background: 'linear-gradient(to bottom, transparent 0%, transparent 52%, rgba(255,255,255,0.82) 78%, #fff 100%)',
            }}
          />
        </>
      )}
      <div className="relative z-10">
        {renderToast()}
        {renderLangModal()}

      {/* ─── TEPADAGI HEADER ─── */}
      <div className="px-4 sm:px-5 pt-8 sm:pt-10 pb-3 sm:pb-4 flex items-center justify-between">
        <div className="w-9 sm:w-10" />
        <h1 className={`text-lg sm:text-xl font-bold tracking-wide ${selectedBackground?.textTone === 'light' ? 'text-white' : 'text-[#0F172A]'}`}>{t('Profil')}</h1>
        {/* Menyu / Sozlamalar ikonkasi */}
        <button
          type="button"
          onClick={() => navigateTo('settings_menu')}
          className="w-9 h-9 sm:w-10 sm:h-10 rounded-xl bg-[#F8FAFC] hover:bg-[#F1F5F9] border border-[#E2E8F0] flex items-center justify-center text-[#1E293B] active:scale-95 transition cursor-pointer shadow-sm"
          title={t('Menyu va sozlamalar')}
        >
          <Menu className="w-4 h-4 sm:w-5 sm:h-5" />
        </button>
      </div>

      {/* ─── AVATAR VA PROFIL TAHRIRLASH TUGMASI ─── */}
      <div className="px-4 sm:px-5 pt-2 sm:pt-3 mb-4 sm:mb-5">
        <div className="flex items-center justify-between">

          {/* Avatar */}
          <div className={`relative w-16 h-16 sm:w-20 sm:h-20 rounded-full flex items-center justify-center shadow-md shrink-0 select-none ${isPremiumActive ? '' : 'border-2 border-[#E8B84B] bg-[#FFFBEB]'}`}>
            <PremiumAvatar
              src={avatarUrl}
              alt={t('Profil rasmi')}
              fallback={profileForm.firstName ? profileForm.firstName[0] : 'T'}
              premium={isPremiumActive}
              size={80}
              className="h-full w-full"
              fallbackClassName="text-xl sm:text-2xl font-black text-[#D97706] tracking-wider uppercase"
            />
          </div>

          {/* O'ng tarafdagi tugmalar */}
          <div className="flex items-center gap-1.5 sm:gap-2">
            <button
              type="button"
              onClick={() => navigateTo('edit_profile', 'main')}
              className="px-3 sm:px-4 py-2 sm:py-2.5 rounded-xl bg-[#F8FAFC] hover:bg-[#F1F5F9] border border-[#E2E8F0] text-[10px] sm:text-xs font-bold text-[#0F172A] transition active:scale-95 cursor-pointer shadow-sm"
            >
              {t('Profil tahrirlash')}
            </button>
            <button
              type="button"
              onClick={handleShareProfile}
              disabled={!profileId}
              className="w-9 h-9 sm:w-10 sm:h-10 rounded-xl bg-[#F8FAFC] hover:bg-[#F1F5F9] border border-[#E2E8F0] flex items-center justify-center text-[#1E293B] transition active:scale-95 cursor-pointer shadow-sm disabled:cursor-not-allowed disabled:opacity-50"
              aria-label={t('Ulashish')}
            >
              <Share2 className="w-3.5 h-3.5 sm:w-4 sm:h-4" />
            </button>
          </div>
        </div>

        {/* Ism Familiya va ID */}
        <div className="mt-3 sm:mt-4">
          <div className="flex items-center gap-2">
            <h2 className={`text-xl sm:text-2xl font-black tracking-tight truncate ${selectedBackground?.textTone === 'light' ? 'text-white' : 'text-[#0F172A]'}`}>
              {profileForm.firstName}
            </h2>
            <button
              type="button"
              onClick={() => navigateTo('edit_profile', 'main')}
              className="text-[#64748B] hover:text-[#D97706] transition p-1 shrink-0"
              title={t('Ismni tahrirlash')}
            >
              <Edit2 className="w-3.5 h-3.5 sm:w-4 sm:h-4" />
            </button>
          </div>

          <p className={`text-[10px] sm:text-xs font-semibold mt-0.5 sm:mt-1 ${selectedBackground?.textTone === 'light' ? 'text-white/90' : 'text-[#0F172A]'}`}>
            ID: {profileId || (
              <span
                aria-label="ID yuklanmoqda"
                className="inline-block h-3 w-16 animate-pulse rounded bg-[#E2E8F0] align-middle"
              />
            )} &nbsp;|&nbsp; {profileForm.username ? `@${profileForm.username}` : ''}
          </p>

          {profileTrackLabel && (
            <div className="mt-2.5">
              <span className="inline-flex items-center gap-1.5 rounded-full bg-[#EEF2FF] px-3 py-1 text-xs font-bold text-[#4338CA] shadow-xs">
                <GraduationCap className="h-3.5 w-3.5 shrink-0 text-[#4338CA]" />
                <span>{profileTrackLabel}</span>
              </span>
            </div>
          )}
        </div>
      </div>

      {/* ─── PREMIUM OLISH HAQIDA REKLAMA BANNERI ─── */}
      <div className="px-4 sm:px-5 mb-4 sm:mb-5">
        <div
          className="w-full rounded-2xl sm:rounded-3xl p-4 sm:p-5 relative overflow-hidden shadow-md flex items-center justify-between"
          style={{ background: 'linear-gradient(135deg, #FF5722 0%, #FF8A00 100%)' }}
        >
          {/* Orqa fon doirasi */}
          <div className="absolute -right-6 -top-6 w-24 sm:w-28 h-24 sm:h-28 rounded-full bg-white/10 pointer-events-none" />

          <div className="relative z-10 flex items-center gap-2.5 sm:gap-3.5 min-w-0 flex-1">
            <div className="w-9 h-9 sm:w-11 sm:h-11 rounded-xl sm:rounded-2xl bg-white/20 backdrop-blur-md flex items-center justify-center shrink-0">
              <Sparkles className="w-5 h-5 sm:w-6 sm:h-6 text-white" />
            </div>
            <div className="min-w-0">
              <h3 className="text-sm sm:text-base font-extrabold text-white leading-tight">
                {t('Tarixiy Premium')}
              </h3>
              <p className="text-[10px] sm:text-[11px] text-white/90 mt-0.5 leading-snug truncate">
                {t('O‘zingiz uchun premium funksiyalarni kashf eting')}
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={() => navigateTo('premium')}
            className="relative z-10 px-3 sm:px-3.5 py-1.5 rounded-full bg-white/25 hover:bg-white/35 backdrop-blur-md text-white text-[10px] sm:text-xs font-bold transition shrink-0 cursor-pointer ml-2"
          >
            Premium &gt;
          </button>
        </div>
      </div>

      {/* ─── STATISTIKA KARTALARI ─── */}
      <div className="px-4 sm:px-5 grid grid-cols-2 gap-2 sm:gap-3 mb-4">
        {/* Umumiy mutolaa */}
        <div className="bg-[#F8FAFC] border border-[#E2E8F0] rounded-xl sm:rounded-2xl p-3 sm:p-4 flex flex-col justify-between shadow-sm">
          <span className="text-[9px] sm:text-[11px] font-semibold text-[#64748B]">{t('Umumiy mutolaa')}</span>
          <div className="flex items-center gap-1.5 sm:gap-2 mt-1.5 sm:mt-2">
            <Clock className="w-3.5 h-3.5 sm:w-4 sm:h-4 text-[#0284C7]" />
            <span className="text-base sm:text-lg font-black text-[#0F172A]">{t('2 soat')}</span>
          </div>
        </div>

        {/* Oxirgi 7 kun */}
        <div className="bg-[#F8FAFC] border border-[#E2E8F0] rounded-xl sm:rounded-2xl p-3 sm:p-4 flex flex-col justify-between shadow-sm">
          <div className="flex items-center justify-between">
            <span className="text-[9px] sm:text-[11px] font-semibold text-[#64748B]">{t('Oxirgi 7 kun')}</span>
            <ChevronRight className="w-3.5 h-3.5 sm:w-3.5 text-[#94A3B8]" />
          </div>
          <div className="flex items-center gap-1.5 sm:gap-2 mt-1.5 sm:mt-2">
            <Calendar className="w-3.5 h-3.5 sm:w-4 sm:h-4 text-[#7C3AED]" />
            <span className="text-base sm:text-lg font-black text-[#0F172A]">{t('45 daq')}</span>
          </div>
        </div>

      </div>

      <div
        aria-hidden="true"
        className="mx-4 sm:mx-5 my-5 h-px"
        style={{
          background: 'linear-gradient(to right, transparent, #E5E7EB, transparent)',
        }}
      />

      {/* ─── HADYALARIM BO‘LIMI ─── */}
      <section className="px-4 sm:px-5 mb-4">
        <div className="mb-3 flex items-center justify-between">
          <div className="flex items-center gap-2">
            <span className="flex h-7 w-7 items-center justify-center rounded-lg bg-[#FFF7E6] text-[#B45309]">
              <Gift className="w-4 h-4 text-[#B45309]" />
            </span>
            <h2 className="text-sm sm:text-base font-black text-[#0F172A]">{t('Hadyalarim')}</h2>
          </div>
          <span className="rounded-full bg-[#FFF7E6] px-2.5 py-0.5 text-[11px] font-bold text-[#B45309]">
            {(giftsState.ownedGifts || []).length} {t('ta')}
          </span>
        </div>

        {giftsState.error && (
          <p role="alert" className="mb-3 rounded-xl border border-red-200 bg-red-50 p-3 text-xs text-red-700">
            {giftsState.error}
          </p>
        )}

        {giftsState.loading ? (
          <p role="status" className="text-xs text-[#64748B]">{t('Hadyalar yuklanmoqda...')}</p>
        ) : (giftsState.ownedGifts || []).length === 0 ? (
          <div className="rounded-2xl border border-dashed border-[#FDE9BF] bg-[#FFFBF2] p-5 text-center">
            <Gift className="mx-auto mb-1.5 h-6 w-6 text-[#B45309]/70" />
            <p className="text-xs font-medium text-[#64748B]">{t('Hozircha hadyalar yo‘q')}</p>
          </div>
        ) : (
          <div className="grid grid-cols-3 gap-2.5">
            {(giftsState.ownedGifts || []).map((item, index) => {
              const meta = giftsById[item.hadya_id];
              const senderName = item.kimdan_ism || '';
              const senderUsername = item.kimdan_tahallus ? `@${item.kimdan_tahallus}` : '';
              const senderDisplay = senderName || senderUsername;
              let formattedDate = '';
              if (item.sana) {
                const parsed = new Date(item.sana);
                if (!Number.isNaN(parsed.getTime())) {
                  formattedDate = parsed.toLocaleDateString('uz-UZ', {
                    day: '2-digit',
                    month: '2-digit',
                  });
                }
              }

              return (
                <article
                  key={`${item.hadya_id}-${item.sana || index}-${index}`}
                  className="flex flex-col items-center rounded-2xl border border-[#FDE9BF] bg-[#FFFBF2] p-2.5 text-center shadow-sm"
                >
                  <div className="flex h-16 w-16 items-center justify-center rounded-xl bg-white border border-[#FDE9BF] p-1.5">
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
                  {item.sovga && senderDisplay && (
                    <p
                      className="mt-0.5 w-full truncate rounded-full bg-amber-50 border border-amber-200 px-1.5 py-0.5 text-[9px] font-semibold text-amber-800"
                      title={`${t('Kimdan')}: ${senderName}${senderUsername ? ` (${senderUsername})` : ''}`}
                    >
                      {t('Kimdan')}: {senderDisplay}
                    </p>
                  )}
                  {formattedDate && (
                    <span className="mt-0.5 text-[9px] font-medium text-[#94A3B8]">
                      {formattedDate}
                    </span>
                  )}
                </article>
              );
            })}
          </div>
        )}
      </section>
      </div>
    </div>
  );
}
