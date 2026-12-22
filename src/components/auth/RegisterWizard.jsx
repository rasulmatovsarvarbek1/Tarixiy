import React, { useState } from 'react';
import { Award, ArrowRight, CheckCircle2, Clock3, RefreshCw, Send, X } from 'lucide-react';
import { useLanguage } from '../../lib/language';
import './RegisterWizard.css';

export default function RegisterWizard({
  mode = 'selection',
  initialSelection,
  error = '',
  busy = false,
  onSelectionComplete,
  onExistingAccount,
  onManualCheck,
  onCancel,
}) {
  const { t } = useLanguage();
  const [selection, setSelection] = useState(initialSelection || { sinf: 9, yonalish: 'maktab' });

  if (mode === 'waiting') {
    return (
      <section className="w-full max-w-sm rounded-3xl border border-slate-100 bg-white p-6 text-center shadow-[0_15px_35px_-5px_rgba(0,0,0,0.08)] sm:p-8">
        <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-2xl bg-amber-50 text-amber-700">
          <Send className="h-7 w-7" />
        </div>
        <h1 className="mt-5 text-xl font-bold text-slate-900">Telegram&apos;ga qayting</h1>
        <p className="mt-3 text-sm leading-relaxed text-slate-600">
          Telegram&apos;da «Kontaktni ulashish» tugmasini bosing, so&apos;ng shu yerga qayting.
        </p>

        <div className="mt-5 flex items-center justify-center gap-2 rounded-xl bg-slate-50 px-3 py-3 text-xs font-medium text-slate-500">
          <Clock3 className="h-4 w-4" />
          <span>Holat avtomatik tekshirilmoqda</span>
        </div>

        {error && (
          <p role="alert" className="mt-4 rounded-xl bg-red-50 px-3 py-3 text-sm text-red-600">
            {error}
          </p>
        )}

        <button
          type="button"
          disabled={busy}
          onClick={onManualCheck}
          className="mt-5 flex h-12 w-full items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-amber-500 to-amber-700 font-semibold text-white shadow-md transition active:scale-[0.99] disabled:cursor-not-allowed disabled:opacity-55"
        >
          {busy ? (
            <span className="h-5 w-5 animate-spin rounded-full border-2 border-white/40 border-t-white" />
          ) : (
            <RefreshCw className="h-4 w-4" />
          )}
          <span>{busy ? 'Tekshirilmoqda...' : 'Qo‘lbola tekshirish'}</span>
        </button>

        <button
          type="button"
          onClick={onCancel}
          className="mt-3 flex h-11 w-full items-center justify-center gap-2 rounded-xl border border-slate-200 bg-white text-sm font-semibold text-slate-600 transition active:scale-[0.99]"
        >
          <X className="h-4 w-4" />
          Bekor qilish
        </button>
      </section>
    );
  }

  return (
    <div className="step2-card">
      <h1 className="mb-1 text-center text-xl font-bold text-slate-900">{t('Sinf va Yo‘nalish')}</h1>
      <p className="mb-5 text-center text-sm text-slate-500">
        {t('O‘zingizga mos sinf va o‘rganish dasturini tanlang')}
      </p>

      <div className="grid grid-cols-3 gap-2">
        {[6, 7, 8, 9, 10, 11].map((grade) => (
          <button
            key={grade}
            type="button"
            disabled={busy}
            onClick={() => setSelection({ sinf: grade, yonalish: 'maktab' })}
            aria-pressed={selection.yonalish === 'maktab' && selection.sinf === grade}
            className={`rounded-xl border px-3 py-3 text-sm font-semibold transition ${
              selection.yonalish === 'maktab' && selection.sinf === grade
                ? 'border-amber-600 bg-amber-50 text-amber-800'
                : 'border-slate-200 bg-slate-50 text-slate-600'
            } disabled:cursor-not-allowed disabled:opacity-60`}
          >
            {grade}-sinf
          </button>
        ))}
      </div>

      <button
        type="button"
        disabled={busy}
        onClick={() => setSelection({ sinf: null, yonalish: 'dtm' })}
        aria-pressed={selection.yonalish === 'dtm'}
        className={`mt-4 flex w-full items-center gap-3 rounded-2xl border p-4 text-left transition ${
          selection.yonalish === 'dtm'
            ? 'border-amber-600 bg-amber-50'
            : 'border-slate-200 bg-white'
        } disabled:cursor-not-allowed disabled:opacity-60`}
      >
        <span className={`rounded-xl p-2 ${selection.yonalish === 'dtm' ? 'bg-amber-600 text-white' : 'bg-slate-100 text-slate-500'}`}>
          <Award className="h-5 w-5" />
        </span>
        <span className="flex-1">
          <span className="block text-sm font-semibold text-slate-900">BMBA / DTM</span>
          <span className="mt-1 block text-xs text-slate-500">{t('BMBA / DTM sertifikat imtihoni')}</span>
        </span>
        {selection.yonalish === 'dtm' && <CheckCircle2 className="h-5 w-5 text-amber-600" />}
      </button>

      {error && <p role="alert" className="mt-4 rounded-xl bg-red-50 px-3 py-3 text-sm text-red-600">{error}</p>}
      <button
        type="button"
        disabled={busy}
        onClick={() => onSelectionComplete(selection)}
        className="mt-6 flex h-12 w-full items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-amber-500 to-amber-700 font-semibold text-white shadow-md disabled:cursor-not-allowed disabled:opacity-55"
      >
        {busy && <span className="h-5 w-5 animate-spin rounded-full border-2 border-white/40 border-t-white" />}
        <span>{busy ? 'Telegram ochilmoqda...' : 'Davom etish'}</span>
        {!busy && <ArrowRight className="h-4 w-4" />}
      </button>

      {onExistingAccount && (
        <button
          type="button"
          disabled={busy}
          onClick={onExistingAccount}
          className="mt-3 h-11 w-full rounded-xl border border-slate-200 bg-white text-sm font-semibold text-slate-700 transition active:scale-[0.99] disabled:cursor-not-allowed disabled:opacity-55"
        >
          Hisobim bor
        </button>
      )}
    </div>
  );
}
