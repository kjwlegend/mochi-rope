import {
  MidAirAimMode,
  PHYSICS_PRESETS,
  PhysicsConfig,
  PresetKey,
  TUNING_SLIDERS,
  cloneConfig,
} from '../engine/physics/PhysicsConfig';

export class TuningPanel {
  private activePreset: PresetKey = 'waClassic';
  private inputs = new Map<string, { slider: HTMLInputElement; valEl: HTMLElement }>();
  private panelEl: HTMLElement;
  private selectMidAir: HTMLSelectElement;
  private presetBtns: NodeListOf<HTMLButtonElement>;

  constructor(
    private readonly config: PhysicsConfig,
    private readonly onToast: (msg: string) => void
  ) {
    this.panelEl = document.getElementById('tuning-panel')!;
    this.selectMidAir = document.getElementById('ctrl-midair-mode') as HTMLSelectElement;
    this.presetBtns = document.querySelectorAll<HTMLButtonElement>('.preset-btn');

    this.buildSliders();
    this.bindEvents();
    this.syncUiFromConfig();

    // Start collapsed so players get a clean unobstructed wide view of every track (press T anytime!)
    this.panelEl.classList.add('collapsed');
  }

  get visible(): boolean {
    return !this.panelEl.classList.contains('collapsed');
  }

  hide(): void {
    this.panelEl.classList.add('collapsed');
  }

  toggle(): void {
    this.panelEl.classList.toggle('collapsed');
  }

  private buildSliders(): void {
    const container = document.getElementById('tuning-sliders')!;
    container.innerHTML = '';

    for (const spec of TUNING_SLIDERS) {
      const wrap = document.createElement('div');
      wrap.className = 'slider-item';

      const head = document.createElement('div');
      head.className = 'slider-head';

      const label = document.createElement('span');
      label.textContent = spec.label;

      const valEl = document.createElement('span');
      valEl.className = 'val';

      head.append(label, valEl);

      const slider = document.createElement('input');
      slider.type = 'range';
      slider.min = String(spec.min);
      slider.max = String(spec.max);
      slider.step = String(spec.step);
      slider.value = String(this.config[spec.key]);

      slider.addEventListener('input', () => {
        const num = parseFloat(slider.value);
        this.config[spec.key] = num;
        valEl.textContent = this.formatVal(num, spec.unit);
        this.clearActivePresetHighlight();
      });

      // Blur on pointer release so Space fires the rope instead of nudging the slider
      slider.addEventListener('change', () => {
        slider.blur();
      });

      const desc = document.createElement('div');
      desc.className = 'slider-desc';
      desc.textContent = spec.desc;

      wrap.append(head, slider, desc);
      container.appendChild(wrap);
      this.inputs.set(spec.key, { slider, valEl });
    }
  }

  private bindEvents(): void {
    this.selectMidAir.addEventListener('change', () => {
      this.config.midAirAimMode = this.selectMidAir.value as MidAirAimMode;
      this.selectMidAir.blur();
    });

    this.presetBtns.forEach((btn) => {
      btn.addEventListener('click', () => {
        const key = btn.dataset.preset as PresetKey;
        if (key && PHYSICS_PRESETS[key]) {
          this.applyPreset(key);
          this.onToast(`已切换预设：${btn.textContent}`);
        }
        btn.blur();
      });
    });

    const copyBtn = document.getElementById('btn-copy-config') as HTMLButtonElement;
    copyBtn.addEventListener('click', () => {
      const json = JSON.stringify(this.config, null, 2);
      navigator.clipboard?.writeText(json).then(
        () => this.onToast('当前物理参数 JSON 已复制到剪贴板'),
        () => this.onToast('参数已打印至控制台')
      );
      console.log('MochiRope PhysicsConfig:', json);
      copyBtn.blur();
    });

    const restoreBtn = document.getElementById('btn-restore-preset') as HTMLButtonElement;
    restoreBtn.addEventListener('click', () => {
      this.applyPreset(this.activePreset);
      this.onToast('已恢复当前预设默认值');
      restoreBtn.blur();
    });
  }

  private applyPreset(key: PresetKey): void {
    this.activePreset = key;
    const next = cloneConfig(PHYSICS_PRESETS[key]);
    Object.assign(this.config, next);
    this.syncUiFromConfig();
    this.presetBtns.forEach((b) => {
      b.classList.toggle('active', b.dataset.preset === key);
    });
  }

  private clearActivePresetHighlight(): void {
    this.presetBtns.forEach((b) => b.classList.remove('active'));
  }

  private syncUiFromConfig(): void {
    for (const spec of TUNING_SLIDERS) {
      const pair = this.inputs.get(spec.key);
      if (!pair) continue;
      const val = this.config[spec.key];
      pair.slider.value = String(val);
      pair.valEl.textContent = this.formatVal(val, spec.unit);
    }
    this.selectMidAir.value = this.config.midAirAimMode;
  }

  private formatVal(v: number, unit?: string): string {
    const str = Number.isInteger(v) ? String(v) : v.toFixed(2);
    return unit ? `${str} ${unit}` : str;
  }
}
