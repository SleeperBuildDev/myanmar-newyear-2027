import type { CountdownStage, SyncSnapshot } from '../types/countdown.ts';

// Jan 1, 2027 00:00:00 Myanmar Time (MMT, UTC+06:30) === 2026-12-31T17:30:00.000Z
export const TARGET_NEW_YEAR_MS = Date.parse('2027-01-01T00:00:00+06:30');

// Exact beat drop timestamp inside newyear-drop-track.mp3: 5:15 = 315.0 seconds
export const BEAT_DROP_SEC = 315.0;

// Exact track duration probed via ffprobe on newyear-drop-track.mp3 (zero cumulative wrap drift across 40+ loops)
export const TRACK_DURATION_SEC = 500.018503;

export const SONG_START_MMT_LABEL = '23:54:45 MMT';

/**
 * Classifies countdown stage strictly from secondsRemaining:
 * - calm:        secondsRemaining > 315   (before 23:54:45 MMT)
 * - sync_live:   60 < secondsRemaining <= 315  (23:54:45 -> 23:58:59 MMT, 5:15 buildup)
 * - hyperdrive:  10 < secondsRemaining <= 60   (23:59:00 -> 23:59:49 MMT, final minute)
 * - final10:     0 < secondsRemaining <= 10    (23:59:50 -> 23:59:59 MMT, 10..1 shockwave)
 * - celebration: secondsRemaining <= 0         (00:00:00+ MMT — 5:15 BEAT DROP + 2027!)
 */
export function getCountdownStage(
  secondsRemaining: number,
  beatDropSec: number = BEAT_DROP_SEC,
): CountdownStage {
  if (secondsRemaining <= 0) return 'celebration';
  if (secondsRemaining <= 10) return 'final10';
  if (secondsRemaining <= 60) return 'hyperdrive';
  if (secondsRemaining <= beatDropSec) return 'sync_live';
  return 'calm';
}

/**
 * Shortest signed modular distance `(desiredSec - currentSec)` wrapped into `[-L/2, L/2]`.
 * Prevents false ~500s drift spikes across the loop wrap boundary (`8:20.02 -> 0:00.0`).
 */
export function circularTrackDriftSec(
  desiredSec: number,
  currentSec: number,
  durationSec: number = TRACK_DURATION_SEC,
): number {
  if (durationSec <= 0) return desiredSec - currentSec;
  let diff = (((desiredSec - currentSec) % durationSec) + durationSec) % durationSec;
  if (diff > durationSec / 2) {
    diff -= durationSec;
  }
  return diff === 0 ? 0 : diff;
}

/**
 * Computes the exact phase-locked modular countdown + continuous looping track snapshot for `nowMs`.
 * The song loops continuously at `((315.0 - secondsRemaining) mod L + L) mod L` so every wrap
 * aligns seamlessly into `0:00.0` at `23:54:45.000 MMT` and lands dead-on `5:15.0` at `00:00:00.000 MMT`!
 */
export function computeSyncSnapshot(
  nowMs: number,
  targetMs: number = TARGET_NEW_YEAR_MS,
  beatDropSec: number = BEAT_DROP_SEC,
  trackDurationSec: number = TRACK_DURATION_SEC,
): SyncSnapshot {
  const secondsRemaining = (targetMs - nowMs) / 1000;
  const stage = getCountdownStage(secondsRemaining, beatDropSec);

  const rawOffset = beatDropSec - secondsRemaining;
  const modTrack =
    trackDurationSec > 0
      ? ((rawOffset % trackDurationSec) + trackDurationSec) % trackDurationSec
      : Math.max(0, rawOffset);
  const desiredTrackTimeSec = modTrack === 0 ? 0 : modTrack;

  const secondsUntilSongStart = Math.max(0, secondsRemaining - beatDropSec);
  const postDropTailSec = Math.max(0, trackDurationSec - beatDropSec);
  const isFinalNewYearLoop =
    secondsRemaining <= beatDropSec && secondsRemaining > -postDropTailSec;
  const loopsUntilFinalDrop =
    secondsRemaining > beatDropSec && trackDurationSec > 0
      ? Math.ceil((secondsRemaining - beatDropSec) / trackDurationSec)
      : 0;

  let beatDropProgress = 0;
  if (secondsRemaining <= 0) {
    beatDropProgress = 1;
  } else if (isFinalNewYearLoop && beatDropSec > 0) {
    beatDropProgress = Math.min(1, Math.max(0, desiredTrackTimeSec / beatDropSec));
  } else if (trackDurationSec > 0) {
    // Gentle 0..0.35 breathing curve during earlier evening loops (never triggers hyperdrive early)
    beatDropProgress = Math.min(0.35, Math.max(0, (desiredTrackTimeSec / trackDurationSec) * 0.35));
  }

  const isPostTrack = rawOffset >= trackDurationSec;
  const isTrackWindowActive = true;

  return {
    secondsRemaining,
    stage,
    desiredTrackTimeSec,
    secondsUntilSongStart,
    beatDropProgress,
    isTrackWindowActive,
    isPostTrack,
    isFinalNewYearLoop,
    loopsUntilFinalDrop,
  };
}

/**
 * Formats a non-negative duration in seconds as `HH:MM:SS` (zero-padded, tabular-num safe).
 */
export function formatHMS(totalSeconds: number): string {
  const clamped = Math.max(0, Math.ceil(totalSeconds));
  const hours = Math.floor(clamped / 3600);
  const minutes = Math.floor((clamped % 3600) / 60);
  const seconds = clamped % 60;
  return [
    String(hours).padStart(2, '0'),
    String(minutes).padStart(2, '0'),
    String(seconds).padStart(2, '0'),
  ].join(':');
}

/**
 * Formats a non-negative duration in seconds as `M:SS` (or `MM:SS` when >= 10m).
 */
export function formatMS(totalSeconds: number): string {
  const clamped = Math.max(0, Math.floor(totalSeconds));
  const minutes = Math.floor(clamped / 60);
  const seconds = clamped % 60;
  return `${minutes}:${String(seconds).padStart(2, '0')}`;
}
