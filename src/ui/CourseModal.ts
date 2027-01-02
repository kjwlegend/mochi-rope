import { RaceStorage, formatFinishTime, formatRaceTime } from '../game/RaceStorage';
import { onLocaleChange, t, tBiomeLabel, tCourseDesc, tCourseName, tDifficulty } from '../i18n/i18n';
import { BIOME_THEMES } from '../maps/BiomeTheme';
import { getCourseThumbnail } from '../maps/CourseThumbnail';
import {
  COURSE_CATALOG, NEW_COURSES, OFFICIAL_DIFFICULTY_TIERS, type CourseMeta,
} from '../maps/OfficialCourses';
import type { CustomPngBlueprint } from '../maps/PngMapLoader';
import { renderMedalSvg, renderStarSvg, renderUiIcon } from './GameIcons';
import { findCourses, type CourseEntry, type CourseTier } from './courseFilter';
import { focusInView } from './dialogKeys';

const newIds = new Set(NEW_COURSES.map(item => item.id));
const ordered = COURSE_CATALOG.filter(meta => meta.order > 0).sort((a, b) => a.order - b.order);
const sandbox = COURSE_CATALOG.find(meta => meta.order === 0)!;

type Choice = CourseEntry & ({ meta: CourseMeta } | { custom: CustomPngBlueprint });

function official(meta: CourseMeta): Choice {
  return {
    id: meta.id, name: tCourseName(meta.id, meta.name), code: meta.code, meta,
    biome: tBiomeLabel(meta.biome, BIOME_THEMES[meta.biome].label),
    difficulty: meta.difficulty, tierLabel: tDifficulty(meta.difficulty), recent: newIds.has(meta.id),
  };
}

export class CourseModal {
  private root = document.getElementById('course-modal')!;
  private tabs = document.getElementById('course-tier-tabs')!;
  private grid = document.getElementById('course-grid')!;
  private search = document.getElementById('course-search') as HTMLInputElement;
  private summary = document.getElementById('course-medal-summary')!;
  private file = document.getElementById('png-file-input') as HTMLInputElement;
  private upload = document.getElementById('png-dropzone')!;
  private sandboxButton = document.getElementById('course-sandbox')!;
  private close = document.getElementById('btn-course-close')!;
  private confirm = document.getElementById('btn-course-confirm') as HTMLButtonElement;
  private preview = document.getElementById('course-preview') as HTMLButtonElement;
  private tip = document.getElementById('course-tip')!;
  private tier: CourseTier = 'all';
  private entries: Choice[] = [];
  private filtered: Choice[] = [];
  private selected?: Choice;
  private currentId = '';
  private imports: CustomPngBlueprint[] = [];
  private opener: HTMLElement | null = null;
  private roomConfirm?: (meta: CourseMeta) => void;
  private tiles = new Map<string, HTMLButtonElement>();
  private observer?: IntersectionObserver;
  visible = false;

  get pickingForRoom(): boolean { return !!this.roomConfirm; }

  constructor(
    private readonly storage: RaceStorage,
    private readonly onSelectOfficial: (meta: CourseMeta) => void,
    private readonly onSelectCustom: (bp: CustomPngBlueprint) => void,
    private readonly onPickPngFile: (file: File) => void
  ) {
    document.getElementById('ico-course-search')!.innerHTML = renderUiIcon('map', 17);
    this.close.addEventListener('click', () => this.hide());
    this.root.addEventListener('click', event => {
      if (event.target === this.root) this.hide();
    });
    this.sandboxButton.addEventListener('click', () => this.select(official(sandbox)));
    this.upload.addEventListener('click', () => {
      this.file.value = '';
      this.file.click();
    });
    this.file.addEventListener('change', () => {
      const file = this.file.files?.[0];
      if (file && !this.roomConfirm) {
        this.hide();
        this.onPickPngFile(file);
      }
    });
    this.search.addEventListener('input', () => this.filter());
    this.search.addEventListener('keydown', event => {
      if (event.isComposing) return;
      if (event.key === 'Enter' || event.key === 'ArrowDown') {
        event.preventDefault();
        focusInView(this.grid.querySelector('button') ?? this.search);
      }
    });
    document.getElementById('course-clear')!.addEventListener('click', () => {
      this.search.value = '';
      this.tier = 'all';
      this.filter();
      this.search.focus();
    });
    this.confirm.addEventListener('click', () => this.accept());
    this.preview.addEventListener('click', () => this.setTip(this.tip.hidden));
    if (typeof IntersectionObserver !== 'undefined') {
      this.observer = new IntersectionObserver(entries => {
        for (const entry of entries) {
          if (!entry.isIntersecting) continue;
          const tile = entry.target as HTMLButtonElement;
          const item = this.entries.find(c => c.id === tile.dataset.id);
          if (item && this.tiles.get(item.id) === tile) this.fillThumbnail(tile, item);
          this.observer?.unobserve(tile);
        }
      }, { root: this.grid, rootMargin: '140px' });
    }
    onLocaleChange(() => { if (this.visible) this.populate(); });
  }

