import { Info, Volume2, VolumeX } from 'lucide-react';
import type { AudioSyncState, Language } from '../types/countdown';
import { TRANSLATIONS } from '../i18n/translations';

export interface HeaderBarProps {
  lang: Language;
  onToggleLang: () => void;
  audioState: AudioSyncState;
  onArmAudio: () => void;
  onToggleMute: () => void;
  onOpenInfo: () => void;
}

export function HeaderBar({
  lang,
  onToggleLang,
  audioState,
  onArmAudio,
  onToggleMute,
  onOpenInfo,
}: HeaderBarProps) {
  const t = TRANSLATIONS[lang];
  const base = import.meta.env.BASE_URL || '/';

  const syncBadge = (() => {
    if (!audioState.armed || audioState.muted) {
      return {
        shortLabel: lang === 'my' ? 'အသံ' : 'AUDIO',
        label: t.header.pillTapAudio,
        dotClass: 'bg-[#FF1A35] shadow-[0_0_8px_#FF1A35]',
        pillClass:
          'border-[#FF1A35]/55 bg-[#FF1A35]/14 text-[#FF8A98] hover:bg-[#FF1A35]/24',
      };
    }
    if (audioState.phase === 'beat_drop_live') {
      return {
        shortLabel: lang === 'my' ? 'LIVE' : 'LIVE',
        label: t.header.pillDropLive,
        dotClass: 'bg-[#FF1A35] shadow-[0_0_10px_#FF1A35]',
        pillClass: 'border-[#FF1A35]/70 bg-[#FF1A35]/18 text-[#F2F8FF]',
      };
    }
    if (audioState.phase === 'synced_buildup') {
      return {
        shortLabel: lang === 'my' ? 'SYNC' : 'SYNC',
        label: t.header.pillSynced,
        dotClass: 'bg-[#22ECFF] shadow-[0_0_10px_#22ECFF]',
        pillClass: 'border-[#22ECFF]/60 bg-[#22ECFF]/16 text-[#22ECFF]',
      };
    }
    return {
      shortLabel: lang === 'my' ? 'အသင့်' : 'ARMED',
      label: t.header.pillArmed,
      dotClass: 'bg-[#22ECFF] shadow-[0_0_8px_#22ECFF]',
      pillClass: 'border-[#22ECFF]/40 bg-[#080C16]/90 text-[#22ECFF]',
    };
  })();

  const isAudible = audioState.armed && !audioState.muted;

  return (
    <header
      className="pointer-events-auto relative z-20 w-full border-b border-[#22ECFF]/20 bg-[#04060D]/80 backdrop-blur-xl"
      style={{ paddingTop: 'env(safe-area-inset-top, 0px)' }}
    >
      {/* Top Crimson-to-Cyan Accent Hairline */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-x-0 top-0 h-[1.5px] bg-gradient-to-r from-[#FF1A35]/75 via-[#22ECFF]/80 to-[#FF1A35]/75"
      />

      <div className="mx-auto flex h-[54px] sm:h-[60px] max-w-[1400px] items-center justify-between gap-1.5 sm:gap-3 px-2.5 sm:px-6">
        {/* Left: Glowing 2027 Cryo Crest + MYANMAR 2027 */}
        <div className="flex min-w-0 shrink items-center gap-1.5 sm:gap-2">
          <img
            src={`${base}assets/favicon.png`}
            alt="Myanmar 2027"
            width={34}
            height={34}
            className="h-7 w-7 sm:h-9 sm:w-9 shrink-0 rounded-full object-cover ring-1 ring-[#22ECFF]/70 shadow-[0_0_14px_rgba(34,236,255,0.45)]"
          />

          <div className="flex min-w-0 flex-col justify-center">
            <span className="brand-latin font-display whitespace-nowrap text-[12.5px] sm:text-[16px] font-bold tracking-[0.03em] sm:tracking-[0.06em] text-[#F2F8FF] leading-none">
              {t.brand.name}
            </span>
            <span className="truncate text-[9px] sm:text-[11px] font-semibold text-[#22ECFF] leading-tight mt-0.5">
              <span className="sm:hidden">{t.brand.subtitleShort}</span>
              <span className="hidden sm:inline">{t.brand.subtitleFull}</span>
            </span>
          </div>
        </div>

        {/* Right: Sync Status Pill, Mute/Unmute, EN|မြန်မာ, Sync Info */}
        <div className="flex shrink-0 items-center gap-1 sm:gap-2">
          {/* Live Sync Status Pill (tappable to arm audio when waiting) */}
          <button
            type="button"
            data-audio-action="true"
            onClick={() => {
              if (!isAudible) onArmAudio();
            }}
            className={`flex min-h-[36px] sm:min-h-[40px] items-center gap-1 sm:gap-1.5 rounded-lg border px-1.5 sm:px-2.5 text-[9.5px] sm:text-[11px] font-bold tracking-[0.04em] sm:tracking-[0.06em] uppercase transition-colors cursor-pointer ${syncBadge.pillClass}`}
          >
            <span
              aria-hidden="true"
              className={`h-1.5 w-1.5 shrink-0 rounded-full ${syncBadge.dotClass}`}
            />
            <span className="whitespace-nowrap leading-none sm:hidden">{syncBadge.shortLabel}</span>
            <span className="hidden whitespace-nowrap leading-none sm:inline">{syncBadge.label}</span>
          </button>

          {/* Sound Toggle */}
          <button
            type="button"
            data-sound-toggle="true"
            onClick={onToggleMute}
            aria-label={isAudible ? t.header.soundOn : t.header.soundOff}
            aria-pressed={isAudible}
            title={isAudible ? t.header.soundOn : t.header.soundOff}
            className={`flex min-h-[44px] min-w-[36px] sm:min-w-[44px] items-center justify-center rounded-lg border transition-all duration-200 cursor-pointer ${
              isAudible
                ? 'border-[#22ECFF]/60 bg-[#22ECFF]/15 text-[#22ECFF] shadow-[0_0_16px_rgba(34,236,255,0.28)]'
                : 'border-white/12 bg-[#080C16]/85 text-[#94A3B8] hover:border-[#22ECFF]/40 hover:text-[#F2F8FF]'
            }`}
          >
            {isAudible ? (
              <Volume2 className="h-4 w-4" aria-hidden="true" />
            ) : (
              <VolumeX className="h-4 w-4" aria-hidden="true" />
            )}
          </button>

          {/* Language Toggle: EN | မြန်မာ */}
          <button
            type="button"
            onClick={onToggleLang}
            aria-label={t.header.switchLangAria}
            className="flex min-h-[44px] items-center gap-1 rounded-lg border border-white/12 bg-[#080C16]/85 px-1.5 sm:px-3 text-[10.5px] sm:text-[12px] font-semibold transition-all duration-200 hover:border-[#22ECFF]/45 cursor-pointer"
          >
            <span
              className={`transition-colors ${
                lang === 'en' ? 'text-[#22ECFF]' : 'text-[#94A3B8]'
              }`}
            >
              EN
            </span>
            <span aria-hidden="true" className="text-white/25">
              |
            </span>
            <span
              className={`transition-colors ${
                lang === 'my' ? 'text-[#22ECFF]' : 'text-[#94A3B8]'
              }`}
              style={{ fontFamily: "'Pyidaungsu', sans-serif", letterSpacing: 0 }}
            >
              မြန်မာ
            </span>
          </button>

          {/* Sync Info Modal Button */}
          <button
            type="button"
            onClick={onOpenInfo}
            aria-label={t.header.infoLabel}
            title={t.header.infoLabel}
            className="flex min-h-[44px] min-w-[36px] sm:min-w-[44px] items-center justify-center gap-1.5 rounded-lg border border-white/12 bg-[#080C16]/85 px-1.5 sm:px-2.5 text-[#94A3B8] transition-all duration-200 hover:border-[#FF1A35]/50 hover:text-[#F2F8FF] cursor-pointer"
          >
            <Info className="h-4 w-4 shrink-0 text-[#22ECFF]" aria-hidden="true" />
            <span className="hidden lg:inline text-[12px] font-medium text-[#F2F8FF]">
              {t.header.infoLabel}
            </span>
          </button>
        </div>
      </div>
    </header>
  );
}
