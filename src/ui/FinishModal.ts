import { CourseData } from '../maps/SandboxMap';
import { getCourseMetaById } from '../maps/OfficialCourses';
import {
  CourseMedals,
  MasteryRank,
  MedalTier,
  evaluateMedal,
  formatDelta,
  formatRaceTime,
} from '../game/RaceStorage';
import { RoomPlayerSnapshot, RoomSnapshot } from '../game/RoomClient';
import { onLocaleChange, t, tCheckpointLabel, tCourseDisplayTitle } from '../i18n/i18n';
import {
  renderMedalSvg,
  renderRankCrestSvg,
  renderStarRowSvg,
  renderUiIcon,
} from './GameIcons';

export interface FinishRivalSummary {
  rankNumber: number;
  nickname: string;
  timeSec: number;
}

export interface FinishRoomMatchData {
  room: RoomSnapshot;
  sessionPlayerId: string;
  isHost: boolean;
}

export interface FinishSummaryData {
  course: CourseData;
  finishTimeSec: number;
  medalEarned: MedalTier;
  rankEarned: MasteryRank;
  starsCollected: number;
  totalStars: number;
  falls: number;
  isNewPb: boolean;
  prevBestSec: number | null;
  currentSplits: Record<number, number>;
  prevSplits: Record<number, number>;
  hasGhostSaved: boolean;
  nextCourseId?: string | null;
  nextCourseName: string | null;
  playerNickname: string;
  rivalChallenge: FinishRivalSummary | null;
  roomMatch?: FinishRoomMatchData | null;
}

function medalTitle(tier: MedalTier): string {
  switch (tier) {
    case 'gold':
      return t('finishMedalGold');
    case 'silver':
      return t('finishMedalSilver');
    case 'bronze':
      return t('finishMedalBronze');
    default:
      return t('finishMedalNone');
  }
}

export class FinishModal {
  private root: HTMLElement;
  private elCourseTitle: HTMLElement;
  private elSunburst: HTMLElement;
  private elRankEmblem: HTMLElement;
  private elMedalIcon: HTMLElement;
  private elMedalBadge: HTMLElement;
  private elPbBanner: HTMLElement;
  private elPerfectBadge: HTMLElement;
  private elStarsRow: HTMLElement;
  private elTime: HTMLElement;
  private elDelta: HTMLElement;
  private elNextHint: HTMLElement;
  private elOnlineStrip: HTMLElement;
  private elSplitsHead: HTMLElement;
  private elSplitsBody: HTMLElement;
  private elMedalTargets: HTMLElement;
  private btnRetry: HTMLButtonElement;
  private btnNext: HTMLButtonElement;
  private btnLeaderboard: HTMLButtonElement;
  private btnCourses: HTMLButtonElement;
  private btnClose: HTMLButtonElement;
  private hasNext = false;
  private isRoomMode = false;
  private isRoomHost = false;
  private currentCourseMedals: CourseMedals | null = null;
  private currentTotalStars = 0;
  private lastData: FinishSummaryData | null = null;
  private lastOnlineStatus: {
    online: boolean;
    rank?: number;
    totalPlayers?: number;
    isNewBest?: boolean;
  } | null = null;

  visible = false;

