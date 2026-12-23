import React, {
  useCallback,
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
  useSyncExternalStore,
} from 'react';
import { createPortal } from 'react-dom';
import {
  ArrowLeft,
  Settings,
  Bookmark,
  ChevronLeft,
  ChevronRight,
  ChevronDown,
  Sun,
  X,
  CircleHelp,
} from 'lucide-react';
import {
  getProgress,
  saveProgress,
  getSettings,
  saveSettings,
} from '../lib/readerStorage';
import {
  addHighlight,
  getCachedHighlights,
  getHighlightsSnapshot,
  loadAll,
  migrateLegacyHighlights,
  removeHighlight,
  setHighlightColor as updateHighlightColor,
  subscribeToHighlights,
  updateHighlightPosition,
  normalizeHighlightColor,
} from '../lib/highlights';
import { normalizeLessonText } from '../lib/lessonText';
import { syllabify } from '../lib/uzbekSyllabify';
import { useLanguage } from '../lib/language';
import { qoshFaollik } from '../lib/faollik';
import { paginate } from '../lib/readingPagination';

/* ═══════════════════════════════════════ CONSTANTS ═══════════════════════════════════════ */

const PAD_X = 20;
const JUSTIFY_TEXT = true;

const ORANGE = '#E8650A';
const YELLOW = '#F2A100';
const SLIDER_ORANGE = '#FF9442';
const SANS = 'Inter, system-ui, -apple-system, "Segoe UI", Roboto, sans-serif';

const FONT_SIZES = [15, 16.5, 18, 20, 22.5];

const FONTS = [
  { name: 'Noto Serif', family: '"Noto Serif", Georgia, serif', type: 'serif' },
  { name: 'Lora', family: '"Lora", Georgia, serif', type: 'serif' },
  { name: 'Merriweather', family: '"Merriweather", Georgia, serif', type: 'serif' },
  { name: 'Georgia', family: 'Georgia, "Times New Roman", serif', type: 'serif' },
  { name: 'Inter', family: '"Inter", system-ui, sans-serif', type: 'sans-serif' },
];

const BG_THEMES = [
  { id: 'white', bg: '#FFFFFF', text: '#000000', label: 'Oq' },
  { id: 'cream', bg: '#F4ECD8', text: '#3B2F20', label: 'Krem' },
  { id: 'gray', bg: '#4A4A4A', text: '#E8E8E8', label: 'Kulrang' },
  { id: 'black', bg: '#121212', text: '#D6D6D6', label: 'Qora' },
];

/* ═══════════════════════════════════════ HELPERS ═══════════════════════════════════════ */

function normalizeContent(content) {
  const normalized = normalizeLessonText(content);
  return normalized ? normalized.split(/\n\n+/) : [];
}

function normalizeHighlightKey(color) {
  return normalizeHighlightColor(color);
}

function getMarkerStyle(color) {
  const varValue = getHighlightBackground(color);
  return {
    color: 'inherit',
    background: `linear-gradient(transparent 8%, ${varValue} 8%, ${varValue} 92%, transparent 92%)`,
    borderRadius: 3,
    padding: '0 0.12em',
    margin: '0 -0.12em',
    WebkitBoxDecorationBreak: 'clone',
    boxDecorationBreak: 'clone',
  };
}

function mergeRanges(ranges) {
  const sorted = ranges
    .map((range) => ({ ...range, start: Math.max(0, range.start), end: Math.max(range.start, range.end) }))
    .sort((a, b) => a.start - b.start || b.end - a.end);
  const merged = [];
  sorted.forEach((range) => {
    const previous = merged[merged.length - 1];
    if (!previous) {
      merged.push({ ...range });
      return;
    }
    if (range.start <= previous.end) {
      if (range.end > previous.end) previous.end = range.end;
      if (!previous.id && range.id) previous.id = range.id;
      return;
    }
    merged.push({ ...range });
  });
  return merged;
}

function overlayHighlightRanges(ranges) {
  const boundaries = new Set([0]);
  ranges.forEach((range) => {
    boundaries.add(range.start);
    boundaries.add(range.end);
  });
  const points = Array.from(boundaries).sort((a, b) => a - b);
  const segments = [];
  for (let index = 0; index < points.length - 1; index += 1) {
    const start = points[index];
    const end = points[index + 1];
    if (end <= start) continue;
    const covering = ranges.filter((range) => range.start <= start && range.end >= end);
    if (!covering.length) continue;
    const top = covering[covering.length - 1];
    segments.push({ start, end, color: top.color, id: top.id });
  }
  return segments.sort((a, b) => a.start - b.start);
}

