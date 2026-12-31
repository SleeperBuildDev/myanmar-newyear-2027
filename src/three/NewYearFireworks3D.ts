import * as THREE from 'three';
import { NY_PALETTE } from './types';

const SHOCKWAVE_VERTEX = /* glsl */ `
  varying vec2 vUv;
  void main() {
    vUv = uv;
    gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
  }
`;

const SHOCKWAVE_FRAGMENT = /* glsl */ `
  uniform float uProgress;
  uniform float uStrength;
  uniform vec3 uColorA;
  uniform vec3 uColorB;
  varying vec2 vUv;

  void main() {
    vec2 p = (vUv - 0.5) * 2.0;
    float r = length(p);
    if (r > 1.0) discard;

    float angle = atan(p.y, p.x);
    float ringRadius = mix(0.14, 0.94, uProgress);
    float ringWidth = mix(0.095, 0.032, uProgress);

    float crystalEdge = 1.0 + 0.024 * sin(angle * 6.0);
    float dist = abs(r * crystalEdge - ringRadius);
    float leadEdge = exp(-pow(dist / ringWidth, 2.0));
    float innerTrail = smoothstep(ringRadius - ringWidth * 3.8, ringRadius, r) *
      (1.0 - smoothstep(ringRadius, ringRadius + ringWidth * 0.8, r)) * 0.45;

    float fade = pow(1.0 - uProgress, 1.45) * smoothstep(0.0, 0.08, uProgress);
    float alpha = (leadEdge + innerTrail) * fade * uStrength;
    if (alpha < 0.005) discard;

    float colorWave = 0.5 + 0.5 * sin(angle * 3.0 + uProgress * 6.0);
    vec3 col = mix(uColorA, uColorB, colorWave);
    col = mix(col, vec3(0.96, 0.99, 1.0), leadEdge * 0.65);

    gl_FragColor = vec4(col * alpha, clamp(alpha, 0.0, 1.0));
  }
`;

const SUPERNOVA_VERTEX = /* glsl */ `
  attribute vec3 aVelocity;
  attribute float aDelay;
  attribute float aSize;
  attribute float aColorMix;
  attribute float aSpin;

  uniform float uBurstTime;
  uniform float uPixelRatio;

  varying float vAlpha;
  varying float vColorMix;
  varying float vHot;
  varying float vSpin;

  void main() {
    float t = max(0.0, uBurstTime - aDelay);

    if (uBurstTime < 0.0 || t <= 0.0) {
      gl_Position = vec4(2.0, 2.0, 2.0, 1.0);
      gl_PointSize = 0.0;
      vAlpha = 0.0;
      vColorMix = aColorMix;
      vHot = 0.0;
      vSpin = 0.0;
      return;
    }

    float drag = 1.0 - exp(-t * 1.38);
    vec3 pos = aVelocity * (drag * 3.3 + t * 0.25);

    float swirl = aSpin * t * 0.62;
    float cs = cos(swirl);
    float sn = sin(swirl);
    pos.xz = mat2(cs, -sn, sn, cs) * pos.xz;
    pos.y += t * t * 0.05;

    vec4 mvPos = modelViewMatrix * vec4(pos, 1.0);
    gl_Position = projectionMatrix * mvPos;

    float life = clamp(t / 5.0, 0.0, 1.0);
    float flashIn = smoothstep(0.0, 0.06, t);
    float fadeOut = pow(1.0 - life, 1.75);
    float sparkle = 0.7 + 0.3 * sin(t * 20.0 + aSpin * 26.0);

    vAlpha = flashIn * fadeOut * sparkle;
    vColorMix = aColorMix;
    vHot = exp(-t * 2.4);
    vSpin = t * 2.4 + aSpin * 4.0;

    float distScale = 240.0 / max(-mvPos.z, 4.0);
    gl_PointSize = clamp(aSize * distScale * uPixelRatio * (1.3 - life * 0.55), 1.8, 30.0);
  }
`;

const SUPERNOVA_FRAGMENT = /* glsl */ `
  varying float vAlpha;
  varying float vColorMix;
  varying float vHot;
  varying float vSpin;

  void main() {
    if (vAlpha <= 0.005) discard;
    vec2 uv = gl_PointCoord - 0.5;
    float cs = cos(vSpin);
    float sn = sin(vSpin);
    vec2 p = mat2(cs, -sn, sn, cs) * uv;
    float d = length(p);
    if (d > 0.5) discard;

    float a = atan(p.y, p.x);
    float rays = pow(max(0.0, cos(a * 2.0)), 4.0);
    float core = exp(-d * d * 26.0);
    float halo = smoothstep(0.5, 0.0, d) * (0.42 + 0.45 * rays);

    vec3 platinum = vec3(0.95, 0.98, 1.0);
    vec3 cryoCyan = vec3(0.133, 0.925, 1.0);
    vec3 breachCrimson = vec3(1.0, 0.102, 0.208);
    vec3 electricViolet = vec3(0.659, 0.333, 0.969);

    vec3 baseCol = vColorMix < 0.28
      ? mix(platinum, cryoCyan, vColorMix / 0.28)
      : (vColorMix < 0.58
        ? mix(cryoCyan, breachCrimson, (vColorMix - 0.28) / 0.30)
        : mix(breachCrimson, electricViolet, (vColorMix - 0.58) / 0.42));

    vec3 col = mix(baseCol, platinum, clamp(vHot * 0.72 + core * 0.52, 0.0, 1.0));
    float alpha = (core + halo) * vAlpha;
    gl_FragColor = vec4(col * alpha, clamp(alpha, 0.0, 1.0));
  }
`;

