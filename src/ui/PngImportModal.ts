import { PixelTerrain } from '../engine/physics/PixelTerrain';
import { onLocaleChange, t } from '../i18n/i18n';
import {
  CustomPngBlueprint,
  findAutoStartAndFinish,
  snapToNearestAir,
} from '../maps/PngMapLoader';

type PlaceTool = 'spawn' | 'checkpoint' | 'finish';

export class PngImportModal {
  private root: HTMLElement;
  private titleEl: HTMLElement;
  private previewCanvas: HTMLCanvasElement;
  private toolBtns: NodeListOf<HTMLButtonElement>;
  private chkGrenades: HTMLInputElement;
  private btnClearCps: HTMLButtonElement;
  private btnAutoPlace: HTMLButtonElement;
  private btnStart: HTMLButtonElement;
  private btnCancel: HTMLButtonElement;
  private hintEl: HTMLElement;

  private bp: CustomPngBlueprint | null = null;
  private tempTerrain: PixelTerrain | null = null;
  private activeTool: PlaceTool = 'spawn';
  visible = false;

  constructor(private readonly onConfirm: (bp: CustomPngBlueprint) => void) {
    this.root = document.getElementById('png-modal')!;
    this.titleEl = document.getElementById('png-modal-title')!;
    this.previewCanvas = document.getElementById('png-preview-canvas') as HTMLCanvasElement;
    this.toolBtns = document.querySelectorAll<HTMLButtonElement>('.png-tool-btn');
    this.chkGrenades = document.getElementById('png-allow-grenades') as HTMLInputElement;
    this.btnClearCps = document.getElementById('btn-png-clear-cp') as HTMLButtonElement;
    this.btnAutoPlace = document.getElementById('btn-png-auto') as HTMLButtonElement;
    this.btnStart = document.getElementById('btn-png-start') as HTMLButtonElement;
    this.btnCancel = document.getElementById('btn-png-cancel') as HTMLButtonElement;
    this.hintEl = document.getElementById('png-place-hint')!;

    this.bindEvents();
    onLocaleChange(() => {
      if (this.visible && this.bp) {
        this.titleEl.textContent = t('pngTitleWithSize', {
          name: this.bp.name,
          w: this.bp.width,
          h: this.bp.height,
        });
        this.setTool(this.activeTool);
      }
    });
  }

  private bindEvents(): void {
    this.toolBtns.forEach((btn) => {
      btn.addEventListener('click', () => {
        this.setTool(btn.dataset.tool as PlaceTool);
        btn.blur();
      });
    });

    this.previewCanvas.addEventListener('click', (e) => {
      if (!this.bp || !this.tempTerrain) return;
      const rect = this.previewCanvas.getBoundingClientRect();
      const nx = (e.clientX - rect.left) / rect.width;
      const ny = (e.clientY - rect.top) / rect.height;
      const rawPt = {
        x: nx * this.bp.width,
        y: ny * this.bp.height,
      };
      const safe = snapToNearestAir(this.tempTerrain, rawPt);

      if (this.activeTool === 'spawn') {
        this.bp.spawn = safe;
        this.setTool('finish');
      } else if (this.activeTool === 'finish') {
        this.bp.finishPos = safe;
      } else {
        if (this.bp.checkpoints.length < 8) {
          this.bp.checkpoints.push(safe);
        }
      }
      this.renderPreview();
    });

    this.btnClearCps.addEventListener('click', () => {
      if (this.bp) {
        this.bp.checkpoints = [];
        this.renderPreview();
      }
      this.btnClearCps.blur();
    });

    this.btnAutoPlace.addEventListener('click', () => {
      if (this.bp && this.tempTerrain) {
        const auto = findAutoStartAndFinish(this.tempTerrain);
        this.bp.spawn = auto.spawn;
        this.bp.finishPos = auto.finishPos;
        this.renderPreview();
      }
      this.btnAutoPlace.blur();
    });

    this.btnStart.addEventListener('click', () => {
      if (this.bp) {
        this.bp.allowGrenades = this.chkGrenades.checked;
        const confirmed = this.bp;
        this.hide();
        this.onConfirm(confirmed);
      }
      this.btnStart.blur();
    });

    this.btnCancel.addEventListener('click', () => {
      this.hide();
      this.btnCancel.blur();
    });
  }

  open(bp: CustomPngBlueprint): void {
    this.bp = bp;
    this.tempTerrain = new PixelTerrain(bp.width, bp.height, bp.waterLevel, true);
    this.tempTerrain.loadFromRgba(bp.rgba, null);
    this.visible = true;

    this.titleEl.textContent = t('pngTitleWithSize', {
      name: bp.name,
      w: bp.width,
      h: bp.height,
    });
    this.chkGrenades.checked = bp.allowGrenades;
    this.setTool('spawn');
    this.root.classList.remove('hidden');
    this.renderPreview();
  }

  hide(): void {
    this.visible = false;
    this.root.classList.add('hidden');
  }

  private setTool(tool: PlaceTool): void {
    this.activeTool = tool;
    this.toolBtns.forEach((b) => {
      b.classList.toggle('active', b.dataset.tool === tool);
    });
    if (tool === 'spawn') {
      this.hintEl.textContent = t('pngHintSpawn');
    } else if (tool === 'finish') {
      this.hintEl.textContent = t('pngHintFinish');
    } else {
      this.hintEl.textContent = t('pngHintCp');
    }
  }

  private renderPreview(): void {
    if (!this.bp) return;
    const bp = this.bp;
    const maxW = 740;
    const maxH = 390;
    const scale = Math.min(maxW / bp.width, maxH / bp.height);
    const cw = Math.max(240, Math.round(bp.width * scale));
    const ch = Math.max(140, Math.round(bp.height * scale));
    this.previewCanvas.width = cw;
    this.previewCanvas.height = ch;

    const ctx = this.previewCanvas.getContext('2d');
    if (!ctx) return;

    // Cavern backdrop
    const grad = ctx.createLinearGradient(0, 0, 0, ch);
    grad.addColorStop(0, '#0f223d');
    grad.addColorStop(1, '#1e4a73');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, cw, ch);

    // Draw imported PNG artwork
    ctx.drawImage(bp.sourceCanvas, 0, 0, cw, ch);

    // Water strip
    const wy = (bp.waterLevel / bp.height) * ch;
    ctx.fillStyle = 'rgba(42, 198, 240, 0.55)';
    ctx.fillRect(0, wy, cw, ch - wy);

    const sx = cw / bp.width;
    const sy = ch / bp.height;

    const drawPin = (x: number, y: number, color: string, label: string) => {
      const px = x * sx;
      const py = y * sy;
      ctx.save();
      ctx.fillStyle = color;
      ctx.strokeStyle = '#0f172a';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(px, py, 7, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();

      ctx.font = '800 10px ui-monospace, monospace';
      ctx.textAlign = 'center';
      ctx.strokeText(label, px, py - 11);
      ctx.fillStyle = '#ffffff';
      ctx.fillText(label, px, py - 11);
      ctx.restore();
    };

    bp.checkpoints.forEach((cp, idx) => drawPin(cp.x, cp.y, '#4ee3ff', `CP${idx + 1}`));
    drawPin(bp.spawn.x, bp.spawn.y, '#44e688', 'START');
    drawPin(bp.finishPos.x, bp.finishPos.y, '#ffe066', 'FINISH');
  }
}
