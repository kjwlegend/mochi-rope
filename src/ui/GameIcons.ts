import { MasteryRank, MedalTier } from '../game/RaceStorage';

/**
 * Museum-grade multi-layered heraldic SVG emblem & vector iconography system for MOCHI ROPE.
 * Every medal medallion, S/A/B/C rank crest, faceted star crystal, and HUD ornament is
 * handcrafted multi-layer vector art with guilloché shading, laurel wreaths, specular facets,
 * and metallic depth — zero OS emojis anywhere.
 */

let uidCounter = 0;
function nextUid(prefix: string): string {
  uidCounter++;
  return `${prefix}_${uidCounter}`;
}

/**
 * Bespoke faceted golden Star Crystal SVG (lit glowing crystal vs recessed carved socket).
 */
export function renderStarSvg(lit: boolean, size = 18): string {
  const id = nextUid('star');
  if (!lit) {
    return `<svg class="svg-star star-socket" width="${size}" height="${size}" viewBox="0 0 28 28" fill="none" aria-hidden="true">
      <path d="M14 2.4L17.4 9.5L25.2 10.5L19.5 15.9L21 23.6L14 19.9L7 23.6L8.5 15.9L2.8 10.5L10.6 9.5L14 2.4Z"
        fill="rgba(10, 18, 32, 0.62)" stroke="rgba(195, 222, 250, 0.30)" stroke-width="1.35" stroke-linejoin="round"/>
      <path d="M14 6.5L16 10.7L20.8 11.3L17.3 14.6L18.2 19.2L14 17L9.8 19.2L10.7 14.6L7.2 11.3L12 10.7L14 6.5Z"
        fill="rgba(255, 255, 255, 0.04)"/>
    </svg>`;
  }

  return `<svg class="svg-star star-lit" width="${size}" height="${size}" viewBox="0 0 28 28" fill="none" aria-hidden="true">
    <defs>
      <linearGradient id="${id}_g" x1="3" y1="2" x2="25" y2="25" gradientUnits="userSpaceOnUse">
        <stop offset="0%" stop-color="#FFFDF2"/>
        <stop offset="26%" stop-color="#FFE873"/>
        <stop offset="68%" stop-color="#F59E0B"/>
        <stop offset="100%" stop-color="#9A3412"/>
      </linearGradient>
      <linearGradient id="${id}_hi" x1="14" y1="2" x2="14" y2="15" gradientUnits="userSpaceOnUse">
        <stop offset="0%" stop-color="#FFFFFF" stop-opacity="0.96"/>
        <stop offset="100%" stop-color="#FFE066" stop-opacity="0.08"/>
      </linearGradient>
    </defs>
    <path d="M14 2L17.6 9.3L25.6 10.3L19.7 15.9L21.2 24L14 20.1L6.8 24L8.3 15.9L2.4 10.3L10.4 9.3L14 2Z"
      fill="url(#${id}_g)" stroke="#FFF8CC" stroke-width="1.2" stroke-linejoin="round"/>
    <path d="M14 3.2L16.9 9.5L14 14.3L11.1 9.5L14 3.2Z" fill="url(#${id}_hi)"/>
    <path d="M14 14.3L24.2 10.8L19.2 15.6L14 14.3Z" fill="rgba(255, 248, 200, 0.5)"/>
    <path d="M14 14.3L20.5 23L14 19.6V14.3Z" fill="rgba(120, 42, 0, 0.36)"/>
    <path d="M14 14.3L7.5 23L8.8 15.6L14 14.3Z" fill="rgba(120, 42, 0, 0.22)"/>
    <circle cx="14" cy="13.7" r="2.2" fill="#FFFDF5" opacity="0.94"/>
  </svg>`;
}

export function renderStarRowSvg(collected: number, total = 3, size = 18): string {
  const items: string[] = [];
  for (let i = 0; i < total; i++) {
    items.push(renderStarSvg(i < collected, size));
  }
  return items.join('');
}

/**
 * Jewel-Grade Heraldic Medal Medallion SVG (Gold / Silver / Bronze / Unearned):
 * - Satin swallowtail ribbon with metallic gold trim stripes
 * - Sculpted multi-leaf curved laurel wreath cradling the coin
 * - Beveled double-rim metallic medallion with inner guilloché sunburst
 * - Embossed faceted ninja-star crest + diagonal specular gem glint
 */