const FIREWORK_VERTEX = /* glsl */ `
  attribute vec3 aDirSphere;
  attribute vec3 aDirRing;
  attribute float aSpeed;
  attribute float aSize;
  attribute float aSeed;

  uniform float uElapsed;
  uniform float uDuration;
  uniform float uShellMode; // 0 = chrysanthemum sphere, 1 = double cryo-ring, 2 = willow cascade
  uniform float uScale;
  uniform float uPixelRatio;

  varying float vAlpha;
  varying float vColorMix;
  varying float vHot;

  void main() {
    if (uElapsed < 0.0 || uElapsed > uDuration) {
      gl_Position = vec4(2.0, 2.0, 2.0, 1.0);
      gl_PointSize = 0.0;
      vAlpha = 0.0;
      vColorMix = aSeed;
      vHot = 0.0;
      return;
    }

    float t = uElapsed;
    float life = clamp(t / uDuration, 0.0, 1.0);

    vec3 dir = uShellMode > 0.5 && uShellMode < 1.5
      ? (aSeed < 0.65 ? aDirRing : aDirSphere * 0.52)
      : aDirSphere;

    float dragRate = uShellMode > 1.5 ? 1.85 : 2.35;
    float gravity = uShellMode > 1.5 ? 2.55 : 1.35;
    float drag = 1.0 - exp(-t * dragRate);

    vec3 pos = dir * (aSpeed * uScale * (drag * 1.45 + t * 0.14));
    pos.y -= gravity * t * t * 0.5;

    vec4 mvPos = modelViewMatrix * vec4(pos, 1.0);
    gl_Position = projectionMatrix * mvPos;

    float fadeIn = smoothstep(0.0, 0.05, t);
    float fadeOut = pow(1.0 - life, uShellMode > 1.5 ? 1.35 : 1.75);
    // Crisp firework crackle strobe during final third of burst
    float strobe = life > 0.45
      ? (0.52 + 0.48 * sin(t * 28.0 + aSeed * 62.0))
      : 1.0;

    vAlpha = fadeIn * fadeOut * strobe;
    vColorMix = aSeed;
    vHot = exp(-t * 3.8);

    float distScale = 235.0 / max(-mvPos.z, 4.0);
    gl_PointSize = clamp(aSize * distScale * uPixelRatio * (1.2 - life * 0.58), 1.8, 26.0);
  }
`;

const FIREWORK_FRAGMENT = /* glsl */ `
  uniform vec3 uColorA;
  uniform vec3 uColorB;
  varying float vAlpha;
  varying float vColorMix;
  varying float vHot;

  void main() {
    if (vAlpha <= 0.008) discard;
    vec2 uv = gl_PointCoord - 0.5;
    float d = length(uv);
    if (d > 0.5) discard;

    float core = exp(-d * d * 28.0);
    float halo = smoothstep(0.5, 0.0, d) * 0.55;

    vec3 baseCol = mix(uColorA, uColorB, smoothstep(0.32, 0.72, vColorMix));
    vec3 col = mix(baseCol, vec3(0.96, 0.99, 1.0), clamp(vHot * 0.75 + core * 0.55, 0.0, 1.0));
    float alpha = (core + halo) * vAlpha;

    gl_FragColor = vec4(col * alpha, clamp(alpha, 0.0, 1.0));
  }
`;

interface ShockwaveSlot {
  mesh: THREE.Mesh;
  mat: THREE.ShaderMaterial;
  active: boolean;
  elapsed: number;
  duration: number;
  maxScale: number;
}

interface FireworkRocketSlot {
  active: boolean;
  elapsed: number;
  duration: number;
  startPos: THREE.Vector3;
  apexPos: THREE.Vector3;
  ctrlPos: THREE.Vector3;
  colorA: number;
  colorB: number;
  shellMode: number;
  burstScale: number;
  headSprite: THREE.Sprite;
  trailLine: THREE.Line;
  trailGeo: THREE.BufferGeometry;
  trailPositions: Float32Array;
}

interface FireworkBurstSlot {
  active: boolean;
  elapsed: number;
  duration: number;
  points: THREE.Points;
  mat: THREE.ShaderMaterial;
}

interface BurstFlashSlot {
  active: boolean;
  elapsed: number;
  duration: number;
  maxScale: number;
  sprite: THREE.Sprite;
}

