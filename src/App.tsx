import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import type { AudioSyncState, Language, PreviewMode } from './types/countdown';
import {
  BEAT_DROP_SEC,
  TARGET_NEW_YEAR_MS,
  computeSyncSnapshot,
} from './lib/beatSyncMath';
import {
  getCachedServerTimeOffsetMs,
  getSyncedNowMs,
  syncServerTimeOffsetMs,
} from './lib/timeSync';
import { setHardRefreshPaused } from './lib/versionGuard';
import { audioSyncEngine } from './lib/audioSyncEngine';
import { NewYearCanvas } from './components/NewYearCanvas';
import { HeaderBar } from './components/HeaderBar';
import { CountdownHUD } from './components/CountdownHUD';
import { SyncDock } from './components/SyncDock';
import { NewYearOverlay } from './components/NewYearOverlay';
import { InfoModal } from './components/InfoModal';

const LANG_STORAGE_KEY = 'ny2027_lang_v1';

function readInitialLanguage(): Language {
  if (typeof window === 'undefined') return 'en';
  try {
    const saved = window.localStorage.getItem(LANG_STORAGE_KEY);
    if (saved === 'en' || saved === 'my') return saved;
  } catch {
    // ignore
  }
  return 'en';
}

function readReducedMotion(): boolean {
  if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') {
    return false;
  }
  return window.matchMedia('(prefers-reduced-motion: reduce)').matches;
}

