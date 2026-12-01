import { detectTouchDevice } from '../engine/input/TouchControls';
import {
  ALL_HEADBAND_COLORS,
  PlayerProfile,
  cleanNicknameInput,
  getHeadbandColorPreset,
} from '../game/PlayerProfile';
import { getLocale, onLocaleChange, t, tHeadbandColor } from '../i18n/i18n';
import { LocaleId } from '../i18n/translations';
import { renderUiIcon } from './GameIcons';

export interface ProfileSetupCallbacks {
  onSaved: (nickname: string, colorHex: string, isFirstOnboarding: boolean) => void;
  onVisibilityChange: (visible: boolean) => void;
  onSoundClick: () => void;
  onSoundChime: () => void;
}

const CUTE_RANDOM_NAMES: Record<LocaleId, string[]> = {
  'zh-CN': [
    '疾风团子',
    '樱花大福',
    '弹跳麻薯',
    '星尘小团',
    '薄荷飞索',
    '极光汤圆',
    '云端忍团',
    '流星糯米',
    '赤焰丸子',
    '碧空团仔',
  ],
  en: [
    'SwiftMochi',
    'SakuraPuff',
    'BouncyBun',
    'StarMochi',
    'MintRope',
    'NimbusMochi',
    'DashDango',
    'CometMochi',
  ],
  ja: [
    'はやて餅',
    'さくら大福',
    'ぽよん団子',
    'ほしもち',
    'ミント忍者',
    'そらもち',
    'きらめき団子',
    'ぷに飛索',
  ],
  es: [
    'MochiVeloz',
    'SakuraMochi',
    'BolloSaltarin',
    'EstrellaMochi',
    'MentaNinja',
    'NubeMochi',
    'CometaDango',
    'RayoMochi',
  ],
};

export class ProfileSetupModal {
  private root: HTMLElement;
  private btnClose: HTMLButtonElement;
  private elStage: HTMLElement;
  private elSpeech: HTMLElement;
  private elPreviewDot: HTMLElement;
  private elPreviewName: HTMLElement;
  private btnMochiPoke: HTMLButtonElement;
  private elNickInput: HTMLInputElement;
  private btnRandom: HTMLButtonElement;
  private elColorName: HTMLElement;
  private elSwatches: HTMLElement;
  private btnSave: HTMLButtonElement;
  private elSaveLabel: HTMLElement;

  visible = false;
  private isOnboardingMode = false;
  private selectedHex: string;
  private boingTimer: number | null = null;
  private lastRandomIdx = -1;

  constructor(
    private readonly profile: PlayerProfile,
    private readonly callbacks: ProfileSetupCallbacks
  ) {
    this.root = document.getElementById('profile-setup-modal')!;
    this.btnClose = document.getElementById('btn-setup-close') as HTMLButtonElement;
    this.elStage = document.getElementById('setup-mochi-stage')!;
    this.elSpeech = document.getElementById('setup-speech-bubble')!;
    this.elPreviewDot = document.getElementById('setup-preview-dot')!;
    this.elPreviewName = document.getElementById('setup-preview-name')!;
    this.btnMochiPoke = document.getElementById('btn-setup-mochi-poke') as HTMLButtonElement;
    this.elNickInput = document.getElementById('setup-nick-input') as HTMLInputElement;
    this.btnRandom = document.getElementById('btn-setup-random') as HTMLButtonElement;
    this.elColorName = document.getElementById('setup-color-name')!;
    this.elSwatches = document.getElementById('setup-color-swatches')!;
    this.btnSave = document.getElementById('btn-setup-save') as HTMLButtonElement;
    this.elSaveLabel = document.getElementById('setup-save-label')!;

    this.selectedHex = this.profile.colorHex;
    this.btnRandom.innerHTML = renderUiIcon('shuffle', 16);

    this.renderSwatches();
    this.bindEvents();
    onLocaleChange(() => {
      this.renderSwatches();
      if (this.visible) {
        this.syncPreview();
        this.syncButtons();
      }
    });
  }

  private bindEvents(): void {
    this.btnClose.addEventListener('click', () => {
      this.callbacks.onSoundClick();
      this.hide();
    });

    this.root.addEventListener('click', (e) => {
      if (e.target === this.root && !this.isOnboardingMode) {
        this.callbacks.onSoundClick();
        this.hide();
      }
    });

    this.btnMochiPoke.addEventListener('click', () => {
      this.callbacks.onSoundChime();
      this.triggerBoing(t('setupSpeechBoing'));
    });

    this.elNickInput.addEventListener('input', () => {
      const clean = cleanNicknameInput(this.elNickInput.value);
      this.elPreviewName.textContent = clean || this.profile.nickname;
    });

    this.elNickInput.addEventListener('keydown', (e) => {
      if (e.key === 'Enter') {
        e.preventDefault();
        this.commitSave();
      } else if (e.key === 'Escape') {
        e.preventDefault();
        if (this.isOnboardingMode) {
          this.commitSave();
        } else {
          this.hide();
        }
      }
    });

    this.btnRandom.addEventListener('click', () => {
      this.callbacks.onSoundClick();
      const pool = CUTE_RANDOM_NAMES[getLocale()] ?? CUTE_RANDOM_NAMES['zh-CN'];
      let idx = Math.floor(Math.random() * pool.length);
      if (idx === this.lastRandomIdx) idx = (idx + 1) % pool.length;
      this.lastRandomIdx = idx;
      const rolled = pool[idx];
      this.elNickInput.value = rolled;
      this.elPreviewName.textContent = rolled;
      this.triggerBoing(t('setupSpeechNamed', { nick: rolled }));
      this.btnRandom.blur();
    });

    this.btnSave.addEventListener('click', () => {
      this.commitSave();
      this.btnSave.blur();
    });
  }