const ROCKET_TRAIL_SEGMENTS = 14;

const FIREWORK_COLOR_PAIRS: ReadonlyArray<[number, number]> = [
  [NY_PALETTE.cryoCyan, NY_PALETTE.glacialWhite],
  [NY_PALETTE.breachCrimson, NY_PALETTE.glacialWhite],
  [NY_PALETTE.electricViolet, NY_PALETTE.cryoCyan],
  [NY_PALETTE.breachCrimson, NY_PALETTE.cryoCyan],
  [NY_PALETTE.electricViolet, NY_PALETTE.breachCrimson],
  [NY_PALETTE.cryoCyan, NY_PALETTE.electricViolet],
];

/**
 * Myanmar New Year 2027 — Beat-Drop Supernova & Continuous Audio-Reactive 3D WebGL Fireworks:
 * - Expanding 3D Cryo-Crimson Shockwave Ring Pool (bass ripples, final10 ticks, beat drop)
 * - 1,080+ GPU-particle Mega Cryo-Crimson Supernova Detonation at 00:00:00 (5:15 Drop!)
 * - Continuous live 3D WebGL Fireworks: rising neon spark rockets bursting into
 *   Spherical Chrysanthemum, Double Cryo-Ring, and Cascading Willow GPU particle shells
 *   in Cryo-Cyan, Breach-Crimson, Frost-Platinum, and Electric Violet — with extra
 *   synchronized bursts firing on strong song `bassLevel` peaks!
 */
export class NewYearFireworks3D {
  public readonly group = new THREE.Group();

  private readonly flareTexture: THREE.CanvasTexture;
  private readonly shockwaves: ShockwaveSlot[] = [];
  private readonly rockets: FireworkRocketSlot[] = [];
  private readonly bursts: FireworkBurstSlot[] = [];
  private readonly flashes: BurstFlashSlot[] = [];
  private burstCursor = 0;

  private readonly supernovaPoints: THREE.Points;
  private readonly supernovaMat: THREE.ShaderMaterial;
  private supernovaActive = false;
  private supernovaElapsed = -1;

  // Continuous celebration firework orchestration
  private celebrationActive = false;
  private celebrationAge = 0;
  private nextRocketTimer = 0;
  private bassFireworkCooldown = 0;
  private lastBassLevel = 0;
  private isPortrait = true;

  private readonly tmpPos = new THREE.Vector3();
  private readonly tmpPrev = new THREE.Vector3();

