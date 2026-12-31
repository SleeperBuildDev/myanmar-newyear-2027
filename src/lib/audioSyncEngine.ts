/**
 * Myanmar New Year 2027 — Continuous Phase-Locked 5:15 Beat-Drop Audio Sync Engine
 * - Loops `assets/newyear-drop-track.mp3` (exact 500.018503s CBR 160k MP3) continuously RIGHT NOW
 *   at `((315.0 - secondsRemaining) mod L + L) mod L` so every wrap lands cleanly on `0:00` at
 *   `23:54:45.000 MMT` and slams dead-on `5:15.0` at `2027-01-01 00:00:00.000 MMT`!
 * - Immediate autoplay attempt on mount + seamless first-tap unlock (with `[data-sound-toggle]` guard).
 * - Circular modular drift correction (`circularTrackDriftSec`) ignoring the ±0.7s wrap seam.
 * - Smooth volume staging: `0.55` during calm evening loops -> `0.85` final 5:15 run / preview -> `0.95` drop.
 * - Pauses cleanly when `document.hidden` and snaps right back to live phase-locked time on return.
 */

import type { AudioSyncPhase, AudioSyncState, SyncSnapshot } from '../types/countdown';
import {
  BEAT_DROP_SEC,
  TRACK_DURATION_SEC,
  circularTrackDriftSec,
} from './beatSyncMath';

const AUDIO_ELEMENT_ID = 'ny2027-drop-audio';
const CALM_LOOP_VOLUME = 0.55;
const BUILDUP_VOLUME = 0.85;
const DROP_VOLUME = 0.95;
const WRAP_SEAM_GUARD_SEC = 0.7;

class AudioSyncEngine {
  private audio: HTMLAudioElement | null = null;
  private ctx: AudioContext | null = null;
  private analyser: AnalyserNode | null = null;
  private freqBins: Uint8Array<ArrayBuffer> | null = null;
  private sourceNodeConnected = false;

  private armed = false;
  private muted = false;
  private playPending = false;
  private preDropLocked = false;
  private playToken = 0;
  private lastSeekAtMs = 0;
  private fadeRafId: number | null = null;
  private currentTargetVol = CALM_LOOP_VOLUME;

  private autoUnlockCleanup: (() => void) | null = null;
  private visibilityCleanup: (() => void) | null = null;
  private getLatestSyncTarget: (() => {
    snapshot: SyncSnapshot;
    isPreview: boolean;
  }) | null = null;
  private initializedCount = 0;

  private state: AudioSyncState = {
    armed: false,
    muted: false,
    isPlaying: false,
    trackTimeSec: 0,
    desiredTrackTimeSec: 0,
    driftMs: 0,
    phase: 'waiting_to_arm',
    energyLevel: 0,
    bassLevel: 0,
  };

  private listeners = new Set<(state: AudioSyncState) => void>();

  public getState(): AudioSyncState {
    return this.state;
  }

  public subscribe(listener: (state: AudioSyncState) => void): () => void {
    this.listeners.add(listener);
    listener(this.state);
    return () => {
      this.listeners.delete(listener);
    };
  }

  private emit(patch: Partial<AudioSyncState>): void {
    this.state = { ...this.state, ...patch };
    for (const listener of this.listeners) {
      listener(this.state);
    }
  }

  private getTrackUrl(): string {
    const base = import.meta.env.BASE_URL || '/';
    const normalized = base.endsWith('/') ? base : `${base}/`;
    return `${normalized}assets/newyear-drop-track.mp3`;
  }

  private computeTargetVolume(
    desiredTrackTimeSec: number,
    isFinalNewYearLoop: boolean,
    isPreview: boolean,
    secondsRemaining: number,
  ): number {
    if (secondsRemaining <= 0 && (isFinalNewYearLoop || isPreview)) {
      return DROP_VOLUME;
    }
    if (isFinalNewYearLoop || isPreview) {
      return desiredTrackTimeSec >= BEAT_DROP_SEC ? DROP_VOLUME : BUILDUP_VOLUME;
    }
    return CALM_LOOP_VOLUME;
  }