export function renderMedalSvg(tier: MedalTier, size = 34): string {
  const id = nextUid('medal');
  const palettes: Record<
    MedalTier,
    {
      ribbonA: string;
      ribbonB: string;
      ribbonTrim: string;
      rimTop: string;
      rimBot: string;
      faceTop: string;
      faceMid: string;
      faceBot: string;
      stroke: string;
      crest: string;
      laurel: string;
      glow: string;
    }
  > = {
    gold: {
      ribbonA: '#e11d48',
      ribbonB: '#7f1d1d',
      ribbonTrim: '#fde047',
      rimTop: '#fffbe0',
      rimBot: '#92400e',
      faceTop: '#fef08a',
      faceMid: '#f59e0b',
      faceBot: '#854d0e',
      stroke: '#fffbeb',
      crest: '#fffef5',
      laurel: '#fde047',
      glow: 'rgba(255, 214, 72, 0.68)',
    },
    silver: {
      ribbonA: '#2563eb',
      ribbonB: '#172554',
      ribbonTrim: '#e0f2fe',
      rimTop: '#ffffff',
      rimBot: '#475569',
      faceTop: '#f8fafc',
      faceMid: '#cbd5e1',
      faceBot: '#334155',
      stroke: '#ffffff',
      crest: '#ffffff',
      laurel: '#e2e8f0',
      glow: 'rgba(186, 224, 255, 0.52)',
    },
    bronze: {
      ribbonA: '#0f766e',
      ribbonB: '#042f2e',
      ribbonTrim: '#fed7aa',
      rimTop: '#ffedd5',
      rimBot: '#6c2b12',
      faceTop: '#fdba74',
      faceMid: '#d97742',
      faceBot: '#5c220c',
      stroke: '#ffedd5',
      crest: '#fff7ed',
      laurel: '#fdba74',
      glow: 'rgba(234, 138, 78, 0.50)',
    },
    none: {
      ribbonA: '#334155',
      ribbonB: '#0f172a',
      ribbonTrim: 'rgba(148, 163, 184, 0.35)',
      rimTop: '#64748b',
      rimBot: '#1e293b',
      faceTop: '#334155',
      faceMid: '#1e293b',
      faceBot: '#0f172a',
      stroke: 'rgba(148, 163, 184, 0.38)',
      crest: 'rgba(203, 213, 225, 0.42)',
      laurel: 'rgba(148, 163, 184, 0.3)',
      glow: 'rgba(100, 116, 139, 0.16)',
    },
  };

  const p = palettes[tier];
  const isHollow = tier === 'none';

  return `<svg class="svg-medal medal-tier-${tier}" width="${size}" height="${size}" viewBox="0 0 56 56" fill="none" style="filter: drop-shadow(0 3px 9px ${p.glow})" aria-hidden="true">
    <defs>
      <linearGradient id="${id}_rib" x1="28" y1="32" x2="28" y2="54" gradientUnits="userSpaceOnUse">
        <stop offset="0%" stop-color="${p.ribbonA}"/>
        <stop offset="100%" stop-color="${p.ribbonB}"/>
      </linearGradient>
      <linearGradient id="${id}_rim" x1="11" y1="6" x2="45" y2="41" gradientUnits="userSpaceOnUse">
        <stop offset="0%" stop-color="${p.rimTop}"/>
        <stop offset="48%" stop-color="${p.faceMid}"/>
        <stop offset="100%" stop-color="${p.rimBot}"/>
      </linearGradient>
      <radialGradient id="${id}_face" cx="35%" cy="28%" r="74%">
        <stop offset="0%" stop-color="${p.faceTop}"/>
        <stop offset="50%" stop-color="${p.faceMid}"/>
        <stop offset="100%" stop-color="${p.faceBot}"/>
      </radialGradient>
      <linearGradient id="${id}_glint" x1="14" y1="8" x2="42" y2="38" gradientUnits="userSpaceOnUse">
        <stop offset="0%" stop-color="#ffffff" stop-opacity="0.78"/>
        <stop offset="38%" stop-color="#ffffff" stop-opacity="0.06"/>
        <stop offset="100%" stop-color="#000000" stop-opacity="0.28"/>
      </linearGradient>
    </defs>

    <!-- Satin swallowtail ribbons with gold trim -->
    <path d="M18 34L13 53L21.5 48.5L27 53V35H18Z" fill="url(#${id}_rib)" opacity="${isHollow ? 0.5 : 0.98}"/>
    <path d="M38 34L43 53L34.5 48.5L29 53V35H38Z" fill="url(#${id}_rib)" opacity="${isHollow ? 0.5 : 0.98}"/>
    <path d="M20.5 35.5L16.8 50.2M35.5 35.5L39.2 50.2" stroke="${p.ribbonTrim}" stroke-width="1.2" opacity="${isHollow ? 0.35 : 0.85}"/>

    <!-- Sculpted curved multi-leaf laurel wreaths (all earned medals!) -->
    ${
      !isHollow
        ? `<g opacity="0.9">
            <path d="M9.5 31C6.5 22.5 9.2 13.5 16.5 8.5" stroke="${p.laurel}" stroke-width="1.7" stroke-linecap="round"/>
            <path d="M46.5 31C49.5 22.5 46.8 13.5 39.5 8.5" stroke="${p.laurel}" stroke-width="1.7" stroke-linecap="round"/>
            <ellipse cx="7.5" cy="24" rx="3.4" ry="1.6" transform="rotate(-24 7.5 24)" fill="${p.laurel}"/>
            <ellipse cx="8.6" cy="17.5" rx="3.3" ry="1.5" transform="rotate(-4 8.6 17.5)" fill="${p.laurel}"/>
            <ellipse cx="12.2" cy="11.8" rx="3.1" ry="1.4" transform="rotate(22 12.2 11.8)" fill="${p.laurel}"/>
            <ellipse cx="48.5" cy="24" rx="3.4" ry="1.6" transform="rotate(24 48.5 24)" fill="${p.laurel}"/>
            <ellipse cx="47.4" cy="17.5" rx="3.3" ry="1.5" transform="rotate(4 47.4 17.5)" fill="${p.laurel}"/>
            <ellipse cx="43.8" cy="11.8" rx="3.1" ry="1.4" transform="rotate(-22 43.8 11.8)" fill="${p.laurel}"/>
          </g>`
        : ''
    }

    <!-- Top crown clasp jewel -->
    <path d="M23 7.5L28 3.5L33 7.5L30.5 11H25.5L23 7.5Z" fill="url(#${id}_rim)" stroke="${p.stroke}" stroke-width="0.9" opacity="${isHollow ? 0.45 : 1}"/>

    <!-- Outer sculpted metallic bezel -->
    <circle cx="28" cy="24" r="16.8" fill="url(#${id}_rim)" stroke="${p.stroke}" stroke-width="1.25"/>
    <!-- Inner recessed coin face -->
    <circle cx="28" cy="24" r="13.4" fill="url(#${id}_face)" stroke="rgba(0,0,0,0.38)" stroke-width="1.1"/>
    <!-- Engraved guilloché bead ring -->
    <circle cx="28" cy="24" r="11.4" stroke="rgba(255,255,255,0.42)" stroke-width="0.8" stroke-dasharray="1.8 1.8"/>

    <!-- Subtle inner sunburst facets -->
    ${
      !isHollow
        ? `<path d="M28 12.6V35.4M16.6 24H39.4M20 16L36 32M36 16L20 32" stroke="rgba(255,255,255,0.16)" stroke-width="0.9"/>`
        : ''
    }

    <!-- Embossed faceted central ninja star crest -->
    <path d="M28 14.5L30.6 20.1L36.8 20.9L32.1 25.1L33.4 31.3L28 28.2L22.6 31.3L23.9 25.1L19.2 20.9L25.4 20.1L28 14.5Z"
      fill="${p.crest}" opacity="${isHollow ? 0.36 : 0.96}" stroke="rgba(0,0,0,0.26)" stroke-width="0.8" stroke-linejoin="round"/>
    <circle cx="28" cy="23.8" r="2.1" fill="${p.faceTop}" opacity="${isHollow ? 0.25 : 0.95}"/>

    <!-- Specular diagonal gem sheen -->
    <circle cx="28" cy="24" r="13.4" fill="url(#${id}_glint)"/>
    ${
      tier === 'gold'
        ? `<path d="M36 13L37.2 9.5L38.4 13L41.8 14.2L38.4 15.4L37.2 18.8L36 15.4L32.6 14.2L36 13Z" fill="#FFFFFF" opacity="0.95"/>`
        : ''
    }
  </svg>`;
}

