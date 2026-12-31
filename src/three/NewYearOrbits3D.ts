import * as THREE from 'three';
import type { CountdownStage } from '../types/countdown';
import {
  CRYO_TRACKS,
  CRYO_TRACK_QUATS,
  MILESTONE_NODES,
  NY_PALETTE,
  computeOrbitPoint,
  damp,
  normalizeSeed,
  type MilestoneNodeDef,
  type MilestoneTone,
  type StageVisualParams,
} from './types';

const TRACK_VERTEX = /* glsl */ `
  attribute float aProgress;
  varying float vProgress;
  void main() {
    vProgress = aProgress;
    gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
  }
`;

const TRACK_FRAGMENT = /* glsl */ `
  uniform float uTime;
  uniform float uBaseOpacity;
  uniform float uBoost;
  uniform vec3 uColor;
  varying float vProgress;

  void main() {
    float p1 = fract(vProgress - uTime * 0.14);
    float p2 = fract(vProgress - uTime * 0.14 + 0.5);
    float pulse1 = exp(-pow(min(p1, 1.0 - p1) * 14.0, 2.0));
    float pulse2 = exp(-pow(min(p2, 1.0 - p2) * 18.0, 2.0)) * 0.65;

    float shimmer = 0.72 + 0.28 * sin(vProgress * 37.699 + uTime * 1.4);
    float alpha = (uBaseOpacity * shimmer + (pulse1 + pulse2) * 0.62) * uBoost;
    vec3 col = mix(uColor, vec3(0.95, 0.99, 1.0), clamp(pulse1 * 0.85, 0.0, 1.0));

    gl_FragColor = vec4(col, clamp(alpha, 0.0, 0.95));
  }
`;

const CRYSTAL_ORB_VERTEX = /* glsl */ `
  varying vec3 vNormal;
  varying vec3 vViewDir;
  void main() {
    vec4 mvPos = modelViewMatrix * vec4(position, 1.0);
    vNormal = normalize(normalMatrix * normal);
    vViewDir = normalize(-mvPos.xyz);
    gl_Position = projectionMatrix * mvPos;
  }
`;

const CRYSTAL_ORB_FRAGMENT = /* glsl */ `
  uniform vec3 uCoreColor;
  uniform vec3 uRimColor;
  uniform float uGlowBoost;
  varying vec3 vNormal;
  varying vec3 vViewDir;

  void main() {
    float ndotv = clamp(dot(normalize(vNormal), normalize(vViewDir)), 0.0, 1.0);
    float fresnel = pow(1.0 - ndotv, 1.5);
    float hotCenter = pow(ndotv, 2.4);

    vec3 col = mix(uRimColor, uCoreColor, hotCenter);
    col += vec3(0.95, 0.99, 1.0) * (hotCenter * 0.42 + fresnel * 0.55);
    col *= uGlowBoost;

    gl_FragColor = vec4(col, 1.0);
  }
`;

const TRAIL_SEGMENTS = 10;
const GOLDEN_ANGLE = Math.PI * (3 - Math.sqrt(5));

interface MilestoneOrbInstance {
  def: MilestoneNodeDef;
  trackIndex: number;
  currentAngle: number;
  radiusJitter: number;
  verticalOffset: number;
  baseRadius: number;

  group: THREE.Group;
  orbMesh: THREE.Mesh;
  haloSprite: THREE.Sprite;
  labelSprite: THREE.Sprite;
  labelCanvas: HTMLCanvasElement;
  labelTexture: THREE.CanvasTexture;
  labelAspect: number;

  trailLine: THREE.Line;
  trailGeo: THREE.BufferGeometry;
  trailMat: THREE.LineBasicMaterial;
  trailPositions: Float32Array;

  worldPos: THREE.Vector3;
  celebrationAngle: number;
  celebrationRadius: number;
}

/**
 * 4 inclined glowing Cryo-Cyan & Breach-Crimson elliptical orbital tracks
 * carrying 14 audio-reactive crystalline Myanmar New Year milestone nodes.
 */
