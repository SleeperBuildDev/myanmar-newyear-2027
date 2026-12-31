import * as THREE from 'three';
import type { CountdownStage } from '../types/countdown';
import { NY_PALETTE, damp, type StageVisualParams } from './types';

const CORONA_VERTEX = /* glsl */ `
  varying vec2 vUv;
  void main() {
    vUv = uv;
    gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
  }
`;

const CORONA_FRAGMENT = /* glsl */ `
  uniform float uTime;
  uniform float uIntensity;
  uniform float uPulse;
  uniform float uGlitch;
  uniform float uFlash;
  uniform float uBass;
  varying vec2 vUv;

  float hash21(vec2 p) {
    p = fract(p * vec2(123.34, 456.21));
    p += dot(p, p + 45.32);
    return fract(p.x * p.y);
  }

  float noise(vec2 p) {
    vec2 i = floor(p);
    vec2 f = fract(p);
    f = f * f * (3.0 - 2.0 * f);
    float a = hash21(i);
    float b = hash21(i + vec2(1.0, 0.0));
    float c = hash21(i + vec2(0.0, 1.0));
    float d = hash21(i + vec2(1.0, 1.0));
    return mix(mix(a, b, f.x), mix(c, d, f.x), f.y);
  }

  float fbm(vec2 p) {
    float v = 0.0;
    float a = 0.5;
    mat2 rot = mat2(0.80, -0.60, 0.60, 0.80);
    for (int i = 0; i < 4; i++) {
      v += a * noise(p);
      p = rot * p * 2.04 + vec2(0.17, -0.23);
      a *= 0.5;
    }
    return v;
  }

  void main() {
    vec2 p = (vUv - 0.5) * 2.0;
    float r = length(p);
    if (r > 1.0) discard;

    float angle = atan(p.y, p.x);

    vec2 polarA = vec2(cos(angle + uTime * 0.24), sin(angle + uTime * 0.24)) * (r * 3.0 + 0.5);
    vec2 polarB = vec2(cos(angle - uTime * 0.18), sin(angle - uTime * 0.18)) * (r * 4.5);
    float aurora = fbm(polarA + vec2(uTime * 0.16, -uTime * 0.12));
    float frostDetail = fbm(polarB - vec2(uTime * 0.22, uTime * 0.18));

    // Triangular & 6-point cryo-star rays
    float triRays = pow(0.5 + 0.5 * sin(angle * 3.0 + 1.57 + uTime * 0.35 + aurora * 1.4), 3.0);
    float iceSpikes = pow(0.5 + 0.5 * sin(angle * 6.0 - uTime * 0.5 + frostDetail * 2.0), 4.0);

    // Subtle crimson cyber-glitch scanline streaks
    float sliceY = floor(vUv.y * 42.0);
    float glitchTick = floor(uTime * (6.0 + uGlitch * 14.0));
    float rowRand = hash21(vec2(sliceY, glitchTick));
    float glitchBar = step(0.86 - uGlitch * 0.22, rowRand) * exp(-abs(p.x) * 2.2) * smoothstep(0.92, 0.25, r);

    float breath = 1.0 + uPulse + uBass * 0.42 + uFlash * 0.58;
    float coreGlow = exp(-r * r * 4.5) * (0.85 + aurora * 0.36);
    float bezelHalo = exp(-pow((r - 0.44) * 8.0, 2.0)) * (0.55 + 0.45 * frostDetail);
    float outerMist = pow(max(0.0, 1.0 - r), 2.2) * (0.48 + 0.65 * aurora);

    float cyanEnergy = (coreGlow * 0.78 + bezelHalo * 0.54 + outerMist * 0.62 + iceSpikes * 0.38) * breath * uIntensity;
    float crimsonEnergy = (bezelHalo * 0.48 + triRays * 0.48 + glitchBar * (0.65 + uGlitch * 0.9) + outerMist * 0.3 * (uGlitch + uBass * 0.5)) * breath * uIntensity;

    vec3 cryoCyan = vec3(0.133, 0.925, 1.0);
    vec3 iceBlue = vec3(0.0, 0.72, 1.0);
    vec3 breachCrimson = vec3(1.0, 0.102, 0.208);
    vec3 glacialWhite = vec3(0.95, 0.98, 1.0);

    vec3 col = mix(iceBlue, cryoCyan, clamp(cyanEnergy, 0.0, 1.0)) * cyanEnergy * 0.78;
    col += breachCrimson * crimsonEnergy * (0.62 + uGlitch * 0.5);
    col += glacialWhite * smoothstep(0.95, 1.85, cyanEnergy + crimsonEnergy + uFlash * 0.85) * 0.55;

    float edgeFade = smoothstep(1.0, 0.54, r);
    float alpha = clamp((cyanEnergy * 0.68 + crimsonEnergy * 0.62) * edgeFade * 0.78, 0.0, 1.0);

    gl_FragColor = vec4(col * alpha, alpha);
  }
`;

