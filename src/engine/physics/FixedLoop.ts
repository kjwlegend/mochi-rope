/**
 * Deterministic 120Hz fixed-timestep accumulator loop decoupled from display refresh rate.
 */
export class FixedLoop {
  readonly fixedDt: number;
  private rafId: number | null = null;
  private lastTime = 0;
  private accumulator = 0;
  private running = false;

  constructor(
    hz: number,
    private readonly onStep: (dt: number) => void,
    private readonly onRender: (alpha: number, frameDt: number) => void
  ) {
    this.fixedDt = 1 / hz;
  }

  start(): void {
    if (this.running) return;
    this.running = true;
    this.lastTime = performance.now();
    this.accumulator = 0;
    this.rafId = requestAnimationFrame(this.tick);
  }

  stop(): void {
    this.running = false;
    if (this.rafId !== null) {
      cancelAnimationFrame(this.rafId);
      this.rafId = null;
    }
  }

  private tick = (now: number): void => {
    if (!this.running) return;

    let frameDt = (now - this.lastTime) / 1000;
    this.lastTime = now;

    // Prevent spiral of death on tab switch or lag spike
    if (frameDt > 0.05) frameDt = 0.05;
    if (frameDt < 0) frameDt = 0;

    this.accumulator += frameDt;

    let substeps = 0;
    while (this.accumulator >= this.fixedDt && substeps < 12) {
      this.onStep(this.fixedDt);
      this.accumulator -= this.fixedDt;
      substeps++;
    }

    const alpha = this.accumulator / this.fixedDt;
    this.onRender(alpha, frameDt);

    this.rafId = requestAnimationFrame(this.tick);
  };
}
