import { useEffect } from 'react';
import { Clock, Flame, Music2, Play, Sparkles, X, Zap } from 'lucide-react';
import type { Language } from '../types/countdown';
import { TRANSLATIONS } from '../i18n/translations';

export interface InfoModalProps {
  open: boolean;
  lang: Language;
  serverOffsetMs: number;
  onStartPreviewFull: () => void;
  onStartPreview20s: () => void;
  onClose: () => void;
}

export function InfoModal({
  open,
  lang,
  serverOffsetMs,
  onStartPreviewFull,
  onStartPreview20s,
  onClose,
}: InfoModalProps) {
  const t = TRANSLATIONS[lang];

  useEffect(() => {
    if (!open) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [open, onClose]);

  if (!open) return null;

  const steps = [
    {
      icon: Music2,
      time: t.info.step1Time,
      title: t.info.step1Title,
      desc: t.info.step1Desc,
      accent: 'text-[#22ECFF] border-[#22ECFF]/35 bg-[#22ECFF]/12',
    },
    {
      icon: Flame,
      time: t.info.step2Time,
      title: t.info.step2Title,
      desc: t.info.step2Desc,
      accent: 'text-[#FF7A8A] border-[#FF1A35]/50 bg-[#FF1A35]/16',
    },
    {
      icon: Sparkles,
      time: t.info.step3Time,
      title: t.info.step3Title,
      desc: t.info.step3Desc,
      accent: 'text-[#22ECFF] border-[#22ECFF]/35 bg-[#22ECFF]/12',
    },
  ];

  const offsetText = `${serverOffsetMs >= 0 ? '+' : ''}${Math.round(serverOffsetMs)} ms`;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="info-modal-title"
      className="pointer-events-auto fixed inset-0 z-40 flex items-end sm:items-center justify-center bg-[#04060D]/82 p-0 sm:p-5 backdrop-blur-md"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="cryo-glass-strong cryo-scroll relative max-h-[88dvh] w-full max-w-[520px] overflow-y-auto rounded-t-3xl sm:rounded-3xl p-5 sm:p-6">
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-x-0 top-0 h-[2px] bg-gradient-to-r from-[#FF1A35] via-[#22ECFF] to-[#FF1A35]"
        />

        {/* Header */}
        <div className="flex items-start justify-between gap-3">
          <div>
            <h2
              id="info-modal-title"
              className="font-display text-[17px] sm:text-[19px] font-bold text-[#F2F8FF]"
            >
              {t.info.title}
            </h2>
            <p className="mt-0.5 text-[12px] text-[#94A3B8]">{t.info.subtitle}</p>
          </div>

          <button
            type="button"
            onClick={onClose}
            aria-label={t.info.close}
            className="flex min-h-[44px] min-w-[44px] -mt-1 -mr-1 items-center justify-center rounded-xl text-[#94A3B8] hover:bg-white/10 hover:text-white cursor-pointer"
          >
            <X className="h-5 w-5" aria-hidden="true" />
          </button>
        </div>

        {/* Exact Beat-Drop Timeline */}
        <div className="mt-4">
          <h3 className="text-[11px] font-bold tracking-[0.14em] uppercase text-[#22ECFF]">
            {t.info.timelineHeading}
          </h3>
          <div className="mt-2 space-y-2">
            {steps.map((step) => {
              const Icon = step.icon;
              return (
                <div
                  key={step.time}
                  className="flex items-start gap-3 rounded-2xl border border-white/10 bg-[#0B1120]/85 p-3"
                >
                  <div
                    className={`mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border ${step.accent}`}
                  >
                    <Icon className="h-4 w-4" aria-hidden="true" />
                  </div>
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="font-mono-keep rounded bg-[#04060D] px-1.5 py-0.5 text-[10.5px] font-bold text-[#22ECFF]">
                        {step.time}
                      </span>
                      <p className="text-[13px] font-bold text-[#F2F8FF]">{step.title}</p>
                    </div>
                    <p className="mt-1 text-[12px] text-[#94A3B8]">{step.desc}</p>
                  </div>
                </div>
              );
            })}
          </div>
        </div>

        {/* Live Server Clock Readout */}
        <div className="mt-4 rounded-2xl border border-[#22ECFF]/26 bg-[#0B1120] p-3.5">
          <div className="flex items-center gap-1.5 text-[11px] font-bold tracking-[0.12em] uppercase text-[#22ECFF]">
            <Clock className="h-3.5 w-3.5" aria-hidden="true" />
            <span>{t.info.clockHeading}</span>
          </div>
          <div className="mt-2 grid grid-cols-2 gap-2">
            <div className="rounded-xl border border-white/10 bg-[#04060D] px-3 py-2">
              <p className="text-[10px] text-[#94A3B8]">{t.info.clockOffsetLabel}</p>
              <p className="font-mono-keep text-[13.5px] font-bold text-[#22ECFF] tabular-nums-strict">
                {offsetText}
              </p>
            </div>
            <div className="rounded-xl border border-white/10 bg-[#04060D] px-3 py-2">
              <p className="text-[10px] text-[#94A3B8]">{t.info.clockTargetLabel}</p>
              <p className="font-mono-keep text-[12px] font-bold text-[#F2F8FF]">
                2027-01-01 00:00
              </p>
            </div>
          </div>
        </div>

        {/* Rehearsal Controls */}
        <div className="mt-4 grid grid-cols-1 gap-2">
          <button
            type="button"
            data-audio-action="true"
            onClick={() => {
              onStartPreview20s();
              onClose();
            }}
            className="cryo-crimson-btn flex min-h-[46px] w-full items-center justify-center gap-2 rounded-xl px-4 text-[13px] font-bold cursor-pointer"
          >
            <Zap className="h-4 w-4 shrink-0" aria-hidden="true" />
            <span>{t.info.test20sBtn}</span>
          </button>

          <button
            type="button"
            data-audio-action="true"
            onClick={() => {
              onStartPreviewFull();
              onClose();
            }}
            className="flex min-h-[44px] w-full items-center justify-center gap-2 rounded-xl border border-[#22ECFF]/40 bg-[#22ECFF]/12 px-4 text-[13px] font-bold text-[#22ECFF] hover:bg-[#22ECFF]/22 cursor-pointer"
          >
            <Play className="h-4 w-4 shrink-0" aria-hidden="true" />
            <span>{t.info.testFullBtn}</span>
          </button>
        </div>
      </div>
    </div>
  );
}
