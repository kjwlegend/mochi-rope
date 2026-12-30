import { RaceStorage, formatRaceTime } from '../game/RaceStorage';
import { focusInView } from './dialogKeys';
import {
  onLocaleChange,
  t,
  tBiomeLabel,
  tCourseDesc,
  tCourseName,
  tDifficulty,
} from '../i18n/i18n';
import { BIOME_THEMES } from '../maps/BiomeTheme';
import { getCourseThumbnail } from '../maps/CourseThumbnail';
import {
  COURSE_CATALOG,
  CourseMeta,
  DifficultyTag,
  OFFICIAL_DIFFICULTY_TIERS,
  OfficialDifficultyTier,
  NEW_COURSES,
  getCourseMetaById,
  getCoursesByDifficulty,
} from '../maps/OfficialCourses';
import { CustomPngBlueprint } from '../maps/PngMapLoader';
import {
  renderMedalSvg,
  renderRankCrestSvg,
  renderStarRowSvg,
  renderStarSvg,
  renderUiIcon,
} from './GameIcons';

const DIFF_CLASS: Record<DifficultyTag, string> = {
  训练: 'diff-train',
  简单: 'diff-simple',
  容易: 'diff-easy',
  中级: 'diff-medium',
  高级: 'diff-hard',
  地狱: 'diff-hell',
  自定义: 'diff-custom',
};

type CourseFilterTier = OfficialDifficultyTier | 'all' | 'custom' | 'new';
const TIER_ACCENT: Record<CourseFilterTier, string> = {
  简单: '#4ade80',
  容易: '#38bdf8',
  中级: '#fbbf24',
  高级: '#fb7185',
  地狱: '#c084fc',
  all: '#ffe066',
  custom: '#facc15',
  new: '#4de9ca',
};

export class CourseModal {
  private root: HTMLElement;
  private tierTabsEl: HTMLElement;
  private gridEl: HTMLElement;
  private sandboxSlotEl: HTMLElement;
  private summaryEl: HTMLElement;
  private fileInput: HTMLInputElement;
  private dropzoneEl: HTMLElement;
  private btnClose: HTMLButtonElement;
  private lastActiveCourseId = '';
  private lastCustomBlueprints: CustomPngBlueprint[] = [];
  private selectedTier: CourseFilterTier = '简单';
  private opener: HTMLElement | null = null;

  visible = false;

  constructor(
    private readonly storage: RaceStorage,
    private readonly onSelectOfficial: (meta: CourseMeta) => void,
    private readonly onSelectCustom: (bp: CustomPngBlueprint) => void,
    private readonly onPickPngFile: (file: File) => void
  ) {
    this.root = document.getElementById('course-modal')!;
    this.tierTabsEl = document.getElementById('course-tier-tabs')!;
    this.gridEl = document.getElementById('course-grid')!;
    this.sandboxSlotEl = document.getElementById('course-sandbox-slot')!;
    this.summaryEl = document.getElementById('course-medal-summary')!;
    this.fileInput = document.getElementById('png-file-input') as HTMLInputElement;
    this.dropzoneEl = document.getElementById('png-dropzone')!;
    this.btnClose = document.getElementById('btn-course-close') as HTMLButtonElement;

    const uploadIconSlot = document.getElementById('ico-png-upload');
    if (uploadIconSlot) uploadIconSlot.innerHTML = renderUiIcon('upload', 20);

    this.bindEvents();
    onLocaleChange(() => {
      if (this.visible) {
        this.renderCards(this.lastActiveCourseId, this.lastCustomBlueprints);
      }
    });
  }