export class NewYearOrbits3D {
  public readonly group = new THREE.Group();

  private isCompactMobile: boolean;
  private isDisposed = false;

  private readonly trackLines: THREE.LineLoop[] = [];
  private readonly trackMats: THREE.ShaderMaterial[] = [];

  private readonly sharedCrystalGeo: THREE.OctahedronGeometry;
  private readonly toneOrbMats: Record<MilestoneTone, THREE.ShaderMaterial>;
  private readonly cyanHaloTex: THREE.CanvasTexture;
  private readonly crimsonHaloTex: THREE.CanvasTexture;

  private readonly nodes: MilestoneOrbInstance[] = [];

  private simTime = 0;
  private orbitSpeedCurrent = 1.0;
  private trailLengthCurrent = 0.24;
  private celebrationBlend = 0;
  private smoothEnergy = 0;

  private readonly tmpOrbitPos = new THREE.Vector3();
  private readonly tmpCelPos = new THREE.Vector3();
  private readonly tmpTrailPos = new THREE.Vector3();
  private readonly tmpViewPos = new THREE.Vector3();
  private readonly tmpCoreViewPos = new THREE.Vector3();

  constructor(isCompactMobile: boolean) {
    this.isCompactMobile = isCompactMobile;
    this.group.name = 'NewYearOrbits3D';

    this.cyanHaloTex = this.createRadialGlowTexture([
      [0.0, 'rgba(242, 248, 255, 1.0)'],
      [0.2, 'rgba(34, 236, 255, 0.92)'],
      [0.5, 'rgba(0, 200, 255, 0.40)'],
      [1.0, 'rgba(0, 140, 255, 0.0)'],
    ]);
    this.crimsonHaloTex = this.createRadialGlowTexture([
      [0.0, 'rgba(255, 242, 245, 1.0)'],
      [0.2, 'rgba(255, 26, 53, 0.92)'],
      [0.5, 'rgba(224, 10, 36, 0.42)'],
      [1.0, 'rgba(224, 10, 36, 0.0)'],
    ]);

    // 1. 4 Inclined Elliptical Cryo-Cyan & Breach-Crimson Tracks
    const trackSegments = 104;
    for (let i = 0; i < CRYO_TRACKS.length; i++) {
      const def = CRYO_TRACKS[i];
      const positions = new Float32Array(trackSegments * 3);
      const progress = new Float32Array(trackSegments);
      const v = new THREE.Vector3();

      for (let s = 0; s < trackSegments; s++) {
        const frac = s / trackSegments;
        computeOrbitPoint(i, frac * Math.PI * 2, v);
        positions[s * 3] = v.x;
        positions[s * 3 + 1] = v.y;
        positions[s * 3 + 2] = v.z;
        progress[s] = frac;
      }

      const geo = new THREE.BufferGeometry();
      geo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
      geo.setAttribute('aProgress', new THREE.BufferAttribute(progress, 1));

      const mat = new THREE.ShaderMaterial({
        vertexShader: TRACK_VERTEX,
        fragmentShader: TRACK_FRAGMENT,
        transparent: true,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
        uniforms: {
          uTime: { value: 0 },
          uBaseOpacity: { value: def.opacity },
          uBoost: { value: 1.0 },
          uColor: { value: new THREE.Color(def.color) },
        },
      });

      const lineLoop = new THREE.LineLoop(geo, mat);
      lineLoop.renderOrder = 1;
      this.group.add(lineLoop);
      this.trackLines.push(lineLoop);
      this.trackMats.push(mat);
    }

    // 2. Shared Faceted Crystalline Orb Geometry & Tone Fresnel Shaders
    this.sharedCrystalGeo = new THREE.OctahedronGeometry(1, 1);
    const makeMat = (core: number, rim: number) =>
      new THREE.ShaderMaterial({
        vertexShader: CRYSTAL_ORB_VERTEX,
        fragmentShader: CRYSTAL_ORB_FRAGMENT,
        uniforms: {
          uCoreColor: { value: new THREE.Color(core) },
          uRimColor: { value: new THREE.Color(rim) },
          uGlowBoost: { value: 1.12 },
        },
      });

    this.toneOrbMats = {
      cyan: makeMat(NY_PALETTE.glacialWhite, NY_PALETTE.cryoCyan),
      crimson: makeMat(0xffd6dc, NY_PALETTE.breachCrimson),
      platinum: makeMat(NY_PALETTE.glacialWhite, NY_PALETTE.frostSilver),
    };

    // 3. Spawn 14 Orbiting Myanmar New Year Milestone Nodes
    const perTrack = [0, 0, 0, 0];
    for (let i = 0; i < MILESTONE_NODES.length; i++) {
      const def = MILESTONE_NODES[i];
      const trackIndex = i % CRYO_TRACKS.length;
      const slot = perTrack[trackIndex]++;
      const jitter = (normalizeSeed(def.orbitSeed, 1) - 0.5) * 0.24;
      const startAngle =
        (slot * GOLDEN_ANGLE + trackIndex * 1.18 + jitter) % (Math.PI * 2);
      const radiusJitter = 0.94 + normalizeSeed(def.orbitSeed, 2) * 0.12;
      const verticalOffset = (normalizeSeed(def.orbitSeed, 3) - 0.5) * 0.26;
      const baseRadius = 0.185 + normalizeSeed(def.orbitSeed, 4) * 0.045;

      const nodeGroup = new THREE.Group();

      const orbMesh = new THREE.Mesh(
        this.sharedCrystalGeo,
        this.toneOrbMats[def.tone]
      );
      orbMesh.scale.setScalar(baseRadius);
      orbMesh.renderOrder = 12;
      nodeGroup.add(orbMesh);

      const haloMat = new THREE.SpriteMaterial({
        map:
          def.tone === 'crimson' ? this.crimsonHaloTex : this.cyanHaloTex,
        color:
          def.tone === 'crimson'
            ? NY_PALETTE.breachCrimson
            : def.tone === 'cyan'
              ? NY_PALETTE.cryoCyan
              : NY_PALETTE.glacialWhite,
        transparent: true,
        opacity: 0.85,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
      });
      const haloSprite = new THREE.Sprite(haloMat);
      haloSprite.scale.setScalar(baseRadius * 4.8);
      haloSprite.renderOrder = 11;
      nodeGroup.add(haloSprite);

      // Crisp high-DPI bilingual milestone pill
      const labelCanvas = document.createElement('canvas');
      const labelAspect = this.paintMilestonePill(
        labelCanvas,
        def.label,
        def.tone
      );
      const labelTexture = new THREE.CanvasTexture(labelCanvas);
      labelTexture.colorSpace = THREE.SRGBColorSpace;
      labelTexture.minFilter = THREE.LinearFilter;
      labelTexture.magFilter = THREE.LinearFilter;
      labelTexture.generateMipmaps = false;
      labelTexture.needsUpdate = true;

      const labelMat = new THREE.SpriteMaterial({
        map: labelTexture,
        transparent: true,
        opacity: 1,
        depthWrite: false,
        depthTest: false,
      });
      const labelSprite = new THREE.Sprite(labelMat);
      labelSprite.renderOrder = 15;
      nodeGroup.add(labelSprite);

      // Tapered glowing crystal speed trail
      const trailPositions = new Float32Array(TRAIL_SEGMENTS * 3);
      const trailColors = new Float32Array(TRAIL_SEGMENTS * 3);
      const colHead = new THREE.Color(
        def.tone === 'crimson'
          ? NY_PALETTE.breachCrimson
          : def.tone === 'cyan'
            ? NY_PALETTE.cryoCyan
            : NY_PALETTE.glacialWhite
      );
      const colTail = new THREE.Color(
        def.tone === 'crimson' ? NY_PALETTE.cryoCyan : NY_PALETTE.iceBlue
      );
      for (let s = 0; s < TRAIL_SEGMENTS; s++) {
        const f = 1 - s / (TRAIL_SEGMENTS - 1);
        trailColors[s * 3] = THREE.MathUtils.lerp(colTail.r, colHead.r, f);
        trailColors[s * 3 + 1] = THREE.MathUtils.lerp(colTail.g, colHead.g, f);
        trailColors[s * 3 + 2] = THREE.MathUtils.lerp(colTail.b, colHead.b, f);
      }
      const trailGeo = new THREE.BufferGeometry();
      trailGeo.setAttribute(
        'position',
        new THREE.BufferAttribute(trailPositions, 3)
      );
      trailGeo.setAttribute('color', new THREE.BufferAttribute(trailColors, 3));
      const trailMat = new THREE.LineBasicMaterial({
        vertexColors: true,
        transparent: true,
        opacity: 0.36,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
      });
      const trailLine = new THREE.Line(trailGeo, trailMat);
      trailLine.frustumCulled = false;
      trailLine.renderOrder = 11;

      const worldPos = new THREE.Vector3();
      computeOrbitPoint(
        trackIndex,
        startAngle,
        worldPos,
        radiusJitter,
        verticalOffset
      );
      nodeGroup.position.copy(worldPos);

      this.group.add(nodeGroup);
      this.group.add(trailLine);

      this.nodes.push({
        def,
        trackIndex,
        currentAngle: startAngle,
        radiusJitter,
        verticalOffset,
        baseRadius,
        group: nodeGroup,
        orbMesh,
        haloSprite,
        labelSprite,
        labelCanvas,
        labelTexture,
        labelAspect,
        trailLine,
        trailGeo,
        trailMat,
        trailPositions,
        worldPos,
        celebrationAngle: (i / MILESTONE_NODES.length) * Math.PI * 2,
        celebrationRadius: 6.4 + (i % 3) * 0.72,
      });
    }

    // Repaint milestone pills cleanly once Pyidaungsu & Chakra Petch WOFF2/Google fonts settle
    if (typeof document !== 'undefined' && document.fonts?.ready) {
      document.fonts.ready.then(() => {
        if (this.isDisposed) return;
        for (const n of this.nodes) {
          n.labelAspect = this.paintMilestonePill(
            n.labelCanvas,
            n.def.label,
            n.def.tone
          );
          n.labelTexture.needsUpdate = true;
        }
      });
    }
  }

