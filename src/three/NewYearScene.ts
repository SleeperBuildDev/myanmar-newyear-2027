import * as THREE from 'three';
import gsap from 'gsap';
import type { CountdownStage, NewYearCanvasProps } from '../types/countdown';
import { CryoAtmosphere3D } from './CryoAtmosphere3D';
import { NewYearCore3D } from './NewYearCore3D';
import { NewYearFireworks3D } from './NewYearFireworks3D';
import { NewYearOrbits3D } from './NewYearOrbits3D';
import { NY_PALETTE, STAGE_PARAMS, damp } from './types';

export interface NewYearSceneCallbacks {
  onContextLost?: (lost: boolean) => void;
}

interface ActivePointer {
  id: number;
  x: number;
  y: number;
}

/**
 * Master Three.js + GSAP 3D WebGL Controller for the Myanmar New Year 2027
 * Cryo-Cyber Stage & Audio-Reactive 5:15 Beat-Drop Fireworks.
 * Mobile-first 390x844 Telegram WebView at 60fps -> 1440x900 desktop.
 */
export class NewYearScene {
  private readonly container: HTMLElement;
  private readonly callbacks: NewYearSceneCallbacks;

  private readonly renderer: THREE.WebGLRenderer;
  private readonly scene: THREE.Scene;
  private readonly camera: THREE.PerspectiveCamera;

  private readonly atmosphere: CryoAtmosphere3D;
  private readonly core: NewYearCore3D;
  private readonly orbits: NewYearOrbits3D;
  private readonly fireworks: NewYearFireworks3D;

  private readonly resizeObserver: ResizeObserver;
  private rafId: number | null = null;
  private lastTimestamp = 0;
  private isPaused = false;
  private isContextLost = false;
  private isDisposed = false;

  // Responsive viewport state
  private width = 390;
  private height = 844;
  private isPortrait = true;
  private baseDistance = 26.5;

  // Spherical interactive orbit camera state
  private readonly camState = {
    theta: 0.14,
    phi: 1.38,
    zoomMultiplier: 1.0,
    stageZoom: 1.0,
  };
  private thetaVel = 0;
  private phiVel = 0;
  private userIdleSeconds = 10;

  // Micro camera-shake state (final10 ticks + 5:15 beat drop punch!)
  private shakeMagnitude = 0;
  private shakeSeed = 0;

  // Multi-touch / mouse pointer state
  private readonly pointers = new Map<number, ActivePointer>();
  private pinchStartDist = 0;
  private pinchStartZoom = 1.0;

  private stageTween: gsap.core.Tween | null = null;

  // Live synced props
  private stage: CountdownStage = 'calm';
  private beatDropProgress = 0;
  private audioEnergy = 0;
  private bassLevel = 0;
  private reducedMotion = false;
  private lastFinal10Second: number | null = null;
  private lastDropTriggeredAtMs: number | null = null;
  private bassRippleCooldown = 0;
  private prevBassLevel = 0;

  private readonly tmpTarget = new THREE.Vector3(0, 0, 0);

