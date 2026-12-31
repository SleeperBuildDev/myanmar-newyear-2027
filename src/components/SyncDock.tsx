import {
  CheckCircle2,
  Eye,
  Flame,
  Radio,
  RotateCcw,
  Sparkles,
  Volume2,
  VolumeX,
  Zap,
} from 'lucide-react';
import type {
  AudioSyncState,
  CountdownStage,
  Language,
  PreviewMode,
} from '../types/countdown';
import { BEAT_DROP_SEC, TRACK_DURATION_SEC, formatMS } from '../lib/beatSyncMath';
import { TRANSLATIONS } from '../i18n/translations';

export interface SyncDockProps {
  lang: Language;
  stage: CountdownStage;
  audioState: AudioSyncState;
  previewMode: PreviewMode;
  celebrationMinimized: boolean;
  onArmAudio: () => void;
  onToggleMute: () => void;
  onStartPreview20s: () => void;
  onExitPreview: () => void;
  onRestoreCelebrationCard: () => void;
}

const DROP_MARKER_PCT = (BEAT_DROP_SEC / TRACK_DURATION_SEC) * 100; // ~63.0%

export function SyncDock({
  lang,
  stage,
  audioState,
  previewMode,
  celebrationMinimized,
  onArmAudio,
  onToggleMute,
  onStartPreview20s,
  onExitPreview,
  onRestoreCelebrationCard,
}: SyncDockProps) {
  const t = TRANSLATIONS[lang];
  const isPreview = previewMode !== 'live';

  // When Celebration Card is open, keep SyncDock hidden so card + fireworks breathe
  if (stage === 'celebration' && !celebrationMinimized) {
    return null;
  }

  // Minimized Full-Screen Fireworks Floating Pill
  if (stage === 'celebration' && celebrationMinimized) {
    return (
      <div
        className="pointer-events-none relative z-20 flex w-full justify-center px-3"
        style={{ paddingBottom: 'max(0.85rem, env(safe-area-inset-bottom, 0.85rem))' }}
      >
        <div className="pointer-events-auto cryo-glass-strong flex items-center gap-2 rounded-full px-3.5 py-2">
          <Sparkles className="h-4 w-4 shrink-0 text-[#22ECFF]" aria-hidden="true" />
          <span className="text-[11.5px] font-bold text-[#F2F8FF]">
            {t.dock.watchFireworksPill}
          </span>
          <button
            type="button"
            onClick={onRestoreCelebrationCard}
            className="cryo-cyan-btn inline-flex min-h-[36px] items-center gap-1 rounded-full px-3 text-[11.5px] font-bold cursor-pointer"
          >
            <Eye className="h-3.5 w-3.5" aria-hidden="true" />
            <span>{t.dock.show2027Card}</span>
          </button>
          {isPreview && (
            <button
              type="button"
              onClick={onExitPreview}
              aria-label={t.dock.exitPreviewBtn}
              className="inline-flex min-h-[36px] items-center justify-center rounded-full border border-[#FF1A35]/50 bg-[#FF1A35]/15 px-2.5 text-[11px] font-bold text-[#FF8A98] hover:bg-[#FF1A35]/25 cursor-pointer"
            >
              <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
            </button>
          )}
        </div>
      </div>
    );
  }

  const displayTrackSec = Math.max(
    0,
    Math.min(
      TRACK_DURATION_SEC,
      audioState.isPlaying ? audioState.trackTimeSec : Math.max(0, audioState.desiredTrackTimeSec),
    ),
  );
  const progressPct = (displayTrackSec / TRACK_DURATION_SEC) * 100;
  const pastDrop = displayTrackSec >= BEAT_DROP_SEC;
  const driftSecStr = `${audioState.driftMs >= 0 ? '+' : ''}${(audioState.driftMs / 1000).toFixed(2)}s`;

  // 6 compact audio-reactive equalizer bar heights (18%..100%)
  const eqBars = [0.62, 0.95, 0.78, 1.0, 0.84, 0.56].map((weight, i) => {
    const baseEnergy = audioState.isPlaying
      ? Math.max(0.16, (i % 2 === 0 ? audioState.bassLevel : audioState.energyLevel) * weight)
      : 0.14;
    return Math.round(Math.min(1, baseEnergy) * 100);
  });

  return (
    <div
      className="pointer-events-none relative z-20 w-full px-3 sm:px-6"
      style={{ paddingBottom: 'max(0.75rem, env(safe-area-inset-bottom, 0.75rem))' }}
    >
      <div className="pointer-events-auto mx-auto w-full max-w-[520px]">
        <div className="cryo-glass-strong relative rounded-2xl p-3 sm:p-3.5">
          {/* Top Cyan-to-Crimson Hairline */}
          <div
            aria-hidden="true"
            className="pointer-events-none absolute inset-x-4 top-0 h-[1.5px] bg-gradient-to-r from-[#22ECFF]/75 via-[#FF1A35]/80 to-[#22ECFF]/75"
          />

          {/* ROW 1: Live 5:15 Beat-Drop Timeline Rail + Audio-Reactive Equalizer */}
          <div className="flex items-center justify-between gap-2 text-[10.5px] font-semibold">
            <div className="flex items-center gap-2">
              {/* 6 Live Audio-Reactive Equalizer Bars */}
              <div
                aria-hidden="true"
                className="flex h-3.5 items-end gap-[2px]"
              >
                {eqBars.map((pct, idx) => (
                  <span
                    key={idx}
                    className={`w-[3px] rounded-full transition-all duration-75 ${
                      pastDrop || idx >= 4 ? 'bg-[#FF1A35]' : 'bg-[#22ECFF]'
                    }`}
                    style={{ height: `${pct}%`, opacity: audioState.isPlaying ? 0.95 : 0.35 }}
                  />
                ))}
              </div>
              <span className="font-mono-keep text-[#F2F8FF] tabular-nums-strict">
                {formatMS(displayTrackSec)}
              </span>
              <span className="text-[#94A3B8]">/</span>
              <span className="font-mono-keep text-[#94A3B8] tabular-nums-strict">
                {formatMS(TRACK_DURATION_SEC)}
              </span>
            </div>

            <div className="flex items-center gap-1.5">
              <Flame className="h-3 w-3 shrink-0 text-[#FF1A35]" aria-hidden="true" />
              <span className="font-mono-keep text-[10px] font-bold tracking-[0.08em] uppercase text-[#FF7A8A]">
                {t.dock.dropMarkerLabel}
              </span>
              {audioState.isPlaying && (
                <span className="font-mono-keep rounded border border-[#22ECFF]/30 bg-[#22ECFF]/10 px-1.5 py-0.5 text-[9.5px] text-[#22ECFF] tabular-nums-strict">
                  {t.dock.syncDriftPrefix} {driftSecStr}
                </span>
              )}
            </div>
          </div>

          {/* Visual Timeline Track Bar with Glowing 5:15 Drop Marker */}
          <div className="relative mt-2 h-2 w-full rounded-full bg-[#04060D] ring-1 ring-white/10">
            {/* Active Progress Fill */}
            <div
              className="h-full rounded-full bg-gradient-to-r from-[#22ECFF] via-[#7C3AED] to-[#FF1A35] transition-[width] duration-100"
              style={{ width: `${Math.max(1.5, Math.min(100, progressPct))}%` }}
            />

            {/* Exact 5:15 (315.0s) Beat-Drop Notch */}
            <div
              aria-hidden="true"
              className="absolute top-1/2 h-3.5 w-[3px] -translate-x-1/2 -translate-y-1/2 rounded-full bg-[#FF1A35] shadow-[0_0_10px_#FF1A35]"
              style={{ left: `${DROP_MARKER_PCT}%` }}
            />

            {/* Glowing Live Playhead Dot */}
            <div
              aria-hidden="true"
              className={`absolute top-1/2 h-3 w-3 -translate-x-1/2 -translate-y-1/2 rounded-full border-2 border-[#04060D] transition-[left] duration-100 ${
                pastDrop
                  ? 'bg-[#FF1A35] shadow-[0_0_12px_#FF1A35]'
                  : 'bg-[#22ECFF] shadow-[0_0_12px_#22ECFF]'
              }`}
              style={{ left: `${Math.max(1, Math.min(99, progressPct))}%` }}
            />
          </div>

          {/* ROW 2: Arm Sync Audio / Status + Preview Drop (20s) */}
          <div className="mt-2.5 flex items-stretch gap-2">
            {!audioState.armed ? (
              <button
                type="button"
                data-audio-action="true"
                onClick={onArmAudio}
                className="cryo-cyan-btn flex min-h-[44px] min-w-0 flex-1 items-center justify-center gap-1.5 rounded-xl px-3 text-[12px] sm:text-[13px] font-bold cursor-pointer"
              >
                <Volume2 className="h-4 w-4 shrink-0" aria-hidden="true" />
                <span className="truncate">{t.dock.armButton}</span>
              </button>
            ) : audioState.muted ? (
              <button
                type="button"
                data-sound-toggle="true"
                onClick={onToggleMute}
                className="flex min-h-[44px] min-w-0 flex-1 items-center justify-center gap-1.5 rounded-xl border border-[#FF1A35]/45 bg-[#FF1A35]/12 px-3 text-[12px] font-semibold text-[#FF8A98] hover:bg-[#FF1A35]/20 cursor-pointer"
              >
                <VolumeX className="h-4 w-4 shrink-0" aria-hidden="true" />
                <span className="truncate">{t.dock.mutedTitle}</span>
              </button>
            ) : (
              <div className="flex min-h-[44px] min-w-0 flex-1 items-center gap-2 rounded-xl border border-[#22ECFF]/35 bg-[#04060D]/80 px-3">
                {audioState.phase === 'armed_standby' ? (
                  <CheckCircle2 className="h-4 w-4 shrink-0 text-[#22ECFF]" aria-hidden="true" />
                ) : (
                  <Radio className="h-4 w-4 shrink-0 text-[#FF1A35]" aria-hidden="true" />
                )}
                <div className="min-w-0 flex-1">
                  <p className="truncate text-[11.5px] sm:text-[12px] font-bold text-[#F2F8FF] leading-tight">
                    {audioState.phase === 'armed_standby'
                      ? t.dock.armedStandbyTitle
                      : audioState.phase === 'beat_drop_live'
                        ? t.dock.dropLiveTitle
                        : audioState.phase === 'finished'
                          ? t.dock.trackFinishedTitle
                          : t.dock.syncedLiveTitle}
                  </p>
                  {audioState.phase === 'armed_standby' && (
                    <p className="truncate text-[10px] text-[#22ECFF] leading-tight mt-0.5">
                      {t.dock.armedStandbySub}
                    </p>
                  )}
                </div>
              </div>
            )}

            {/* Preview Drop (20s) OR Exit Preview */}
            {isPreview ? (
              <button
                type="button"
                onClick={onExitPreview}
                className="flex min-h-[44px] shrink-0 items-center justify-center gap-1.5 rounded-xl border border-white/18 bg-[#0E1526] px-3.5 text-[12px] sm:text-[13px] font-bold text-[#F2F8FF] hover:border-[#22ECFF]/50 hover:text-[#22ECFF] cursor-pointer"
              >
                <RotateCcw className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                <span>{t.dock.exitPreviewBtn}</span>
              </button>
            ) : (
              <button
                type="button"
                data-audio-action="true"
                onClick={onStartPreview20s}
                className="cryo-crimson-btn flex min-h-[44px] shrink-0 items-center justify-center gap-1.5 rounded-xl px-3.5 sm:px-4 text-[12px] sm:text-[13px] font-bold cursor-pointer"
              >
                <Zap className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                <span>{t.dock.preview20sBtn}</span>
              </button>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