  public setViewportMode(isCompactMobile: boolean): void {
    this.isCompactMobile = isCompactMobile;
  }

  private createRadialGlowTexture(
    stops: Array<[number, string]>
  ): THREE.CanvasTexture {
    const size = 128;
    const canvas = document.createElement('canvas');
    canvas.width = size;
    canvas.height = size;
    const ctx = canvas.getContext('2d');
    if (ctx) {
      const half = size / 2;
      const grad = ctx.createRadialGradient(half, half, 0, half, half, half);
      for (const [offset, color] of stops) {
        grad.addColorStop(offset, color);
      }
      ctx.fillStyle = grad;
      ctx.fillRect(0, 0, size, size);
    }
    const tex = new THREE.CanvasTexture(canvas);
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.needsUpdate = true;
    return tex;
  }

  private paintMilestonePill(
    canvas: HTMLCanvasElement,
    label: string,
    tone: MilestoneTone
  ): number {
    const scale = 2;
    const hasMyanmar = /[\u1000-\u109F]/.test(label);
    const fontSize = hasMyanmar ? 22 : 21;
    const fontFamily = hasMyanmar
      ? '"Pyidaungsu", "MyanmarSquare", "Space Grotesk", sans-serif'
      : '"Chakra Petch", "Space Grotesk", "JetBrains Mono", sans-serif';
    const font = `700 ${fontSize}px ${fontFamily}`;

    const measureCtx = canvas.getContext('2d');
    let textWidth = label.length * fontSize * 0.65;
    if (measureCtx) {
      measureCtx.font = font;
      textWidth = measureCtx.measureText(label).width;
    }

    const iconSlot = 18;
    const padX = 16;
    const padY = hasMyanmar ? 16 : 11;
    const glowMargin = 9;

    const pillW = Math.ceil(textWidth + iconSlot + padX * 2);
    const pillH = Math.ceil(fontSize + padY * 2);
    const logicalW = pillW + glowMargin * 2;
    const logicalH = pillH + glowMargin * 2;

    canvas.width = logicalW * scale;
    canvas.height = logicalH * scale;
    const ctx = canvas.getContext('2d');

    if (ctx) {
      ctx.scale(scale, scale);
      ctx.clearRect(0, 0, logicalW, logicalH);

      const x = glowMargin;
      const y = glowMargin;
      const r = pillH * 0.4;

      this.drawRoundedRect(ctx, x, y, pillW, pillH, r);
      const bg = ctx.createLinearGradient(x, y, x, y + pillH);
      if (tone === 'crimson') {
        bg.addColorStop(0, 'rgba(24, 7, 16, 0.90)');
        bg.addColorStop(1, 'rgba(6, 9, 18, 0.90)');
      } else {
        bg.addColorStop(0, 'rgba(8, 15, 28, 0.90)');
        bg.addColorStop(1, 'rgba(4, 7, 15, 0.90)');
      }
      ctx.fillStyle = bg;
      ctx.fill();

      this.drawRoundedRect(ctx, x, y, pillW, pillH, r);
      const border = ctx.createLinearGradient(x, y, x + pillW, y + pillH);
      if (tone === 'crimson') {
        border.addColorStop(0, 'rgba(255, 26, 53, 0.85)');
        border.addColorStop(0.55, 'rgba(34, 236, 255, 0.55)');
        border.addColorStop(1, 'rgba(255, 26, 53, 0.72)');
      } else if (tone === 'cyan') {
        border.addColorStop(0, 'rgba(34, 236, 255, 0.85)');
        border.addColorStop(1, 'rgba(0, 200, 255, 0.45)');
      } else {
        border.addColorStop(0, 'rgba(242, 248, 255, 0.72)');
        border.addColorStop(1, 'rgba(34, 236, 255, 0.48)');
      }
      ctx.lineWidth = 1.6;
      ctx.strokeStyle = border;
      ctx.stroke();

      // Tiny crisp diamond beacon on left
      const cy = y + pillH * 0.5;
      const dx = x + padX + 5;
      ctx.fillStyle =
        tone === 'crimson'
          ? '#FF1A35'
          : tone === 'cyan'
            ? '#22ECFF'
            : '#F2F8FF';
      ctx.beginPath();
      ctx.moveTo(dx, cy - 5);
      ctx.lineTo(dx + 4, cy);
      ctx.lineTo(dx, cy + 5);
      ctx.lineTo(dx - 4, cy);
      ctx.closePath();
      ctx.fill();

      ctx.font = font;
      ctx.textBaseline = 'middle';
      ctx.textAlign = 'left';
      ctx.fillStyle =
        tone === 'crimson'
          ? '#FFE4E9'
          : tone === 'cyan'
            ? '#E0FBFF'
            : '#F2F8FF';
      ctx.fillText(label, x + padX + iconSlot, cy + 0.5);
    }

    return logicalW / logicalH;
  }