  constructor(
    container: HTMLElement,
    callbacks: NewYearSceneCallbacks,
    initialProps: NewYearCanvasProps
  ) {
    this.container = container;
    this.callbacks = callbacks;

    const rect = container.getBoundingClientRect();
    this.width = Math.max(1, Math.round(rect.width || window.innerWidth));
    this.height = Math.max(1, Math.round(rect.height || window.innerHeight));
    this.isPortrait = this.height > this.width * 1.08;
    const isCompactMobile = Math.min(this.width, this.height) < 520;

    this.renderer = new THREE.WebGLRenderer({
      antialias: true,
      alpha: false,
      powerPreference: 'high-performance',
      stencil: false,
    });
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    this.renderer.setPixelRatio(dpr);
    this.renderer.setSize(this.width, this.height, false);
    this.renderer.setClearColor(NY_PALETTE.abyssalVoid, 1);
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.12;

    const canvas = this.renderer.domElement;
    canvas.style.width = '100%';
    canvas.style.height = '100%';
    canvas.style.display = 'block';
    canvas.style.touchAction = 'none';
    canvas.style.cursor = 'grab';
    canvas.setAttribute(
      'aria-label',
      'Interactive 3D Myanmar New Year 2027 Cryo-Cyber Stage'
    );
    container.appendChild(canvas);

    this.scene = new THREE.Scene();

    const fov = this.isPortrait ? 46 : 44;
    this.camera = new THREE.PerspectiveCamera(
      fov,
      this.width / this.height,
      0.2,
      200
    );

    this.atmosphere = new CryoAtmosphere3D(isCompactMobile, dpr);
    this.core = new NewYearCore3D(
      this.renderer.capabilities.getMaxAnisotropy()
    );
    this.orbits = new NewYearOrbits3D(isCompactMobile);
    this.fireworks = new NewYearFireworks3D(isCompactMobile, dpr);

    this.scene.add(this.atmosphere.group);
    this.scene.add(this.core.group);
    this.scene.add(this.orbits.group);
    this.scene.add(this.fireworks.group);

    this.updateCameraProjection();
    this.syncProps(initialProps);

    this.bindEvents();
    this.resizeObserver = new ResizeObserver(() => this.handleResize());
    this.resizeObserver.observe(this.container);

    this.isPaused = document.hidden;
    this.lastTimestamp = performance.now();
    this.startLoop();
  }

  public syncProps(props: NewYearCanvasProps): void {
    if (this.isDisposed) return;

    const prevStage = this.stage;
    this.stage = props.stage;
    this.beatDropProgress = THREE.MathUtils.clamp(
      props.beatDropProgress,
      0,
      1
    );
    this.audioEnergy = THREE.MathUtils.clamp(props.audioEnergy, 0, 1);
    this.bassLevel = THREE.MathUtils.clamp(props.bassLevel, 0, 1);
    this.reducedMotion = Boolean(props.reducedMotion);

    // 1. Stage transition choreography
    let blastTriggeredThisSync = false;
    if (prevStage !== props.stage) {
      blastTriggeredThisSync = props.stage === 'celebration';
      this.handleStageChange(prevStage, props.stage);
    }

    // 2. Final 10 seconds integer drop beats (10..1 cryo-crimson shockwave + micro-shake!)
    if (props.stage === 'final10') {
      const intSec = Math.ceil(Math.max(0, props.secondsRemaining));
      if (intSec >= 1 && intSec <= 10) {
        if (
          this.lastFinal10Second === null ||
          intSec < this.lastFinal10Second
        ) {
          this.triggerFinal10Beat(intSec);
        }
        this.lastFinal10Second = intSec;
      }
    } else {
      this.lastFinal10Second = null;
    }

    // 3. Explicit 5:15 Beat Drop trigger (also supports "Replay 5:15 Beat Drop" while in celebration!)
    if (
      props.dropTriggeredAtMs !== null &&
      props.dropTriggeredAtMs !== this.lastDropTriggeredAtMs
    ) {
      this.lastDropTriggeredAtMs = props.dropTriggeredAtMs;
      if (props.stage === 'celebration' && !blastTriggeredThisSync) {
        this.triggerBeatDropBlast();
      }
    } else if (props.dropTriggeredAtMs === null) {
      this.lastDropTriggeredAtMs = null;
    }
  }

  private handleStageChange(
    prevStage: CountdownStage,
    nextStage: CountdownStage
  ): void {
    const targetParams = STAGE_PARAMS[nextStage];

    this.stageTween?.kill();
    this.stageTween = gsap.to(this.camState, {
      stageZoom: targetParams.zoomFactor,
      duration:
        nextStage === 'celebration'
          ? 1.15
          : nextStage === 'final10'
            ? 0.9
            : 1.4,
      ease: nextStage === 'celebration' ? 'power3.out' : 'power2.out',
    });

    if (nextStage === 'celebration') {
      this.triggerBeatDropBlast();
    } else {
      if (prevStage === 'celebration') {
        this.fireworks.setCelebrationActive(false);
      }
    }
  }