  constructor(
    private readonly onRetry: () => void,
    private readonly onNextCourse: () => void,
    private readonly onOpenCourses: () => void,
    private readonly onOpenLeaderboard: (focusNickname?: boolean) => void,
    private readonly onHostRematch: () => void,
    private readonly onOpenRoom: () => void,
    private readonly onExploreAfterFinish?: () => void
  ) {
    this.root = document.getElementById('finish-modal')!;
    this.elCourseTitle = document.getElementById('finish-course-title')!;
    this.elSunburst = document.getElementById('results-sunburst')!;
    this.elRankEmblem = document.getElementById('finish-rank-emblem')!;
    this.elMedalIcon = document.getElementById('finish-medal-icon')!;
    this.elMedalBadge = document.getElementById('finish-medal-badge')!;
    this.elPbBanner = document.getElementById('finish-pb-banner')!;
    this.elPerfectBadge = document.getElementById('finish-perfect-badge')!;
    this.elStarsRow = document.getElementById('finish-stars-row')!;
    this.elTime = document.getElementById('finish-time')!;
    this.elDelta = document.getElementById('finish-delta')!;
    this.elNextHint = document.getElementById('finish-next-hint')!;
    this.elOnlineStrip = document.getElementById('finish-online-strip')!;
    this.elSplitsHead = document.getElementById('finish-splits-head')!;
    this.elSplitsBody = document.getElementById('finish-splits-body')!;
    this.elMedalTargets = document.getElementById('finish-medal-targets')!;
    this.btnRetry = document.getElementById('btn-finish-retry') as HTMLButtonElement;
    this.btnNext = document.getElementById('btn-finish-next') as HTMLButtonElement;
    this.btnLeaderboard = document.getElementById('btn-finish-leaderboard') as HTMLButtonElement;
    this.btnCourses = document.getElementById('btn-finish-courses') as HTMLButtonElement;
    this.btnClose = document.getElementById('btn-finish-close') as HTMLButtonElement;

    this.btnRetry.addEventListener('click', () => {
      this.hide();
      if (this.isRoomMode) {
        if (this.isRoomHost) this.onHostRematch();
        else this.onOpenRoom();
      } else {
        this.onRetry();
      }
      this.btnRetry.blur();
    });

    this.btnNext.addEventListener('click', () => {
      this.hide();
      if (this.isRoomMode) {
        this.onOpenRoom();
      } else {
        this.onNextCourse();
      }
      this.btnNext.blur();
    });

    this.btnLeaderboard.addEventListener('click', () => {
      this.hide();
      this.onOpenLeaderboard(false);
      this.btnLeaderboard.blur();
    });

    this.btnCourses.addEventListener('click', () => {
      this.hide();
      this.onOpenCourses();
      this.btnCourses.blur();
    });

    this.btnClose.addEventListener('click', () => {
      this.hide();
      this.onExploreAfterFinish?.();
      this.btnClose.blur();
    });

    onLocaleChange(() => {
      if (this.visible && this.lastData) {
        const cachedStatus = this.lastOnlineStatus;
        this.show(this.lastData);
        if (cachedStatus) {
          this.renderOnlineStrip(
            this.lastData.playerNickname,
            this.lastData.finishTimeSec,
            this.lastData.rivalChallenge,
            cachedStatus
          );
        }
      }
    });
  }

  private getLocalizedCourseTitle(courseId: string, fallback: string): string {
    const meta = getCourseMetaById(courseId);
    return meta ? tCourseDisplayTitle(meta.id, meta.code, fallback) : fallback;
  }