  constructor(isCompactMobile: boolean, pixelRatio: number) {
    this.group.name = 'NewYearFireworks3D';
    this.flareTexture = this.createGlacialStarFlareTexture();

    // 1. Expanding Cryo-Crimson Shockwave Ring Pool (10 slots)
    const shockGeo = new THREE.PlaneGeometry(2.0, 2.0, 1, 1);
    for (let i = 0; i < 10; i++) {
      const mat = new THREE.ShaderMaterial({
        vertexShader: SHOCKWAVE_VERTEX,
        fragmentShader: SHOCKWAVE_FRAGMENT,
        transparent: true,
        depthWrite: false,
        side: THREE.DoubleSide,
        blending: THREE.AdditiveBlending,
        uniforms: {
          uProgress: { value: 0 },
          uStrength: { value: 1.0 },
          uColorA: { value: new THREE.Color(NY_PALETTE.cryoCyan) },
          uColorB: { value: new THREE.Color(NY_PALETTE.breachCrimson) },
        },
      });
      const mesh = new THREE.Mesh(shockGeo, mat);
      mesh.visible = false;
      mesh.renderOrder = 16;
      this.group.add(mesh);

      this.shockwaves.push({
        mesh,
        mat,
        active: false,
        elapsed: 0,
        duration: 1.0,
        maxScale: 10,
      });
    }

    // 2. Mega 1,080+ GPU-Particle Cryo-Crimson Beat-Drop Supernova
    const snCount = isCompactMobile ? 1040 : 1200;
    const snPos = new Float32Array(snCount * 3);
    const snVel = new Float32Array(snCount * 3);
    const snDelay = new Float32Array(snCount);
    const snSize = new Float32Array(snCount);
    const snColor = new Float32Array(snCount);
    const snSpin = new Float32Array(snCount);

    for (let i = 0; i < snCount; i++) {
      const isEquatorial = i % 3 === 0;
      const theta = Math.random() * Math.PI * 2;
      if (isEquatorial) {
        const speed = 2.8 + Math.random() * 5.2;
        snVel[i * 3] = Math.cos(theta) * speed;
        snVel[i * 3 + 1] = (Math.random() - 0.5) * 1.5;
        snVel[i * 3 + 2] = Math.sin(theta) * speed;
      } else {
        const phi = Math.acos(2 * Math.random() - 1);
        const speed = 1.6 + Math.pow(Math.random(), 0.72) * 5.8;
        snVel[i * 3] = Math.sin(phi) * Math.cos(theta) * speed;
        snVel[i * 3 + 1] = Math.cos(phi) * speed;
        snVel[i * 3 + 2] = Math.sin(phi) * Math.sin(theta) * speed;
      }
      snDelay[i] = Math.random() * 0.14;
      snSize[i] = 0.48 + Math.pow(Math.random(), 1.55) * 1.75;
      snColor[i] = Math.random();
      snSpin[i] = (Math.random() - 0.5) * 2.4;
    }

    const snGeo = new THREE.BufferGeometry();
    snGeo.setAttribute('position', new THREE.BufferAttribute(snPos, 3));
    snGeo.setAttribute('aVelocity', new THREE.BufferAttribute(snVel, 3));
    snGeo.setAttribute('aDelay', new THREE.BufferAttribute(snDelay, 1));
    snGeo.setAttribute('aSize', new THREE.BufferAttribute(snSize, 1));
    snGeo.setAttribute('aColorMix', new THREE.BufferAttribute(snColor, 1));
    snGeo.setAttribute('aSpin', new THREE.BufferAttribute(snSpin, 1));

    this.supernovaMat = new THREE.ShaderMaterial({
      vertexShader: SUPERNOVA_VERTEX,
      fragmentShader: SUPERNOVA_FRAGMENT,
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      uniforms: {
        uBurstTime: { value: -1 },
        uPixelRatio: { value: pixelRatio },
      },
    });
    this.supernovaPoints = new THREE.Points(snGeo, this.supernovaMat);
    this.supernovaPoints.frustumCulled = false;
    this.supernovaPoints.renderOrder = 18;
    this.group.add(this.supernovaPoints);

    // 3. Rising Neon Spark Rocket Pool (6 concurrent rockets)
    for (let i = 0; i < 6; i++) {
      const headMat = new THREE.SpriteMaterial({
        map: this.flareTexture,
        color: NY_PALETTE.glacialWhite,
        transparent: true,
        opacity: 0.95,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
      });
      const headSprite = new THREE.Sprite(headMat);
      headSprite.visible = false;
      headSprite.scale.setScalar(1.05);
      headSprite.renderOrder = 15;
      this.group.add(headSprite);

      const trailPositions = new Float32Array(ROCKET_TRAIL_SEGMENTS * 3);
      const trailColors = new Float32Array(ROCKET_TRAIL_SEGMENTS * 3);
      for (let s = 0; s < ROCKET_TRAIL_SEGMENTS; s++) {
        const f = 1 - s / (ROCKET_TRAIL_SEGMENTS - 1);
        trailColors[s * 3] = 0.25 + f * 0.75;
        trailColors[s * 3 + 1] = 0.7 + f * 0.3;
        trailColors[s * 3 + 2] = 1.0;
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
        opacity: 0.88,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
      });
      const trailLine = new THREE.Line(trailGeo, trailMat);
      trailLine.visible = false;
      trailLine.frustumCulled = false;
      trailLine.renderOrder = 14;
      this.group.add(trailLine);

      this.rockets.push({
        active: false,
        elapsed: 0,
        duration: 0.65,
        startPos: new THREE.Vector3(),
        apexPos: new THREE.Vector3(),
        ctrlPos: new THREE.Vector3(),
        colorA: NY_PALETTE.cryoCyan,
        colorB: NY_PALETTE.glacialWhite,
        shellMode: 0,
        burstScale: 1.0,
        headSprite,
        trailLine,
        trailGeo,
        trailPositions,
      });
    }

