import { moverPose, type Mover, type MoverPose, type SkyField, type Wind, type WindBend } from '../../game/SkyMechanics';

type Context = CanvasRenderingContext2D;
const TAU = Math.PI * 2;
const ink = '#121628';
const brass = '#ffce65';

export interface SkyView {
  left: number;
  top: number;
  right: number;
  bottom: number;
}

function outside(v: SkyView, x: number, y: number, rx: number, ry = rx) {
  return x < v.left - rx || x > v.right + rx || y < v.top - ry || y > v.bottom + ry;
}

function disc(ctx: Context, x: number, y: number, r: number, color: string) {
  ctx.fillStyle = color;
  ctx.beginPath();
  ctx.arc(x, y, r, 0, TAU);
  ctx.fill();
}

function stroke(ctx: Context, width: number, color: string) {
  ctx.lineWidth = width;
  ctx.strokeStyle = color;
  ctx.stroke();
}

function segment(ctx: Context, x1: number, y1: number, x2: number, y2: number) {
  ctx.beginPath();
  ctx.moveTo(x1, y1);
  ctx.lineTo(x2, y2);
}

/** Long strokes travel parallel to the force, including diagonal crosswinds. */
function current(ctx: Context, w: Wind, t: number) {
  ctx.save();
  ctx.translate(w.x + w.w / 2, w.y + w.h / 2);
  ctx.beginPath();
  ctx.roundRect(-w.w / 2, -w.h / 2, w.w, w.h, Math.min(48, w.w / 5, w.h / 5));
  ctx.clip();
  const a = Math.atan2(w.ay, w.ax);
  const c = Math.abs(Math.cos(a)), s = Math.abs(Math.sin(a));
  const across = w.w * s + w.h * c;
  const length = w.w * c + w.h * s;
  const speed = Math.min(320, Math.hypot(w.ax, w.ay) / 5);
  ctx.rotate(a);
  const stream = ctx.createLinearGradient(0, -across / 2, 0, across / 2);
  stream.addColorStop(0, 'rgba(45,226,255,0)');
  stream.addColorStop(0.5, 'rgba(75,247,245,0.17)');
  stream.addColorStop(1, 'rgba(45,226,255,0)');
  ctx.fillStyle = stream;
  ctx.fillRect(-length / 2, -across / 2, length, across);

  // Offset each lane and each pair of feathers to avoid a marching grid of arrows.
  const lanes = Math.max(3, Math.round(across / 45));
  ctx.lineCap = ctx.lineJoin = 'round';
  for (let i = 0; i < lanes; i++) {
    const speedFactor = 0.62 + ((i * 7) % 11) / 28;
    const step = 131 + (i * 41) % 54;
    const offset = (t * speed * speedFactor + i * 97) % step;
    const y = ((i + 0.5) / lanes - 0.5) * across;
    for (let x = offset - length / 2; x < length / 2 + 90; x += step) {
      const size = 20 + (i * 23) % 54;
      const swing = 5 * Math.sin(i * 7 + t * 2.5);
      ctx.beginPath();
      ctx.moveTo(x - size, y + swing);
      ctx.quadraticCurveTo(x - size / 2, y, x, y);
      stroke(ctx, 2.2, 'rgba(150,252,255,.43)');
      segment(ctx, x + 7, y, x + 14, y);
      stroke(ctx, 2.5, 'rgba(218,255,255,.69)');
    }
  }
  const gap = 164;
  for (let x = (t * 64) % gap - length / 2; x < length / 2; x += gap) {
    ctx.beginPath();
    for (const dx of [0, 13]) {
      ctx.moveTo(x + dx - 8, -12);
      ctx.lineTo(x + dx, 0);
      ctx.lineTo(x + dx - 8, 12);
    }
    stroke(ctx, 8, 'rgba(21,126,158,.45)');
    stroke(ctx, 3.5, 'rgba(193,255,248,.93)');
  }
  ctx.restore();
}

