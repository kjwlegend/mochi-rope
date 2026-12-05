export type BiomeId =
  | 'emerald'
  | 'crystal'
  | 'glacier'
  | 'volcano'
  | 'sakura'
  | 'abyss'
  | 'desert'
  | 'bamboo'
  | 'neon'
  | 'reef';

export interface Rgb {
  r: number;
  g: number;
  b: number;
}

export interface BiomeTheme {
  id: BiomeId;
  label: string;
  accentHex: string;

  // Sky & atmospheric parallax backdrop
  skyStops: [string, string, string, string];
  stalactiteColor: string;
  mistCloudColor: string;
  ridgeFarColor: string;
  ridgeNearColor: string;
  godRayColor: [number, number, number]; // RGB for volumetric beams
  godRayAlpha: number;

  // Weather / floating ambient motes
  weatherKind: 'firefly' | 'spore' | 'snow' | 'ember' | 'petal' | 'void' | 'sand' | 'leaf' | 'rain' | 'bubble';
  weatherColors: string[];

  // PixelTerrain baked rock, top cap & mineral palette
  topCapKind:
    | 'grass'
    | 'moss'
    | 'snow'
    | 'ember_crust'
    | 'temple_moss'
    | 'rune_crust'
    | 'sandstone'
    | 'jade_moss'
    | 'cyber_grid'
    | 'coral';
  capOutline: Rgb;
  capHighlight: Rgb;
  capMid: Rgb;
  capShadow: Rgb;
  rockBase: Rgb;
  rockStrataDelta: Rgb;
  rockOutline: Rgb;
  underBounceRgb: Rgb;
  mineralRgb: Rgb;

  // Interactive liquid (WaterSystem) + background liquid falls
  liquidKind: 'water' | 'lava' | 'ice_water' | 'astral' | 'neon_pool';
  liquidBackColor: string;
  liquidBackRim: string;
  liquidStops: [string, string, string, string];
  liquidSubGlow: string;
  liquidCausticColor: string;
  liquidFoamUnder: string;
  liquidFoamTop: string;
  liquidSplashPrimary: string;
  liquidSplashSecondary: string;
  liquidRingColor: string;
  fallGlowRgb: [number, number, number];
  fallEdgeColor: string;
  fallMidColor: string;
  fallCoreColor: string;
  fallFoamColor: string;

  // Flora & decorative prop accent colors
  floraGrassColors: [string, string];
  floraFlowerColors: string[];
  floraVineColors: [string, string];
  floraCrystalColors: string[];
  floraMushroomColors: [string, string];
  floraBushColors: [string, string, string]; // base1, base2, highlight
  lanternDefaultColor: string;
  beamTint: string;
}