    // 4. GPU Firework Shell Burst Pool (8 concurrent bursts x 136-160 GPU particles!)
    const particlesPerShell = isCompactMobile ? 132 : 168;
    for (let b = 0; b < 8; b++) {
      const dummyPos = new Float32Array(particlesPerShell * 3);
      const dirSphere = new Float32Array(particlesPerShell * 3);
      const dirRing = new Float32Array(particlesPerShell * 3);
      const speedArr = new Float32Array(particlesPerShell);
      const sizeArr = new Float32Array(particlesPerShell);
      const seedArr = new Float32Array(particlesPerShell);

      // Random ring tilt per burst slot for dynamic 3D Saturn shells
      const tiltEuler = new THREE.Euler(
        (Math.random() - 0.5) * 1.4,
        Math.random() * Math.PI * 2,
        (Math.random() - 0.5) * 1.4
      );
      const tiltQuat = new THREE.Quaternion().setFromEuler(tiltEuler);
      const tmpV = new THREE.Vector3();

      for (let i = 0; i < particlesPerShell; i++) {
        const theta = Math.random() * Math.PI * 2;
        const phi = Math.acos(2 * Math.random() - 1);
        dirSphere[i * 3] = Math.sin(phi) * Math.cos(theta);
        dirSphere[i * 3 + 1] = Math.cos(phi);
        dirSphere[i * 3 + 2] = Math.sin(phi) * Math.sin(theta);

        const ringAngle = (i / particlesPerShell) * Math.PI * 2;
        tmpV
          .set(
            Math.cos(ringAngle),
            (Math.random() - 0.5) * 0.14,
            Math.sin(ringAngle)
          )
          .applyQuaternion(tiltQuat);
        dirRing[i * 3] = tmpV.x;
        dirRing[i * 3 + 1] = tmpV.y;
        dirRing[i * 3 + 2] = tmpV.z;

        speedArr[i] = 1.85 + Math.pow(Math.random(), 0.55) * 2.55;
        sizeArr[i] = 0.42 + Math.pow(Math.random(), 1.5) * 1.28;
        seedArr[i] = Math.random();
      }

      const geo = new THREE.BufferGeometry();
      geo.setAttribute('position', new THREE.BufferAttribute(dummyPos, 3));
      geo.setAttribute('aDirSphere', new THREE.BufferAttribute(dirSphere, 3));
      geo.setAttribute('aDirRing', new THREE.BufferAttribute(dirRing, 3));
      geo.setAttribute('aSpeed', new THREE.BufferAttribute(speedArr, 1));
      geo.setAttribute('aSize', new THREE.BufferAttribute(sizeArr, 1));
      geo.setAttribute('aSeed', new THREE.BufferAttribute(seedArr, 1));

      const mat = new THREE.ShaderMaterial({
        vertexShader: FIREWORK_VERTEX,
        fragmentShader: FIREWORK_FRAGMENT,
        transparent: true,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
        uniforms: {
          uElapsed: { value: -1 },
          uDuration: { value: 2.2 },
          uShellMode: { value: 0 },
          uScale: { value: 1.0 },
          uPixelRatio: { value: pixelRatio },
          uColorA: { value: new THREE.Color(NY_PALETTE.cryoCyan) },
          uColorB: { value: new THREE.Color(NY_PALETTE.glacialWhite) },
        },
      });
      const points = new THREE.Points(geo, mat);
      points.frustumCulled = false;
      points.renderOrder = 17;
      this.group.add(points);

      this.bursts.push({
        active: false,
        elapsed: -1,
        duration: 2.2,
        points,
        mat,
      });
    }

