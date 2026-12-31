import * as THREE from 'three';
import type { CountdownStage } from '../types/countdown';

/**
 * Myanmar New Year 2027 — Cryo-Breach Brand Palette
 * Abyssal Cryo-Obsidian + Breach Crimson + Cryo Ice-Cyan + Frost Platinum
 * (+ Electric Violet accent for multi-chromatic beat-drop fireworks).
 * ZERO flat white, ZERO Inferno gold/yellow.
 */
export const NY_PALETTE = {
  abyssalVoid: 0x04060d,
  crimsonShadow: 0x0d050c,
  breachCrimson: 0xff1a35,
  alertRed: 0xe00a24,
  cryoCyan: 0x22ecff,
  iceBlue: 0x00c8ff,
  glacialWhite: 0xf2f8ff,
  frostSilver: 0x8ae6ff,
  electricViolet: 0xa855f7,
} as const;

export type MilestoneTone = 'crimson' | 'cyan' | 'platinum';

export interface MilestoneNodeDef {
  id: string;
  label: string;
  tone: MilestoneTone;
  orbitSeed: number;
}

/**
 * 14 orbiting Myanmar New Year 2027 Milestone Nodes matching the exact brief spec.
 */
export const MILESTONE_NODES: readonly MilestoneNodeDef[] = [
  { id: 'yangon', label: 'YANGON', tone: 'cyan', orbitSeed: 0.11 },
  { id: 'mandalay', label: 'MANDALAY', tone: 'crimson', orbitSeed: 0.23 },
  { id: 'mmt', label: 'MMT +6:30', tone: 'platinum', orbitSeed: 0.37 },
  { id: 'drop515', label: '5:15 DROP', tone: 'crimson', orbitSeed: 0.49 },
  { id: 'y2027', label: '2027', tone: 'cyan', orbitSeed: 0.61 },
  { id: 'mingalaba_ny', label: 'နှစ်သစ်မင်္ဂလာ', tone: 'platinum', orbitSeed: 0.73 },
  { id: 'new_era', label: 'NEW ERA', tone: 'cyan', orbitSeed: 0.85 },
  { id: 'bagan', label: 'BAGAN', tone: 'crimson', orbitSeed: 0.17 },
  { id: 'naypyidaw', label: 'NAYPYIDAW', tone: 'cyan', orbitSeed: 0.29 },
  { id: 'taunggyi', label: 'TAUNGGYI', tone: 'platinum', orbitSeed: 0.43 },
  { id: 'sync_time', label: '23:54:45 SYNC', tone: 'crimson', orbitSeed: 0.57 },
  { id: 'midnight', label: '00:00:00', tone: 'cyan', orbitSeed: 0.69 },
  { id: 'happy_2027', label: 'HAPPY 2027', tone: 'crimson', orbitSeed: 0.81 },
  { id: 'myanmar', label: 'MYANMAR', tone: 'platinum', orbitSeed: 0.93 },
];

export interface StageVisualParams {
  orbitSpeedMultiplier: number;
  coronaIntensity: number;
  corePulseStrength: number;
  corePulseRate: number;
  glitchIntensity: number;
  zoomFactor: number;
  frostDriftSpeed: number;
  frostBrightness: number;
  starWarp: number;
  trailLength: number;
  frameSpinSpeed: number;
  sheenInterval: number;
}

