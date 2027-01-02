import type { KeyBindings } from '../engine/input/KeyBindings';
import type { MasteryRank, MedalTier } from '../game/RaceStorage';
import { formatFinishTime, raceDeltaMs } from '../game/RaceStorage';
import type { RoomSnapshot } from '../game/RoomClient';
import { onLocaleChange, t, tCourseDisplayTitle, tDifficulty } from '../i18n/i18n';
import { getCourseMetaById } from '../maps/OfficialCourses';
import { renderMochiAvatarSvg, renderStarSvg, renderUiIcon } from './GameIcons';
import { compareRuns } from './runComparison';
import { checkpointName, RoutePanel, timeDifference, type RouteData } from './routePanel';

export interface FinishRivalSummary {
  rankNumber: number;
  nickname: string;
  timeSec: number;
}
export interface FinishRoomMatchData {
  room: RoomSnapshot;
  sessionPlayerId: string;
  isHost: boolean;
  personalOnly: boolean;
}
export interface FinishSummaryData extends RouteData {
  medalEarned: MedalTier;
  rankEarned: MasteryRank;
  starsCollected: number;
  totalStars: number;
  falls: number;
  currentSplits: Record<number, number>;
  prevSplits: Record<number, number>;
  hasGhostSaved: boolean;
  nextCourseId?: string | null;
  nextCourseName: string | null;
  playerNickname: string;
  rivalChallenge: FinishRivalSummary | null;
  roomMatch?: FinishRoomMatchData | null;
  boardAvailable: boolean;
}

type RankStatus = { online: boolean; rank?: number; totalPlayers?: number };
const element = (id: string) => document.getElementById(id)!;
const button = (id: string) => element(id) as HTMLButtonElement;
const seconds = (ms: number) => (Math.abs(ms) / 1000).toFixed(3);

function summaryText(data: FinishSummaryData, runs: ReturnType<typeof compareRuns>, collected: boolean, compact = false): string {
  const { course, totalStars, starsCollected, finishTimeSec, medalEarned, prevBestSec } = data;
  const parts: string[] = [];
  if (runs.changed) {
    parts.push(t('resultDifferent'));
    if (runs.tiedPrefix && !compact) parts.push(t('resultSameFlags', { n: runs.tiedPrefix }));
    const skipped = runs.previousPath.filter(id => !runs.currentPath.includes(id));
    const extra = runs.currentPath.filter(id => !runs.previousPath.includes(id));
    const list = (flags: number[]) => compact
      ? `CP ${flags.join(', ')}`
      : flags.map(id => checkpointName(course, id)).join(' / ');
    if (skipped.length) parts.push(t('resultBypass', { flags: list(skipped) }));
    if (extra.length) parts.push(t('resultExtra', { flags: list(extra) }));
    if (!skipped.length && !extra.length) parts.push(t('resultFlagOrder'));
  } else if (runs.gained && runs.gained.sectionMs !== null && runs.rows.length > 1) {
    const { from, id, sectionMs } = runs.gained;
    const start = from === null ? t('resultStart') : checkpointName(course, from);
    parts.push(`${t('resultSameSection')} · ${start} → ${checkpointName(course, id)}`,
      t('resultFaster', { sec: seconds(sectionMs) }));
  } else if (collected && totalStars && course.checkpoints.length) {
    parts.push(t('resultFullRun'));
  }
  if (runs.changed || runs.gained) return parts.join(' · ');
  if (medalEarned !== 'gold') {
    const next = medalEarned === 'silver' ? 'gold' : medalEarned === 'bronze' ? 'silver' : 'bronze';
    const ms = raceDeltaMs(finishTimeSec, course.medals[next]);
    const key = next === 'gold' ? 'finishHintNextGold' : next === 'silver' ? 'finishHintNextSilver' : 'finishHintNextBronze';
    if (ms > 0) parts.push(t(key, { sec: seconds(ms) }));
  } else if (totalStars > starsCollected) {
    parts.push(t('resultStarsLeft', { n: totalStars - starsCollected }));
  } else if (runs.currentPath.length < course.checkpoints.length) {
    parts.push(t('resultFlagsLeft', { n: course.checkpoints.length - runs.currentPath.length }));
  } else if (prevBestSec !== null && raceDeltaMs(finishTimeSec, prevBestSec) > 0) {
    parts.push(t('resultKeep'));
  }
  return parts.join(' · ');
}