  open(activeId: string, imports: CustomPngBlueprint[]): void {
    this.opener = this.root.closest('.mode-title')?.querySelector('.game-menu-item.selected')
      ?? document.getElementById('btn-courses');
    this.show(activeId, imports);
  }

  openForRoom(activeId: string, opener: HTMLElement, onConfirm: (meta: CourseMeta) => void): void {
    this.opener = opener;
    this.roomConfirm = onConfirm;
    this.show(activeId, []);
  }

  private show(activeId: string, imports: CustomPngBlueprint[]): void {
    this.currentId = activeId;
    this.imports = imports;
    this.search.value = '';
    this.tier = 'all';
    this.visible = true;
    this.root.classList.remove('hidden');
    this.populate();
    const target = activeId === sandbox.id ? this.sandboxButton : this.tiles.get(activeId);
    focusInView(target ?? this.grid.querySelector('button') ?? this.close);
  }

  private populate(): void {
    const preferred = this.selected?.id ?? this.currentId;
    this.observer?.disconnect();
    this.tiles.clear();
    this.entries = ordered.map(official);
    for (const custom of this.imports) {
      this.entries.push({
        id: custom.id, code: 'PNG', name: custom.name, custom, recent: false,
        biome: `${custom.width}×${custom.height}`, difficulty: '自定义', tierLabel: tDifficulty('自定义'),
      });
    }
    document.getElementById('course-modal-title')!.textContent = t(this.roomConfirm ? 'changeCourse' : 'pickCourse');
    this.confirm.textContent = t(this.roomConfirm ? 'confirmCourse' : 'enterCourse');
    this.search.setAttribute('aria-label', t('courseSearch'));
    this.close.setAttribute('aria-label', t('btnBack'));
    this.upload.hidden = this.pickingForRoom;
    this.upload.innerHTML = `${renderUiIcon('upload', 17)}<span>${t('coursePngCompact')}</span>`;
    this.sandboxButton.innerHTML = `${renderUiIcon('gamepad', 17)}<span>${t('titleSandbox')}</span>`;
    this.upload.setAttribute('aria-label', t('coursePngCompact'));
    this.sandboxButton.setAttribute('aria-label', t('titleSandbox'));
    const records = ordered.map(m => this.storage.getRecord(m.id));
    const golds = records.filter(r => r.bestMedal === 'gold').length;
    const cleared = records.filter(r => r.bestMedal !== 'none').length;
    const stars = records.reduce((n, r) => n + Math.min(3, r.bestStars), 0);
    this.summary.innerHTML = `<span title="${t('tallyGold')}">${renderMedalSvg('gold', 20)}${golds}/${ordered.length}</span>
      <span title="${t('tallyMedals')}">${renderMedalSvg('silver', 20)}${cleared}/${ordered.length}</span>
      <span title="${t('tallyStars')}">${renderStarSvg(true, 15)}${stars}/${ordered.length * 3}</span>`;
    this.tabs.replaceChildren();
    const tiers: CourseTier[] = ['all', ...OFFICIAL_DIFFICULTY_TIERS, 'new'];
    if (this.imports.length) tiers.push('自定义');
    for (const tier of tiers) {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.role = 'tab';
      btn.dataset.tier = tier;
      btn.setAttribute('aria-controls', 'course-grid');
      btn.textContent = tier === 'all' ? t('courseAllShort') : tier === 'new' ? t('courseTierNew')
        : tier === '自定义' ? t('courseTierCustom') : tDifficulty(tier);
      const list = findCourses(this.entries, tier, '');
      const won = list.filter(c => this.storage.getRecord(c.id).bestMedal !== 'none').length;
      btn.title = `${btn.textContent} · ${won}/${list.length}`;
      btn.addEventListener('click', () => {
        this.tier = tier;
        this.filter();
        focusInView(btn);
      });
      this.tabs.append(btn);
    }
    this.filter(preferred);
  }

