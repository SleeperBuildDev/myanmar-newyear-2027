import * as THREE from 'three';
import {
  SQUAD_ORBIT_MEMBERS,
  type SquadOrbitMember,
} from '../data/squadOrbit';
import type { CountdownStage } from '../types/countdown';
import {
  SQUAD_TIER_STYLES,
  SquadAvatarAssets3D,
} from './SquadAvatarAssets3D';
import {
  CRYO_TRACKS,
  CRYO_TRACK_QUATS,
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
    col += vec3(0.95, 0.99, 1.0) * (hotCenter * 0.36 + fresnel * 0.56);
    col *= uGlowBoost;

    gl_FragColor = vec4(col, 1.0);
  }
`;

const TRAIL_SEGMENTS = 10;

/**
 * 10 curated New Year 2027 milestone crystal orbs interleaved seamlessly
 * alongside all 22 real Telegram profile-photo teammate balls (32 total = 8 per track!).
 */
const FEATURED_NY_MILESTONES: readonly MilestoneNodeDef[] = [
  { id: 'happy_2027', label: 'HAPPY 2027', tone: 'crimson', orbitSeed: 0.81 },
  { id: 'myanmar', label: 'MYANMAR', tone: 'platinum', orbitSeed: 0.93 },
  { id: 'mingalaba_ny', label: 'နှစ်သစ်မင်္ဂလာ', tone: 'platinum', orbitSeed: 0.73 },
  { id: 'yangon', label: 'YANGON', tone: 'cyan', orbitSeed: 0.11 },
  { id: 'mandalay', label: 'MANDALAY', tone: 'crimson', orbitSeed: 0.23 },
  { id: 'bagan', label: 'BAGAN', tone: 'crimson', orbitSeed: 0.17 },
  { id: 'mmt', label: 'MMT +6:30', tone: 'platinum', orbitSeed: 0.37 },
  { id: 'drop515', label: '5:15 DROP', tone: 'crimson', orbitSeed: 0.49 },
  { id: 'new_era', label: 'NEW ERA', tone: 'cyan', orbitSeed: 0.85 },
  { id: 'midnight', label: '00:00:00', tone: 'cyan', orbitSeed: 0.69 },
];

interface OrbitNodeInstance {
  id: string;
  kind: 'member' | 'milestone';
  label: string;
  tone: MilestoneTone;
  member?: SquadOrbitMember;

  trackIndex: number;
  currentAngle: number;
  radiusJitter: number;
  verticalOffset: number;
  baseRadius: number;

  group: THREE.Group;
  orbMesh: THREE.Mesh;
  photoSprite: THREE.Sprite | null; // Real Telegram 256x256 avatar medallion for user balls
  haloSprite: THREE.Sprite;
  secondaryHaloSprite: THREE.Sprite | null; // Dual Crimson+Cyan halo for Owner/Founders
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
  lastDepthZ: number;
}

/**
 * 4 inclined glowing Cryo-Cyan & Breach-Crimson elliptical orbital tracks
 * interleaving ALL 22 real Telegram profile-photo teammate balls TOGETHER with
 * 10 iconic Myanmar New Year 2027 crystalline milestone text orbs!
 */
export class NewYearOrbits3D {
  public readonly group = new THREE.Group();

  private isCompactMobile: boolean;
  private isDisposed = false;

  private readonly avatarAssets: SquadAvatarAssets3D;
  private readonly trackLines: THREE.LineLoop[] = [];
  private readonly trackMats: THREE.ShaderMaterial[] = [];

  private readonly sharedCrystalGeo: THREE.OctahedronGeometry;
  private readonly sharedSphereGeo: THREE.SphereGeometry;
  private readonly toneOrbMats: Record<MilestoneTone, THREE.ShaderMaterial>;

  private readonly nodes: OrbitNodeInstance[] = [];
  private readonly memberNodes: OrbitNodeInstance[] = [];
  private readonly milestoneNodes: OrbitNodeInstance[] = [];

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
    this.avatarAssets = new SquadAvatarAssets3D();

    // 1. Build 4 Inclined Elliptical Cryo-Cyan & Breach-Crimson Tracks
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

    // 2. Shared Geometries & Fresnel Cryo-Crimson Materials
    this.sharedCrystalGeo = new THREE.OctahedronGeometry(1, 1);
    this.sharedSphereGeo = new THREE.SphereGeometry(1, 16, 12);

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

    // 3. Dynamically interleave ALL members (23 including jeremy_aung!) + ALL 10 NY 2027 milestone orbs across 4 tracks
    const trackMembers: SquadOrbitMember[][] = [[], [], [], []];
    for (let i = 0; i < SQUAD_ORBIT_MEMBERS.length; i++) {
      trackMembers[i % CRYO_TRACKS.length].push(SQUAD_ORBIT_MEMBERS[i]);
    }
    const trackMilestones: MilestoneNodeDef[][] = [[], [], [], []];
    for (let i = 0; i < FEATURED_NY_MILESTONES.length; i++) {
      trackMilestones[i % CRYO_TRACKS.length].push(FEATURED_NY_MILESTONES[i]);
    }

    const trackPhaseOffsets = [0.22, 0.61, 0.08, 0.45];
    let globalOrder = 0;
    const totalAll = SQUAD_ORBIT_MEMBERS.length + FEATURED_NY_MILESTONES.length;

    for (let t = 0; t < CRYO_TRACKS.length; t++) {
      const mList = trackMembers[t];
      const nyList = trackMilestones[t];
      const slotsInTrack = mList.length + nyList.length;

      // Space milestone slots evenly around each track so NY 2027 badges never clump together
      const nySlotIndices = new Set<number>();
      for (let k = 0; k < nyList.length; k++) {
        let slot = Math.floor(((k + 0.5) * slotsInTrack) / nyList.length);
        while (nySlotIndices.has(slot)) {
          slot = (slot + 1) % slotsInTrack;
        }
        nySlotIndices.add(slot);
      }

      let mCursor = 0;
      let nyCursor = 0;
      for (let s = 0; s < slotsInTrack; s++) {
        const baseAngle =
          (s / slotsInTrack) * Math.PI * 2 + trackPhaseOffsets[t];

        if (nySlotIndices.has(s) && nyCursor < nyList.length) {
          const def = nyList[nyCursor++];
          const jitter = (normalizeSeed(def.orbitSeed, 1) - 0.5) * 0.14;
          const node = this.createMilestoneNode(
            def,
            t,
            baseAngle + jitter,
            globalOrder++,
            totalAll
          );
          this.nodes.push(node);
          this.milestoneNodes.push(node);
        } else if (mCursor < mList.length) {
          const member = mList[mCursor++];
          const jitter = (normalizeSeed(member.orbitSeed, 1) - 0.5) * 0.14;
          const node = this.createMemberNode(
            member,
            t,
            baseAngle + jitter,
            globalOrder++,
            totalAll
          );
          this.nodes.push(node);
          this.memberNodes.push(node);
        }
      }
    }

    // Repaint all pills cleanly once Pyidaungsu & Chakra Petch fonts settle
    if (typeof document !== 'undefined' && document.fonts?.ready) {
      document.fonts.ready.then(() => {
        if (this.isDisposed) return;
        for (const n of this.nodes) {
          n.labelAspect = this.paintPillCanvas(
            n.labelCanvas,
            n.label,
            n.tone,
            n.kind
          );
          n.labelTexture.needsUpdate = true;
        }
      });
    }
  }

  private createMemberNode(
    member: SquadOrbitMember,
    trackIndex: number,
    startAngle: number,
    globalOrder: number,
    totalAll: number
  ): OrbitNodeInstance {
    const style = SQUAD_TIER_STYLES[member.tier];
    const tone: MilestoneTone = style.hasDualHalo
      ? 'crimson'
      : member.tier === 'admin'
        ? 'cyan'
        : 'platinum';
    const isLeader = style.hasDualHalo;

    const radiusJitter = 0.94 + normalizeSeed(member.orbitSeed, 2) * 0.12;
    const verticalOffset = (normalizeSeed(member.orbitSeed, 3) - 0.5) * 0.28;
    const baseRadius =
      (isLeader ? 0.27 : member.tier === 'admin' ? 0.24 : 0.225) +
      normalizeSeed(member.orbitSeed, 4) * 0.025;

    const nodeGroup = new THREE.Group();

    // 1. Subtle 3D rim-lit sphere silhouette
    const orbMesh = new THREE.Mesh(
      this.sharedSphereGeo,
      this.toneOrbMats[tone]
    );
    orbMesh.scale.setScalar(baseRadius);
    orbMesh.renderOrder = 12;
    nodeGroup.add(orbMesh);

    // 2. REAL Circular Telegram Profile Photo 256x256 Glass-Bezel Medallion!
    const photoTex = this.avatarAssets.getAvatarTexture(member);
    const photoMat = new THREE.SpriteMaterial({
      map: photoTex,
      transparent: true,
      opacity: 1,
      depthWrite: false,
      depthTest: false,
    });
    const photoSprite = new THREE.Sprite(photoMat);
    photoSprite.scale.setScalar(baseRadius * 2.46);
    photoSprite.renderOrder = 13;
    nodeGroup.add(photoSprite);

    // 3. Tier-Coded Cryo/Crimson Halo (+ Dual Crimson/Cyan Halo for Owner/Founders)
    const haloMat = new THREE.SpriteMaterial({
      map: style.hasDualHalo
        ? this.avatarAssets.crimsonHaloTex
        : this.avatarAssets.cyanHaloTex,
      color: style.primaryHex,
      transparent: true,
      opacity: style.hasDualHalo ? 0.9 : member.tier === 'admin' ? 0.78 : 0.65,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    });
    const haloSprite = new THREE.Sprite(haloMat);
    haloSprite.scale.setScalar(baseRadius * (style.hasDualHalo ? 5.0 : 4.2));
    haloSprite.renderOrder = 11;
    nodeGroup.add(haloSprite);

    let secondaryHaloSprite: THREE.Sprite | null = null;
    if (style.hasDualHalo) {
      const cyanMat = new THREE.SpriteMaterial({
        map: this.avatarAssets.cyanHaloTex,
        color: NY_PALETTE.cryoCyan,
        transparent: true,
        opacity: 0.48,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
      });
      secondaryHaloSprite = new THREE.Sprite(cyanMat);
      secondaryHaloSprite.scale.setScalar(baseRadius * 5.8);
      secondaryHaloSprite.renderOrder = 10;
      nodeGroup.add(secondaryHaloSprite);
    }

    // 4. Compact Crisp Teammate Name Pill
    const labelCanvas = document.createElement('canvas');
    const labelAspect = this.paintPillCanvas(
      labelCanvas,
      member.shortLabel,
      tone,
      'member'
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

    const { trailLine, trailGeo, trailMat, trailPositions } =
      this.createTrail(style.primaryHex, style.secondaryHex);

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

    return {
      id: `member_${member.id}`,
      kind: 'member',
      label: member.shortLabel,
      tone,
      member,
      trackIndex,
      currentAngle: startAngle,
      radiusJitter,
      verticalOffset,
      baseRadius,
      group: nodeGroup,
      orbMesh,
      photoSprite,
      haloSprite,
      secondaryHaloSprite,
      labelSprite,
      labelCanvas,
      labelTexture,
      labelAspect,
      trailLine,
      trailGeo,
      trailMat,
      trailPositions,
      worldPos,
      celebrationAngle: (globalOrder / totalAll) * Math.PI * 2,
      celebrationRadius: 5.9 + (globalOrder % 3) * 0.65,
      lastDepthZ: 0,
    };
  }

  private createMilestoneNode(
    def: MilestoneNodeDef,
    trackIndex: number,
    startAngle: number,
    globalOrder: number,
    totalAll: number
  ): OrbitNodeInstance {
    const radiusJitter = 0.96 + normalizeSeed(def.orbitSeed, 2) * 0.1;
    const verticalOffset = (normalizeSeed(def.orbitSeed, 3) - 0.5) * 0.28;
    const baseRadius = 0.175 + normalizeSeed(def.orbitSeed, 4) * 0.035;

    const nodeGroup = new THREE.Group();

    const orbMesh = new THREE.Mesh(
      this.sharedCrystalGeo,
      this.toneOrbMats[def.tone]
    );
    orbMesh.scale.setScalar(baseRadius);
    orbMesh.renderOrder = 12;
    nodeGroup.add(orbMesh);

    const primaryHex =
      def.tone === 'crimson'
        ? NY_PALETTE.breachCrimson
        : def.tone === 'cyan'
          ? NY_PALETTE.cryoCyan
          : NY_PALETTE.glacialWhite;
    const secondaryHex =
      def.tone === 'crimson' ? NY_PALETTE.cryoCyan : NY_PALETTE.iceBlue;

    const haloMat = new THREE.SpriteMaterial({
      map:
        def.tone === 'crimson'
          ? this.avatarAssets.crimsonHaloTex
          : this.avatarAssets.cyanHaloTex,
      color: primaryHex,
      transparent: true,
      opacity: 0.86,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    });
    const haloSprite = new THREE.Sprite(haloMat);
    haloSprite.scale.setScalar(baseRadius * 4.8);
    haloSprite.renderOrder = 11;
    nodeGroup.add(haloSprite);

    const labelCanvas = document.createElement('canvas');
    const labelAspect = this.paintPillCanvas(
      labelCanvas,
      def.label,
      def.tone,
      'milestone'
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

    const { trailLine, trailGeo, trailMat, trailPositions } =
      this.createTrail(primaryHex, secondaryHex);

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

    return {
      id: `milestone_${def.id}`,
      kind: 'milestone',
      label: def.label,
      tone: def.tone,
      trackIndex,
      currentAngle: startAngle,
      radiusJitter,
      verticalOffset,
      baseRadius,
      group: nodeGroup,
      orbMesh,
      photoSprite: null,
      haloSprite,
      secondaryHaloSprite: null,
      labelSprite,
      labelCanvas,
      labelTexture,
      labelAspect,
      trailLine,
      trailGeo,
      trailMat,
      trailPositions,
      worldPos,
      celebrationAngle: (globalOrder / totalAll) * Math.PI * 2,
      celebrationRadius: 6.2 + (globalOrder % 3) * 0.68,
      lastDepthZ: 0,
    };
  }

  private createTrail(headHex: number, tailHex: number) {
    const trailPositions = new Float32Array(TRAIL_SEGMENTS * 3);
    const trailColors = new Float32Array(TRAIL_SEGMENTS * 3);
    const colHead = new THREE.Color(headHex);
    const colTail = new THREE.Color(tailHex);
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
      opacity: 0.34,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    });
    const trailLine = new THREE.Line(trailGeo, trailMat);
    trailLine.frustumCulled = false;
    trailLine.renderOrder = 11;
    return { trailLine, trailGeo, trailMat, trailPositions };
  }

  public setViewportMode(isCompactMobile: boolean): void {
    this.isCompactMobile = isCompactMobile;
  }

  private paintPillCanvas(
    canvas: HTMLCanvasElement,
    rawLabel: string,
    tone: MilestoneTone,
    kind: 'member' | 'milestone'
  ): number {
    const scale = 2;
    const chars = Array.from(rawLabel.trim());
    const maxLen = 14;
    const label =
      chars.length > maxLen
        ? `${chars.slice(0, maxLen - 1).join('')}…`
        : rawLabel.trim();

    const hasMyanmar = /[\u1000-\u109F]/.test(label);
    const fontSize =
      kind === 'milestone'
        ? hasMyanmar
          ? 22
          : 21
        : hasMyanmar
          ? 20
          : 19;
    const fontFamily = hasMyanmar
      ? '"Pyidaungsu", "MyanmarSquare", "Space Grotesk", sans-serif'
      : kind === 'milestone'
        ? '"Chakra Petch", "JetBrains Mono", "Space Grotesk", sans-serif'
        : '"Space Grotesk", "Chakra Petch", "Pyidaungsu", sans-serif';
    const font = `${kind === 'milestone' ? 700 : 600} ${fontSize}px ${fontFamily}`;

    const measureCtx = canvas.getContext('2d');
    let textWidth = chars.length * fontSize * 0.64;
    if (measureCtx) {
      measureCtx.font = font;
      textWidth = measureCtx.measureText(label).width;
    }

    const iconSlot = kind === 'milestone' ? 18 : 14;
    const padX = kind === 'milestone' ? 16 : 14;
    const padY = hasMyanmar ? 15 : kind === 'milestone' ? 11 : 9;
    const glowMargin = kind === 'milestone' ? 10 : 8;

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
      const r = pillH * 0.42;

      if (kind === 'milestone') {
        ctx.save();
        ctx.shadowColor =
          tone === 'crimson'
            ? 'rgba(255, 26, 53, 0.52)'
            : 'rgba(34, 236, 255, 0.52)';
        ctx.shadowBlur = 9;
        this.drawRoundedRect(ctx, x, y, pillW, pillH, r);
        ctx.fillStyle = 'rgba(6, 10, 20, 0.94)';
        ctx.fill();
        ctx.restore();
      }

      this.drawRoundedRect(ctx, x, y, pillW, pillH, r);
      const bg = ctx.createLinearGradient(x, y, x, y + pillH);
      if (tone === 'crimson') {
        bg.addColorStop(0, 'rgba(26, 7, 17, 0.92)');
        bg.addColorStop(1, 'rgba(6, 9, 18, 0.92)');
      } else if (kind === 'milestone') {
        bg.addColorStop(0, 'rgba(8, 20, 36, 0.94)');
        bg.addColorStop(1, 'rgba(4, 8, 18, 0.94)');
      } else {
        bg.addColorStop(0, 'rgba(8, 14, 26, 0.88)');
        bg.addColorStop(1, 'rgba(4, 7, 15, 0.88)');
      }
      ctx.fillStyle = bg;
      ctx.fill();

      this.drawRoundedRect(ctx, x, y, pillW, pillH, r);
      const border = ctx.createLinearGradient(x, y, x + pillW, y + pillH);
      if (tone === 'crimson') {
        border.addColorStop(0, 'rgba(255, 26, 53, 0.9)');
        border.addColorStop(0.55, 'rgba(34, 236, 255, 0.58)');
        border.addColorStop(1, 'rgba(255, 26, 53, 0.78)');
      } else if (tone === 'cyan') {
        border.addColorStop(0, 'rgba(34, 236, 255, 0.88)');
        border.addColorStop(1, 'rgba(0, 200, 255, 0.48)');
      } else {
        border.addColorStop(0, 'rgba(242, 248, 255, 0.72)');
        border.addColorStop(1, 'rgba(34, 236, 255, 0.46)');
      }
      ctx.lineWidth = kind === 'milestone' ? 1.85 : 1.35;
      ctx.strokeStyle = border;
      ctx.stroke();

      const cy = y + pillH * 0.5;
      if (kind === 'milestone') {
        // 4-point glacial diamond marker distinguishing New Year 2027 text badges
        const dx = x + padX + 5;
        ctx.fillStyle =
          tone === 'crimson'
            ? '#FF1A35'
            : tone === 'cyan'
              ? '#22ECFF'
              : '#F2F8FF';
        ctx.beginPath();
        ctx.moveTo(dx, cy - 5.5);
        ctx.lineTo(dx + 4.5, cy);
        ctx.lineTo(dx, cy + 5.5);
        ctx.lineTo(dx - 4.5, cy);
        ctx.closePath();
        ctx.fill();
      } else {
        ctx.beginPath();
        ctx.arc(x + padX + 4, cy, 3.2, 0, Math.PI * 2);
        ctx.fillStyle =
          tone === 'crimson'
            ? '#FF1A35'
            : tone === 'cyan'
              ? '#22ECFF'
              : '#8AE6FF';
        ctx.fill();
      }

      ctx.font = font;
      ctx.textBaseline = 'middle';
      ctx.textAlign = 'left';
      ctx.fillStyle =
        kind === 'milestone'
          ? tone === 'crimson'
            ? '#FFE6EB'
            : '#E6FCFF'
          : tone === 'crimson'
            ? '#FFE4E9'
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

    // Update orbital track shimmer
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
    const memberPillBaseH = (this.isCompactMobile ? 0.41 : 0.39) * distScale;
    const milestonePillBaseH = (this.isCompactMobile ? 0.47 : 0.44) * distScale;

    // Step 1: Advance all 32 nodes (22 real-avatar balls + 10 New Year 2027 text orbs)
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

      // Expand into a radiant celebratory 3D ring framing the 2027 Cryo-Fireworks!
      if (this.celebrationBlend > 0.002) {
        const celAngle = node.celebrationAngle + this.simTime * 0.2;
        const cr = node.celebrationRadius;
        this.tmpCelPos
          .set(
            Math.cos(celAngle) * cr,
            Math.sin(celAngle * 2.0) * 0.85,
            Math.sin(celAngle) * cr
          )
          .applyQuaternion(CRYO_TRACK_QUATS[node.trackIndex]);
        this.tmpOrbitPos.lerp(this.tmpCelPos, this.celebrationBlend);
      }

      node.worldPos.copy(this.tmpOrbitPos);
      node.group.position.copy(node.worldPos);

      if (node.kind === 'milestone') {
        node.orbMesh.rotation.y +=
          dt * (0.95 + this.smoothEnergy * 1.6) * motionScale;
        node.orbMesh.rotation.x += dt * 0.55 * motionScale;
      }

      const audioPulse =
        1.0 +
        this.smoothEnergy * 0.2 +
        bassLevel * 0.14 +
        Math.sin(this.simTime * 2.8 + i) * 0.05;
      const orbScale = node.baseRadius * audioPulse;
      node.orbMesh.scale.setScalar(orbScale);

      if (node.photoSprite) {
        node.photoSprite.scale.setScalar(orbScale * 2.46);
      }

      const haloMul =
        (node.secondaryHaloSprite ? 4.9 : 4.2) + bassLevel * 1.8;
      node.haloSprite.scale.setScalar(orbScale * haloMul);

      if (node.secondaryHaloSprite) {
        const dualPulse = 1.0 + Math.sin(this.simTime * 3.2 + i) * 0.14;
        node.secondaryHaloSprite.scale.setScalar(
          orbScale * haloMul * 1.16 * dualPulse
        );
      }

      // Speed trails (stretched dramatically in hyperdrive & final10)
      const trailArc =
        (0.14 + this.trailLengthCurrent * 0.72) *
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
        (0.18 + this.trailLengthCurrent * 0.62) *
        (1 - this.celebrationBlend * 0.32);

      // Compute camera view Z depth for true behind-core layering & balanced front LOD
      this.tmpViewPos
        .copy(node.worldPos)
        .applyMatrix4(camera.matrixWorldInverse);
      node.lastDepthZ = this.tmpViewPos.z;
      const inFront = this.tmpViewPos.z >= this.tmpCoreViewPos.z - 0.15;

      node.haloSprite.renderOrder = inFront ? 12 : 4;
      if (node.secondaryHaloSprite) {
        node.secondaryHaloSprite.renderOrder = inFront ? 11 : 3;
      }
      node.orbMesh.renderOrder = inFront ? 12 : 5;
      if (node.photoSprite) {
        node.photoSprite.renderOrder = inFront ? 13 : 6;
        const pMat = node.photoSprite.material as THREE.SpriteMaterial;
        const targetPhotoOp = isCelebration
          ? inFront
            ? 0.92
            : 0.56
          : inFront
            ? 1.0
            : 0.64;
        pMat.opacity = damp(pMat.opacity, targetPhotoOp, 8.0, dt);
      }
      node.trailLine.renderOrder = inFront ? 11 : 4;
      node.labelSprite.renderOrder = inFront
        ? node.kind === 'milestone'
          ? 16
          : 15
        : 6;
    }

    // Step 2: Balanced Dual-Quota Front-Priority Label LOD (ALWAYS keeps BOTH real teammates & NY 2027 texts visible!)
    const allowedLabels = new Set<string>();
    const maxMilestoneLabels = this.isCompactMobile ? 5 : 8;
    const maxMemberLabels = this.isCompactMobile ? 9 : 16;

    const frontMilestones = [...this.milestoneNodes].sort(
      (a, b) => b.lastDepthZ - a.lastDepthZ
    );
    for (let k = 0; k < Math.min(maxMilestoneLabels, frontMilestones.length); k++) {
      allowedLabels.add(frontMilestones[k].id);
    }

    const frontMembers = [...this.memberNodes].sort(
      (a, b) => b.lastDepthZ - a.lastDepthZ
    );
    for (let k = 0; k < Math.min(maxMemberLabels, frontMembers.length); k++) {
      allowedLabels.add(frontMembers[k].id);
    }

    // Step 3: Apply smooth Z-depth opacity fade & final10 clarity to all visible pills
    for (let i = 0; i < this.nodes.length; i++) {
      const node = this.nodes[i];
      const showLabel = allowedLabels.has(node.id);
      node.labelSprite.visible = showLabel;
      if (!showLabel) continue;

      this.tmpViewPos
        .copy(node.worldPos)
        .applyMatrix4(camera.matrixWorldInverse);
      const relZ = this.tmpViewPos.z - this.tmpCoreViewPos.z;
      const xyFromCore = Math.hypot(
        this.tmpViewPos.x - this.tmpCoreViewPos.x,
        this.tmpViewPos.y - this.tmpCoreViewPos.y
      );

      let targetOpacity = 1.0;
      if (isFinal10) {
        targetOpacity = 0.12;
      } else if (isCelebration) {
        targetOpacity = relZ >= -0.15 ? 0.68 : 0.28;
      } else if (relZ < -0.25) {
        const behindFactor = THREE.MathUtils.clamp(-relZ / 5.5, 0, 1);
        const silhouetteMask = THREE.MathUtils.clamp(
          1 - (xyFromCore - 1.55) / 1.9,
          0,
          1
        );
        targetOpacity = THREE.MathUtils.lerp(
          0.76 - behindFactor * 0.34,
          0.16,
          silhouetteMask
        );
      }

      const lMat = node.labelSprite.material as THREE.SpriteMaterial;
      lMat.opacity = damp(lMat.opacity, targetOpacity, 9.5, dt);

      const depthBoost = THREE.MathUtils.clamp(1.0 + relZ * 0.03, 0.78, 1.14);
      const baseH =
        node.kind === 'milestone' ? milestonePillBaseH : memberPillBaseH;
      const pillH = baseH * depthBoost;
      const orbR = node.orbMesh.scale.y;

      node.labelSprite.scale.set(pillH * node.labelAspect, pillH, 1);
      node.labelSprite.position.y = -(orbR * 1.16 + pillH * 0.56 + 0.11);
    }
  }

  public dispose(): void {
    this.isDisposed = true;
    this.avatarAssets.dispose();
    for (let i = 0; i < this.trackLines.length; i++) {
      this.trackLines[i].geometry.dispose();
      this.trackMats[i].dispose();
    }
    this.sharedCrystalGeo.dispose();
    this.sharedSphereGeo.dispose();
    for (const m of Object.values(this.toneOrbMats)) m.dispose();
    for (const n of this.nodes) {
      if (n.photoSprite) {
        (n.photoSprite.material as THREE.SpriteMaterial).dispose();
      }
      (n.haloSprite.material as THREE.SpriteMaterial).dispose();
      if (n.secondaryHaloSprite) {
        (n.secondaryHaloSprite.material as THREE.SpriteMaterial).dispose();
      }
      (n.labelSprite.material as THREE.SpriteMaterial).dispose();
      n.labelTexture.dispose();
      n.trailGeo.dispose();
      n.trailMat.dispose();
    }
  }
}