  private renderSwatches(): void {
    this.elSwatches.innerHTML = '';
    for (const preset of ALL_HEADBAND_COLORS) {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = `setup-swatch${preset.hex === this.selectedHex ? ' active' : ''}`;
      btn.style.setProperty('--swatch-hex', preset.hex);
      btn.style.setProperty('--swatch-dark', preset.darkHex);
      btn.dataset.hex = preset.hex;
      const localizedColor = tHeadbandColor(preset.hex, preset.name);
      btn.title = localizedColor;
      btn.setAttribute('aria-label', localizedColor);
      btn.setAttribute('aria-checked', String(preset.hex === this.selectedHex));
      btn.setAttribute('role', 'radio');
      btn.innerHTML = `<span class="setup-swatch-core"></span>`;

      btn.addEventListener('click', () => {
        this.callbacks.onSoundClick();
        this.selectedHex = preset.hex;
        this.syncPreview();
        this.triggerBoing(t('setupSpeechColor', { color: tHeadbandColor(preset.hex, preset.name) }));
      });
      this.elSwatches.appendChild(btn);
    }
  }

  private syncPreview(): void {
    const preset = getHeadbandColorPreset(this.selectedHex);
    this.elStage.style.setProperty('--mochi-color', preset.hex);
    this.elStage.style.setProperty('--mochi-dark', preset.darkHex);
    this.elPreviewDot.style.background = preset.hex;
    this.elPreviewDot.style.boxShadow = `0 0 10px ${preset.hex}`;
    const clean = cleanNicknameInput(this.elNickInput.value);
    this.elPreviewName.textContent = clean || this.profile.nickname;
    this.elColorName.textContent = tHeadbandColor(preset.hex, preset.name);
    this.elColorName.style.color = preset.hex;

    this.elSwatches.querySelectorAll<HTMLButtonElement>('.setup-swatch').forEach((btn) => {
      const isAct = btn.dataset.hex === preset.hex;
      btn.classList.toggle('active', isAct);
      btn.setAttribute('aria-checked', String(isAct));
    });
  }

  private syncButtons(): void {
    this.btnClose.classList.toggle('hidden', this.isOnboardingMode);
    this.elSaveLabel.textContent = this.isOnboardingMode
      ? t('setupBtnSaveStart')
      : t('setupBtnSave');
  }

  private triggerBoing(speech?: string): void {
    if (speech) {
      this.elSpeech.textContent = speech;
      this.elSpeech.classList.remove('pop');
      void this.elSpeech.offsetWidth;
      this.elSpeech.classList.add('pop');
    }
    this.elStage.classList.remove('is-boing');
    void this.elStage.offsetWidth;
    this.elStage.classList.add('is-boing');
    if (this.boingTimer !== null) {
      window.clearTimeout(this.boingTimer);
    }
    this.boingTimer = window.setTimeout(() => {
      this.elStage.classList.remove('is-boing');
      this.boingTimer = null;
    }, 820);
  }

  private commitSave(): void {
    const clean = cleanNicknameInput(this.elNickInput.value);
    if (clean) {
      this.profile.setNickname(clean);
    }
    const savedHex = this.profile.setColorHex(this.selectedHex);
    const wasOnboarding = this.isOnboardingMode;
    this.profile.markOnboarded();

    this.callbacks.onSoundChime();
    this.hide();
    this.callbacks.onSaved(this.profile.nickname, savedHex, wasOnboarding);
  }

  open(onboardingMode: boolean): void {
    this.isOnboardingMode = onboardingMode;
    this.selectedHex = this.profile.colorHex;
    this.elNickInput.value = this.profile.hasCustomNickname ? this.profile.nickname : '';
    this.elSpeech.textContent = t('setupSpeechHi');
    this.syncButtons();
    this.syncPreview();

    this.visible = true;
    this.root.classList.remove('hidden');
    this.callbacks.onVisibilityChange(true);

    // Subtle welcome hop & auto-focus nickname field on desktop ONLY
    // (Never auto-focus on touch phones so iOS virtual keyboard doesn't cover the Mochi & Save button!)
    window.setTimeout(() => {
      if (!this.visible) return;
      this.triggerBoing();
      if (!detectTouchDevice() && window.innerWidth > 760) {
        this.elNickInput.focus();
        if (this.elNickInput.value) {
          this.elNickInput.select();
        }
      }
    }, 120);
  }

  hide(): void {
    if (!this.visible) return;
    this.visible = false;
    this.root.classList.add('hidden');
    this.callbacks.onVisibilityChange(false);
  }
}