const MEDALLION_VERTEX = /* glsl */ `
  varying vec2 vUv;
  void main() {
    vUv = uv;
    gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
  }
`;

const MEDALLION_FRAGMENT = /* glsl */ `
  uniform sampler2D uPreMap;
  uniform sampler2D uPostMap;
  uniform float uCelebrationMix;
  uniform float uTime;
  uniform float uSheenPhase;
  uniform float uPulse;
  uniform float uFlash;
  uniform float uGlitch;
  uniform float uBass;
  varying vec2 vUv;

  float hash11(float p) {
    p = fract(p * 0.1031);
    p *= p + 33.33;
    p *= p + p;
    return fract(p);
  }

  void main() {
    vec2 p = (vUv - 0.5) * 2.0;
    float r = length(p);
    if (r > 0.995) discard;

    // Cyber chromatic-aberration micro-glitch driven by stage glitch & audio bass peaks
    float gStep = floor(uTime * 11.0);
    float effectiveGlitch = clamp(uGlitch + uBass * 0.35, 0.0, 1.0);
    float burst = step(0.84 - effectiveGlitch * 0.26, hash11(gStep));
    float slice = step(0.62, hash11(floor(vUv.y * 24.0) + gStep * 0.37));
    float shift = burst * slice * (0.004 + effectiveGlitch * 0.011) * (hash11(gStep * 1.7) * 2.0 - 1.0);

    vec2 uvMain = clamp(vUv + vec2(shift, 0.0), 0.005, 0.995);
    vec2 uvR = clamp(uvMain + vec2(0.0025 + effectiveGlitch * 0.005, 0.0), 0.005, 0.995);
    vec2 uvB = clamp(uvMain - vec2(0.0025 + effectiveGlitch * 0.005, 0.0), 0.005, 0.995);

    vec3 preCol = vec3(
      texture2D(uPreMap, uvR).r,
      texture2D(uPreMap, uvMain).g,
      texture2D(uPreMap, uvB).b
    );
    vec3 postCol = vec3(
      texture2D(uPostMap, uvR).r,
      texture2D(uPostMap, uvMain).g,
      texture2D(uPostMap, uvB).b
    );

    vec3 logoCol = mix(preCol, postCol, uCelebrationMix);

    // Subtle crisp CRT scanline texture inside medallion
    float scanline = 0.95 + 0.05 * sin(vUv.y * 190.0 + uTime * 3.0);
    logoCol *= scanline;

    float innerMask = smoothstep(0.905, 0.87, r);
    logoCol *= mix(0.84, 1.08, smoothstep(0.92, 0.38, r));

    // Diagonal glacial frost light sheen sweep
    float diag = vUv.x * 0.78 + vUv.y * 0.62;
    float sweepCenter = mix(-0.35, 1.75, uSheenPhase);
    float sheenBand = exp(-pow((diag - sweepCenter) * 10.5, 2.0));
    float sheenSharp = exp(-pow((diag - sweepCenter - 0.035) * 26.0, 2.0));
    vec3 frostSheen = vec3(0.45, 0.94, 1.0) * sheenBand * 0.28 + vec3(0.95, 0.99, 1.0) * sheenSharp * 0.42;
    logoCol += frostSheen * innerMask;

    // Prismatic Cryo-Cyan to Breach-Crimson glowing outer energy bezel
    float angle = atan(p.y, p.x);
    float bezelMix = 0.5 + 0.5 * sin(angle * 2.0 - uTime * (1.2 + uBass * 1.4));
    vec3 linearCrimson = vec3(1.0, 0.015, 0.045);
    vec3 linearCyan = vec3(0.018, 0.84, 1.0);
    vec3 bezelCol = mix(linearCyan, linearCrimson, bezelMix);

    float bezelRing = exp(-pow((r - 0.905) / 0.028, 2.0));
    float innerFiligree = exp(-pow((r - 0.845) / 0.009, 2.0)) * 0.58;
    float outerHalo = smoothstep(0.995, 0.90, r) * (1.0 - innerMask) * 0.75;

    float boost = 1.0 + uPulse * 0.28 + uBass * 0.28 + uFlash * 0.5;
    vec3 color = logoCol * innerMask * boost;
    color += bezelCol * (bezelRing * 1.5 + innerFiligree + outerHalo) * (1.0 + uBass * 0.45 + uFlash * 0.65);
    color += vec3(0.95, 0.98, 1.0) * bezelRing * 0.28;

    float alpha = clamp(max(innerMask, bezelRing + outerHalo), 0.0, 1.0);
    gl_FragColor = vec4(color, alpha);
    #include <colorspace_fragment>
  }
`;

