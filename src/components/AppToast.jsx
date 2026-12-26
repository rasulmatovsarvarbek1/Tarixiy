import React from 'react';
import { createPortal } from 'react-dom';
import { AlertCircle } from 'lucide-react';

export default function AppToast({
  message,
  icon = null,
  variant = 'light',
}) {
  if (!message) return null;

  const isDark = variant === 'dark';
  const toneClass = isDark
    ? 'bg-[#0F172A] text-white border border-white/15'
    : 'bg-white text-[#0F172A] border border-[#E8B84B]';
  const iconNode = icon ?? (
    <AlertCircle
      className={`h-4 w-4 shrink-0 ${isDark ? 'text-[#FDE047]' : 'text-[#D97706]'}`}
    />
  );

  const node = (
    <div className="app-toast-viewport" role="status" aria-live="polite">
      <div className={`app-toast-card ${toneClass}`}>
        <span className="mt-0.5 shrink-0">{iconNode}</span>
        <span className="min-w-0 flex-1 whitespace-normal break-words text-[13px] font-semibold leading-snug">
          {message}
        </span>
      </div>
    </div>
  );

  if (typeof document !== 'undefined') {
    return createPortal(node, document.body);
  }
  return node;
}