function mergeSameColorSegments(text, segments) {
  const sorted = segments.slice().sort((a, b) => a.start - b.start);
  const merged = [];
  sorted.forEach((segment) => {
    const previous = merged[merged.length - 1];
    if (!previous) {
      merged.push({ ...segment });
      return;
    }
    const sameColor = normalizeHighlightKey(previous.color) === normalizeHighlightKey(segment.color);
    if (!sameColor) {
      merged.push({ ...segment });
      return;
    }
    const gap = text.slice(previous.end, segment.start);
    if (segment.start <= previous.end || /^[\s.,;!?:"'“”‘’()[\]{}…\-–—]*$/u.test(gap)) {
      previous.end = Math.max(previous.end, segment.end);
      if (!previous.id && segment.id) previous.id = segment.id;
    } else {
      merged.push({ ...segment });
    }
  });
  return merged;
}

const IMAGE_MARKER_LINE_PATTERN = /^\[rasm(\d+)\]$/i;

function getImageUrl(block) {
  const url = typeof block.url === 'string' ? block.url.trim() : '';
  return url || (typeof block.qiymat === 'string' ? block.qiymat.trim() : '');
}

function getImageKey(block, imageIndex) {
  const key = block.kalit ?? imageIndex;
  const numericKey = Number(key);
  return String(Number.isInteger(numericKey) ? numericKey : key).trim();
}

function createImageGroup(imageBlocks, imagesStatus, includeEmptyAnchors = false) {
  const entries = imageBlocks.map(({ block, key }) => {
    const url = getImageUrl(block);
    return {
      key,
      url,
      izoh: block.izoh ? String(block.izoh).trim() : '',
    };
  });
  const images = entries.filter((image) => image.url && !imagesStatus[image.url]?.error);
  if (!images.length && !includeEmptyAnchors) return null;
  return {
    type: 'imageGroup',
    keys: entries.map((entry) => entry.key),
    images,
  };
}

/** Dars ma'lumotlarini ankerli rasm va matn paragraflariga ajratish */
function prepareLessonData(lesson, imagesStatus = {}, includeEmptyAnchors = false) {
  let blocks = lesson?.bloklar;
  if (!Array.isArray(blocks)) {
    blocks = lesson?.content ? [{ tur: 'matn', qiymat: lesson.content }] : [];
  }
  blocks = blocks.filter((block) => block && typeof block === 'object');

  const imageBlocks = new Map();
  const imageKeysByBlock = new Map();
  let imageIndex = 0;
  blocks.forEach((block) => {
    if (block.tur !== 'rasm') return;
    imageIndex += 1;
    const key = getImageKey(block, imageIndex);
    imageKeysByBlock.set(block, key);
    if (!imageBlocks.has(key)) imageBlocks.set(key, { block, key });
  });

  const anchoredKeys = new Set();
  const textBlocks = new Map();
  blocks.forEach((block, blockIndex) => {
    if (block.tur !== 'matn') return;
    const paragraphs = normalizeContent(block.qiymat).map((paragraph) => {
      const marker = paragraph.match(IMAGE_MARKER_LINE_PATTERN);
      if (marker) anchoredKeys.add(String(Number(marker[1])));
      return marker
        ? { marker: String(Number(marker[1])) }
        : { paragraph };
    });
    textBlocks.set(blockIndex, paragraphs);
  });

  const units = [];
  let globalWordIndex = 0;
  let paraCounter = 0;
  const usedKeys = new Set();

  const addTextParagraph = (paragraph, blockId, blockText, textStart) => {
    const segments = paragraph.match(/\*\*[^*]+\*\*|\*[^*]+\*|[^*]+/g) || [paragraph];
    let wordInPara = 0;
    const words = segments.flatMap((segment) => {
      const bold = segment.startsWith('**') && segment.endsWith('**');
      const italic = !bold && segment.startsWith('*') && segment.endsWith('*');
      const content = bold ? segment.slice(2, -2) : italic ? segment.slice(1, -1) : segment;
      let localChar = 0;
      return content.split(/\s+/).filter(Boolean).map((word) => {
        const paragraphOffset = Math.max(0, paragraph.indexOf(word, localChar));
        localChar = paragraphOffset + word.length;
        return {
          word,
          bold,
          italic,
          paraIndex: paraCounter,
          wordInPara: wordInPara++,
          globalWordIndex: globalWordIndex++,
          blockId,
          blockText,
          charStart: textStart + paragraphOffset,
          charEnd: textStart + paragraphOffset + word.length,
        };
      });
    });
    if (words.length) {
      units.push({ type: 'paragraph', paraIndex: paraCounter, blockId, blockText, text: paragraph, textStart, words });
      paraCounter += 1;
    }
  };

  blocks.forEach((block, blockIndex) => {
    if (block.tur === 'rasm') {
      const key = imageKeysByBlock.get(block);
      if (anchoredKeys.has(key)) return;
      const group = createImageGroup([{ block, key }], imagesStatus, includeEmptyAnchors);
      if (group) units.push({ type: 'imageAnchor', imageKey: key });
      return;
    }
    if (block.tur !== 'matn') return;

    const paragraphs = textBlocks.get(blockIndex) || [];
    const blockId = String(block.id || block.kalit || `text-${blockIndex}`).slice(0, 100);
    const blockText = normalizeLessonText(block.qiymat || '')
      .replace(/^\[rasm\d+\]$/gm, '')
      .replace(/\r?\n/g, ' ')
      .replace(/[ \t]+/g, ' ')
      .trim();
    let blockCharCursor = 0;
    for (let paragraphIndex = 0; paragraphIndex < paragraphs.length;) {
      const current = paragraphs[paragraphIndex];
      if (current.paragraph) {
        const paragraphText = current.paragraph.trim();
        const found = blockText.indexOf(paragraphText, blockCharCursor);
        const textStart = found >= 0 ? found : blockCharCursor;
        blockCharCursor = textStart + paragraphText.length + 2;
        addTextParagraph(paragraphText, blockId, blockText, textStart);
        paragraphIndex += 1;
        continue;
      }

      const consecutiveMarkers = [];
      while (paragraphIndex < paragraphs.length && paragraphs[paragraphIndex].marker) {
        consecutiveMarkers.push(paragraphs[paragraphIndex].marker);
        paragraphIndex += 1;
      }
      const anchoredImages = consecutiveMarkers
        .filter((key) => {
          if (usedKeys.has(key) || !imageBlocks.has(key)) return false;
          usedKeys.add(key);
          return true;
        })
        .map((key) => imageBlocks.get(key));
      anchoredImages.forEach((imageBlock) => {
        const group = createImageGroup([imageBlock], imagesStatus, includeEmptyAnchors);
        if (group) units.push({ type: 'imageAnchor', imageKey: imageBlock.key });
      });
    }
  });

  const textUnits = units.filter((unit) => (
    unit.type === 'paragraph' || unit.type === 'imageAnchor'
  ));
  const uniqueImages = Array.from(imageBlocks.values())
    .map(({ block, key }) => ({
      key,
      url: getImageUrl(block),
      izoh: block.izoh ? String(block.izoh).trim() : '',
    }))
    .filter((image) => image.url);

  return {
    lesson,
    units: textUnits,
    images: uniqueImages,
    totalWords: globalWordIndex,
  };
}

/** O'ziga xos id yaratish */
function uid() {
  return Date.now().toString(36) + Math.random().toString(36).slice(2, 7);
}

/* ═══════════════════════════════════════ COVER ═══════════════════════════════════════ */

function LessonCover({ lesson, theme }) {
  const sarlavha = lesson?.sarlavha || lesson?.title || '';
  const muqovaSarlavha = lesson?.muqova?.sarlavha || sarlavha;
  const sarlavhaQismlari = muqovaSarlavha.split(/(\*[^*]+\*)/g);
  return (
    <div style={{ position: 'relative', width: '100%', height: '100%', background: theme.bg }}>
      <div
        style={{
          position: 'absolute',
          left: 0, right: 0, top: '26%',
          textAlign: 'center',
          fontFamily: SANS,
          fontWeight: 800,
          color: theme.text,
        }}
      >
        <div style={{ fontSize: 'clamp(34px, 11vw, 48px)', letterSpacing: '-0.02em', lineHeight: 1.1 }}>
          {sarlavhaQismlari.map((part, index) => part.startsWith('*') && part.endsWith('*')
            ? <span key={index} style={{ color: ORANGE }}>{part.slice(1, -1)}</span>
            : <span key={index}>{part}</span>)}
        </div>
      </div>
      <div
        style={{
          position: 'absolute',
          left: 0, right: 0, bottom: 84,
          textAlign: 'center',
          fontFamily: SANS,
          fontWeight: 700,
          fontSize: 15,
          color: theme.text,
        }}
      >
        Tarix <span style={{ color: YELLOW }}>iy</span>
      </div>
    </div>
  );
}

/* ═══════════════════════════════════════ SETTINGS POPOVER ═══════════════════════════════════════ */

function SettingsPopover({ settings, onChange, theme, onClose }) {
  const { t } = useLanguage();
  const ref = useRef(null);
  const [fontListOpen, setFontListOpen] = useState(false);

  useEffect(() => {
    const handler = (e) => {
      if (
        ref.current &&
        !ref.current.contains(e.target) &&
        !e.target.closest('[data-settings-btn]')
      ) {
        onClose();
      }
    };
    document.addEventListener('pointerdown', handler);
    return () => document.removeEventListener('pointerdown', handler);
  }, [onClose]);

  const fsIdx = FONT_SIZES.indexOf(settings.fontSize);

  return (
    <div
      ref={ref}
      data-settings-popover
      onClick={(e) => e.stopPropagation()}
      onTouchStart={(e) => e.stopPropagation()}
      onTouchEnd={(e) => e.stopPropagation()}
      style={{
        position: 'absolute',
        top: 'calc(100% + 8px)',
        right: 8,
        width: 285,
        background: theme.bg,
        color: theme.text,
        border: `1px solid ${theme.text}22`,
        boxShadow: '0 12px 36px rgba(0,0,0,0.22)',
        borderRadius: 18,
        padding: 16,
        zIndex: 1000002,
        fontFamily: SANS,
        fontSize: 14,
        animation: 'readerPopIn 0.22s cubic-bezier(0.16, 1, 0.3, 1)',
        transformOrigin: 'top right',
      }}
    >
      {/* a) Yorug'lik */}
      <div style={{ marginBottom: 18 }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
          <Sun size={14} strokeWidth={2} />
          <input
            type="range"
            min="0" max="1" step="0.05"
            value={settings.brightness}
            onChange={(e) => onChange({ ...settings, brightness: parseFloat(e.target.value) })}
            style={{ flex: 1, accentColor: SLIDER_ORANGE }}
          />
          <Sun size={20} strokeWidth={2} />
        </div>
      </div>

      {/* b) Matn o'lchami */}
      <div style={{ marginBottom: 18, display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 12 }}>
        <button
          type="button"
          disabled={fsIdx <= 0}
          onClick={() => onChange({ ...settings, fontSize: FONT_SIZES[fsIdx - 1] })}
          style={{
            background: 'none', border: `1px solid ${theme.text}44`, borderRadius: 8,
            width: 44, height: 40, fontSize: 15, fontWeight: 700, cursor: 'pointer',
            color: fsIdx <= 0 ? `${theme.text}33` : theme.text,
          }}
        >A</button>
        <span style={{ fontSize: 13, opacity: 0.6 }}>{settings.fontSize}px</span>
        <button
          type="button"
          disabled={fsIdx >= FONT_SIZES.length - 1}
          onClick={() => onChange({ ...settings, fontSize: FONT_SIZES[fsIdx + 1] })}
          style={{
            background: 'none', border: `1px solid ${theme.text}44`, borderRadius: 8,
            width: 44, height: 40, fontSize: 20, fontWeight: 700, cursor: 'pointer',
            color: fsIdx >= FONT_SIZES.length - 1 ? `${theme.text}33` : theme.text,
          }}
        >A</button>
      </div>

      {/* c) Shrift */}
      <div style={{ marginBottom: 18 }}>
        <div
          onClick={() => setFontListOpen(!fontListOpen)}
          style={{
            display: 'flex', alignItems: 'center', justifyContent: 'space-between',
            cursor: 'pointer', padding: '6px 0',
          }}
        >
          <span style={{ fontWeight: 600 }}>{t('Shrift')}</span>
          <span style={{ display: 'flex', alignItems: 'center', gap: 4, opacity: 0.7 }}>
            {settings.fontFamily}
            <ChevronDown size={16} style={{ transform: fontListOpen ? 'rotate(180deg)' : 'none', transition: 'transform 0.2s' }} />
          </span>
        </div>
        {fontListOpen && (
          <div style={{ marginTop: 6, display: 'flex', flexDirection: 'column', gap: 2 }}>
            {FONTS.map((f) => (
              <button
                key={f.name}
                type="button"
                onClick={() => { onChange({ ...settings, fontFamily: f.name }); setFontListOpen(false); }}
                style={{
                  background: settings.fontFamily === f.name ? `${SLIDER_ORANGE}22` : 'transparent',
                  border: 'none', textAlign: 'left', padding: '7px 10px', borderRadius: 8,
                  fontFamily: f.family, fontSize: 15, cursor: 'pointer', color: theme.text,
                  fontWeight: settings.fontFamily === f.name ? 700 : 400,
                }}
              >
                {f.name}{f.type === 'sans-serif' ? ' (sans)' : ''}
              </button>
            ))}
          </div>
        )}
      </div>

      {/* d) Fon rangi */}
      <div style={{ marginBottom: 18, display: 'flex', justifyContent: 'center', gap: 12 }}>
        {BG_THEMES.map((themeOption) => (
          <button
            key={themeOption.id}
            type="button"
            onClick={() => onChange({ ...settings, bgTheme: themeOption.id, autoTheme: false })}
            aria-label={t(themeOption.label)}
            style={{
              width: 40, height: 40, borderRadius: '50%',
              background: themeOption.bg,
              border: settings.bgTheme === themeOption.id ? `3px solid ${SLIDER_ORANGE}` : `2px solid ${theme.text}33`,
              cursor: 'pointer',
              display: 'flex', alignItems: 'center', justifyContent: 'center',
              fontSize: 16, color: themeOption.text,
            }}
          >
            {settings.bgTheme === themeOption.id ? '✓' : ''}
          </button>
        ))}
      </div>

      {/* e) Avto */}
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
        <span style={{ fontSize: 13 }}>{t('Telefon rejimiga moslash')}</span>
        <button
          type="button"
          onClick={() => onChange({ ...settings, autoTheme: !settings.autoTheme })}
          style={{
            width: 44, height: 24, borderRadius: 12, border: 'none', cursor: 'pointer',
            background: settings.autoTheme ? SLIDER_ORANGE : `${theme.text}33`,
            position: 'relative', transition: 'background 0.2s',
          }}
        >
          <div style={{
            width: 18, height: 18, borderRadius: '50%', background: '#fff',
            position: 'absolute', top: 3,
            left: settings.autoTheme ? 23 : 3,
            transition: 'left 0.2s',
          }} />
        </button>
      </div>
    </div>
  );
}

/* ═══════════════════════════════════════ PROGRESS SLIDER ═══════════════════════════════════════ */

function ProgressSlider({ screenIndex, totalScreens, lessonCoverIndices = [], theme, onSeek }) {
  const trackRef = useRef(null);
  const [dragging, setDragging] = useState(false);

  const ratio = totalScreens > 1 ? screenIndex / (totalScreens - 1) : 0;

  const getIndexFromPos = (clientX) => {
    if (!trackRef.current) return 0;
    const rect = trackRef.current.getBoundingClientRect();
    const pct = Math.max(0, Math.min(1, (clientX - rect.left) / rect.width));
    return Math.round(pct * (totalScreens - 1));
  };

  const onPointerDown = (e) => {
    if (!trackRef.current) return;
    e.preventDefault();
    e.stopPropagation();
    setDragging(true);
    trackRef.current.setPointerCapture(e.pointerId);
    onSeek(getIndexFromPos(e.clientX));
  };

  const onPointerMove = (e) => {
    if (!dragging) return;
    e.stopPropagation();
    onSeek(getIndexFromPos(e.clientX));
  };

  const onPointerUp = (e) => {
    e.stopPropagation();
    setDragging(false);
  };

  const onPointerCancel = (e) => {
    e.stopPropagation();
    setDragging(false);
  };

  return (
    <div
      style={{
        display: 'flex',
        alignItems: 'center',
        flex: 1,
        width: '100%',
        padding: '0 4px',
        touchAction: 'none',
        userSelect: 'none',
      }}
    >
      <div
        ref={trackRef}
        onPointerDown={onPointerDown}
        onPointerMove={onPointerMove}
        onPointerUp={onPointerUp}
        onPointerCancel={onPointerCancel}
        style={{
          flex: 1,
          height: 28,
          position: 'relative',
          cursor: 'pointer',
          display: 'flex',
          alignItems: 'center',
          touchAction: 'none',
        }}
      >
        <div
          style={{
            position: 'absolute',
            left: 0,
            right: 0,
            top: '50%',
            transform: 'translateY(-50%)',
            height: 3,
            borderRadius: 1.5,
            background: `${theme.text}26`,
          }}
        />

        <div
          style={{
            position: 'absolute',
            left: 0,
            top: '50%',
            transform: 'translateY(-50%)',
            height: 3,
            borderRadius: 1.5,
            width: `${ratio * 100}%`,
            background: SLIDER_ORANGE,
          }}
        />

        {lessonCoverIndices.map((ci) => {
          const dotRatio = totalScreens > 1 ? ci / (totalScreens - 1) : 0;
          const isPast = screenIndex >= ci;
          return (
            <div
              key={ci}
              onClick={(e) => {
                e.stopPropagation();
                onSeek(ci);
              }}
              style={{
                position: 'absolute',
                left: `${dotRatio * 100}%`,
                top: '50%',
                transform: 'translate(-50%, -50%)',
                width: 16,
                height: 16,
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                zIndex: 2,
                cursor: 'pointer',
              }}
            >
              <div
                style={{
                  width: 4,
                  height: 4,
                  borderRadius: '50%',
                  background: isPast ? SLIDER_ORANGE : `${theme.text}44`,
                  transition: 'background 0.15s ease',
                }}
              />
            </div>
          );
        })}

        <div
          style={{
            position: 'absolute',
            left: `${ratio * 100}%`,
            top: '50%',
            transform: 'translate(-50%, -50%)',
            width: 16,
            height: 16,
            borderRadius: '50%',
            background: SLIDER_ORANGE,
            zIndex: 3,
            boxShadow: '0 1px 3px rgba(0,0,0,0.25)',
            pointerEvents: 'none',
          }}
        />
      </div>
    </div>
  );
}

/* ═══════════════════════════════════════ SAVE SELECTION BUTTON ═══════════════════════════════════════ */

const HIGHLIGHT_COLORS = {
  yellow: { label: 'Sariq', background: 'rgba(255, 224, 102, 0.68)' },
  green: { label: 'Yashil', background: 'rgba(134, 239, 172, 0.68)' },
  blue: { label: 'Moviy', background: 'rgba(147, 197, 253, 0.68)' },
};

function getHighlightBackground(color) {
  const normalized = typeof color === 'string' ? normalizeHighlightColor(color) : 'sariq';
  if (/^#[0-9a-f]{3,6}$/i.test(normalized)) return normalized;
  return HIGHLIGHT_COLORS[normalized]?.background
    || HIGHLIGHT_COLORS.yellow.background;
}

function SaveButton({ position, color, onColorChange, onSave, onClose }) {
  const { t } = useLanguage();
  if (!position) return null;
  const left = Math.max(8, Math.min(window.innerWidth - 238, position.x));
  const top = position.y > 82
    ? position.y - 58
    : position.y + 12;
  return (
    <div
      onMouseDown={(event) => event.preventDefault()}
      onTouchStart={(event) => event.stopPropagation()}
      onTouchEnd={(event) => event.stopPropagation()}
      style={{
        position: 'fixed',
        left,
        top: Math.max(8, top),
        zIndex: 1000001,
        width: 230,
        background: '#FFFFFF',
        border: '1px solid rgba(15,23,42,0.10)',
        borderRadius: 14,
        padding: 7,
        boxSizing: 'border-box',
        boxShadow: '0 12px 32px rgba(15,23,42,0.22)',
        display: 'flex',
        alignItems: 'center',
        gap: 6,
        fontFamily: SANS,
      }}
    >
      {Object.entries(HIGHLIGHT_COLORS).map(([key, option]) => (
        <button
          key={key}
          type="button"
          onClick={() => onColorChange(key)}
          aria-label={option.label}
          style={{
            width: 30,
            height: 30,
            borderRadius: 9,
            border: color === key ? '2px solid #0F172A' : '1px solid rgba(15,23,42,0.08)',
            background: option.background,
            cursor: 'pointer',
            flexShrink: 0,
          }}
        />
      ))}
      <button
        type="button"
        onClick={onSave}
        style={{
          height: 36,
          flex: 1,
          border: 'none',
          borderRadius: 9,
          background: SLIDER_ORANGE,
          color: '#FFFFFF',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
          gap: 5,
          fontSize: 12,
          fontWeight: 800,
          cursor: 'pointer',
        }}
      >
        <Bookmark size={15} />
        {t('Saqlash')}
      </button>
      <button
        type="button"
        onClick={onClose}
        aria-label={t('Yopish')}
        style={{ width: 28, height: 28, border: 'none', background: 'transparent', color: '#64748B', cursor: 'pointer', padding: 4 }}
      >
        <X size={16} />
      </button>
    </div>
  );
}

/* ═══════════════════════════════════════ ERROR BOUNDARY ═══════════════════════════════════════ */

class ErrorBoundary extends React.Component {
  constructor(props) { super(props); this.state = { hasError: false }; }
  static getDerivedStateFromError() { return { hasError: true }; }
  componentDidCatch(error, info) {
    console.error('BookReader xatosi:', error, info);
  }
  render() {
    if (this.state.hasError) {
      return (
        <div style={{
          position: 'fixed', inset: 0, background: '#fff', display: 'flex',
          alignItems: 'center', justifyContent: 'center', fontFamily: SANS,
          fontSize: 16, color: '#333', zIndex: 999999,
        }}>
          Xatolik yuz berdi
        </div>
      );
    }
    return this.props.children;
  }
}

/* ═══════════════════════════════════════ MAIN: BookReader ═══════════════════════════════════════ */

export default function BookReader({ level, lessons, onClose, onFinish, ...props }) {
  return (
    <ErrorBoundary>
      <BookReaderInner
        level={level}
        lessons={lessons}
        onClose={onClose}
        onFinish={onFinish}
        {...props}
      />
    </ErrorBoundary>
  );
}

function BookReaderInner({ level, lessons, onClose, onFinish, ...props }) {
  const { language, t } = useLanguage();
  const areaRef = useRef(null);
  const columnViewportRef = useRef(null);
  const columnContentRef = useRef(null);
  const columnPageRef = useRef(0);
  const columnLayoutRef = useRef({ pageCount: 1, pageStarts: [0], lessonIndex: null });
  const pendingWordRef = useRef(null);
  const touchRef = useRef(null);
  const debounceRef = useRef(null);
  const lastTouchTimeRef = useRef(0);
  const lastReadingInteractionRef = useRef(0);
  const pendingReadingSecondsRef = useRef(0);
  const readingFlushInFlightRef = useRef(false);
  const readingFlushRequestedRef = useRef(false);
  const readingFlushCallbackRef = useRef(null);
  const retryReadingFlushAtRef = useRef(0);

  useEffect(() => {
    lastReadingInteractionRef.current = Date.now();
  }, []);

  // ─── Settings ───
  const [settings, setSettings] = useState(() => getSettings());
  const theme = useMemo(() => BG_THEMES.find((t) => t.id === settings.bgTheme) || BG_THEMES[0], [settings.bgTheme]);
  const fontObj = useMemo(() => FONTS.find((f) => f.name === settings.fontFamily) || FONTS[0], [settings.fontFamily]);

  // ─── Darslar ro'yxatini aniqlash (umumiy shablon) ───
  const darslar = useMemo(() => {
    if (level && Array.isArray(level.darslar)) return level.darslar;
    if (Array.isArray(lessons)) return lessons;
    if (props.lesson) {
      return [{
        id: props.lesson.id || '1',
        fan: props.lesson.type || props.lesson.fan || 'jahon',
        sarlavha: props.lesson.title || props.lesson.sarlavha || 'Dars',
        bloklar: [{ tur: 'matn', qiymat: props.content || '' }],
      }];
    }
    return [];
  }, [level, lessons, props.lesson, props.content]);

  const levelId = level?.id || 1;

  // ─── Rasmlarni oldindan yuklash va holatini kuzatish ───
  const [imagesStatus, setImagesStatus] = useState({});

  useEffect(() => {
    const urls = [];
    darslar.forEach((d) => {
      (d.bloklar || []).forEach((b) => {
        const url = b.tur === 'rasm' ? getImageUrl(b) : '';
        if (url) urls.push(url);
      });
    });

    if (urls.length === 0) return;

    let isMounted = true;
    urls.forEach((url) => {
      const img = new Image();
      img.src = url;
      img.onload = () => {
        if (!isMounted) return;
        setImagesStatus((prev) => ({
          ...prev,
          [url]: { loaded: true, error: false, width: img.naturalWidth, height: img.naturalHeight },
        }));
      };
      img.onerror = () => {
        if (!isMounted) return;
        setImagesStatus((prev) => ({
          ...prev,
          [url]: { loaded: false, error: true },
        }));
      };
    });

    return () => {
      isMounted = false;
    };
  }, [darslar]);

  // ─── Data prep: har bir darsni unitlarga ajratish ───
  const lessonsData = useMemo(() => {
    return darslar.map((lesson) => prepareLessonData(lesson));
  }, [darslar]);

  // ─── EKRANLAR: har darsda [muqova + sahifalar] ───
  // screens = [ { type: 'cover', lessonIndex } | { type: 'text', lessonIndex, page } ]
  const [screens, setScreens] = useState([]);
  const [screenIndex, setScreenIndex] = useState(0);
  const [columnPageIndex, setColumnPageIndex] = useState(0);
  const [columnFrame, setColumnFrame] = useState({ width: 0, height: 0 });
  const [columnLayout, setColumnLayout] = useState({ pageCount: 1, pageStarts: [0] });
  const [readingPages, setReadingPages] = useState([]);
  const currentScreen = screens[screenIndex] || null;

  // Panel ko'rinishi
  const [panelVisible, setPanelVisible] = useState(false);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [helpOpen, setHelpOpen] = useState(false);
  const [saveBtn, setSaveBtn] = useState(null); // { x, y } or null
  const [highlightColor, setHighlightColor] = useState('yellow');
  const [highlightMenu, setHighlightMenu] = useState(null);
  const [highlightToast, setHighlightToast] = useState('');

  // Saved items uchun qayta-render trigger
  const [savedTrigger, setSavedTrigger] = useState(0);

  // ─── Saqlanganlar (highlights) ───
  const highlightSnapshot = useSyncExternalStore(
    subscribeToHighlights,
    getHighlightsSnapshot,
    getHighlightsSnapshot,
  );
  const allSaved = highlightSnapshot.all;

  useEffect(() => {
    void migrateLegacyHighlights().catch((error) => {
      console.error(error);
    });
  }, []);

  useEffect(() => {
    void loadAll().catch((error) => {
      if (error.message !== 'Saqlash uchun tizimga kiring') console.error(error);
    });
  }, []);

  useEffect(() => {
    if (!darslar.length || !allSaved.length) return;
    allSaved.forEach((item) => {
      const lessonIndex = darslar.findIndex((lesson) => lesson.id && String(lesson.id) === String(item.dars_id));
      if (lessonIndex < 0) return;
      const lesson = darslar[lessonIndex];
      const blocks = lesson?.bloklar?.filter((block) => block.tur === 'matn') || [];
      let blockIndex = blocks.findIndex((block, index) => (
        String(block.id || block.kalit || `text-${index}`) === String(item.blok_id)
      ));
      let foundText = '';
      let foundStart = -1;
      let foundEnd = -1;
      if (blockIndex >= 0) {
        const block = blocks[blockIndex];
        const normalized = normalizeLessonText(block.qiymat || '');
        foundStart = normalized.indexOf(item.matn);
        if (foundStart >= 0) {
          foundText = normalized;
          foundEnd = foundStart + item.matn.length;
        }
      }
      if (foundStart < 0) {
        for (let index = 0; index < blocks.length && foundStart < 0; index += 1) {
          const normalized = normalizeLessonText(blocks[index].qiymat || '');
          const candidates = [item.matn];
          if (item.kontekst_oldi || item.kontekst_keyin) {
            candidates.push(`${item.kontekst_oldi || ''}${item.matn}${item.kontekst_keyin || ''}`.trim());
          }
          for (const candidate of candidates) {
            foundStart = normalized.indexOf(candidate);
            if (foundStart >= 0) {
              foundStart += (candidate.startsWith(item.kontekst_oldi || '') && item.kontekst_oldi)
                ? item.kontekst_oldi.length
                : 0;
              foundText = normalized;
              foundEnd = foundStart + item.matn.length;
              blockIndex = index;
              break;
            }
          }
        }
      }
      if (foundStart < 0) return;
      const realBlock = blocks[blockIndex];
      if (!realBlock) return;
      const newBlockId = String(realBlock.id || realBlock.kalit || `text-${blockIndex}`).slice(0, 100);
      if (newBlockId !== item.blok_id || foundStart !== item.boshlanish || foundEnd !== item.tugash) {
        void updateHighlightPosition(item.id, {
          blok_id: newBlockId,
          boshlanish: foundStart,
          tugash: foundEnd,
          kontekst_oldi: foundText.slice(Math.max(0, foundStart - 80), foundStart).slice(-80),
          kontekst_keyin: foundText.slice(foundEnd, foundEnd + 80).slice(0, 80),
        }).catch((error) => console.error(error));
      }
    });
  }, [darslar, allSaved]);

  const lineHeightPx = Math.max(1, Math.round(settings.fontSize * 1.65));
  const columnContentHeight = Math.floor(columnFrame.height / lineHeightPx) * lineHeightPx;
  const columnVerticalInset = (columnFrame.height - columnContentHeight) / 2;

  // ─── textStyle (settings ga bog'liq) ───
  const textStyle = useMemo(() => ({
    fontFamily: fontObj.family,
    fontSize: `clamp(16px, ${settings.fontSize}px, 22.5px)`,
    lineHeight: 'var(--lh)',
    color: theme.text,
    textAlign: JUSTIFY_TEXT ? 'justify' : 'left',
    textJustify: JUSTIFY_TEXT ? 'inter-word' : 'auto',
    textAlignLast: JUSTIFY_TEXT ? 'left' : 'auto',
    textRendering: 'optimizeLegibility',
    hyphens: JUSTIFY_TEXT ? 'manual' : 'none',
    WebkitHyphens: JUSTIFY_TEXT ? 'manual' : 'none',
    overflowWrap: 'break-word',
    wordBreak: 'normal',
    margin: 0,
    padding: 0,
  }), [fontObj.family, settings.fontSize, theme.text]);

  // ─── Cover va dars oqimi uchun ekranlar ───
  const compute = useCallback(() => {
    const newScreens = [];
    lessonsData.forEach((ld, li) => {
      newScreens.push({ type: 'cover', lessonIndex: li });
      if (ld.units.length) {
        newScreens.push({
          type: 'text',
          lessonIndex: li,
          page: { startWord: 0, wordCount: ld.totalWords, elements: ld.units },
        });
      }
    });
    setScreens(newScreens);
    return newScreens;
  }, [lessonsData]);

  // ─── Saqlangan joyga o'tish (wordIndex bo'yicha) ───
  const findScreenByLessonAndWord = useCallback((scr, lessonIdx, wordIdx) => {
    if (wordIdx < 0) {
      const coverIdx = scr.findIndex((s) => s.type === 'cover' && s.lessonIndex === lessonIdx);
      return coverIdx >= 0 ? coverIdx : 0;
    }
    for (let i = 0; i < scr.length; i++) {
      const s = scr[i];
      if (s.type === 'text' && s.lessonIndex === lessonIdx && s.page) {
        const endWord = s.page.startWord + s.page.wordCount - 1;
        if (wordIdx >= s.page.startWord && wordIdx <= endWord) return i;
      }
    }
    const first = scr.findIndex((s) => s.type === 'text' && s.lessonIndex === lessonIdx);
    return first >= 0 ? first : 0;
  }, []);

  // ─── Birinchi compute + restore position ───
  useLayoutEffect(() => {
    let cancelled = false;

    const run = () => {
      if (cancelled) return;
      const newScreens = compute();
      if (!newScreens || newScreens.length === 0) return;

      const saved = getProgress(levelId);
      let target = null;
      try {
        target = JSON.parse(window.sessionStorage.getItem('tarixiy-open-highlight') || 'null');
      } catch {
        target = null;
      }
      if (target?.levelId && String(target.levelId) === String(levelId)) {
        window.sessionStorage.removeItem('tarixiy-open-highlight');
        const lessonIndex = Number(target.lessonIndex || 0);
        const wordIndex = Number(target.wordIndex || 0);
        pendingWordRef.current = {
          lessonIndex,
          wordIndex,
          highlightId: target.highlightId || null,
          highlightText: target.text || null,
        };
        const idx = findScreenByLessonAndWord(newScreens, lessonIndex, wordIndex);
        columnPageRef.current = 0;
        setColumnPageIndex(0);
        setScreenIndex(Math.max(0, idx));
      } else if (saved) {
        pendingWordRef.current = {
          lessonIndex: saved.lessonIndex,
          wordIndex: saved.wordIndex,
        };
        const idx = findScreenByLessonAndWord(newScreens, saved.lessonIndex, saved.wordIndex);
        columnPageRef.current = 0;
        setColumnPageIndex(0);
        setScreenIndex(Math.max(0, idx));
      } else {
        columnPageRef.current = 0;
        setColumnPageIndex(0);
        setScreenIndex(0);
      }
    };

    run();

    return () => {
      cancelled = true;
    };
  }, [compute, levelId, findScreenByLessonAndWord]);

  useLayoutEffect(() => {
    const viewport = columnViewportRef.current;
    if (!viewport) return undefined;

    const updateFrame = () => {
      const next = { width: viewport.clientWidth, height: viewport.clientHeight };
      setColumnFrame((current) => (
        current.width === next.width && current.height === next.height ? current : next
      ));
    };

    updateFrame();
    if (typeof ResizeObserver === 'undefined') {
      window.addEventListener('resize', updateFrame);
      return () => window.removeEventListener('resize', updateFrame);
    }

    const observer = new ResizeObserver(updateFrame);
    observer.observe(viewport);
    return () => observer.disconnect();
  }, []);

  useLayoutEffect(() => {
    const viewport = columnViewportRef.current;
    const content = columnContentRef.current;
    if (!viewport || !content || !columnFrame.width || !columnFrame.height) return;
    if (currentScreen?.type !== 'text') return;

    const N = Math.floor(columnContentHeight / lineHeightPx);
    const T = Math.max(1, Math.ceil(content.scrollHeight / lineHeightPx));
    const lesson = lessonsData[currentScreen.lessonIndex];
    const images = lesson?.images || [];
    const contentTop = content.getBoundingClientRect().top;
    const anchorEntries = Array.from(content.querySelectorAll('[data-image-anchor]'))
      .map((anchor) => {
        const key = anchor.dataset.imageAnchor;
        const rect = anchor.getBoundingClientRect();
        const imageIndex = images.findIndex((image) => String(image.key) === String(key));
        if (imageIndex < 0) return null;
        const line = Math.max(0, Math.min(T, Math.floor(
          (rect.top - contentTop) / lineHeightPx,
        )));
        return { imageIndex, line };
      })
      .filter(Boolean)
      .sort((a, b) => a.line - b.line || a.imageIndex - b.imageIndex);
    const placedIndexes = new Set(anchorEntries.map((entry) => entry.imageIndex));
    const fallbackImages = images
      .map((image, imageIndex) => ({ image, imageIndex }))
      .filter(({ imageIndex }) => !placedIndexes.has(imageIndex));
    fallbackImages.forEach(({ imageIndex }, fallbackIndex) => {
      anchorEntries.push({
        imageIndex,
        line: images.length === 1
          ? T
          : Math.floor(((fallbackIndex + 1) * T) / (fallbackImages.length + 1)),
      });
    });
    const starts = anchorEntries
      .map((entry) => entry.line)
      .sort((a, b) => a - b);
    const pages = paginate(T, N, 6, starts);
    const imageIndicesByStart = new Map();
    anchorEntries.forEach((entry) => {
      const existing = imageIndicesByStart.get(entry.line) || [];
      existing.push(entry.imageIndex);
      imageIndicesByStart.set(entry.line, existing);
    });
    pages.forEach((page) => {
      page.top = page.top.flatMap((line) => imageIndicesByStart.get(line) || []);
      page.bottom = page.bottom.flatMap((line) => imageIndicesByStart.get(line) || []);
    });
    const pageStarts = pages.map((page) => page.a);

    if (import.meta.env.DEV) {
      console.debug(
        '[BookReader] sahifa pastidagi bo‘sh joy',
        pages.map((page, index) => ({
          page: index + 1,
          textLines: page.end - page.a,
          zoneLines: page.top.length || page.bottom.length ? page.K : 0,
          lastPage: index === pages.length - 1,
        })),
      );
    }

    const previousLayout = columnLayoutRef.current;
    const progressRatio = previousLayout.lessonIndex === currentScreen.lessonIndex
      && previousLayout.pageCount > 1
      ? columnPageRef.current / (previousLayout.pageCount - 1)
      : 0;
    let nextPageIndex = pages.length ? Math.round(progressRatio * (pages.length - 1)) : 0;
    const pendingWord = pendingWordRef.current;
    if (pendingWord && pendingWord.lessonIndex === currentScreen.lessonIndex) {
      let wordElement = content.querySelector(`[data-w="${pendingWord.wordIndex}"]`);
      if (!wordElement && (pendingWord.highlightId || pendingWord.highlightText)) {
        const highlight = allSaved.find((item) => (
          pendingWord.highlightId
            ? item.id === pendingWord.highlightId
            : item.text === pendingWord.highlightText
              || item.matn === pendingWord.highlightText
        ));
        const targetText = String(
          highlight?.text
          || highlight?.matn
          || pendingWord.highlightText
          || '',
        ).replace(/\u00AD/g, '').trim();
        if (targetText) {
          const firstWord = targetText.split(/\s+/).find(Boolean)?.replace(/[.,!?;:()[\]{}"'«»]/g, '');
          if (firstWord) {
            wordElement = Array.from(content.querySelectorAll('[data-w]')).find((element) => (
              element.textContent
                .replace(/\u00AD/g, '')
                .replace(/[.,!?;:()[\]{}"'«»]/g, '')
                .toLocaleLowerCase() === firstWord.toLocaleLowerCase()
            )) || null;
          }
        }
      }
      if (wordElement) {
        const contentTop = content.getBoundingClientRect().top;
        const wordTop = wordElement.getBoundingClientRect().top;
        const targetLine = Math.max(0, Math.floor((wordTop - contentTop) / lineHeightPx));
        nextPageIndex = pages.findIndex((page) => targetLine >= page.a && targetLine < page.end);
        if (nextPageIndex < 0) {
          nextPageIndex = pages.reduce((closest, page, index) => (
            Math.abs(page.a - targetLine) < Math.abs(pages[closest].a - targetLine) ? index : closest
          ), 0);
        }
      } else {
        nextPageIndex = 0;
        pageStarts.forEach((start, index) => {
          if (start <= pendingWord.wordIndex) nextPageIndex = index;
        });
      }
      pendingWordRef.current = null;
    }

    nextPageIndex = Math.max(0, Math.min(pages.length - 1, nextPageIndex));
    columnPageRef.current = nextPageIndex;
    columnLayoutRef.current = {
      pageCount: pages.length,
      pageStarts,
      lessonIndex: currentScreen.lessonIndex,
    };
    setReadingPages(pages);
    setColumnLayout({ pageCount: pages.length, pageStarts });
    setColumnPageIndex(nextPageIndex);
  }, [
    columnFrame,
    columnContentHeight,
    lineHeightPx,
    currentScreen?.lessonIndex,
    currentScreen?.type,
    lessonsData,
    imagesStatus,
    allSaved,
    settings.fontFamily,
    settings.fontSize,
  ]);

  useEffect(() => {
    let active = true;
    if (document.fonts?.ready) {
      document.fonts.ready.then(() => {
        if (active) {
          setColumnFrame((frame) => ({ ...frame }));
        }
      });
    }
    return () => { active = false; };
  }, [settings.fontFamily, settings.fontSize, currentScreen?.lessonIndex]);

  // ─── Settings o'zgarganda qayta hisoblash va joyni saqlash ───
  const handleSettingsChange = useCallback((newSettings) => {
    lastReadingInteractionRef.current = Date.now();
    setSettings(newSettings);
    saveSettings(newSettings);
  }, []);

  const flushReadingSeconds = useCallback(async () => {
    if (readingFlushInFlightRef.current) {
      readingFlushRequestedRef.current = true;
      return;
    }
    if (pendingReadingSecondsRef.current < 1
      || Date.now() < retryReadingFlushAtRef.current) return;
    const sentSeconds = Math.min(60, pendingReadingSecondsRef.current);
    pendingReadingSecondsRef.current -= sentSeconds;
    readingFlushInFlightRef.current = true;
    try {
      await qoshFaollik(sentSeconds);
      retryReadingFlushAtRef.current = 0;
    } catch (error) {
      if (error?.message === 'Kirish talab qilinadi') {
        pendingReadingSecondsRef.current = 0;
      } else {
        pendingReadingSecondsRef.current += sentSeconds;
        retryReadingFlushAtRef.current = Date.now() + 20000;
        console.error('O‘qish faolligini yuborib bo‘lmadi:', error);
      }
    } finally {
      readingFlushInFlightRef.current = false;
      if (readingFlushRequestedRef.current && pendingReadingSecondsRef.current > 0) {
        readingFlushRequestedRef.current = false;
        window.setTimeout(() => readingFlushCallbackRef.current?.(), 0);
      }
    }
  }, []);

  useEffect(() => {
    readingFlushCallbackRef.current = flushReadingSeconds;
  }, [flushReadingSeconds]);

  useEffect(() => {
    const timer = setInterval(() => {
      if (document.visibilityState !== 'visible') return;
      pendingReadingSecondsRef.current += 1;
      if (pendingReadingSecondsRef.current >= 20
        && Date.now() >= retryReadingFlushAtRef.current) {
        void flushReadingSeconds();
      }
    }, 1000);
    const handleVisibilityChange = () => {
      if (document.visibilityState === 'hidden') {
        if (pendingReadingSecondsRef.current > 60) readingFlushRequestedRef.current = true;
        void flushReadingSeconds();
      }
    };
    document.addEventListener('visibilitychange', handleVisibilityChange);
    return () => {
      clearInterval(timer);
      document.removeEventListener('visibilitychange', handleVisibilityChange);
      if (pendingReadingSecondsRef.current > 60) readingFlushRequestedRef.current = true;
      void flushReadingSeconds();
    };
  }, [flushReadingSeconds]);

  // ─── Auto theme ───
  useEffect(() => {
    if (!settings.autoTheme) return;
    const mq = window.matchMedia('(prefers-color-scheme: dark)');
    const apply = () => {
      const newTheme = mq.matches ? 'black' : 'white';
      setSettings((s) => {
        if (s.bgTheme === newTheme) return s;
        const updated = { ...s, bgTheme: newTheme };
        saveSettings(updated);
        return updated;
      });
    };
    apply();
    mq.addEventListener('change', apply);
    return () => mq.removeEventListener('change', apply);
  }, [settings.autoTheme]);

  // ─── Joyni saqlash (debounce) ───
  useEffect(() => {
    if (screens.length === 0) return;
    clearTimeout(debounceRef.current);
    debounceRef.current = setTimeout(() => {
      const scr = screens[screenIndex];
      if (!scr) return;
      if (scr.type === 'cover') {
        saveProgress(levelId, { lessonIndex: scr.lessonIndex, wordIndex: -1 });
      } else if (scr.type === 'text' && scr.page) {
        saveProgress(levelId, {
          lessonIndex: scr.lessonIndex,
          wordIndex: columnLayout.pageStarts[columnPageIndex] ?? scr.page.startWord,
        });
      }
    }, 300);
    return () => clearTimeout(debounceRef.current);
  }, [screenIndex, screens, levelId, columnLayout.pageStarts, columnPageIndex]);

  // ─── Navigatsiya ───
  const totalScreens = screens.length;
  const setColumnPage = useCallback((pageIndex) => {
    const nextPage = Math.max(0, Math.min(columnLayoutRef.current.pageCount - 1, pageIndex));
    columnPageRef.current = nextPage;
    setColumnPageIndex(nextPage);
  }, []);
  const goPrev = useCallback(() => {
    if (currentScreen?.type === 'text' && columnPageRef.current > 0) {
      setColumnPage(columnPageRef.current - 1);
      return;
    }
    setColumnPage(0);
    setScreenIndex((i) => Math.max(0, i - 1));
  }, [currentScreen?.type, setColumnPage]);
  const goNext = useCallback(
    () => {
      lastReadingInteractionRef.current = Date.now();
      if (currentScreen?.type === 'text'
        && columnPageRef.current < columnLayoutRef.current.pageCount - 1) {
        setColumnPage(columnPageRef.current + 1);
        return;
      }
      if (screenIndex < totalScreens - 1) {
        setColumnPage(0);
        setScreenIndex((index) => Math.min(Math.max(totalScreens - 1, 0), index + 1));
      }
    },
    [currentScreen?.type, screenIndex, setColumnPage, totalScreens]
  );

  // ─── Har bir darsning muqovasi ekrani indeksi (slider nuqtalari uchun) ───
  const lessonCoverIndices = useMemo(() => {
    const indices = [];
    screens.forEach((s, idx) => {
      if (s.type === 'cover') {
        indices.push(idx);
      }
    });
    return indices;
  }, [screens]);

  useEffect(() => {
    setSaveBtn(null);
    setHighlightMenu(null);
  }, [screenIndex]);

  // ─── Klaviatura + brauzer orqaga ───
  useEffect(() => {
    const onKey = (e) => {
      if (e.key === 'Escape') onClose?.();
      else if (e.key === 'ArrowLeft') goPrev();
      else if (e.key === 'ArrowRight') goNext();
    };
    window.addEventListener('keydown', onKey);
    window.history.pushState({ bookOpen: true }, '');
    const onPop = () => onClose?.();
    window.addEventListener('popstate', onPop);
    return () => {
      window.removeEventListener('keydown', onKey);
      window.removeEventListener('popstate', onPop);
    };
  }, [onClose, goPrev, goNext]);

  // ─── Matn tanlash va Saqlash tugmasi ───
  const handleSelectionChange = useCallback(() => {
    window.setTimeout(() => {
      const sel = window.getSelection();
      if (!sel || sel.isCollapsed || !sel.toString().trim()) {
        setSaveBtn(null);
        return;
      }
      const range = sel.rangeCount ? sel.getRangeAt(0) : null;
      if (!range || !areaRef.current) return;
      if (!areaRef.current.contains(range.commonAncestorContainer)
        && range.commonAncestorContainer !== areaRef.current) {
        setSaveBtn(null);
        return;
      }
      const rect = range.getBoundingClientRect();
      if (!rect.width && !rect.height) return;
      setSaveBtn({ x: rect.left + rect.width / 2 - 115, y: rect.top });
    }, 50);
  }, []);

  useEffect(() => {
    document.addEventListener('selectionchange', handleSelectionChange);
    document.addEventListener('mouseup', handleSelectionChange);
    document.addEventListener('touchend', handleSelectionChange);
    return () => {
      document.removeEventListener('selectionchange', handleSelectionChange);
      document.removeEventListener('mouseup', handleSelectionChange);
      document.removeEventListener('touchend', handleSelectionChange);
    };
  }, [handleSelectionChange]);

  const handleSaveSelection = useCallback(() => {
    const sel = window.getSelection();
    if (!sel || sel.isCollapsed) return;
    let anchorSpan = sel.anchorNode?.parentElement?.closest?.('[data-w]');
    let focusSpan = sel.focusNode?.parentElement?.closest?.('[data-w]');
    if (anchorSpan && focusSpan) {
      const firstRange = sel.getRangeAt(0).cloneRange();
      const anchorIndex = Number(anchorSpan.dataset.w);
      const focusIndex = Number(focusSpan.dataset.w);
      if (anchorIndex <= focusIndex) {
        firstRange.setStartBefore(anchorSpan.firstChild || anchorSpan);
        firstRange.setEndAfter(focusSpan.lastChild || focusSpan);
      } else {
        firstRange.setStartBefore(focusSpan.firstChild || focusSpan);
        firstRange.setEndAfter(anchorSpan.lastChild || anchorSpan);
      }
      sel.removeAllRanges();
      sel.addRange(firstRange);
    }
    anchorSpan = sel.anchorNode?.parentElement?.closest?.('[data-w]');
    focusSpan = sel.focusNode?.parentElement?.closest?.('[data-w]');
    const text = sel.toString()
      .replace(/\u00AD/g, '')
      .replace(/[ \t]+/g, ' ')
      .replace(/\r?\n/g, ' ')
      .trim();
    if (!text) return;

    const scr = screens[screenIndex];
    if (!scr || scr.type !== 'text' || !scr.page) return;

    const lesson = darslar[scr.lessonIndex];
    const textBlocks = (lesson?.bloklar || []).filter((block) => block.tur === 'matn');
    let block = null;
    let blockIndex = -1;
    let normalizedBlock = '';
    const startSpan = anchorSpan;
    const endSpan = focusSpan;
    const anchorStart = startSpan ? Number(startSpan.dataset.charStart) : -1;
    const anchorEnd = startSpan ? Number(startSpan.dataset.charEnd) : -1;
    const focusStart = endSpan ? Number(endSpan.dataset.charStart) : -1;
    const focusEnd = endSpan ? Number(endSpan.dataset.charEnd) : -1;
    let blockStart = Math.min(
      Number.isFinite(anchorStart) ? anchorStart : Number.POSITIVE_INFINITY,
      Number.isFinite(focusStart) ? focusStart : Number.POSITIVE_INFINITY,
    );
    if (!Number.isFinite(blockStart)) blockStart = -1;
    let blockEnd = Math.max(
      Number.isFinite(anchorEnd) ? anchorEnd : -1,
      Number.isFinite(focusEnd) ? focusEnd : -1,
    );
    const blockId = startSpan?.closest?.('[data-block-id]')?.dataset.blockId
      || endSpan?.closest?.('[data-block-id]')?.dataset.blockId
      || null;
    for (let index = 0; index < textBlocks.length; index += 1) {
      const normalized = normalizeLessonText(textBlocks[index].qiymat || '')
        .replace(/^\[rasm\d+\]$/gm, '')
        .replace(/\r?\n/g, ' ')
        .replace(/[ \t]+/g, ' ')
        .trim();
      const candidateId = String(textBlocks[index].id || textBlocks[index].kalit || `text-${index}`).slice(0, 100);
      if (candidateId === blockId) {
        block = textBlocks[index];
        blockIndex = index;
        normalizedBlock = normalized;
      }
    }
    if (!block || !Number.isFinite(blockStart) || blockStart < 0) {
      window.alert('Belgilangan matn blok topilmadi');
      return;
    }
    if (!Number.isFinite(blockEnd) || blockEnd <= blockStart) blockEnd = blockStart + text.length;
    const lessonId = typeof lesson?.id === 'string'
      && /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(lesson.id)
      ? lesson.id
      : null;
    const fanValue = lesson?.fan === 'ozbekiston'
      ? 'ozbekiston'
      : lesson?.fan === 'jahon'
        ? 'jahon'
        : null;
    void addHighlight({
      dars_id: lessonId,
      blok_id: String(block.id || block.kalit || `text-${blockIndex}`).slice(0, 100),
      boshlanish: blockStart,
      tugash: blockEnd,
      matn: text.slice(0, 1000),
      rang: normalizeHighlightColor(highlightColor),
      kontekst_oldi: normalizedBlock.slice(Math.max(0, blockStart - 80), blockStart),
      kontekst_keyin: normalizedBlock.slice(blockEnd, blockEnd + 80),
      dars_sarlavha: String(lesson?.sarlavha || lesson?.title || '').slice(0, 200),
      fan: fanValue,
    }).then(() => {
      sel.removeAllRanges();
      setSaveBtn(null);
      setSavedTrigger((t) => t + 1);
      setHighlightToast("Muhim ma'lumot saqlandi");
      window.setTimeout(() => setHighlightToast(''), 2200);
    }).catch((error) => {
      window.alert(error.message === 'allaqachon saqlangan'
        ? 'Bu matn allaqachon saqlangan'
        : error.message);
    });
  }, [screens, screenIndex, levelId, highlightColor, darslar, level]);

  // ─── Tap va Swipe ───
  const hasSelection = useCallback(() => {
    const sel = window.getSelection();
    return sel && !sel.isCollapsed && sel.toString().trim().length > 0;
  }, []);

  const handleTap = useCallback(() => {
    if (hasSelection()) return;

    if (panelVisible) {
      setPanelVisible(false);
      setSettingsOpen(false);
      setHelpOpen(false);
      return;
    }

    setPanelVisible(true);
  }, [hasSelection, panelVisible]);

  const onTouchStart = (e) => {
    lastReadingInteractionRef.current = Date.now();
    if (hasSelection()) return;
    const t = e.touches[0];
    touchRef.current = { x: t.clientX, y: t.clientY, time: Date.now() };
  };

  const onTouchEnd = (e) => {
    if (hasSelection()) return;
    const s = touchRef.current;
    touchRef.current = null;
    if (!s) return;
    const t = e.changedTouches[0];
    const dx = t.clientX - s.x;
    const dy = t.clientY - s.y;
    const elapsed = Date.now() - s.time;

    if (Math.abs(dx) > 50 && Math.abs(dx) > Math.abs(dy) * 1.5) {
      lastReadingInteractionRef.current = Date.now();
      if (dx < 0) goNext();
      else goPrev();
      return;
    }

    if (elapsed < 300 && Math.abs(dx) < 15 && Math.abs(dy) < 15) {
      lastTouchTimeRef.current = Date.now();
      handleTap();
    }
  };

  const onClick = () => {
    if (hasSelection()) return;
    if (Date.now() - lastTouchTimeRef.current < 450) return;
    handleTap();
  };

  // ─── Sahifa elementlarini (matn va rasm) render qilish ───
  const renderPageElements = (elements, lessonIndex) => {
    const lessonSaved = allSaved.filter((s) => (
      (s.dars_id && darslar[lessonIndex]?.id && String(s.dars_id) === String(darslar[lessonIndex].id))
      || (!s.dars_id && s.levelId === levelId && s.lessonIndex === lessonIndex)
      || (!s.dars_id && s.lessonIndex === lessonIndex)
    ));

    const findItemRange = (item) => {
      const lesson = darslar[lessonIndex];
      const textBlocks = (lesson?.bloklar || [])
        .filter((block) => block.tur === 'matn');
      const normalizedText = textBlocks
        .map((block) => normalizeLessonText(block.qiymat || '').replace(/^\[rasm\d+\]$/gm, ''))
        .join('\n\n');
      const itemText = String(item.matn || item.text || '').replace(/\u00AD/g, '').trim();
      if (!itemText) return null;

      let matchIndex = normalizedText.indexOf(itemText);
      if (Number.isInteger(item.boshlanish) && item.boshlanish >= 0) {
        let blockOffset = 0;
        let closestMatch = -1;
        let closestDistance = Number.POSITIVE_INFINITY;
        textBlocks.forEach((block) => {
          const blockText = normalizeLessonText(block.qiymat || '')
            .replace(/^\[rasm\d+\]$/gm, '')
            .replace(/\r?\n/g, ' ')
            .replace(/[ \t]+/g, ' ')
            .trim();
          let candidate = blockText.indexOf(itemText);
          while (candidate >= 0) {
            const absoluteCandidate = blockOffset + candidate;
            const distance = Math.abs(candidate - item.boshlanish);
            if (distance < closestDistance) {
              closestDistance = distance;
              closestMatch = absoluteCandidate;
            }
            candidate = blockText.indexOf(itemText, candidate + Math.max(1, itemText.length));
          }
          blockOffset += blockText.length + 2;
        });
        if (closestMatch >= 0) matchIndex = closestMatch;
      }
      if (matchIndex < 0) {
        const compactText = normalizedText.replace(/\s+/g, ' ');
        const compactItem = itemText.replace(/\s+/g, ' ');
        matchIndex = compactText.indexOf(compactItem);
      }
      if (matchIndex < 0) return null;

      let charCursor = 0;
      const wordRanges = [];
      const fullWords = normalizedText.match(/\S+/g) || [];
      fullWords.forEach((word, index) => {
        const wordText = word.replace(/\u00AD/g, '');
        const found = normalizedText.indexOf(wordText, charCursor);
        const start = found >= 0 ? found : charCursor;
        const end = start + wordText.length;
        wordRanges[index] = { start, end };
        charCursor = end + 1;
      });

      const startWord = normalizedText.slice(0, matchIndex).match(/\S+/g)?.length || 0;
      let endWord = startWord;
      for (let index = 0; index < wordRanges.length; index += 1) {
        const range = wordRanges[index];
        if (range.start < matchIndex + itemText.length && range.end > matchIndex) endWord = index;
      }

      return {
        startWord,
        endWord,
        startChar: matchIndex,
        endChar: matchIndex + itemText.length,
        wordRanges,
        textBlocks,
      };
    };

    const renderParagraph = (el, elIdx) => (
      (() => {
        const paragraphStart = el.textStart || 0;
        const paragraphEnd = paragraphStart + (el.text || '').length;
        const ranges = lessonSaved.map((item) => {
          const itemText = String(item.matn || item.text || '').replace(/\u00AD/g, '').trim();
          const sameBlock = el.blockId && item.blockId
            ? String(el.blockId) === String(item.blockId)
            : String(item.blok_id || '') === String(el.blockId || '');
          let start = Number(item.startChar);
          let end = Number(item.endChar);
          if (!sameBlock) return null;
          const exactSlice = Number.isFinite(start) && Number.isFinite(end) && end > start
            ? el.blockText.slice(start, end).replace(/\u00AD/g, '').trim()
            : '';
          const itemTextNormalized = itemText.replace(/\s+/g, ' ');
          const exactMatches = exactSlice && (
            exactSlice === itemText
            || exactSlice.replace(/\s+/g, ' ') === itemTextNormalized
          );
          if (!exactMatches) {
            if (!itemText || !el.blockText) return null;
            start = el.blockText.indexOf(itemText);
            end = start >= 0 ? start + itemText.length : -1;
          }
          if (end <= start || end <= paragraphStart || start >= paragraphEnd) return null;
          return {
            start: Math.max(start, paragraphStart),
            end: Math.min(end, paragraphEnd),
            color: item.color || item.rang,
            id: item.id,
          };
        }).filter(Boolean);
        const segments = mergeSameColorSegments(
          el.blockText || el.text || '',
          overlayHighlightRanges(ranges),
        );

        const renderRange = (rangeStart, rangeEnd, highlighted, segmentColor, segmentId) => {
          const nodes = [];
          let cursor = rangeStart;
          el.words.forEach((word, wordIndex) => {
            const wordStart = word.charStart;
            const wordEnd = word.charEnd;
            if (wordEnd <= rangeStart || wordStart >= rangeEnd) return;
            if (wordStart > cursor) {
              nodes.push(el.blockText.slice(cursor, wordStart));
              cursor = wordStart;
            }
            const localStart = Math.max(rangeStart, wordStart);
            const localEnd = Math.min(rangeEnd, wordEnd);
            if (localEnd <= localStart) return;
            const wordText = el.blockText.slice(localStart, localEnd);
            const piece = JUSTIFY_TEXT ? syllabify(wordText) : wordText;
            nodes.push(
              <span
                key={`wr-${elIdx}-${wordIndex}-${rangeStart}`}
                data-w={word.globalWordIndex}
                data-char-start={wordStart}
                data-char-end={wordEnd}
                onClick={(event) => {
                  if (!highlighted) return;
                  event.stopPropagation();
                  const rect = event.currentTarget.getBoundingClientRect();
                  setHighlightMenu({ id: segmentId, x: rect.left + rect.width / 2, y: rect.top });
                }}
                style={{
                  cursor: highlighted ? 'pointer' : undefined,
                  fontWeight: word.bold ? 700 : undefined,
                  fontStyle: word.italic ? 'italic' : undefined,
                }}
              >
                {piece}
              </span>,
            );
            cursor = Math.max(cursor, localEnd);
          });
          if (cursor < rangeEnd) nodes.push(el.blockText.slice(cursor, rangeEnd));
          return highlighted
            ? <mark key={`mark-${elIdx}-${rangeStart}-${rangeEnd}`} style={getMarkerStyle(segmentColor)}>{nodes}</mark>
            : nodes;
        };

        const content = [];
        let cursor = paragraphStart;
        segments.forEach((segment) => {
          if (segment.start > cursor) content.push(...renderRange(cursor, segment.start, false));
          content.push(renderRange(segment.start, segment.end, true, segment.color, segment.id));
          cursor = Math.max(cursor, segment.end);
        });
        if (cursor < paragraphEnd) content.push(...renderRange(cursor, paragraphEnd, false));
        if (!segments.length) content.push(...renderRange(paragraphStart, paragraphEnd, false));

        return (
          <p
            lang="uz"
            key={`p-${elIdx}`}
            data-block-id={el.blockId || ''}
            style={{
              ...textStyle,
              textIndent: el.cont ? 0 : '1.5em',
              margin: 0,
            }}
          >
            {content}
          </p>
        );
      })()
    );

    const renderImageGroup = (group, elIdx) => {
      return group.images.length > 0 && (
        <figure
          key={`img-${elIdx}`}
          data-reader-figure
          data-figure-index={elIdx}
          style={{
            width: '100%',
            margin: 'var(--figure-margin, calc(var(--lh) * 0.5) 0)',
            '--figure-image-height': `calc(var(--lh) * ${group.images.length > 1 ? 3 : 4})`,
            display: 'block',
            boxSizing: 'border-box',
            breakInside: 'avoid',
            pageBreakInside: 'avoid',
          }}
        >
          {group.images.map((image) => {
            const status = imagesStatus[image.url];
            if (status?.error) return null;
            return (
              <div
                key={image.key}
                style={{
                  width: '100%',
                  boxSizing: 'border-box',
                  textAlign: 'center',
                }}
              >
                <img
                  src={image.url}
                  alt={image.izoh || ''}
                  onError={() => {
                    setImagesStatus((prev) => ({
                      ...prev,
                      [image.url]: { loaded: false, error: true },
                    }));
                  }}
                  style={{
                    width: '100%',
                    maxWidth: '100%',
                    height: 'var(--figure-image-height, calc(var(--lh) * 4))',
                    objectFit: 'cover',
                    borderRadius: 12,
                    display: 'block',
                    margin: '0 auto',
                  }}
                />
                {image.izoh && (
                  <div
                    data-figure-caption
                    style={{
                      fontFamily: SANS,
                      fontSize: 12,
                      opacity: 0.65,
                      height: 'var(--lh)',
                      lineHeight: 'var(--lh)',
                      textAlign: 'center',
                      overflow: 'hidden',
                      textOverflow: 'ellipsis',
                      whiteSpace: 'nowrap',
                      color: theme.text,
                    }}
                  >
                    {image.izoh}
                  </div>
                )}
              </div>
            );
          })}
        </figure>
      );
    };

    return elements.map((el, elIdx) => {
      if (el.type === 'imageGroup') return renderImageGroup(el, elIdx);
      if (el.type === 'paragraph') return renderParagraph(el, elIdx);
      if (el.type === 'imageAnchor') {
        return (
          <span
            key={`anchor-${el.imageKey}`}
            data-image-anchor={el.imageKey}
            aria-hidden="true"
            style={{
              display: 'inline',
              width: 0,
              height: 0,
              margin: 0,
              padding: 0,
              fontSize: 0,
              lineHeight: 0,
            }}
          />
        );
      }
      return null;
    });
  };

  const renderImageZone = (imageIndices, position = 'top') => {
    if (!imageIndices?.length) return null;
    const lesson = lessonsData[currentScreen?.lessonIndex];
    const images = lesson?.images || [];
    const viewportLines = Math.floor(columnContentHeight / lineHeightPx);
    const narrowZone = viewportLines - 6 < 8;
    const zoneLines = narrowZone ? 5 : 6;
    const zoneHeight = zoneLines * lineHeightPx;
    const imageHeight = (narrowZone ? 3 : 4) * lineHeightPx;
    return (
      <div
        style={{
          height: `${zoneHeight}px`,
          minHeight: `${zoneHeight}px`,
          display: 'flex',
          alignItems: 'flex-start',
          justifyContent: 'center',
          gap: 8,
          ...(position === 'top'
            ? { paddingBottom: `${lineHeightPx}px`, paddingTop: 0 }
            : { paddingTop: `${lineHeightPx}px`, paddingBottom: 0 }),
          boxSizing: 'border-box',
        }}
      >
        {imageIndices.map((imageIndex) => {
          const image = images[imageIndex];
          if (!image) return null;
          const count = imageIndices.length;
          const width = count === 2
            ? '49%'
            : (imageIndex % 2 === 0 ? '100%' : '66%');
          return (
            <figure
              key={image.key}
              style={{
                width,
                maxWidth: '100%',
                margin: 0,
                flexShrink: 0,
                breakInside: 'avoid',
              }}
            >
              <img
                src={image.url}
                alt={image.izoh || ''}
                style={{
                  width: '100%',
                  height: `${imageHeight}px`,
                  objectFit: 'cover',
                  borderRadius: 12,
                  display: 'block',
                }}
              />
              {image.izoh && (
                <div
                  style={{
                    height: lineHeightPx,
                    lineHeight: `${lineHeightPx}px`,
                    fontSize: 12,
                    color: theme.text,
                    opacity: 0.65,
                    textAlign: 'center',
                    whiteSpace: 'nowrap',
                    overflow: 'hidden',
                    textOverflow: 'ellipsis',
                  }}
                >
                  {image.izoh}
                </div>
              )}
            </figure>
          );
        })}
      </div>
    );
  };

  const currentReadingPage = readingPages[columnPageIndex] || null;
  const currentZoneCount = currentReadingPage
    ? (currentReadingPage.top?.length ? 1 : 0) + (currentReadingPage.bottom?.length ? 1 : 0)
    : 0;
  const currentViewportLines = Math.floor(columnContentHeight / lineHeightPx);
  const currentZoneLines = currentReadingPage?.K || 6;
  const currentTextLines = currentZoneCount > 0
    ? Math.max(1, currentViewportLines - (currentZoneCount * currentZoneLines))
    : currentViewportLines;

  return createPortal((
    <div
      style={{
        position: 'fixed',
        inset: 0,
        zIndex: 999999,
        background: 'rgba(0, 0, 0, 0.45)',
      }}
    >
      <div
      lang={language}
      onPointerDownCapture={() => { lastReadingInteractionRef.current = Date.now(); }}
      onKeyDownCapture={(event) => {
        if (event.key === 'ArrowLeft' || event.key === 'ArrowRight') {
          lastReadingInteractionRef.current = Date.now();
        }
      }}
      onTouchStart={onTouchStart}
      onTouchEnd={onTouchEnd}
      onClick={onClick}
      style={{
        position: 'fixed',
        top: 0,
        left: '50%',
        transform: 'translateX(-50%)',
        zIndex: 999999,
        width: 'min(100vw, 430px)',
        height: '100dvh',
        boxSizing: 'border-box',
        paddingTop: 'env(safe-area-inset-top, 0px)',
        paddingBottom: 'env(safe-area-inset-bottom, 0px)',
        display: 'flex',
        flexDirection: 'column',
        overflow: 'hidden',
        background: theme.bg,
        color: theme.text,
        userSelect: 'text',
        WebkitUserSelect: 'text',
      }}
    >
      {/* Yorug'lik qoplamasi */}
      {settings.brightness < 1 && (
        <div
          style={{
            position: 'fixed',
            inset: 0,
            pointerEvents: 'none',
            background: '#000',
            opacity: (1 - settings.brightness) * 0.6,
            zIndex: 999998,
          }}
        />
      )}

      {/* ═══ CSS ANIMATSIYALAR ═══ */}
      <style>{`
        @keyframes readerPopIn {
          0% { opacity: 0; transform: translateY(-8px) scale(0.96); }
          100% { opacity: 1; transform: translateY(0) scale(1); }
        }
        @media (prefers-reduced-motion: reduce) {
          [data-reader-columns] { transition: none !important; }
        }
      `}</style>

      {/* ═══ TEPADAGI BAR (Orqaga, Sozlamalar, Saqlanganlar) ═══ */}
      <div
        data-panel-top
        onClick={(e) => e.stopPropagation()}
        onTouchStart={(e) => e.stopPropagation()}
        onTouchEnd={(e) => e.stopPropagation()}
        style={{
          position: 'relative',
          width: '100%',
          maxWidth: 430,
          flex: '0 0 auto',
          zIndex: 1000000,
          background: `${theme.bg}F5`,
          backdropFilter: 'blur(16px)',
          WebkitBackdropFilter: 'blur(16px)',
          borderBottom: `1px solid ${theme.text}14`,
          padding: '6px 14px 8px',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          transform: panelVisible ? 'translateY(0)' : 'translateY(-100%)',
          opacity: panelVisible ? 1 : 0,
          pointerEvents: panelVisible ? 'auto' : 'none',
          transition: 'transform 0.28s cubic-bezier(0.16, 1, 0.3, 1), opacity 0.22s ease',
          boxSizing: 'border-box',
        }}
      >
        <button
          type="button"
          onClick={(e) => { e.stopPropagation(); onClose?.(); }}
          aria-label={t('Orqaga')}
          style={{
            background: 'none', border: 'none', cursor: 'pointer',
            color: theme.text, padding: 8,
            WebkitTapHighlightColor: 'transparent',
            display: 'flex', alignItems: 'center', justifyContent: 'center',
          }}
        >
          <ArrowLeft size={22} strokeWidth={1.8} />
        </button>

        <div style={{ display: 'flex', alignItems: 'center', gap: 6, position: 'relative' }}>
          <button
            type="button"
            data-settings-btn
            onClick={(e) => {
              e.stopPropagation();
              setSettingsOpen((v) => !v);
              setHelpOpen(false);
            }}
            aria-label={t('Sozlamalar')}
            style={{
              background: settingsOpen ? `${SLIDER_ORANGE}22` : 'none',
              border: 'none',
              borderRadius: 8,
              cursor: 'pointer',
              color: settingsOpen ? SLIDER_ORANGE : theme.text,
              padding: 8,
              WebkitTapHighlightColor: 'transparent',
              display: 'flex', alignItems: 'center', justifyContent: 'center',
              transition: 'background 0.15s ease, color 0.15s ease',
            }}
          >
            <Settings size={22} strokeWidth={1.8} />
          </button>
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              setSettingsOpen(false);
              setHelpOpen((value) => !value);
            }}
            aria-label={t('Darslikni tushuntirish')}
            style={{
              background: helpOpen ? `${SLIDER_ORANGE}22` : 'none',
              border: 'none',
              borderRadius: 8,
              cursor: 'pointer',
              color: helpOpen ? SLIDER_ORANGE : theme.text,
              padding: 8,
              WebkitTapHighlightColor: 'transparent',
              display: 'flex', alignItems: 'center', justifyContent: 'center',
            }}
          >
            <CircleHelp size={22} strokeWidth={1.8} />
          </button>

          {/* Settings popover */}
          {settingsOpen && (
            <SettingsPopover
              settings={settings}
              onChange={handleSettingsChange}
              theme={theme}
              onClose={() => setSettingsOpen(false)}
            />
          )}
          {helpOpen && (
            <div
              onClick={(event) => event.stopPropagation()}
              onTouchStart={(event) => event.stopPropagation()}
              onTouchEnd={(event) => event.stopPropagation()}
              style={{
                position: 'absolute',
                top: 'calc(100% + 8px)',
                right: 8,
                width: 285,
                maxWidth: 'calc(100vw - 32px)',
                background: theme.bg,
                color: theme.text,
                border: `1px solid ${theme.text}22`,
                boxShadow: '0 12px 36px rgba(0,0,0,0.22)',
                borderRadius: 18,
                padding: 16,
                zIndex: 1000002,
                fontFamily: SANS,
                animation: 'readerPopIn 0.22s cubic-bezier(0.16, 1, 0.3, 1)',
              }}
            >
              <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 10 }}>
                <strong style={{ fontSize: 15 }}>{t('Muhim matnni saqlash')}</strong>
                <button
                  type="button"
                  onClick={() => setHelpOpen(false)}
                  aria-label={t('Yopish')}
                  style={{ width: 30, height: 30, border: 'none', background: 'transparent', color: theme.text, cursor: 'pointer', padding: 5 }}
                >
                  <X size={18} />
                </button>
              </div>
              <ol style={{ margin: 0, paddingLeft: 18, fontSize: 13, lineHeight: 1.55, opacity: 0.78 }}>
                <li>Kerakli so‘z yoki matnni bosib turing.</li>
                <li>Matn belgilanganidan so‘ng «Saqlash» tugmasini bosing.</li>
                <li>Belgilagan matn rangini «Sariq», «Yashil» yoki «Ko‘k» sifatida tanlang.</li>
                <li>Saqlangan matnni bosh sahifadagi «Saqlangan» bo‘limidan oching — aynan o‘sha matn va sahifa ochiladi.</li>
              </ol>
              <div style={{ display: 'flex', gap: 8, marginTop: 12 }}>
                <span style={{ width: 34, height: 8, borderRadius: 999, background: '#FDE68A' }} />
                <span style={{ width: 34, height: 8, borderRadius: 999, background: '#86EFAC' }} />
                <span style={{ width: 34, height: 8, borderRadius: 999, background: '#93C5FD' }} />
              </div>
            </div>
          )}
        </div>
      </div>

      {/* Sahifa maydoni */}
      <div
        ref={areaRef}
        onMouseUp={handleSelectionChange}
        onPointerUp={handleSelectionChange}
        style={{
          position: 'relative',
          flex: '1 1 auto',
          minHeight: 0,
          width: '100%',
          overflow: 'hidden',
        }}
      >
        {currentScreen?.type === 'cover' && (
          <LessonCover
            lesson={lessonsData[currentScreen.lessonIndex]?.lesson}
            theme={theme}
          />
        )}

        <div
          ref={columnViewportRef}
          data-reader-viewport
          style={{
            position: 'absolute',
            top: 0,
            right: PAD_X,
            bottom: 0,
            left: PAD_X,
            overflow: 'hidden',
            display: currentScreen?.type === 'text' ? 'block' : 'none',
          }}
        >
          {currentScreen?.type === 'text' && currentScreen.page && (
            <>
            <div
              lang="uz"
              data-reader-columns
              style={{
                ...textStyle,
                '--lh': `${lineHeightPx}px`,
                position: 'absolute',
                top: `${columnVerticalInset}px`,
                left: 0,
                width: columnFrame.width ? `${columnFrame.width}px` : '100%',
                height: `${columnContentHeight}px`,
                boxSizing: 'border-box',
                overflow: 'hidden',
              }}
            >
              <div
                ref={columnContentRef}
                aria-hidden="true"
                style={{
                  ...textStyle,
                  position: 'absolute',
                  left: 0,
                  top: 0,
                  width: '100%',
                  visibility: 'hidden',
                  pointerEvents: 'none',
                }}
              >
                {renderPageElements(
                  currentScreen.page.elements,
                  currentScreen.lessonIndex,
                )}
              </div>
              {currentReadingPage && (
                <div
                  style={{
                    height: '100%',
                    width: '100%',
                    boxSizing: 'border-box',
                  }}
                >
                  {renderImageZone(currentReadingPage.top, 'top')}
                  <div
                    data-text-window
                    style={{
                      position: 'relative',
                      height: `${currentTextLines * lineHeightPx}px`,
                      overflow: 'hidden',
                      boxSizing: 'border-box',
                    }}
                  >
                    <div
                      style={{
                        ...textStyle,
                        position: 'absolute',
                        top: 0,
                        left: 0,
                        width: '100%',
                        transform: `translateY(-${currentReadingPage.a * lineHeightPx}px)`,
                      }}
                    >
                      {renderPageElements(
                        currentScreen.page.elements.filter((element) => element.type === 'paragraph'),
                        currentScreen.lessonIndex,
                      )}
                    </div>
                  </div>
                  {renderImageZone(currentReadingPage.bottom, 'bottom')}
                </div>
              )}
            </div>
            <SaveButton
              position={saveBtn}
              color={highlightColor}
              onColorChange={setHighlightColor}
              onSave={handleSaveSelection}
              onClose={() => setSaveBtn(null)}
            />
            {highlightMenu && (
              <div
                style={{
                  position: 'fixed',
                  left: '50%',
                  transform: 'translateX(-50%)',
                  top: highlightMenu.y > 90 ? highlightMenu.y - 52 : highlightMenu.y + 12,
                  zIndex: 1000002,
                  width: 220,
                  borderRadius: 12,
                  border: '1px solid rgba(15,23,42,0.10)',
                  background: '#FFFFFF',
                  boxShadow: '0 12px 32px rgba(15,23,42,0.22)',
                  padding: 7,
                  display: 'flex',
                  gap: 6,
                  alignItems: 'center',
                  fontFamily: SANS,
                }}
              >
                {Object.entries(HIGHLIGHT_COLORS).map(([key, option]) => (
                  <button
                    key={key}
                    type="button"
                    onClick={() => {
                      void updateHighlightColor(highlightMenu.id, key)
                        .then(() => {
                          setHighlightMenu(null);
                          setSavedTrigger((value) => value + 1);
                        })
                        .catch((error) => window.alert(error.message));
                    }}
                    aria-label={option.label}
                    style={{ width: 30, height: 30, borderRadius: 9, border: '1px solid rgba(15,23,42,0.10)', background: option.background, cursor: 'pointer' }}
                  />
                ))}
                <button
                  type="button"
                  onClick={() => {
                    void removeHighlight(highlightMenu.id)
                      .then(() => {
                        setHighlightMenu(null);
                        setSavedTrigger((value) => value + 1);
                      })
                      .catch((error) => window.alert(error.message));
                  }}
                  style={{ height: 30, flex: 1, border: 'none', borderRadius: 8, background: '#FEE2E2', color: '#DC2626', fontSize: 11, fontWeight: 800, cursor: 'pointer' }}
                >
                  {t("O'chirish")}
                </button>
              </div>
            )}
            </>
          )}
        </div>
      </div>

      {/* ═══ PASTKI BAR (Sahifa almashish tugmalari) ═══ */}
      <div
        data-panel-bottom
        onClick={(e) => e.stopPropagation()}
        onTouchStart={(e) => e.stopPropagation()}
        onTouchEnd={(e) => e.stopPropagation()}
        style={{
          position: 'relative',
          alignSelf: 'center',
          flex: '0 0 auto',
          margin: '8px auto 10px',
          transform: panelVisible ? 'translateY(0)' : 'translateY(100%)',
          width: 'calc(100% - 20px)',
          maxWidth: 390,
          zIndex: 1000000,
          background: `${theme.bg}F5`,
          backdropFilter: 'blur(20px)',
          WebkitBackdropFilter: 'blur(20px)',
          border: `1px solid ${theme.text}1C`,
          boxShadow: '0 8px 30px rgba(0,0,0,0.12)',
          borderRadius: 24,
          padding: '8px 12px',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          gap: 12,
          boxSizing: 'border-box',
          opacity: panelVisible ? 1 : 0,
          pointerEvents: panelVisible ? 'auto' : 'none',
          transition: 'transform 0.28s cubic-bezier(0.16, 1, 0.3, 1), opacity 0.22s ease',
        }}
      >
        <button
          type="button"
          onClick={(e) => { e.stopPropagation(); goPrev(); }}
          disabled={screenIndex <= 0 && columnPageIndex <= 0}
          aria-label={t('Oldingi sahifa')}
          style={{
            flex: '0 0 56px',
            background: 'none',
            border: 'none',
            cursor: screenIndex <= 0 && columnPageIndex <= 0 ? 'default' : 'pointer',
            color: theme.text,
            opacity: screenIndex <= 0 && columnPageIndex <= 0 ? 0.25 : 0.9,
            padding: '12px 8px',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            borderRadius: 14,
            WebkitTapHighlightColor: 'transparent',
            transition: 'opacity 0.15s ease, background 0.15s ease',
          }}
        >
          <ChevronLeft size={24} strokeWidth={2.2} />
        </button>

        <span
          aria-live="polite"
          style={{
            flex: 1,
            color: theme.text,
            opacity: 0.55,
            fontFamily: SANS,
            fontSize: 12,
            fontVariantNumeric: 'tabular-nums',
            textAlign: 'center',
            whiteSpace: 'nowrap',
          }}
        >
          {currentScreen?.type === 'text' ? `${columnPageIndex + 1} / ${columnLayout.pageCount}` : ''}
        </span>

        <button
          type="button"
          onClick={(e) => { e.stopPropagation(); goNext(); }}
          disabled={screenIndex >= totalScreens - 1 && columnPageIndex >= columnLayout.pageCount - 1}
          aria-label={t('Keyingi sahifa')}
          style={{
            flex: '0 0 56px',
            background: 'none',
            border: 'none',
            cursor: screenIndex >= totalScreens - 1 && columnPageIndex >= columnLayout.pageCount - 1
              ? 'default'
              : 'pointer',
            color: theme.text,
            opacity: screenIndex >= totalScreens - 1 && columnPageIndex >= columnLayout.pageCount - 1
              ? 0.25
              : 0.9,
            padding: '12px 8px',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            borderRadius: 14,
            WebkitTapHighlightColor: 'transparent',
            transition: 'opacity 0.15s ease, background 0.15s ease',
          }}
        >
          <ChevronRight size={24} strokeWidth={2.2} />
        </button>
      </div>

      {highlightToast && (
        <div
          role="status"
          style={{
            position: 'fixed',
            left: '50%',
            bottom: 20,
            transform: 'translateX(-50%)',
            zIndex: 1000003,
            maxWidth: 'calc(100% - 32px)',
            background: '#0F172A',
            color: '#FFFFFF',
            borderRadius: 12,
            padding: '11px 16px',
            fontFamily: SANS,
            fontSize: 13,
            fontWeight: 800,
            boxShadow: '0 10px 30px rgba(15,23,42,0.28)',
            whiteSpace: 'nowrap',
          }}
        >
          {highlightToast}
        </div>
      )}
    </div>
    </div>
  ), document.body);
}