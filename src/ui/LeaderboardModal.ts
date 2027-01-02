import type {
  CourseBoardResponse,
  LeaderboardEntry,
  RivalGhostChallenge,
} from '../game/LeaderboardClient';
import type { Leaderboards } from '../platform/contracts';
import { HEADBAND_COLORS, PlayerProfile } from '../game/PlayerProfile';
import { formatFinishTime } from '../game/RaceStorage';
import { onLocaleChange, t, tCourseName, tDifficulty, tHeadbandColor } from '../i18n/i18n';
import { BIOME_THEMES } from '../maps/BiomeTheme';
import {
  COURSE_CATALOG,
  OFFICIAL_DIFFICULTY_TIERS,
  OfficialDifficultyTier,
  getCourseMetaById,
  getCoursesByDifficulty,
} from '../maps/OfficialCourses';
import {
  renderMedalSvg,
  renderRankCrestSvg,
  renderStarRowSvg,
  renderUiIcon,
} from './GameIcons';

export interface LeaderboardModalCallbacks {
  onChallengeRival: (courseId: string, challenge: RivalGhostChallenge) => void;
  onClearRival: () => void;
  onProfileUpdated: (nickname: string, colorHex: string) => void;
  onNotify: (msg: string, durationMs?: number) => void;
}

type LeaderboardTierTab = OfficialDifficultyTier | '训练';

const LB_TIER_ACCENT: Record<LeaderboardTierTab, string> = {
  简单: '#4ade80',
  容易: '#38bdf8',
  中级: '#fbbf24',
  高级: '#fb7185',
  地狱: '#c084fc',
  训练: '#94a3b8',
};

export class LeaderboardModal {
  private root: HTMLElement;
  private elStatusPill: HTMLElement;
  private elNicknameInput: HTMLInputElement;
  private btnSaveNickname: HTMLButtonElement;
  private elColorSwatches: HTMLElement;
  private elTierTabs: HTMLElement;
  private elTabs: HTMLElement;
  private elRivalStrip: HTMLElement;
  private elList: HTMLElement;
  private elFooter: HTMLElement;
  private editProfile = document.getElementById('btn-lb-profile')!;
  private profileBar = document.getElementById('lb-profile-panel')!;
  private btnRefresh: HTMLButtonElement;
  private btnClose: HTMLButtonElement;

  visible = false;
  private selectedTier: LeaderboardTierTab = '简单';
  private selectedCourseId = COURSE_CATALOG[0].id;
  private activeRivalEntryId: string | null = null;
  private activeRivalLabel: string | null = null;
  private requestSeq = 0;
  private lastBoard: CourseBoardResponse | null = null;
  private lastOnline = false;

  constructor(
    private readonly profile: PlayerProfile,
    private readonly client: Leaderboards,
    private readonly callbacks: LeaderboardModalCallbacks
  ) {
    this.root = document.getElementById('leaderboard-modal')!;
    this.elStatusPill = document.getElementById('lb-status-pill')!;
    this.elNicknameInput = document.getElementById('lb-nickname-input') as HTMLInputElement;
    this.btnSaveNickname = document.getElementById('btn-lb-save-nick') as HTMLButtonElement;
    this.elColorSwatches = document.getElementById('lb-color-swatches')!;
    this.elTierTabs = document.getElementById('lb-tier-tabs')!;
    this.elTabs = document.getElementById('lb-course-tabs')!;
    this.elRivalStrip = document.getElementById('lb-rival-strip')!;
    this.elList = document.getElementById('lb-rows-body')!;
    this.elFooter = document.getElementById('lb-my-footer')!;
    this.btnRefresh = document.getElementById('btn-lb-refresh') as HTMLButtonElement;
    this.btnClose = document.getElementById('btn-lb-close') as HTMLButtonElement;

    this.buildTierTabs();
    this.buildCourseTabs();
    this.renderColorSwatches();
    this.bindEvents();

    // Loading the standings can add a scrollbar after a long strip has
    // already scrolled to its last course. Keep the tab visible on resize.
    new ResizeObserver(() => {
      if (this.visible) this.centerCourseTab();
    }).observe(this.elTabs);

    onLocaleChange(() => {
      this.buildTierTabs();
      this.buildCourseTabs();
      this.syncTabActiveState();
      this.renderColorSwatches();
      this.elStatusPill.textContent = this.lastOnline ? t('lbOnline') : t('lbOffline');
      if (this.visible) {
        this.renderRivalStrip();
        if (this.lastBoard) {
          this.renderRows(this.lastBoard);
          this.renderFooter(this.lastBoard);
        } else {
          this.renderOfflineState();
        }
      }
    });
  }

