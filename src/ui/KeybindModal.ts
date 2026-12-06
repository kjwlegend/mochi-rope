import {
  KEY_ACTIONS,
  KeyActionId,
  KeyBindings,
  KeyPresetId,
  RopeControlMode,
  formatKeyCode,
  isBindableKeyCode,
} from '../engine/input/KeyBindings';
import { onLocaleChange, t, tKeyAction } from '../i18n/i18n';

export interface KeybindModalCallbacks {
  onCaptureStateChange: (capturing: boolean) => void;
  onNotify: (msg: string, durationMs?: number) => void;
}

/**
 * Steam-grade Keyboard Remapping Modal:
 * - Two clean columns: Core Movement/Rope Controls & Race/Utility Hotkeys
 * - 1-click Classic (Arrow + Space/Enter) and Left-Hand WASD (WASD + Space/J/U/E) presets
 * - Live key capture with ESC cancel and automatic conflict swapping
 */
export class KeybindModal {
  private root: HTMLElement;
  private elCoreList: HTMLElement;
  private elRaceList: HTMLElement;
  private btnPresetClassic: HTMLButtonElement;
  private btnPresetWasd: HTMLButtonElement;
  private btnRopeToggle: HTMLButtonElement;
  private btnRopeHold: HTMLButtonElement;
  private elRopeModeDesc: HTMLElement;
  private btnReset: HTMLButtonElement;
  private btnClose: HTMLButtonElement;

  visible = false;
  private capturingAction: KeyActionId | null = null;

  constructor(
    private readonly bindings: KeyBindings,
    private readonly callbacks: KeybindModalCallbacks
  ) {
    this.root = document.getElementById('keybind-modal')!;
    this.elCoreList = document.getElementById('kb-core-list')!;
    this.elRaceList = document.getElementById('kb-race-list')!;
    this.btnPresetClassic = document.getElementById('btn-kb-preset-classic') as HTMLButtonElement;
    this.btnPresetWasd = document.getElementById('btn-kb-preset-wasd') as HTMLButtonElement;
    this.btnRopeToggle = document.getElementById('btn-kb-rope-toggle') as HTMLButtonElement;
    this.btnRopeHold = document.getElementById('btn-kb-rope-hold') as HTMLButtonElement;
    this.elRopeModeDesc = document.getElementById('kb-rope-mode-desc')!;
    this.btnReset = document.getElementById('btn-kb-reset') as HTMLButtonElement;
    this.btnClose = document.getElementById('btn-kb-close') as HTMLButtonElement;

    this.bindEvents();
    this.bindings.onChange(() => {
      if (this.visible) this.render();
    });
    onLocaleChange(() => {
      if (this.visible) this.render();
    });
  }

  get isCapturing(): boolean {
    return this.capturingAction !== null;
  }

  private bindEvents(): void {
    this.btnClose.addEventListener('click', () => {
      this.hide();
      this.btnClose.blur();
    });

    this.root.addEventListener('click', (e) => {
      if (e.target === this.root) this.hide();
    });

    const pickPreset = (preset: KeyPresetId, label: string) => {
      this.stopCapture();
      this.bindings.applyPreset(preset);
      this.callbacks.onNotify(t('kbPresetToast', { name: label }), 1600);
    };

    this.btnPresetClassic.addEventListener('click', () => {
      pickPreset('classic', t('kbPresetClassicShort'));
      this.btnPresetClassic.blur();
    });

    this.btnPresetWasd.addEventListener('click', () => {
      pickPreset('wasd', t('kbPresetWasdShort'));
      this.btnPresetWasd.blur();
    });

    const pickRopeMode = (mode: RopeControlMode) => {
      this.stopCapture();
      this.bindings.setRopeControlMode(mode);
      const label = mode === 'hold' ? t('ropeModeHoldShort') : t('ropeModeToggleShort');
      this.callbacks.onNotify(t('toastRopeModeChanged', { mode: label }), 1800);
    };

    this.btnRopeToggle.addEventListener('click', () => {
      pickRopeMode('toggle');
      this.btnRopeToggle.blur();
    });

    this.btnRopeHold.addEventListener('click', () => {
      pickRopeMode('hold');
      this.btnRopeHold.blur();
    });

    this.btnReset.addEventListener('click', () => {
      this.stopCapture();
      this.bindings.resetDefaults();
      this.callbacks.onNotify(t('kbResetToast'), 1500);
      this.btnReset.blur();
    });

    window.addEventListener('keydown', this.onCaptureKeyDown, true);
  }

