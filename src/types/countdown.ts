export type Language = 'en' | 'my';

export type CountdownStage =
  | 'calm'
  | 'sync_live'
  | 'hyperdrive'
  | 'final10'
  | 'celebration';

export type AudioSyncPhase =
  | 'waiting_to_arm'
  | 'armed_standby'
  | 'synced_buildup'
  | 'beat_drop_live'
  | 'finished';

export interface AudioSyncState {
  armed: boolean;
  muted: boolean;
  isPlaying: boolean;
  trackTimeSec: number;
  desiredTrackTimeSec: number;
  driftMs: number;
  phase: AudioSyncPhase;
  energyLevel: number;
  bassLevel: number;
}

export type PreviewMode = 'live' | 'preview_20s' | 'preview_full';

export interface NewYearCanvasProps {
  stage: CountdownStage;
  secondsRemaining: number;
  beatDropProgress: number;
  audioEnergy: number;
  bassLevel: number;
  dropTriggeredAtMs: number | null;
  reducedMotion?: boolean;
}

export interface SyncSnapshot {
  /** Positive before midnight, 0 at exact 00:00:00 MMT, negative after midnight */
  secondsRemaining: number;
  stage: CountdownStage;
  /** Exact phase-locked modular track position in [0, TRACK_DURATION_SEC) */
  desiredTrackTimeSec: number;
  /** Seconds remaining until the final New Year loop starts at 23:54:45 MMT (clamped >= 0) */
  secondsUntilSongStart: number;
  /** 0..1 across final 5:15 buildup (1 at/after drop); gentle 0..0.35 breath during earlier loops */
  beatDropProgress: number;
  /** Always true while continuous phase-locked looping is active */
  isTrackWindowActive: boolean;
  /** True once past the official post-drop track tail (after 00:03:05.02 MMT) */
  isPostTrack: boolean;
  /** True during the final New Year loop (23:54:45 MMT through 00:03:05.02 MMT) */
  isFinalNewYearLoop: boolean;
  /** Number of loop wraps remaining before the final 23:54:45 MMT run begins (0 once in/past final loop) */
  loopsUntilFinalDrop: number;
}