const CRYSTAL_VERTEX = /* glsl */ `
  varying vec3 vNormal;
  varying vec3 vViewDir;
  void main() {
    vec4 mvPos = modelViewMatrix * vec4(position, 1.0);
    vNormal = normalize(normalMatrix * normal);
    vViewDir = normalize(-mvPos.xyz);
    gl_Position = projectionMatrix * mvPos;
  }
`;

const CRYSTAL_FRAGMENT = /* glsl */ `
  uniform vec3 uBaseColor;
  uniform vec3 uRimColor;
  uniform float uBoost;
  varying vec3 vNormal;
  varying vec3 vViewDir;

  void main() {
    float ndotv = clamp(abs(dot(normalize(vNormal), normalize(vViewDir))), 0.0, 1.0);
    float fresnel = pow(1.0 - ndotv, 1.8);
    vec3 col = mix(uBaseColor, uRimColor, fresnel);
    col += vec3(0.95, 0.99, 1.0) * pow(ndotv, 3.0) * 0.45;
    col *= uBoost;
    float alpha = clamp(0.45 + fresnel * 0.52, 0.0, 0.96);
    gl_FragColor = vec4(col, alpha);
  }
`;

interface OrbitCrystal {
  mesh: THREE.Mesh;
  radius: number;
  angle: number;
  speed: number;
  yOffset: number;
  bobPhase: number;
  spinSpeed: THREE.Vector3;
}

/**
 * Myanmar New Year 2027 — Living Audio-Reactive 3D Cryo-Core Centerpiece:
 * - High-DPI circular cyber-cryo medallion (`2026 -> 2027` / `MMT` pre-drop,
 *   transforming into blazing radiant `2027` platinum emblem at 00:00:00!)
 * - Prismatic Cryo-Cyan to Breach-Crimson glowing energy bezel with diagonal frost sheen
 * - Custom ShaderMaterial Glacial Aurora + Crimson Glitch Corona
 * - 3 counter-rotating 3D geometric Crimson/Cyan triangle frames
 * - 12 orbiting faceted 3D glacial ice-crystal shards accelerating with beatDropProgress & bassLevel
 */
export class NewYearCore3D {
  public readonly group = new THREE.Group();

  private readonly billboardGroup = new THREE.Group();
  private readonly emblemPivot = new THREE.Group();
  private readonly framesGroup = new THREE.Group();
  private readonly crystalsGroup = new THREE.Group();

  private readonly coronaMesh: THREE.Mesh;
  private readonly coronaMat: THREE.ShaderMaterial;

  private readonly medallionMesh: THREE.Mesh;
  private readonly medallionMat: THREE.ShaderMaterial;
  private readonly preDropCanvas: HTMLCanvasElement;
  private readonly postDropCanvas: HTMLCanvasElement;
  private readonly preDropTex: THREE.CanvasTexture;
  private readonly postDropTex: THREE.CanvasTexture;

  private readonly crimsonTriOuter: THREE.LineLoop;
  private readonly crimsonTriInner: THREE.LineLoop;
  private readonly cyanTri: THREE.LineLoop;
  private readonly triMats: THREE.LineBasicMaterial[] = [];

  private readonly crystalGeo: THREE.OctahedronGeometry;
  private readonly crystalMatCyan: THREE.ShaderMaterial;
  private readonly crystalMatCrimson: THREE.ShaderMaterial;
  private readonly orbitCrystals: OrbitCrystal[] = [];

  private simTime = 0;
  private sheenTimer = 1.1;
  private flashValue = 0;
  private currentIntensity = 0.94;
  private currentGlitch = 0.14;
  private currentSpinSpeed = 0.42;
  private celebrationMix = 0;
  private smoothBass = 0;
  private baseScale = 1.0;
  private isDisposed = false;

  private readonly tempQuat = new THREE.Quaternion();
  private readonly gyroEuler = new THREE.Euler();
  private readonly gyroQuat = new THREE.Quaternion();