function curvedCurrent(ctx: Context, b: WindBend, t: number) {
  const { radius: r, halfWidth: h, sweep } = b;
  const length = r * Math.abs(sweep);
  ctx.save();
  ctx.translate(b.x, b.y);
  ctx.rotate(b.start);
  if (sweep < 0) ctx.scale(1, -1);
  const fill = ctx.createRadialGradient(0, 0, r - h, 0, 0, r + h);
  fill.addColorStop(0, 'rgba(56,225,247,0)');
  fill.addColorStop(0.5, 'rgba(80,240,211,0.25)');
  fill.addColorStop(1, 'rgba(56,225,247,0)');
  ctx.beginPath();
  ctx.arc(0, 0, r, 0, Math.abs(sweep));
  ctx.lineWidth = 2 * h;
  ctx.strokeStyle = fill;
  ctx.stroke();
  ctx.lineCap = ctx.lineJoin = 'round';
  for (let lane = -2; lane <= 2; lane++) {
    const radius = r + lane * h * 0.34;
    const step = lane ? 125 : 155;
    const speed = lane ? 142 + 23 * lane : 74;
    for (let s = (t * speed + (lane + 2) * 73) % step; s < length; s += step) {
      ctx.globalAlpha = Math.min(1, s / 44, (length - s) / 44);
      ctx.beginPath();
      if (lane) {
        ctx.arc(0, 0, radius, Math.max(0, (s - 42 - lane * 7) / r), s / r);
        stroke(ctx, 2.3, 'rgba(157,255,248,.65)');
      } else {
        ctx.save();
        ctx.rotate(s / r);
        for (const dy of [0, 12]) {
          ctx.moveTo(r - 13, dy - 8);
          ctx.lineTo(r, dy);
          ctx.lineTo(r + 13, dy - 8);
        }
        stroke(ctx, 8, 'rgba(21,116,158,.52)');
        stroke(ctx, 3.5, '#c5fff6');
        ctx.restore();
      }
    }
  }
  ctx.restore();
}

function rivet(ctx: Context, x: number, y: number, r: number) {
  disc(ctx, x, y, r, ink);
  disc(ctx, x, y, r * 0.72, '#b56e39');
  disc(ctx, x, y - 1, r * 0.51, '#ffdf82');
  segment(ctx, x - r * 0.25, y + r * 0.2, x + r * 0.25, y - r * 0.2);
  stroke(ctx, Math.max(1.3, r * 0.21), '#71382d');
}

/** The instrument lines are scenery. Only the orange drum or bar is solid. */
function track(ctx: Context, m: Mover, p: MoverPose) {
  const { x, y } = m;
  ctx.beginPath();
  switch (m.kind) {
    case 'rail':
      ctx.moveTo(x - m.dx, y - m.dy);
      ctx.lineTo(x + m.dx, y + m.dy);
      break;
    case 'bob':
      ctx.arc(x, y, m.length, Math.PI / 2 - m.swing, Math.PI / 2 + m.swing);
      break;
    case 'orbit':
      ctx.ellipse(x, y, m.rx, m.ry, 0, 0, TAU);
      break;
    case 'weave':
      for (let i = 0; i <= 64; i++) {
        const knot = moverPose(m, m.period * (i / 64 - m.phase));
        ctx.lineTo(knot.x, knot.y);
      }
      break;
    case 'rotor':
      ctx.arc(x, y, m.length, 0, TAU);
      break;
  }
  stroke(ctx, 4, 'rgba(32,16,44,.32)');
  ctx.setLineDash([5, 10]);
  stroke(ctx, 2.3, 'rgba(255,195,129,.69)');
  ctx.setLineDash([]);
  if (m.kind === 'rail') {
    rivet(ctx, x - m.dx, y - m.dy, 8);
    rivet(ctx, x + m.dx, y + m.dy, 8);
  } else if (m.kind === 'bob') {
    segment(ctx, x, y, p.x, p.y);
    stroke(ctx, 6, 'rgba(32,16,44,.8)');
    stroke(ctx, 3, '#c27a58');
    ctx.setLineDash([3, 10]);
    stroke(ctx, 3, '#ffe2a0');
    ctx.setLineDash([]);
    rivet(ctx, x, y, 13);
  }
}

export function drawSkyTracks(ctx: Context, field: SkyField, v: SkyView, seconds: number, time: number) {
  ctx.save();
  for (const b of field.bends ?? []) {
    if (!outside(v, b.x, b.y, b.radius + b.halfWidth)) curvedCurrent(ctx, b, time);
  }
  for (const w of field.winds) {
    if (!outside(v, w.x + w.w / 2, w.y + w.h / 2, w.w / 2, w.h / 2)) current(ctx, w, time);
  }
  ctx.lineCap = 'round';
  for (const m of field.movers) {
    const span = m.kind === 'orbit' || m.kind === 'weave' ? Math.max(m.rx, m.ry)
      : m.kind === 'rail' ? Math.max(Math.abs(m.dx), Math.abs(m.dy)) : m.length;
    if (!outside(v, m.x, m.y, span + 20)) track(ctx, m, moverPose(m, seconds));
  }
  ctx.restore();
}

// Steel grapples resemble fixed rope spools. A cyan inner dial stays visible
// against both very light ice and near-black space.
function spool(ctx: Context, x: number, y: number, radius: number, accent: string) {
  ctx.save();
  ctx.translate(x, y);
  ctx.scale(radius / 32, radius / 32);
  disc(ctx, 0, 0, 33, ink);
  disc(ctx, 0, 0, 30, '#3c566f');
  disc(ctx, 0, -2, 28, '#afcede');
  disc(ctx, 0, 0, 24, '#13293e');
  ctx.beginPath();
  ctx.arc(0, 0, 29, 3.5, 5.1);
  stroke(ctx, 2.5, '#fff9d3');
  for (let i = 0; i < 4; i++) {
    ctx.rotate(TAU / 4);
    ctx.beginPath();
    ctx.arc(0, 0, 19, 0.15, Math.PI / 2 - 0.15);
    stroke(ctx, 4, accent);
    disc(ctx, 0, 26, 2.6, '#283749');
  }
  disc(ctx, 0, 0, 13, '#577da0');
  disc(ctx, 0, -1, 11, '#def7f6');
  disc(ctx, 0, 0, 6, ink);
  ctx.restore();
}