    // 5. Burst Star-Flash Pool (4 slots)
    for (let i = 0; i < 4; i++) {
      const mat = new THREE.SpriteMaterial({
        map: this.flareTexture,
        color: NY_PALETTE.glacialWhite,
        transparent: true,
        opacity: 0,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
      });
      const sprite = new THREE.Sprite(mat);
      sprite.visible = false;
      sprite.renderOrder = 18;
      this.group.add(sprite);
      this.flashes.push({
        active: false,
        elapsed: 0,
        duration: 0.36,
        maxScale: 3.4,
        sprite,
      });
    }
  }

  private createGlacialStarFlareTexture(): THREE.CanvasTexture {
    const size = 128;
    const canvas = document.createElement('canvas');
    canvas.width = size;
    canvas.height = size;
    const ctx = canvas.getContext('2d');
    if (ctx) {
      const c = size / 2;
      ctx.clearRect(0, 0, size, size);

      const baseGrad = ctx.createRadialGradient(c, c, 0, c, c, c * 0.62);
      baseGrad.addColorStop(0, 'rgba(242, 248, 255, 1.0)');
      baseGrad.addColorStop(0.24, 'rgba(34, 236, 255, 0.72)');
      baseGrad.addColorStop(0.55, 'rgba(255, 26, 53, 0.24)');
      baseGrad.addColorStop(1, 'rgba(255, 26, 53, 0)');
      ctx.fillStyle = baseGrad;
      ctx.fillRect(0, 0, size, size);

      ctx.save();
      ctx.translate(c, c);
      for (const angle of [0, Math.PI / 2]) {
        ctx.save();
        ctx.rotate(angle);
        const rayGrad = ctx.createLinearGradient(-c, 0, c, 0);
        rayGrad.addColorStop(0, 'rgba(168, 85, 247, 0)');
        rayGrad.addColorStop(0.28, 'rgba(34, 236, 255, 0.58)');
        rayGrad.addColorStop(0.5, 'rgba(255, 255, 255, 1)');
        rayGrad.addColorStop(0.72, 'rgba(34, 236, 255, 0.58)');
        rayGrad.addColorStop(1, 'rgba(255, 26, 53, 0)');
        ctx.fillStyle = rayGrad;
        ctx.beginPath();
        ctx.moveTo(-c * 0.96, 0);
        ctx.quadraticCurveTo(0, -4.2, c * 0.96, 0);
        ctx.quadraticCurveTo(0, 4.2, -c * 0.96, 0);
        ctx.fill();
        ctx.restore();
      }
      ctx.restore();
    }
    const tex = new THREE.CanvasTexture(canvas);
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.needsUpdate = true;
    return tex;
  }

  public setPixelRatio(ratio: number): void {
    this.supernovaMat.uniforms.uPixelRatio.value = ratio;
    for (const b of this.bursts) {
      b.mat.uniforms.uPixelRatio.value = ratio;
    }
  }

  public setViewportMode(isPortrait: boolean): void {
    this.isPortrait = isPortrait;
  }

  public emitShockwave(options?: {
    position?: THREE.Vector3;
    maxScale?: number;
    duration?: number;
    strength?: number;
    tiltX?: number;
    tiltZ?: number;
    colorA?: number;
    colorB?: number;
  }): void {
    const slot =
      this.shockwaves.find((s) => !s.active) ?? this.shockwaves[0];
    slot.active = true;
    slot.elapsed = 0;
    slot.duration = options?.duration ?? 1.0;
    slot.maxScale = options?.maxScale ?? 10.0;
    slot.mat.uniforms.uProgress.value = 0;
    slot.mat.uniforms.uStrength.value = options?.strength ?? 1.0;
    slot.mat.uniforms.uColorA.value.setHex(
      options?.colorA ?? NY_PALETTE.cryoCyan
    );
    slot.mat.uniforms.uColorB.value.setHex(
      options?.colorB ?? NY_PALETTE.breachCrimson
    );

    if (options?.position) {
      slot.mesh.position.copy(options.position);
    } else {
      slot.mesh.position.set(0, 0, 0);
    }
    slot.mesh.rotation.set(
      options?.tiltX ?? 0.32 + (Math.random() - 0.5) * 0.4,
      (Math.random() - 0.5) * 0.4,
      options?.tiltZ ?? (Math.random() - 0.5) * 0.5
    );
    slot.mesh.scale.setScalar(0.5);
    slot.mesh.visible = true;
  }

  /**
   * Detonate the 5:15 Beat-Drop Supernova (1,040–1,200 GPU particles!) + triple
   * shockwaves + immediate opening firework salvo!
   */
  public triggerBeatDropFinale(reducedMotion: boolean): void {
    this.celebrationActive = true;
    this.celebrationAge = 0;
    this.nextRocketTimer = 0.25;

    this.supernovaActive = true;
    this.supernovaElapsed = 0;
    this.supernovaMat.uniforms.uBurstTime.value = 0;

    // Triple staggered cryo-crimson-violet shockwaves
    this.emitShockwave({
      maxScale: 15.8,
      duration: 1.4,
      strength: 1.42,
      tiltX: 0.25,
      tiltZ: -0.22,
      colorA: NY_PALETTE.cryoCyan,
      colorB: NY_PALETTE.breachCrimson,
    });
    this.emitShockwave({
      maxScale: 13.5,
      duration: 1.2,
      strength: 1.15,
      tiltX: 1.15,
      tiltZ: 0.35,
      colorA: NY_PALETTE.glacialWhite,
      colorB: NY_PALETTE.electricViolet,
    });
    this.emitShockwave({
      maxScale: 17.6,
      duration: 1.75,
      strength: 0.96,
      tiltX: -0.42,
      tiltZ: 0.48,
      colorA: NY_PALETTE.breachCrimson,
      colorB: NY_PALETTE.cryoCyan,
    });

    // Opening multi-shell aerial salvo right across the sky!
    if (!reducedMotion) {
      this.spawnFireworkRocket(true);
      this.spawnFireworkRocket(true);
      this.spawnFireworkRocket(false);
    } else {
      this.spawnInstantAerialBurst(0.95);
    }
  }

  public setCelebrationActive(active: boolean): void {
    this.celebrationActive = active;
    if (!active) {
      this.resetAll();
    }
  }

  public resetAll(): void {
    this.celebrationActive = false;
    this.celebrationAge = 0;
    this.supernovaActive = false;
    this.supernovaElapsed = -1;
    this.supernovaMat.uniforms.uBurstTime.value = -1;
    for (const r of this.rockets) {
      r.active = false;
      r.headSprite.visible = false;
      r.trailLine.visible = false;
    }
    for (const b of this.bursts) {
      b.active = false;
      b.elapsed = -1;
      b.mat.uniforms.uElapsed.value = -1;
    }
    for (const f of this.flashes) {
      f.active = false;
      f.sprite.visible = false;
    }
  }

  private pickFireworkApex(out: THREE.Vector3): void {
    // Keep bursts well-framed inside 390x844 mobile portrait AND widescreen 1440x900!
    const maxX = this.isPortrait ? 4.4 : 8.8;
    const minY = this.isPortrait ? -1.4 : -0.6;
    const maxY = this.isPortrait ? 6.6 : 4.8;
    const x = (Math.random() * 2 - 1) * maxX;
    const y = minY + Math.random() * (maxY - minY);
    const z = -4.2 + Math.random() * 5.2;
    out.set(x, y, z);
  }

  private spawnFireworkRocket(isBigShell = false): void {
    const slot = this.rockets.find((r) => !r.active) ?? this.rockets[0];
    const [colorA, colorB] =
      FIREWORK_COLOR_PAIRS[
        Math.floor(Math.random() * FIREWORK_COLOR_PAIRS.length)
      ];

    this.pickFireworkApex(slot.apexPos);
    slot.startPos.set(
      slot.apexPos.x * 0.55 + (Math.random() - 0.5) * 1.4,
      this.isPortrait ? -8.2 : -6.2,
      slot.apexPos.z - 0.6
    );
    slot.ctrlPos
      .copy(slot.startPos)
      .lerp(slot.apexPos, 0.56)
      .add(
        new THREE.Vector3(
          (Math.random() - 0.5) * 1.4,
          1.2,
          (Math.random() - 0.5) * 0.8
        )
      );

    slot.active = true;
    slot.elapsed = 0;
    slot.duration = 0.52 + Math.random() * 0.34;
    slot.colorA = colorA;
    slot.colorB = colorB;
    slot.shellMode = Math.floor(Math.random() * 3); // 0=sphere, 1=ring, 2=willow
    slot.burstScale = isBigShell ? 1.25 : 0.85 + Math.random() * 0.38;

    (slot.headSprite.material as THREE.SpriteMaterial).color.setHex(colorA);
    slot.headSprite.position.copy(slot.startPos);
    slot.headSprite.visible = true;

    for (let s = 0; s < ROCKET_TRAIL_SEGMENTS; s++) {
      slot.trailPositions[s * 3] = slot.startPos.x;
      slot.trailPositions[s * 3 + 1] = slot.startPos.y;
      slot.trailPositions[s * 3 + 2] = slot.startPos.z;
    }
    slot.trailGeo.attributes.position.needsUpdate = true;
    slot.trailLine.visible = true;
  }

  private spawnInstantAerialBurst(scale = 1.15): void {
    const [colorA, colorB] =
      FIREWORK_COLOR_PAIRS[
        Math.floor(Math.random() * FIREWORK_COLOR_PAIRS.length)
      ];
    this.pickFireworkApex(this.tmpPos);
    this.detonateShell(
      this.tmpPos,
      colorA,
      colorB,
      Math.floor(Math.random() * 3),
      scale
    );
  }

  private detonateShell(
    pos: THREE.Vector3,
    colorA: number,
    colorB: number,
    shellMode: number,
    scale: number
  ): void {
    const slot = this.bursts[this.burstCursor];
    this.burstCursor = (this.burstCursor + 1) % this.bursts.length;

    slot.active = true;
    slot.elapsed = 0;
    slot.duration = shellMode === 2 ? 2.75 : 2.15;
    slot.points.position.copy(pos);
    slot.mat.uniforms.uElapsed.value = 0;
    slot.mat.uniforms.uDuration.value = slot.duration;
    slot.mat.uniforms.uShellMode.value = shellMode;
    slot.mat.uniforms.uScale.value = scale;
    slot.mat.uniforms.uColorA.value.setHex(colorA);
    slot.mat.uniforms.uColorB.value.setHex(colorB);

    // Bright glacial star-flash at detonation apex
    const flash = this.flashes.find((f) => !f.active) ?? this.flashes[0];
    flash.active = true;
    flash.elapsed = 0;
    flash.duration = 0.34;
    flash.maxScale = 2.8 * scale;
    flash.sprite.position.copy(pos);
    flash.sprite.scale.setScalar(0.6);
    (flash.sprite.material as THREE.SpriteMaterial).color.setHex(colorA);
    (flash.sprite.material as THREE.SpriteMaterial).opacity = 1.0;
    flash.sprite.visible = true;

    // Emit crisp mini shockwave on big shells
    if (scale >= 1.12) {
      this.emitShockwave({
        position: pos,
        maxScale: 4.8 * scale,
        duration: 0.72,
        strength: 0.72,
        colorA,
        colorB,
      });
    }
  }

  private evalQuadBezier(
    p0: THREE.Vector3,
    p1: THREE.Vector3,
    p2: THREE.Vector3,
    t: number,
    out: THREE.Vector3
  ): THREE.Vector3 {
    const u = 1 - t;
    out.set(
      u * u * p0.x + 2 * u * t * p1.x + t * t * p2.x,
      u * u * p0.y + 2 * u * t * p1.y + t * t * p2.y,
      u * u * p0.z + 2 * u * t * p1.z + t * t * p2.z
    );
    return out;
  }

  public update(
    dt: number,
    bassLevel: number,
    reducedMotion: boolean
  ): void {
    // 1. Continuous Celebration Fireworks Spawner + Audio Bass-Peak Triggers!
    if (this.celebrationActive) {
      this.celebrationAge += dt;
      this.nextRocketTimer -= dt;
      this.bassFireworkCooldown = Math.max(0, this.bassFireworkCooldown - dt);

      if (this.nextRocketTimer <= 0) {
        if (reducedMotion) {
          this.spawnInstantAerialBurst(0.95);
          this.nextRocketTimer = 1.65 + Math.random() * 0.75;
        } else {
          // Extra rapid opening grand salvo during first 6 seconds after 5:15 drop!
          const isOpening = this.celebrationAge < 6.0;
          this.spawnFireworkRocket(isOpening);
          this.nextRocketTimer = isOpening
            ? 0.34 + Math.random() * 0.28
            : 0.58 + Math.random() * 0.45;
        }
      }

      // Trigger bonus synchronized firework shell directly on strong bass beat peaks!
      if (
        !reducedMotion &&
        bassLevel > 0.52 &&
        bassLevel > this.lastBassLevel + 0.06 &&
        this.bassFireworkCooldown <= 0
      ) {
        this.spawnInstantAerialBurst(1.18);
        this.bassFireworkCooldown = 0.38;
      }
    }
    this.lastBassLevel = bassLevel;

    // 2. Update Shockwaves
    for (const sw of this.shockwaves) {
      if (!sw.active) continue;
      sw.elapsed += dt;
      const p = Math.min(1, sw.elapsed / sw.duration);
      const eased = 1 - Math.pow(1 - p, 2.3);
      sw.mat.uniforms.uProgress.value = eased;
      sw.mesh.scale.setScalar(0.6 + eased * sw.maxScale);
      if (p >= 1) {
        sw.active = false;
        sw.mesh.visible = false;
      }
    }

    // 3. Update Rising Neon Spark Rockets
    for (const r of this.rockets) {
      if (!r.active) continue;
      r.elapsed += dt;
      const rawT = Math.min(1, r.elapsed / r.duration);
      // Smooth upward deceleration toward burst apex
      const t = 1 - Math.pow(1 - rawT, 1.85);

      this.evalQuadBezier(r.startPos, r.ctrlPos, r.apexPos, t, this.tmpPos);
      r.headSprite.position.copy(this.tmpPos);

      const trailSpan = 0.22;
      for (let s = 0; s < ROCKET_TRAIL_SEGMENTS; s++) {
        const sampleT = Math.max(
          0,
          t - (s / (ROCKET_TRAIL_SEGMENTS - 1)) * trailSpan
        );
        this.evalQuadBezier(
          r.startPos,
          r.ctrlPos,
          r.apexPos,
          sampleT,
          this.tmpPrev
        );
        r.trailPositions[s * 3] = this.tmpPrev.x;
        r.trailPositions[s * 3 + 1] = this.tmpPrev.y;
        r.trailPositions[s * 3 + 2] = this.tmpPrev.z;
      }
      r.trailGeo.attributes.position.needsUpdate = true;

      if (rawT >= 1) {
        r.active = false;
        r.headSprite.visible = false;
        r.trailLine.visible = false;
        this.detonateShell(
          r.apexPos,
          r.colorA,
          r.colorB,
          r.shellMode,
          r.burstScale
        );
      }
    }

    // 4. Update GPU Firework Shell Bursts
    for (const b of this.bursts) {
      if (!b.active) continue;
      b.elapsed += dt * (reducedMotion ? 0.72 : 1.0);
      b.mat.uniforms.uElapsed.value = b.elapsed;
      if (b.elapsed >= b.duration) {
        b.active = false;
        b.elapsed = -1;
        b.mat.uniforms.uElapsed.value = -1;
      }
    }

    // 5. Update Star-Flashes
    for (const f of this.flashes) {
      if (!f.active) continue;
      f.elapsed += dt;
      const p = Math.min(1, f.elapsed / f.duration);
      const scale = 0.6 + Math.sin(p * Math.PI * 0.65) * f.maxScale;
      f.sprite.scale.setScalar(scale);
      (f.sprite.material as THREE.SpriteMaterial).opacity = Math.pow(
        1 - p,
        1.7
      );
      if (p >= 1) {
        f.active = false;
        f.sprite.visible = false;
      }
    }

    // 6. Update GPU Beat-Drop Supernova
    if (this.supernovaActive) {
      this.supernovaElapsed += dt * (reducedMotion ? 0.65 : 1.0);
      this.supernovaMat.uniforms.uBurstTime.value = this.supernovaElapsed;
      if (this.supernovaElapsed > 5.3) {
        this.supernovaActive = false;
      }
    }
  }

  public dispose(): void {
    this.flareTexture.dispose();
    if (this.shockwaves.length > 0) {
      this.shockwaves[0].mesh.geometry.dispose();
    }
    for (const sw of this.shockwaves) sw.mat.dispose();
    for (const r of this.rockets) {
      (r.headSprite.material as THREE.SpriteMaterial).dispose();
      r.trailGeo.dispose();
      (r.trailLine.material as THREE.Material).dispose();
    }
    for (const b of this.bursts) {
      b.points.geometry.dispose();
      b.mat.dispose();
    }
    for (const f of this.flashes) {
      (f.sprite.material as THREE.SpriteMaterial).dispose();
    }
    this.supernovaPoints.geometry.dispose();
    this.supernovaMat.dispose();
  }
}