  private bindEvents(): void {
    this.btnClose.addEventListener('click', () => {
      this.hide();
      this.btnClose.blur();
    });

    this.root.addEventListener('click', (e) => {
      if (e.target === this.root) this.hide();
    });

    this.dropzoneEl.addEventListener('click', (event) => {
      if (event.target === this.fileInput) return;
      this.fileInput.value = '';
      this.fileInput.click();
    });

    this.fileInput.addEventListener('change', () => {
      const file = this.fileInput.files?.[0];
      if (file) {
        this.hide();
        this.onPickPngFile(file);
      }
    });

    this.dropzoneEl.addEventListener('dragover', (e) => {
      e.preventDefault();
      this.dropzoneEl.classList.add('drag-over');
    });
    this.dropzoneEl.addEventListener('dragleave', () => {
      this.dropzoneEl.classList.remove('drag-over');
    });
    this.dropzoneEl.addEventListener('drop', (e) => {
      e.preventDefault();
      this.dropzoneEl.classList.remove('drag-over');
      const file = e.dataTransfer?.files?.[0];
      if (file) {
        this.hide();
        this.onPickPngFile(file);
      }
    });
  }

  open(activeCourseId: string, customBlueprints: CustomPngBlueprint[]): void {
    const title = this.root.closest('.mode-title');
    this.opener = title
      ? title.querySelector('.game-menu-item.selected')
      : document.getElementById('btn-courses');
    this.visible = true;
    const activeMeta = getCourseMetaById(activeCourseId);
    if (activeMeta && activeMeta.order > 0) {
      this.selectedTier = activeMeta.difficulty as OfficialDifficultyTier;
    } else if (customBlueprints.some((bp) => bp.id === activeCourseId)) {
      this.selectedTier = 'custom';
    } else if (this.selectedTier === 'custom' && customBlueprints.length === 0) {
      this.selectedTier = '简单';
    }
    this.renderCards(activeCourseId, customBlueprints);
    this.root.classList.remove('hidden');
    this.root.scrollTop = 0;
    this.gridEl.scrollTop = 0;
    const active = this.root.querySelector<HTMLElement>('.stage-card.active, .sandbox-bar-btn.active')
      ?? this.gridEl.querySelector<HTMLElement>('.stage-card');
    focusInView(active ?? this.btnClose);
  }

  hide(restoreFocus = true): void {
    if (!this.visible) return;
    this.visible = false;
    this.root.classList.add('hidden');
    if (restoreFocus) {
      const target = this.opener?.getClientRects().length ? this.opener : document.getElementById('btn-pause');
      target?.focus({ preventScroll: true });
    }
    this.opener = null;
  }

  navigate(event: KeyboardEvent): boolean {
    const current = document.activeElement as HTMLElement;
    const code = event.code;
    if (current === this.dropzoneEl && (code === 'Enter' || code === 'Space')) {
      event.preventDefault();
      if (!event.repeat) this.dropzoneEl.click();
      return true;
    }
    if (!['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Home', 'End'].includes(code)) return false;
    event.preventDefault();
    const cards = [...this.gridEl.querySelectorAll<HTMLButtonElement>('.stage-card')];
    const tabs = [...this.tierTabsEl.querySelectorAll<HTMLButtonElement>('button')];
    const tab = tabs.find(btn => btn.classList.contains('active'));
    const selected = cards.find(btn => btn.classList.contains('active')) ?? cards[0];
    const i = cards.indexOf(current as HTMLButtonElement);
    const j = tabs.indexOf(current as HTMLButtonElement);
    if (j >= 0) {
      if (code === 'ArrowDown') focusInView(selected);
      else if (code === 'ArrowUp') focusInView(this.btnClose);
      else {
        const to = code === 'Home' ? 0 : code === 'End' ? tabs.length - 1
          : (j + (code === 'ArrowRight' ? 1 : -1) + tabs.length) % tabs.length;
        tabs[to].click();
      }
    } else if (i >= 0) {
      // Read the rendered row so rotation and responsive breakpoints work mid-dialog.
      const firstOfSecondRow = cards.findIndex(card => card.offsetTop !== cards[0].offsetTop);
      const columns = firstOfSecondRow > 0 ? firstOfSecondRow : cards.length;
      if (code === 'ArrowUp' && i < columns) focusInView(tab);
      else if (code === 'ArrowDown' && Math.floor(i / columns) === Math.floor((cards.length - 1) / columns)) {
        focusInView(this.sandboxSlotEl.querySelector('button'));
      } else {
        const to = code === 'Home' ? 0 : code === 'End' ? cards.length - 1
          : i + (code === 'ArrowLeft' ? -1 : code === 'ArrowRight' ? 1 : code === 'ArrowUp' ? -columns : columns);
        focusInView(cards[Math.max(0, Math.min(cards.length - 1, to))]);
      }
    } else if (current === this.btnClose) {
      focusInView(tab);
    } else if (current === this.dropzoneEl || this.sandboxSlotEl.contains(current)) {
      if (code === 'ArrowUp') focusInView(cards.at(-1));
      else if (code === 'ArrowLeft') focusInView(this.sandboxSlotEl.querySelector('button'));
      else if (code === 'ArrowRight') focusInView(this.dropzoneEl);
    } else focusInView(selected);
    return true;
  }