function spring(ctx: Context, x: number, r: number) {
  disc(ctx, x, 0, r, ink);
  disc(ctx, x, 0, r * 0.89, '#9e3650');
  disc(ctx, x, -r * 0.07, r * 0.8, '#ff6650');
  ctx.beginPath();
  ctx.arc(x, 0, r * 0.83, -2.72, -0.87);
  stroke(ctx, r * 0.09, '#ffe596');
  disc(ctx, x, 0, r * 0.6, '#602746');
  disc(ctx, x, 0, r * 0.5, brass);
  disc(ctx, x, 0, r * 0.36, '#45243b');
  ctx.fillStyle = '#ffedbb';
  ctx.beginPath();
  ctx.moveTo(x, -0.26 * r);
  ctx.lineTo(x + 0.21 * r, 0);
  ctx.lineTo(x, 0.26 * r);
  ctx.lineTo(x - 0.21 * r, 0);
  ctx.closePath();
  ctx.fill();
}

function bumper(ctx: Context, p: MoverPose) {
  const r = p.radius, half = Math.hypot(p.hx, p.hy);
  ctx.save();
  ctx.translate(p.x, p.y);
  if (half === 0) {
    spring(ctx, 0, r);
  } else {
    ctx.rotate(Math.atan2(p.hy, p.hx));
    segment(ctx, -half, 0, half, 0);
    stroke(ctx, 2 * r, ink);
    stroke(ctx, 2 * r - 6, '#aa3547');
    segment(ctx, -half, -3, half, -3);
    stroke(ctx, 2 * r - 13, '#ff624b');
    segment(ctx, -half, 0, half, 0);
    stroke(ctx, r * 1.14, '#562239');
    for (let dx = -half + r; dx < half - r; dx += 24) {
      segment(ctx, dx + 5, -r * 0.34, dx - 5, r * 0.34);
      stroke(ctx, 9, '#ffbc59');
    }
    segment(ctx, -half, -r + 5, half, -r + 5);
    stroke(ctx, 3, '#ffde88');
    spring(ctx, -half, r);
    spring(ctx, half, r);
    if (p.spin) rivet(ctx, 0, 0, r * 0.87);
  }
  ctx.restore();
}

export function drawSkyBodies(ctx: Context, field: SkyField, v: SkyView, seconds: number, accent: string) {
  ctx.save();
  ctx.lineCap = 'round';
  for (const pin of field.pins) {
    if (!outside(v, pin.x, pin.y, pin.radius)) spool(ctx, pin.x, pin.y, pin.radius, accent);
  }
  for (const m of field.movers) {
    const p = moverPose(m, seconds);
    if (!outside(v, p.x, p.y, Math.abs(p.hx) + p.radius, Math.abs(p.hy) + p.radius)) bumper(ctx, p);
  }
  ctx.restore();
}

/** Used by the live minimap and the static course picker at race time zero. */
export function drawSkyMap(ctx: Context, field: SkyField, seconds: number,
  x: number, y: number, sx: number, sy: number) {
  ctx.save();
  ctx.fillStyle = 'rgba(83,239,253,.23)';
  for (const w of field.winds) ctx.fillRect(x + w.x * sx, y + w.y * sy, w.w * sx, w.h * sy);
  for (const b of field.bends ?? []) {
    ctx.save();
    ctx.translate(x + b.x * sx, y + b.y * sy);
    ctx.scale(sx, sy);
    ctx.beginPath();
    ctx.arc(0, 0, b.radius, b.start, b.start + b.sweep, b.sweep < 0);
    stroke(ctx, 2 * b.halfWidth, 'rgba(98,255,217,.29)');
    ctx.restore();
  }
  for (const p of field.pins) disc(ctx, x + p.x * sx, y + p.y * sy, Math.max(0.9, p.radius * sx), '#a2f7fb');
  ctx.lineCap = 'round';
  for (const m of field.movers) {
    const p = moverPose(m, seconds);
    const r = Math.max(1.6, p.radius * sy);
    if (!p.hx && !p.hy) disc(ctx, x + p.x * sx, y + p.y * sy, r, '#ff8568');
    else {
      segment(ctx, x + (p.x - p.hx) * sx, y + (p.y - p.hy) * sy,
        x + (p.x + p.hx) * sx, y + (p.y + p.hy) * sy);
      stroke(ctx, r * 2, '#ff8568');
    }
  }
  ctx.restore();
}