export const BIOME_THEMES: Record<BiomeId, BiomeTheme> = {
  emerald: {
    id: 'emerald',
    label: '翠绿溪谷',
    accentHex: '#4ade80',
    skyStops: ['#0c1b33', '#17365e', '#21527c', '#1d4d6b'],
    stalactiteColor: 'rgba(8, 19, 38, 0.34)',
    mistCloudColor: 'rgba(135, 206, 245, 0.075)',
    ridgeFarColor: 'rgba(11, 28, 52, 0.32)',
    ridgeNearColor: 'rgba(10, 24, 44, 0.44)',
    godRayColor: [162, 240, 255],
    godRayAlpha: 0.048,
    weatherKind: 'firefly',
    weatherColors: ['rgba(180, 255, 224, 0.6)', 'rgba(255, 240, 180, 0.52)', 'rgba(130, 224, 255, 0.48)'],
    topCapKind: 'grass',
    capOutline: { r: 22, g: 62, b: 26 },
    capHighlight: { r: 124, g: 230, b: 68 },
    capMid: { r: 64, g: 180, b: 58 },
    capShadow: { r: 36, g: 118, b: 42 },
    rockBase: { r: 114, g: 77, b: 55 },
    rockStrataDelta: { r: 34, g: 24, b: 16 },
    rockOutline: { r: 28, g: 20, b: 22 },
    underBounceRgb: { r: 46, g: 98, b: 152 },
    mineralRgb: { r: 86, g: 205, b: 185 },
    liquidKind: 'water',
    liquidBackColor: 'rgba(15, 118, 178, 0.56)',
    liquidBackRim: 'rgba(130, 228, 255, 0.25)',
    liquidStops: [
      'rgba(66, 224, 248, 0.68)',
      'rgba(26, 172, 226, 0.78)',
      'rgba(11, 102, 176, 0.88)',
      'rgba(5, 42, 94, 0.96)',
    ],
    liquidSubGlow: 'rgba(182, 252, 255, 0.34)',
    liquidCausticColor: 'rgba(168, 248, 255, 0.24)',
    liquidFoamUnder: 'rgba(136, 240, 255, 0.62)',
    liquidFoamTop: 'rgba(240, 254, 255, 0.94)',
    liquidSplashPrimary: '#86eeff',
    liquidSplashSecondary: '#f2feff',
    liquidRingColor: 'rgba(195, 248, 255, 0.88)',
    fallGlowRgb: [64, 210, 245],
    fallEdgeColor: 'rgba(18, 122, 188, 0.34)',
    fallMidColor: 'rgba(56, 204, 242, 0.50)',
    fallCoreColor: 'rgba(148, 242, 255, 0.62)',
    fallFoamColor: 'rgba(235, 254, 255, 0.78)',
    floraGrassColors: ['#6de354', '#45bd3c'],
    floraFlowerColors: ['#ffe566', '#ff8fb1', '#ffffff', '#7ce8ff'],
    floraVineColors: ['#4dc45e', '#329a52'],
    floraCrystalColors: ['#5ef2e6', '#72c8ff', '#a991ff'],
    floraMushroomColors: ['#ff6454', '#ffaa44'],
    floraBushColors: ['#35a644', '#2b8a3e', '#66d958'],
    lanternDefaultColor: '#ffb84d',
    beamTint: 'rgba(38, 42, 56, 0.72)',
  },

  crystal: {
    id: 'crystal',
    label: '幽光晶窟',
    accentHex: '#38f2e6',
    skyStops: ['#090c24', '#161642', '#1d2458', '#153257'],
    stalactiteColor: 'rgba(10, 8, 30, 0.48)',
    mistCloudColor: 'rgba(116, 152, 255, 0.08)',
    ridgeFarColor: 'rgba(20, 16, 54, 0.42)',
    ridgeNearColor: 'rgba(14, 15, 42, 0.54)',
    godRayColor: [110, 248, 236],
    godRayAlpha: 0.044,
    weatherKind: 'spore',
    weatherColors: ['rgba(94, 255, 232, 0.72)', 'rgba(178, 134, 255, 0.65)', 'rgba(120, 218, 255, 0.58)'],
    topCapKind: 'moss',
    capOutline: { r: 16, g: 56, b: 68 },
    capHighlight: { r: 88, g: 248, b: 224 },
    capMid: { r: 42, g: 186, b: 182 },
    capShadow: { r: 26, g: 112, b: 126 },
    rockBase: { r: 58, g: 54, b: 96 },
    rockStrataDelta: { r: 26, g: 22, b: 44 },
    rockOutline: { r: 18, g: 16, b: 34 },
    underBounceRgb: { r: 88, g: 210, b: 224 },
    mineralRgb: { r: 196, g: 128, b: 255 },
    liquidKind: 'water',
    liquidBackColor: 'rgba(34, 92, 168, 0.58)',
    liquidBackRim: 'rgba(128, 255, 240, 0.30)',
    liquidStops: [
      'rgba(78, 242, 230, 0.66)',
      'rgba(48, 154, 218, 0.78)',
      'rgba(44, 72, 164, 0.90)',
      'rgba(18, 22, 74, 0.97)',
    ],
    liquidSubGlow: 'rgba(150, 255, 242, 0.38)',
    liquidCausticColor: 'rgba(145, 255, 242, 0.28)',
    liquidFoamUnder: 'rgba(124, 255, 238, 0.66)',
    liquidFoamTop: 'rgba(235, 255, 255, 0.95)',
    liquidSplashPrimary: '#6cfcf0',
    liquidSplashSecondary: '#e5e0ff',
    liquidRingColor: 'rgba(130, 255, 242, 0.9)',
    fallGlowRgb: [86, 245, 232],
    fallEdgeColor: 'rgba(48, 102, 198, 0.34)',
    fallMidColor: 'rgba(72, 214, 230, 0.50)',
    fallCoreColor: 'rgba(165, 255, 248, 0.64)',
    fallFoamColor: 'rgba(225, 255, 252, 0.80)',
    floraGrassColors: ['#5ef2dd', '#2bb8b8'],
    floraFlowerColors: ['#88fff0', '#d09eff', '#74c8ff', '#ffffff'],
    floraVineColors: ['#3bc8c8', '#5280d6'],
    floraCrystalColors: ['#66fff0', '#c78cff', '#74c4ff'],
    floraMushroomColors: ['#9d6cff', '#48f0df'],
    floraBushColors: ['#2a8f9c', '#2b5f8f', '#64e8dc'],
    lanternDefaultColor: '#78fff2',
    beamTint: 'rgba(36, 34, 68, 0.72)',
  },

  glacier: {
    id: 'glacier',
    label: '冰川雪窟',
    accentHex: '#7dd3fc',
    skyStops: ['#0a1d36', '#14385c', '#245d87', '#3f84a8'],
    stalactiteColor: 'rgba(14, 42, 68, 0.34)',
    mistCloudColor: 'rgba(215, 244, 255, 0.11)',
    ridgeFarColor: 'rgba(24, 62, 98, 0.35)',
    ridgeNearColor: 'rgba(18, 48, 78, 0.45)',
    godRayColor: [130, 255, 218], // Northern aurora shimmer!
    godRayAlpha: 0.052,
    weatherKind: 'snow',
    weatherColors: ['rgba(240, 250, 255, 0.85)', 'rgba(196, 236, 255, 0.75)', 'rgba(255, 255, 255, 0.9)'],
    topCapKind: 'snow',
    capOutline: { r: 62, g: 108, b: 145 },
    capHighlight: { r: 248, g: 253, b: 255 },
    capMid: { r: 212, g: 236, b: 250 },
    capShadow: { r: 144, g: 192, b: 224 },
    rockBase: { r: 78, g: 112, b: 148 },
    rockStrataDelta: { r: 28, g: 38, b: 46 },
    rockOutline: { r: 22, g: 38, b: 58 },
    underBounceRgb: { r: 120, g: 218, b: 255 },
    mineralRgb: { r: 195, g: 248, b: 255 },
    liquidKind: 'ice_water',
    liquidBackColor: 'rgba(22, 114, 168, 0.58)',
    liquidBackRim: 'rgba(216, 248, 255, 0.35)',
    liquidStops: [
      'rgba(124, 224, 252, 0.70)',
      'rgba(46, 158, 216, 0.80)',
      'rgba(16, 86, 152, 0.90)',
      'rgba(8, 38, 86, 0.97)',
    ],
    liquidSubGlow: 'rgba(215, 250, 255, 0.42)',
    liquidCausticColor: 'rgba(210, 248, 255, 0.30)',
    liquidFoamUnder: 'rgba(182, 238, 255, 0.72)',
    liquidFoamTop: 'rgba(252, 255, 255, 0.98)',
    liquidSplashPrimary: '#b8f0ff',
    liquidSplashSecondary: '#ffffff',
    liquidRingColor: 'rgba(225, 250, 255, 0.92)',
    fallGlowRgb: [152, 236, 255],
    fallEdgeColor: 'rgba(56, 154, 212, 0.36)',
    fallMidColor: 'rgba(128, 218, 248, 0.52)',
    fallCoreColor: 'rgba(220, 248, 255, 0.68)',
    fallFoamColor: 'rgba(252, 255, 255, 0.86)',
    floraGrassColors: ['#c2ecff', '#8acdf0'],
    floraFlowerColors: ['#ffffff', '#a8e8ff', '#c6d6ff', '#80ffe8'],
    floraVineColors: ['#9ae4ff', '#62b8e8'],
    floraCrystalColors: ['#b5f4ff', '#7ce0ff', '#ffffff'],
    floraMushroomColors: ['#70d4ff', '#9beeff'],
    floraBushColors: ['#4a8aa8', '#3a6e8c', '#c6edff'],
    lanternDefaultColor: '#9ceeff',
    beamTint: 'rgba(34, 52, 74, 0.72)',
  },

  volcano: {
    id: 'volcano',
    label: '熔岩工坊',
    accentHex: '#fb923c',
    skyStops: ['#1b0a0c', '#361314', '#581f18', '#782e18'],
    stalactiteColor: 'rgba(24, 6, 8, 0.56)',
    mistCloudColor: 'rgba(255, 134, 66, 0.085)',
    ridgeFarColor: 'rgba(42, 14, 14, 0.48)',
    ridgeNearColor: 'rgba(28, 10, 12, 0.62)',
    godRayColor: [255, 154, 68],
    godRayAlpha: 0.052,
    weatherKind: 'ember',
    weatherColors: ['rgba(255, 214, 92, 0.85)', 'rgba(255, 118, 48, 0.8)', 'rgba(255, 76, 48, 0.72)'],
    topCapKind: 'ember_crust',
    capOutline: { r: 28, g: 14, b: 14 },
    capHighlight: { r: 132, g: 82, b: 68 },
    capMid: { r: 86, g: 52, b: 48 },
    capShadow: { r: 52, g: 30, b: 30 },
    rockBase: { r: 64, g: 44, b: 46 },
    rockStrataDelta: { r: 26, g: 16, b: 16 },
    rockOutline: { r: 22, g: 10, b: 12 },
    underBounceRgb: { r: 255, g: 116, b: 42 }, // Fiery lava under-glow on rock ceilings!
    mineralRgb: { r: 255, g: 158, b: 56 },
    liquidKind: 'lava',
    liquidBackColor: 'rgba(196, 46, 18, 0.74)',
    liquidBackRim: 'rgba(255, 192, 68, 0.42)',
    liquidStops: [
      'rgba(255, 196, 56, 0.90)',
      'rgba(252, 108, 28, 0.94)',
      'rgba(198, 36, 18, 0.97)',
      'rgba(104, 12, 12, 0.99)',
    ],
    liquidSubGlow: 'rgba(255, 236, 124, 0.48)',
    liquidCausticColor: 'rgba(255, 224, 96, 0.34)',
    liquidFoamUnder: 'rgba(255, 142, 36, 0.82)',
    liquidFoamTop: 'rgba(255, 246, 178, 0.96)',
    liquidSplashPrimary: '#ff8a2b',
    liquidSplashSecondary: '#fff28c',
    liquidRingColor: 'rgba(255, 188, 72, 0.92)',
    fallGlowRgb: [255, 118, 38],
    fallEdgeColor: 'rgba(194, 42, 16, 0.48)',
    fallMidColor: 'rgba(255, 116, 28, 0.64)',
    fallCoreColor: 'rgba(255, 224, 98, 0.78)',
    fallFoamColor: 'rgba(255, 244, 168, 0.86)',
    floraGrassColors: ['#9c5840', '#6b3b30'],
    floraFlowerColors: ['#ffae42', '#ff6438', '#ffe066', '#ff824c'],
    floraVineColors: ['#5c4244', '#402c30'],
    floraCrystalColors: ['#ffaa40', '#ff6238', '#ffe074'],
    floraMushroomColors: ['#ff7b36', '#ffc247'],
    floraBushColors: ['#5c3834', '#422626', '#9e543e'],
    lanternDefaultColor: '#ffaa44',
    beamTint: 'rgba(46, 28, 28, 0.78)',
  },

  sakura: {
    id: 'sakura',
    label: '绯樱古窟',
    accentHex: '#f472b6',
    skyStops: ['#201432', '#4a2448', '#8c3d59', '#c96c63'],
    stalactiteColor: 'rgba(32, 14, 34, 0.38)',
    mistCloudColor: 'rgba(255, 198, 196, 0.12)',
    ridgeFarColor: 'rgba(54, 24, 52, 0.36)',
    ridgeNearColor: 'rgba(38, 18, 42, 0.48)',
    godRayColor: [255, 206, 168],
    godRayAlpha: 0.056,
    weatherKind: 'petal',
    weatherColors: ['rgba(255, 182, 208, 0.88)', 'rgba(255, 218, 232, 0.82)', 'rgba(255, 148, 184, 0.78)'],
    topCapKind: 'temple_moss',
    capOutline: { r: 34, g: 56, b: 40 },
    capHighlight: { r: 124, g: 196, b: 102 },
    capMid: { r: 74, g: 146, b: 84 },
    capShadow: { r: 44, g: 94, b: 64 },
    rockBase: { r: 112, g: 92, b: 96 },
    rockStrataDelta: { r: 28, g: 22, b: 26 },
    rockOutline: { r: 34, g: 20, b: 28 },
    underBounceRgb: { r: 214, g: 128, b: 132 },
    mineralRgb: { r: 255, g: 176, b: 204 },
    liquidKind: 'water',
    liquidBackColor: 'rgba(138, 72, 108, 0.56)',
    liquidBackRim: 'rgba(255, 214, 188, 0.34)',
    liquidStops: [
      'rgba(240, 152, 142, 0.66)',
      'rgba(164, 96, 134, 0.78)',
      'rgba(78, 56, 114, 0.90)',
      'rgba(32, 24, 66, 0.97)',
    ],
    liquidSubGlow: 'rgba(255, 218, 188, 0.38)',
    liquidCausticColor: 'rgba(255, 214, 184, 0.28)',
    liquidFoamUnder: 'rgba(255, 198, 184, 0.66)',
    liquidFoamTop: 'rgba(255, 245, 236, 0.95)',
    liquidSplashPrimary: '#ffcab8',
    liquidSplashSecondary: '#fff4ec',
    liquidRingColor: 'rgba(255, 212, 196, 0.9)',
    fallGlowRgb: [255, 192, 178],
    fallEdgeColor: 'rgba(156, 86, 118, 0.34)',
    fallMidColor: 'rgba(232, 156, 162, 0.50)',
    fallCoreColor: 'rgba(255, 224, 216, 0.64)',
    fallFoamColor: 'rgba(255, 244, 238, 0.84)',
    floraGrassColors: ['#82cc72', '#4c9c5c'],
    floraFlowerColors: ['#ffb3cf', '#ffe4ee', '#ff85b3', '#ffe38c'],
    floraVineColors: ['#5ea868', '#d97ea2'],
    floraCrystalColors: ['#ffacd2', '#ffd29c', '#ffe8f4'],
    floraMushroomColors: ['#ff7a9e', '#ffb570'],
    floraBushColors: ['#c75c84', '#9e3e66', '#ffb0cc'], // Blooming sakura bushes!
    lanternDefaultColor: '#ffce6b',
    beamTint: 'rgba(66, 26, 36, 0.74)',
  },

  abyss: {
    id: 'abyss',
    label: '暗夜炼狱',
    accentHex: '#f43f5e',
    skyStops: ['#070512', '#170926', '#2a0d38', '#3c1032'],
    stalactiteColor: 'rgba(8, 2, 16, 0.66)',
    mistCloudColor: 'rgba(214, 68, 148, 0.085)',
    ridgeFarColor: 'rgba(24, 8, 38, 0.56)',
    ridgeNearColor: 'rgba(15, 5, 26, 0.68)',
    godRayColor: [244, 72, 134],
    godRayAlpha: 0.048,
    weatherKind: 'void',
    weatherColors: ['rgba(255, 92, 148, 0.8)', 'rgba(186, 108, 255, 0.75)', 'rgba(255, 196, 110, 0.65)'],
    topCapKind: 'rune_crust',
    capOutline: { r: 22, g: 8, b: 26 },
    capHighlight: { r: 242, g: 76, b: 132 },
    capMid: { r: 146, g: 44, b: 96 },
    capShadow: { r: 74, g: 24, b: 64 },
    rockBase: { r: 42, g: 30, b: 56 },
    rockStrataDelta: { r: 22, g: 14, b: 30 },
    rockOutline: { r: 14, g: 6, b: 20 },
    underBounceRgb: { r: 230, g: 58, b: 124 },
    mineralRgb: { r: 255, g: 88, b: 152 },
    liquidKind: 'astral',
    liquidBackColor: 'rgba(132, 22, 92, 0.68)',
    liquidBackRim: 'rgba(255, 118, 184, 0.42)',
    liquidStops: [
      'rgba(246, 74, 148, 0.76)',
      'rgba(168, 38, 138, 0.86)',
      'rgba(86, 18, 104, 0.94)',
      'rgba(28, 6, 48, 0.99)',
    ],
    liquidSubGlow: 'rgba(255, 140, 206, 0.42)',
    liquidCausticColor: 'rgba(255, 132, 204, 0.30)',
    liquidFoamUnder: 'rgba(255, 92, 168, 0.78)',
    liquidFoamTop: 'rgba(255, 228, 246, 0.96)',
    liquidSplashPrimary: '#ff5ea8',
    liquidSplashSecondary: '#ffd4ee',
    liquidRingColor: 'rgba(255, 118, 186, 0.92)',
    fallGlowRgb: [238, 64, 142],
    fallEdgeColor: 'rgba(132, 24, 98, 0.42)',
    fallMidColor: 'rgba(222, 62, 148, 0.56)',
    fallCoreColor: 'rgba(255, 178, 226, 0.70)',
    fallFoamColor: 'rgba(255, 226, 245, 0.84)',
    floraGrassColors: ['#e84a8a', '#9c2d6e'],
    floraFlowerColors: ['#ff6ba8', '#c68aff', '#ffe074', '#ff477e'],
    floraVineColors: ['#8c2b68', '#591c52'],
    floraCrystalColors: ['#ff599e', '#c075ff', '#ff9e68'],
    floraMushroomColors: ['#ff477e', '#b56bff'],
    floraBushColors: ['#5e1d4a', '#3d1338', '#cf4886'],
    lanternDefaultColor: '#ff70a6',
    beamTint: 'rgba(30, 14, 42, 0.78)',
  },

  desert: {
    id: 'desert',
    label: '琥珀沙殿',
    accentHex: '#f59e0b',
    skyStops: ['#1c1124', '#4d2428', '#a14c26', '#dc8b36'],
    stalactiteColor: 'rgba(38, 16, 14, 0.42)',
    mistCloudColor: 'rgba(255, 204, 128, 0.12)',
    ridgeFarColor: 'rgba(72, 30, 22, 0.42)',
    ridgeNearColor: 'rgba(54, 22, 16, 0.54)',
    godRayColor: [255, 214, 118],
    godRayAlpha: 0.06,
    weatherKind: 'sand',
    weatherColors: [
      'rgba(255, 224, 140, 0.78)',
      'rgba(245, 178, 86, 0.68)',
      'rgba(255, 242, 194, 0.72)',
    ],
    topCapKind: 'sandstone',
    capOutline: { r: 78, g: 46, b: 18 },
    capHighlight: { r: 248, g: 214, b: 122 },
    capMid: { r: 216, g: 162, b: 78 },
    capShadow: { r: 162, g: 108, b: 48 },
    rockBase: { r: 152, g: 94, b: 56 },
    rockStrataDelta: { r: 42, g: 26, b: 14 },
    rockOutline: { r: 42, g: 20, b: 14 },
    underBounceRgb: { r: 238, g: 156, b: 68 },
    mineralRgb: { r: 56, g: 224, b: 216 }, // Turquoise lapis-lazuli temple veins!
    liquidKind: 'water',
    liquidBackColor: 'rgba(14, 134, 148, 0.62)',
    liquidBackRim: 'rgba(130, 246, 232, 0.36)',
    liquidStops: [
      'rgba(66, 232, 214, 0.74)',
      'rgba(24, 168, 176, 0.84)',
      'rgba(12, 98, 124, 0.92)',
      'rgba(6, 44, 72, 0.98)',
    ],
    liquidSubGlow: 'rgba(255, 234, 146, 0.36)',
    liquidCausticColor: 'rgba(255, 238, 164, 0.28)',
    liquidFoamUnder: 'rgba(138, 248, 232, 0.68)',
    liquidFoamTop: 'rgba(255, 250, 228, 0.96)',
    liquidSplashPrimary: '#62f2e0',
    liquidSplashSecondary: '#fff6d4',
    liquidRingColor: 'rgba(255, 236, 176, 0.90)',
    fallGlowRgb: [86, 226, 214],
    fallEdgeColor: 'rgba(20, 128, 142, 0.36)',
    fallMidColor: 'rgba(64, 214, 206, 0.52)',
    fallCoreColor: 'rgba(182, 252, 240, 0.68)',
    fallFoamColor: 'rgba(255, 250, 232, 0.84)',
    floraGrassColors: ['#e0b85c', '#b58438'],
    floraFlowerColors: ['#ffd85e', '#4ee8dc', '#ff9b54', '#fff2c2'],
    floraVineColors: ['#b58b4c', '#825c2e'],
    floraCrystalColors: ['#48e8dc', '#ffd45c', '#ff9c54'],
    floraMushroomColors: ['#e89c48', '#d4743c'],
    floraBushColors: ['#8c6a32', '#6b4c24', '#d6aa52'],
    lanternDefaultColor: '#ffcc54',
    beamTint: 'rgba(72, 38, 22, 0.76)',
  },

  bamboo: {
    id: 'bamboo',
    label: '竹海云境',
    accentHex: '#34d399',
    skyStops: ['#0d2024', '#1a3d3e', '#34665c', '#699c85'],
    stalactiteColor: 'rgba(14, 34, 34, 0.36)',
    mistCloudColor: 'rgba(216, 250, 236, 0.14)',
    ridgeFarColor: 'rgba(20, 52, 48, 0.36)',
    ridgeNearColor: 'rgba(14, 38, 36, 0.48)',
    godRayColor: [188, 252, 226],
    godRayAlpha: 0.056,
    weatherKind: 'leaf',
    weatherColors: [
      'rgba(126, 232, 178, 0.86)',
      'rgba(182, 248, 208, 0.80)',
      'rgba(78, 198, 146, 0.82)',
    ],
    topCapKind: 'jade_moss',
    capOutline: { r: 18, g: 56, b: 44 },
    capHighlight: { r: 146, g: 234, b: 182 },
    capMid: { r: 78, g: 182, b: 136 },
    capShadow: { r: 42, g: 118, b: 92 },
    rockBase: { r: 84, g: 104, b: 102 },
    rockStrataDelta: { r: 28, g: 34, b: 32 },
    rockOutline: { r: 20, g: 32, b: 32 },
    underBounceRgb: { r: 120, g: 218, b: 192 },
    mineralRgb: { r: 142, g: 248, b: 206 },
    liquidKind: 'water',
    liquidBackColor: 'rgba(18, 128, 114, 0.56)',
    liquidBackRim: 'rgba(168, 252, 226, 0.34)',
    liquidStops: [
      'rgba(104, 240, 200, 0.68)',
      'rgba(40, 178, 152, 0.78)',
      'rgba(16, 104, 102, 0.88)',
      'rgba(8, 48, 56, 0.96)',
    ],
    liquidSubGlow: 'rgba(196, 255, 236, 0.36)',
    liquidCausticColor: 'rgba(188, 255, 232, 0.26)',
    liquidFoamUnder: 'rgba(154, 248, 218, 0.66)',
    liquidFoamTop: 'rgba(244, 255, 250, 0.96)',
    liquidSplashPrimary: '#8ef5d4',
    liquidSplashSecondary: '#f2fffa',
    liquidRingColor: 'rgba(206, 255, 238, 0.90)',
    fallGlowRgb: [132, 240, 206],
    fallEdgeColor: 'rgba(32, 138, 124, 0.34)',
    fallMidColor: 'rgba(92, 220, 188, 0.50)',
    fallCoreColor: 'rgba(198, 252, 236, 0.66)',
    fallFoamColor: 'rgba(245, 255, 250, 0.86)',
    floraGrassColors: ['#7ce3a8', '#42b27c'],
    floraFlowerColors: ['#ffffff', '#fff2a6', '#a8f5d2', '#d4f8ff'],
    floraVineColors: ['#54c48e', '#34946e'],
    floraCrystalColors: ['#8cf5d0', '#b8fff0', '#7ee0c8'],
    floraMushroomColors: ['#6be3b0', '#f5d47a'],
    floraBushColors: ['#348f6c', '#266e56', '#7ee0b2'],
    lanternDefaultColor: '#ffe484',
    beamTint: 'rgba(28, 56, 48, 0.74)',
  },

  neon: {
    id: 'neon',
    label: '赛博雨城',
    accentHex: '#22d3ee',
    skyStops: ['#050612', '#0d102c', '#1a1542', '#2e164c'],
    stalactiteColor: 'rgba(8, 8, 26, 0.62)',
    mistCloudColor: 'rgba(56, 216, 255, 0.085)',
    ridgeFarColor: 'rgba(14, 14, 44, 0.62)',
    ridgeNearColor: 'rgba(9, 10, 30, 0.74)',
    godRayColor: [56, 228, 255],
    godRayAlpha: 0.052,
    weatherKind: 'rain',
    weatherColors: [
      'rgba(56, 238, 255, 0.76)',
      'rgba(244, 114, 182, 0.66)',
      'rgba(148, 238, 255, 0.72)',
    ],
    topCapKind: 'cyber_grid',
    capOutline: { r: 10, g: 24, b: 44 },
    capHighlight: { r: 66, g: 246, b: 255 },
    capMid: { r: 34, g: 158, b: 212 },
    capShadow: { r: 22, g: 76, b: 132 },
    rockBase: { r: 44, g: 50, b: 78 },
    rockStrataDelta: { r: 20, g: 22, b: 36 },
    rockOutline: { r: 12, g: 14, b: 28 },
    underBounceRgb: { r: 56, g: 226, b: 255 },
    mineralRgb: { r: 56, g: 244, b: 255 }, // Glowing cyan circuit traces!
    liquidKind: 'neon_pool',
    liquidBackColor: 'rgba(58, 34, 138, 0.68)',
    liquidBackRim: 'rgba(56, 242, 255, 0.48)',
    liquidStops: [
      'rgba(56, 242, 255, 0.76)',
      'rgba(99, 102, 241, 0.86)',
      'rgba(109, 40, 217, 0.94)',
      'rgba(24, 12, 58, 0.99)',
    ],
    liquidSubGlow: 'rgba(244, 114, 182, 0.44)',
    liquidCausticColor: 'rgba(104, 246, 255, 0.34)',
    liquidFoamUnder: 'rgba(232, 121, 249, 0.76)',
    liquidFoamTop: 'rgba(224, 252, 255, 0.98)',
    liquidSplashPrimary: '#38f2ff',
    liquidSplashSecondary: '#f472b6',
    liquidRingColor: 'rgba(104, 246, 255, 0.94)',
    fallGlowRgb: [56, 232, 255],
    fallEdgeColor: 'rgba(79, 70, 229, 0.42)',
    fallMidColor: 'rgba(56, 216, 255, 0.58)',
    fallCoreColor: 'rgba(196, 248, 255, 0.74)',
    fallFoamColor: 'rgba(244, 214, 255, 0.88)',
    floraGrassColors: ['#38e8ff', '#818cf8'],
    floraFlowerColors: ['#38f2ff', '#f472b6', '#facc15', '#a78bfa'],
    floraVineColors: ['#38bdf8', '#c084fc'],
    floraCrystalColors: ['#38f6ff', '#f472b6', '#a78bfa'],
    floraMushroomColors: ['#38f2ff', '#f472b6'],
    floraBushColors: ['#1e3a5f', '#312e81', '#38bdf8'],
    lanternDefaultColor: '#38f2ff',
    beamTint: 'rgba(24, 28, 52, 0.82)',
  },

  reef: {
    id: 'reef',
    label: '珊瑚深海',
    accentHex: '#fb7185',
    skyStops: ['#041b33', '#0a3a5e', '#126180', '#1c8694'],
    stalactiteColor: 'rgba(8, 32, 54, 0.36)',
    mistCloudColor: 'rgba(128, 242, 236, 0.11)',
    ridgeFarColor: 'rgba(10, 48, 74, 0.40)',
    ridgeNearColor: 'rgba(8, 36, 58, 0.52)',
    godRayColor: [148, 252, 242],
    godRayAlpha: 0.062,
    weatherKind: 'bubble',
    weatherColors: [
      'rgba(196, 252, 255, 0.82)',
      'rgba(148, 242, 246, 0.72)',
      'rgba(255, 226, 236, 0.74)',
    ],
    topCapKind: 'coral',
    capOutline: { r: 64, g: 24, b: 42 },
    capHighlight: { r: 255, g: 152, b: 168 },
    capMid: { r: 226, g: 92, b: 122 },
    capShadow: { r: 146, g: 52, b: 84 },
    rockBase: { r: 86, g: 108, b: 122 },
    rockStrataDelta: { r: 28, g: 36, b: 40 },
    rockOutline: { r: 16, g: 30, b: 44 },
    underBounceRgb: { r: 74, g: 224, b: 228 },
    mineralRgb: { r: 102, g: 248, b: 236 }, // Luminous pearl-aqua shell flecks!
    liquidKind: 'water',
    liquidBackColor: 'rgba(10, 108, 148, 0.60)',
    liquidBackRim: 'rgba(124, 248, 240, 0.36)',
    liquidStops: [
      'rgba(76, 242, 224, 0.70)',
      'rgba(20, 152, 186, 0.82)',
      'rgba(10, 78, 128, 0.92)',
      'rgba(4, 30, 68, 0.98)',
    ],
    liquidSubGlow: 'rgba(164, 255, 246, 0.38)',
    liquidCausticColor: 'rgba(164, 252, 244, 0.30)',
    liquidFoamUnder: 'rgba(128, 248, 238, 0.68)',
    liquidFoamTop: 'rgba(238, 255, 254, 0.96)',
    liquidSplashPrimary: '#6cf5e6',
    liquidSplashSecondary: '#ffdae4',
    liquidRingColor: 'rgba(176, 252, 246, 0.92)',
    fallGlowRgb: [96, 242, 232],
    fallEdgeColor: 'rgba(16, 124, 164, 0.34)',
    fallMidColor: 'rgba(64, 218, 222, 0.52)',
    fallCoreColor: 'rgba(176, 252, 248, 0.68)',
    fallFoamColor: 'rgba(236, 255, 254, 0.86)',
    floraGrassColors: ['#48e0c8', '#22a69c'],
    floraFlowerColors: ['#ff8fa3', '#ffd166', '#6cf5e6', '#ffb4a2'],
    floraVineColors: ['#36c4b2', '#1d8a84'],
    floraCrystalColors: ['#ff8fa3', '#6cf5e6', '#ffd166'],
    floraMushroomColors: ['#ff7a96', '#ffb86c'],
    floraBushColors: ['#c94c6c', '#9c3658', '#ff9eb2'], // Living rose coral colonies!
    lanternDefaultColor: '#78fff2',
    beamTint: 'rgba(22, 52, 74, 0.74)',
  },
};
