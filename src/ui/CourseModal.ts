import { TerrainMat } from '../engine/physics/PixelTerrain';
import { RaceStorage, formatRaceTime } from '../game/RaceStorage';
import {
  onLocaleChange,
  t,
  tBiomeLabel,
  tCourseDesc,
  tCourseName,
  tDifficulty,
} from '../i18n/i18n';
import { BIOME_THEMES } from '../maps/BiomeTheme';
import { COURSE_CATALOG, CourseMeta, DifficultyTag } from '../maps/OfficialCourses';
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
  入门: 'diff-easy',
  进阶: 'diff-med',
  技巧: 'diff-skill',
  爆破: 'diff-blast',
  大师: 'diff-master',
  地狱: 'diff-hell',
  自定义: 'diff-custom',
};

/**
 * Generates a crisp miniature panoramic terrain preview directly from a course's
 * real headless PixelTerrain mask & biome palette (<4ms per course, cached forever).
 */
function generateCourseThumbnail(meta: CourseMeta): string {
  const tw = 320;
  const th = 112;
  const canvas = document.createElement('canvas');
  canvas.width = tw;
  canvas.height = th;
  const ctx = canvas.getContext('2d');
  if (!ctx) return '';

  const theme = BIOME_THEMES[meta.biome];
  const course = meta.build(true);
  const t = course.terrain;

  // 1. Biome atmospheric sky gradient
  const sky = ctx.createLinearGradient(0, 0, 0, th);
  sky.addColorStop(0, theme.skyStops[0]);
  sky.addColorStop(0.5, theme.skyStops[1]);
  sky.addColorStop(1, theme.skyStops[3]);
  ctx.fillStyle = sky;
  ctx.fillRect(0, 0, tw, th);

  // Subtle diagonal volumetric god-ray across thumbnail
  const [gr, gg, gb] = theme.godRayColor;
  const ray = ctx.createLinearGradient(tw * 0.25, 0, tw * 0.65, th);
  ray.addColorStop(0, `rgba(${gr}, ${gg}, ${gb}, 0.22)`);
  ray.addColorStop(1, `rgba(${gr}, ${gg}, ${gb}, 0)`);
  ctx.fillStyle = ray;
  ctx.beginPath();
  ctx.moveTo(tw * 0.22, 0);
  ctx.lineTo(tw * 0.45, 0);
  ctx.lineTo(tw * 0.72, th);
  ctx.lineTo(tw * 0.48, th);
  ctx.closePath();
  ctx.fill();

  // 2. Sample real terrain pixels into crisp ImageData overlay
  const img = ctx.getImageData(0, 0, tw, th);
  const data = img.data;
  const mask = t.mask;
  const w = t.width;
  const h = t.height;
  const sx = w / tw;
  const sy = h / th;

  for (let py = 0; py < th; py++) {
    const wy = Math.min(h - 1, Math.floor(py * sy));
    const rowW = wy * w;
    for (let px = 0; px < tw; px++) {
      const wx = Math.min(w - 1, Math.floor(px * sx));
      const mat = mask[rowW + wx] as TerrainMat;
      if (mat === TerrainMat.Air) continue;

      const idx = (py * tw + px) * 4;
      if (mat === TerrainMat.Steel) {
        data[idx] = 148;
        data[idx + 1] = 166;
        data[idx + 2] = 190;
        data[idx + 3] = 255;
      } else if (mat === TerrainMat.Fragile) {
        data[idx] = 232;
        data[idx + 1] = 128;
        data[idx + 2] = 62;
        data[idx + 3] = 255;
      } else {
        // Check if near upper surface to paint crisp biome turf/snow/ember rim!
        const aboveY = Math.max(0, wy - Math.ceil(sy * 1.4));
        const isTop = mask[aboveY * w + wx] === TerrainMat.Air;
        if (isTop) {
          data[idx] = theme.capHighlight.r;
          data[idx + 1] = theme.capHighlight.g;
          data[idx + 2] = theme.capHighlight.b;
        } else {
          const depthDark = 0.72 + ((px ^ py) & 3) * 0.03;
          data[idx] = Math.round(theme.rockBase.r * depthDark);
          data[idx + 1] = Math.round(theme.rockBase.g * depthDark);
          data[idx + 2] = Math.round(theme.rockBase.b * depthDark);
        }
        data[idx + 3] = 255;
      }
    }
  }
  ctx.putImageData(img, 0, 0);

  // 3. Liquid pool strip along bottom
  const waterY = (t.waterLevel / h) * th;
  const liq = ctx.createLinearGradient(0, waterY, 0, th);
  liq.addColorStop(0, theme.liquidFoamTop);
  liq.addColorStop(0.25, theme.liquidStops[0]);
  liq.addColorStop(1, theme.liquidStops[2]);
  ctx.fillStyle = liq;
  ctx.fillRect(0, waterY, tw, th - waterY);

  // 4. Tiny glowing star & start/finish beacons on panorama
  for (const s of course.stars ?? []) {
    ctx.fillStyle = '#ffe566';
    ctx.beginPath();
    ctx.arc((s.x / w) * tw, (s.y / h) * th, 2.2, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.fillStyle = '#4ade80';
  ctx.beginPath();
  ctx.arc((course.spawn.x / w) * tw, (course.spawn.y / h) * th, 2.8, 0, Math.PI * 2);
  ctx.fill();

  ctx.fillStyle = '#ffe066';
  ctx.beginPath();
  ctx.arc((course.finishPos.x / w) * tw, (course.finishPos.y / h) * th, 3.2, 0, Math.PI * 2);
  ctx.fill();

  return canvas.toDataURL('image/png');
}

export class CourseModal {
  private root: HTMLElement;
  private gridEl: HTMLElement;
  private sandboxSlotEl: HTMLElement;
  private summaryEl: HTMLElement;
  private fileInput: HTMLInputElement;
  private dropzoneEl: HTMLElement;
  private btnClose: HTMLButtonElement;
  private thumbCache = new Map<string, string>();
  private lastActiveCourseId = '';
  private lastCustomBlueprints: CustomPngBlueprint[] = [];

  visible = false;

  constructor(
    private readonly storage: RaceStorage,
    private readonly onSelectOfficial: (meta: CourseMeta) => void,
    private readonly onSelectCustom: (bp: CustomPngBlueprint) => void,
    private readonly onPickPngFile: (file: File) => void
  ) {
    this.root = document.getElementById('course-modal')!;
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

    this.dropzoneEl.addEventListener('click', () => {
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
    this.visible = true;
    this.renderCards(activeCourseId, customBlueprints);
    this.root.classList.remove('hidden');
  }

  hide(): void {
    this.visible = false;
    this.root.classList.add('hidden');
  }

  toggle(activeCourseId: string, customBlueprints: CustomPngBlueprint[]): void {
    if (this.visible) this.hide();
    else this.open(activeCourseId, customBlueprints);
  }

  private getThumb(meta: CourseMeta): string {
    let url = this.thumbCache.get(meta.id);
    if (!url) {
      url = generateCourseThumbnail(meta);
      this.thumbCache.set(meta.id, url);
    }
    return url;
  }

  /**
   * Pre-bakes a stage's panoramic terrain thumbnail during the boot loading screen
   * so opening Stage Select later is completely instantaneous (0ms stutter).
   */
  prebakeThumbnail(meta: CourseMeta): void {
    this.getThumb(meta);
  }

  private renderCards(activeCourseId: string, customBlueprints: CustomPngBlueprint[]): void {
    this.lastActiveCourseId = activeCourseId;
    this.lastCustomBlueprints = customBlueprints;
    this.gridEl.innerHTML = '';

    // Medal & star tally across official stages (01..06)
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

    // Render Official Stages (01..06) in the 3x2 showcase grid
    this.sandboxSlotEl.innerHTML = '';
    for (const meta of COURSE_CATALOG) {
      const rec = this.storage.getRecord(meta.id);
      const theme = BIOME_THEMES[meta.biome];
      const thumbUrl = this.getThumb(meta);
      const localizedName = tCourseName(meta.id, meta.name);
      const localizedDesc = tCourseDesc(meta.id, meta.description);
      const localizedBiome = tBiomeLabel(meta.biome, theme.label);
      const localizedDiff = tDifficulty(meta.difficulty);

      // Put Training Sandbox (00) into the sleek compact bottom utility bar beside PNG Import!
      if (meta.order === 0) {
        const sb = document.createElement('button');
        sb.className = `sandbox-bar-btn ${meta.id === activeCourseId ? 'active' : ''}`;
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
          this.hide();
          this.onSelectOfficial(meta);
          sb.blur();
        });
        this.sandboxSlotEl.appendChild(sb);
        continue;
      }

      const card = document.createElement('button');
      card.className = `stage-card ${meta.id === activeCourseId ? 'active' : ''}`;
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
          <img class="stage-thumb-img" src="${thumbUrl}" alt="${localizedName}" />
          <div class="stage-thumb-scrim"></div>
          <div class="stage-thumb-badges">
            <span class="stage-code-tag mono">STAGE ${meta.code}</span>
            <span class="stage-diff-group">
              ${meta.allowGrenades ? `<span class="stage-bomb-pill" title="${t('courseBombTip', { key: 'G' })}">${renderUiIcon('grenade', 11)} G</span>` : ''}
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
        this.hide();
        this.onSelectOfficial(meta);
        card.blur();
      });
      this.gridEl.appendChild(card);
    }

    // Custom imported PNG stages
    for (const bp of customBlueprints) {
      const rec = this.storage.getRecord(bp.id);
      const card = document.createElement('button');
      card.className = `stage-card ${bp.id === activeCourseId ? 'active' : ''}`;
      card.style.setProperty('--biome-accent', '#4ee3ff');
      const pbStr =
        rec.bestTimeSec !== null ? formatRaceTime(rec.bestTimeSec) : t('courseUnfinished');

      card.innerHTML = `
        <div class="stage-thumb-wrap">
          <div class="stage-thumb-scrim"></div>
          <div class="stage-thumb-badges">
            <span class="stage-code-tag mono">CUSTOM PNG</span>
            <span class="stage-diff-group">
              ${bp.allowGrenades ? `<span class="stage-bomb-pill">${renderUiIcon('grenade', 11)} G</span>` : ''}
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
        this.hide();
        this.onSelectCustom(bp);
        card.blur();
      });
      this.gridEl.appendChild(card);
    }
  }
}