  constructor(maxAnisotropy: number) {
    this.group.name = 'NewYearCore3D';
    this.group.add(this.framesGroup);
    this.group.add(this.crystalsGroup);
    this.group.add(this.billboardGroup);
    this.billboardGroup.add(this.emblemPivot);

    // 1. Glacial Aurora + Crimson Cyber-Pulse Corona
    const coronaGeo = new THREE.PlaneGeometry(8.0, 8.0, 1, 1);
    this.coronaMat = new THREE.ShaderMaterial({
      vertexShader: CORONA_VERTEX,
      fragmentShader: CORONA_FRAGMENT,
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      uniforms: {
        uTime: { value: 0 },
        uIntensity: { value: 0.94 },
        uPulse: { value: 0 },
        uGlitch: { value: 0.14 },
        uFlash: { value: 0 },
        uBass: { value: 0 },
      },
    });
    this.coronaMesh = new THREE.Mesh(coronaGeo, this.coronaMat);
    this.coronaMesh.position.z = -0.25;
    this.coronaMesh.renderOrder = 2;
    this.billboardGroup.add(this.coronaMesh);

    // 2. High-DPI Pre-Drop (`2026 -> 2027`) & Post-Drop (`2027` Radiant) Medallion Textures
    this.preDropCanvas = document.createElement('canvas');
    this.preDropCanvas.width = 512;
    this.preDropCanvas.height = 512;
    this.postDropCanvas = document.createElement('canvas');
    this.postDropCanvas.width = 512;
    this.postDropCanvas.height = 512;

    this.paintPreDropMedallion(this.preDropCanvas);
    this.paintCelebrationMedallion(this.postDropCanvas);

    this.preDropTex = new THREE.CanvasTexture(this.preDropCanvas);
    this.preDropTex.colorSpace = THREE.SRGBColorSpace;
    this.preDropTex.anisotropy = Math.min(maxAnisotropy, 8);
    this.preDropTex.needsUpdate = true;

    this.postDropTex = new THREE.CanvasTexture(this.postDropCanvas);
    this.postDropTex.colorSpace = THREE.SRGBColorSpace;
    this.postDropTex.anisotropy = Math.min(maxAnisotropy, 8);
    this.postDropTex.needsUpdate = true;

    // Repaint once Chakra Petch & JetBrains Mono Google Fonts load
    if (typeof document !== 'undefined' && document.fonts?.ready) {
      document.fonts.ready.then(() => {
        if (this.isDisposed) return;
        this.paintPreDropMedallion(this.preDropCanvas);
        this.paintCelebrationMedallion(this.postDropCanvas);
        this.preDropTex.needsUpdate = true;
        this.postDropTex.needsUpdate = true;
      });
    }

    const medallionGeo = new THREE.PlaneGeometry(3.9, 3.9, 1, 1);
    this.medallionMat = new THREE.ShaderMaterial({
      vertexShader: MEDALLION_VERTEX,
      fragmentShader: MEDALLION_FRAGMENT,
      transparent: true,
      depthWrite: false,
      side: THREE.DoubleSide,
      uniforms: {
        uPreMap: { value: this.preDropTex },
        uPostMap: { value: this.postDropTex },
        uCelebrationMix: { value: 0 },
        uTime: { value: 0 },
        uSheenPhase: { value: 0 },
        uPulse: { value: 0 },
        uFlash: { value: 0 },
        uGlitch: { value: 0.14 },
        uBass: { value: 0 },
      },
    });
    this.medallionMesh = new THREE.Mesh(medallionGeo, this.medallionMat);
    this.medallionMesh.position.z = 0.08;
    this.medallionMesh.renderOrder = 10;
    this.emblemPivot.add(this.medallionMesh);

    // 3. 3 Counter-Rotating 3D Geometric Crimson/Cyan Triangle Energy Frames
    this.crimsonTriOuter = this.createTriangleFrame(
      3.1,
      NY_PALETTE.breachCrimson,
      0.88
    );
    this.crimsonTriOuter.rotation.set(0.16, 0.14, 0.0);

    this.crimsonTriInner = this.createTriangleFrame(
      2.66,
      NY_PALETTE.alertRed,
      0.58
    );
    this.crimsonTriInner.rotation.set(-0.24, -0.22, Math.PI);

    this.cyanTri = this.createTriangleFrame(3.38, NY_PALETTE.cryoCyan, 0.68);
    this.cyanTri.rotation.set(0.42, -0.35, Math.PI / 3);

    this.framesGroup.add(
      this.crimsonTriOuter,
      this.crimsonTriInner,
      this.cyanTri
    );

    // 4. 12 Orbiting Faceted 3D Glacial Ice-Crystal Shards
    this.crystalGeo = new THREE.OctahedronGeometry(0.16, 0);
    this.crystalGeo.scale(0.55, 1.58, 0.55);

    this.crystalMatCyan = new THREE.ShaderMaterial({
      vertexShader: CRYSTAL_VERTEX,
      fragmentShader: CRYSTAL_FRAGMENT,
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      uniforms: {
        uBaseColor: { value: new THREE.Color(NY_PALETTE.iceBlue) },
        uRimColor: { value: new THREE.Color(NY_PALETTE.glacialWhite) },
        uBoost: { value: 1.15 },
      },
    });
    this.crystalMatCrimson = new THREE.ShaderMaterial({
      vertexShader: CRYSTAL_VERTEX,
      fragmentShader: CRYSTAL_FRAGMENT,
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      uniforms: {
        uBaseColor: { value: new THREE.Color(NY_PALETTE.breachCrimson) },
        uRimColor: { value: new THREE.Color(NY_PALETTE.cryoCyan) },
        uBoost: { value: 1.2 },
      },
    });

    for (let i = 0; i < 12; i++) {
      const isCrimson = i % 3 === 0;
      const mesh = new THREE.Mesh(
        this.crystalGeo,
        isCrimson ? this.crystalMatCrimson : this.crystalMatCyan
      );
      const s = 0.7 + (i % 4) * 0.24;
      mesh.scale.setScalar(s);
      mesh.renderOrder = 3;
      this.crystalsGroup.add(mesh);

      this.orbitCrystals.push({
        mesh,
        radius: 2.38 + (i % 3) * 0.36,
        angle: (i / 12) * Math.PI * 2,
        speed: (i % 2 === 0 ? 1 : -1) * (0.28 + (i % 3) * 0.12),
        yOffset: ((i % 5) - 2) * 0.36,
        bobPhase: i * 1.05,
        spinSpeed: new THREE.Vector3(
          0.62 + (i % 3) * 0.35,
          0.88 + (i % 2) * 0.4,
          0.48
        ),
      });
    }
  }