/**
 * Museum-Grade Heraldic Mastery Rank Crest SVG (S / A / B / C):
 * Multi-layered feathered wings, imperial crown, faceted inner filigree,
 * glowing gem inlays, and sculpted beveled serif typography!
 */
export function renderRankCrestSvg(rank: MasteryRank, size = 72): string {
  const id = nextUid('rank');

  if (rank === 'S') {
    return `<svg class="svg-rank-crest rank-crest-S" width="${size}" height="${size}" viewBox="0 0 100 100" fill="none" aria-hidden="true">
      <defs>
        <linearGradient id="${id}_gold" x1="12" y1="6" x2="88" y2="92" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stop-color="#FFFEE8"/>
          <stop offset="28%" stop-color="#FFE46B"/>
          <stop offset="62%" stop-color="#F59E0B"/>
          <stop offset="100%" stop-color="#9A3412"/>
        </linearGradient>
        <radialGradient id="${id}_core" cx="42%" cy="30%" r="72%">
          <stop offset="0%" stop-color="#FF5F6D"/>
          <stop offset="46%" stop-color="#B91C1C"/>
          <stop offset="100%" stop-color="#30050E"/>
        </radialGradient>
        <linearGradient id="${id}_letter" x1="50" y1="24" x2="50" y2="74" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stop-color="#FFFFFF"/>
          <stop offset="45%" stop-color="#FFF2A6"/>
          <stop offset="100%" stop-color="#F59E0B"/>
        </linearGradient>
      </defs>
      <!-- Double-tiered imperial feathered wing blades -->
      <path d="M22 36L3 22L15 41L4 47L19 52L10 62L25 60" fill="url(#${id}_gold)" stroke="#FFFCE0" stroke-width="0.8" stroke-linejoin="round"/>
      <path d="M78 36L97 22L85 41L96 47L81 52L90 62L75 60" fill="url(#${id}_gold)" stroke="#FFFCE0" stroke-width="0.8" stroke-linejoin="round"/>
      <!-- 3-point Imperial Crown Finial + Ruby Jewel -->
      <path d="M36 16L40 7L46 13L50 4L54 13L60 7L64 16H36Z" fill="url(#${id}_gold)" stroke="#FFFBEB" stroke-width="1" stroke-linejoin="round"/>
      <circle cx="50" cy="12" r="2.2" fill="#FF4D6D" stroke="#FFFBEB" stroke-width="0.7"/>
      <!-- Outer Sculpted Imperial Crest Shield -->
      <path d="M50 15L79 25V54C79 71 65.5 83.5 50 92C34.5 83.5 21 71 21 54V25L50 15Z"
        fill="url(#${id}_gold)" stroke="#FFFCE0" stroke-width="1.6" stroke-linejoin="round"/>
      <!-- Inner Royal Crimson Plate with Gold Filigree -->
      <path d="M50 21.5L72.5 29.5V53.5C72.5 67 61.5 77.5 50 84.5C38.5 77.5 27.5 67 27.5 53.5V29.5L50 21.5Z"
        fill="url(#${id}_core)" stroke="rgba(255, 236, 148, 0.8)" stroke-width="1.3"/>
      <path d="M33 34L50 28L67 34M34 65L50 76L66 65" stroke="rgba(255, 240, 175, 0.45)" stroke-width="1.1" fill="none"/>
      <!-- Bold Embossed S Glyph -->
      <text x="50" y="65.5" text-anchor="middle" fill="rgba(32, 3, 8, 0.62)" font-size="45" font-weight="900" font-style="italic" font-family="Georgia, 'Times New Roman', serif" transform="translate(1.8, 2.8)">S</text>
      <text x="50" y="65.5" text-anchor="middle" fill="url(#${id}_letter)" stroke="#FFFDF0" stroke-width="0.65" font-size="45" font-weight="900" font-style="italic" font-family="Georgia, 'Times New Roman', serif">S</text>
      <!-- Specular Star Sparkle -->
      <path d="M70 25L71.8 20L73.6 25L78.5 26.8L73.6 28.6L71.8 33.5L70 28.6L65 26.8L70 25Z" fill="#FFFFFF" opacity="0.96"/>
    </svg>`;
  }

  if (rank === 'A') {
    return `<svg class="svg-rank-crest rank-crest-A" width="${size}" height="${size}" viewBox="0 0 100 100" fill="none" aria-hidden="true">
      <defs>
        <linearGradient id="${id}_rim" x1="16" y1="8" x2="84" y2="90" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stop-color="#E6FDFF"/>
          <stop offset="44%" stop-color="#38BDF8"/>
          <stop offset="100%" stop-color="#047857"/>
        </linearGradient>
        <radialGradient id="${id}_core" cx="40%" cy="30%" r="72%">
          <stop offset="0%" stop-color="#0EA5E9"/>
          <stop offset="52%" stop-color="#0F4C5C"/>
          <stop offset="100%" stop-color="#051C26"/>
        </radialGradient>
        <linearGradient id="${id}_let" x1="50" y1="24" x2="50" y2="74" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stop-color="#FFFFFF"/>
          <stop offset="100%" stop-color="#99F6E4"/>
        </linearGradient>
      </defs>
      <!-- Sweeping crystal wing blades -->
      <path d="M20 38L6 48L20 60L13 50L20 38Z" fill="url(#${id}_rim)" opacity="0.92"/>
      <path d="M80 38L94 48L80 60L87 50L80 38Z" fill="url(#${id}_rim)" opacity="0.92"/>
      <path d="M44 12L50 4L56 12L50 17L44 12Z" fill="#E0FCFF"/>
      <!-- Sculpted hexagonal crystal shield -->
      <path d="M50 12L80 30V65L50 89L20 65V30L50 12Z" fill="url(#${id}_rim)" stroke="#ECFEFF" stroke-width="1.5" stroke-linejoin="round"/>
      <path d="M50 19L73 33.5V62L50 81.5L27 62V33.5L50 19Z" fill="url(#${id}_core)" stroke="rgba(165, 243, 252, 0.65)" stroke-width="1.2"/>
      <path d="M33 37L50 27L67 37" stroke="rgba(186, 252, 255, 0.42)" stroke-width="1.1"/>
      <text x="50" y="65" text-anchor="middle" fill="rgba(4, 18, 28, 0.55)" font-size="43" font-weight="900" font-style="italic" font-family="Georgia, 'Times New Roman', serif" transform="translate(1.6, 2.5)">A</text>
      <text x="50" y="65" text-anchor="middle" fill="url(#${id}_let)" font-size="43" font-weight="900" font-style="italic" font-family="Georgia, 'Times New Roman', serif">A</text>
    </svg>`;
  }

  if (rank === 'B') {
    return `<svg class="svg-rank-crest rank-crest-B" width="${size}" height="${size}" viewBox="0 0 100 100" fill="none" aria-hidden="true">
      <defs>
        <linearGradient id="${id}_rim" x1="18" y1="12" x2="82" y2="88" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stop-color="#EFF6FF"/>
          <stop offset="48%" stop-color="#60A5FA"/>
          <stop offset="100%" stop-color="#312E81"/>
        </linearGradient>
        <radialGradient id="${id}_core" cx="42%" cy="30%" r="72%">
          <stop offset="0%" stop-color="#3B82F6"/>
          <stop offset="58%" stop-color="#1E3A8A"/>
          <stop offset="100%" stop-color="#0F172A"/>
        </radialGradient>
      </defs>
      <path d="M22 45L11 50L22 57M78 45L89 50L78 57" stroke="url(#${id}_rim)" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"/>
      <path d="M50 14L78 27V58C78 72.5 64.5 83 50 90C35.5 83 22 72.5 22 58V27L50 14Z"
        fill="url(#${id}_rim)" stroke="#EFF6FF" stroke-width="1.4" stroke-linejoin="round"/>
      <path d="M50 20.5L71.5 30.5V56.5C71.5 68 60.5 76.5 50 82.5C39.5 76.5 28.5 68 28.5 56.5V30.5L50 20.5Z"
        fill="url(#${id}_core)" stroke="rgba(191, 219, 254, 0.55)" stroke-width="1.1"/>
      <text x="50" y="65" text-anchor="middle" fill="rgba(10, 18, 42, 0.5)" font-size="41" font-weight="900" font-style="italic" font-family="Georgia, 'Times New Roman', serif" transform="translate(1.5, 2.2)">B</text>
      <text x="50" y="65" text-anchor="middle" fill="#EFF6FF" font-size="41" font-weight="900" font-style="italic" font-family="Georgia, 'Times New Roman', serif">B</text>
    </svg>`;
  }

  // C rank: Forged pewter heraldic crest
  return `<svg class="svg-rank-crest rank-crest-C" width="${size}" height="${size}" viewBox="0 0 100 100" fill="none" aria-hidden="true">
    <defs>
      <linearGradient id="${id}_rim" x1="18" y1="14" x2="82" y2="86" gradientUnits="userSpaceOnUse">
        <stop offset="0%" stop-color="#F1F5F9"/>
        <stop offset="52%" stop-color="#94A3B8"/>
        <stop offset="100%" stop-color="#334155"/>
      </linearGradient>
      <linearGradient id="${id}_core" x1="50" y1="20" x2="50" y2="82" gradientUnits="userSpaceOnUse">
        <stop offset="0%" stop-color="#475569"/>
        <stop offset="100%" stop-color="#1E293B"/>
      </linearGradient>
    </defs>
    <path d="M50 16L76 28V57C76 70 63.5 80 50 87C36.5 80 24 70 24 57V28L50 16Z"
      fill="url(#${id}_rim)" stroke="rgba(226, 232, 240, 0.72)" stroke-width="1.35" stroke-linejoin="round"/>
    <path d="M50 22.5L69.5 32V56C69.5 66 59.5 74 50 79.5C40.5 74 30.5 66 30.5 56V32L50 22.5Z"
      fill="url(#${id}_core)" stroke="rgba(203, 213, 225, 0.3)" stroke-width="1"/>
    <text x="50" y="64" text-anchor="middle" fill="#E2E8F0" font-size="39" font-weight="900" font-style="italic" font-family="Georgia, 'Times New Roman', serif">C</text>
  </svg>`;
}