  private buildTierTabs(): void {
    const tiers: LeaderboardTierTab[] = [...OFFICIAL_DIFFICULTY_TIERS, '训练'];
    this.elTierTabs.innerHTML = '';
    for (const tier of tiers) {
      const count =
        tier === '训练'
          ? COURSE_CATALOG.filter((c) => c.order === 0).length
          : getCoursesByDifficulty(tier).length;
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.role = 'tab';
      btn.setAttribute('aria-selected', String(this.selectedTier === tier));
      btn.className = `tier-tab-btn${this.selectedTier === tier ? ' active' : ''}`;
      btn.style.setProperty('--tier-accent', LB_TIER_ACCENT[tier]);
      btn.innerHTML = `<span class="tier-tab-dot" aria-hidden="true"></span><span>${tDifficulty(tier)}</span><span class="tier-tab-count mono">${count}</span>`;
      btn.addEventListener('click', () => {
        if (this.selectedTier === tier) return;
        this.selectedTier = tier;
        const list =
          tier === '训练'
            ? COURSE_CATALOG.filter((c) => c.order === 0)
            : getCoursesByDifficulty(tier);
        if (!list.some((c) => c.id === this.selectedCourseId) && list[0]) {
          this.selectedCourseId = list[0].id;
        }
        this.buildTierTabs();
        this.buildCourseTabs();
        this.syncTabActiveState();
        void this.refreshBoard();
        btn.blur();
      });
      this.elTierTabs.appendChild(btn);
    }
  }

  private buildCourseTabs(): void {
    const ordered =
      this.selectedTier === '训练'
        ? COURSE_CATALOG.filter((c) => c.order === 0)
        : getCoursesByDifficulty(this.selectedTier);
    this.elTabs.innerHTML = '';
    for (const meta of ordered) {
      const theme = BIOME_THEMES[meta.biome];
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'lb-tab-btn';
      btn.dataset.courseId = meta.id;
      btn.innerHTML = `<span class="lb-tab-pip" style="background:${theme.accentHex}"></span><span>${meta.code} ${tCourseName(meta.id, meta.name)}</span>`;
      btn.addEventListener('click', () => {
        this.selectedCourseId = meta.id;
        this.syncTabActiveState();
        void this.refreshBoard();
        btn.blur();
      });
      this.elTabs.appendChild(btn);
    }
  }

  private syncTabActiveState(): void {
    const btns = this.elTabs.querySelectorAll<HTMLButtonElement>('.lb-tab-btn');
    btns.forEach((b) => {
      const selected = b.dataset.courseId === this.selectedCourseId;
      b.classList.toggle('active', selected);
      b.setAttribute('aria-pressed', String(selected));
    });
    this.centerCourseTab();
  }