export class FinishModal {
  private root = element('finish-modal');
  private panel = new RoutePanel();
  private retry = button('btn-finish-retry');
  private next = button('btn-finish-next');
  private primary = this.retry;
  private board = button('btn-finish-leaderboard');
  private data?: FinishSummaryData;
  private rank?: RankStatus;
  private runId = 0;
  private lastStandings = '';
  visible = false;

  constructor(
    private readonly bindings: KeyBindings,
    private readonly onRetry: () => void,
    private readonly onNextCourse: () => void,
    private readonly onOpenCourses: () => void,
    private readonly onOpenLeaderboard: (focusNickname?: boolean) => void,
    private readonly onHostRematch: () => void,
    private readonly onOpenRoom: () => void,
    private readonly onExploreAfterFinish: () => void
  ) {
    this.retry.addEventListener('click', () => {
      if (this.data?.roomMatch) {
        if (this.data.roomMatch.isHost && !this.data.roomMatch.personalOnly) this.onHostRematch();
        return;
      }
      this.hide();
      this.onRetry();
    });
    this.next.addEventListener('click', () => {
      const room = !!this.data?.roomMatch;
      this.hide();
      if (room) this.onOpenRoom();
      else this.onNextCourse();
    });
    this.board.addEventListener('click', () => {
      this.hide();
      this.onOpenLeaderboard(false);
    });
    button('btn-finish-rename').addEventListener('click', () => {
      this.hide();
      this.onOpenLeaderboard(true);
    });
    button('btn-finish-courses').addEventListener('click', () => {
      this.hide();
      this.onOpenCourses();
    });
    for (const id of ['btn-finish-dismiss', 'btn-finish-close']) {
      button(id).addEventListener('click', () => {
        this.hide();
        this.onExploreAfterFinish();
      });
    }
    onLocaleChange(() => {
      if (this.visible && this.data) this.render(this.data);
    });
  }

  /** The token keeps delayed leaderboard replies tied to the correct race. */
  show(data: FinishSummaryData): number {
    this.runId++;
    this.rank = undefined;
    this.data = data;
    this.visible = true;
    this.render(data);
    this.root.classList.remove('hidden');
    this.root.querySelector('.finish-body')!.scrollTop = 0;
    this.root.querySelector('.finish-score')!.scrollTop = 0;
    this.primary.focus({ preventScroll: true });
    return this.runId;
  }