  private triggerBeatDropBlast(): void {
    this.core.triggerFlash(1.7);
    this.fireworks.triggerBeatDropFinale(this.reducedMotion);
    if (!this.reducedMotion) {
      this.shakeMagnitude = Math.max(this.shakeMagnitude, 0.48);
    }
  }

  private triggerFinal10Beat(second: number): void {
    const urgency = (11 - second) / 10;
    this.core.triggerFlash(0.8 + urgency * 0.72);
    this.fireworks.emitShockwave({
      maxScale: 9.4 + urgency * 5.6,
      duration: 0.85,
      strength: 0.9 + urgency * 0.55,
      colorA:
        second <= 3 ? NY_PALETTE.breachCrimson : NY_PALETTE.cryoCyan,
      colorB:
        second <= 3 ? NY_PALETTE.glacialWhite : NY_PALETTE.breachCrimson,
    });
    if (!this.reducedMotion) {
      this.shakeMagnitude = Math.max(
        this.shakeMagnitude,
        0.12 + urgency * 0.25
      );
    }
  }

  private updateCameraProjection(): void {
    const aspect = this.width / Math.max(1, this.height);
    this.isPortrait = aspect < 0.92;
    const isCompactMobile = Math.min(this.width, this.height) < 520;

    const fov = this.isPortrait ? 46 : 44;
    this.camera.fov = fov;
    this.camera.aspect = aspect;

    const halfTanV = Math.tan(THREE.MathUtils.degToRad(fov * 0.5));
    const minVisibleH = this.isPortrait ? 13.8 : 13.4;
    const minVisibleW = this.isPortrait ? 10.6 : 16.0;

    const distForH = minVisibleH / (2 * halfTanV);
    const distForW = minVisibleW / (2 * halfTanV * Math.max(aspect, 0.36));
    this.baseDistance = Math.max(distForH, distForW);

    // Upward view offset on 390x844 mobile portrait keeps 2027 core cleanly
    // between top CountdownHUD and bottom SyncDock!
    const yOffsetPx = this.isPortrait
      ? Math.round(this.height * 0.036)
      : Math.round(this.height * 0.018);

    this.camera.setViewOffset(
      this.width,
      this.height,
      0,
      yOffsetPx,
      this.width,
      this.height
    );
    this.camera.updateProjectionMatrix();
    this.core.setResponsiveScale(this.isPortrait);
    this.orbits.setViewportMode(isCompactMobile);
    this.fireworks.setViewportMode(this.isPortrait);
  }

  private handleResize(): void {
    if (this.isDisposed) return;
    const rect = this.container.getBoundingClientRect();
    const w = Math.max(1, Math.round(rect.width || window.innerWidth));
    const h = Math.max(1, Math.round(rect.height || window.innerHeight));
    if (w === this.width && h === this.height) return;

    this.width = w;
    this.height = h;
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    this.renderer.setPixelRatio(dpr);
    this.renderer.setSize(w, h, false);
    this.atmosphere.setPixelRatio(dpr);
    this.fireworks.setPixelRatio(dpr);
    this.updateCameraProjection();
  }

  // --- Smooth Touch/Mouse Drag-to-Orbit & Clamped Pinch/Wheel Zoom ---

  private readonly onPointerDown = (e: PointerEvent): void => {
    if (this.isDisposed) return;
    const canvas = this.renderer.domElement;
    canvas.setPointerCapture?.(e.pointerId);

    this.pointers.set(e.pointerId, {
      id: e.pointerId,
      x: e.clientX,
      y: e.clientY,
    });

    if (this.pointers.size === 1) {
      canvas.style.cursor = 'grabbing';
    } else if (this.pointers.size === 2) {
      const pts = Array.from(this.pointers.values());
      this.pinchStartDist = Math.hypot(
        pts[0].x - pts[1].x,
        pts[0].y - pts[1].y
      );
      this.pinchStartZoom = this.camState.zoomMultiplier;
    }
    this.userIdleSeconds = 0;
  };

