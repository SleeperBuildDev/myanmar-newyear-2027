import * as THREE from 'three';
import type { SquadOrbitMember, SquadOrbitTier } from '../data/squadOrbit';
import { NY_PALETTE } from './types';

interface TierRingStyle {
  primaryHex: number;
  secondaryHex: number;
  cssRingA: string;
  cssRingB: string;
  cssBgA: string;
  cssBgB: string;
  hasDualHalo: boolean;
  hasCrownBadge: boolean;
}

export const SQUAD_TIER_STYLES: Record<SquadOrbitTier, TierRingStyle> = {
  owner: {
    primaryHex: NY_PALETTE.breachCrimson,
    secondaryHex: NY_PALETTE.cryoCyan,
    cssRingA: '#FF1A35',
    cssRingB: '#22ECFF',
    cssBgA: '#330816',
    cssBgB: '#071829',
    hasDualHalo: true,
    hasCrownBadge: true,
  },
  founder: {
    primaryHex: NY_PALETTE.breachCrimson,
    secondaryHex: NY_PALETTE.iceBlue,
    cssRingA: '#FF1A35',
    cssRingB: '#00C8FF',
    cssBgA: '#2C0714',
    cssBgB: '#07192B',
    hasDualHalo: true,
    hasCrownBadge: true,
  },
  admin: {
    primaryHex: NY_PALETTE.cryoCyan,
    secondaryHex: NY_PALETTE.iceBlue,
    cssRingA: '#22ECFF',
    cssRingB: '#00C8FF',
    cssBgA: '#072436',
    cssBgB: '#050C1C',
    hasDualHalo: false,
    hasCrownBadge: false,
  },
  member: {
    primaryHex: NY_PALETTE.frostSilver,
    secondaryHex: NY_PALETTE.glacialWhite,
    cssRingA: '#8AE6FF',
    cssRingB: '#F2F8FF',
    cssBgA: '#0C1F33',
    cssBgB: '#060A16',
    hasDualHalo: false,
    hasCrownBadge: false,
  },
};

interface AvatarRecord {
  member: SquadOrbitMember;
  canvas: HTMLCanvasElement;
  texture: THREE.CanvasTexture;
  loadedImage: HTMLImageElement | null;
}

function extractMonogram(shortLabel: string, slug: string): string {
  const clean = shortLabel.trim();
  if (clean.length > 0) {
    const words = clean.split(/\s+/).filter(Boolean);
    if (words.length >= 2) {
      return `${Array.from(words[0])[0] ?? ''}${Array.from(words[1])[0] ?? ''}`.toUpperCase();
    }
    const chars = Array.from(clean);
    return chars.length >= 2
      ? `${chars[0]}${chars[1]}`.toUpperCase()
      : chars[0].toUpperCase();
  }
  return slug.slice(0, 2).toUpperCase();
}

/**
 * Loads all 22 real Telegram circular profile-picture WebPs into crisp 256x256
 * Cryo-Breach 3D glass-bezel fighter ball medallions with instant monogram placeholders.
 */
export class SquadAvatarAssets3D {
  public readonly cyanHaloTex: THREE.CanvasTexture;
  public readonly crimsonHaloTex: THREE.CanvasTexture;

  private readonly records = new Map<string, AvatarRecord>();
  private isDisposed = false;