  private filter(preferred?: string): void {
    this.filtered = findCourses(this.entries, this.tier, this.search.value);
    for (const btn of this.tabs.querySelectorAll('button')) {
      const selected = btn.dataset.tier === this.tier;
      btn.setAttribute('aria-selected', String(selected));
      btn.tabIndex = selected ? 0 : -1;
    }
    const fragment = document.createDocumentFragment();
    for (const item of this.filtered) {
      const tile = this.tiles.get(item.id) ?? this.makeCard(item);
      fragment.append(tile);
    }
    this.grid.replaceChildren(fragment);
    this.grid.scrollTop = 0;
    this.grid.hidden = !this.filtered.length;
    document.getElementById('course-empty')!.hidden = !!this.filtered.length;
    document.getElementById('course-count')!.textContent = t('courseCount', { n: this.filtered.length });
    const preferredItem = preferred === sandbox.id ? official(sandbox)
      : this.filtered.find(c => c.id === preferred);
    this.select(preferredItem ?? this.filtered[0]);
  }

  private makeCard(item: Choice): HTMLButtonElement {
    const tile = document.createElement('button');
    tile.type = 'button';
    tile.className = 'race-card';
    tile.dataset.id = item.id;
    tile.dataset.tier = item.difficulty;
    tile.setAttribute('aria-current', String(item.id === this.currentId));
    const rec = this.storage.getRecord(item.id);
    tile.innerHTML = `<span class="card-view">
      <span class="stage-code-tag"><span>STAGE </span>${item.code}</span>
      ${rec.bestMedal !== 'none' ? renderMedalSvg(rec.bestMedal, 22) : ''}
      </span><span class="card-caption"><b></b><small></small></span>`;
    tile.querySelector('b')!.textContent = item.name;
    tile.querySelector('small')!.textContent = item.tierLabel;
    tile.title = `${item.code} · ${item.name} · ${item.biome} · ${item.tierLabel}`;
    tile.addEventListener('focus', () => this.select(item));
    tile.addEventListener('click', event => {
      this.select(item);
      // Keyboard navigation already previewed this tile on focus. Room changes
      // always require an explicit confirmation, even on a keyboard.
      if (event.detail === 0 && !this.roomConfirm) this.accept();
    });
    this.tiles.set(item.id, tile);
    if (this.observer) this.observer.observe(tile);
    else this.fillThumbnail(tile, item);
    return tile;
  }

  private fillThumbnail(tile: HTMLButtonElement, item: Choice): void {
    const view = tile.querySelector('.card-view')!;
    if ('meta' in item) {
      const thumb = new Image();
      thumb.alt = '';
      thumb.src = getCourseThumbnail(item.meta);
      view.prepend(thumb);
    } else {
      const thumb = document.createElement('canvas');
      thumb.width = 320;
      thumb.height = 112;
      thumb.getContext('2d')?.drawImage(item.custom.sourceCanvas, 0, 0, thumb.width, thumb.height);
      view.prepend(thumb);
    }
  }

  private setTip(open: boolean): void {
    this.tip.hidden = !open;
    this.preview.setAttribute('aria-expanded', String(open));
  }

