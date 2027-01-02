import type { GhostFrame } from '../game/GhostSystem';
import { formatFinishTime, type CourseMedals } from '../game/RaceStorage';
import { t, tCheckpointLabel } from '../i18n/i18n';
import type { CourseData } from '../maps/SandboxMap';
import { renderMedalSvg } from './GameIcons';
import { routeDrawing, type RunPoint } from './runComparison';

export function timeDifference(ms: number): string {
  if (ms === 0) return t('timeTied');
  return `${ms > 0 ? '+' : '−'}${(Math.abs(ms) / 1000).toFixed(3)}`;
}

export function checkpointName(course: CourseData, id: number | null): string {
  if (id === null) return t('resultFinish');
  const cp = course.checkpoints.find(c => c.id === id);
  return cp ? tCheckpointLabel(course.id, cp.id, cp.label) : `CP ${id}`;
}

function medalTargets(medals: CourseMedals): HTMLElement {
  const line = document.createElement('div');
  line.className = 'target-line';
  for (const tier of ['gold', 'silver', 'bronze'] as const) {
    const value = document.createElement('span');
    value.innerHTML = renderMedalSvg(tier, 18);
    value.append(formatFinishTime(medals[tier]));
    line.append(value);
  }
  return line;
}

export function splitTable(course: CourseData, rows: RunPoint[]): HTMLElement {
  const box = document.createElement('div');
  const table = document.createElement('table');
  table.className = 'run-splits';
  const head = table.createTHead().insertRow();
  for (const label of [t('resultSplits'), t('resultNow'), t('resultPrior'), t('resultChange'), t('resultSection')]) {
    const cell = document.createElement('th');
    cell.scope = 'col';
    cell.textContent = label;
    head.append(cell);
  }
  const body = table.createTBody();
  for (const point of rows) {
    const row = body.insertRow();
    const name = document.createElement('th');
    name.scope = 'row';
    name.textContent = checkpointName(course, point.id);
    row.append(name);
    const values = [
      point.current == null ? t('finishSkipped') : formatFinishTime(point.current),
      point.previous == null ? t('resultNoMatch') : formatFinishTime(point.previous),
      point.deltaMs === null ? '—' : timeDifference(point.deltaMs),
      point.sectionMs === null ? '—' : timeDifference(point.sectionMs),
    ];
    values.forEach((text, index) => {
      const cell = row.insertCell();
      cell.dataset.label = head.cells[index + 1].textContent ?? '';
      const diff = index === 2 ? point.deltaMs : index === 3 ? point.sectionMs : null;
      if (diff) cell.className = diff < 0 ? 'ahead' : 'behind';
      cell.textContent = text;
    });
  }
  box.append(table, medalTargets(course.medals));
  return box;
}

export interface RouteData {
  currentFrames: GhostFrame[];
  previousFrames: GhostFrame[];
  finishTimeSec: number;
  prevBestSec: number | null;
  course: CourseData;
}

function tag(x: number, y: number, label: string, isFinish = false): string {
  const left = x < 55, right = x > 305;
  // The projection reserves 27.5 units above and below. Keep the finish
  // caption below its flag even for courses ending on the lowest platform.
  const targetY = isFinish ? y + 20 : y - 14;
  return `<text x="${x}" y="${targetY}" text-anchor="${left ? 'start' : right ? 'end' : 'middle'}">${label}</text>`;
}

export class RoutePanel {
  private panel = document.getElementById('finish-details')!;
  private graph = document.getElementById('route-graph')!;
  private legend = document.getElementById('route-legend')!;
  private current = document.getElementById('btn-route-current')!;
  private previous = document.getElementById('btn-route-previous')!;
  private toggle = document.getElementById('btn-finish-splits')!;
  private heading = document.getElementById('finish-splits-head')!;
  private details = document.getElementById('finish-splits-body')!;
  private hasPrior = false;
  private hasRoute = false;
  private track = { current: true, previous: true };