  constructor() {
    this.cyanHaloTex = this.createRadialGlowTexture([
      [0.0, 'rgba(242, 248, 255, 1.0)'],
      [0.2, 'rgba(34, 236, 255, 0.92)'],
      [0.48, 'rgba(0, 200, 255, 0.40)'],
      [1.0, 'rgba(0, 120, 255, 0.0)'],
    ]);
    this.crimsonHaloTex = this.createRadialGlowTexture([
      [0.0, 'rgba(255, 242, 245, 1.0)'],
      [0.2, 'rgba(255, 26, 53, 0.92)'],
      [0.48, 'rgba(224, 10, 36, 0.42)'],
      [0.76, 'rgba(34, 236, 255, 0.14)'],
      [1.0, 'rgba(224, 10, 36, 0.0)'],
    ]);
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

  public getAvatarTexture(member: SquadOrbitMember): THREE.CanvasTexture {
    const existing = this.records.get(member.id);
    if (existing) return existing.texture;

    const canvas = document.createElement('canvas');
    canvas.width = 256;
    canvas.height = 256;

    const texture = new THREE.CanvasTexture(canvas);
    texture.colorSpace = THREE.SRGBColorSpace;
    texture.minFilter = THREE.LinearMipmapLinearFilter;
    texture.magFilter = THREE.LinearFilter;
    texture.generateMipmaps = true;

    const record: AvatarRecord = {
      member,
      canvas,
      texture,
      loadedImage: null,
    };
    this.records.set(member.id, record);

    // Paint instant stylized monogram placeholder (ZERO black/blank balls!)
    this.paintAvatarMedallion(record);

    // Load actual 256x256 circular Telegram WebP avatar seamlessly
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.decoding = 'async';
    const baseUrl = import.meta.env.BASE_URL ?? '/';
    const normalizedPath = member.avatarPath.replace(/^\/+/, '');
    img.onload = () => {
      if (this.isDisposed) return;
      record.loadedImage = img;
      this.paintAvatarMedallion(record);
    };
    img.src = `${baseUrl}${normalizedPath}`;

    return texture;
  }

  private paintAvatarMedallion(record: AvatarRecord): void {
    const { canvas, member, loadedImage, texture } = record;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const size = canvas.width;
    const c = size / 2;
    const r = size * 0.415;
    const style = SQUAD_TIER_STYLES[member.tier];

    ctx.clearRect(0, 0, size, size);

    // 1. Soft outer Cryo/Crimson rim bloom
    const outerBloom = ctx.createRadialGradient(c, c, r * 0.78, c, c, c);
    if (style.hasDualHalo) {
      outerBloom.addColorStop(0, 'rgba(255, 26, 53, 0.62)');
      outerBloom.addColorStop(0.62, 'rgba(34, 236, 255, 0.26)');
      outerBloom.addColorStop(1, 'rgba(34, 236, 255, 0)');
    } else {
      outerBloom.addColorStop(0, 'rgba(34, 236, 255, 0.44)');
      outerBloom.addColorStop(1, 'rgba(0, 200, 255, 0)');
    }
    ctx.fillStyle = outerBloom;
    ctx.fillRect(0, 0, size, size);

    // 2. Clipped Circular Medallion Interior (REAL Telegram photo or instant monogram)
    ctx.save();
    ctx.beginPath();
    ctx.arc(c, c, r, 0, Math.PI * 2);
    ctx.clip();

    if (loadedImage && loadedImage.naturalWidth > 0) {
      const drawSize = r * 2.02;
      ctx.drawImage(
        loadedImage,
        c - drawSize / 2,
        c - drawSize / 2,
        drawSize,
        drawSize
      );

      // Subtle inner spherical rim shading for true 3D glass-orb depth
      const shade = ctx.createRadialGradient(
        c - r * 0.22,
        c - r * 0.24,
        r * 0.56,
        c,
        c,
        r * 1.04
      );
      shade.addColorStop(0, 'rgba(242, 248, 255, 0.0)');
      shade.addColorStop(0.76, 'rgba(4, 6, 13, 0.08)');
      shade.addColorStop(1, 'rgba(4, 6, 13, 0.52)');
      ctx.fillStyle = shade;
      ctx.fillRect(c - r, c - r, r * 2, r * 2);
    } else {
      const bg = ctx.createRadialGradient(
        c - r * 0.3,
        c - r * 0.3,
        r * 0.1,
        c,
        c,
        r * 1.1
      );
      bg.addColorStop(0, style.cssBgA);
      bg.addColorStop(1, style.cssBgB);
      ctx.fillStyle = bg;
      ctx.fillRect(c - r, c - r, r * 2, r * 2);

      const monogram = extractMonogram(member.shortLabel, member.slug);
      ctx.font =
        '700 66px "Chakra Petch", "Pyidaungsu", "Space Grotesk", sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillStyle = '#F2F8FF';
      ctx.fillText(monogram, c, c + 4);
    }

    // Glacial upper-left glass specular crescent
    ctx.beginPath();
    ctx.ellipse(
      c - r * 0.24,
      c - r * 0.46,
      r * 0.44,
      r * 0.18,
      -0.4,
      0,
      Math.PI * 2
    );
    const spec = ctx.createLinearGradient(c - r, c - r, c, c);
    spec.addColorStop(0, 'rgba(242, 248, 255, 0.42)');
    spec.addColorStop(1, 'rgba(242, 248, 255, 0.0)');
    ctx.fillStyle = spec;
    ctx.fill();
    ctx.restore();

    // 3. Tier-Colored Prismatic Metallic Outer Bezel
    const rim = ctx.createLinearGradient(c - r, c - r, c + r, c + r);
    rim.addColorStop(0, '#F2F8FF');
    rim.addColorStop(0.3, style.cssRingA);
    rim.addColorStop(0.75, style.cssRingB);
    rim.addColorStop(1, '#F2F8FF');

    ctx.beginPath();
    ctx.arc(c, c, r, 0, Math.PI * 2);
    ctx.strokeStyle = rim;
    ctx.lineWidth = style.hasDualHalo ? 9.5 : member.tier === 'admin' ? 7.8 : 6.4;
    ctx.stroke();

    if (style.hasDualHalo) {
      ctx.beginPath();
      ctx.arc(c, c, r + 9, 0, Math.PI * 2);
      ctx.strokeStyle = 'rgba(34, 236, 255, 0.58)';
      ctx.lineWidth = 2.6;
      ctx.stroke();
    }

    if (style.hasCrownBadge) {
      this.drawCryoCrown(ctx, c, c - r - 4, 16, '#FF1A35');
    }

    texture.needsUpdate = true;
  }

  private drawCryoCrown(
    ctx: CanvasRenderingContext2D,
    cx: number,
    cy: number,
    r: number,
    accent: string
  ): void {
    ctx.save();
    ctx.translate(cx, cy);
    ctx.fillStyle = '#F2F8FF';
    ctx.strokeStyle = accent;
    ctx.lineWidth = 2.2;
    ctx.beginPath();
    ctx.moveTo(-r * 0.88, r * 0.44);
    ctx.lineTo(-r * 1.0, -r * 0.38);
    ctx.lineTo(-r * 0.4, r * 0.08);
    ctx.lineTo(0, -r * 0.72);
    ctx.lineTo(r * 0.4, r * 0.08);
    ctx.lineTo(r * 1.0, -r * 0.38);
    ctx.lineTo(r * 0.88, r * 0.44);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    ctx.beginPath();
    ctx.arc(0, r * 0.1, r * 0.18, 0, Math.PI * 2);
    ctx.fillStyle = '#22ECFF';
    ctx.fill();
    ctx.restore();
  }

  public dispose(): void {
    this.isDisposed = true;
    this.cyanHaloTex.dispose();
    this.crimsonHaloTex.dispose();
    for (const rec of this.records.values()) {
      rec.texture.dispose();
    }
    this.records.clear();
  }
}