  private readonly onPointerMove = (e: PointerEvent): void => {
    if (this.isDisposed) return;
    const prev = this.pointers.get(e.pointerId);
    if (!prev) return;

    const dx = e.clientX - prev.x;
    const dy = e.clientY - prev.y;
    prev.x = e.clientX;
    prev.y = e.clientY;
    this.userIdleSeconds = 0;

    if (this.pointers.size === 1) {
      const sens = this.isPortrait ? 0.0072 : 0.0056;
      this.camState.theta -= dx * sens;
      this.camState.phi = THREE.MathUtils.clamp(
        this.camState.phi - dy * sens,
        0.58,
        2.24
      );
      this.thetaVel = -dx * sens * 14;
      this.phiVel = -dy * sens * 14;
    } else if (this.pointers.size === 2) {
      const pts = Array.from(this.pointers.values());
      const dist = Math.hypot(pts[0].x - pts[1].x, pts[0].y - pts[1].y);
      if (this.pinchStartDist > 8) {
        const ratio = this.pinchStartDist / Math.max(8, dist);
        this.camState.zoomMultiplier = THREE.MathUtils.clamp(
          this.pinchStartZoom * ratio,
          0.64,
          1.48
        );
      }
    }
  };

  private readonly onPointerUp = (e: PointerEvent): void => {
    if (this.isDisposed) return;
    const canvas = this.renderer.domElement;
    canvas.releasePointerCapture?.(e.pointerId);
    this.pointers.delete(e.pointerId);
    if (this.pointers.size === 0) {
      canvas.style.cursor = 'grab';
    }
  };

  private readonly onWheel = (e: WheelEvent): void => {
    if (this.isDisposed) return;
    e.preventDefault();
    const delta = Math.sign(e.deltaY) * Math.min(Math.abs(e.deltaY), 120);
    this.camState.zoomMultiplier = THREE.MathUtils.clamp(
      this.camState.zoomMultiplier + delta * 0.0012,
      0.64,
      1.48
    );
    this.userIdleSeconds = 0;
  };

  private readonly onVisibilityChange = (): void => {
    this.isPaused = document.hidden;
    if (!this.isPaused && !this.isDisposed) {
      this.lastTimestamp = performance.now();
    }
  };

  private readonly onContextLost = (e: Event): void => {
    e.preventDefault();
    this.isContextLost = true;
    this.callbacks.onContextLost?.(true);
  };

  private readonly onContextRestored = (): void => {
    this.isContextLost = false;
    this.callbacks.onContextLost?.(false);
    this.lastTimestamp = performance.now();
  };

  private bindEvents(): void {
    const canvas = this.renderer.domElement;
    canvas.addEventListener('pointerdown', this.onPointerDown);
    canvas.addEventListener('pointermove', this.onPointerMove);
    canvas.addEventListener('pointerup', this.onPointerUp);
    canvas.addEventListener('pointercancel', this.onPointerUp);
    canvas.addEventListener('wheel', this.onWheel, { passive: false });
    canvas.addEventListener('webglcontextlost', this.onContextLost, false);
    canvas.addEventListener(
      'webglcontextrestored',
      this.onContextRestored,
      false
    );
    document.addEventListener('visibilitychange', this.onVisibilityChange);
  }

  private unbindEvents(): void {
    const canvas = this.renderer.domElement;
    canvas.removeEventListener('pointerdown', this.onPointerDown);
    canvas.removeEventListener('pointermove', this.onPointerMove);
    canvas.removeEventListener('pointerup', this.onPointerUp);
    canvas.removeEventListener('pointercancel', this.onPointerUp);
    canvas.removeEventListener('wheel', this.onWheel);
    canvas.removeEventListener('webglcontextlost', this.onContextLost);
    canvas.removeEventListener('webglcontextrestored', this.onContextRestored);
    document.removeEventListener('visibilitychange', this.onVisibilityChange);
  }

  private startLoop(): void {
    const tick = (now: number) => {
      if (this.isDisposed) return;
      this.rafId = window.requestAnimationFrame(tick);

      if (this.isPaused || this.isContextLost) return;

      const dt = Math.min(
        0.05,
        Math.max(0.001, (now - this.lastTimestamp) / 1000)
      );
      this.lastTimestamp = now;

      this.update(dt);
      this.renderer.render(this.scene, this.camera);
    };

    this.rafId = window.requestAnimationFrame(tick);
  }

