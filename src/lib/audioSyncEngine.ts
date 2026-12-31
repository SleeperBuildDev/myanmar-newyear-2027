/**
 * Myanmar New Year 2027 — Precision 5:15 (315.0s) Beat-Drop Audio Sync Engine
 * - Loads strict CBR 160k MP3 (`assets/newyear-drop-track.mp3`, 500.02s duration, beat drop at 315.0s).
 * - Mobile autoplay priming inside user gesture so phones armed before 23:54:45 MMT start automatically
 *   at the exact millisecond the buildup window opens!
 * - Zero-stutter pre-drop precision lock (T-12s..T-10s) so 10..1 -> 00:00:00 (5:15) plays 100% smoothly!
 * - Live Web Audio AnalyserNode feeding `energyLevel` (0..1) and `bassLevel` (0..1) to 3D Fireworks & EQ.
 */

import type { AudioSyncPhase, AudioSyncState } from '../types/countdown';
import { BEAT_DROP_SEC, TRACK_DURATION_SEC } from './beatSyncMath';

const AUDIO_ELEMENT_ID = 'ny2027-drop-audio';
const BUILDUP_VOLUME = 0.85;
const DROP_VOLUME = 0.95;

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
  private lastSeekAtMs = 0;
  private fadeRafId: number | null = null;
  private currentTargetVol = BUILDUP_VOLUME;

  private autoArmCleanup: (() => void) | null = null;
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

  public ensureAudioElement(): HTMLAudioElement | null {
    if (typeof window === 'undefined' || typeof document === 'undefined') return null;

    if (this.audio && document.contains(this.audio)) {
      return this.audio;
    }

    const existing = document.getElementById(AUDIO_ELEMENT_ID) as HTMLAudioElement | null;
    if (existing) {
      this.audio = existing;
      return existing;
    }

    const audio = document.createElement('audio');
    audio.id = AUDIO_ELEMENT_ID;
    audio.setAttribute('data-role', 'ny2027-track');
    audio.preload = 'auto';
    audio.crossOrigin = 'anonymous';
    audio.setAttribute('playsinline', '');
    audio.src = this.getTrackUrl();
    audio.volume = BUILDUP_VOLUME;
    audio.muted = false;
    audio.style.display = 'none';
    document.body.appendChild(audio);

    this.audio = audio;
    return audio;
  }

  /**
   * Connects AnalyserNode ONLY after AudioContext is running inside a user gesture
   * so a suspended AudioContext can never silence HTMLAudioElement playback.
   */
  private async ensureAnalyserInGesture(): Promise<void> {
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
      // Graceful fallback — keep native <audio> playback working cleanly without AnalyserNode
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

  private clearAutoArmListeners(): void {
    if (this.autoArmCleanup) {
      this.autoArmCleanup();
      this.autoArmCleanup = null;
    }
  }

  /**
   * Attaches a one-time silent auto-arm listener on the user's first page interaction
   * (skipping explicit Sound Toggle / Preview buttons so they handle their own exact gesture).
   */
  public initAutoArm(getDesiredTrackTimeSec: () => number): () => void {
    this.initializedCount += 1;
    this.ensureAudioElement();

    if (typeof window !== 'undefined' && !this.autoArmCleanup && !this.armed && !this.muted) {
      const onFirstGesture = (ev: PointerEvent) => {
        if (this.armed || this.muted) {
          this.clearAutoArmListeners();
          return;
        }
        const target = ev.target as Element | null;
        if (
          target?.closest?.('[data-sound-toggle="true"]') ||
          target?.closest?.('[data-audio-action="true"]')
        ) {
          return;
        }
        this.clearAutoArmListeners();
        const desired = getDesiredTrackTimeSec();
        void this.armAudio(desired >= 0 && desired < TRACK_DURATION_SEC ? desired : undefined);
      };

      window.addEventListener('pointerdown', onFirstGesture, { capture: true, passive: true });
      this.autoArmCleanup = () => {
        window.removeEventListener('pointerdown', onFirstGesture, { capture: true });
      };
    }

    return () => {
      this.initializedCount = Math.max(0, this.initializedCount - 1);
      if (this.initializedCount === 0) {
        this.clearAutoArmListeners();
        this.cancelFade();
        if (this.audio && !this.audio.paused) {
          this.audio.pause();
        }
      }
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
   * Unlocks browser audio policy cleanly inside a user gesture.
   * - If `immediateSeekSec` is inside `[0, TRACK_DURATION_SEC)`, seeks accurately and plays immediately.
   * - Otherwise primes `<audio>` silently (`muted -> play -> pause -> unmuted`) for exact 23:54:45 MMT launch!
   */
  public async armAudio(immediateSeekSec?: number): Promise<boolean> {
    this.clearAutoArmListeners();
    const audio = this.ensureAudioElement();
    if (!audio) return false;

    this.armed = true;
    this.muted = false;
    this.preDropLocked = false;

    await this.ensureAnalyserInGesture();

    const shouldPlayImmediately =
      typeof immediateSeekSec === 'number' &&
      Number.isFinite(immediateSeekSec) &&
      immediateSeekSec >= 0 &&
      immediateSeekSec < TRACK_DURATION_SEC;

    if (shouldPlayImmediately) {
      const seekSec = Math.max(0, Math.min(TRACK_DURATION_SEC - 0.2, immediateSeekSec));
      this.playPending = true;
      try {
        await this.waitForMetadata(audio);
        audio.muted = false;
        const targetVol = seekSec >= BEAT_DROP_SEC ? DROP_VOLUME : BUILDUP_VOLUME;
        audio.volume = 0.22;
        try {
          audio.currentTime = seekSec;
        } catch {
          // retry seek after play if media needed buffering
        }
        this.lastSeekAtMs = performance.now();
        await audio.play();
        if (Math.abs(audio.currentTime - seekSec) > 0.35 && audio.readyState >= 2) {
          audio.currentTime = seekSec;
        }
        this.fadeVolume(targetVol, 900);
      } catch {
        // Keep armed=true so next gesture or sync tick retries cleanly
      } finally {
        this.playPending = false;
      }
    } else {
      // Standby priming before 23:54:45 MMT so mobile Chrome/Safari permits automatic launch at T-315s
      try {
        audio.muted = true;
        await audio.play();
        audio.pause();
        if (audio.readyState >= 1) {
          audio.currentTime = 0;
        }
      } catch {
        // Some browsers allow unprimed play later or on next tap
      } finally {
        audio.muted = false;
        audio.volume = BUILDUP_VOLUME;
      }
    }

    const phase: AudioSyncPhase = shouldPlayImmediately
      ? immediateSeekSec! >= BEAT_DROP_SEC
        ? 'beat_drop_live'
        : 'synced_buildup'
      : 'armed_standby';

    this.emit({
      armed: true,
      muted: false,
      isPlaying: !audio.paused,
      trackTimeSec: audio.currentTime || 0,
      phase,
    });
    return true;
  }

  /**
   * Forces an immediate jump to a specific preview track position (e.g. 295.0s = 4:55 for 20s preview, or 0.0s for full 5:15).
   */
  public async startPreviewAt(trackTimeSec: number): Promise<boolean> {
    this.preDropLocked = false;
    return this.armAudio(Math.max(0, Math.min(TRACK_DURATION_SEC - 0.5, trackTimeSec)));
  }

  /**
   * Stops active playback when exiting preview back to live standby (keeps armed state cleanly!).
   */
  public resetToStandby(liveDesiredTrackTimeSec: number): void {
    this.preDropLocked = false;
    this.cancelFade();
    const audio = this.audio;
    if (audio && liveDesiredTrackTimeSec < 0) {
      if (!audio.paused) audio.pause();
      if (audio.readyState >= 1) {
        try {
          audio.currentTime = 0;
        } catch {
          // ignore
        }
      }
      this.emit({
        isPlaying: false,
        trackTimeSec: 0,
        desiredTrackTimeSec: liveDesiredTrackTimeSec,
        driftMs: 0,
        phase: this.armed ? 'armed_standby' : 'waiting_to_arm',
        energyLevel: 0,
        bassLevel: 0,
      });
    }
  }

  public async toggleMute(currentDesiredTrackTimeSec: number): Promise<boolean> {
    this.clearAutoArmListeners();
    if (!this.armed) {
      await this.armAudio(
        currentDesiredTrackTimeSec >= 0 && currentDesiredTrackTimeSec < TRACK_DURATION_SEC
          ? currentDesiredTrackTimeSec
          : undefined,
      );
      return true;
    }

    if (!this.muted) {
      this.muted = true;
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

    // Unmute & re-lock cleanly
    this.muted = false;
    this.preDropLocked = false;
    await this.ensureAnalyserInGesture();

    if (this.audio) {
      this.audio.muted = false;
      if (
        currentDesiredTrackTimeSec >= 0 &&
        currentDesiredTrackTimeSec < TRACK_DURATION_SEC
      ) {
        await this.armAudio(currentDesiredTrackTimeSec);
        return true;
      }
    }

    this.emit({ muted: false });
    return true;
  }

  /**
   * Samples live FFT `energyLevel` (0..1) and `bassLevel` (0..1) for 3D Fireworks & EQ.
   */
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

    // Smooth musical fallback pulse (if AnalyserNode unavailable or headless silent output)
    const t = audio.currentTime || Math.max(0, desiredTrackTimeSec);
    const beatPhase = (t * 2.13) % 1;
    const isPostDrop = t >= BEAT_DROP_SEC;
    const kick = Math.pow(Math.max(0, 1 - beatPhase * 2.6), 2);
    const bassLevel = isPostDrop ? 0.35 + kick * 0.65 : 0.16 + kick * 0.42;
    const energyLevel = isPostDrop ? 0.48 + kick * 0.48 : 0.24 + kick * 0.35;
    return {
      energyLevel: Math.min(1, energyLevel),
      bassLevel: Math.min(1, bassLevel),
    };
  }

  /**
   * Synchronizes `<audio>` playback strictly to `desiredTrackTimeSec` (`315.0 - secondsRemaining`).
   * - Never spams seeks when `readyState < 2`.
   * - Performs one crisp pre-drop lock at T-12s..T-10s so final `10..1 -> 00:00:00 (5:15)` is stutter-free!
   */
  public syncToClock(desiredTrackTimeSec: number, secondsRemaining: number): AudioSyncState {
    const audio = this.ensureAudioElement();
    const nowPerf = typeof performance !== 'undefined' ? performance.now() : Date.now();

    if (secondsRemaining > 14) {
      this.preDropLocked = false;
    }

    let phase: AudioSyncPhase = 'waiting_to_arm';
    if (!this.armed) {
      phase = 'waiting_to_arm';
    } else if (desiredTrackTimeSec < 0) {
      phase = 'armed_standby';
    } else if (desiredTrackTimeSec >= TRACK_DURATION_SEC) {
      phase = 'finished';
    } else if (desiredTrackTimeSec >= BEAT_DROP_SEC) {
      phase = 'beat_drop_live';
    } else {
      phase = 'synced_buildup';
    }

    if (!audio || !this.armed || this.muted) {
      if (audio && !audio.paused) audio.pause();
      this.emit({
        armed: this.armed,
        muted: this.muted,
        isPlaying: false,
        trackTimeSec: audio?.currentTime ?? 0,
        desiredTrackTimeSec,
        driftMs: 0,
        phase,
        energyLevel: 0,
        bassLevel: 0,
      });
      return this.state;
    }

    // Outside active track window
    if (desiredTrackTimeSec < 0 || desiredTrackTimeSec >= TRACK_DURATION_SEC) {
      if (!audio.paused) audio.pause();
      if (desiredTrackTimeSec < 0 && audio.readyState >= 1 && audio.currentTime > 0.2) {
        try {
          audio.currentTime = 0;
        } catch {
          // ignore
        }
      }
      this.emit({
        armed: this.armed,
        muted: this.muted,
        isPlaying: false,
        trackTimeSec: desiredTrackTimeSec < 0 ? 0 : TRACK_DURATION_SEC,
        desiredTrackTimeSec,
        driftMs: 0,
        phase,
        energyLevel: 0,
        bassLevel: 0,
      });
      return this.state;
    }

    // Smooth volume boost right onto the 5:15 Beat Drop (0.85 -> 0.95)
    const desiredVol = desiredTrackTimeSec >= BEAT_DROP_SEC ? DROP_VOLUME : BUILDUP_VOLUME;
    if (!audio.paused && Math.abs(this.currentTargetVol - desiredVol) > 0.02) {
      this.fadeVolume(desiredVol, 600);
    }

    // Start playback if paused inside [0, TRACK_DURATION_SEC)
    if (audio.paused && !this.playPending) {
      if (audio.readyState >= 1) {
        this.playPending = true;
        audio.muted = false;
        audio.volume = 0.2;
        try {
          audio.currentTime = desiredTrackTimeSec;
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
            this.fadeVolume(desiredVol, 1200);
          })
          .catch(() => {
            // Browser blocked unexpected play — stay cleanly armed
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
      // Drift monitoring & precision lock
      const driftSec = audio.currentTime - desiredTrackTimeSec;
      const absDrift = Math.abs(driftSec);

      if (secondsRemaining <= 12 && secondsRemaining >= 10) {
        // Precision pre-drop lock before final 10 seconds begin
        if (!this.preDropLocked && absDrift > 0.1 && nowPerf - this.lastSeekAtMs > 500) {
          audio.currentTime = desiredTrackTimeSec;
          this.lastSeekAtMs = nowPerf;
          this.preDropLocked = true;
        }
      } else if (secondsRemaining > 12 || secondsRemaining < -1.5) {
        // Normal drift snap (> 0.32s)
        if (absDrift > 0.32 && nowPerf - this.lastSeekAtMs > 850) {
          audio.currentTime = desiredTrackTimeSec;
          this.lastSeekAtMs = nowPerf;
        }
      } else {
        // Final 10s -> exact 5:15 drop: ZERO seek stutter unless massive >1.5s tab stall
        if (absDrift > 1.5 && nowPerf - this.lastSeekAtMs > 1000) {
          audio.currentTime = desiredTrackTimeSec;
          this.lastSeekAtMs = nowPerf;
        }
      }
    }

    const currentSec = audio.currentTime || 0;
    const driftMs = audio.paused ? 0 : Math.round((currentSec - desiredTrackTimeSec) * 1000);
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
