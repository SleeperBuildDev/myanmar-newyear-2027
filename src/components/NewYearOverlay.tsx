import { useEffect, useRef, useState } from 'react';
import gsap from 'gsap';
import { Check, Eye, Flame, RotateCcw, Share2, Sparkles } from 'lucide-react';
import type {
  AudioSyncState,
  CountdownStage,
  Language,
  PreviewMode,
} from '../types/countdown';
import { TRACK_DURATION_SEC, formatMS } from '../lib/beatSyncMath';
import { TRANSLATIONS } from '../i18n/translations';

export interface NewYearOverlayProps {
  lang: Language;
  stage: CountdownStage;
  audioState: AudioSyncState;
  previewMode: PreviewMode;
  minimized: boolean;
  onWatchFireworks: () => void;
  onReplayDrop: () => void;
  onBackToLive: () => void;
  reducedMotion: boolean;
}

export function NewYearOverlay({
  lang,
  stage,
  audioState,
  previewMode,
  minimized,
  onWatchFireworks,
  onReplayDrop,
  onBackToLive,
  reducedMotion,
}: NewYearOverlayProps) {
  const t = TRANSLATIONS[lang];
  const [sharedCopied, setSharedCopied] = useState(false);
  const cardRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (stage !== 'celebration' || minimized) return;
    const el = cardRef.current;
    if (!el) return;

    if (reducedMotion) {
      gsap.set(el, { opacity: 1, y: 0, scale: 1 });
      return;
    }

    const anim = gsap.fromTo(
      el,
      { opacity: 0, y: 26, scale: 0.92 },
      { opacity: 1, y: 0, scale: 1, duration: 0.72, ease: 'expo.out' },
    );
    return () => {
      anim.kill();
    };
  }, [stage, minimized, reducedMotion]);

  if (stage !== 'celebration' || minimized) {
    return null;
  }

  const handleShare = async () => {
    const shareUrl = `${window.location.origin}${import.meta.env.BASE_URL}`;
    const shareData = {
      title: 'Myanmar New Year 2027 — 5:15 Beat-Drop Countdown',
      text: 'Sync the exact 5:15 Beat Drop at 12:00 AM MMT for Myanmar New Year 2027!',
      url: shareUrl,
    };

    try {
      if (typeof navigator.share === 'function') {
        await navigator.share(shareData);
        return;
      }
    } catch {
      // User dismissed native share sheet or unsupported — fallback to clipboard
    }

    try {
      await navigator.clipboard.writeText(shareUrl);
      setSharedCopied(true);
      window.setTimeout(() => setSharedCopied(false), 2200);
    } catch {
      // ignore clipboard errors
    }
  };

  const isPreview = previewMode !== 'live';
  const currentSec = Math.max(0, Math.min(TRACK_DURATION_SEC, audioState.trackTimeSec));

  return (
    <div
      role="dialog"
      aria-modal="false"
      aria-label={t.celebration.headline}
      className="pointer-events-none fixed inset-0 z-30 flex items-end sm:items-center justify-center p-3 sm:p-6"
      style={{ paddingBottom: 'max(1rem, env(safe-area-inset-bottom, 1rem))' }}
    >
      {/* Semi-translucent compact obsidian glass so live 3D WebGL Fireworks shine through behind & above */}
      <div
        ref={cardRef}
        className="pointer-events-auto relative w-full max-w-[440px] overflow-hidden rounded-3xl border border-[#22ECFF]/55 bg-[#060913]/76 p-5 sm:p-6 text-center shadow-[0_0_70px_rgba(34,236,255,0.22),0_0_55px_rgba(255,26,53,0.24)] backdrop-blur-xl"
      >
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-x-0 top-0 h-[2px] bg-gradient-to-r from-[#FF1A35] via-[#22ECFF] to-[#FF1A35]"
        />

        {isPreview && (
          <div className="mb-3 rounded-xl border border-[#FF1A35]/55 bg-[#FF1A35]/16 px-3 py-1.5 text-[11px] font-semibold text-[#FF8A98]">
            {t.celebration.previewNotice}
          </div>
        )}

        {/* Eyebrow Pill */}
        <div className="inline-flex items-center gap-1.5 rounded-full border border-[#FF1A35]/60 bg-[#FF1A35]/18 px-3 py-1 text-[10px] sm:text-[10.5px] font-bold tracking-[0.12em] uppercase text-[#F2F8FF]">
          <Flame className="h-3.5 w-3.5 shrink-0 text-[#FF1A35]" aria-hidden="true" />
          <span>{t.celebration.eyebrow}</span>
        </div>

        {/* Monumental 2027 Display Title */}
        <h1
          className="brand-latin font-display mt-2 text-[clamp(3.6rem,16vw,5.4rem)] font-bold leading-none tracking-[0.06em] bg-gradient-to-b from-[#FFFFFF] via-[#22ECFF] to-[#FF1A35] bg-clip-text text-transparent"
          style={{
            filter:
              'drop-shadow(0 0 28px rgba(34, 236, 255, 0.55)) drop-shadow(0 0 18px rgba(255, 26, 53, 0.45))',
          }}
        >
          2027
        </h1>

        <h2 className="font-display mt-1 text-[1.15rem] sm:text-[1.45rem] font-bold text-[#F2F8FF]">
          {t.celebration.headline}
        </h2>
        <p className="mt-1 text-[12px] sm:text-[13px] text-[#CBD5E1]">
          {t.celebration.subhead}
        </p>

        {/* Live Track Progress Readout */}
        <div className="mt-3 inline-flex items-center gap-2 rounded-full border border-[#22ECFF]/35 bg-[#04060D]/80 px-3 py-1 text-[11px] font-semibold text-[#22ECFF]">
          <Sparkles className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
          <span className="font-mono-keep tabular-nums-strict">
            {formatMS(currentSec)} / {formatMS(TRACK_DURATION_SEC)}
          </span>
        </div>

        {/* Primary CTA: Watch Full-Screen Fireworks */}
        <button
          type="button"
          onClick={onWatchFireworks}
          className="cryo-cyan-btn mt-4 flex min-h-[46px] w-full items-center justify-center gap-2 rounded-xl px-4 text-[13.5px] sm:text-[14px] font-bold cursor-pointer"
        >
          <Eye className="h-4 w-4 shrink-0" aria-hidden="true" />
          <span>{t.celebration.watchFireworks}</span>
        </button>

        {/* Secondary Row: Replay 5:15 Beat Drop + Share */}
        <div className="mt-2.5 grid grid-cols-2 gap-2">
          <button
            type="button"
            data-audio-action="true"
            onClick={onReplayDrop}
            className="cryo-crimson-btn flex min-h-[44px] items-center justify-center gap-1.5 rounded-xl px-3 text-[12px] font-bold cursor-pointer"
          >
            <RotateCcw className="h-4 w-4 shrink-0" aria-hidden="true" />
            <span className="truncate">{t.celebration.replayDrop}</span>
          </button>

          <button
            type="button"
            onClick={handleShare}
            className="flex min-h-[44px] items-center justify-center gap-1.5 rounded-xl border border-white/15 bg-[#0D1424]/90 px-3 text-[12px] font-semibold text-[#F2F8FF] hover:border-[#22ECFF]/50 hover:text-[#22ECFF] cursor-pointer"
          >
            {sharedCopied ? (
              <Check className="h-4 w-4 shrink-0 text-[#22ECFF]" aria-hidden="true" />
            ) : (
              <Share2 className="h-4 w-4 shrink-0" aria-hidden="true" />
            )}
            <span className="truncate">
              {sharedCopied ? t.celebration.linkCopied : t.celebration.shareLink}
            </span>
          </button>
        </div>

        {/* Back to Live Countdown (when in preview) */}
        {isPreview && (
          <button
            type="button"
            onClick={onBackToLive}
            className="mt-2.5 inline-flex min-h-[42px] items-center gap-1.5 px-3 text-[12px] font-bold text-[#22ECFF] hover:text-white cursor-pointer"
          >
            <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
            <span>{t.celebration.backToLive}</span>
          </button>
        )}
      </div>
    </div>
  );
}
