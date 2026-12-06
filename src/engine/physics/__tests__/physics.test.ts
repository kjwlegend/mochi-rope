import { describe, expect, it } from 'vitest';
import { buildSandboxCourse } from '../../../maps/SandboxMap';
import { PHYSICS_PRESETS, cloneConfig } from '../PhysicsConfig';
import { PixelTerrain, TerrainMat } from '../PixelTerrain';
import { RopeAnchor, updateRopeWrapping } from '../RopeWrapper';
import { WormBody, WormInputState } from '../WormBody';

const EMPTY_INPUT: WormInputState = {
  left: false,
  right: false,
  up: false,
  down: false,
  firePressed: false,
  forwardJumpPressed: false,
  highJumpPressed: false,
  backflipPressed: false,
};

describe('PixelTerrain', () => {
  it('raycasts solid walls accurately and preserves steel on carveCircle', () => {
    const terrain = new PixelTerrain(200, 200, 195, true);
    terrain.fillRect(80, 40, 20, 100, TerrainMat.Dirt);
    terrain.fillRect(120, 40, 20, 100, TerrainMat.Steel);

    const hit = terrain.raycast(10, 90, 180, 90);
    expect(hit.hit).toBe(true);
    expect(hit.px).toBe(80);
    expect(hit.mat).toBe(TerrainMat.Dirt);

    // Blast away the dirt wall and try blasting steel
    const destroyedDirt = terrain.carveCircle(90, 90, 30);
    expect(destroyedDirt).toBeGreaterThan(200);
    expect(terrain.isSolid(85, 90)).toBe(false);

    terrain.carveCircle(130, 90, 25);
    expect(terrain.getMat(130, 90)).toBe(TerrainMat.Steel);
  });

  it('computes smooth outward normals on flat floor and ceiling', () => {
    const terrain = new PixelTerrain(120, 120, 118, true);
    terrain.fillRect(0, 80, 120, 30, TerrainMat.Dirt); // floor
    terrain.fillRect(0, 0, 120, 25, TerrainMat.Dirt);  // ceiling

    const floorN = terrain.computeSurfaceNormal(60, 79, 5);
    expect(floorN.y).toBeLessThan(-0.95);
    expect(Math.abs(floorN.x)).toBeLessThan(0.1);

    const ceilN = terrain.computeSurfaceNormal(60, 26, 5);
    expect(ceilN.y).toBeGreaterThan(0.95);
  });
});

describe('RopeWrapper pixel corner wrapping & unwrapping', () => {
  it('wraps around a 90-degree rock corner and unwraps cleanly when swinging back', () => {
    const terrain = new PixelTerrain(300, 300, 295, true);
    // Horizontal ceiling from x=0..150, y=0..60 (corner at x=150, y=60)
    terrain.fillRect(0, 0, 150, 60, TerrainMat.Dirt);

    // Hook anchored on underside of ceiling at (90, 61)
    const anchors: RopeAnchor[] = [{ pos: { x: 90, y: 61 }, winding: 0 }];

    // Worm swings up and right around the corner (150, 60)
    const path = [
      { x: 145, y: 90 },
      { x: 162, y: 78 },
      { x: 175, y: 65 },
      { x: 185, y: 50 },
      { x: 190, y: 35 },
    ];

    for (let i = 1; i < path.length; i++) {
      const ok = updateRopeWrapping(terrain, anchors, path[i - 1], path[i]);
      expect(ok).toBe(true);
    }

    // Should have wrapped around the (150, 60) corner!
    expect(anchors.length).toBeGreaterThanOrEqual(2);
    const bend = anchors[1];
    expect(bend.pos.x).toBeGreaterThan(145);
    expect(bend.pos.x).toBeLessThan(156);
    expect(bend.pos.y).toBeGreaterThan(55);
    expect(bend.pos.y).toBeLessThan(65);
    expect(terrain.isSolid(bend.pos.x, bend.pos.y)).toBe(false);

    // Swing back below the ceiling corner -> should unwrap cleanly back to 1 anchor
    const returnPath = [
      { x: 190, y: 35 },
      { x: 184, y: 55 },
      { x: 175, y: 75 },
      { x: 160, y: 95 },
    ];
    for (let i = 1; i < returnPath.length; i++) {
      updateRopeWrapping(terrain, anchors, returnPath[i - 1], returnPath[i]);
    }
    expect(anchors.length).toBe(1);
  });

  it('detaches when explosion destroys terrain under root anchor', () => {
    const terrain = new PixelTerrain(200, 200, 195, true);
    terrain.fillRect(20, 20, 160, 30, TerrainMat.Dirt);
    const anchors: RopeAnchor[] = [{ pos: { x: 100, y: 51 }, winding: 0 }];

    expect(updateRopeWrapping(terrain, anchors, { x: 100, y: 120 }, { x: 102, y: 120 })).toBe(true);

    terrain.carveCircle(100, 45, 25);
    expect(updateRopeWrapping(terrain, anchors, { x: 102, y: 120 }, { x: 104, y: 120 })).toBe(false);
  });
});

