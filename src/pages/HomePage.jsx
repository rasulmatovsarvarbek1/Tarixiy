import React, { useState, useRef, useEffect, useSyncExternalStore } from 'react';
import {
  Zap,
  Users,
  ShoppingBag,
  Bookmark,
  ArrowLeft,
  ArrowUpRight,
  Copy,
  Check,
  X,
  Gift,
  CalendarDays,
  Trophy,
  CircleHelp,
  Send,
  Bell,
  Mail,
  Crown,
  Sparkles,
  Share2,
  ChevronRight,
  Link as LinkIcon
} from 'lucide-react';
import { Search, Trash2 } from 'lucide-react';
import ShopPage from './ShopPage';
import BilimdonlarPage from './BilimdonlarPage';
import RankingPage from './RankingPage';
import { useLanguage } from '../lib/language';
import {
  getHighlightsSnapshot,
  mergeHighlightItems,
  removeHighlight,
  subscribeToHighlights,
} from '../lib/highlights';
import { getCachedLevels } from '../lib/lessons';
import { supabase } from '../lib/supabase';
import { loadRanking, setRankingAccount } from '../lib/rankingStore';


const FOUR_BUTTONS = [
  {
    id: 'quiz',
    title: 'QUIZ TEST',
    IconComponent: CircleHelp,
    gradient: 'linear-gradient(135deg, #2563EB 0%, #4F46E5 45%, #7C3AED 100%)',
    glow: 'rgba(79, 70, 229, 0.32)',
    textColor: '#FFFFFF',
    path: '/quiz',
  },
  {
    id: 'calendar',
    title: 'CALENDAR',
    IconComponent: CalendarDays,
    gradient: 'linear-gradient(135deg, #06B6D4 0%, #0EA5E9 45%, #3B82F6 100%)',
    glow: 'rgba(14, 165, 233, 0.30)',
    textColor: '#FFFFFF',
    path: '/faollik',
  },
  {
    id: 'bilimdonlar',
    title: 'BILIMDONLAR',
    IconComponent: Sparkles,
    gradient: 'linear-gradient(135deg, #FBBF24 0%, #F59E0B 42%, #F97316 100%)',
    glow: 'rgba(245, 158, 11, 0.34)',
    textColor: '#FFFFFF',
    path: '/bilimdonlar',
  },
  {
    id: 'ranking',
    title: 'TOP REYTING',
    IconComponent: Trophy,
    gradient: 'linear-gradient(135deg, #EC4899 0%, #8B5CF6 42%, #6366F1 100%)',
    glow: 'rgba(168, 85, 247, 0.33)',
    textColor: '#FFFFFF',
    path: '/ranking',
  },
];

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