  private render(data: FinishSummaryData): void {
    this.lastStandings = '';
    const meta = getCourseMetaById(data.course.id);
    const match = data.roomMatch;
    const racing = !!match && !match.personalOnly;
    this.root.classList.toggle('is-podium', racing);
    const stage = meta ? tCourseDisplayTitle(meta.id, meta.code, data.course.name) : data.course.name;
    const title = element('finish-course-title');
    title.textContent = stage;
    if (meta) {
      const tier = document.createElement('small');
      tier.textContent = tDifficulty(meta.difficulty);
      title.append(tier);
    }
    element('finish-mode').textContent = match ? `${t('resultMatch')} · ${match.room.code}`
      : meta && !data.nextCourseName ? `${t('resultSolo')} · ${t('resultLast')}` : t('resultSolo');
    const [whole, fraction] = formatFinishTime(data.finishTimeSec).split('.');
    element('finish-time').innerHTML = `${whole}<small>.${fraction}</small>`;
    const runs = compareRuns(data.course.checkpoints.map(cp => cp.id), data.currentSplits, data.prevSplits,
      data.finishTimeSec, data.prevBestSec);
    const collected = (data.totalStars > 0 || data.course.checkpoints.length > 0) &&
      data.totalStars === data.starsCollected && runs.currentPath.length === data.course.checkpoints.length;
    const medal = data.medalEarned === 'none' ? '' : t(data.medalEarned === 'gold'
      ? 'resultGold' : data.medalEarned === 'silver' ? 'resultSilver' : 'resultBronze');
    element('finish-stats').innerHTML = `<span class="run-rank"><b>${data.rankEarned}</b>${medal}</span>
      ${data.totalStars ? `<span>${renderStarSvg(true, 18)}${data.starsCollected} / ${data.totalStars}</span>` : ''}
      ${data.course.checkpoints.length ? `<span>${renderUiIcon('flag', 17)}${runs.currentPath.length} / ${data.course.checkpoints.length}</span>` : ''}
      <span>${renderUiIcon('droplet', 16)}${data.falls ? t('finishFallsCount', { count: data.falls }) : t('finishZeroFalls')}</span>`;
    const delta = element('finish-delta');
    const verdict = element('finish-verdict');
    const gap = data.prevBestSec === null ? null : raceDeltaMs(data.finishTimeSec, data.prevBestSec);
    delta.hidden = racing;
    element('finish-place').hidden = !racing;
    element('finish-room-count').hidden = !racing;
    verdict.textContent = racing ? t('resultPlace') : match ? t('resultWarmup') : gap === null ? t('resultFirst')
      : gap < 0 ? t('resultBest') : collected && gap > 0 ? t('resultCollect')
      : gap === 0 ? t('resultTied') : t('resultCleared');
    delta.className = gap === 0 ? '' : gap !== null && gap > 0 ? 'behind' : 'ahead';
    delta.textContent = gap === null ? t('resultFirstTime')
      : gap === 0 ? t('timeTied') : t(gap < 0 ? 'resultFaster' : 'resultSlower', { sec: seconds(gap) });
    if (data.prevBestSec !== null) {
      const previous = document.createElement('small');
      previous.textContent = `${t('resultPrior')} ${formatFinishTime(data.prevBestSec)}`;
      delta.append(previous);
    }
    const rival = element('finish-rival');
    rival.hidden = !data.rivalChallenge;
    if (data.rivalChallenge) {
      const opponent = data.rivalChallenge;
      const ms = raceDeltaMs(data.finishTimeSec, opponent.timeSec);
      rival.textContent = `#${opponent.rankNumber} ${opponent.nickname} · ${timeDifference(ms)}`;
    }
    if (racing) {
      this.panel.standings().replaceChildren();
      this.updateRoomStandings(match.room, match.sessionPlayerId, match.isHost);
    } else {
      const hint = element('finish-next-hint');
      hint.textContent = summaryText(data, runs, collected);
      if (runs.changed) {
        const full = document.createElement('span');
        const brief = document.createElement('span');
        full.className = 'hint-full';
        full.textContent = hint.textContent;
        brief.className = 'hint-brief';
        brief.textContent = summaryText(data, runs, collected, true);
        hint.replaceChildren(full, brief);
      }
      this.panel.render(data, runs.rows);
      this.actions(data);
    }
    this.rankLine();
  }

  private actions(data: FinishSummaryData): void {
    const match = data.roomMatch;
    const racing = match && !match.personalOnly;
    const focusedPrimary = document.activeElement === this.primary;
    const canRetry = !match || (racing && match.isHost);
    this.retry.hidden = !canRetry;
    this.next.hidden = !match && !data.nextCourseName;
    this.board.hidden = !data.boardAvailable;
    button('btn-finish-courses').hidden = !!match;
    this.primary = this.next.hidden || (match?.isHost && racing && match.room.phase === 'finished')
      ? this.retry : this.next;
    const label = (btn: HTMLButtonElement, text: string, key: string, icon: 'retry' | 'users' | 'arrowRight' | 'play') => {
      btn.className = btn === this.primary ? 'race-primary' : 'finish-secondary';
      btn.innerHTML = renderUiIcon(icon, 17);
      const caption = document.createElement('span');
      caption.textContent = btn.title = text;
      const cap = document.createElement('em');
      cap.className = 'key-glyph dark';
      cap.textContent = key;
      btn.append(caption, cap);
    };
    const reset = this.bindings.getPrimaryLabel('reset');
    if (match) {
      label(this.next, t('finishBtnReturnRoom'), this.bindings.getPrimaryLabel('toggleRooms'), 'users');
      if (canRetry) label(this.retry, t('resultRematch'), reset, 'play');
    } else {
      const rival = data.rivalChallenge;
      const retry = rival ? t('finishBtnRetryRival', { rank: rival.rankNumber, nick: rival.nickname })
        : t(this.next.hidden && data.hasGhostSaved ? 'resultRetryGhost' : 'finishBtnRetry');
      label(this.retry, retry, reset, 'retry');
      if (!this.next.hidden) {
        const meta = data.nextCourseId ? getCourseMetaById(data.nextCourseId) : null;
        const name = meta ? tCourseDisplayTitle(meta.id, meta.code, meta.name) : data.nextCourseName;
        label(this.next, `${t('resultNext')}  ${name}`, 'SPACE', 'arrowRight');
      }
    }
    this.root.classList.toggle('one-action', this.next.hidden || this.retry.hidden);
    if (focusedPrimary) this.primary.focus({ preventScroll: true });
  }