  show(data: FinishSummaryData): void {
    this.lastData = data;
    this.lastOnlineStatus = null;
    this.visible = true;
    this.hasNext = Boolean(data.nextCourseName);
    this.isRoomMode = Boolean(data.roomMatch);
    this.isRoomHost = Boolean(data.roomMatch?.isHost);
    this.currentCourseMedals = data.course.medals;
    this.currentTotalStars = data.totalStars;

    const localizedCourse = this.getLocalizedCourseTitle(data.course.id, data.course.name);
    this.elCourseTitle.textContent = data.roomMatch
      ? t('finishRoomClear', { code: data.roomMatch.room.code, name: localizedCourse })
      : t('finishStageClear', { name: localizedCourse });

    // Rotating celebratory sunburst behind S & A ranks + snappy impact stamp animation!
    this.elSunburst.className =
      data.rankEarned === 'S'
        ? 'results-sunburst'
        : data.rankEarned === 'A'
          ? 'results-sunburst tier-A'
          : 'results-sunburst hidden';

    this.elRankEmblem.classList.remove('animate-in');
    this.elRankEmblem.innerHTML = renderRankCrestSvg(data.rankEarned, 100);
    void this.elRankEmblem.offsetWidth; // restart CSS keyframe cleanly
    this.elRankEmblem.classList.add('animate-in');

    this.elMedalIcon.innerHTML = renderMedalSvg(data.medalEarned, 58);
    this.elMedalBadge.textContent = medalTitle(data.medalEarned);

    this.elPbBanner.classList.toggle('hidden', !data.isNewPb);
    this.elPerfectBadge.classList.toggle('hidden', data.falls > 0);

    // Bespoke SVG Star Crystals + droplet fall counter
    const fallsText =
      data.falls === 0 ? t('finishZeroFalls') : t('finishFallsCount', { count: data.falls });
    this.elStarsRow.innerHTML = `
      ${data.totalStars > 0 ? `<span class="results-star-icons">${renderStarRowSvg(data.starsCollected, data.totalStars, 22)}</span>` : ''}
      <span class="results-falls-meta">${renderUiIcon('droplet', 13)} ${fallsText}</span>
    `;

    this.elTime.textContent = formatRaceTime(data.finishTimeSec);

    if (data.prevBestSec !== null) {
      const diff = data.finishTimeSec - data.prevBestSec;
      this.elDelta.textContent = t('finishDeltaPb', { delta: formatDelta(diff) });
      this.elDelta.className = `results-delta mono ${diff <= 0 ? 'delta-fast' : 'delta-slow'}`;
    } else {
      this.elDelta.textContent = t('finishFirstRun');
      this.elDelta.className = 'results-delta delta-first';
    }

    this.elNextHint.textContent = this.buildNextMedalHint(data.finishTimeSec, data.course.medals);

    // Live Rival Duel Verdict + Leaderboard Submission Status Strip
    this.renderOnlineStrip(data.playerNickname, data.finishTimeSec, data.rivalChallenge, null);

    // Multiplayer Room Podium OR Single-Player Splits Table
    if (data.roomMatch) {
      this.renderRoomPodium(
        data.roomMatch.room,
        data.roomMatch.sessionPlayerId,
        data.roomMatch.isHost
      );
    } else {
      this.elSplitsHead.textContent = t('finishSplitsHead');
      this.elSplitsBody.innerHTML = '';
      for (const cp of data.course.checkpoints) {
        const cur = data.currentSplits[cp.id];
        const prev = data.prevSplits[cp.id];
        const row = document.createElement('div');
        row.className = 'split-row';

        const nameEl = document.createElement('span');
        nameEl.className = 'split-name';
        nameEl.textContent = tCheckpointLabel(data.course.id, cp.id, cp.label);

        const timeEl = document.createElement('span');
        timeEl.className = 'split-time mono';
        timeEl.textContent = cur !== undefined ? formatRaceTime(cur) : t('finishSkipped');

        const deltaEl = document.createElement('span');
        deltaEl.className = 'split-delta mono';
        if (cur !== undefined && prev !== undefined) {
          const d = cur - prev;
          deltaEl.textContent = formatDelta(d);
          deltaEl.classList.add(d <= 0 ? 'delta-fast' : 'delta-slow');
        } else {
          deltaEl.textContent = '--';
        }

        row.append(nameEl, timeEl, deltaEl);
        this.elSplitsBody.appendChild(row);
      }

      const finRow = document.createElement('div');
      finRow.className = 'split-row split-row-final';
      const finName = document.createElement('span');
      finName.className = 'split-name';
      finName.textContent = 'FINISH';
      const finTime = document.createElement('span');
      finTime.className = 'split-time mono';
      finTime.textContent = formatRaceTime(data.finishTimeSec);
      const finDelta = document.createElement('span');
      finDelta.className = 'split-delta mono';
      if (data.prevBestSec !== null) {
        const d = data.finishTimeSec - data.prevBestSec;
        finDelta.textContent = formatDelta(d);
        finDelta.classList.add(d <= 0 ? 'delta-fast' : 'delta-slow');
      } else {
        finDelta.textContent = 'NEW PB';
        finDelta.classList.add('delta-fast');
      }
      finRow.append(finName, finTime, finDelta);
      this.elSplitsBody.appendChild(finRow);
    }

    // Bespoke SVG Medal Targets Strip (Gold / Silver / Bronze)
    const m = data.course.medals;
    this.elMedalTargets.innerHTML = `
      <div class="target-medal-cell mono ${data.finishTimeSec <= m.gold ? 'earned' : ''}">
        ${renderMedalSvg('gold', 22)} <span>${formatRaceTime(m.gold)}</span>
      </div>
      <div class="target-medal-cell mono ${data.finishTimeSec <= m.silver ? 'earned' : ''}">
        ${renderMedalSvg('silver', 22)} <span>${formatRaceTime(m.silver)}</span>
      </div>
      <div class="target-medal-cell mono ${data.finishTimeSec <= m.bronze ? 'earned' : ''}">
        ${renderMedalSvg('bronze', 22)} <span>${formatRaceTime(m.bronze)}</span>
      </div>
    `;

    this.syncActionButtons(data);

    this.root.classList.remove('hidden');
  }