  private createTriangleFrame(
    radius: number,
    colorHex: number,
    opacity: number
  ): THREE.LineLoop {
    const pts: number[] = [];
    for (let i = 0; i < 3; i++) {
      const a = Math.PI / 2 + (i * Math.PI * 2) / 3;
      pts.push(Math.cos(a) * radius, Math.sin(a) * radius, 0);
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.Float32BufferAttribute(pts, 3));

    const mat = new THREE.LineBasicMaterial({
      color: colorHex,
      transparent: true,
      opacity,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    });
    this.triMats.push(mat);

    const loop = new THREE.LineLoop(geo, mat);
    loop.renderOrder = 3;
    return loop;
  }

  private paintMedallionBackdrop(
    ctx: CanvasRenderingContext2D,
    size: number,
    isCelebration: boolean
  ): void {
    const c = size / 2;
    const bg = ctx.createRadialGradient(c, c * 0.9, 18, c, c, c);
    if (isCelebration) {
      bg.addColorStop(0, '#1B0A22');
      bg.addColorStop(0.45, '#071B2E');
      bg.addColorStop(1, '#04060D');
    } else {
      bg.addColorStop(0, '#180716');
      bg.addColorStop(0.52, '#070E1D');
      bg.addColorStop(1, '#04060D');
    }
    ctx.fillStyle = bg;
    ctx.fillRect(0, 0, size, size);

    // Subtle cyber-glitch horizontal telemetry bars in deep crimson & cyan
    for (let i = 0; i < 28; i++) {
      const y = (i * 19 + 11) % size;
      const w = 40 + ((i * 73) % 160);
      const x = (i * 97) % (size - w);
      ctx.fillStyle =
        i % 3 === 0
          ? 'rgba(255, 26, 53, 0.14)'
          : 'rgba(34, 236, 255, 0.10)';
      ctx.fillRect(x, y, w, i % 4 === 0 ? 4 : 2);
    }

    // Glowing signature Breach-Crimson equilateral triangle silhouette behind text
    ctx.save();
    ctx.translate(c, c + 12);
    ctx.strokeStyle = isCelebration
      ? 'rgba(34, 236, 255, 0.58)'
      : 'rgba(255, 26, 53, 0.72)';
    ctx.shadowColor = isCelebration ? '#22ECFF' : '#FF1A35';
    ctx.shadowBlur = 26;
    ctx.lineWidth = 7;
    ctx.beginPath();
    ctx.moveTo(0, -142);
    ctx.lineTo(146, 108);
    ctx.lineTo(-146, 108);
    ctx.closePath();
    ctx.stroke();
    ctx.restore();

    // Tilted cyber-crimson/cyan orbital ring swoosh matching Super FROZEN aesthetic
    ctx.save();
    ctx.translate(c, c + 6);
    ctx.rotate(-0.18);
    ctx.strokeStyle = isCelebration
      ? 'rgba(255, 26, 53, 0.72)'
      : 'rgba(34, 236, 255, 0.52)';
    ctx.lineWidth = 3.5;
    ctx.beginPath();
    ctx.ellipse(0, 0, 178, 46, 0, 0, Math.PI * 2);
    ctx.stroke();
    ctx.restore();
  }

