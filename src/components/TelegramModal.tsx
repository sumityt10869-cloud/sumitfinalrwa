import React from 'react';
import { Send, X, CheckCircle, ArrowRight } from 'lucide-react';
import { TELEGRAM_URL, APP_ICON } from '../utils/helpers.ts';
import type { TelegramPopupConfig } from '../types.ts';

interface TelegramModalProps {
  isOpen: boolean;
  onClose: () => void;
  config?: TelegramPopupConfig | null;
}

function getSafeExternalUrl(raw?: string): string {
  const candidate = String(raw || '').trim();
  if (!candidate) return TELEGRAM_URL;
  try {
    const parsed = new URL(candidate);
    if (parsed.protocol === 'https:' || parsed.protocol === 'http:') {
      return parsed.toString();
    }
  } catch {}
  return TELEGRAM_URL;
}

export const TelegramModal: React.FC<TelegramModalProps> = ({ isOpen, onClose, config }) => {
  if (!isOpen) return null;

  const title = config?.title?.trim() || 'Join Our Official Telegram Channel';
  const message =
    config?.message?.trim() ||
    'Get instant updates on new batch releases, daily study notes, class PDFs, exam notifications, and live lecture links!';
  const buttonText = config?.buttonText?.trim() || 'Join Telegram Now';
  const safeUrl = getSafeExternalUrl(config?.telegramUrl);
  const highlights =
    Array.isArray(config?.highlights) && config.highlights.length > 0
      ? config.highlights
      : [
          'Daily updated lecture PDFs & handwritten class notes',
          'Instant notifications for newly added batches',
          'Free educational updates for all competitive exams'
        ];

  return (
    <div
      className="fixed inset-0 z-[75] flex items-center justify-center p-4 sm:p-6 bg-[#04060e]/82 backdrop-blur-md"
      role="dialog"
      aria-modal="true"
      aria-labelledby="telegram-popup-title"
    >
      <div className="absolute inset-0" onClick={onClose} />

      <div className="relative w-full max-w-md panel-3d rounded-3xl p-6 sm:p-7 z-10 overflow-hidden">
        <div
          className="pointer-events-none absolute -top-24 left-1/2 -translate-x-1/2 w-56 h-56 rounded-full blur-3xl opacity-45"
          style={{ background: 'radial-gradient(circle, rgba(56,189,248,0.55) 0%, transparent 70%)' }}
        />

        <button
          type="button"
          onClick={onClose}
          className="btn-3d btn-3d-slate !p-2 rounded-xl absolute top-4 right-4 z-20"
          aria-label="Close Telegram popup"
        >
          <X className="w-4 h-4" />
        </button>

        <div className="relative flex flex-col items-center text-center mt-1 mb-5">
          <div className="relative mb-4">
            <div className="w-20 h-20 rounded-2xl overflow-hidden border border-sky-400/50 shadow-[0_8px_24px_-6px_rgba(14,165,233,0.65)] bg-white/10">
              <img
                src={APP_ICON}
                alt="Rojgar With Ankit"
                className="w-full h-full object-cover"
                referrerPolicy="no-referrer"
              />
            </div>
            <div className="absolute -bottom-2 -right-2 w-9 h-9 rounded-xl bg-gradient-to-b from-sky-400 to-blue-600 text-white flex items-center justify-center border border-sky-200/60 shadow-[0_4px_0_#1e3a8a,0_10px_20px_-6px_rgba(14,165,233,0.75)]">
              <Send className="w-4 h-4" />
            </div>
          </div>

          <p className="text-xs font-semibold tracking-wider text-sky-300 mb-1.5">
            Official Community Update
          </p>

          <h2
            id="telegram-popup-title"
            className="text-xl sm:text-2xl font-bold text-white tracking-tight leading-snug text-balance font-heading"
          >
            {title}
          </h2>

          <p className="text-sm text-slate-300 mt-2.5 leading-relaxed whitespace-pre-line">
            {message}
          </p>
        </div>

        <div className="space-y-2.5 mb-6 text-sm text-slate-200 border-t border-b border-white/10 py-4">
          {highlights.map((line, i) => (
            <div key={i} className="flex items-start gap-2.5 text-left">
              <CheckCircle className="w-4 h-4 text-emerald-400 shrink-0 mt-0.5" />
              <span className="leading-snug">{line}</span>
            </div>
          ))}
        </div>

        <div className="flex flex-col sm:flex-row gap-3">
          <a
            href={safeUrl}
            target="_blank"
            rel="noopener noreferrer"
            onClick={onClose}
            className="btn-3d btn-3d-blue flex-1 py-3 px-5 rounded-xl text-sm whitespace-nowrap"
          >
            <Send className="w-4 h-4 shrink-0" />
            <span>{buttonText}</span>
            <ArrowRight className="w-4 h-4 shrink-0" />
          </a>

          <button
            type="button"
            onClick={onClose}
            className="btn-3d btn-3d-slate py-3 px-5 rounded-xl text-sm whitespace-nowrap"
          >
            Later
          </button>
        </div>
      </div>
    </div>
  );
};