  private centerCourseTab(): void {
    const tier = this.elTierTabs.querySelector<HTMLElement>('.active');
    if (tier && this.elTierTabs.scrollWidth > this.elTierTabs.clientWidth) {
      const box = tier.getBoundingClientRect();
      const strip = this.elTierTabs.getBoundingClientRect();
      if (box.left < strip.left || box.right > strip.right) {
        this.elTierTabs.scrollLeft += box.left + box.width / 2 - strip.left - strip.width / 2;
      }
    }
    const active = this.elTabs.querySelector<HTMLElement>('.active');
    if (active && this.elTabs.scrollWidth > this.elTabs.clientWidth) {
      const tab = active.getBoundingClientRect();
      const strip = this.elTabs.getBoundingClientRect();
      this.elTabs.scrollLeft += tab.left + tab.width / 2 - strip.left - strip.width / 2;
    }
  }

  private renderColorSwatches(): void {
    this.elColorSwatches.innerHTML = '';
    for (const preset of HEADBAND_COLORS) {
      const dot = document.createElement('button');
      dot.type = 'button';
      dot.className = `lb-color-dot${preset.hex === this.profile.colorHex ? ' active' : ''}`;
      dot.style.background = preset.hex;
      const colorName = tHeadbandColor(preset.hex, preset.name);
      dot.title = t('lbHeadbandTooltip', { name: colorName });
      dot.addEventListener('click', () => {
        const hex = this.profile.setColorHex(preset.hex);
        this.renderColorSwatches();
        this.callbacks.onProfileUpdated(this.profile.nickname, hex);
        void this.client
          .syncProfile(this.profile.playerId, this.profile.nickname, hex)
          .then(() => {
            if (this.visible) void this.refreshBoard();
          });
        this.callbacks.onNotify(
          t('toastColorChanged', { name: tHeadbandColor(preset.hex, preset.name) }),
          1400
        );
        dot.blur();
      });
      this.elColorSwatches.appendChild(dot);
    }
  }

  private showProfile(visible: boolean): void {
    this.root.classList.toggle('editing-profile', visible);
    this.profileBar.hidden = !visible;
    this.editProfile.setAttribute('aria-expanded', String(visible));
    if (visible) {
      this.elNicknameInput.focus({ preventScroll: true });
      this.elNicknameInput.select();
    }
  }

  private bindEvents(): void {
    this.editProfile.addEventListener('click', () => this.showProfile(this.profileBar.hidden));
    this.btnClose.addEventListener('click', () => {
      this.hide();
      this.btnClose.blur();
    });

    this.root.addEventListener('click', (e) => {
      if (e.target === this.root) this.hide();
    });

    this.btnRefresh.addEventListener('click', () => {
      void this.refreshBoard();
      this.btnRefresh.blur();
    });

    const commitNickname = async () => {
      const raw = this.elNicknameInput.value;
      const { changed, nickname } = this.profile.setNickname(raw);
      this.elNicknameInput.value = nickname;
      this.showProfile(false);
      this.editProfile.focus({ preventScroll: true });
      if (!changed) {
        this.callbacks.onNotify(t('toastNickCurrent', { nick: nickname }), 1300);
        return;
      }
      this.callbacks.onProfileUpdated(nickname, this.profile.colorHex);
      const synced = await this.client.syncProfile(
        this.profile.playerId,
        nickname,
        this.profile.colorHex
      );
      this.callbacks.onNotify(
        synced
          ? t('toastNickSynced', { nick: nickname })
          : t('toastNickLocal', { nick: nickname }),
        1800
      );
      if (this.visible) {
        void this.refreshBoard();
      }
    };

    this.btnSaveNickname.addEventListener('click', () => {
      void commitNickname();
      this.btnSaveNickname.blur();
    });

    this.elNicknameInput.addEventListener('keydown', (e) => {
      if (e.key === 'Enter' && !e.isComposing) {
        e.preventDefault();
        void commitNickname();
      }
    });
  }

  setActiveRival(challenge: RivalGhostChallenge | null): void {
    this.activeRivalEntryId = challenge ? challenge.entry.id : null;
    this.activeRivalLabel = challenge
      ? `#${challenge.rankNumber} ${challenge.entry.nickname} · ${formatFinishTime(challenge.entry.timeSec)}`
      : null;
    if (this.visible) {
      this.renderRivalStrip();
      if (this.lastBoard) {
        this.renderRows(this.lastBoard);
      }
    }
  }