/**
 * Crisp inline vector icon library (replaces every OS emoji in the UI!).
 */
export type UiIconName =
  | 'grenade'
  | 'ghost'
  | 'soundOn'
  | 'soundOff'
  | 'music'
  | 'disc'
  | 'volume'
  | 'tuning'
  | 'debug'
  | 'play'
  | 'retry'
  | 'map'
  | 'upload'
  | 'spark'
  | 'droplet'
  | 'arrowRight'
  | 'close'
  | 'trophy'
  | 'crown'
  | 'swords'
  | 'user'
  | 'users'
  | 'copy'
  | 'globe'
  | 'gamepad'
  | 'eye'
  | 'expand'
  | 'pause'
  | 'check'
  | 'lock'
  | 'logout'
  | 'flag'
  | 'shield'
  | 'sliders'
  | 'chevronDown'
  | 'chevronUp'
  | 'shuffle';

export function renderUiIcon(name: UiIconName, size = 16): string {
  const s = size;
  switch (name) {
    case 'grenade':
      return `<svg class="ui-ico" width="${s}" height="${s}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="11" cy="14" r="7"/><path d="M11 7V4h3"/><path d="M16.5 4.5l2-1.5M18 7.5l2.5-.5M15 2.5l.5-1.5"/></svg>`;
    case 'ghost':
      return `<svg class="ui-ico" width="${s}" height="${s}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><path d="M5 20V11a7 7 0 0 1 14 0v9l-2.5-2-2.5 2-2-2-2 2-2.5-2L5 20z"/><circle cx="9.5" cy="11" r="1" fill="currentColor"/><circle cx="14.5" cy="11" r="1" fill="currentColor"/></svg>`;
    case 'soundOn':
      return `<svg class="ui-ico" width="${s}" height="${s}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M11 5L6 9H2v6h4l5 4V5z"/><path d="M15.5 8.5a5 5 0 0 1 0 7"/><path d="M18.8 5.5a9.2 9.2 0 0 1 0 13"/></svg>`;
    case 'soundOff':
      return `<svg class="ui-ico" width="${s}" height="${s}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M11 5L6 9H2v6h4l5 4V5z"/><path d="M22 9l-6 6M16 9l6 6"/></svg>`;
    case 'music':
      return `<svg class="ui-ico" width="${s}" height="${s}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M9 18V5l12-2v13"/><circle cx="6" cy="18" r="3"/><circle cx="18" cy="16" r="3"/></svg>`;
    case 'disc':
      return `<svg class="ui-ico" width="${s}" height="${s}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="9"/><circle cx="12" cy="12" r="2.6"/><path d="M12 6.2a5.8 5.8 0 0 1 5.2 3.2"/></svg>`;
    case 'volume':
      return `<svg class="ui-ico" width="${s}" height="${s}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M4 17V13M9 17V9M14 17V6M19 17V11"/></svg>`;
    case 'tuning':
      return `<svg class="ui-ico" width="${s}" height="${s}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><path d="M4 7h16M4 17h16"/><circle cx="9" cy="7" r="2.5" fill="#0b1628"/><circle cx="15" cy="17" r="2.5" fill="#0b1628"/></svg>`;
    case 'debug':
      return `<svg class="ui-ico" width="${s}" height="${s}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round"><circle cx="12" cy="12" r="8"/><path d="M12 2v4M12 18v4M2 12h4M18 12h4"/><circle cx="12" cy="12" r="2" fill="currentColor"/></svg>`;
    case 'play':
      return `<svg class="ui-ico" width="${s}" height="${s}" viewBox="0 0 24 24" fill="currentColor"><path d="M6 4.5L20 12L6 19.5V4.5Z"/></svg>`;
    case 'retry':
      return `<svg class="ui-ico" width="${s}" height="${s}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.1" stroke-linecap="round" stroke-linejoin="round"><path d="M3 12a9 9 0 1 0 3-6.7L3 8"/><path d="M3 3v5h5"/></svg>`;
    case 'map':
      return `<svg class="ui-ico" width="${s}" height="${s}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><path d="M3 6l6-3 6 3 6-3v15l-6 3-6-3-6 3V6z"/><path d="M9 3v15M15 6v15"/></svg>`;
    case 'upload':
      return `<svg class="ui-ico" width="${s}" height="${s}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M12 16V4m0 0l-4.5 4.5M12 4l4.5 4.5"/><path d="M4 16v3a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2v-3"/></svg>`;
    case 'spark':
      return `<svg class="ui-ico" width="${s}" height="${s}" viewBox="0 0 24 24" fill="currentColor"><path d="M12 2L14.6 9.4L22 12L14.6 14.6L12 22L9.4 14.6L2 12L9.4 9.4L12 2Z"/></svg>`;
    case 'droplet':
      return `<svg class="ui-ico" width="${s}" height="${s}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linejoin="round"><path d="M12 3s6.5 7.4 6.5 12a6.5 6.5 0 0 1-13 0C5.5 10.4 12 3 12 3z"/></svg>`;
    case 'arrowRight':
      return `<svg class="ui-ico" width="${s}" height="${s}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="M5 12h14m-6-6l6 6-6 6"/></svg>`;
    case 'close':
      return `<svg class="ui-ico" width="${s}" height="${s}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round"><path d="M6 6l12 12M18 6L6 18"/></svg>`;
    case 'trophy':
      return `<svg class="ui-ico" width="${s}" height="${s}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><path d="M8 21h8M12 17v4M7 4h10v5a5 5 0 0 1-10 0V4z"/><path d="M7 6H4v2a3 3 0 0 0 3 3M17 6h3v2a3 3 0 0 1-3 3"/></svg>`;
    case 'crown':
      return `<svg class="ui-ico" width="${s}" height="${s}" viewBox="0 0 24 24" fill="currentColor"><path d="M3 18h18l-1.5-10-4.5 4-3-6-3 6-4.5-4L3 18zm0 2h18v1.8H3V20z"/></svg>`;
    case 'swords':
      return `<svg class="ui-ico" width="${s}" height="${s}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><path d="M14.5 17.5L3 6V3h3l11.5 11.5M13 19l6-6M16 16l4 4M19 21l2-2"/><path d="M9.5 17.5L21 6V3h-3L6.5 14.5M11 19l-6-6M8 16l-4 4M5 21l-2-2"/></svg>`;
    case 'user':
      return `<svg class="ui-ico" width="${s}" height="${s}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="8" r="4"/><path d="M4.5 20a7.5 7.5 0 0 1 15 0"/></svg>`;
    case 'users':
      return `<svg class="ui-ico" width="${s}" height="${s}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><circle cx="9" cy="8" r="3.5"/><path d="M2.5 20a6.5 6.5 0 0 1 13 0"/><circle cx="17" cy="9.5" r="2.6"/><path d="M16.5 14.5a5 5 0 0 1 5 5.5"/></svg>`;
    case 'copy':
      return `<svg class="ui-ico" width="${s}" height="${s}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><rect x="9" y="9" width="11" height="11" rx="2"/><path d="M5 15H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v1"/></svg>`;
    case 'globe':
      return `<svg class="ui-ico" width="${s}" height="${s}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="9"/><path d="M3.6 9h16.8M3.6 15h16.8"/><path d="M12 3a13.5 13.5 0 0 0 0 18M12 3a13.5 13.5 0 0 1 0 18"/></svg>`;
    case 'gamepad':
      return `<svg class="ui-ico" width="${s}" height="${s}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="8"/><circle cx="12" cy="12" r="3" fill="currentColor"/><path d="M12 4v2M12 18v2M4 12h2M18 12h2"/></svg>`;
    case 'eye':
      return `<svg class="ui-ico" width="${s}" height="${s}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><path d="M2 12s3.8-6.5 10-6.5S22 12 22 12s-3.8 6.5-10 6.5S2 12 2 12z"/><circle cx="12" cy="12" r="2.8"/></svg>`;
    case 'expand':
      return `<svg class="ui-ico" width="${s}" height="${s}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M15 3h6v6M9 21H3v-6M21 3l-7 7M3 21l7-7"/></svg>`;
    case 'pause':
      return `<svg class="ui-ico" width="${s}" height="${s}" viewBox="0 0 24 24" fill="currentColor"><rect x="6" y="4.5" width="4.2" height="15" rx="1.2"/><rect x="13.8" y="4.5" width="4.2" height="15" rx="1.2"/></svg>`;
    case 'check':
      return `<svg class="ui-ico" width="${s}" height="${s}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"><path d="M4.5 12.5L9.5 17.5L19.5 6.5"/></svg>`;
    case 'lock':
      return `<svg class="ui-ico" width="${s}" height="${s}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect x="5" y="11" width="14" height="10" rx="2"/><path d="M8 11V7a4 4 0 0 1 8 0v4"/></svg>`;
    case 'logout':
      return `<svg class="ui-ico" width="${s}" height="${s}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4"/><path d="M16 17l5-5-5-5"/><path d="M21 12H9"/></svg>`;
    case 'flag':
      return `<svg class="ui-ico" width="${s}" height="${s}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M5 21V4"/><path d="M5 5h12l-2.5 4.5L17 14H5"/></svg>`;
    case 'shield':
      return `<svg class="ui-ico" width="${s}" height="${s}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M12 3l7.5 3v6c0 4.6-3.2 7.8-7.5 9.5C7.7 19.8 4.5 16.6 4.5 12V6L12 3z"/></svg>`;
    case 'sliders':
      return `<svg class="ui-ico" width="${s}" height="${s}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M4 6h16M4 12h16M4 18h16"/><circle cx="9" cy="6" r="2.2" fill="#091326"/><circle cx="15" cy="12" r="2.2" fill="#091326"/><circle cx="10" cy="18" r="2.2" fill="#091326"/></svg>`;
    case 'chevronDown':
      return `<svg class="ui-ico" width="${s}" height="${s}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"><path d="M6 9l6 6 6-6"/></svg>`;
    case 'chevronUp':
      return `<svg class="ui-ico" width="${s}" height="${s}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"><path d="M6 15l6-6 6 6"/></svg>`;
    case 'shuffle':
      return `<svg class="ui-ico" width="${s}" height="${s}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M16 3h5v5"/><path d="M4 20L21 3"/><path d="M21 16v5h-5"/><path d="M15 15l6 6"/><path d="M4 4l5 5"/></svg>`;
  }
}