  toggle(activeCourseId: string, customBlueprints: CustomPngBlueprint[]): void {
    if (this.visible) this.hide();
    else this.open(activeCourseId, customBlueprints);
  }

  private getThumb(meta: CourseMeta): string {
    return getCourseThumbnail(meta);
  }

  /**
   * Pre-bakes a stage's panoramic terrain thumbnail during the boot loading screen
   * so opening Stage Select later is completely instantaneous (0ms stutter).
   */
  prebakeThumbnail(meta: CourseMeta): void {
    this.getThumb(meta);
  }

  private renderTierTabs(customBlueprints: CustomPngBlueprint[]): void {
    this.tierTabsEl.innerHTML = '';

    const makeTab = (
      tier: CourseFilterTier,
      label: string,
      badge: string
    ) => {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.role = 'tab';
      btn.tabIndex = this.selectedTier === tier ? 0 : -1;
      btn.setAttribute('aria-controls', 'course-grid');
      btn.setAttribute('aria-selected', String(this.selectedTier === tier));
      btn.className = `tier-tab-btn${this.selectedTier === tier ? ' active' : ''}`;
      btn.style.setProperty('--tier-accent', TIER_ACCENT[tier]);
      btn.innerHTML = `<span class="tier-tab-dot" aria-hidden="true"></span><span>${label}</span><span class="tier-tab-count mono">${badge}</span>`;
      btn.addEventListener('click', () => {
        if (this.selectedTier === tier) return;
        this.selectedTier = tier;
        this.renderCards(this.lastActiveCourseId, this.lastCustomBlueprints);
        focusInView(this.tierTabsEl.querySelector<HTMLButtonElement>('.active'));
        this.gridEl.scrollTop = 0;
      });
      this.tierTabsEl.appendChild(btn);
    };

    makeTab('new', t('courseTierNew'), String(NEW_COURSES.length));
    for (const tier of OFFICIAL_DIFFICULTY_TIERS) {
      const list = getCoursesByDifficulty(tier);
      const cleared = list.filter((m) => this.storage.getRecord(m.id).bestMedal !== 'none').length;
      makeTab(tier, tDifficulty(tier), `${cleared}/${list.length}`);
    }

    const totalOfficial = COURSE_CATALOG.filter((c) => c.order > 0).length;
    makeTab('all', t('courseTierAll'), String(totalOfficial));

    if (customBlueprints.length > 0) {
      makeTab('custom', t('courseTierCustom'), String(customBlueprints.length));
    }
  }