  open(courseId: string, focusNickname = false): void {
    if (this.client.unavailableReason) {
      this.callbacks.onNotify(this.client.unavailableReason(), 3000);
      return;
    }
    const meta = getCourseMetaById(courseId) ?? COURSE_CATALOG[0];
    this.selectedCourseId = meta.id;
    this.selectedTier =
      meta.order === 0 ? '训练' : (meta.difficulty as OfficialDifficultyTier);
    this.visible = true;
    this.elNicknameInput.value = this.profile.nickname;
    this.buildTierTabs();
    this.buildCourseTabs();
    this.renderColorSwatches();
    this.renderRivalStrip();
    this.root.classList.remove('hidden');
    this.syncTabActiveState();
    void this.refreshBoard();

    this.showProfile(focusNickname);
    if (!focusNickname) this.btnClose.focus({ preventScroll: true });
  }

  toggle(courseId: string): void {
    if (this.visible) this.hide();
    else this.open(courseId, false);
  }

  hide(): void {
    this.visible = false;
    this.root.classList.add('hidden');
  }

  private renderRivalStrip(): void {
    if (!this.activeRivalLabel) {
      this.elRivalStrip.classList.add('hidden');
      this.elRivalStrip.innerHTML = '';
      return;
    }
    this.elRivalStrip.classList.remove('hidden');
    this.elRivalStrip.innerHTML = `
      <span class="lb-rival-active-text">${renderUiIcon('swords', 14)} ${t('lbRivalActive')}<b>${this.escapeHtml(this.activeRivalLabel)}</b></span>
      <button type="button" id="btn-lb-clear-rival" class="lb-clear-rival-btn">${t('lbBtnCancelChallenge')}</button>
    `;
    const btn = this.elRivalStrip.querySelector<HTMLButtonElement>('#btn-lb-clear-rival');
    btn?.addEventListener('click', () => {
      this.callbacks.onClearRival();
    });
  }

  private renderOfflineState(): void {
    this.elList.innerHTML = `
      <div class="lb-empty-state">
        <div class="lb-empty-title">${t('lbOfflineTitle')}</div>
        <div class="lb-empty-sub">${t('lbOfflineSub')}</div>
      </div>
    `;
    this.elFooter.innerHTML = `<span>${t('lbOfflineFooter')}</span>`;
  }

  private async refreshBoard(): Promise<void> {
    const seq = ++this.requestSeq;
    const courseId = this.selectedCourseId;
    this.elList.innerHTML = `<div class="lb-empty-state">${t('lbLoading')}</div>`;

    const board = await this.client.getBoard(courseId, this.profile.playerId, 50);
    if (seq !== this.requestSeq) return;

    this.lastOnline = Boolean(board);
    this.elStatusPill.className = board ? 'lb-status-pill online' : 'lb-status-pill offline';
    this.elStatusPill.textContent = board ? t('lbOnline') : t('lbOffline');

    if (!board) {
      this.lastBoard = null;
      this.renderOfflineState();
      return;
    }

    this.lastBoard = board;
    this.renderRows(board);
    this.renderFooter(board);
  }