export type MochiAvatarMood = 'normal' | 'ready' | 'waiting' | 'done';

/**
 * Miniature glossy Mochi Ninja avatar SVG tinted with the player's headband color
 * and expressive facial mood ('ready' happy arcs, 'waiting' calm, 'done' starry).
 */
export function renderMochiAvatarSvg(
  headbandHex: string,
  size = 26,
  mood: MochiAvatarMood = 'normal'
): string {
  const safeHex = /^#[0-9a-fA-F]{3,8}$/.test(headbandHex) ? headbandHex : '#e11d48';
  const eyesMarkup =
    mood === 'ready'
      ? `<path d="M12.4 22.8C13.1 21.1 15.1 21.1 15.8 22.8" stroke="#1F101A" stroke-width="1.65" stroke-linecap="round"/>
         <path d="M20.2 22.8C20.9 21.1 22.9 21.1 23.6 22.8" stroke="#1F101A" stroke-width="1.65" stroke-linecap="round"/>
         <path d="M15.8 24.4C17 26 19 26 20.2 24.4" stroke="#3A1B2C" stroke-width="1.35" stroke-linecap="round"/>`
      : mood === 'waiting'
        ? `<circle cx="14.2" cy="22.4" r="1.35" fill="#1F101A" opacity="0.78"/>
           <circle cx="21.8" cy="22.4" r="1.35" fill="#1F101A" opacity="0.78"/>
           <circle cx="14.6" cy="21.9" r="0.45" fill="#FFFFFF"/>
           <circle cx="22.2" cy="21.9" r="0.45" fill="#FFFFFF"/>
           <line x1="16.8" y1="25" x2="19.2" y2="25" stroke="#3A1B2C" stroke-width="1.2" stroke-linecap="round" opacity="0.75"/>`
        : `<circle cx="14.2" cy="22.4" r="1.5" fill="#1F101A"/>
           <circle cx="21.8" cy="22.4" r="1.5" fill="#1F101A"/>
           <circle cx="14.7" cy="21.8" r="0.55" fill="#FFFFFF"/>
           <circle cx="22.3" cy="21.8" r="0.55" fill="#FFFFFF"/>
           <path d="M16.5 24.6C17.4 25.6 18.6 25.6 19.5 24.6" stroke="#3A1B2C" stroke-width="1.2" stroke-linecap="round"/>`;

  const tailMarkup =
    mood === 'ready' || mood === 'done'
      ? `<path d="M7.2 16.5L2.4 14.8L5.2 18.4L2.8 20.4L7.4 19Z" fill="${safeHex}" stroke="#1E1019" stroke-width="0.95" stroke-linejoin="round"/>`
      : '';

  return `<svg class="mochi-avatar-svg mood-${mood}" width="${size}" height="${size}" viewBox="0 0 36 36" fill="none" aria-hidden="true">
    ${tailMarkup}
    <path d="M6.5 19.5C6.5 11.5 11.2 7.5 18 7.5C24.8 7.5 29.5 11.5 29.5 19.5C29.5 26 25.2 29.5 18 29.5C10.8 29.5 6.5 26 6.5 19.5Z"
      fill="#FFF4EA" stroke="#1E1019" stroke-width="2"/>
    <ellipse cx="14" cy="11.5" rx="3.8" ry="1.5" transform="rotate(-14 14 11.5)" fill="#FFFFFF" opacity="0.88"/>
    <path d="M6.7 15.2C11.8 12.8 24.2 12.8 29.3 15.2V19C24.2 16.8 11.8 16.8 6.7 19V15.2Z"
      fill="${safeHex}" stroke="#1E1019" stroke-width="1.3" stroke-linejoin="round"/>
    <rect x="14.2" y="13.2" width="7.6" height="4.2" rx="1.4" fill="#F1F5F9" stroke="#1E293B" stroke-width="1"/>
    ${eyesMarkup}
    <ellipse cx="10.8" cy="24.2" rx="1.9" ry="1" fill="#FF6B93" opacity="${mood === 'ready' ? '0.78' : '0.52'}"/>
    <ellipse cx="25.2" cy="24.2" rx="1.9" ry="1" fill="#FF6B93" opacity="${mood === 'ready' ? '0.78' : '0.52'}"/>
  </svg>`;
}

/**
 * Dashed ghostly Mochi silhouette representing an open/vacant room seat.
 */
export function renderEmptyMochiSlotSvg(size = 26): string {
  return `<svg class="mochi-slot-empty-svg" width="${size}" height="${size}" viewBox="0 0 36 36" fill="none" aria-hidden="true">
    <path d="M7 19.5C7 12 11.4 8.2 18 8.2C24.6 8.2 29 12 29 19.5C29 25.6 24.9 29 18 29C11.1 29 7 25.6 7 19.5Z"
      fill="rgba(255, 255, 255, 0.025)" stroke="rgba(164, 194, 228, 0.28)" stroke-width="1.5" stroke-dasharray="3 2.5"/>
    <path d="M18 15.5V22.5M14.5 19H21.5" stroke="rgba(164, 194, 228, 0.34)" stroke-width="1.5" stroke-linecap="round"/>
  </svg>`;
}