  public ensureAudioElement(): HTMLAudioElement | null {
    if (typeof window === 'undefined' || typeof document === 'undefined') return null;

    if (this.audio && document.contains(this.audio)) {
      this.audio.loop = true;
      return this.audio;
    }

    const existing = document.getElementById(AUDIO_ELEMENT_ID) as HTMLAudioElement | null;
    if (existing) {
      existing.loop = true;
      existing.preload = 'auto';
      this.audio = existing;
      return existing;
    }

    const audio = document.createElement('audio');
    audio.id = AUDIO_ELEMENT_ID;
    audio.setAttribute('data-role', 'ny2027-track');
    audio.loop = true;
    audio.preload = 'auto';
    audio.crossOrigin = 'anonymous';
    audio.setAttribute('playsinline', '');
    audio.src = this.getTrackUrl();
    audio.volume = CALM_LOOP_VOLUME;
    audio.muted = false;
    audio.style.display = 'none';
    document.body.appendChild(audio);

    this.audio = audio;
    return audio;
  }

  /**
   * Connects AnalyserNode ONLY after AudioContext is running inside a user gesture
   * so a suspended AudioContext never silences `<audio>`.
   */
  private async ensureAnalyser(): Promise<void> {
    if (typeof window === 'undefined' || !this.audio) return;
    const AudioCtx =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!AudioCtx) return;