  private onCaptureKeyDown = (e: KeyboardEvent): void => {
    if (!this.visible || !this.capturingAction) return;
    e.preventDefault();
    e.stopImmediatePropagation();

    const code = e.code;
    if (code === 'Escape') {
      this.stopCapture();
      this.render();
      return;
    }

    if (!isBindableKeyCode(code)) {
      this.callbacks.onNotify(t('kbReservedKey'), 1600);
      return;
    }

    const actionId = this.capturingAction;
    const actionMeta = KEY_ACTIONS.find((a) => a.id === actionId);
    const res = this.bindings.setPrimary(actionId, code);
    this.stopCapture();
    if (res.ok && actionMeta) {
      const keyName = formatKeyCode(code);
      const localizedAction = tKeyAction(actionMeta.id, actionMeta.label);
      if (res.swappedWith) {
        this.callbacks.onNotify(
          t('kbSwappedToast', {
            action: localizedAction,
            key: keyName,
            other: tKeyAction(res.swappedWith.id, res.swappedWith.label),
          }),
          2200
        );
      } else {
        this.callbacks.onNotify(
          t('kbBoundToast', { action: localizedAction, key: keyName }),
          1600
        );
      }
    }
    this.render();
  };

  private startCapture(action: KeyActionId): void {
    this.capturingAction = action;
    this.callbacks.onCaptureStateChange(true);
    this.render();
  }

  private stopCapture(): void {
    if (this.capturingAction === null) return;
    this.capturingAction = null;
    this.callbacks.onCaptureStateChange(false);
  }

  open(): void {
    this.stopCapture();
    this.visible = true;
    this.render();
    this.root.classList.remove('hidden');
  }

  hide(): void {
    this.stopCapture();
    this.visible = false;
    this.root.classList.add('hidden');
  }

  private render(): void {
    const activePreset = this.bindings.detectActivePreset();
    this.btnPresetClassic.classList.toggle('active', activePreset === 'classic');
    this.btnPresetWasd.classList.toggle('active', activePreset === 'wasd');

    const ropeMode = this.bindings.getRopeControlMode();
    this.btnRopeToggle.classList.toggle('active', ropeMode === 'toggle');
    this.btnRopeHold.classList.toggle('active', ropeMode === 'hold');
    this.elRopeModeDesc.textContent =
      ropeMode === 'hold' ? t('kbRopeModeDescHold') : t('kbRopeModeDescToggle');

    this.elCoreList.innerHTML = '';
    this.elRaceList.innerHTML = '';

    for (const meta of KEY_ACTIONS) {
      const slot = this.bindings.get(meta.id);
      const isListening = this.capturingAction === meta.id;

      const row = document.createElement('button');
      row.type = 'button';
      row.className = `kb-row${isListening ? ' capturing' : ''}`;
      row.dataset.action = meta.id;

      const keyHtml = isListening
        ? `<span class="kb-listen-pill">${t('kbListening')}</span>`
        : `<span class="kb-key-pair">
            <em class="key-glyph kb-primary-cap">${formatKeyCode(slot.primary)}</em>
            ${slot.alt ? `<span class="kb-alt-cap">${formatKeyCode(slot.alt)}</span>` : ''}
          </span>`;

      const actionText =
        meta.id === 'fireRope' && ropeMode === 'hold'
          ? t('kbActionFireRopeHold')
          : tKeyAction(meta.id, meta.label);

      row.innerHTML = `
        <span class="kb-action-label">${actionText}</span>
        ${keyHtml}
      `;

      row.addEventListener('click', () => {
        if (this.capturingAction === meta.id) {
          this.stopCapture();
          this.render();
        } else {
          this.startCapture(meta.id);
        }
        row.blur();
      });

      if (meta.group === 'core') {
        this.elCoreList.appendChild(row);
      } else {
        this.elRaceList.appendChild(row);
      }
    }
  }
}