export const STAGE_PARAMS: Record<CountdownStage, StageVisualParams> = {
  calm: {
    orbitSpeedMultiplier: 1.0,
    coronaIntensity: 0.94,
    corePulseStrength: 0.055,
    corePulseRate: 1.15,
    glitchIntensity: 0.14,
    zoomFactor: 1.0,
    frostDriftSpeed: 1.0,
    frostBrightness: 0.82,
    starWarp: 0.0,
    trailLength: 0.24,
    frameSpinSpeed: 0.42,
    sheenInterval: 4.0,
  },
  sync_live: {
    orbitSpeedMultiplier: 1.75,
    coronaIntensity: 1.24,
    corePulseStrength: 0.12,
    corePulseRate: 2.35,
    glitchIntensity: 0.36,
    zoomFactor: 0.94,
    frostDriftSpeed: 1.7,
    frostBrightness: 1.08,
    starWarp: 0.24,
    trailLength: 0.48,
    frameSpinSpeed: 0.95,
    sheenInterval: 2.7,
  },
  hyperdrive: {
    orbitSpeedMultiplier: 3.35,
    coronaIntensity: 1.56,
    corePulseStrength: 0.18,
    corePulseRate: 3.8,
    glitchIntensity: 0.72,
    zoomFactor: 0.84,
    frostDriftSpeed: 2.95,
    frostBrightness: 1.36,
    starWarp: 0.72,
    trailLength: 0.92,
    frameSpinSpeed: 1.9,
    sheenInterval: 1.75,
  },
  final10: {
    orbitSpeedMultiplier: 4.6,
    coronaIntensity: 1.9,
    corePulseStrength: 0.26,
    corePulseRate: 6.28,
    glitchIntensity: 0.96,
    zoomFactor: 0.77,
    frostDriftSpeed: 4.0,
    frostBrightness: 1.58,
    starWarp: 1.0,
    trailLength: 1.0,
    frameSpinSpeed: 3.0,
    sheenInterval: 1.1,
  },
  celebration: {
    // Wide panoramic celebratory framing for continuous 3D Beat-Drop Fireworks!
    orbitSpeedMultiplier: 0.72,
    coronaIntensity: 1.58,
    corePulseStrength: 0.14,
    corePulseRate: 2.2,
    glitchIntensity: 0.42,
    zoomFactor: 1.04,
    frostDriftSpeed: 1.55,
    frostBrightness: 1.35,
    starWarp: 0.12,
    trailLength: 0.42,
    frameSpinSpeed: 0.95,
    sheenInterval: 2.1,
  },
};

export interface OrbitTrackDef {
  id: number;
  radiusX: number;
  radiusZ: number;
  tiltX: number;
  tiltZ: number;
  rotY: number;
  angularSpeed: number;
  opacity: number;
  color: number;
}

/**
 * 4 inclined 3D elliptical Cryo-Cyan & Breach-Crimson orbital tracks
 * preserving our exact Super FROZEN spatial harmony on mobile & desktop.
 */
export const CRYO_TRACKS: readonly OrbitTrackDef[] = [
  {
    id: 0,
    radiusX: 3.4,
    radiusZ: 2.98,
    tiltX: 0.36,
    tiltZ: -0.26,
    rotY: 0.18,
    angularSpeed: 0.34,
    opacity: 0.36,
    color: NY_PALETTE.cryoCyan,
  },
  {
    id: 1,
    radiusX: 4.3,
    radiusZ: 3.76,
    tiltX: 0.24,
    tiltZ: 0.25,
    rotY: 1.12,
    angularSpeed: 0.24,
    opacity: 0.3,
    color: NY_PALETTE.breachCrimson,
  },
  {
    id: 2,
    radiusX: 5.18,
    radiusZ: 4.5,
    tiltX: 0.46,
    tiltZ: -0.17,
    rotY: 2.08,
    angularSpeed: 0.17,
    opacity: 0.26,
    color: NY_PALETTE.iceBlue,
  },
  {
    id: 3,
    radiusX: 6.06,
    radiusZ: 5.26,
    tiltX: 0.19,
    tiltZ: 0.32,
    rotY: -0.78,
    angularSpeed: 0.125,
    opacity: 0.22,
    color: NY_PALETTE.alertRed,
  },
];

const _trackEuler = new THREE.Euler();

export const CRYO_TRACK_QUATS: readonly THREE.Quaternion[] = CRYO_TRACKS.map(
  (t) => {
    _trackEuler.set(t.tiltX, t.rotY, t.tiltZ, 'YXZ');
    return new THREE.Quaternion().setFromEuler(_trackEuler);
  }
);

export function computeOrbitPoint(
  trackIndex: number,
  angle: number,
  out: THREE.Vector3,
  radiusScale = 1.0,
  verticalOffset = 0
): THREE.Vector3 {
  const track = CRYO_TRACKS[trackIndex] ?? CRYO_TRACKS[0];
  const quat = CRYO_TRACK_QUATS[trackIndex] ?? CRYO_TRACK_QUATS[0];
  out.set(
    Math.cos(angle) * track.radiusX * radiusScale,
    verticalOffset,
    Math.sin(angle) * track.radiusZ * radiusScale
  );
  out.applyQuaternion(quat);
  return out;
}

export function normalizeSeed(seed: number, salt = 0): number {
  if (!Number.isFinite(seed)) return 0.5;
  const x = Math.sin(seed * 127.1 + salt * 311.7 + 1.6180339) * 43758.5453123;
  return x - Math.floor(x);
}

export function damp(
  current: number,
  target: number,
  lambda: number,
  dt: number
): number {
  return THREE.MathUtils.lerp(current, target, 1 - Math.exp(-lambda * dt));
}
