import type { BiomeId } from '../../maps/BiomeTheme';

// Keep the song IDs and cycling order for existing audio preferences.
export const BGM_PLAYLIST = [
  'flowpiano', 'candy', 'frost', 'sakura', 'dash', 'starlight',
  'desert', 'bamboo', 'neon', 'reef',
] as const;

export type BgmTrackId = typeof BGM_PLAYLIST[number];
export type BgmMode = 'auto' | BgmTrackId;

export interface BgmSong {
  id: BgmTrackId;
  title: string;
  englishTitle: string;
  subtitle: string;
  bpm: number;
  beats: number;
}

function song(id: BgmTrackId, title: string, englishTitle: string, bpm: number, beats: number): BgmSong {
  return { id, title, englishTitle, subtitle: `${englishTitle} · ${bpm} BPM`, bpm, beats };
}

export const BGM_SONGS: Record<BgmTrackId, BgmSong> = {
  flowpiano: song('flowpiano', '松手就飞', 'Let Go and Fly', 184, 256),
  candy: song('candy', '水晶大盗', 'Crystal Caper', 195, 224),
  frost: song('frost', '碎冰急板', 'Icefall Presto', 158, 171),
  sakura: song('sakura', '樱火祭', 'Sakura Stampede', 162, 176),
  dash: song('dash', '熔断', 'Meltdown', 150, 224),
  starlight: song('starlight', '深渊脉冲', 'Abyss Pulse', 95, 96),
  desert: song('desert', '驭沙', 'Sandstorm Run', 151, 208),
  bamboo: song('bamboo', '竹影追风', 'Chasing Bamboo Shadows', 156, 224),
  neon: song('neon', '零点换轨', 'Midnight Switch', 174, 176),
  reef: song('reef', '浪花桑巴', 'Surfside Samba', 130, 192),
};

const BIOME_TRACKS: Record<BiomeId, BgmTrackId> = {
  emerald: 'flowpiano',
  crystal: 'candy',
  glacier: 'frost',
  volcano: 'dash',
  sakura: 'sakura',
  abyss: 'starlight',
  desert: 'desert',
  bamboo: 'bamboo',
  neon: 'neon',
  reef: 'reef',
};

export function getBiomeDefaultTrack(biome: BiomeId): BgmTrackId {
  return BIOME_TRACKS[biome];
}