export function App() {
  const [lang, setLang] = useState<Language>(readInitialLanguage);
  const [reducedMotion, setReducedMotion] = useState<boolean>(readReducedMotion);
  const [serverOffsetMs, setServerOffsetMs] = useState<number>(() =>
    getCachedServerTimeOffsetMs(),
  );

  // Preview rehearsal mode ('live' | 'preview_20s' | 'preview_full')
  const [previewMode, setPreviewMode] = useState<PreviewMode>('live');
  const [previewTargetMs, setPreviewTargetMs] = useState<number>(0);

  // High-frequency synchronized clock & audio state
  const [nowMs, setNowMs] = useState<number>(() => getSyncedNowMs());
  const [audioState, setAudioState] = useState<AudioSyncState>(() =>
    audioSyncEngine.getState(),
  );
  const [dropTriggeredAtMs, setDropTriggeredAtMs] = useState<number | null>(null);
  const [celebrationMinimized, setCelebrationMinimized] = useState(false);
  const [infoOpen, setInfoOpen] = useState(false);

  const previewRef = useRef<{ mode: PreviewMode; targetMs: number }>({
    mode: 'live',
    targetMs: 0,
  });
  previewRef.current = { mode: previewMode, targetMs: previewTargetMs };

  const prevStageRef = useRef<string>('calm');

  // Persist language & update <html lang data-lang>
  useEffect(() => {
    document.documentElement.lang = lang;
    document.documentElement.dataset.lang = lang;
    try {
      window.localStorage.setItem(LANG_STORAGE_KEY, lang);
    } catch {
      // ignore
    }
  }, [lang]);

  // Watch prefers-reduced-motion
  useEffect(() => {
    if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') return;
    const mq = window.matchMedia('(prefers-reduced-motion: reduce)');
    const onChange = (e: MediaQueryListEvent) => setReducedMotion(e.matches);
    mq.addEventListener('change', onChange);
    return () => mq.removeEventListener('change', onChange);
  }, []);

  // Authoritative server clock sync on mount + every 60s
  useEffect(() => {
    let active = true;
    const syncClock = async () => {
      const offset = await syncServerTimeOffsetMs();
      if (active) {
        setServerOffsetMs(offset);
        if (previewRef.current.mode === 'live') {
          setNowMs(getSyncedNowMs());
        }
      }
    };
    void syncClock();
    const id = window.setInterval(() => {
      void syncClock();
    }, 60_000);
    return () => {
      active = false;
      window.clearInterval(id);
    };
  }, []);

  // Subscribe to AudioSyncEngine + initialize immediate continuous phase-locked autoplay + first-tap unlock
  useEffect(() => {
    const unsub = audioSyncEngine.subscribe(setAudioState);
    const cleanupAutoplay = audioSyncEngine.initAutoplay(() => {
      const p = previewRef.current;
      const effNow = p.mode === 'live' ? getSyncedNowMs() : Date.now();
      const effTarget = p.mode === 'live' ? TARGET_NEW_YEAR_MS : p.targetMs;
      return {
        snapshot: computeSyncSnapshot(effNow, effTarget),
        isPreview: p.mode !== 'live',
      };
    });
    return () => {
      cleanupAutoplay();
      unsub();
    };
  }, []);

  // High-frequency 50ms sync heartbeat driving both Countdown & continuous phase-locked AudioSyncEngine
  useEffect(() => {
    const tick = () => {
      const p = previewRef.current;
      const effNow = p.mode === 'live' ? getSyncedNowMs() : Date.now();
      const effTarget = p.mode === 'live' ? TARGET_NEW_YEAR_MS : p.targetMs;
      setNowMs(effNow);

      const snap = computeSyncSnapshot(effNow, effTarget);
      audioSyncEngine.syncToClock(snap, p.mode !== 'live');
    };

    tick();
    const id = window.setInterval(tick, 50);
    return () => window.clearInterval(id);
  }, []);

  const activeTargetMs = previewMode === 'live' ? TARGET_NEW_YEAR_MS : previewTargetMs;
  const snapshot = useMemo(
    () => computeSyncSnapshot(nowMs, activeTargetMs),
    [nowMs, activeTargetMs],
  );

  // Pause background versionGuard checks during final10 & celebration so beat-drop never reloads mid-show
  useEffect(() => {
    setHardRefreshPaused(snapshot.stage === 'final10' || snapshot.stage === 'celebration');
    return () => {
      setHardRefreshPaused(false);
    };
  }, [snapshot.stage]);

  // Trigger Mega Supernova + 3D Fireworks at the exact moment stage hits 'celebration'
  useEffect(() => {
    if (snapshot.stage === 'celebration' && prevStageRef.current !== 'celebration') {
      setDropTriggeredAtMs(Date.now());
      setCelebrationMinimized(false);
    } else if (snapshot.stage !== 'celebration' && dropTriggeredAtMs !== null) {
      setDropTriggeredAtMs(null);
      setCelebrationMinimized(false);
    }
    prevStageRef.current = snapshot.stage;
  }, [snapshot.stage, dropTriggeredAtMs]);

  // User Actions
  const handleToggleLang = useCallback(() => {
    setLang((prev) => (prev === 'en' ? 'my' : 'en'));
  }, []);

  const handleArmAudio = useCallback(() => {
    const p = previewRef.current;
    const effNow = p.mode === 'live' ? getSyncedNowMs() : Date.now();
    const effTarget = p.mode === 'live' ? TARGET_NEW_YEAR_MS : p.targetMs;
    const snap = computeSyncSnapshot(effNow, effTarget);
    void audioSyncEngine.startSyncedLoop(
      snap.desiredTrackTimeSec,
      snap.isFinalNewYearLoop,
      p.mode !== 'live',
      snap.secondsRemaining,
    );
  }, []);

  const handleToggleMute = useCallback(() => {
    const p = previewRef.current;
    const effNow = p.mode === 'live' ? getSyncedNowMs() : Date.now();
    const effTarget = p.mode === 'live' ? TARGET_NEW_YEAR_MS : p.targetMs;
    const snap = computeSyncSnapshot(effNow, effTarget);
    void audioSyncEngine.toggleMute(snap, p.mode !== 'live');
  }, []);

  const handleStartPreview20s = useCallback(() => {
    const now = Date.now();
    const target = now + 20_000; // Exact T-20s -> song seeks to 4:55 (295.0s) -> hits 5:15 drop at 00:00:00!
    previewRef.current = { mode: 'preview_20s', targetMs: target };
    prevStageRef.current = 'hyperdrive';
    setDropTriggeredAtMs(null);
    setCelebrationMinimized(false);
    setPreviewTargetMs(target);
    setPreviewMode('preview_20s');
    setNowMs(now);
    void audioSyncEngine.startPreviewAt(BEAT_DROP_SEC - 20.0);
  }, []);

  const handleStartPreviewFull = useCallback(() => {
    const now = Date.now();
    const target = now + BEAT_DROP_SEC * 1000; // Exact T-05:15 -> song starts at 0:00!
    previewRef.current = { mode: 'preview_full', targetMs: target };
    prevStageRef.current = 'sync_live';
    setDropTriggeredAtMs(null);
    setCelebrationMinimized(false);
    setPreviewTargetMs(target);
    setPreviewMode('preview_full');
    setNowMs(now);
    void audioSyncEngine.startPreviewAt(0);
  }, []);

  const handleExitPreview = useCallback(() => {
    const liveNow = getSyncedNowMs();
    const liveSnap = computeSyncSnapshot(liveNow, TARGET_NEW_YEAR_MS);
    previewRef.current = { mode: 'live', targetMs: 0 };
    prevStageRef.current = liveSnap.stage;
    setPreviewMode('live');
    setPreviewTargetMs(0);
    setDropTriggeredAtMs(liveSnap.stage === 'celebration' ? Date.now() : null);
    setCelebrationMinimized(false);
    setNowMs(liveNow);
    audioSyncEngine.returnToLiveLoop(liveSnap);
  }, []);

  return (
    <div className="relative h-[100dvh] w-full overflow-hidden bg-[#04060D] text-[#F2F8FF] select-none">
      {/* LAYER 0: Full-Bleed Audio-Reactive 3D Cryo-Cyber 2027 Core & Fireworks */}
      <div className="fixed inset-0 z-0">
        <NewYearCanvas
          stage={snapshot.stage}
          secondsRemaining={snapshot.secondsRemaining}
          beatDropProgress={snapshot.beatDropProgress}
          audioEnergy={audioState.energyLevel}
          bassLevel={audioState.bassLevel}
          dropTriggeredAtMs={dropTriggeredAtMs}
          reducedMotion={reducedMotion}
        />
      </div>

      {/* Subtle Abyssal Top & Bottom Vignettes for crisp HUD legibility */}
      <div
        aria-hidden="true"
        className="pointer-events-none fixed inset-x-0 top-0 z-[5] h-40 bg-gradient-to-b from-[#04060D]/80 via-[#04060D]/30 to-transparent"
      />
      <div
        aria-hidden="true"
        className="pointer-events-none fixed inset-x-0 bottom-0 z-[5] h-48 bg-gradient-to-t from-[#04060D]/88 via-[#04060D]/34 to-transparent"
      />

      {/* LAYER 1: Mobile-First Cryo-Cyber HUD Shell */}
      <div className="pointer-events-none relative z-10 flex h-[100dvh] w-full flex-col justify-between">
        <div className="flex w-full flex-col">
          <HeaderBar
            lang={lang}
            onToggleLang={handleToggleLang}
            audioState={audioState}
            onArmAudio={handleArmAudio}
            onToggleMute={handleToggleMute}
            onOpenInfo={() => setInfoOpen(true)}
          />

          <CountdownHUD
            lang={lang}
            stage={snapshot.stage}
            secondsRemaining={snapshot.secondsRemaining}
            previewMode={previewMode}
            onExitPreview={handleExitPreview}
            reducedMotion={reducedMotion}
          />
        </div>

        {/* Center Unobstructed 3D Stage */}
        <div className="pointer-events-none flex-1" />

        {/* Bottom Beat-Drop Audio Sync Command Dock */}
        <SyncDock
          lang={lang}
          stage={snapshot.stage}
          audioState={audioState}
          previewMode={previewMode}
          celebrationMinimized={celebrationMinimized}
          onArmAudio={handleArmAudio}
          onToggleMute={handleToggleMute}
          onStartPreview20s={handleStartPreview20s}
          onExitPreview={handleExitPreview}
          onRestoreCelebrationCard={() => setCelebrationMinimized(false)}
        />
      </div>

      {/* LAYER 2: 00:00:00 Beat-Drop Celebration Card (semi-translucent over live 3D Fireworks) */}
      <NewYearOverlay
        lang={lang}
        stage={snapshot.stage}
        audioState={audioState}
        previewMode={previewMode}
        minimized={celebrationMinimized}
        onWatchFireworks={() => setCelebrationMinimized(true)}
        onReplayDrop={handleStartPreview20s}
        onBackToLive={handleExitPreview}
        reducedMotion={reducedMotion}
      />

      {/* LAYER 3: 5:15 Beat-Drop Sync Schedule & Full Buildup Preview Modal */}
      <InfoModal
        open={infoOpen}
        lang={lang}
        serverOffsetMs={serverOffsetMs}
        onStartPreviewFull={handleStartPreviewFull}
        onStartPreview20s={handleStartPreview20s}
        onClose={() => setInfoOpen(false)}
      />
    </div>
  );
}

export default App;