  private syncActionButtons(data: FinishSummaryData): void {
    if (data.roomMatch) {
      this.btnCourses.classList.add('hidden');
      if (data.roomMatch.isHost) {
        this.btnRetry.innerHTML = `${renderUiIcon('play', 14)} ${t('finishBtnHostRematch')}`;
        this.btnNext.innerHTML = `${renderUiIcon('users', 14)} ${t('finishBtnHostRoom')} <em class="key-glyph dark">P</em>`;
        this.btnNext.classList.remove('hidden');
      } else {
        this.btnRetry.innerHTML = `${renderUiIcon('users', 14)} ${t('finishBtnGuestWait')} <em class="key-glyph dark">P</em>`;
        this.btnNext.classList.add('hidden');
      }
      return;
    }

    this.btnCourses.classList.remove('hidden');
    if (data.rivalChallenge) {
      const safeRival = data.rivalChallenge.nickname
        .replace(/&/g, '&amp;')
        .replace(/</g, '&lt;')
        .replace(/>/g, '&gt;');
      this.btnRetry.innerHTML = `${renderUiIcon('retry', 15)} ${t('finishBtnRetryRival', {
        rank: data.rivalChallenge.rankNumber,
        nick: safeRival,
      })} <em class="key-glyph dark">R</em>`;
    } else if (data.hasGhostSaved) {
      this.btnRetry.innerHTML = `${renderUiIcon('retry', 15)} ${t('finishBtnRetryPb')} <em class="key-glyph dark">R</em>`;
    } else {
      this.btnRetry.innerHTML = `${renderUiIcon('retry', 15)} ${t('finishBtnRetry')} <em class="key-glyph dark">R</em>`;
    }

    if (data.nextCourseName) {
      const localizedNext = data.nextCourseId
        ? this.getLocalizedCourseTitle(data.nextCourseId, data.nextCourseName)
        : data.nextCourseName;
      this.btnNext.innerHTML = `${renderUiIcon('arrowRight', 15)} ${t('finishBtnNext', {
        name: localizedNext,
      })}`;
      this.btnNext.classList.remove('hidden');
    } else {
      this.btnNext.classList.add('hidden');
    }
  }

  /**
   * Live-updates the Multiplayer Room Podium inside the Finish screen as other racers finish!
   */
  updateRoomStandings(room: RoomSnapshot, sessionPlayerId: string, isHost: boolean): void {
    if (!this.visible || !this.isRoomMode) return;
    this.isRoomHost = isHost;
    if (this.lastData && this.lastData.roomMatch) {
      this.lastData = {
        ...this.lastData,
        roomMatch: { room, sessionPlayerId, isHost },
      };
    }
    this.renderRoomPodium(room, sessionPlayerId, isHost);
    if (isHost) {
      this.btnRetry.innerHTML = `${renderUiIcon('play', 14)} ${t('finishBtnHostRematch')}`;
      this.btnNext.innerHTML = `${renderUiIcon('users', 14)} ${t('finishBtnHostRoom')} <em class="key-glyph dark">P</em>`;
      this.btnNext.classList.remove('hidden');
    } else {
      this.btnRetry.innerHTML = `${renderUiIcon('users', 14)} ${t('finishBtnGuestWait')} <em class="key-glyph dark">P</em>`;
      this.btnNext.classList.add('hidden');
    }
  }

  private renderRoomPodium(
    room: RoomSnapshot,
    sessionPlayerId: string,
    _isHost: boolean
  ): void {
    const doneCount = room.players.filter((p) => p.finished).length;
    this.elSplitsHead.textContent = t('finishPodiumHead', {
      code: room.code,
      done: doneCount,
      total: room.players.length,
    });

    const sorted: RoomPlayerSnapshot[] = [...room.players].sort((a, b) => {
      if (a.finished && b.finished) return (a.place ?? 99) - (b.place ?? 99);
      if (a.finished !== b.finished) return a.finished ? -1 : 1;
      if (a.checkpointId !== b.checkpointId) return b.checkpointId - a.checkpointId;
      return b.progress - a.progress;
    });

    this.elSplitsBody.innerHTML = '';
    sorted.forEach((p, idx) => {
      const rankNum = p.finished && p.place ? p.place : idx + 1;
      const isMe = p.playerId === sessionPlayerId;
      const safeNick = p.nickname
        .replace(/&/g, '&amp;')
        .replace(/</g, '&lt;')
        .replace(/>/g, '&gt;');
      const row = document.createElement('div');
      row.className = `podium-row${rankNum === 1 && p.finished ? ' place-1' : ''}${isMe ? ' is-me' : ''}`;

      const placeHtml =
        rankNum === 1 && p.finished
          ? `${renderUiIcon('crown', 13)} #1`
          : `#${rankNum}`;

      let metaHtml = '';
      let timeHtml = '';
      if (p.finished && p.finishTimeSec !== null) {
        const medal = this.currentCourseMedals
          ? evaluateMedal(p.finishTimeSec, this.currentCourseMedals)
          : 'none';
        metaHtml = `${renderMedalSvg(medal, 20)}${
          this.currentTotalStars > 0
            ? renderStarRowSvg(p.stars, this.currentTotalStars, 12)
            : ''
        }`;
        timeHtml = `<span class="podium-time mono">${formatRaceTime(p.finishTimeSec)}</span>`;
      } else {
        timeHtml = `<span class="podium-racing mono">${t('finishPodiumRacing', {
          pct: Math.round(p.progress * 100),
        })}</span>`;
      }

      row.innerHTML = `
        <span class="podium-place mono">${placeHtml}</span>
        <span class="podium-player">
          <span class="lb-player-dot" style="background:${p.colorHex}"></span>
          <span class="podium-name">${safeNick}</span>
          ${p.isHost ? `<span class="room-host-tag">${t('roomHostLabel')}</span>` : ''}
          ${isMe ? `<span class="lb-me-tag">${t('lbTagMe')}</span>` : ''}
        </span>
        <span class="podium-meta">${metaHtml}</span>
        ${timeHtml}
      `;
      this.elSplitsBody.appendChild(row);
    });
  }