  private drawGlacialStar(
    ctx: CanvasRenderingContext2D,
    cx: number,
    cy: number,
    r: number,
    color: string
  ): void {
    ctx.save();
    ctx.translate(cx, cy);
    ctx.fillStyle = color;
    ctx.shadowColor = '#22ECFF';
    ctx.shadowBlur = 16;
    ctx.beginPath();
    ctx.moveTo(0, -r);
    ctx.quadraticCurveTo(0, 0, r * 0.85, 0);
    ctx.quadraticCurveTo(0, 0, 0, r);
    ctx.quadraticCurveTo(0, 0, -r * 0.85, 0);
    ctx.quadraticCurveTo(0, 0, 0, -r);
    ctx.fill();
    ctx.restore();
  }

  private paintPreDropMedallion(canvas: HTMLCanvasElement): void {
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    const size = canvas.width;
    const c = size / 2;

    this.paintMedallionBackdrop(ctx, size, false);

    // Top telemetry badge: MMT +06:30
    ctx.save();
    ctx.font = '700 22px "JetBrains Mono", monospace';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillStyle = '#22ECFF';
    ctx.shadowColor = 'rgba(34, 236, 255, 0.8)';
    ctx.shadowBlur = 12;
    ctx.fillText('MMT · UTC+06:30', c, 134);
    ctx.restore();

    // Pre-drop transition caption: 2026 →
    ctx.save();
    ctx.font = '700 32px "Chakra Petch", sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillStyle = 'rgba(242, 248, 255, 0.72)';
    ctx.fillText('2026  →', c, 188);
    ctx.restore();

    // Heroic 2027 Glacial White + Cyan-Crimson Chrome Text
    ctx.save();
    ctx.font = '700 124px "Chakra Petch", sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    // Subtle chromatic RGB split halo
    ctx.fillStyle = 'rgba(255, 26, 53, 0.55)';
    ctx.fillText('2027', c - 3, 268);
    ctx.fillStyle = 'rgba(34, 236, 255, 0.55)';
    ctx.fillText('2027', c + 3, 268);

    const textGrad = ctx.createLinearGradient(0, 210, 0, 326);
    textGrad.addColorStop(0, '#FFFFFF');
    textGrad.addColorStop(0.55, '#F2F8FF');
    textGrad.addColorStop(1, '#8AE6FF');
    ctx.shadowColor = 'rgba(34, 236, 255, 0.85)';
    ctx.shadowBlur = 24;
    ctx.fillStyle = textGrad;
    ctx.fillText('2027', c, 268);
    ctx.restore();

    // Bottom drop sync bar: 5:15 BEAT DROP
    ctx.save();
    ctx.font = '700 22px "JetBrains Mono", monospace';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillStyle = '#FF3850';
    ctx.shadowColor = 'rgba(255, 26, 53, 0.85)';
    ctx.shadowBlur = 14;
    ctx.fillText('5:15 BEAT DROP', c, 344);
    ctx.restore();

    this.drawGlacialStar(ctx, c, 392, 22, '#F2F8FF');
  }

