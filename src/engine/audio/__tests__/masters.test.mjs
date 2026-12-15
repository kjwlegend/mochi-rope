// Check the deployed masters with no native decoder dependency. The project's
// 48 kHz stereo MPEG-1 Layer III CBR encoder writes an Info + LAME gapless tag.
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { BGM_PLAYLIST, BGM_SONGS } from '../BgmSongs';

describe('Game music assets', () => {
  it.each(BGM_PLAYLIST)('%s includes one exact loop and both half-second guards', id => {
    const song = BGM_SONGS[id];
    const file = readFileSync(new URL('../../../../public/music/' + id + '.mp3', import.meta.url));
    const info = file.indexOf('Info');
    expect(info).toBeGreaterThan(36);
    expect(file.subarray(0, info - 36).includes(Buffer.from(song.title))).toBe(true);
    // A stereo frame begins with a four-byte header and 32 bytes of side info.
    const header = file.readUInt32BE(info - 36);
    expect(header >>> 16).toBe(0xfffb);
    expect((header >>> 10) & 3).toBe(1); // 48 kHz
    expect((header >>> 12) & 15).toBe(12); // 224 kbps
    // Full Info fields include flags, frame count, byte count, TOC and quality.
    expect(file.readUInt32BE(info + 4)).toBe(15);
    const frames = file.readUInt32BE(info + 8);
    expect(file.readUInt32BE(info + 12)).toBe(file.length - (info - 36));
    const trim = file.readUIntBE(info + 120 + 21, 3);
    const decodedFrames = frames * 1152 - (trim >>> 12) - (trim & 4095);
    const cycle = Math.round(song.beats * 60 * 48000 / song.bpm);
    expect(decodedFrames).toBe(cycle + 48000);
  });
});