  private update(dt: number): void {
    const stageParams = STAGE_PARAMS[this.stage];

    // Emit crisp crimson-cyan pulse ripples from the core on strong bass peaks during buildup!
    this.bassRippleCooldown = Math.max(0, this.bassRippleCooldown - dt);
    if (
      !this.reducedMotion &&
      (this.stage === 'sync_live' || this.stage === 'hyperdrive') &&
      this.bassLevel > 0.56 &&
      this.bassLevel > this.prevBassLevel + 0.08 &&
      this.bassRippleCooldown <= 0
    ) {
      this.core.triggerFlash(0.45 + this.bassLevel * 0.35);
      this.fireworks.emitShockwave({
        maxScale: 7.4 + this.bassLevel * 3.0,
        duration: 0.9,
        strength: 0.52 + this.bassLevel * 0.35,
        colorA: NY_PALETTE.cryoCyan,
        colorB: NY_PALETTE.breachCrimson,
      });
      this.bassRippleCooldown = 0.52;
    }
    this.prevBassLevel = this.bassLevel;

    // Smooth inertia camera orbit & gentle idle drift
    if (this.pointers.size === 0) {
      this.camState.theta += this.thetaVel * dt;
      this.camState.phi = THREE.MathUtils.clamp(
        this.camState.phi + this.phiVel * dt,
        0.58,
        2.24
      );
      this.thetaVel = damp(this.thetaVel, 0, 6.2, dt);
      this.phiVel = damp(this.phiVel, 0, 6.2, dt);

      this.userIdleSeconds += dt;
      if (!this.reducedMotion && this.userIdleSeconds > 2.2) {
        this.camState.theta += dt * (this.stage === 'celebration' ? 0.04 : 0.058);
      }
    }

    const distance =
      this.baseDistance *
      this.camState.zoomMultiplier *
      this.camState.stageZoom;

    const sinPhi = Math.sin(this.camState.phi);
    const cosPhi = Math.cos(this.camState.phi);
    const sinTheta = Math.sin(this.camState.theta);
    const cosTheta = Math.cos(this.camState.theta);

    let shakeX = 0;
    let shakeY = 0;
    if (this.shakeMagnitude > 0.002 && !this.reducedMotion) {
      this.shakeSeed += dt * 66;
      shakeX = Math.sin(this.shakeSeed * 1.7) * this.shakeMagnitude;
      shakeY = Math.cos(this.shakeSeed * 2.3) * this.shakeMagnitude * 0.85;
      this.shakeMagnitude = damp(this.shakeMagnitude, 0, 10.2, dt);
    } else {
      this.shakeMagnitude = 0;
    }

    this.camera.position.set(
      distance * sinPhi * sinTheta + shakeX,
      distance * cosPhi + shakeY,
      distance * sinPhi * cosTheta
    );
    this.camera.lookAt(this.tmpTarget);

    this.atmosphere.update(
      dt,
      stageParams,
      this.beatDropProgress,
      this.audioEnergy,
      this.reducedMotion
    );
    this.core.update(
      dt,
      this.camera,
      this.stage,
      stageParams,
      this.beatDropProgress,
      this.bassLevel,
      this.reducedMotion
    );
    this.orbits.update(
      dt,
      this.camera,
      distance,
      this.stage,
      stageParams,
      this.beatDropProgress,
      this.audioEnergy,
      this.bassLevel,
      this.reducedMotion
    );
    this.fireworks.update(dt, this.bassLevel, this.reducedMotion);
  }

  public dispose(): void {
    this.isDisposed = true;
    if (this.rafId !== null) {
      window.cancelAnimationFrame(this.rafId);
      this.rafId = null;
    }
    this.stageTween?.kill();

    this.resizeObserver.disconnect();
    this.unbindEvents();

    this.atmosphere.dispose();
    this.core.dispose();
    this.orbits.dispose();
    this.fireworks.dispose();

    this.renderer.dispose();
    if (this.renderer.domElement.parentNode === this.container) {
      this.container.removeChild(this.renderer.domElement);
    }
  }
}
