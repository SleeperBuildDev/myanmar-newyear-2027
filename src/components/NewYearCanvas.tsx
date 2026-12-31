import { useEffect, useRef, useState } from 'react';
import type { NewYearCanvasProps } from '../types/countdown';
import { NewYearScene } from '../three/NewYearScene';

/**
 * Full-viewport True 3D WebGL Myanmar New Year 2027 Cryo-Cyber Stage
 * & Continuous Audio-Reactive 5:15 Beat-Drop Fireworks Canvas.
 * Mobile-first (390x844 Telegram WebView) + 1440x900 Desktop.
 */
export function NewYearCanvas(props: NewYearCanvasProps) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const sceneRef = useRef<NewYearScene | null>(null);

  const [webglUnavailable, setWebglUnavailable] = useState(false);
  const [contextLost, setContextLost] = useState(false);
  const [systemReducedMotion, setSystemReducedMotion] = useState(() => {
    if (typeof window === 'undefined' || !window.matchMedia) return false;
    return window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  });

  useEffect(() => {
    if (typeof window === 'undefined' || !window.matchMedia) return;
    const mq = window.matchMedia('(prefers-reduced-motion: reduce)');
    const onChange = (ev: MediaQueryListEvent) =>
      setSystemReducedMotion(ev.matches);
    mq.addEventListener('change', onChange);
    return () => mq.removeEventListener('change', onChange);
  }, []);

  const effectiveReducedMotion = Boolean(
    props.reducedMotion || systemReducedMotion
  );

  const initialPropsRef = useRef<NewYearCanvasProps>({
    ...props,
    reducedMotion: effectiveReducedMotion,
  });

  useEffect(() => {
    const container = containerRef.current;
    if (!container) return;

    let instance: NewYearScene | null = null;
    try {
      instance = new NewYearScene(
        container,
        {
          onContextLost: (lost) => setContextLost(lost),
        },
        initialPropsRef.current
      );
      sceneRef.current = instance;
      setWebglUnavailable(false);
    } catch {
      setWebglUnavailable(true);
    }

    return () => {
      instance?.dispose();
      sceneRef.current = null;
    };
  }, []);

  useEffect(() => {
    sceneRef.current?.syncProps({
      stage: props.stage,
      secondsRemaining: props.secondsRemaining,
      beatDropProgress: props.beatDropProgress,
      audioEnergy: props.audioEnergy,
      bassLevel: props.bassLevel,
      dropTriggeredAtMs: props.dropTriggeredAtMs,
      reducedMotion: effectiveReducedMotion,
    });
  }, [
    props.stage,
    props.secondsRemaining,
    props.beatDropProgress,
    props.audioEnergy,
    props.bassLevel,
    props.dropTriggeredAtMs,
    effectiveReducedMotion,
  ]);

  return (
    <div
      ref={containerRef}
      className="fixed inset-0 h-full w-full overflow-hidden select-none"
      style={{
        background:
          'radial-gradient(circle at 50% 45%, rgba(255, 26, 53, 0.16) 0%, rgba(13, 5, 12, 0.9) 38%, #04060D 100%)',
      }}
    >
      {(webglUnavailable || contextLost) && (
        <div className="pointer-events-none absolute inset-0 flex items-center justify-center">
          <div className="relative flex flex-col items-center justify-center -translate-y-4">
            <div
              className="absolute h-64 w-64 rounded-full blur-3xl opacity-60"
              style={{
                background:
                  'radial-gradient(circle, rgba(34,236,255,0.45) 0%, rgba(255,26,53,0.28) 55%, transparent 76%)',
              }}
            />
            <div className="relative flex h-44 w-44 flex-col items-center justify-center rounded-full border-2 border-[#22ECFF]/75 bg-[#04060D]/90 shadow-[0_0_32px_rgba(255,26,53,0.5)]">
              <span className="font-mono text-xs tracking-widest text-[#22ECFF]">
                MMT +06:30
              </span>
              <span className="font-display text-5xl font-bold tracking-wider text-[#F2F8FF]">
                2027
              </span>
              <span className="font-mono text-[11px] tracking-wider text-[#FF1A35]">
                5:15 DROP
              </span>
            </div>
            {contextLost && (
              <span className="mt-3 rounded-full border border-[#22ECFF]/40 bg-[#04060D]/85 px-3 py-1 text-xs font-medium tracking-wide text-[#22ECFF]">
                Restoring 3D Stage…
              </span>
            )}
          </div>
        </div>
      )}
    </div>
  );
}

export default NewYearCanvas;