  private select(item?: Choice): void {
    this.setTip(false);
    if (this.selected) this.tiles.get(this.selected.id)?.setAttribute('aria-pressed', 'false');
    this.selected = item;
    this.confirm.disabled = !item || (this.pickingForRoom && item.id === this.currentId);
    this.preview.disabled = !item;
    this.sandboxButton.setAttribute('aria-pressed', String(item?.id === sandbox.id));
    const name = document.getElementById('course-preview-name')!;
    const info = document.getElementById('course-preview-info')!;
    if (!item) {
      name.textContent = info.textContent = this.tip.textContent = '';
      return;
    }
    this.tiles.get(item.id)?.setAttribute('aria-pressed', 'true');
    const rec = this.storage.getRecord(item.id);
    name.textContent = `${item.code}　${item.name}`;
    const details = [item.biome, item.tierLabel];
    if ('meta' in item) details.push(t('courseGoldLine', { time: formatRaceTime(item.meta.medals.gold) }));
    if (rec.bestTimeSec != null) {
      details.push(`PB ${formatFinishTime(rec.bestTimeSec)}`, `★ ${rec.bestStars}/3`);
      if (rec.bestRank) details.push(rec.bestRank);
    }
    info.textContent = details.join(' · ');
    this.tip.replaceChildren();
    const heading = document.createElement('strong');
    heading.textContent = `${name.textContent} · ${t('courseDetails')}`;
    const description = document.createElement('p');
    description.textContent = 'meta' in item ? tCourseDesc(item.meta.id, item.meta.description)
      : t('courseCustomDesc', { count: item.custom.checkpoints.length });
    this.tip.append(heading, description);
    if (('meta' in item ? item.meta : item.custom).allowGrenades) {
      this.tip.insertAdjacentHTML('beforeend', renderUiIcon('grenade', 15));
    }
    this.tip.append(info.textContent);
  }

  private accept(): void {
    const item = this.selected;
    if (!item || this.confirm.disabled) return;
    const room = this.roomConfirm;
    this.hide(!!room);
    if ('meta' in item) (room ?? this.onSelectOfficial)(item.meta);
    else this.onSelectCustom(item.custom);
  }

  hide(restoreFocus = true): void {
    if (!this.visible) return;
    this.visible = false;
    this.root.classList.add('hidden');
    this.observer?.disconnect();
    this.grid.replaceChildren();
    this.tiles.clear();
    this.selected = this.roomConfirm = undefined;
    if (restoreFocus) {
      const target = this.opener?.getClientRects().length ? this.opener : document.getElementById('btn-pause');
      target?.focus({ preventScroll: true });
    }
    this.opener = null;
  }

  navigate(event: KeyboardEvent): boolean {
    const code = event.code;
    if (!['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Home', 'End'].includes(code)) return false;
    event.preventDefault();
    const cards = [...this.grid.querySelectorAll('button')];
    const tabs = [...this.tabs.querySelectorAll('button')];
    const active = document.activeElement as HTMLButtonElement;
    const i = cards.indexOf(active);
    const j = tabs.indexOf(active);
    if (j >= 0) {
      if (code === 'ArrowDown') focusInView(cards[0] ?? this.search);
      else if (code === 'ArrowUp') focusInView(this.search);
      else {
        const to = code === 'Home' ? 0 : code === 'End' ? tabs.length - 1
          : (j + (code === 'ArrowRight' ? 1 : -1) + tabs.length) % tabs.length;
        tabs[to].click();
      }
    } else if (i >= 0) {
      const row = cards.findIndex(card => card.offsetTop !== cards[0].offsetTop);
      const columns = row > 0 ? row : cards.length;
      if (code === 'ArrowUp' && i < columns) focusInView(tabs.find(tab => tab.tabIndex === 0));
      else if (code === 'ArrowDown' && i + columns >= cards.length) focusInView(this.confirm.disabled ? this.preview : this.confirm);
      else {
        const to = code === 'Home' ? 0 : code === 'End' ? cards.length - 1
          : i + (code === 'ArrowLeft' ? -1 : code === 'ArrowRight' ? 1 : code === 'ArrowUp' ? -columns : columns);
        focusInView(cards[Math.max(0, Math.min(cards.length - 1, to))]);
      }
    } else {
      focusInView(this.grid.querySelector<HTMLButtonElement>('button[aria-pressed="true"]') ?? cards[0] ?? this.search);
    }
    return true;
  }

  toggle(activeId: string, imports: CustomPngBlueprint[]): void {
    if (this.visible) this.hide();
    else this.open(activeId, imports);
  }

  prebakeThumbnail(meta: CourseMeta): void { getCourseThumbnail(meta); }
}
