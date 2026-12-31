export type SquadOrbitTier = 'owner' | 'founder' | 'admin' | 'member';

export interface SquadOrbitMember {
  id: string;
  slug: string;
  shortLabel: string;
  displayName: string;
  tier: SquadOrbitTier;
  /** Relative path under public/ e.g. 'avatars/hobo.webp' — resolve via `${import.meta.env.BASE_URL}${m.avatarPath}` */
  avatarPath: string;
  orbitSeed: number;
}

function deterministicOrbitSeed(key: string): number {
  const canonical = key.trim().toLowerCase();
  let h = 2166136261 >>> 0;
  for (let i = 0; i < canonical.length; i++) {
    h ^= canonical.charCodeAt(i);
    h = Math.imul(h, 16777619) >>> 0;
  }
  h ^= h >>> 16;
  h = Math.imul(h, 0x85ebca6b) >>> 0;
  h ^= h >>> 13;
  h = Math.imul(h, 0xc2b2ae35) >>> 0;
  h ^= h >>> 16;
  return (h >>> 0) / 4294967296;
}

interface RawOrbitMember {
  slug: string;
  peerId: string;
  displayName: string;
  shortLabel: string;
  tier: SquadOrbitTier;
}

const RAW_SQUAD_ORBIT: RawOrbitMember[] = [
  { slug: 'jeremy_aung', peerId: '9182339530', displayName: '✨', shortLabel: 'Jeremy ✨', tier: 'owner' },
  { slug: 'fdr_k', peerId: '8974987745', displayName: '𝙆̷', shortLabel: 'Fdr K', tier: 'owner' },
  { slug: 'hobo', peerId: '7023924038', displayName: '𝙌𝙪𝙖𝙡𝙞𝙩𝙮 𝐇𝐎𝐁𝐎°', shortLabel: 'Quality HOBO', tier: 'founder' },
  { slug: 'zargyi', peerId: '5996883262', displayName: 'Zargyi', shortLabel: 'Zargyi', tier: 'founder' },
  { slug: 'inferno', peerId: '8291276389', displayName: 'Infern:o', shortLabel: 'Infern:o', tier: 'founder' },
  { slug: 'lord', peerId: '8711510971', displayName: 'международный лорд', shortLabel: 'Founder Lord', tier: 'founder' },
  { slug: 'shinkhant', peerId: '8712240713', displayName: 'ရှင်းခန့်', shortLabel: 'ရှင်းခန့်', tier: 'admin' },
  { slug: 'moki', peerId: '8616178546', displayName: 'Mᴏᴋɪ', shortLabel: 'Moki', tier: 'admin' },
  { slug: 'myabandora', peerId: '8765808712', displayName: 'Myabandora', shortLabel: 'Myabandora', tier: 'admin' },
  { slug: 'kii', peerId: '5777993421', displayName: '𝐊𝐢𝐢', shortLabel: 'Kii', tier: 'admin' },
  { slug: 'may_mudra', peerId: '9043971745', displayName: '𝙼𝙰𝚈 𝙼𝚄𝙳𝚁𝙰', shortLabel: 'May Mudra', tier: 'admin' },
  { slug: 'cat', peerId: '8810321789', displayName: 'Cat_', shortLabel: 'Cat_', tier: 'admin' },
  { slug: 'jue', peerId: '6984230569', displayName: 'Jue ကလုန်း', shortLabel: 'Jue ကလုန်း', tier: 'admin' },
  { slug: 'misai', peerId: '8972093111', displayName: '𝗠𝗜𝗦𝗔𝗜', shortLabel: 'MISAI', tier: 'admin' },
  { slug: 'alibaba', peerId: '8934016211', displayName: 'Алибаба Мамут', shortLabel: 'Алибаба', tier: 'admin' },
  { slug: 'premium', peerId: '7078555128', displayName: 'Premium', shortLabel: 'Premium', tier: 'admin' },
  { slug: 'saung_lay', peerId: '8768879515', displayName: '𝐒𝐀𝐔𝐍𝐆 𝐋𝐀𝐘', shortLabel: 'Saung Lay', tier: 'member' },
  { slug: 'jake', peerId: '8770075322', displayName: 'jake', shortLabel: 'jake', tier: 'member' },
  { slug: 'lokai', peerId: '7120339271', displayName: 'ЛОКАЙ', shortLabel: 'LOKAI', tier: 'member' },
  { slug: 'dearr', peerId: '8354272779', displayName: 'Dearr', shortLabel: 'Dearr', tier: 'member' },
  { slug: 'sai', peerId: '9199136434', displayName: 'Sai ကလုန်း', shortLabel: 'Sai ကလုန်း', tier: 'member' },
  { slug: 'bane_sanji', peerId: '8625195772', displayName: '𝘽𝙖𝙣𝙚 𝙎𝙢𝙤𝙠𝙚 𝙎𝙖𝙣𝙅𝙞', shortLabel: 'Bane SanJi', tier: 'member' },
  { slug: 'kenzou', peerId: '8255965035', displayName: '𝙆𝙚𝙣𝙯𝙤𝙪', shortLabel: 'Kenzou', tier: 'member' },
];

/**
 * All 23 Super FROZEN TEAM operatives (including host Jeremy) floating in the Myanmar New Year 2027 3D Cryo-Orbit.
 */
export const SQUAD_ORBIT_MEMBERS: SquadOrbitMember[] = RAW_SQUAD_ORBIT.map((m) => ({
  id: m.slug,
  slug: m.slug,
  shortLabel: m.shortLabel,
  displayName: m.displayName,
  tier: m.tier,
  avatarPath: `avatars/${m.slug}.webp`,
  orbitSeed: deterministicOrbitSeed(`${m.peerId}:${m.slug}`),
}));