export default function HomePage({
  userData,
  onNavigateTab,
  activeSubPage: externalSubPage,
  setActiveSubPage: setExternalSubPage,
  profileBackgroundState,
  onBackgroundPurchased,
  giftsState,
  onGiftPurchased,
  onNavigatePremium,
  onNavigateActivity,
  onNavigateQuiz,
}) {
  const { t } = useLanguage();
  const [localSubPage, setLocalSubPage] = useState(null);
  const activeSubPage = externalSubPage !== undefined ? externalSubPage : localSubPage;
  const setActiveSubPage = (val) => {
    if (setExternalSubPage) setExternalSubPage(val);
    setLocalSubPage(val);
  };
  const [isReferralModalOpen, setIsReferralModalOpen] = useState(false);
  const [copied, setCopied] = useState(false);
  const [carouselIndex, setCarouselIndex] = useState(0);
  const promoTapRef = useRef(null);
  const [isTransitionEnabled, setIsTransitionEnabled] = useState(true);

  useEffect(() => {
    if (!supabase) return undefined;
    let active = true;
    supabase.auth.getSession().then(({ data, error }) => {
      if (!active || error || !data.session?.user?.id) return;
      setRankingAccount(data.session.user.id);
      void loadRanking();
    }).catch((error) => console.error('Reytingni oldindan yuklab bo‘lmadi:', error));
    return () => { active = false; };
  }, []);

  const [refStep, setRefStep] = useState(0);
  const [showFriendsList, setShowFriendsList] = useState(false);
  const [isShareSheetOpen, setIsShareSheetOpen] = useState(false);
  const [savedSearch, setSavedSearch] = useState('');
  const [savedGradeFilter, setSavedGradeFilter] = useState('all');
  const highlightSnapshot = useSyncExternalStore(
    subscribeToHighlights,
    getHighlightsSnapshot,
    getHighlightsSnapshot,
  );

  // Referal sahifasidagi 4 qadamli karusel avtomatik o'tishi (har 12 sekundda)
  useEffect(() => {
    if (activeSubPage !== 'referral-page' || showFriendsList) return;
    const timer = setInterval(() => {
      setRefStep((prev) => (prev + 1) % 4);
    }, 12000);
    return () => clearInterval(timer);
  }, [activeSubPage, showFriendsList]);

  // 4 ta karusel slayd har 6 sekundda chapga to'xtovsiz surilib o'tadi
  useEffect(() => {
    const timer = setInterval(() => {
      setIsTransitionEnabled(true);
      setCarouselIndex((prev) => prev + 1);
    }, 6000);
    return () => clearInterval(timer);
  }, []);

  const handleTransitionEnd = () => {
    // 4-slayddan keyin 1-slaydning kloniga o'tganda darhol transitionsiz 0-indeksga qaytarish
    if (carouselIndex >= 4) {
      setIsTransitionEnabled(false);
      setCarouselIndex(0);
    }
  };

  const [chatMessage, setChatMessage] = useState('');
  const [chatError, setChatError] = useState('');
  const [sendingMessage, setSendingMessage] = useState(false);
  const sendingMessageRef = useRef(false);
  const [chatMessages, setChatMessages] = useState([]);
  const chatRequestRef = useRef(null);
  const chatEndRef = useRef(null);

  const mergeChatRows = (incoming) => {
    setChatMessages((current) => {
      const byId = new Map(current.filter((row) => !row.pending).map((row) => [String(row.id), row]));
      const pending = current.filter((row) => row.pending);
      for (const row of incoming) {
        byId.set(String(row.id), row);
        if (row.kimdan === 'user') {
          const pendingIndex = pending.findIndex((item) => item.matn === row.matn);
          if (pendingIndex >= 0) pending.splice(pendingIndex, 1);
        }
      }
      return [...byId.values(), ...pending].sort((a, b) => {
        if (a.pending) return 1;
        if (b.pending) return -1;
        return Number(a.id) - Number(b.id);
      });
    });
  };

  const refreshChatMessages = async () => {
    if (!supabase) return;
    if (chatRequestRef.current) return chatRequestRef.current;
    const request = (async () => {
      const { data, error } = await supabase.from('xabarlar')
        .select('id,kimdan,matn,oqildi,yaratilgan').order('id');
      if (error) throw error;
      mergeChatRows(data || []);
    })();
    chatRequestRef.current = request;
    try { await request; } catch (error) { console.error('Chat xabarlarini yuklab bo\'lmadi:', error); }
    finally { chatRequestRef.current = null; }
  };

  const markChatRead = async (chat) => {
    if (!supabase) return;
    const { error } = await supabase.rpc('xabarlarni_oqildi', { p_chat: chat });
    if (error) console.error('Xabarlarni o\'qildi deb belgilab bo\'lmadi:', error);
  };

  const openChat = async (chat) => {
    setActiveSubPage(chat === 'support' ? 'support-chat' : 'tarixiy-chat');
    await markChatRead(chat);
    await refreshChatMessages();
  };

  useEffect(() => {
    void refreshChatMessages();
    const interval = window.setInterval(() => {
      if (document.visibilityState === 'visible') void refreshChatMessages();
    }, 15000);
    const onVisible = () => { if (document.visibilityState === 'visible') void refreshChatMessages(); };
    window.addEventListener('focus', onVisible);
    document.addEventListener('visibilitychange', onVisible);
    window.addEventListener('tarixiy:receipt-sent', onVisible);
    return () => {
      window.clearInterval(interval);
      window.removeEventListener('focus', onVisible);
      document.removeEventListener('visibilitychange', onVisible);
      window.removeEventListener('tarixiy:receipt-sent', onVisible);
    };
  }, []);

  useEffect(() => {
    if (!supabase || (activeSubPage !== 'support-chat' && activeSubPage !== 'tarixiy-chat')) return undefined;
    const channel = supabase.channel(`xabarlar-${activeSubPage}-${Date.now()}`)
      .on('postgres_changes', { event: 'INSERT', schema: 'public', table: 'xabarlar' }, ({ new: row }) => {
        if (!row?.id) return;
        mergeChatRows([row]);
        const openKind = activeSubPage === 'support-chat' ? ['support', 'user'] : ['tarixiy'];
        if (openKind.includes(row.kimdan)) {
          void markChatRead(activeSubPage === 'support-chat' ? 'support' : 'tarixiy').then(refreshChatMessages);
        }
      })
      .subscribe();
    return () => { void supabase.removeChannel(channel); };
  }, [activeSubPage]);

  const supportMessages = chatMessages.filter((row) => row.kimdan === 'support' || row.kimdan === 'user');
  const tarixiyMessages = chatMessages.filter((row) => row.kimdan === 'tarixiy');
  const supportUnread = chatMessages.filter((row) => row.kimdan === 'support' && row.oqildi === false).length;
  const tarixiyUnread = chatMessages.filter((row) => row.kimdan === 'tarixiy' && row.oqildi === false).length;
  const unreadCount = supportUnread + tarixiyUnread;

  const referralCode = 'TARIXIY-' + (userData?.fullName ? '77102' : '52513');

  const handleCopyReferral = () => {
    navigator.clipboard?.writeText?.(`https://tarixiy.uz/ref/${referralCode}`);
    setCopied(true);
    setTimeout(() => setCopied(false), 2500);
  };

  const handleOpenShareSheet = () => {
    const shareData = {
      title: 'Tarixiy',
      text: t('Tarixiy ilovasida tarix fanini biz bilan birga o‘rganing! 10% chegirma oling.'),
      url: `https://tarixiy.uz/ref/${referralCode}`,
    };
    if (navigator.share) {
      navigator.share(shareData).catch(() => {
        setIsShareSheetOpen(true);
      });
    } else {
      setIsShareSheetOpen(true);
    }
  };

  const handleSendMessage = async () => {
    const matn = chatMessage.trim();
    if (!matn || !supabase || sendingMessageRef.current) return;
    sendingMessageRef.current = true;
    setSendingMessage(true);
    setChatError('');
    setChatMessage('');
    const pendingId = `pending-${Date.now()}-${Math.random()}`;
    setChatMessages((current) => [...current, {
      id: pendingId, kimdan: 'user', matn, oqildi: true, yaratilgan: new Date().toISOString(), pending: true,
    }]);
    try {
      const { error } = await supabase.functions.invoke('xabar', { body: { matn } });
      if (error) throw error;
      await refreshChatMessages();
    } catch {
      setChatMessages((current) => current.filter((row) => row.id !== pendingId));
      setChatError('Yuborilmadi, qayta urinish');
    } finally {
      sendingMessageRef.current = false;
      setSendingMessage(false);
    }
  };

  useEffect(() => {
    chatEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [chatMessages, activeSubPage]);

  /* ═══════════════════════════════════════════════════════════════
     SUB-PAGE: SUHBATLAR RO'YXATI
  ═══════════════════════════════════════════════════════════════ */
  if (activeSubPage === 'suhbatlar') {
    return (
      <div className="w-full max-w-md mx-auto min-h-screen bg-white flex flex-col page-transition">
        {/* Header */}
        <div className="flex items-center justify-between px-4 pt-10 pb-3 bg-white border-b border-[#E2E8F0] shadow-sm">
          <button
            type="button"
            onClick={() => setActiveSubPage(null)}
            className="flex items-center gap-1.5 text-[#1E40AF] text-sm font-semibold active:opacity-60 transition cursor-pointer"
          >
            <ArrowLeft className="w-4 h-4" />
            {t('Ortga')}
          </button>
          <h1 className="text-[#0F172A] font-bold text-lg">{t('Suhbatlar')}</h1>
          <div className="w-16" />
        </div>

        {/* Chat list */}
        <div className="flex-1 px-0">
          {[
            { id: 'support', title: 'Support Service', messages: supportMessages, unread: supportUnread, initial: 'S' },
            { id: 'tarixiy', title: 'Tarixiy', messages: tarixiyMessages, unread: tarixiyUnread, initial: 'T' },
          ].map((chat) => {
            const lastMessage = chat.messages.at(-1);
            return (
              <button key={chat.id} type="button" onClick={() => void openChat(chat.id)}
                className="w-full flex items-center gap-3 px-4 py-3.5 bg-white hover:bg-[#F8FAFC] active:bg-[#F1F5F9] transition cursor-pointer border-b border-[#E2E8F0]">
                <div className="w-12 h-12 rounded-full bg-gradient-to-br from-[#3B82F6] to-[#1E40AF] flex items-center justify-center text-white font-black text-lg shrink-0 shadow-md">{chat.initial}</div>
                <div className="flex-1 min-w-0 text-left">
                  <div className="flex items-center justify-between mb-0.5">
                    <p className="text-[#0F172A] font-semibold text-[15px] truncate">{chat.title}</p>
                    <p className="text-[#94A3B8] text-xs shrink-0 ml-2">{lastMessage?.yaratilgan ? new Date(lastMessage.yaratilgan).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }) : ''}</p>
                  </div>
                  <div className="flex items-center justify-between">
                    <p className="text-[#64748B] text-sm truncate">{lastMessage?.matn || ''}</p>
                    {chat.unread > 0 && <span className="ml-2 min-w-5 h-5 px-1 rounded-full bg-[#1E40AF] flex items-center justify-center text-white text-[10px] font-bold shrink-0">{chat.unread}</span>}
                  </div>
                </div>
              </button>
            );
          })}
        </div>
      </div>
    );
  }

  /* ═══════════════════════════════════════════════════════════════
     SUB-PAGE: SUPPORT CHAT
  ═══════════════════════════════════════════════════════════════ */
  if (activeSubPage === 'support-chat' || activeSubPage === 'tarixiy-chat') {
    const isSupportChat = activeSubPage === 'support-chat';
    const visibleMessages = isSupportChat ? supportMessages : tarixiyMessages;
    return (
      <div className="w-full max-w-md mx-auto min-h-screen bg-[#F0F2F5] text-[#1E293B] flex flex-col page-transition" style={{ height: '100dvh' }}>
        {/* Header */}
        <div className="flex items-center gap-3 px-4 pt-10 pb-3 bg-white border-b border-[#E2E8F0] shrink-0 shadow-sm">
          <button
            type="button"
            onClick={() => setActiveSubPage('suhbatlar')}
            className="w-9 h-9 rounded-xl bg-[#F8FAFC] border border-[#E2E8F0] flex items-center justify-center text-[#1E293B] active:scale-95 transition cursor-pointer shrink-0"
          >
            <ArrowLeft className="w-4 h-4" />
          </button>
          <div className="w-10 h-10 rounded-full bg-gradient-to-br from-[#3B82F6] to-[#1E40AF] flex items-center justify-center text-white font-black text-base shrink-0 shadow-md">
            S
          </div>
          <div className="flex-1 min-w-0">
            <p className="font-bold text-[#0F172A] text-sm leading-tight">{isSupportChat ? t('Support Service') : 'Tarixiy'}</p>
            <p className="text-[11px] text-[#22C55E] font-medium">● {t('Online')}</p>
          </div>
        </div>

        {/* Messages */}
        <div className="flex-1 overflow-y-auto px-4 py-4 space-y-3" style={{ paddingBottom: '80px' }}>
          {visibleMessages.map((msg) => (
            <div key={msg.id} className={`flex ${msg.kimdan === 'user' ? 'justify-end' : 'justify-start'} items-end gap-2`}>
              {msg.kimdan !== 'user' && (
                <div className="w-8 h-8 rounded-full bg-gradient-to-br from-[#3B82F6] to-[#1E40AF] flex items-center justify-center text-white font-black text-xs shrink-0 shadow">
                  S
                </div>
              )}
              <div className={`max-w-[75%] px-4 py-2.5 rounded-2xl shadow-sm ${msg.kimdan === 'user'
                  ? 'bg-[#1E40AF] text-white rounded-br-sm'
                  : 'bg-white text-[#0F172A] rounded-bl-sm border border-[#E2E8F0]'
                }`}>
                <p className="text-sm leading-relaxed">{msg.matn}</p>
                <p className={`text-[10px] mt-1 text-right ${msg.kimdan === 'user' ? 'text-white/60' : 'text-[#94A3B8]'}`}>
                  {msg.pending ? '◷' : (msg.yaratilgan ? new Date(msg.yaratilgan).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }) : '')}
                </p>
              </div>
            </div>
          ))}
          <div ref={chatEndRef} />
        </div>

        {isSupportChat && <>
        {/* Input bar */}
        <div className="fixed bottom-0 left-0 right-0 flex justify-center pointer-events-none" style={{ zIndex: 50 }}>
          <div className="w-full max-w-[430px] pointer-events-auto">
            <div className="bg-white border-t border-[#E2E8F0] px-3 py-3 flex items-center gap-2 shadow-lg">
              {/* Input */}
              <input
                type="text"
                value={chatMessage}
                onChange={(e) => setChatMessage(e.target.value)}
                onKeyDown={(e) => e.key === 'Enter' && handleSendMessage()}
                placeholder={t('Xabar yozing...')}
                className="flex-1 bg-[#F1F5F9] rounded-full px-4 py-2.5 text-sm text-[#0F172A] placeholder-[#94A3B8] outline-none border border-transparent focus:border-[#3B82F6] transition"
              />
              {/* Send */}
              <button
                type="button"
                onClick={handleSendMessage}
                disabled={sendingMessage}
                className="w-10 h-10 rounded-full bg-[#1E40AF] flex items-center justify-center text-white active:scale-90 transition shrink-0 cursor-pointer shadow-md"
              >
                <Send className="w-4 h-4" />
              </button>
            </div>
            {chatError && <p role="alert" className="bg-white px-4 pb-2 text-xs text-red-600">{chatError}</p>}
          </div>
        </div>
        </>}
      </div>
    );
  }

  /* ═══════════════════════════════════════════════════════════════
     SUB-PAGE: REFERAL HAVOLA (OQ FONLI ZAMONAVIY DIZAYN)
  ═══════════════════════════════════════════════════════════════ */
  if (activeSubPage === 'referral-page') {
    // Agar "Do'stlar (3)" tugmasi bosilgan bo'lsa, 3 ta do'st ro'yxati sahifasi ko'rinadi
    if (showFriendsList) {
      return (
        <div className="w-full max-w-md mx-auto min-h-screen bg-white text-[#1E293B] px-4 sm:px-5 pt-8 pb-20 flex flex-col page-transition">
          {/* Header */}
          <div className="flex items-center justify-between pb-4 mb-4 border-b border-[#E2E8F0]">
            <button
              type="button"
              onClick={() => setShowFriendsList(false)}
              className="w-9 h-9 rounded-xl bg-[#F8FAFC] border border-[#E2E8F0] hover:bg-[#F1F5F9] active:scale-95 flex items-center justify-center text-[#1E293B] transition cursor-pointer"
            >
              <ArrowLeft className="w-5 h-5" />
            </button>
            <h1 className="text-base sm:text-lg font-bold text-[#0F172A]">{t("Do'stlar ro'yxati")}</h1>
            <div className="w-9" />
          </div>

          {/* Umumiy statistika kartasi */}
          <div className="bg-[#F8FAFC] border border-[#E2E8F0] rounded-2xl p-4 mb-4 shadow-sm">
            <div className="flex items-center justify-between">
              <div>
                <p className="text-[#64748B] text-xs font-semibold uppercase tracking-wider">{t('Jami taklif qilingan')}</p>
                <h3 className="text-[#0F172A] text-2xl font-black mt-0.5">{t("3 ta do'st")}</h3>
              </div>
              <div className="text-right">
                <p className="text-[#64748B] text-xs font-semibold uppercase tracking-wider">{t('Mukofot tangalar')}</p>
                <div className="inline-flex items-center gap-1.5 px-3 py-1 bg-amber-50 border border-amber-200 rounded-full mt-1">
                  <GoldCoin size={16} />
                  <span className="text-amber-700 font-bold text-sm">{t('+300 tanga')}</span>
                </div>
              </div>
            </div>
          </div>

          {/* 3 ta do'st ro'yxati */}
          <div className="flex-1 space-y-2.5">
            {[
              { id: 1, name: 'Sardor Aliyev', status: "Ro'yxatdan o'tgan", date: 'Kecha, 14:20', reward: '+100 tanga', avatar: 'S', color: '#3B82F6' },
              { id: 2, name: 'Jasur Rahimov', status: "Ro'yxatdan o'tgan", date: '3 kun oldin', reward: '+100 tanga', avatar: 'J', color: '#10B981' },
              { id: 3, name: 'Umid Karimov', status: "Ro'yxatdan o'tgan", date: '5 kun oldin', reward: '+100 tanga', avatar: 'U', color: '#8B5CF6' },
            ].map((friend) => (
              <div
                key={friend.id}
                className="bg-white border border-[#E2E8F0] rounded-2xl p-3.5 flex items-center justify-between shadow-sm"
              >
                <div className="flex items-center gap-3">
                  <div
                    className="w-11 h-11 rounded-xl flex items-center justify-center font-bold text-base text-white shadow-sm shrink-0"
                    style={{ background: friend.color }}
                  >
                    {friend.avatar}
                  </div>
                  <div>
                    <h4 className="font-bold text-sm text-[#0F172A]">{friend.name}</h4>
                    <p className="text-[11px] text-[#64748B] mt-0.5">{t(friend.status)} • {t(friend.date)}</p>
                  </div>
                </div>
                <div className="px-2.5 py-1 bg-emerald-50 border border-emerald-200 rounded-lg text-emerald-700 font-bold text-xs shrink-0">
                  {t(friend.reward)}
                </div>
              </div>
            ))}
          </div>

          {/* Pastdagi ortga qaytish tugmasi */}
          <div className="pt-4">
            <button
              type="button"
              onClick={() => setShowFriendsList(false)}
              className="w-full py-3.5 rounded-2xl bg-[#F1F5F9] hover:bg-[#E2E8F0] active:scale-95 text-[#1E293B] font-bold text-sm transition cursor-pointer"
            >
              {t('Ortga qaytish')}
            </button>
          </div>
        </div>
      );
    }

    // Asosiy Referal sahifasi (Oq fonli toza dizayn)
    return (
      <div className="w-full max-w-md mx-auto min-h-screen bg-white text-[#1E293B] px-4 sm:px-5 pt-8 pb-10 flex flex-col justify-between page-transition select-none">

        <div>
          {/* Header */}
          <div className="flex items-center justify-between pb-3 mb-3 border-b border-[#E2E8F0]">
            <button
              type="button"
              onClick={() => setActiveSubPage(null)}
              className="w-9 h-9 rounded-xl bg-[#F8FAFC] border border-[#E2E8F0] hover:bg-[#F1F5F9] active:scale-95 flex items-center justify-center text-[#1E293B] transition cursor-pointer"
            >
              <ArrowLeft className="w-5 h-5" />
            </button>
            <h1 className="text-base sm:text-lg font-bold text-[#0F172A] tracking-wide">
              {t('Referal havola')}
            </h1>
            <div className="w-9" />
          </div>

          {/* ── TEPADAGI 4 QADAMLI KARUSEL KARTASI ── */}
          <div className="bg-[#F8FAFC] border border-[#E2E8F0] rounded-3xl p-4 sm:p-5 shadow-sm relative overflow-hidden min-h-[350px] flex flex-col justify-between">

            {/* 1-QADAM */}
            {refStep === 0 && (
              <div className="fade-in flex flex-col flex-1">
                <div className="inline-flex self-start items-center px-3 py-1 rounded-full bg-[#EFF6FF] border border-[#BFDBFE] text-[#1D4ED8] text-xs font-bold mb-3">
                  {t('{step}-qadam', { step: 1 })}
                </div>
                <h2 className="text-[#0F172A] font-extrabold text-[18px] sm:text-[20px] leading-tight mb-1.5">
                  {t('Referral havolangizni ulashing')}
                </h2>
                <p className="text-[#64748B] text-xs leading-relaxed mb-4">
                  {t("Havolangizni tarix fanini o'rganmoqchi bo'lgan do'stlaringizga yuboring.")}
                </p>

                {/* Vizual illyustratsiya bloki */}
                <div className="bg-white rounded-2xl p-4 flex items-center justify-between relative mt-auto border border-[#E2E8F0] shadow-sm">
                  {/* Link belgisi */}
                  <div className="w-11 h-11 rounded-full bg-[#EFF6FF] flex items-center justify-center shadow-sm text-[#2563EB] shrink-0 border border-blue-200">
                    <LinkIcon className="w-5 h-5" />
                  </div>

                  {/* Bog'lovchi chiziqlar */}
                  <div className="flex-1 flex flex-col items-center justify-center px-2">
                    <div className="w-full border-t border-dashed border-[#CBD5E1]" />
                  </div>

                  {/* 3 ta do'st */}
                  <div className="flex flex-col gap-1.5">
                    {[
                      { initial: 'S', name: 'Sardor' },
                      { initial: 'J', name: 'Jasur' },
                      { initial: 'U', name: 'Umid' },
                    ].map((user, i) => (
                      <div
                        key={i}
                        className="bg-[#F8FAFC] rounded-full px-3 py-1 shadow-sm flex items-center gap-2 border border-[#E2E8F0]"
                      >
                        <div className="w-4 h-4 rounded-full bg-[#2563EB] text-white text-[9px] font-bold flex items-center justify-center">
                          {user.initial}
                        </div>
                        <span className="text-[11px] font-bold text-[#0F172A]">{user.name}</span>
                      </div>
                    ))}
                  </div>
                </div>
              </div>
            )}

            {/* 2-QADAM */}
            {refStep === 1 && (
              <div className="fade-in flex flex-col flex-1">
                <div className="inline-flex self-start items-center px-3 py-1 rounded-full bg-[#EFF6FF] border border-[#BFDBFE] text-[#1D4ED8] text-xs font-bold mb-3">
                  {t('{step}-qadam', { step: 2 })}
                </div>
                <h2 className="text-[#0F172A] font-extrabold text-[18px] sm:text-[20px] leading-tight mb-1.5">
                  {t('Ular 10% chegirma olishadi')}
                </h2>
                <p className="text-[#64748B] text-xs leading-relaxed mb-4">
                  {t("Sizning havolangiz orqali ro'yxatdan o'tgan do'stingiz 10% chegirma oladi.")}
                </p>

                {/* Vizual illyustratsiya: Chegirma kuponi */}
                <div className="bg-white rounded-2xl p-5 flex items-center justify-center relative mt-auto border border-[#E2E8F0] min-h-[140px] shadow-sm">
                  <div className="bg-[#EFF6FF] rounded-2xl p-4 shadow-sm border border-[#BFDBFE] flex flex-col items-center justify-center w-52 relative transform -rotate-1">
                    <div className="w-12 h-1 bg-[#93C5FD] rounded-full mb-2" />
                    <span className="text-[#2563EB] font-bold text-[11px] uppercase tracking-wider">
                      {t('Chegirma')}
                    </span>
                    <span className="text-[#1D4ED8] font-black text-3xl tracking-tight">
                      10%
                    </span>
                  </div>
                </div>
              </div>
            )}

            {/* 3-QADAM */}
            {refStep === 2 && (
              <div className="fade-in flex flex-col flex-1">
                <div className="inline-flex self-start items-center px-3 py-1 rounded-full bg-[#EFF6FF] border border-[#BFDBFE] text-[#1D4ED8] text-xs font-bold mb-3">
                  {t('{step}-qadam', { step: 3 })}
                </div>
                <h2 className="text-[#0F172A] font-extrabold text-[18px] sm:text-[20px] leading-tight mb-1.5">
                  {t("Siz qo'shimcha 100 tanga olasiz.")}
                </h2>
                <p className="text-[#64748B] text-xs leading-relaxed mb-4">
                  {t("Do'stingiz ilovani yuklab olgani uchun sizga tanga beramiz, shuningdek, u obuna olsa yana qo'shimcha tangaga ega bo'lasiz.")}
                </p>

                {/* Vizual illyustratsiya: +100 va oltin tangalar */}
                <div className="bg-white rounded-2xl p-4 flex items-center justify-center relative mt-auto border border-[#E2E8F0] min-h-[140px] shadow-sm overflow-hidden">
                  <div className="flex items-center gap-2">
                    <span className="text-[#2563EB] font-black text-5xl tracking-tight">
                      +100
                    </span>
                    <div className="flex flex-col gap-1">
                      <div className="w-8 h-8 rounded-full bg-gradient-to-br from-yellow-300 to-amber-500 border-2 border-yellow-100 shadow-md flex items-center justify-center font-black text-xs text-amber-900">
                        C
                      </div>
                      <div className="w-6 h-6 rounded-full bg-gradient-to-br from-yellow-300 to-amber-500 border border-yellow-100 shadow-sm flex items-center justify-center font-black text-[10px] text-amber-900 ml-2">
                        C
                      </div>
                    </div>
                  </div>
                </div>
              </div>
            )}

            {/* 4-QADAM (SAVOLLAR) */}
            {refStep === 3 && (
              <div className="fade-in flex flex-col flex-1">
                <h2 className="text-[#0F172A] font-extrabold text-[19px] sm:text-[21px] leading-tight mb-3">
                  {t('Savollaringiz bormi?')}
                </h2>

                <div className="space-y-2.5 mt-1">
                  <div className="bg-white border border-[#E2E8F0] rounded-2xl p-3.5 shadow-sm">
                    <h4 className="text-[#0F172A] font-bold text-[13px]">{t("Kimni taklif qilsam bo'ladi?")}</h4>
                    <p className="text-[#64748B] text-xs mt-1 leading-snug">
                      {t("Faqat yangi foydalanuvchilar (ilgari ro'yxatdan o'tmagan).")}
                    </p>
                  </div>

                  <div className="bg-white border border-[#E2E8F0] rounded-2xl p-3.5 shadow-sm">
                    <h4 className="text-[#0F172A] font-bold text-[13px]">{t('Havola ishlamayapti?')}</h4>
                    <p className="text-[#64748B] text-xs mt-1 leading-snug">
                      {t("Havolani qayta jo'nating yoki ilovani yangilab qayta urinib ko'ring.")}
                    </p>
                  </div>
                </div>
              </div>
            )}

            {/* Pastki 4 ta nuqta (Indikatorlar) */}
            <div className="flex items-center justify-center gap-1.5 pt-4 mt-auto">
              {[0, 1, 2, 3].map((idx) => (
                <button
                  key={idx}
                  type="button"
                  aria-label={t('Qadam {step}', { step: idx + 1 })}
                  onClick={() => setRefStep(idx)}
                  className={`h-2 rounded-full transition-all duration-300 cursor-pointer ${refStep === idx ? 'w-5 bg-[#2563EB]' : 'w-2 bg-[#CBD5E1] hover:bg-[#94A3B8]'
                    }`}
                />
              ))}
            </div>

          </div>

          {/* ── DO'STLAR KARTASI (3 TA DO'ST) ── */}
          <div
            onClick={() => setShowFriendsList(true)}
            className="bg-[#F8FAFC] border-2 border-[#E2E8F0] hover:border-[#CBD5E1] rounded-2xl p-4 flex items-center justify-between cursor-pointer active:scale-[0.98] transition shadow-sm mt-4 group"
          >
            <div className="flex items-center gap-2">
              <span className="text-[#0F172A] font-bold text-base">
                {t("Do'stlar")}
              </span>
            </div>
            <div className="flex items-center gap-2">
              <span className="bg-[#EFF6FF] text-[#2563EB] border border-[#BFDBFE] rounded-xl px-4 py-1 font-black text-base shadow-sm group-hover:bg-[#DBEAFE] transition">
                3
              </span>
              <ChevronRight className="w-5 h-5 text-[#64748B]" />
            </div>
          </div>

        </div>

        {/* ── PASTDAGI ASOSIY TUGMA (SHARE SHEET OCHADI) ── */}
        <div className="pt-6">
          <button
            type="button"
            onClick={handleOpenShareSheet}
            className="w-full py-4 rounded-2xl text-white font-bold text-base shadow-lg transition flex items-center justify-center gap-2 cursor-pointer active:scale-[0.98]"
            style={{ background: 'linear-gradient(135deg, #1E40AF 0%, #3B82F6 100%)' }}
          >
            <Share2 className="w-5 h-5" />
            <span>{t('Havolani ulashish')}</span>
          </button>
        </div>

        {/* ── SHARE SHEET OYNA (MODAL) ── */}
        {isShareSheetOpen && (
          <div className="fixed inset-0 bg-black/50 z-50 flex items-end justify-center p-0 sm:p-4 fade-in">
            <div className="bg-white border-t sm:border border-[#E2E8F0] rounded-t-3xl sm:rounded-3xl p-5 w-full max-w-md shadow-2xl text-[#1E293B]">
              <div className="flex items-center justify-between pb-3 mb-3 border-b border-[#E2E8F0]">
                <h3 className="text-[#0F172A] font-bold text-base">{t('Havolani ulashish')}</h3>
                <button
                  type="button"
                  onClick={() => setIsShareSheetOpen(false)}
                  className="w-8 h-8 rounded-full bg-[#F1F5F9] hover:bg-[#E2E8F0] flex items-center justify-center text-[#64748B] hover:text-[#0F172A]"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              {/* Havola ko'rinishi va nusxalash */}
              <div className="p-3 bg-[#F8FAFC] border border-[#E2E8F0] rounded-2xl flex items-center justify-between gap-2 mb-4">
                <span className="text-xs font-mono text-[#0F172A] truncate min-w-0">
                  https://tarixiy.uz/ref/{referralCode}
                </span>
                <button
                  type="button"
                  onClick={handleCopyReferral}
                  className="px-3 py-1.5 rounded-xl text-white text-xs font-bold transition flex items-center gap-1 shrink-0 cursor-pointer shadow-sm active:scale-95"
                  style={{ background: 'linear-gradient(135deg, #1E40AF 0%, #3B82F6 100%)' }}
                >
                  {copied ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
                  <span>{copied ? t('Nusxalandi!') : t('Nusxalash')}</span>
                </button>
              </div>

              {/* Ulashish yo'llari */}
              <div className="grid grid-cols-2 gap-2.5 mb-4">
                <a
                  href={`https://t.me/share/url?url=${encodeURIComponent(`https://tarixiy.uz/ref/${referralCode}`)}&text=${encodeURIComponent(t('Tarixiy ilovasida tarix fanini biz bilan birga o‘rganing! 10% chegirma oling.'))}`}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="py-3 px-3 rounded-2xl bg-[#EFF6FF] border border-[#BFDBFE] text-[#1D4ED8] font-bold text-xs flex items-center justify-center gap-2 hover:bg-[#DBEAFE] transition"
                >
                  <Send className="w-4 h-4 text-[#2563EB]" />
                  <span>{t('Telegram')}</span>
                </a>
                <a
                  href={`https://api.whatsapp.com/send?text=${encodeURIComponent(`${t('Tarixiy ilovasida tarix fanini biz bilan birga o‘rganing! 10% chegirma oling.')} https://tarixiy.uz/ref/${referralCode}`)}`}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="py-3 px-3 rounded-2xl bg-[#ECFDF5] border border-[#A7F3D0] text-[#047857] font-bold text-xs flex items-center justify-center gap-2 hover:bg-[#D1FAE5] transition"
                >
                  <Share2 className="w-4 h-4 text-[#059669]" />
                  <span>{t('WhatsApp')}</span>
                </a>
              </div>

              <button
                type="button"
                onClick={() => setIsShareSheetOpen(false)}
                className="w-full py-3 rounded-xl bg-[#F1F5F9] hover:bg-[#E2E8F0] text-[#64748B] hover:text-[#0F172A] text-xs font-semibold transition"
              >
                {t('Yopish')}
              </button>
            </div>
          </div>
        )}

      </div>
    );
  }

  /* ═══════════════════════════════════════════════════════════════
     SUB-PAGE: MAGAZIN (GIFTLAR DO'KONI)
  ═══════════════════════════════════════════════════════════════ */
  if (activeSubPage === 'magazin') {
    return (
      <ShopPage
        userData={userData}
        profileBackgroundState={profileBackgroundState}
        onBackgroundPurchased={onBackgroundPurchased}
        giftsState={giftsState}
        onGiftPurchased={onGiftPurchased}
        onBack={() => setActiveSubPage(null)}
        onNavigateToLessons={() => {
          setActiveSubPage(null);
          onNavigateTab?.('lessons');
        }}
        onNavigateToReferral={() => {
          setActiveSubPage('referral-page');
          setShowFriendsList(false);
          window.scrollTo({ top: 0, left: 0, behavior: 'instant' });
        }}
      />
    );
  }

  /* ═══════════════════════════════════════════════════════════════
     SUB-PAGE: SAQLANGAN
  ═══════════════════════════════════════════════════════════════ */
  if (activeSubPage === 'saqlangan') {
    const allSaved = mergeHighlightItems(highlightSnapshot.all);
    const titleOptions = [...new Set(allSaved.map((item) => item.dars_sarlavha || item.lessonTitle).filter(Boolean))];
    const findHighlightLesson = (item) => {
      if (!item.dars_id) return null;
      for (const level of getCachedLevels() || []) {
        const lessonIndex = (level.darslar || []).findIndex((lesson) => String(lesson.id) === String(item.dars_id));
        if (lessonIndex >= 0) return { levelId: level.id, lessonIndex };
      }
      return null;
    };
    const query = savedSearch.trim().toLocaleLowerCase();
    const filteredSaved = allSaved.filter((item) => {
      const matchesQuery = !query
        || (item.matn || item.text)?.toLocaleLowerCase().includes(query)
        || (item.dars_sarlavha || item.lessonTitle)?.toLocaleLowerCase().includes(query);
      const matchesGrade = savedGradeFilter === 'all'
        || (item.dars_sarlavha || item.lessonTitle) === savedGradeFilter;
      return matchesQuery && matchesGrade;
    });
    const markerColors = {
      yellow: '#FDE68A',
      green: '#86EFAC',
      blue: '#93C5FD',
      sariq: '#FDE68A',
      yashil: '#86EFAC',
      ko_k: '#93C5FD',
    };
    const getMarkerColor = (color) => {
      if (typeof color === 'string' && /^#[0-9a-f]{3,6}$/i.test(color)) return color;
      return markerColors[color] || markerColors.yellow;
    };

    return (
      <div className="w-full max-w-md mx-auto min-h-screen bg-white text-[#1E293B] px-4 sm:px-5 pt-10 sm:pt-12 pb-24 sm:pb-28 flex flex-col page-transition">
        <div className="flex items-center gap-3 mb-6">
          <button
            type="button"
            onClick={() => setActiveSubPage(null)}
            className="w-9 h-9 sm:w-10 sm:h-10 rounded-xl bg-[#F8FAFC] border border-[#E2E8F0] flex items-center justify-center text-[#1E293B] active:scale-95 transition cursor-pointer shrink-0 shadow-sm"
          >
            <ArrowLeft className="w-4 h-4 sm:w-5 sm:h-5" />
          </button>
          <h1 className="text-lg sm:text-xl font-bold text-[#0F172A]">{t('Saqlangan')}</h1>
        </div>

        {allSaved.length > 0 && (
          <div className="space-y-2.5 mb-4">
            <div className="relative">
              <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-[#94A3B8]" />
              <input
                value={savedSearch}
                onChange={(event) => setSavedSearch(event.target.value)}
                placeholder="1336 yoki Amir Temur..."
                className="w-full h-11 rounded-xl border border-[#E2E8F0] bg-[#F8FAFC] pl-10 pr-3 text-xs text-[#0F172A] outline-none focus:border-[#38BDF8]"
              />
            </div>
            {titleOptions.length > 0 && (
              <select
                value={savedGradeFilter}
                onChange={(event) => setSavedGradeFilter(event.target.value)}
                className="w-full h-10 rounded-xl border border-[#E2E8F0] bg-white px-3 text-xs text-[#334155] outline-none"
              >
                <option value="all">Barcha mavzular</option>
                {titleOptions.map((title) => (
                  <option key={title} value={title}>{title}</option>
                ))}
              </select>
            )}
          </div>
        )}

        {filteredSaved.length === 0 ? (
          <div className="flex-1 flex flex-col items-center justify-center text-center p-4 sm:p-6">
            <div className="w-14 h-14 sm:w-16 sm:h-16 rounded-2xl bg-[#F0F9FF] border border-[#BAE6FD] flex items-center justify-center text-[#0284C7] mb-4 shadow-sm">
              <Bookmark className="w-7 h-7 sm:w-8 sm:h-8" />
            </div>
            <h2 className="text-base sm:text-lg font-bold text-[#0F172A] mb-1">{t('Saqlangan mavzular')}</h2>
            <p className="text-[11px] sm:text-xs text-[#64748B] max-w-xs">
              {allSaved.length ? 'Qidiruv natijasi topilmadi.' : t('Hozircha hech qanday dars yoki manba saqlanmagan.')}
            </p>
          </div>
        ) : (
          <div className="space-y-3">
            {filteredSaved.map((item) => (
              <article
                key={item.id}
                className="relative rounded-2xl border border-[#E2E8F0] bg-white p-4 pl-5 shadow-[0_8px_24px_rgba(15,23,42,0.05)] overflow-hidden"
              >
                <div
                  className="absolute left-0 top-0 bottom-0 w-1.5"
                  style={{ background: getMarkerColor(item.color || item.rang) }}
                />
                <p className="text-sm leading-relaxed font-medium text-[#1E293B] pr-8">
                  {item.text}
                </p>
                <div className="mt-3 text-[11px] text-[#64748B]">
                  {item.grade || 'Sinf'} <span className="mx-1">•</span> {item.lessonTitle || 'Mavzu'}
                </div>
                {!findHighlightLesson(item) && (
                  <div className="mt-1 text-[10px] font-semibold text-[#DC2626]">Dars topilmadi</div>
                )}
                <div className="mt-1 text-[10px] text-[#94A3B8]">
                  {new Date(item.createdAt).toLocaleDateString('uz-UZ', { day: '2-digit', month: 'long', year: 'numeric' })}
                </div>
                <div className="mt-3 flex items-center justify-between gap-2">
                  <button
                    type="button"
                    disabled={!findHighlightLesson(item)}
                    onClick={() => {
                      const target = findHighlightLesson(item);
                      if (!target) return;
                      setActiveSubPage(null);
                      onNavigateTab?.('lessons');
                      window.sessionStorage.setItem('tarixiy-open-highlight', JSON.stringify({
                        levelId: target.levelId,
                        lessonIndex: target.lessonIndex,
                        wordIndex: item.startWord,
                        highlightId: item.id,
                        text: item.text || item.matn || '',
                      }));
                    }}
                    className="h-9 px-3 rounded-xl bg-[#0F172A] text-white text-[11px] font-bold active:scale-[0.98]"
                  >
                    Darslikda ko'rish
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      void removeHighlight(item.id).catch((error) => window.alert(error.message));
                    }}
                    aria-label="O'chirish"
                    className="w-9 h-9 rounded-xl bg-[#FEF2F2] text-[#DC2626] flex items-center justify-center"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                </div>
              </article>
            ))}
          </div>
        )}
      </div>
    );
  }

  /* ═══════════════════════════════════════════════════════════════
     SUB-PAGE: 4 BUTTON (QUIZ / CALENDAR / BILIMDONLAR / RANKING)
  ═══════════════════════════════════════════════════════════════ */
  if (activeSubPage === '/bilimdonlar') {
    return <BilimdonlarPage onBack={() => setActiveSubPage(null)} />;
  }

  if (activeSubPage === '/ranking') {
    return <RankingPage onBack={() => setActiveSubPage(null)} userData={userData} />;
  }

  if (activeSubPage === '/quiz' || activeSubPage === '/calendar') {
    const currentBtn = FOUR_BUTTONS.find((b) => b.path === activeSubPage);
    const BtnIcon = currentBtn?.IconComponent;
    return (
      <div className="w-full max-w-md mx-auto min-h-screen bg-white text-[#1E293B] px-4 sm:px-5 pt-8 sm:pt-10 pb-24 sm:pb-28 flex flex-col page-transition">
        <div className="flex items-center gap-3 mb-6">
          <button
            type="button"
            onClick={() => setActiveSubPage(null)}
            className="w-10 h-10 rounded-xl bg-[#F8FAFC] border border-[#E2E8F0] flex items-center justify-center text-[#1E293B] active:scale-95 transition cursor-pointer shrink-0 shadow-sm"
          >
            <ArrowLeft className="w-5 h-5" />
          </button>
          <h1 className="text-lg sm:text-xl font-bold text-[#0F172A]">{t(currentBtn?.title)}</h1>
        </div>

        <div className="flex-1 flex flex-col items-center justify-center text-center p-4 sm:p-6">
          <div className="w-16 h-16 sm:w-20 sm:h-20 rounded-2xl bg-[#F8FAFC] border border-[#E2E8F0] flex items-center justify-center mb-4 shadow-sm"
            style={{ color: currentBtn?.textColor === '#1A1A1A' ? '#D97706' : currentBtn?.glow?.replace('0.35', '1') }}
          >
            {BtnIcon && <BtnIcon className="w-8 h-8 sm:w-10 sm:h-10" />}
          </div>
          <h2 className="text-base sm:text-lg font-bold text-[#0F172A] mb-1">{t(currentBtn?.title)}</h2>
          <p className="text-[11px] sm:text-xs text-[#64748B] max-w-xs">
            {t('Bu bo‘lim hozirda tayyorlanmoqda...')}
          </p>
        </div>

        <button
          type="button"
          onClick={() => setActiveSubPage(null)}
          className="mt-4 w-full py-3.5 rounded-xl text-white font-bold text-sm transition shadow-lg active:scale-98 cursor-pointer"
          style={{ background: currentBtn?.gradient }}
        >
          {t('Bosh sahifaga qaytish')}
        </button>
      </div>
    );
  }

  /* ═══════════════════════════════════════════════════════════════
     BOSH SAHIFA (MAIN HOME VIEW)
  ═══════════════════════════════════════════════════════════════ */
  return (
    <div className="w-full max-w-md mx-auto min-h-screen bg-[radial-gradient(circle_at_top,_#ffffff_0%,_#f8fafc_28%,_#f1f5f9_100%)] text-[#1E293B] pb-24 sm:pb-28">

      {/* ═══════════════════════════════════
          HEADER — Tarixiy
      ═══════════════════════════════════ */}
      <header className="px-4 sm:px-5 pt-7 sm:pt-9 pb-3 sm:pb-4">
        <div className="flex items-center justify-between rounded-[26px] border border-slate-200/80 bg-white/80 px-3 py-2.5 shadow-[0_8px_24px_rgba(15,23,42,0.06)] backdrop-blur-sm">
          <button
            type="button"
            onClick={() => window.location.assign('/admin')}
            className="text-[#0F172A] font-extrabold text-[22px] sm:text-[24px] tracking-tight"
          >
            Tarixiy
          </button>

          {/* O'ng: xabar + qo'ng'iroq */}
          <div className="flex items-center gap-1.5">
            {/* Support Chat button */}
            <button
              type="button"
              aria-label={t('Xabarlar')}
              onClick={() => {
                void refreshChatMessages();
                setActiveSubPage('suhbatlar');
                window.scrollTo({ top: 0, left: 0, behavior: 'instant' });
              }}
              className="relative w-10 h-10 flex items-center justify-center rounded-2xl bg-[#F8FAFC] hover:bg-[#EFF6FF] active:scale-90 transition cursor-pointer text-[#475569] border border-[#E2E8F0] shadow-sm"
            >
              <Mail className="w-5 h-5" />
              {unreadCount > 0 && <span className="absolute -top-1 -right-1 min-w-5 h-5 px-1 rounded-full bg-[#EF4444] border-2 border-white text-white text-[10px] font-bold flex items-center justify-center">{unreadCount}</span>}
            </button>
            {/* Referral / Bell button */}
            <button
              type="button"
              aria-label={t('Bildirishnomalar')}
              onClick={() => {
                setActiveSubPage('referral-page');
                window.scrollTo({ top: 0, left: 0, behavior: 'instant' });
              }}
              className="w-10 h-10 flex items-center justify-center rounded-2xl bg-[#F8FAFC] hover:bg-[#EFF6FF] active:scale-90 transition cursor-pointer text-[#475569] border border-[#E2E8F0] shadow-sm"
            >
              <Bell className="w-5 h-5" />
            </button>
          </div>
        </div>
      </header>

      {/* ═══════════════════════════════════
          KOMPAKT KARUSEL (HAR 5 SEKUNDDA CHAPGA SURILIB O'TADI)
      ═══════════════════════════════════ */}
      <div className="px-4 sm:px-5 mb-4 sm:mb-5">
        <div className="relative rounded-[32px] overflow-hidden shadow-[0_18px_40px_rgba(37,99,235,0.16)] border border-[#DDEAFE] bg-slate-900 select-none">

          {/* Gorizontal suriluvchi lenta (translateX) — Cheksiz oldinga silliq aylanish */}
          <div
            className={`flex ${isTransitionEnabled ? 'transition-transform duration-700 ease-in-out' : ''}`}
            style={{ transform: `translateX(-${carouselIndex * 100}%)` }}
            onTransitionEnd={handleTransitionEnd}
          >

            {/* ── 1-SLAYD: VAZIFA BAJARIB TANGA OLING ── */}
            <div
              className="w-full shrink-0 px-4 sm:px-5 py-3.5 sm:py-4 flex items-center justify-between relative overflow-hidden h-[104px] sm:h-[112px]"
              style={{ background: 'linear-gradient(135deg, #1E40AF 0%, #3B82F6 100%)' }}
            >
              <div className="absolute -right-6 -top-6 w-24 h-24 rounded-full bg-white/10 pointer-events-none" />
              <div className="relative min-w-0 flex-1 mr-3">
                <h2 className="text-white font-extrabold text-[17px] sm:text-[19px] leading-tight">
                  {t('Vazifa bajarib tanga oling')}
                </h2>
                <p className="text-white/80 text-[11.5px] sm:text-[12.5px] mt-1 leading-tight truncate">
                  {t('Dars va testlarni bajarib darajangizni oshiring!')}
                </p>
              </div>
              <div className="relative flex items-center justify-center w-11 h-11 sm:w-12 sm:h-12 rounded-2xl bg-white/15 border border-white/20 shrink-0 shadow-inner">
                <Zap className="w-6 h-6 text-[#FDE047]" strokeWidth={2.3} />
              </div>
            </div>

            {/* ── 2-SLAYD: PREMIUM OBUNA REKLAMA (NARXSIZ) ── */}
            <div
              className="w-full shrink-0 px-4 sm:px-5 py-3.5 sm:py-4 flex items-center justify-between relative overflow-hidden h-[104px] sm:h-[112px] cursor-pointer"
              style={{ background: 'linear-gradient(135deg, #4C1D95 0%, #6D28D9 50%, #7C3AED 100%)' }}
              onClick={() => onNavigatePremium && onNavigatePremium()}
            >
              <div className="absolute -right-6 -bottom-6 w-24 h-24 rounded-full bg-amber-400/10 pointer-events-none" />
              <div className="relative min-w-0 flex-1 mr-3">
                <div className="inline-flex items-center gap-1 text-amber-300 text-[10px] font-bold uppercase tracking-wider">
                  <Crown className="w-3 h-3" />
                  <span>{t('Premium Obuna')}</span>
                </div>
                <h2 className="text-white font-bold text-[15px] sm:text-[16px] leading-tight mt-0.5">
                  {t('Barcha dars va testlarni oching!')}
                </h2>
                <p className="text-white/80 text-[11px] sm:text-[12px] leading-tight mt-1 truncate">
                  {t('Cheksiz imkoniyatlar va maxsus materiallar')}
                </p>
              </div>
              <div className="relative flex items-center justify-center w-11 h-11 sm:w-12 sm:h-12 rounded-2xl bg-amber-400/20 border border-amber-300/40 shrink-0 shadow-md">
                <Crown className="w-6 h-6 text-amber-300" strokeWidth={2.2} />
              </div>
            </div>

            {/* ── 3-SLAYD: PROMO KOD ── */}
            <button
              type="button"
              onPointerDown={(event) => {
                promoTapRef.current = { x: event.clientX, y: event.clientY, moved: false };
              }}
              onPointerMove={(event) => {
                const start = promoTapRef.current;
                if (!start) return;
                if (Math.abs(event.clientX - start.x) > 12 || Math.abs(event.clientY - start.y) > 12) {
                  start.moved = true;
                }
              }}
              onClick={() => {
                const start = promoTapRef.current;
                promoTapRef.current = null;
                if (start?.moved) return;
                onNavigatePremium?.({ planId: '1oy', promoCode: 'TARIXIY29' });
              }}
              className="w-full shrink-0 px-4 sm:px-5 py-3.5 sm:py-4 flex items-center text-left relative overflow-hidden h-[104px] sm:h-[112px] cursor-pointer border-0"
              style={{ background: 'linear-gradient(135deg, #B45309 0%, #D97706 50%, #EA580C 100%)' }}
            >
              <div className="absolute -right-6 -top-6 w-24 h-24 rounded-full bg-white/10 pointer-events-none" />
              <div className="relative min-w-0 flex-1 mr-2">
                <div className="text-amber-200 text-[10px] font-bold uppercase tracking-wider">
                  {t("Birinchi 50 o'quvchiga!")}
                </div>
                <div className="text-white font-black text-[14px] sm:text-[15.5px] leading-tight mt-0.5">
                  {t("1 oy: 29 000 so'm")}
                </div>
                <div className="flex items-center gap-1.5 mt-1">
                  <span className="text-[11px] text-white/85">{t('Kod:')}</span>
                  <span className="px-2 py-0.5 bg-black/25 border border-white/20 rounded font-mono font-bold text-[10.5px] text-yellow-300">
                    TARIXIY29
                  </span>
                </div>
              </div>
            </button>

            {/* ── 4-SLAYD: DO'STLARNI TAKLIF QIL ── */}
            <div
              onClick={() => {
                setActiveSubPage('referral-page');
                setShowFriendsList(false);
                window.scrollTo({ top: 0, left: 0, behavior: 'instant' });
              }}
              className="w-full shrink-0 px-4 sm:px-5 py-3.5 sm:py-4 flex items-center justify-between relative overflow-hidden h-[104px] sm:h-[112px] cursor-pointer"
              style={{ background: 'linear-gradient(135deg, #0F766E 0%, #0D9488 50%, #14B8A6 100%)' }}
            >
              <div className="absolute -right-6 -bottom-6 w-24 h-24 rounded-full bg-white/10 pointer-events-none" />
              <div className="relative min-w-0 flex-1 mr-2">
                <div className="text-white font-extrabold text-[14px] sm:text-[15.5px] leading-tight truncate">
                  {t('DO‘STLARNI TAKLIF QIL')}
                </div>
                <div className="text-teal-100 text-[11px] font-medium leading-tight mt-1">
                  {t('Do‘stlarni taklif qilib 100 tanga olasiz')}
                </div>
                <div className="inline-flex items-center text-emerald-200 font-bold text-[11.5px] mt-0.5">
                  <span>• {t('Siz: +100 tanga olasiz')}</span>
                </div>
              </div>
              <div className="relative shrink-0">
                <button
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation();
                    setActiveSubPage('referral-page');
                    setShowFriendsList(false);
                    window.scrollTo({ top: 0, left: 0, behavior: 'instant' });
                  }}
                  className="px-2.5 py-2 rounded-xl bg-white active:scale-95 text-[#0F766E] font-bold text-[10.5px] sm:text-[11.5px] shadow-sm transition-all cursor-pointer border border-teal-200"
                >
                  <span>{t('DO‘STLARNI TAKLIF QIL')}</span>
                </button>
              </div>
            </div>

            {/* ── 5-SLAYD (1-SLAYDNING KLONI: CHEKSIZ CHAPGA O'TISH UCHUN) ── */}
            <div
              className="w-full shrink-0 px-4 sm:px-5 py-3.5 sm:py-4 flex items-center justify-between relative overflow-hidden h-[104px] sm:h-[112px]"
              style={{ background: 'linear-gradient(135deg, #1E40AF 0%, #3B82F6 100%)' }}
            >
              <div className="absolute -right-6 -top-6 w-24 h-24 rounded-full bg-white/10 pointer-events-none" />
              <div className="relative min-w-0 flex-1 mr-3">
                <h2 className="text-white font-extrabold text-[17px] sm:text-[19px] leading-tight">
                  {t('Vazifa bajarib tanga oling')}
                </h2>
                <p className="text-white/80 text-[11.5px] sm:text-[12.5px] mt-1 leading-tight truncate">
                  {t('Dars va testlarni bajarib darajangizni oshiring!')}
                </p>
              </div>
              <div className="relative flex items-center justify-center w-11 h-11 sm:w-12 sm:h-12 rounded-2xl bg-white/15 border border-white/20 shrink-0 shadow-inner">
                <Zap className="w-6 h-6 text-[#FDE047]" strokeWidth={2.3} />
              </div>
            </div>

          </div>

          {/* ── INDIKATORLAR (4 TA NUQTA) ── */}
          <div className="absolute bottom-2 left-1/2 -translate-x-1/2 flex items-center gap-1 z-20">
            {[0, 1, 2, 3].map((idx) => {
              const isActive = (carouselIndex % 4) === idx;
              return (
                <button
                  key={idx}
                  type="button"
                  aria-label={t('Slayd {slide}', { slide: idx + 1 })}
                  onClick={() => {
                    setIsTransitionEnabled(true);
                    setCarouselIndex(idx);
                  }}
                  className={`h-1 rounded-full transition-all duration-300 cursor-pointer ${isActive ? 'w-4 bg-white shadow-sm' : 'w-1 bg-white/40 hover:bg-white/60'
                    }`}
                />
              );
            })}
          </div>

        </div>
      </div>

      {/* ═══════════════════════════════════
          3 TA ASOSIY TUGMA (Referal, Magazin, Saqlangan)
      ═══════════════════════════════════ */}
      <div className="px-4 sm:px-5 mb-5 sm:mb-6">
        <div className="grid grid-cols-3 gap-2 sm:gap-3">

          {/* 1. Referal (Do'st taklif qilish) */}
          <button
            type="button"
            onClick={() => {
              setActiveSubPage('referral-page');
              setShowFriendsList(false);
              window.scrollTo({ top: 0, left: 0, behavior: 'instant' });
            }}
            className="py-3 sm:py-4 px-2 sm:px-3 rounded-[22px] bg-white hover:bg-[#F8FAFC] border border-[#E2E8F0] hover:border-[#F59E0B]/40 active:scale-[0.98] transition-all flex flex-col items-center justify-center text-center cursor-pointer shadow-[0_10px_20px_rgba(15,23,42,0.04)] group"
          >
            <div className="w-10 h-10 sm:w-11 sm:h-11 rounded-2xl bg-gradient-to-br from-[#FFF7ED] to-[#FFEDD5] border border-[#FED7AA] flex items-center justify-center mb-1.5 sm:mb-2 text-[#EA580C] group-hover:scale-110 transition-transform shadow-sm">
              <Users className="w-4 h-4 sm:w-5 sm:h-5" />
            </div>
            <span className="text-[10px] sm:text-xs font-bold text-[#1E293B] leading-tight">{t('Referal')}</span>
          </button>

          {/* 2. Magazin */}
          <button
            type="button"
            onClick={() => {
              setActiveSubPage('magazin');
              window.scrollTo({ top: 0, left: 0, behavior: 'instant' });
            }}
            className="py-3 sm:py-4 px-2 sm:px-3 rounded-[22px] bg-white hover:bg-[#F8FAFC] border border-[#E2E8F0] hover:border-[#FBBF24]/50 active:scale-[0.98] transition-all flex flex-col items-center justify-center text-center cursor-pointer shadow-[0_10px_20px_rgba(15,23,42,0.04)] group"
          >
            <div className="w-10 h-10 sm:w-11 sm:h-11 rounded-2xl bg-gradient-to-br from-[#FEF3C7] to-[#FDE68A] border border-[#FCD34D] flex items-center justify-center mb-1.5 sm:mb-2 text-[#D97706] group-hover:scale-110 transition-transform shadow-sm">
              <ShoppingBag className="w-4 h-4 sm:w-5 sm:h-5" />
            </div>
            <span className="text-[10px] sm:text-xs font-bold text-[#1E293B] leading-tight">{t('Magazin')}</span>
          </button>

          {/* 3. Saqlangan */}
          <button
            type="button"
            onClick={() => {
              setActiveSubPage('saqlangan');
              window.scrollTo({ top: 0, left: 0, behavior: 'instant' });
            }}
            className="py-3 sm:py-4 px-2 sm:px-3 rounded-[22px] bg-white hover:bg-[#F8FAFC] border border-[#E2E8F0] hover:border-[#38BDF8]/50 active:scale-[0.98] transition-all flex flex-col items-center justify-center text-center cursor-pointer shadow-[0_10px_20px_rgba(15,23,42,0.04)] group"
          >
            <div className="w-10 h-10 sm:w-11 sm:h-11 rounded-2xl bg-gradient-to-br from-[#F0F9FF] to-[#E0F2FE] border border-[#BAE6FD] flex items-center justify-center mb-1.5 sm:mb-2 text-[#0284C7] group-hover:scale-110 transition-transform shadow-sm">
              <Bookmark className="w-4 h-4 sm:w-5 sm:h-5" />
            </div>
            <span className="text-[10px] sm:text-xs font-bold text-[#1E293B] leading-tight">{t('Saqlangan')}</span>
          </button>

        </div>
      </div>

      {/* ═══════════════════════════════════
          4 TA BUTTON (KATTA VA CHIROYLI DIZAYN)
      ═══════════════════════════════════ */}
      <div className="px-4 sm:px-5 space-y-3.5 sm:space-y-4">
        {FOUR_BUTTONS.map((btn) => {
          const Icon = btn.IconComponent;
          return (
            <button
              key={btn.id}
              type="button"
              onClick={() => {
                if (btn.id === 'calendar') {
                  onNavigateActivity?.(btn.path);
                  return;
                }
                if (btn.id === 'quiz') {
                  onNavigateQuiz?.(btn.path);
                  return;
                }
                setActiveSubPage(btn.path);
                window.scrollTo({ top: 0, left: 0, behavior: 'instant' });
              }}
              className="w-full min-h-[110px] sm:min-h-[118px] rounded-[30px] p-4 sm:p-5 text-left relative overflow-hidden flex items-center justify-between transition-all duration-200 active:scale-[0.98] cursor-pointer group border border-white/15"
              style={{
                background: btn.gradient,
                color: btn.textColor,
                boxShadow: `0 18px 34px ${btn.glow}`,
              }}
            >
              <div className="absolute inset-0 pointer-events-none bg-[radial-gradient(circle_at_top_left,_rgba(255,255,255,0.40),_transparent_38%)]" />
              <div className="absolute -right-8 -top-8 h-28 w-28 rounded-full bg-white/10 blur-2xl" />
              <div className="absolute -left-6 bottom-0 h-20 w-20 rounded-full bg-black/10 blur-2xl" />

              <div className="relative z-10 flex items-center gap-3.5 sm:gap-4 min-w-0">
                <div
                  className="flex h-12 w-12 sm:h-14 sm:w-14 items-center justify-center rounded-[20px] shrink-0 shadow-inner"
                  style={{
                    background: 'rgba(255,255,255,0.18)',
                    border: '1px solid rgba(255,255,255,0.18)',
                    backdropFilter: 'blur(8px)',
                  }}
                >
                  <Icon className="h-5 w-5 sm:h-6 sm:w-6 text-white" strokeWidth={2.4} />
                </div>

                <div className="min-w-0">
                  <h3 className="font-black text-[18px] sm:text-[21px] tracking-[0.08em] uppercase truncate select-none leading-none text-white">
                    {t(btn.title)}
                  </h3>
                </div>
              </div>

              <div
                className="relative z-10 flex h-11 w-11 sm:h-12 sm:w-12 items-center justify-center rounded-2xl shrink-0 transition-transform duration-200 group-hover:translate-x-1 group-hover:scale-105"
                style={{
                  backgroundColor: 'rgba(255,255,255,0.18)',
                  border: '1px solid rgba(255,255,255,0.16)',
                  backdropFilter: 'blur(10px)',
                }}
              >
                <ArrowUpRight className="h-5 w-5 sm:h-6 sm:w-6 text-white" strokeWidth={2.6} />
              </div>
            </button>
          );
        })}
      </div>

      {/* ═══════════════════════════════════
          MODAL: REFERAL (DO'ST TAKLIF QILISH)
      ═══════════════════════════════════ */}
      {isReferralModalOpen && (
        <div className="fixed inset-0 z-[200] bg-black/50 backdrop-blur-sm flex items-end sm:items-center justify-center p-0 sm:p-4">
          <div className="w-full sm:max-w-sm bg-white border-t sm:border border-[#E2E8F0] rounded-t-3xl sm:rounded-3xl p-5 sm:p-6 shadow-2xl animate-in fade-in slide-in-from-bottom-4 sm:zoom-in-95 duration-200">
            <div className="flex items-center justify-between mb-3 sm:mb-4">
              <div className="flex items-center gap-2.5">
                <div className="w-7 h-7 sm:w-8 sm:h-8 rounded-lg sm:rounded-xl bg-[#FFF7ED] flex items-center justify-center text-[#EA580C]">
                  <Gift className="w-3.5 h-3.5 sm:w-4 sm:h-4" />
                </div>
                <h3 className="text-base sm:text-lg font-bold text-[#0F172A]">{t("Do'st taklif qilish")}</h3>
              </div>
              <button
                type="button"
                onClick={() => setIsReferralModalOpen(false)}
                className="w-7 h-7 sm:w-8 sm:h-8 rounded-full bg-[#F1F5F9] flex items-center justify-center text-[#64748B] hover:text-[#0F172A] cursor-pointer"
              >
                <X className="w-3.5 h-3.5 sm:w-4 sm:h-4" />
              </button>
            </div>

            <p className="text-[11px] sm:text-xs text-[#64748B] leading-relaxed mb-4 sm:mb-5">
              {t("Do'stlaringizga o'z taklif havolangizni yuboring. Ular ro'yxatdan o'tganda ikkingizga ham")} <strong className="text-[#D97706]">+100 XP</strong> {t('beriladi!')}
            </p>

            {/* Havola nusxalash qatori */}
            <div className="p-2.5 sm:p-3 bg-[#F8FAFC] border border-[#E2E8F0] rounded-xl sm:rounded-2xl flex items-center justify-between gap-2 mb-3 sm:mb-4">
              <span className="text-[10px] sm:text-xs font-semibold text-[#0F172A] truncate min-w-0">
                https://tarixiy.uz/ref/{referralCode}
              </span>
              <button
                type="button"
                onClick={handleCopyReferral}
                className="px-2.5 sm:px-3 py-1.5 rounded-lg sm:rounded-xl bg-[#E8B84B] hover:bg-[#D4A437] text-[#0C0F18] text-[10px] sm:text-xs font-bold transition flex items-center gap-1 shrink-0 cursor-pointer shadow-sm"
              >
                {copied ? <Check className="w-3 h-3 sm:w-3.5 sm:h-3.5" /> : <Copy className="w-3 h-3 sm:w-3.5 sm:h-3.5" />}
                <span>{copied ? t('Nusxalandi') : t('Nusxalash')}</span>
              </button>
            </div>

            <button
              type="button"
              onClick={() => setIsReferralModalOpen(false)}
              className="w-full py-2.5 sm:py-3 rounded-xl bg-[#F1F5F9] text-[#1E293B] text-[11px] sm:text-xs font-bold hover:bg-[#E2E8F0] transition cursor-pointer"
            >
              {t('Yopish')}
            </button>
          </div>
        </div>
      )}

    </div>
  );
}