  private paintCelebrationMedallion(canvas: HTMLCanvasElement): void {
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    const size = canvas.width;
    const c = size / 2;

    this.paintMedallionBackdrop(ctx, size, true);

    // Radiant burst ring inside medallion
    ctx.save();
    const ringGrad = ctx.createRadialGradient(c, c, 40, c, c, 210);
    ringGrad.addColorStop(0, 'rgba(34, 236, 255, 0.34)');
    ringGrad.addColorStop(0.55, 'rgba(255, 26, 53, 0.16)');
    ringGrad.addColorStop(1, 'rgba(4, 6, 13, 0)');
    ctx.fillStyle = ringGrad;
    ctx.fillRect(0, 0, size, size);
    ctx.restore();

    this.drawGlacialStar(ctx, c, 126, 26, '#22ECFF');

    ctx.save();
    ctx.font = '700 22px "Chakra Petch", sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillStyle = '#22ECFF';
    ctx.shadowColor = 'rgba(34, 236, 255, 0.9)';
    ctx.shadowBlur = 14;
    ctx.fillText('HAPPY NEW YEAR', c, 174);
    ctx.restore();

    // Blazing Monumental 2027 Platinum Emblem
    ctx.save();
    ctx.font = '700 136px "Chakra Petch", sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillStyle = 'rgba(255, 26, 53, 0.72)';
    ctx.fillText('2027', c - 4, 262);
    ctx.fillStyle = 'rgba(34, 236, 255, 0.72)';
    ctx.fillText('2027', c + 4, 262);

    const grad = ctx.createLinearGradient(0, 196, 0, 330);
    grad.addColorStop(0, '#FFFFFF');
    grad.addColorStop(0.5, '#F2F8FF');
    grad.addColorStop(1, '#22ECFF');
    ctx.shadowColor = '#22ECFF';
    ctx.shadowBlur = 32;
    ctx.fillStyle = grad;
    ctx.fillText('2027', c, 262);
    ctx.restore();

    ctx.save();
    ctx.font = '700 23px "JetBrains Mono", monospace';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillStyle = '#F2F8FF';
    ctx.shadowColor = 'rgba(255, 26, 53, 0.85)';
    ctx.shadowBlur = 14;
    ctx.fillText('MYANMAR · 00:00', c, 348);
    ctx.restore();

    this.drawGlacialStar(ctx, c, 396, 20, '#FF1A35');
  }

  public setResponsiveScale(isPortrait: boolean): void {
    this.baseScale = isPortrait ? 1.04 : 1.0;
  }

  public triggerFlash(strength = 0.85): void {
    this.flashValue = Math.min(1.75, Math.max(this.flashValue, strength));
    if (this.sheenTimer > 1.0) {
      this.sheenTimer = 0.0;
    }
  }