  private drawRoundedRect(
    ctx: CanvasRenderingContext2D,
    x: number,
    y: number,
    w: number,
    h: number,
    r: number
  ): void {
    const radius = Math.min(r, w / 2, h / 2);
    ctx.beginPath();
    ctx.moveTo(x + radius, y);
    ctx.lineTo(x + w - radius, y);
    ctx.quadraticCurveTo(x + w, y, x + w, y + radius);
    ctx.lineTo(x + w, y + h - radius);
    ctx.quadraticCurveTo(x + w, y + h, x + w - radius, y + h);
    ctx.lineTo(x + radius, y + h);
    ctx.quadraticCurveTo(x, y + h, x, y + h - radius);
    ctx.lineTo(x, y + radius);
    ctx.quadraticCurveTo(x, y, x + radius, y);
    ctx.closePath();
  }

  public update(
    dt: number,
    camera: THREE.PerspectiveCamera,
    cameraDistance: number,
    stage: CountdownStage,
    stageParams: StageVisualParams,
    beatDropProgress: number,
    audioEnergy: number,
    bassLevel: number,
    reducedMotion: boolean
  ): void {
    const motionScale = reducedMotion ? 0.16 : 1.0;
    this.simTime += dt * motionScale;

    this.smoothEnergy = damp(
      this.smoothEnergy,
      reducedMotion ? audioEnergy * 0.25 : audioEnergy,
      10.0,
      dt
    );

    const targetSpeed =
      stageParams.orbitSpeedMultiplier *
      (1.0 + beatDropProgress * 0.55 + this.smoothEnergy * 0.35);
    this.orbitSpeedCurrent = damp(this.orbitSpeedCurrent, targetSpeed, 3.8, dt);

    this.trailLengthCurrent = damp(
      this.trailLengthCurrent,
      reducedMotion ? 0.08 : stageParams.trailLength + beatDropProgress * 0.15,
      3.8,
      dt
    );

    const isCelebration = stage === 'celebration';
    const isFinal10 = stage === 'final10';
    this.celebrationBlend = damp(
      this.celebrationBlend,
      isCelebration ? 1.0 : 0.0,
      2.4,
      dt
    );

    // Update glowing orbital track shimmer
    const trackBoost =
      (1.0 + stageParams.glitchIntensity * 0.6 + this.smoothEnergy * 0.5) *
      (1.0 - this.celebrationBlend * 0.32);
    for (let i = 0; i < this.trackMats.length; i++) {
      this.trackMats[i].uniforms.uTime.value =
        this.simTime * (0.65 + stageParams.frameSpinSpeed * 0.55);
      this.trackMats[i].uniforms.uBoost.value = Math.max(0.18, trackBoost);
    }

    const glowBoost = 1.08 + this.smoothEnergy * 0.55 + bassLevel * 0.35;
    this.toneOrbMats.cyan.uniforms.uGlowBoost.value = glowBoost;
    this.toneOrbMats.crimson.uniforms.uGlowBoost.value = glowBoost;
    this.toneOrbMats.platinum.uniforms.uGlowBoost.value = glowBoost;

    this.tmpCoreViewPos.set(0, 0, 0).applyMatrix4(camera.matrixWorldInverse);
    const distScale = THREE.MathUtils.clamp(cameraDistance / 17.5, 0.85, 1.85);
    const basePillH = (this.isCompactMobile ? 0.52 : 0.46) * distScale;

    for (let i = 0; i < this.nodes.length; i++) {
      const node = this.nodes[i];
      const track = CRYO_TRACKS[node.trackIndex];

      node.currentAngle +=
        dt * track.angularSpeed * this.orbitSpeedCurrent * motionScale;
      computeOrbitPoint(
        node.trackIndex,
        node.currentAngle,
        this.tmpOrbitPos,
        node.radiusJitter,
        node.verticalOffset
      );

      // Burst outward gracefully into a wide celebratory halo during celebration fireworks!
      if (this.celebrationBlend > 0.002) {
        const celAngle = node.celebrationAngle + this.simTime * 0.22;
        const cr = node.celebrationRadius;
        this.tmpCelPos
          .set(
            Math.cos(celAngle) * cr,
            Math.sin(celAngle * 2.0) * 0.8,
            Math.sin(celAngle) * cr
          )
          .applyQuaternion(CRYO_TRACK_QUATS[node.trackIndex]);
        this.tmpOrbitPos.lerp(this.tmpCelPos, this.celebrationBlend);
      }

      node.worldPos.copy(this.tmpOrbitPos);
      node.group.position.copy(node.worldPos);

      // Rotate crystalline orb + audio-reactive pulse
      node.orbMesh.rotation.y += dt * (0.9 + this.smoothEnergy * 1.6) * motionScale;
      node.orbMesh.rotation.x += dt * 0.55 * motionScale;

      const audioPulse =
        1.0 +
        this.smoothEnergy * 0.26 +
        Math.sin(this.simTime * 3.0 + i) * 0.06;
      const orbScale = node.baseRadius * audioPulse;
      node.orbMesh.scale.setScalar(orbScale);
      node.haloSprite.scale.setScalar(orbScale * (4.6 + bassLevel * 2.2));

      // Speed trails (stretched dramatically during hyperdrive & final10)
      const trailArc =
        (0.16 + this.trailLengthCurrent * 0.78) *
        (0.65 + track.angularSpeed * 1.3);
      for (let s = 0; s < TRAIL_SEGMENTS; s++) {
        const frac = s / (TRAIL_SEGMENTS - 1);
        computeOrbitPoint(
          node.trackIndex,
          node.currentAngle - frac * trailArc,
          this.tmpTrailPos,
          node.radiusJitter * (1 + this.celebrationBlend * 0.34),
          node.verticalOffset
        );
        node.trailPositions[s * 3] = this.tmpTrailPos.x;
        node.trailPositions[s * 3 + 1] = this.tmpTrailPos.y;
        node.trailPositions[s * 3 + 2] = this.tmpTrailPos.z;
      }
      node.trailGeo.attributes.position.needsUpdate = true;
      node.trailMat.opacity =
        (0.22 + this.trailLengthCurrent * 0.65) *
        (1 - this.celebrationBlend * 0.35);

      // Z-depth foreground pop & behind-core layering around 2027 medallion (renderOrder 10)
      this.tmpViewPos
        .copy(node.worldPos)
        .applyMatrix4(camera.matrixWorldInverse);
      const relZ = this.tmpViewPos.z - this.tmpCoreViewPos.z;
      const inFront = relZ >= -0.15;

      node.haloSprite.renderOrder = inFront ? 12 : 4;
      node.orbMesh.renderOrder = inFront ? 13 : 5;
      node.trailLine.renderOrder = inFront ? 12 : 4;
      node.labelSprite.renderOrder = inFront ? 15 : 6;

      const xyFromCore = Math.hypot(
        this.tmpViewPos.x - this.tmpCoreViewPos.x,
        this.tmpViewPos.y - this.tmpCoreViewPos.y
      );

      let targetOpacity = 1.0;
      if (isFinal10) {
        // Softly dim milestone pills during final10 so monumental 10..1 digits read crystal clear!
        targetOpacity = 0.14;
      } else if (isCelebration) {
        targetOpacity = inFront ? 0.56 : 0.24;
      } else if (relZ < -0.25) {
        const behindFactor = THREE.MathUtils.clamp(-relZ / 5.5, 0, 1);
        const silhouetteMask = THREE.MathUtils.clamp(
          1 - (xyFromCore - 1.55) / 1.9,
          0,
          1
        );
        targetOpacity = THREE.MathUtils.lerp(
          0.78 - behindFactor * 0.34,
          0.16,
          silhouetteMask
        );
      }

      const lMat = node.labelSprite.material as THREE.SpriteMaterial;
      lMat.opacity = damp(lMat.opacity, targetOpacity, 9.5, dt);

      const depthBoost = THREE.MathUtils.clamp(1.0 + relZ * 0.032, 0.78, 1.15);
      const pillH = basePillH * depthBoost;
      node.labelSprite.scale.set(pillH * node.labelAspect, pillH, 1);
      node.labelSprite.position.y = -(orbScale * 1.15 + pillH * 0.56 + 0.12);
    }
  }

  public dispose(): void {
    this.isDisposed = true;
    this.cyanHaloTex.dispose();
    this.crimsonHaloTex.dispose();
    for (let i = 0; i < this.trackLines.length; i++) {
      this.trackLines[i].geometry.dispose();
      this.trackMats[i].dispose();
    }
    this.sharedCrystalGeo.dispose();
    for (const m of Object.values(this.toneOrbMats)) m.dispose();
    for (const n of this.nodes) {
      (n.haloSprite.material as THREE.SpriteMaterial).dispose();
      (n.labelSprite.material as THREE.SpriteMaterial).dispose();
      n.labelTexture.dispose();
      n.trailGeo.dispose();
      n.trailMat.dispose();
    }
  }
}