describe('NinjaRope & WormBody kinematics', () => {
  it('enforces rigid inextensible rope length, active swing pumping, and reel-in whip boost', () => {
    const cfg = cloneConfig(PHYSICS_PRESETS.waClassic);
    const terrain = new PixelTerrain(600, 500, 495, true);
    terrain.fillRect(0, 0, 600, 40, TerrainMat.Dirt); // Solid ceiling

    const worm = new WormBody({ x: 300, y: 220 });
    worm.aimElevDeg = 90; // Shoot straight up at ceiling

    // Fire rope straight up
    worm.step(1 / 120, { ...EMPTY_INPUT, firePressed: true }, terrain, cfg);
    for (let i = 0; i < 40; i++) {
      worm.step(1 / 120, EMPTY_INPUT, terrain, cfg);
      if (worm.rope.state === 'attached') break;
    }
    expect(worm.rope.state).toBe('attached');

    const initialLength = worm.rope.totalLength;
    const pivot = worm.rope.activePivot!;

    // Pump right for 0.8s -> should gain significant speed while NEVER stretching beyond totalLength
    for (let i = 0; i < 96; i++) {
      worm.step(1 / 120, { ...EMPTY_INPUT, right: true }, terrain, cfg);
      const d = Math.hypot(worm.pos.x - pivot.x, worm.pos.y - pivot.y);
      expect(d).toBeLessThanOrEqual(initialLength + 0.75);
    }

    const speedBeforeReel = Math.hypot(worm.vel.x, worm.vel.y);
    expect(speedBeforeReel).toBeGreaterThan(150);

    // Reel in while swinging -> totalLength shrinks cleanly
    for (let i = 0; i < 36; i++) {
      worm.step(1 / 120, { ...EMPTY_INPUT, up: true, right: true }, terrain, cfg);
    }
    expect(worm.rope.totalLength).toBeLessThan(initialLength - 50);

    // Detach with Space while holding Up (reeling in) -> carries upward reel launch & keeps aim locked at 45°!
    const preDetachVy = worm.vel.y;
    const preDetachSpeed = Math.hypot(worm.vel.x, worm.vel.y);
    worm.step(1 / 120, { ...EMPTY_INPUT, up: true, firePressed: true }, terrain, cfg);
    expect(worm.rope.state).toBe('idle');
    expect(worm.locomotion).toBe('rope_roll');
    // Upward reel-in launch + detach pop boosts upward velocity & overall launch speed
    expect(worm.vel.y).toBeLessThan(preDetachVy - 40);
    expect(Math.hypot(worm.vel.x, worm.vel.y)).toBeGreaterThan(preDetachSpeed);

    // Keeping Up held for 12 more frames right after release must NOT hijack the 45° mid-air shot angle!
    for (let i = 0; i < 12; i++) {
      worm.step(1 / 120, { ...EMPTY_INPUT, up: true }, terrain, cfg);
    }
    expect(worm.aimElevDeg).toBe(45);
  });

  it('launches strongly upward when releasing Space while reeling straight up from dead hang', () => {
    const cfg = cloneConfig(PHYSICS_PRESETS.waClassic);
    const terrain = new PixelTerrain(400, 400, 395, true);
    terrain.fillRect(0, 0, 400, 40, TerrainMat.Dirt);

    const worm = new WormBody({ x: 200, y: 240 });
    worm.aimElevDeg = 90;
    worm.step(1 / 120, { ...EMPTY_INPUT, firePressed: true }, terrain, cfg);
    for (let i = 0; i < 30; i++) {
      worm.step(1 / 120, EMPTY_INPUT, terrain, cfg);
      if (worm.rope.state === 'attached') break;
    }
    expect(worm.rope.state).toBe('attached');

    // Reel straight up for 0.25s then press Space to launch upward!
    for (let i = 0; i < 30; i++) {
      worm.step(1 / 120, { ...EMPTY_INPUT, up: true }, terrain, cfg);
    }
    worm.step(1 / 120, { ...EMPTY_INPUT, up: true, firePressed: true }, terrain, cfg);
    expect(worm.rope.state).toBe('idle');
    expect(worm.vel.y).toBeLessThan(-135);
  });

  it('hooks immediately onto the Sandbox Zone 1 ceiling arch from START at default 45° aim', () => {
    const cfg = cloneConfig(PHYSICS_PRESETS.waClassic);
    const course = buildSandboxCourse(true);
    const worm = new WormBody(course.spawn);

    // Let worm settle onto Start platform for 25 substeps (~0.2s)
    for (let i = 0; i < 25; i++) {
      worm.step(1 / 120, EMPTY_INPUT, course.terrain, cfg);
    }
    expect(worm.locomotion).toBe('ground');

    // Press Space once from START at default 45° aim -> must hook within 0.35s!
    worm.step(1 / 120, { ...EMPTY_INPUT, firePressed: true }, course.terrain, cfg);
    for (let i = 0; i < 42; i++) {
      worm.step(1 / 120, EMPTY_INPUT, course.terrain, cfg);
      if (worm.rope.state === 'attached') break;
    }
    expect(worm.rope.state).toBe('attached');
    expect(worm.rope.totalLength).toBeLessThan(cfg.maxRopeLength);
    expect(worm.rope.totalLength).toBeGreaterThan(180);
  });

  it('bounces strongly off walls while ON rope (with upward kick) yet lands calmly OFF rope', () => {
    const cfg = cloneConfig(PHYSICS_PRESETS.waClassic);
    const terrain = new PixelTerrain(400, 400, 395, true);
    terrain.fillRect(0, 0, 400, 30, TerrainMat.Dirt);   // ceiling
    terrain.fillRect(260, 30, 40, 320, TerrainMat.Dirt); // vertical wall on right

    // 1. ON ROPE slamming into right wall at 300 px/s -> strong elastic rebound + upward lift!
    const wormRope = new WormBody({ x: 249, y: 180 });
    wormRope.rope.state = 'attached';
    wormRope.rope.anchors = [{ pos: { x: 180, y: 31 }, winding: 0 }];
    wormRope.rope.totalLength = 220;
    wormRope.locomotion = 'rope';
    wormRope.vel = { x: 300, y: 0 };

    wormRope.step(1 / 120, EMPTY_INPUT, terrain, cfg);
    wormRope.step(1 / 120, EMPTY_INPUT, terrain, cfg);
    expect(wormRope.vel.x).toBeLessThan(-220); // Strong wall rebound!
    expect(wormRope.vel.y).toBeLessThan(-25);  // Classic upward wall-kick!

    // 2. OFF ROPE (rope_roll) hitting same right wall at 300 px/s -> calm controlled rebound!
    const wormFree = new WormBody({ x: 249, y: 180 });
    wormFree.locomotion = 'rope_roll';
    wormFree.vel = { x: 300, y: 0 };

    wormFree.step(1 / 120, EMPTY_INPUT, terrain, cfg);
    wormFree.step(1 / 120, EMPTY_INPUT, terrain, cfg);
    expect(wormFree.vel.x).toBeLessThan(0);
    expect(Math.abs(wormFree.vel.x)).toBeLessThan(125); // Calm, not superball!
  });

  it('supports Hold-to-Rope mode: holding shoots & stays latched, releasing forces retraction even mid-flight or when latched on wall', () => {
    const cfg = cloneConfig(PHYSICS_PRESETS.waClassic);
    const terrain = new PixelTerrain(600, 500, 495, true);
    terrain.fillRect(0, 0, 600, 40, TerrainMat.Dirt); // Solid ceiling

    const worm = new WormBody({ x: 300, y: 260 });
    worm.aimElevDeg = 90;

    // 1. Press & hold Space -> rope shoots upward
    worm.step(
      1 / 120,
      { ...EMPTY_INPUT, ropeMode: 'hold', firePressed: true, fireHeld: true },
      terrain,
      cfg
    );
    expect(worm.rope.state).toBe('shooting');

    // Keep holding for 3 substeps (still mid-flight, hasn't reached y=40 yet)
    for (let i = 0; i < 3; i++) {
      worm.step(1 / 120, { ...EMPTY_INPUT, ropeMode: 'hold', fireHeld: true }, terrain, cfg);
    }
    expect(worm.rope.state).toBe('shooting');

    // Release Space mid-flight -> must IMMEDIATELY start retracting and never latch!
    worm.step(1 / 120, { ...EMPTY_INPUT, ropeMode: 'hold', fireHeld: false }, terrain, cfg);
    expect(worm.rope.state).toBe('retracting');
    for (let i = 0; i < 30; i++) {
      worm.step(1 / 120, { ...EMPTY_INPUT, ropeMode: 'hold', fireHeld: false }, terrain, cfg);
      expect(worm.rope.state).not.toBe('attached');
    }
    expect(worm.rope.state).toBe('idle');

    // 2. Press & hold Space until hooked onto ceiling
    worm.pos = { x: 300, y: 240 };
    worm.vel = { x: 0, y: 0 };
    worm.aimElevDeg = 90;
    let detachCount = 0;
    const events = { onDetach: () => detachCount++ };

    worm.step(
      1 / 120,
      { ...EMPTY_INPUT, ropeMode: 'hold', firePressed: true, fireHeld: true },
      terrain,
      cfg,
      events
    );
    for (let i = 0; i < 35; i++) {
      worm.step(1 / 120, { ...EMPTY_INPUT, ropeMode: 'hold', fireHeld: true }, terrain, cfg, events);
      if (worm.rope.state === 'attached') break;
    }
    expect(worm.rope.state).toBe('attached');

    // Reel in while still holding Space -> stays attached
    for (let i = 0; i < 20; i++) {
      worm.step(
        1 / 120,
        { ...EMPTY_INPUT, up: true, ropeMode: 'hold', fireHeld: true },
        terrain,
        cfg,
        events
      );
    }
    expect(worm.rope.state).toBe('attached');

    // Release Space while latched on wall -> forces immediate detach + visual retraction + reel launch boost!
    worm.step(
      1 / 120,
      { ...EMPTY_INPUT, up: true, ropeMode: 'hold', fireHeld: false },
      terrain,
      cfg,
      events
    );
    expect(detachCount).toBe(1);
    expect(worm.locomotion).toBe('rope_roll');
    expect(worm.rope.state).toBe('retracting');
    expect(worm.vel.y).toBeLessThan(-100);
    expect(worm.aimElevDeg).toBe(45);

    // 3. Pressing & holding Space immediately during visual retraction fires a fresh rope with 0ms delay!
    worm.step(
      1 / 120,
      { ...EMPTY_INPUT, ropeMode: 'hold', firePressed: true, fireHeld: true },
      terrain,
      cfg,
      events
    );
    expect(worm.rope.state).toBe('shooting');

    // 4. Missing into open sky while keeping Space held does NOT auto-spam re-fire
    const emptySky = new PixelTerrain(600, 500, 495, true);
    const skyWorm = new WormBody({ x: 300, y: 260 });
    skyWorm.aimElevDeg = 90;
    skyWorm.step(
      1 / 120,
      { ...EMPTY_INPUT, ropeMode: 'hold', firePressed: true, fireHeld: true },
      emptySky,
      cfg
    );
    for (let i = 0; i < 80; i++) {
      skyWorm.step(1 / 120, { ...EMPTY_INPUT, ropeMode: 'hold', fireHeld: true }, emptySky, cfg);
    }
    expect(skyWorm.rope.state).toBe('idle');
  });
});