  public update(
    dt: number,
    camera: THREE.Camera,
    stage: CountdownStage,
    stageParams: StageVisualParams,
    beatDropProgress: number,
    bassLevel: number,
    reducedMotion: boolean
  ): void {
    const motionScale = reducedMotion ? 0.16 : 1.0;
    this.simTime += dt * motionScale;

    this.smoothBass = damp(
      this.smoothBass,
      reducedMotion ? bassLevel * 0.25 : bassLevel,
      14.0,
      dt
    );
    this.currentIntensity = damp(
      this.currentIntensity,
      stageParams.coronaIntensity + beatDropProgress * 0.22,
      3.5,
      dt
    );
    this.currentGlitch = damp(
      this.currentGlitch,
      reducedMotion ? 0.04 : stageParams.glitchIntensity,
      3.2,
      dt
    );
    this.currentSpinSpeed = damp(
      this.currentSpinSpeed,
      stageParams.frameSpinSpeed * (1 + beatDropProgress * 0.85),
      3.5,
      dt
    );
    this.flashValue = damp(this.flashValue, 0, 4.6, dt);

    const targetCel = stage === 'celebration' ? 1.0 : 0.0;
    this.celebrationMix = damp(this.celebrationMix, targetCel, 6.5, dt);

    const heartbeat = reducedMotion
      ? 0.02
      : Math.sin(this.simTime * stageParams.corePulseRate) *
        stageParams.corePulseStrength;

    this.sheenTimer += dt * (reducedMotion ? 0.35 : 1.0);
    const interval = Math.max(1.0, stageParams.sheenInterval);
    if (this.sheenTimer >= interval) {
      this.sheenTimer -= interval;
    }
    const sheenDuration = 0.88;
    const sheenPhase =
      this.sheenTimer < sheenDuration ? this.sheenTimer / sheenDuration : 1.2;

    this.tempQuat.copy(camera.quaternion);
    this.billboardGroup.quaternion.slerp(
      this.tempQuat,
      1 - Math.exp(-10 * dt)
    );

    const floatY = reducedMotion
      ? 0
      : Math.sin(this.simTime * 1.15) * 0.1 +
        Math.sin(this.simTime * 2.15) * 0.028;
    this.billboardGroup.position.y = floatY;

    if (!reducedMotion) {
      this.gyroEuler.set(
        Math.sin(this.simTime * 0.82) * 0.075,
        Math.cos(this.simTime * 0.64) * 0.095,
        Math.sin(this.simTime * 0.46) * 0.032
      );
      this.gyroQuat.setFromEuler(this.gyroEuler);
      this.emblemPivot.quaternion.copy(this.gyroQuat);
    } else {
      this.emblemPivot.quaternion.identity();
    }

    // Audio-reactive bass thump scale + glow pulse!
    const bassScale = this.smoothBass * 0.11;
    const scalePulse =
      this.baseScale *
      (1.0 + heartbeat * 0.22 + bassScale + this.flashValue * 0.07);
    this.emblemPivot.scale.setScalar(scalePulse);
    this.coronaMesh.scale.setScalar(
      this.baseScale *
        (1.0 + heartbeat * 0.4 + this.smoothBass * 0.22 + this.flashValue * 0.2)
    );

    this.coronaMat.uniforms.uTime.value = this.simTime;
    this.coronaMat.uniforms.uIntensity.value = this.currentIntensity;
    this.coronaMat.uniforms.uPulse.value = heartbeat;
    this.coronaMat.uniforms.uGlitch.value = this.currentGlitch;
    this.coronaMat.uniforms.uFlash.value = this.flashValue;
    this.coronaMat.uniforms.uBass.value = this.smoothBass;

    this.medallionMat.uniforms.uCelebrationMix.value = this.celebrationMix;
    this.medallionMat.uniforms.uTime.value = this.simTime;
    this.medallionMat.uniforms.uSheenPhase.value = sheenPhase;
    this.medallionMat.uniforms.uPulse.value = heartbeat;
    this.medallionMat.uniforms.uFlash.value = this.flashValue;
    this.medallionMat.uniforms.uGlitch.value = this.currentGlitch;
    this.medallionMat.uniforms.uBass.value = this.smoothBass;

    // 3 counter-rotating 3D geometric triangle energy frames
    const sp = dt * (this.currentSpinSpeed + this.smoothBass * 1.1) * motionScale;
    this.crimsonTriOuter.rotation.z += sp * 0.44;
    this.crimsonTriOuter.rotation.y += sp * 0.28;

    this.crimsonTriInner.rotation.z -= sp * 0.58;
    this.crimsonTriInner.rotation.x += sp * 0.22;

    this.cyanTri.rotation.z += sp * 0.36;
    this.cyanTri.rotation.y -= sp * 0.4;

    const frameScale =
      this.baseScale * (1.0 + this.smoothBass * 0.08 + this.flashValue * 0.09);
    this.framesGroup.scale.setScalar(frameScale);
    for (const mat of this.triMats) {
      mat.opacity = Math.min(
        1.0,
        0.58 +
          this.currentIntensity * 0.2 +
          this.smoothBass * 0.25 +
          this.flashValue * 0.35
      );
    }

    // 12 orbiting faceted 3D glacial ice-crystal shards accelerating smoothly with beatDropProgress!
    this.crystalMatCyan.uniforms.uBoost.value =
      1.08 +
      this.currentIntensity * 0.22 +
      this.smoothBass * 0.45 +
      this.flashValue * 0.5;
    this.crystalMatCrimson.uniforms.uBoost.value =
      1.1 +
      this.currentGlitch * 0.45 +
      this.smoothBass * 0.55 +
      this.flashValue * 0.65;

    const crystalAccel = 0.85 + this.currentSpinSpeed * 0.7 + this.smoothBass * 0.9;
    for (const c of this.orbitCrystals) {
      c.angle += dt * c.speed * crystalAccel * motionScale;
      const r = c.radius * this.baseScale * (1 + this.smoothBass * 0.06);
      c.mesh.position.set(
        Math.cos(c.angle) * r,
        c.yOffset + Math.sin(this.simTime * 1.6 + c.bobPhase) * 0.22,
        Math.sin(c.angle) * r
      );
      c.mesh.rotation.x += dt * c.spinSpeed.x * motionScale;
      c.mesh.rotation.y += dt * c.spinSpeed.y * motionScale;
      c.mesh.rotation.z += dt * c.spinSpeed.z * motionScale;
    }
  }

  public dispose(): void {
    this.isDisposed = true;
    this.coronaMesh.geometry.dispose();
    this.coronaMat.dispose();
    this.medallionMesh.geometry.dispose();
    this.medallionMat.dispose();
    this.preDropTex.dispose();
    this.postDropTex.dispose();
    this.crimsonTriOuter.geometry.dispose();
    this.crimsonTriInner.geometry.dispose();
    this.cyanTri.geometry.dispose();
    for (const m of this.triMats) m.dispose();
    this.crystalGeo.dispose();
    this.crystalMatCyan.dispose();
    this.crystalMatCrimson.dispose();
  }
}