  constructor() {
    this.toggle.addEventListener('click', () => this.showDetails(this.details.hidden));
    this.current.addEventListener('click', () => this.toggleLine('current'));
    this.previous.addEventListener('click', () => this.toggleLine('previous'));
  }

  private toggleLine(line: 'current' | 'previous'): void {
    if (!this.hasPrior) return;
    this.track[line] = !this.track[line];
    if (!this.track.current && !this.track.previous) this.track[line === 'current' ? 'previous' : 'current'] = true;
    this.refreshLines();
  }

  private refreshLines(): void {
    for (const line of ['previous', 'current'] as const) {
      this[line].setAttribute('aria-pressed', String(this.track[line]));
      this.graph.classList.toggle(`hide-${line}`, !this.track[line]);
    }
  }

  private showDetails(visible: boolean): void {
    this.graph.hidden = visible;
    this.legend.hidden = visible || !this.hasPrior;
    this.details.hidden = !visible;
    const route = this.hasPrior ? t('resultRoutes') : t('resultRoute');
    this.heading.textContent = visible ? t('resultDetails') : route;
    this.toggle.hidden = !this.hasRoute;
    this.toggle.textContent = visible ? route : t('resultDetails');
    this.toggle.setAttribute('aria-expanded', String(visible));
    this.panel.classList.toggle('show-table', visible);
    this.details.scrollTop = 0;
  }

  render(data: RouteData, rows: RunPoint[]): void {
    const { currentFrames, previousFrames, finishTimeSec, prevBestSec } = data;
    const drawing = routeDrawing(currentFrames, previousFrames, finishTimeSec, prevBestSec, rows);
    this.hasRoute = !!drawing;
    this.hasPrior = !!drawing?.previous;
    this.track = { current: true, previous: this.hasPrior };
    this.details.replaceChildren(splitTable(data.course, rows));
    this.graph.replaceChildren();
    this.refreshLines();
    const missing = !drawing || (prevBestSec !== null && !this.hasPrior);
    this.showDetails(missing);
    if (missing) {
      const warning = document.createElement('p');
      warning.textContent = t('resultNoReplay');
      this.details.prepend(warning);
      if (!drawing) return;
    }
    if (this.hasPrior && prevBestSec !== null) {
      this.current.textContent = `${t('resultNow')} ${formatFinishTime(finishTimeSec)}`;
      this.previous.textContent = `${t('resultPrior')} ${formatFinishTime(prevBestSec)}`;
    }
    const { start, finish, markers, previousMarkers } = drawing;
    const circle = (m: typeof markers[number], shared: boolean) =>
      `<g class="route-point${shared ? ' shared-point' : ''}" transform="translate(${m.x} ${m.y})">
        <circle r="9"/><text y="3.5" text-anchor="middle">${m.id}</text></g>`;
    // Only projected numeric coordinates and localized labels go into the SVG.
    this.graph.innerHTML = `<svg viewBox="0 0 360 300" role="img" aria-label="${this.hasPrior ? t('resultRoutes') : t('resultRoute')}">
      <g class="trail-old"><path class="route-line" d="${drawing.previous}"/></g>
      <g class="trail-now"><path class="route-line" d="${drawing.current}"/></g>
      <g class="trail-old">${previousMarkers.map(m => circle(m, markers.some(p => p.id === m.id))).join('')}</g>
      <g class="trail-now">${markers.map(m => circle(m, false)).join('')}</g>
      <circle cx="${start.x}" cy="${start.y}" r="5" fill="#fff2c6"/>
      ${tag(start.x, start.y, t('resultStart'))}
      <g transform="translate(${finish.x} ${finish.y})" stroke="#fff4d7" stroke-width="1.5">
        <path d="M0 1V-20H15L11-14L15-9H0" fill="#ff5263"/><circle r="3.2" fill="#ffdf7b"/>
      </g>${tag(finish.x, finish.y, t('resultFinish'), true)}
    </svg>`;
  }

  standings(): HTMLElement {
    this.showDetails(true);
    this.heading.textContent = t('resultStandings');
    this.toggle.hidden = true;
    return this.details;
  }
}