  private renderCards(activeCourseId: string, customBlueprints: CustomPngBlueprint[]): void {
    this.lastActiveCourseId = activeCourseId;
    this.lastCustomBlueprints = customBlueprints;
    if (this.selectedTier === 'custom' && customBlueprints.length === 0) {
      this.selectedTier = '简单';
    }
    this.gridEl.innerHTML = '';

    // Medal & star tally across all 30 official stages
    let officialCount = 0;
    let golds = 0;
    let totalMedals = 0;
    let totalStarsEarned = 0;
    for (const meta of COURSE_CATALOG) {
      if (meta.order <= 0) continue;
      officialCount++;
      const rec = this.storage.getRecord(meta.id);
      if (rec.bestMedal === 'gold') golds++;
      if (rec.bestMedal !== 'none') totalMedals++;
      totalStarsEarned += Math.min(3, rec.bestStars || 0);
    }

    this.summaryEl.innerHTML = `
      <span class="tally-item">${renderMedalSvg('gold', 24)}<span>${t('tallyGold')} <b class="tally-num">${golds}/${officialCount}</b></span></span>
      <span class="tally-item">${renderMedalSvg('silver', 24)}<span>${t('tallyMedals')} <b class="tally-num">${totalMedals}/${officialCount}</b></span></span>
      <span class="tally-item">${renderStarSvg(true, 18)}<span>${t('tallyStars')} <b class="tally-num">${totalStarsEarned}/${officialCount * 3}</b></span></span>
    `;

    this.renderTierTabs(customBlueprints);

    // Put Training Sandbox (00) into the sleek compact bottom utility bar beside PNG Import!
    this.sandboxSlotEl.innerHTML = '';
    const sandboxMeta = COURSE_CATALOG.find((c) => c.order === 0);
    if (sandboxMeta) {
      const rec = this.storage.getRecord(sandboxMeta.id);
      const thumbUrl = this.getThumb(sandboxMeta);
      const localizedName = tCourseName(sandboxMeta.id, sandboxMeta.name);
      const localizedDiff = tDifficulty(sandboxMeta.difficulty);
      const sb = document.createElement('button');
      sb.className = `sandbox-bar-btn ${sandboxMeta.id === activeCourseId ? 'active' : ''}`;
      const pbStr =
        rec.bestTimeSec !== null ? formatRaceTime(rec.bestTimeSec) : t('courseUnfinished');
      const starCount = Math.min(3, rec.bestStars || 0);
      sb.innerHTML = `
        <img class="sandbox-mini-thumb" src="${thumbUrl}" alt="${localizedName}" />
        <div class="sandbox-bar-info">
          <div class="sandbox-bar-top">
            <span class="stage-code-tag mono">STAGE 00</span>
            <b>${localizedName}</b>
            <span class="diff-tag diff-train">${localizedDiff}</span>
          </div>
          <div class="sandbox-bar-meta">
            <span class="mono">PB ${pbStr}</span>
            <span class="stage-stars-group">${renderStarRowSvg(starCount, 3, 14)}</span>
          </div>
        </div>
        <span class="sandbox-bar-medal">${renderMedalSvg(rec.bestMedal, 28)}</span>
      `;
      sb.addEventListener('click', () => {
        this.hide(false);
        this.onSelectOfficial(sandboxMeta);
        sb.blur();
      });
      this.sandboxSlotEl.appendChild(sb);
    }

    // Keep the expansion in release order, across difficulty boundaries.
    const visibleOfficial =
      this.selectedTier === 'new' ? NEW_COURSES :
      this.selectedTier === 'custom'
        ? []
        : this.selectedTier === 'all'
          ? COURSE_CATALOG.filter((c) => c.order > 0).sort((a, b) => a.order - b.order)
          : getCoursesByDifficulty(this.selectedTier);

    for (const meta of visibleOfficial) {
      const rec = this.storage.getRecord(meta.id);
      const theme = BIOME_THEMES[meta.biome];
      const thumbUrl = this.getThumb(meta);
      const localizedName = tCourseName(meta.id, meta.name);
      const localizedDesc = tCourseDesc(meta.id, meta.description);
      const localizedBiome = tBiomeLabel(meta.biome, theme.label);
      const localizedDiff = tDifficulty(meta.difficulty);

      const card = document.createElement('button');
      card.className = `stage-card ${meta.id === activeCourseId ? 'active' : ''}`;
      card.setAttribute('aria-current', String(meta.id === activeCourseId));
      card.style.setProperty('--biome-accent', theme.accentHex);

      const pbStr =
        rec.bestTimeSec !== null ? formatRaceTime(rec.bestTimeSec) : t('courseUnfinished');
      const starCount = Math.min(3, rec.bestStars || 0);
      const rankHtml = rec.bestRank
        ? `<div class="stage-rank-float">${renderRankCrestSvg(rec.bestRank, 42)}</div>`
        : '';
      const medalHtml =
        rec.bestMedal !== 'none'
          ? renderMedalSvg(rec.bestMedal, 30)
          : renderMedalSvg('none', 26);

      card.innerHTML = `
        <div class="stage-thumb-wrap">
          <img class="stage-thumb-img${meta.skyPreview ? ' sky-thumb' : ''}" src="${thumbUrl}" alt="${localizedName}" />
          <div class="stage-thumb-scrim"></div>
          <div class="stage-thumb-badges">
            <span class="stage-code-tag mono"><span class="stage-code-prefix">STAGE </span>${meta.code}</span>
            <span class="stage-diff-group">
              ${meta.allowGrenades ? `<span class="stage-bomb-pill" title="${t('courseBombTip', { key: 'G' })}">${renderUiIcon('grenade', 11)}<span class="stage-bomb-key"> G</span></span>` : ''}
              <span class="diff-tag ${DIFF_CLASS[meta.difficulty]}">${localizedDiff}</span>
            </span>
          </div>
          ${rankHtml}
        </div>
        <div class="stage-body">
          <div class="stage-name-line">
            <span class="stage-name">${localizedName}</span>
            <span class="stage-biome-sub">${localizedBiome}</span>
          </div>
          <p class="stage-desc">${localizedDesc}</p>
          <div class="stage-foot">
            <div class="stage-pb-col">
              <span class="stage-pb-val mono ${rec.bestTimeSec === null ? 'empty' : ''}">PB ${pbStr}</span>
              <span class="stage-gold-hint mono">${t('courseGoldLine', { time: formatRaceTime(meta.medals.gold) })}</span>
            </div>
            <span class="stage-stars-group">${renderStarRowSvg(starCount, 3, 16)}</span>
            <span>${medalHtml}</span>
          </div>
        </div>
      `;

      card.addEventListener('click', () => {
        this.hide(false);
        this.onSelectOfficial(meta);
        card.blur();
      });
      this.gridEl.appendChild(card);
    }

    // Custom imported PNG stages (shown in 'all' or 'custom' tabs)
    const visibleCustom =
      this.selectedTier === 'all' || this.selectedTier === 'custom' ? customBlueprints : [];
    for (const bp of visibleCustom) {
      const rec = this.storage.getRecord(bp.id);
      const card = document.createElement('button');
      card.className = `stage-card ${bp.id === activeCourseId ? 'active' : ''}`;
      card.setAttribute('aria-current', String(bp.id === activeCourseId));
      card.style.setProperty('--biome-accent', '#4ee3ff');
      const pbStr =
        rec.bestTimeSec !== null ? formatRaceTime(rec.bestTimeSec) : t('courseUnfinished');

      card.innerHTML = `
        <div class="stage-thumb-wrap">
          <div class="stage-thumb-scrim"></div>
          <div class="stage-thumb-badges">
            <span class="stage-code-tag mono">CUSTOM PNG</span>
            <span class="stage-diff-group">
              ${bp.allowGrenades ? `<span class="stage-bomb-pill">${renderUiIcon('grenade', 11)}<span class="stage-bomb-key"> G</span></span>` : ''}
              <span class="diff-tag diff-custom">${tDifficulty('自定义')}</span>
            </span>
          </div>
          ${rec.bestRank ? `<div class="stage-rank-float">${renderRankCrestSvg(rec.bestRank, 40)}</div>` : ''}
        </div>
        <div class="stage-body">
          <div class="stage-name-line">
            <span class="stage-name">${bp.name}</span>
            <span class="stage-biome-sub">${bp.width}×${bp.height}</span>
          </div>
          <p class="stage-desc">${t('courseCustomDesc', { count: bp.checkpoints.length })}</p>
          <div class="stage-foot">
            <div class="stage-pb-col">
              <span class="stage-pb-val mono ${rec.bestTimeSec === null ? 'empty' : ''}">PB ${pbStr}</span>
            </div>
            <span>${renderMedalSvg(rec.bestMedal, 26)}</span>
          </div>
        </div>
      `;

      card.addEventListener('click', () => {
        this.hide(false);
        this.onSelectCustom(bp);
        card.blur();
      });
      this.gridEl.appendChild(card);
    }
  }
}