    try {
      if (!this.ctx) {
        this.ctx = new AudioCtx();
      }
      if (this.ctx.state === 'suspended') {
        await this.ctx.resume();
      }
      if (this.ctx.state === 'running' && !this.sourceNodeConnected) {
        const source = this.ctx.createMediaElementSource(this.audio);
        const analyser = this.ctx.createAnalyser();
        analyser.fftSize = 256;
        analyser.smoothingTimeConstant = 0.78;
        source.connect(analyser);
        analyser.connect(this.ctx.destination);
        this.analyser = analyser;
        this.freqBins = new Uint8Array(new ArrayBuffer(analyser.frequencyBinCount));
        this.sourceNodeConnected = true;
      }
    } catch {
      // Keep native <audio> playback uninterrupted
    }
  }

  private cancelFade(): void {
    if (this.fadeRafId !== null && typeof window !== 'undefined') {
      window.cancelAnimationFrame(this.fadeRafId);
      this.fadeRafId = null;
    }
  }

  private fadeVolume(targetVol: number, durationMs: number): void {
    const audio = this.audio;
    if (!audio || typeof window === 'undefined') return;
    this.cancelFade();
    this.currentTargetVol = targetVol;

    const clamped = Math.max(0, Math.min(1, targetVol));
    const startVol = audio.volume;
    if (durationMs <= 20 || Math.abs(clamped - startVol) < 0.01) {
      audio.volume = clamped;
      return;
    }

    const startTime = performance.now();
    const step = (now: number) => {
      const t = Math.min(1, (now - startTime) / durationMs);
      const eased = 1 - Math.pow(1 - t, 2);
      audio.volume = Math.max(0, Math.min(1, startVol + (clamped - startVol) * eased));
      if (t < 1) {
        this.fadeRafId = window.requestAnimationFrame(step);
      } else {
        this.fadeRafId = null;
      }
    };
    this.fadeRafId = window.requestAnimationFrame(step);
  }

  private clearUnlockListeners(): void {
    if (this.autoUnlockCleanup) {
      this.autoUnlockCleanup();
      this.autoUnlockCleanup = null;
    }
  }

  private attachUnlockListeners(): void {
    if (typeof window === 'undefined' || this.autoUnlockCleanup || this.armed || this.muted) {
      return;
    }

    const onFirstPointerDown = (ev: PointerEvent) => {
      if (this.armed || this.muted) {
        this.clearUnlockListeners();
        return;
      }
      const target = ev.target as Element | null;
      if (
        target?.closest?.('[data-sound-toggle="true"]') ||
        target?.closest?.('[data-audio-action="true"]')
      ) {
        return;
      }
      this.clearUnlockListeners();
      const info = this.getLatestSyncTarget?.();
      const seekSec = info?.snapshot.desiredTrackTimeSec ?? 0;
      const targetVol = info
        ? this.computeTargetVolume(
            info.snapshot.desiredTrackTimeSec,
            info.snapshot.isFinalNewYearLoop,
            info.isPreview,
            info.snapshot.secondsRemaining,
          )
        : CALM_LOOP_VOLUME;
      void this.playAtOffset(seekSec, targetVol);
    };

    const onFirstKeyDown = (ev: KeyboardEvent) => {
      if (this.armed || this.muted) {
        this.clearUnlockListeners();
        return;
      }
      const target = ev.target as Element | null;
      if (
        target?.closest?.('[data-sound-toggle="true"]') ||
        target?.closest?.('[data-audio-action="true"]')
      ) {
        return;
      }
      this.clearUnlockListeners();
      const info = this.getLatestSyncTarget?.();
      const seekSec = info?.snapshot.desiredTrackTimeSec ?? 0;
      const targetVol = info
        ? this.computeTargetVolume(
            info.snapshot.desiredTrackTimeSec,
            info.snapshot.isFinalNewYearLoop,
            info.isPreview,
            info.snapshot.secondsRemaining,
          )
        : CALM_LOOP_VOLUME;
      void this.playAtOffset(seekSec, targetVol);
    };

    window.addEventListener('pointerdown', onFirstPointerDown, { capture: true, passive: true });
    window.addEventListener('keydown', onFirstKeyDown, { capture: true, passive: true });

    this.autoUnlockCleanup = () => {
      window.removeEventListener('pointerdown', onFirstPointerDown, { capture: true });
      window.removeEventListener('keydown', onFirstKeyDown, { capture: true });
    };
  }

  private attachVisibilityHandler(): void {
    if (typeof document === 'undefined' || this.visibilityCleanup) return;

    const onVisibilityChange = () => {
      const audio = this.audio;
      if (!audio) return;

      if (document.hidden) {
        if (!audio.paused) {
          audio.pause();
        }
        return;
      }

      // Returned to foreground: snap right back to exact live phase-locked offset!
      if (this.armed && !this.muted) {
        const info = this.getLatestSyncTarget?.();
        const seekSec = info?.snapshot.desiredTrackTimeSec ?? audio.currentTime;
        const targetVol = info
          ? this.computeTargetVolume(
              info.snapshot.desiredTrackTimeSec,
              info.snapshot.isFinalNewYearLoop,
              info.isPreview,
              info.snapshot.secondsRemaining,
            )
          : CALM_LOOP_VOLUME;
        void this.playAtOffset(seekSec, targetVol);
      }
    };

    document.addEventListener('visibilitychange', onVisibilityChange);
    this.visibilityCleanup = () => {
      document.removeEventListener('visibilitychange', onVisibilityChange);
    };
  }

  private waitForMetadata(audio: HTMLAudioElement, timeoutMs = 4500): Promise<boolean> {
    if (audio.readyState >= 1) return Promise.resolve(true);
    return new Promise((resolve) => {
      let done = false;
      const finish = (ok: boolean) => {
        if (done) return;
        done = true;
        audio.removeEventListener('loadedmetadata', onReady);
        audio.removeEventListener('canplay', onReady);
        audio.removeEventListener('error', onErr);
        window.clearTimeout(timer);
        resolve(ok);
      };
      const onReady = () => finish(true);
      const onErr = () => finish(false);
      const timer = window.setTimeout(() => finish(audio.readyState >= 1), timeoutMs);
      audio.addEventListener('loadedmetadata', onReady, { once: true });
      audio.addEventListener('canplay', onReady, { once: true });
      audio.addEventListener('error', onErr, { once: true });
      if (audio.readyState === 0) {
        try {
          audio.load();
        } catch {
          // ignore
        }
      }
    });
  }

  /**
   * Initializes continuous phase-locked autoplay + visibility lifecycle.
   * Attempts immediate playback on mount; if blocked by autoplay policy, arms one-time
   * first-tap/keydown unlock so the song starts at the exact live phase offset on first touch!
   */
  public initAutoplay(
    getSyncTarget: () => { snapshot: SyncSnapshot; isPreview: boolean },
  ): () => void {
    this.initializedCount += 1;
    this.getLatestSyncTarget = getSyncTarget;
    this.ensureAudioElement();
    this.attachVisibilityHandler();

    if (!this.muted && !this.armed) {
      this.attachUnlockListeners();
      void this.tryAutoplayOnMount();
    }

    return () => {
      this.initializedCount = Math.max(0, this.initializedCount - 1);
      if (this.initializedCount === 0) {
        this.clearUnlockListeners();
        if (this.visibilityCleanup) {
          this.visibilityCleanup();
          this.visibilityCleanup = null;
        }
        this.cancelFade();
        if (this.audio && !this.audio.paused) {
          this.audio.pause();
        }
      }
    };
  }

  private async tryAutoplayOnMount(): Promise<void> {
    if (this.muted || this.armed || typeof document === 'undefined' || document.hidden) {
      return;
    }

    const token = ++this.playToken;
    const audio = this.ensureAudioElement();
    const info = this.getLatestSyncTarget?.();
    if (!audio || !info) return;

    const { snapshot, isPreview } = info;
    const targetVol = this.computeTargetVolume(
      snapshot.desiredTrackTimeSec,
      snapshot.isFinalNewYearLoop,
      isPreview,
      snapshot.secondsRemaining,
    );

    try {
      await this.waitForMetadata(audio, 2200);
      if (token !== this.playToken || this.muted || this.armed || document.hidden) return;
      const latest = this.getLatestSyncTarget?.();
      const seekSec = Math.max(
        0,
        Math.min(
          TRACK_DURATION_SEC - 0.15,
          latest?.snapshot.desiredTrackTimeSec ?? snapshot.desiredTrackTimeSec,
        ),
      );
      audio.loop = true;
      audio.muted = false;
      audio.volume = targetVol;
      if (audio.readyState >= 1) {
        try {
          audio.currentTime = seekSec;
        } catch {
          // ignore
        }
      }
      this.lastSeekAtMs = performance.now();
      await audio.play();
      if (token !== this.playToken || this.muted) {
        if (this.muted && !audio.paused) audio.pause();
        return;
      }
      this.armed = true;
      this.clearUnlockListeners();
      this.emit({
        armed: true,
        muted: false,
        isPlaying: true,
        trackTimeSec: audio.currentTime || seekSec,
        phase:
          (latest?.snapshot.secondsRemaining ?? snapshot.secondsRemaining) <= 0
            ? 'beat_drop_live'
            : 'synced_buildup',
      });
    } catch {
      // Blocked by browser autoplay policy — stay cleanly armed for first-tap unlock
      if (token === this.playToken && !this.armed && !this.muted && audio.paused) {
        this.attachUnlockListeners();
      }
    }
  }

  private async playAtOffset(trackTimeSec: number, targetVol: number): Promise<boolean> {
    this.clearUnlockListeners();
    const audio = this.ensureAudioElement();
    if (!audio) return false;

    const token = ++this.playToken;
    this.armed = true;
    this.muted = false;
    this.preDropLocked = false;
    this.playPending = true;

    const clampedSeek = Math.max(0, Math.min(TRACK_DURATION_SEC - 0.15, trackTimeSec));
    try {
      // Trigger audio.play() SYNCHRONOUSLY inside the user gesture (critical for iOS Safari & Telegram WebView)
      audio.loop = true;
      audio.muted = false;
      audio.volume = audio.readyState >= 1 ? Math.min(0.25, targetVol) : 0.01;
      if (audio.readyState >= 1) {
        try {
          audio.currentTime = clampedSeek;
        } catch {
          // retry right after play resolves
        }
      }
      this.lastSeekAtMs = performance.now();
      const playPromise = audio.play();

      // Resume/attach Web Audio Analyser in parallel without blocking play() gesture token
      void this.ensureAnalyser();

      await playPromise;
      if (token !== this.playToken || this.muted) {
        if (this.muted && !audio.paused) audio.pause();
        return false;
      }

      // Guarantee exact phase-locked seek once metadata & decoder frame are active
      const latestInfo = this.getLatestSyncTarget?.();
      const expectedSec = latestInfo ? latestInfo.snapshot.desiredTrackTimeSec : clampedSeek;
      const postDrift = Math.abs(
        circularTrackDriftSec(expectedSec, audio.currentTime, TRACK_DURATION_SEC),
      );
      if (postDrift > 0.25 && audio.readyState >= 1) {
        try {
          audio.currentTime = Math.max(0, Math.min(TRACK_DURATION_SEC - 0.15, expectedSec));
          this.lastSeekAtMs = performance.now();
        } catch {
          // next syncToClock tick will tighten if needed
        }
      }
      this.fadeVolume(targetVol, 850);
    } catch {
      // Retry cleanly on next sync tick if temporarily interrupted
    } finally {
      if (token === this.playToken) {
        this.playPending = false;
      }
    }

    if (token !== this.playToken) return false;

    const latestAfter = this.getLatestSyncTarget?.();
    const isDropLive =
      (latestAfter?.snapshot.secondsRemaining ?? 1) <= 0 || clampedSeek >= BEAT_DROP_SEC;
    this.emit({
      armed: true,
      muted: false,
      isPlaying: !audio.paused,
      trackTimeSec: audio.currentTime || clampedSeek,
      phase: isDropLive ? 'beat_drop_live' : 'synced_buildup',
    });
    return !audio.paused;
  }

  /** Starts/unlocks phase-locked continuous loop right inside a user tap */
  public async startSyncedLoop(
    desiredTrackTimeSec: number,
    isFinalNewYearLoop: boolean,
    isPreview: boolean,
    secondsRemaining: number,
  ): Promise<boolean> {
    const targetVol = this.computeTargetVolume(
      desiredTrackTimeSec,
      isFinalNewYearLoop,
      isPreview,
      secondsRemaining,
    );
    return this.playAtOffset(desiredTrackTimeSec, targetVol);
  }

  /** Jumps directly to a preview track offset (e.g. 295.0s = 4:55 for 20s preview, or 0.0s for full 5:15) */
  public async startPreviewAt(trackTimeSec: number): Promise<boolean> {
    const targetVol = trackTimeSec >= BEAT_DROP_SEC ? DROP_VOLUME : BUILDUP_VOLUME;
    return this.playAtOffset(trackTimeSec, targetVol);
  }

  /** Smoothly snaps playback back to the live phase-locked loop when exiting Preview mode */
  public returnToLiveLoop(snapshot: SyncSnapshot): void {
    this.preDropLocked = false;
    const targetVol = this.computeTargetVolume(
      snapshot.desiredTrackTimeSec,
      snapshot.isFinalNewYearLoop,
      false,
      snapshot.secondsRemaining,
    );
    if (!this.armed || this.muted) {
      this.emit({
        desiredTrackTimeSec: snapshot.desiredTrackTimeSec,
        driftMs: 0,
      });
      return;
    }
    void this.playAtOffset(snapshot.desiredTrackTimeSec, targetVol);
  }

  public async toggleMute(snapshot: SyncSnapshot, isPreview: boolean): Promise<boolean> {
    this.clearUnlockListeners();
    if (!this.armed) {
      return this.startSyncedLoop(
        snapshot.desiredTrackTimeSec,
        snapshot.isFinalNewYearLoop,
        isPreview,
        snapshot.secondsRemaining,
      );
    }

    if (!this.muted) {
      this.playToken += 1;
      this.muted = true;
      this.playPending = false;
      this.cancelFade();
      if (this.audio) {
        this.audio.muted = true;
        if (!this.audio.paused) this.audio.pause();
      }
      this.emit({
        muted: true,
        isPlaying: false,
        energyLevel: 0,
        bassLevel: 0,
      });
      return false;
    }

    // Unmute & snap cleanly to live phase-locked offset
    return this.startSyncedLoop(
      snapshot.desiredTrackTimeSec,
      snapshot.isFinalNewYearLoop,
      isPreview,
      snapshot.secondsRemaining,
    );
  }

  public sampleAudioLevels(desiredTrackTimeSec: number): { energyLevel: number; bassLevel: number } {
    const audio = this.audio;
    if (!audio || audio.paused || this.muted || !this.armed) {
      return { energyLevel: 0, bassLevel: 0 };
    }

    if (this.analyser && this.freqBins && this.ctx?.state === 'running') {
      this.analyser.getByteFrequencyData(this.freqBins);
      const bins = this.freqBins;
      let bassSum = 0;
      const bassCount = Math.min(10, bins.length);
      for (let i = 0; i < bassCount; i++) bassSum += bins[i];
      const bass = Math.min(1, bassSum / (bassCount * 215));

      let totalSum = 0;
      const energyCount = Math.min(56, bins.length);
      for (let i = 0; i < energyCount; i++) totalSum += bins[i];
      const energy = Math.min(1, totalSum / (energyCount * 175));

      if (energy > 0.015 || bass > 0.015) {
        return { energyLevel: energy, bassLevel: bass };
      }
    }

    // Musical pulse fallback if AnalyserNode unavailable or headless muted output
    const t = audio.currentTime || Math.max(0, desiredTrackTimeSec);
    const beatPhase = (t * 2.13) % 1;
    const isDropSection = t >= BEAT_DROP_SEC;
    const kick = Math.pow(Math.max(0, 1 - beatPhase * 2.6), 2);
    return {
      energyLevel: Math.min(1, isDropSection ? 0.48 + kick * 0.48 : 0.24 + kick * 0.36),
      bassLevel: Math.min(1, isDropSection ? 0.36 + kick * 0.64 : 0.16 + kick * 0.42),
    };
  }

  /**
   * Synchronizes continuous looping `<audio>` strictly to `snapshot.desiredTrackTimeSec`
   * using circular modular drift (`circularTrackDriftSec`), ignoring the ±0.7s wrap seam
   * and locking precisely before the final 10s so `5:15` lands stutter-free on `00:00:00 MMT`.
   */
  public syncToClock(snapshot: SyncSnapshot, isPreview: boolean): AudioSyncState {
    const audio = this.ensureAudioElement();
    const { desiredTrackTimeSec, secondsRemaining, isFinalNewYearLoop } = snapshot;
    const nowPerf = typeof performance !== 'undefined' ? performance.now() : Date.now();

    if (secondsRemaining > 14) {
      this.preDropLocked = false;
    }

    let phase: AudioSyncPhase = 'waiting_to_arm';
    if (!this.armed) {
      phase = 'waiting_to_arm';
    } else if (secondsRemaining <= 0) {
      phase = 'beat_drop_live';
    } else {
      phase = 'synced_buildup';
    }

    if (!audio || !this.armed || this.muted || (typeof document !== 'undefined' && document.hidden)) {
      if (audio && !audio.paused && (this.muted || !this.armed)) {
        audio.pause();
      }
      this.emit({
        armed: this.armed,
        muted: this.muted,
        isPlaying: false,
        trackTimeSec: desiredTrackTimeSec,
        desiredTrackTimeSec,
        driftMs: 0,
        phase,
        energyLevel: 0,
        bassLevel: 0,
      });
      return this.state;
    }

    audio.loop = true;

    // Smooth volume staging across calm loops (0.55) -> final run/preview (0.85) -> beat drop (0.95)
    const desiredVol = this.computeTargetVolume(
      desiredTrackTimeSec,
      isFinalNewYearLoop,
      isPreview,
      secondsRemaining,
    );
    if (!audio.paused && Math.abs(this.currentTargetVol - desiredVol) > 0.02) {
      this.fadeVolume(desiredVol, 900);
    }

    // Start playing if paused while armed & visible
    if (audio.paused && !this.playPending) {
      if (audio.readyState >= 1) {
        this.playPending = true;
        audio.muted = false;
        audio.volume = Math.min(0.22, desiredVol);
        const seekSec = Math.max(0, Math.min(TRACK_DURATION_SEC - 0.15, desiredTrackTimeSec));
        try {
          audio.currentTime = seekSec;
        } catch {
          // ignore
        }
        this.lastSeekAtMs = nowPerf;
        void audio
          .play()
          .then(() => {
            if (this.ctx?.state === 'suspended') {
              void this.ctx.resume().catch(() => {});
            }
            this.fadeVolume(desiredVol, 950);
          })
          .catch(() => {
            // Stay cleanly armed
          })
          .finally(() => {
            this.playPending = false;
          });
      } else {
        try {
          audio.load();
        } catch {
          // ignore
        }
      }
    } else if (!audio.paused && audio.readyState >= 2 && !audio.seeking) {
      // Ignore tiny seam wrap zone (< 0.7s from start/end) so natural browser loop never double-seeks
      const nearWrapSeam =
        desiredTrackTimeSec < WRAP_SEAM_GUARD_SEC ||
        desiredTrackTimeSec > TRACK_DURATION_SEC - WRAP_SEAM_GUARD_SEC;

      if (!nearWrapSeam) {
        const circularDrift = circularTrackDriftSec(
          desiredTrackTimeSec,
          audio.currentTime,
          TRACK_DURATION_SEC,
        );
        const absDrift = Math.abs(circularDrift);

        if ((isFinalNewYearLoop || isPreview) && secondsRemaining <= 12 && secondsRemaining >= 10) {
          // Precision pre-drop lock at T-12s..T-10s
          if (!this.preDropLocked && absDrift > 0.1 && nowPerf - this.lastSeekAtMs > 500) {
            audio.currentTime = desiredTrackTimeSec;
            this.lastSeekAtMs = nowPerf;
            this.preDropLocked = true;
          }
        } else if (
          (!isFinalNewYearLoop && !isPreview) ||
          secondsRemaining > 12 ||
          secondsRemaining < -1.5
        ) {
          // Normal phase-locked loop drift snap (> 0.35s)
          if (absDrift > 0.35 && nowPerf - this.lastSeekAtMs > 850) {
            audio.currentTime = desiredTrackTimeSec;
            this.lastSeekAtMs = nowPerf;
          }
        } else {
          // Final 10s -> exact 5:15 drop: zero seeks unless massive >1.5s stall
          if (absDrift > 1.5 && nowPerf - this.lastSeekAtMs > 1000) {
            audio.currentTime = desiredTrackTimeSec;
            this.lastSeekAtMs = nowPerf;
          }
        }
      }
    }

    const currentSec = audio.currentTime || 0;
    const signedDriftSec = audio.paused
      ? 0
      : -circularTrackDriftSec(desiredTrackTimeSec, currentSec, TRACK_DURATION_SEC);
    const driftMs = Math.round(signedDriftSec * 1000);
    const { energyLevel, bassLevel } = this.sampleAudioLevels(desiredTrackTimeSec);

    this.emit({
      armed: this.armed,
      muted: this.muted,
      isPlaying: !audio.paused,
      trackTimeSec: currentSec,
      desiredTrackTimeSec,
      driftMs,
      phase,
      energyLevel,
      bassLevel,
    });

    return this.state;
  }
}

export const audioSyncEngine = new AudioSyncEngine();
