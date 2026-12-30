import { Vec2, clamp } from '../math/Vec2';

/**
 * Smooth velocity look-ahead camera with explosion shake & zoom support.
 */
export class Camera {
  x = 0;
  y = 0;
  baseZoom = 1.0;
  zoom = 1.0;
  private shakeMag = 0;

  static computeViewportScale(viewW: number, viewH: number): number {
    if (viewW <= 0 || viewH <= 0) return 1.0;
    if (viewH > viewW && viewW < 640) {
      // Portrait handheld: show generous horizontal swing look-ahead (~760-800 world px)
      return clamp(viewW / 760, 0.5, 0.72);
    }
    return clamp(Math.min(viewH / 640, viewW / 1060), 0.56, 1.0);
  }

  snapTo(pos: Vec2, viewW = 1280, viewH = 800): void {
    this.x = pos.x;
    this.y = pos.y;
    this.zoom = this.baseZoom * Camera.computeViewportScale(viewW, viewH);
  }

  addShake(amount: number): void {
    this.shakeMag = Math.min(18, Math.max(this.shakeMag, amount));
  }

  adjustZoom(delta: number): void {
    this.baseZoom = clamp(this.baseZoom + delta, 0.68, 1.42);
  }

  /** Near outer walls, a right-to-left start can sit behind Retry, and a
   * landing near the waterline can disappear beneath the thumb buttons.
   * Move the framing only by the amount the player overlaps a control zone. */
  keepClearOfControls(pos: Vec2, w: number, h: number,
    safe: { top: number; right: number; bottom: number; left: number }) {
    if (w <= 0 || h <= 0) return;
    const portrait = h > w;
    const left = portrait ? 35 : Math.min(158 + safe.left, w * 0.36);
    const right = w - (portrait ? 35 : Math.min(226 + safe.right, w * 0.44));
    const top = Math.min(h * 0.4, (portrait ? 130 : 75) + safe.top);
    const bottom = h - Math.min((portrait ? 220 : 112) + safe.bottom, h * 0.44);
    const px = w / 2 + (pos.x - this.x) * this.zoom;
    const py = h / 2 + (pos.y - this.y) * this.zoom;
    this.x += (px - clamp(px, left, right)) / this.zoom;
    this.y += (py - clamp(py, top, bottom)) / this.zoom;
  }

  update(
    dt: number,
    targetPos: Vec2,
    targetVel: Vec2,
    worldW: number,
    worldH: number,
    viewW: number,
    viewH: number,
    titleMode = false
  ): void {
    // Dynamic speed-reactive zoom + responsive viewport auto-fit so mobile landscape
    // sees the same generous forward cavern view as desktop monitors!
    const viewportFit = Camera.computeViewportScale(viewW, viewH);
    const speed = Math.hypot(targetVel.x, targetVel.y);
    const speedPull = titleMode ? -0.1 : clamp((speed - 360) / 3000, 0, 0.11);
    const desiredZoom = clamp(this.baseZoom * viewportFit * (1 - speedPull), 0.48, 1.48);
    const zoomSmooth = 1 - Math.exp(-3.6 * dt);
    this.zoom += (desiredZoom - this.zoom) * zoomSmooth;

    // Crisp, steady tracking with subtle look-ahead (zero swing whiplash)
    const isPortraitPlay = !titleMode && viewH > viewW && viewW < 640;
    const lookX = titleMode ? 110 : clamp(targetVel.x * 0.11, -90, 90);
    const lookY = titleMode ? -35 : clamp(targetVel.y * 0.08, -70, 70) + (isPortraitPlay ? 48 : 0);

    const desiredX = targetPos.x + lookX;
    const desiredY = targetPos.y + lookY;

    const smooth = 1 - Math.exp(-(titleMode ? 4.0 : 10.5) * dt);
    this.x += (desiredX - this.x) * smooth;
    this.y += (desiredY - this.y) * smooth;

    // Clamp softly to world bounds (with small sky/water margin)
    const halfW = viewW / (2 * this.zoom);
    const halfH = viewH / (2 * this.zoom);

    if (worldW > halfW * 2) {
      this.x = clamp(this.x, halfW - 40, worldW - halfW + 40);
    } else {
      this.x = worldW / 2;
    }

    if (worldH > halfH * 2) {
      this.y = clamp(this.y, halfH - 80, worldH - halfH + 30);
    } else {
      this.y = worldH / 2;
    }

    if (this.shakeMag > 0.1) {
      this.shakeMag *= Math.exp(-14 * dt);
    } else {
      this.shakeMag = 0;
    }
  }

  getShakeOffset(): Vec2 {
    if (this.shakeMag <= 0.1) return { x: 0, y: 0 };
    return {
      x: (Math.random() * 2 - 1) * this.shakeMag,
      y: (Math.random() * 2 - 1) * this.shakeMag,
    };
  }
}