  /**
   * Called asynchronously right after the leaderboard API responds (~10ms) to stamp live rank!
   */
  updateOnlineRank(
    playerNickname: string,
    finishTimeSec: number,
    rival: FinishRivalSummary | null,
    status: { online: boolean; rank?: number; totalPlayers?: number; isNewBest?: boolean }
  ): void {
    this.lastOnlineStatus = status;
    if (!this.visible) return;
    this.renderOnlineStrip(playerNickname, finishTimeSec, rival, status);
  }

  private renderOnlineStrip(
    nickname: string,
    finishTimeSec: number,
    rival: FinishRivalSummary | null,
    status: { online: boolean; rank?: number; totalPlayers?: number; isNewBest?: boolean } | null
  ): void {
    const safeNick = nickname
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;');
    let rankLine = '';
    if (status === null) {
      rankLine = `<span class="online-rank-text">${renderUiIcon('trophy', 13)} ${t(
        'finishOnlineUploading',
        { nick: safeNick }
      )}</span>`;
    } else if (status.online && status.rank && status.totalPlayers) {
      const badge = status.isNewBest
        ? `<span class="online-new-tag">${t('finishOnlineNewBest')}</span>`
        : '';
      rankLine = `<span class="online-rank-text">${renderUiIcon('trophy', 13)} ${t(
        'finishOnlineRank',
        { rank: status.rank, total: status.totalPlayers, nick: safeNick }
      )} ${badge}</span>`;
    } else {
      rankLine = `<span class="online-rank-text muted">${renderUiIcon('trophy', 13)} ${t(
        'finishOnlineOffline',
        { nick: safeNick }
      )}</span>`;
    }

    let rivalHtml = '';
    if (rival) {
      const diff = finishTimeSec - rival.timeSec;
      const beat = diff < 0;
      const safeRival = rival.nickname
        .replace(/&/g, '&amp;')
        .replace(/</g, '&lt;')
        .replace(/>/g, '&gt;');
      rivalHtml = `<div class="online-rival-verdict ${beat ? 'beat' : 'behind'}">${renderUiIcon('swords', 13)} ${
        beat
          ? t('finishRivalBeat', {
              rank: rival.rankNumber,
              nick: safeRival,
              delta: formatDelta(diff),
            })
          : t('finishRivalBehind', {
              rank: rival.rankNumber,
              nick: safeRival,
              delta: formatDelta(diff),
            })
      }</div>`;
    }

    this.elOnlineStrip.innerHTML = `
      <div class="online-rank-row">
        ${rankLine}
        <button type="button" id="btn-finish-rename" class="online-rename-link">${t('finishRenameBtn')}</button>
      </div>
      ${rivalHtml}
    `;
    const renameBtn = this.elOnlineStrip.querySelector<HTMLButtonElement>('#btn-finish-rename');
    renameBtn?.addEventListener('click', () => {
      this.hide();
      this.onOpenLeaderboard(true);
    });
  }

  hide(): void {
    this.visible = false;
    this.root.classList.add('hidden');
  }

  /** Triggered when player presses Enter/Space on the results screen. */
  triggerConfirm(): void {
    this.hide();
    if (this.isRoomMode) {
      if (this.isRoomHost) this.onHostRematch();
      else this.onOpenRoom();
      return;
    }
    if (this.hasNext) {
      this.onNextCourse();
    } else {
      this.onRetry();
    }
  }

  private buildNextMedalHint(timeSec: number, medals: CourseMedals): string {
    if (timeSec <= medals.gold) {
      return t('finishHintGold');
    }
    if (timeSec <= medals.silver) {
      return t('finishHintNextGold', { sec: (timeSec - medals.gold).toFixed(2) });
    }
    if (timeSec <= medals.bronze) {
      return t('finishHintNextSilver', { sec: (timeSec - medals.silver).toFixed(2) });
    }
    return t('finishHintNextBronze', { sec: (timeSec - medals.bronze).toFixed(2) });
  }
}
