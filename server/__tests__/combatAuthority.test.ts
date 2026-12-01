import { describe, expect, it } from 'vitest';
import { PixelTerrain, TerrainMat } from '../../src/engine/physics/PixelTerrain';
import {
  BattleAuthorityState,
  LagCompensator,
  resolveAuthoritativeBlast,
} from '../combatAuthority';

describe('Server Combat Authority & Lag Compensation (Battle Mode Core)', () => {
  it('rewinds a fast-moving target (600px/s) by 120ms to register accurate shots and caps spoofed rewinds at 220ms', () => {
    const lag = new LagCompensator();
    const terrain = new PixelTerrain(1200, 600, 580, true);

    // Victim swings horizontally at 600 px/s from x=200 at t=1000ms -> x=440 at t=1400ms
    for (let t = 1000; t <= 1400; t += 20) {
      const x = 200 + ((t - 1000) / 1000) * 600;
      lag.recordPose('victim', t, x, 300, 600, 0, 10);
    }

    // At serverNowMs=1400, victim is at x=440, but shooter saw victim 120ms ago (t=1280 -> x=368)
    const hit = lag.validateHitscanShot({
      shooterId: 'shooter',
      origin: { x: 368, y: 120 },
      dir: { x: 0, y: 1 },
      maxRange: 400,
      clientViewTimeMs: 1280,
      serverNowMs: 1400,
      terrain,
    });
    expect(hit.hit).toBe(true);
    expect(hit.victimId).toBe('victim');
    expect(hit.rewindMs).toBe(120);

    // Anti-cheat: shooter claims view was 400ms ago (t=1000 -> x=200), but rewind is capped at 220ms (t=1180 -> x=308)
    const spoofed = lag.validateHitscanShot({
      shooterId: 'shooter',
      origin: { x: 200, y: 120 },
      dir: { x: 0, y: 1 },
      maxRange: 400,
      clientViewTimeMs: 1000,
      serverNowMs: 1400,
      terrain,
      maxRewindMs: 220,
    });
    expect(spoofed.hit).toBe(false);
    expect(spoofed.rewindMs).toBe(220);
  });

  it('enforces PixelTerrain wall occlusion and Favor-the-Defender invulnerability shield', () => {
    const lag = new LagCompensator();
    const terrain = new PixelTerrain(800, 500, 480, true);
    // Solid steel bunker wall at x=300..320 blocking line of sight
    terrain.fillRect(300, 100, 20, 300, TerrainMat.Steel);

    lag.recordPose('victim', 1000, 400, 250, 0, 0, 10, false);

    // Shot through steel wall must miss!
    const walled = lag.validateHitscanShot({
      shooterId: 'shooter',
      origin: { x: 200, y: 250 },
      dir: { x: 1, y: 0 },
      maxRange: 500,
      clientViewTimeMs: 1000,
      serverNowMs: 1000,
      terrain,
    });
    expect(walled.hit).toBe(false);
    expect(walled.hitPos.x).toBeLessThanOrEqual(302);

    // Open line of sight, but defender activated invulnerability shield before server tick
    lag.recordPose('victim', 1050, 400, 250, 0, 0, 10, true);
    const shielded = lag.validateHitscanShot({
      shooterId: 'shooter',
      origin: { x: 350, y: 250 },
      dir: { x: 1, y: 0 },
      maxRange: 200,
      clientViewTimeMs: 1000,
      serverNowMs: 1050,
      terrain,
    });
    expect(shielded.hit).toBe(false);
    expect(shielded.blockedByDefense).toBe(true);
    expect(shielded.victimId).toBe('victim');
  });

  it('resolves authoritative blast damage/knockback with terrain cover mitigation and tracks HP/respawn', () => {
    const terrain = new PixelTerrain(800, 500, 480, true);
    terrain.fillRect(340, 180, 20, 140, TerrainMat.Steel);

    const outcomes = resolveAuthoritativeBlast({
      center: { x: 300, y: 250 },
      radius: 50,
      maxDamage: 60,
      maxKnockback: 400,
      terrain,
      targets: [
        { playerId: 'open_target', x: 250, y: 250 },
        { playerId: 'covered_target', x: 380, y: 250 },
      ],
    });

    const openHit = outcomes.find((o) => o.playerId === 'open_target')!;
    const coverHit = outcomes.find((o) => o.playerId === 'covered_target')!;
    expect(openHit.occluded).toBe(false);
    expect(coverHit.occluded).toBe(true);
    expect(openHit.damage).toBeGreaterThan(coverHit.damage * 2);
    expect(openHit.dvx).toBeLessThan(0); // knocked left away from blast

    // Battle HP, spawn shield, kill credit & timed respawn
    const battle = new BattleAuthorityState({ maxHp: 100, respawnDelayMs: 2000, spawnShieldMs: 1000 });
    battle.registerPlayer('p1', 0);
    battle.registerPlayer('p2', 0);

    // Spawn shield blocks early damage at t=500ms
    expect(battle.applyDamage('p2', 'p1', 80, 500).appliedDamage).toBe(0);

    // After shield expires at t=1200ms -> fatal damage credits p1 with 1 kill
    const lethal = battle.applyDamage('p2', 'p1', 120, 1200);
    expect(lethal.killed).toBe(true);
    expect(battle.getStats('p1')!.kills).toBe(1);
    expect(battle.getStats('p2')!.deaths).toBe(1);
    expect(battle.getStats('p2')!.alive).toBe(false);

    // Respawn fires at t=3200ms with fresh HP and new spawn shield
    expect(battle.tickRespawns(3100)).toEqual([]);
    expect(battle.tickRespawns(3200)).toEqual(['p2']);
    expect(battle.getStats('p2')!.hp).toBe(100);
    expect(battle.isInvulnerable('p2', 3500)).toBe(true);
  });
});
