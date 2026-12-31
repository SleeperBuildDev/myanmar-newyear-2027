import type { CountdownStage, SyncSnapshot } from '../types/countdown.ts';

// Jan 1, 2027 00:00:00 Myanmar Time (MMT, UTC+06:30) === 2026-12-31T17:30:00.000Z
export const TARGET_NEW_YEAR_MS = Date.parse('2027-01-01T00:00:00+06:30');

// Exact beat drop timestamp inside newyear-drop-track.mp3: 5:15 = 315.0 seconds
export const BEAT_DROP_SEC = 315.0;

// Exact track duration probed via ffprobe on newyear-drop-track.mp3 (500.018503s, 10,001,910 bytes, CBR 160k)
export const TRACK_DURATION_SEC = 500.02;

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
 * Computes the exact synchronized countdown + audio track playback snapshot for `nowMs`.
 * At `23:54:45 MMT` (315s left) -> desiredTrackTimeSec = 0.0
 * At `23:59:50 MMT` (10s left)  -> desiredTrackTimeSec = 305.0 (5:05)
 * At `00:00:00 MMT` (0s left)   -> desiredTrackTimeSec = 315.0 (5:15 EXACT BEAT DROP!)
 * At `00:01:00 MMT` (-60s left) -> desiredTrackTimeSec = 375.0 (6:15)
 */
export function computeSyncSnapshot(
  nowMs: number,
  targetMs: number = TARGET_NEW_YEAR_MS,
  beatDropSec: number = BEAT_DROP_SEC,
  trackDurationSec: number = TRACK_DURATION_SEC,
): SyncSnapshot {
  const secondsRemaining = (targetMs - nowMs) / 1000;
  const stage = getCountdownStage(secondsRemaining, beatDropSec);
  const desiredTrackTimeSec = beatDropSec - secondsRemaining;
  const secondsUntilSongStart = Math.max(0, secondsRemaining - beatDropSec);

  let beatDropProgress = 0;
  if (desiredTrackTimeSec >= beatDropSec) {
    beatDropProgress = 1;
  } else if (desiredTrackTimeSec > 0 && beatDropSec > 0) {
    beatDropProgress = Math.min(1, Math.max(0, desiredTrackTimeSec / beatDropSec));
  }

  const isPostTrack = desiredTrackTimeSec >= trackDurationSec;
  const isTrackWindowActive = desiredTrackTimeSec >= 0 && !isPostTrack;

  return {
    secondsRemaining,
    stage,
    desiredTrackTimeSec,
    secondsUntilSongStart,
    beatDropProgress,
    isTrackWindowActive,
    isPostTrack,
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
