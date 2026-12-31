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
  /** Exact track timestamp in seconds (`beatDropSec - secondsRemaining`); < 0 before 23:54:45 MMT */
  desiredTrackTimeSec: number;
  /** Seconds remaining until song starts at 23:54:45 MMT (clamped >= 0) */
  secondsUntilSongStart: number;
  /** 0 before 23:54:45 MMT, smoothly ramps 0..1 across the 5:15 buildup, 1 at/after midnight drop */
  beatDropProgress: number;
  /** True while synced playback time lies within [0, TRACK_DURATION_SEC) */
  isTrackWindowActive: boolean;
  /** True once synced playback time >= TRACK_DURATION_SEC (after 00:03:05 MMT) */
  isPostTrack: boolean;
}