  private renderRows(board: CourseBoardResponse): void {
    if (board.entries.length === 0) {
      this.elList.innerHTML = `
        <div class="lb-empty-state">
          <div class="lb-empty-title">${t('lbEmptyTitle')}</div>
          <div class="lb-empty-sub">${t('lbEmptySub', { nick: this.escapeHtml(this.profile.nickname) })}</div>
        </div>
      `;
      return;
    }

    this.elList.scrollTop = 0;
    this.elList.innerHTML = '';
    board.entries.forEach((entry, idx) => {
      const rankNum = idx + 1;
      const isMe = entry.playerId === this.profile.playerId;
      const isActiveRival = this.activeRivalEntryId === entry.id;

      const row = document.createElement('div');
      row.className = `lb-row${rankNum <= 3 ? ` lb-top-${rankNum}` : ''}${isMe ? ' is-me' : ''}${isActiveRival ? ' is-rival' : ''}`;

      const rankHtml =
        rankNum === 1
          ? `<span class="lb-rank-badge rank-1">${renderUiIcon('crown', 15)} <span>#1</span></span>`
          : `<span class="lb-rank-badge rank-${rankNum <= 3 ? rankNum : 'n'}">#${rankNum}</span>`;

      const actionLabel = isActiveRival
        ? t('lbBtnCancelChallenge')
        : entry.hasGhost
          ? t('lbBtnChallenge')
          : t('lbBtnNoGhost');

      row.innerHTML = `
        <div class="lb-col-rank">${rankHtml}</div>
        <div class="lb-col-player">
          <span class="lb-player-dot" style="background:${this.escapeHtml(entry.colorHex)}"></span>
          <span class="lb-player-name">${this.escapeHtml(entry.nickname)}</span>
          ${isMe ? `<span class="lb-me-tag">${t('lbTagMe')}</span>` : ''}
        </div>
        <div class="lb-col-grade">
          ${renderRankCrestSvg(entry.rank, 28)}
          ${renderMedalSvg(entry.medal, 24)}
          ${entry.totalStars > 0 ? `<span class="lb-row-stars">${renderStarRowSvg(entry.stars, entry.totalStars, 13)}</span>` : ''}
        </div>
        <div class="lb-col-time mono">${formatFinishTime(entry.timeSec)}</div>
        <div class="lb-col-action">
          <button type="button" class="lb-challenge-btn${isActiveRival ? ' active' : ''}" ${!entry.hasGhost && !isActiveRival ? 'disabled' : ''}>
            ${entry.hasGhost || isActiveRival ? renderUiIcon('swords', 13) : ''}
            <span>${actionLabel}</span>
          </button>
        </div>
      `;

      const btn = row.querySelector<HTMLButtonElement>('.lb-challenge-btn');
      btn?.addEventListener('click', () => {
        if (isActiveRival) {
          this.callbacks.onClearRival();
          return;
        }
        void this.handleChallengeClick(entry, rankNum, btn);
      });

      this.elList.appendChild(row);
    });
  }

  private async handleChallengeClick(
    entry: LeaderboardEntry,
    rankNumber: number,
    btn: HTMLButtonElement
  ): Promise<void> {
    btn.disabled = true;
    const prevHtml = btn.innerHTML;
    btn.textContent = t('lbBtnLoadingGhost');
    const request = this.requestSeq;
    const data = await this.client.fetchGhost(entry.courseId, entry.id);
    if (!this.visible || request !== this.requestSeq || this.selectedCourseId !== entry.courseId) return;
    btn.disabled = false;
    btn.innerHTML = prevHtml;

    if (!data || data.frames.length < 2) {
      this.callbacks.onNotify(t('lbGhostUnavailable'), 1800);
      return;
    }

    this.hide();
    this.callbacks.onChallengeRival(entry.courseId, {
      entry: data.entry,
      rankNumber,
      frames: data.frames,
    });
  }

  private renderFooter(board: CourseBoardResponse): void {
    const totalHtml = `<span>${t('lbFooterTotal', { count: board.totalPlayers })}</span>`;
    if (board.myRank && board.myEntry) {
      this.elFooter.innerHTML = `
        ${totalHtml}
        <span class="lb-footer-mine">${t('lbFooterMyRank', {
          rank: board.myRank,
          time: formatFinishTime(board.myEntry.timeSec),
        })}</span>
      `;
    } else {
      this.elFooter.innerHTML = `
        ${totalHtml}
        <span class="lb-footer-mine">${t('lbFooterUnranked')}</span>
      `;
    }
  }

  private escapeHtml(str: string): string {
    return str
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;');
  }
}