  updateRoomStandings(room: RoomSnapshot, sessionPlayerId: string, isHost: boolean): void {
    const data = this.data;
    const prior = data?.roomMatch;
    if (!this.visible || !data || !prior || prior.personalOnly || prior.room.code !== room.code ||
        prior.room.raceStartAtMs !== room.raceStartAtMs || prior.room.courseId !== room.courseId) return;
    const sorted = [...room.players].sort((a, b) =>
      (a.place ?? Infinity) - (b.place ?? Infinity) || b.checkpointId - a.checkpointId || b.progress - a.progress);
    const signature = JSON.stringify([room.phase, isHost, sessionPlayerId, sorted.map(p =>
      [p.playerId, p.nickname, p.isHost, p.colorHex, p.finished, p.place, p.finishTimeSec, Math.round(p.progress * 100)])]);
    if (signature === this.lastStandings) return;
    const first = !this.lastStandings;
    this.lastStandings = signature;
    const resetActions = first || prior.isHost !== isHost || prior.room.phase !== room.phase;
    data.roomMatch = { room, sessionPlayerId, isHost, personalOnly: false };
    const me = sorted.find(p => p.playerId === sessionPlayerId);
    const done = sorted.filter(p => p.finished).length;
    const ended = room.phase === 'finished';
    const place = element('finish-place');
    place.classList.toggle('pending', !me?.place);
    place.textContent = me?.finished && me.place ? `#${me.place}` : t(ended ? 'resultDnf' : 'resultPending');
    if (me?.finished && me.place) place.insertAdjacentHTML('beforeend', renderMochiAvatarSvg(me.colorHex, 70, 'done'));
    element('finish-room-count').textContent = t('resultComplete', { done, total: sorted.length });
    element('finish-next-hint').textContent = ended ? t('resultEnded')
      : t('resultOthers', { n: sorted.filter(p => !p.finished && p.playerId !== sessionPlayerId).length });
    const list = element('finish-splits-body');
    const savedScroll = list.scrollTop;
    const fragment = document.createDocumentFragment();
    for (const player of sorted) {
      const row = document.createElement('div');
      const self = player.playerId === sessionPlayerId;
      row.className = `race-place${self ? ' is-me' : ''}`;
      row.innerHTML = `<strong>${player.finished && player.place ? '#' + player.place : '–'}</strong>
        ${renderMochiAvatarSvg(player.colorHex, 27, player.finished ? 'done' : 'normal')}<b></b><span></span>`;
      row.querySelector('b')!.textContent = player.nickname + (self ? ` · ${t('lbTagMe')}` : '');
      row.querySelector('span')!.textContent = player.finished && player.finishTimeSec != null
        ? formatFinishTime(player.finishTimeSec) : ended ? t('resultDnf')
        : t('finishPodiumRacing', { pct: Math.round(player.progress * 100) });
      fragment.append(row);
    }
    list.replaceChildren(fragment);
    list.scrollTop = savedScroll;
    if (resetActions) this.actions(data);
  }

  updateOnlineRank(runId: number, status: RankStatus): void {
    if (!this.visible || runId !== this.runId) return;
    this.rank = status;
    this.rankLine();
  }

  private rankLine(): void {
    if (!this.data) return;
    const { boardAvailable, playerNickname } = this.data;
    const status = this.rank;
    element('finish-rank-line').textContent = boardAvailable && !status ? t('resultPosting')
      : status?.online && status.rank && status.totalPlayers
        ? t('resultCourseRank', { rank: status.rank, total: status.totalPlayers })
        : t('resultLocal');
    button('btn-finish-rename').hidden = !boardAvailable;
    button('btn-finish-rename').title = `${playerNickname} · ${t('finishRenameBtn')}`;
  }

  hide(): void {
    this.visible = false;
    this.root.classList.add('hidden');
    this.data = undefined;
  }

  triggerConfirm(): void {
    if (this.visible) this.primary.click();
  }

  triggerRetry(): void {
    if (this.visible) (this.retry.hidden ? this.primary : this.retry).click();
  }
}
