import { PlayerProfile } from '../game/PlayerProfile';
import { formatRaceTime } from '../game/RaceStorage';
import type {
  PublicRoomSummary,
  RoomNudgeEvent,
  RoomPlayerSnapshot,
  RoomSnapshot,
} from '../game/RoomClient';
import type { Rooms } from '../platform/contracts';
import { online } from '../platform/online';
import {
  getLocale,
  onLocaleChange,
  t,
  tBiomeLabel,
  tCourseDesc,
  tCourseDisplayTitle,
  tCourseName,
  tDifficulty,
} from '../i18n/i18n';
import { BIOME_THEMES } from '../maps/BiomeTheme';
import { getCourseThumbnail } from '../maps/CourseThumbnail';
import {
  COURSE_CATALOG,
  DifficultyTag,
  OFFICIAL_DIFFICULTY_TIERS,
  OfficialDifficultyTier,
  NEW_COURSES,
  getCourseMetaById,
  getCoursesByDifficulty,
} from '../maps/OfficialCourses';
import {
  renderEmptyMochiSlotSvg,
  renderMedalSvg,
  renderMochiAvatarSvg,
  renderStarSvg,
  renderUiIcon,
} from './GameIcons';

export interface RoomModalCallbacks {
  onEnterTrackView: () => void;
  onOpenProfileEditor: () => void;
  onNotify: (msg: string, durationMs?: number) => void;
}

const DIFF_CLASS: Record<DifficultyTag, string> = {
  训练: 'diff-train',
  简单: 'diff-simple',
  容易: 'diff-easy',
  中级: 'diff-medium',
  高级: 'diff-hard',
  地狱: 'diff-hell',
  自定义: 'diff-custom',
};

type RoomTierTab = OfficialDifficultyTier | '训练' | 'new';
const TIER_ACCENT: Record<RoomTierTab, string> = {
  简单: '#4ade80',
  容易: '#38bdf8',
  中级: '#fbbf24',
  高级: '#fb7185',
  地狱: '#c084fc',
  训练: '#94a3b8',
  new: '#4de9ca',
};

function roomCourses(tier: RoomTierTab) {
  if (tier === 'new') return NEW_COURSES;
  if (tier === '训练') return COURSE_CATALOG.filter(c => c.order === 0);
  return getCoursesByDifficulty(tier);
}

function phaseLabel(phase: RoomSnapshot['phase']): string {
  switch (phase) {
    case 'lobby':
      return t('phaseLobby');
    case 'countdown':
      return t('phaseCountdown');
    case 'racing':
      return t('phaseRacing');
    case 'finished':
      return t('phaseFinished');
  }
}

export class RoomModal {
  private root: HTMLElement;
  private elStatusPill: HTMLElement;
  private btnClose: HTMLButtonElement;

  // Browser view (not in a room)
  private elBrowserView: HTMLElement;
  private elBrowserMessage = document.getElementById('room-browser-message')!;
  private elSelectedName = document.getElementById('room-selected-name')!;
  private elGrid = document.querySelector<HTMLElement>('#room-active-view .room-active-grid')!;
  private elProfileDot: HTMLElement;
  private elProfileName: HTMLElement;
  private btnProfileEdit: HTMLButtonElement;
  private btnCreateRoom: HTMLButtonElement;
  private elCodeInput: HTMLInputElement;
  private btnJoinCode: HTMLButtonElement;
  private btnRefreshRooms: HTMLButtonElement;
  private elPublicList: HTMLElement;

  // Active room view (inside a room)
  private elActiveView: HTMLElement;
  private elActiveCode: HTMLElement;
  private elActivePhase: HTMLElement;
  private btnCopyLink: HTMLButtonElement;
  private btnLeaveRoom: HTMLButtonElement;
  private elStageHint: HTMLElement;
  private elStageHero: HTMLElement;
  private elTierTabs: HTMLElement;
  private elCoursePills: HTMLElement;
  private elRuleHint: HTMLElement;
  private btnToggleGrenades: HTMLButtonElement;
  private elGrenadeIco: HTMLElement;
  private elGrenadeState: HTMLElement;
  private elGrenadeVal: HTMLElement;
  private btnToggleStars: HTMLButtonElement;
  private elStarsIco: HTMLElement;
  private elStarsState: HTMLElement;
  private elStarsVal: HTMLElement;
  private btnToggleCheckpoints: HTMLButtonElement;
  private elCpIco: HTMLElement;
  private elCpState: HTMLElement;
  private elCpVal: HTMLElement;
  private elRosterTitle: HTMLElement;
  private elReadySummary: HTMLElement;
  private elMochiStage: HTMLElement;
  private elRosterBody: HTMLElement;
  private elActionPrimary: HTMLButtonElement;
  private elActionNudgeStart: HTMLButtonElement;
  private elActionSecondary: HTMLButtonElement;

  visible = false;
  private currentCourseId = COURSE_CATALOG[0].id;
  private selectedTier: RoomTierTab = '简单';
  private lastSyncedRoomCourseId: string | null = null;
  private lastHeroCourseId: string | null = null;
  private lastMapRenderKey = '';
  private publicRooms: PublicRoomSummary[] = [];
  private activeBubbles = new Map<string, { text: string; expiresAt: number }>();
  private nudgedTargets = new Map<string, number>();
  private bubbleCleanupTimer: number | null = null;

  constructor(
    private readonly profile: PlayerProfile,
    private readonly client: Rooms,
    private readonly callbacks: RoomModalCallbacks
  ) {
    this.root = document.getElementById('room-modal')!;
    this.elStatusPill = document.getElementById('room-status-pill')!;
    this.btnClose = document.getElementById('btn-room-close') as HTMLButtonElement;

    this.elBrowserView = document.getElementById('room-browser-view')!;
    this.elProfileDot = document.getElementById('room-profile-dot')!;
    this.elProfileName = document.getElementById('room-profile-name')!;
    this.btnProfileEdit = document.getElementById('btn-room-profile-edit') as HTMLButtonElement;
    this.btnCreateRoom = document.getElementById('btn-room-create') as HTMLButtonElement;
    this.elCodeInput = document.getElementById('room-code-input') as HTMLInputElement;
    this.btnJoinCode = document.getElementById('btn-room-join') as HTMLButtonElement;
    this.btnRefreshRooms = document.getElementById('btn-room-refresh') as HTMLButtonElement;
    this.elPublicList = document.getElementById('room-public-list')!;

    this.elActiveView = document.getElementById('room-active-view')!;
    this.elActiveCode = document.getElementById('room-active-code')!;
    this.elActivePhase = document.getElementById('room-active-phase')!;
    this.btnCopyLink = document.getElementById('btn-room-copy-link') as HTMLButtonElement;
    this.btnLeaveRoom = document.getElementById('btn-room-leave') as HTMLButtonElement;
    this.elStageHint = document.getElementById('room-stage-hint')!;
    this.elStageHero = document.getElementById('room-stage-hero')!;
    this.elTierTabs = document.getElementById('room-tier-tabs')!;
    this.elCoursePills = document.getElementById('room-course-pills')!;
    this.elRuleHint = document.getElementById('room-rule-hint')!;
    this.btnToggleGrenades = document.getElementById('btn-room-grenades') as HTMLButtonElement;
    this.elGrenadeIco = document.getElementById('room-grenades-ico')!;
    this.elGrenadeState = document.getElementById('room-grenades-state')!;
    this.elGrenadeVal = document.getElementById('room-grenades-val')!;
    this.btnToggleStars = document.getElementById('btn-room-stars') as HTMLButtonElement;
    this.elStarsIco = document.getElementById('room-stars-ico')!;
    this.elStarsState = document.getElementById('room-stars-state')!;
    this.elStarsVal = document.getElementById('room-stars-val')!;
    this.btnToggleCheckpoints = document.getElementById('btn-room-checkpoints') as HTMLButtonElement;
    this.elCpIco = document.getElementById('room-cp-ico')!;
    this.elCpState = document.getElementById('room-cp-state')!;
    this.elCpVal = document.getElementById('room-cp-val')!;
    this.elRosterTitle = document.getElementById('room-roster-title')!;
    this.elReadySummary = document.getElementById('room-ready-summary')!;
    this.elMochiStage = document.getElementById('room-mochi-stage')!;
    this.elRosterBody = document.getElementById('room-roster-body')!;
    this.elActionPrimary = document.getElementById('btn-room-primary') as HTMLButtonElement;
    this.elActionNudgeStart = document.getElementById('btn-room-nudge-start') as HTMLButtonElement;
    this.elActionSecondary = document.getElementById('btn-room-secondary') as HTMLButtonElement;

    this.bindEvents();
    onLocaleChange(() => {
      this.setConnectionState(this.client.connected);
      if (this.visible) {
        this.renderView();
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

    this.btnProfileEdit.addEventListener('click', () => {
      this.callbacks.onOpenProfileEditor();
      this.btnProfileEdit.blur();
    });

    this.btnCreateRoom.addEventListener('click', () => {
      void this.handleCreateRoom();
      this.btnCreateRoom.blur();
    });

    const handleJoin = async () => {
      const code = this.elCodeInput.value.trim().toUpperCase();
      this.elCodeInput.blur();
      if (!/^[A-Z0-9]{4}$/.test(code)) {
        this.showError(t('toastRoomNeedCode'));
        return;
      }
      this.elBrowserMessage.textContent = '';
      const ok = await this.client.joinRoom({
        code,
        playerId: this.profile.playerId,
        nickname: this.profile.nickname,
        colorHex: this.profile.colorHex,
      });
      if (!ok && this.visible) {
        this.showError(t('toastRoomConnectFail'));
      }
    };

    this.btnJoinCode.addEventListener('click', () => {
      void handleJoin();
      this.btnJoinCode.blur();
    });

    this.elCodeInput.addEventListener('keydown', (e) => {
      if (e.key === 'Enter' && !e.isComposing) {
        e.preventDefault();
        void handleJoin();
      }
    });

    this.btnRefreshRooms.addEventListener('click', () => {
      this.refreshRooms();
      this.btnRefreshRooms.blur();
    });

    this.btnCopyLink.addEventListener('click', () => {
      const room = this.client.room;
      if (!room) return;
      const url = online.roomLink(room.code);
      if (url && navigator.clipboard && typeof navigator.clipboard.writeText === 'function') {
        void navigator.clipboard
          .writeText(url)
          .then(() => this.callbacks.onNotify(t('toastRoomCopied', { code: room.code }), 2000))
          .catch(() =>
            this.callbacks.onNotify(t('toastRoomInviteFallback', { code: room.code }), 3200)
          );
      } else {
        this.callbacks.onNotify(t('toastRoomInviteFallback', { code: room.code }), 2500);
      }
      this.btnCopyLink.blur();
    });

    this.btnLeaveRoom.addEventListener('click', () => {
      this.client.leaveRoom();
      this.callbacks.onNotify(t('toastRoomLeft'), 1500);
      this.btnLeaveRoom.blur();
    });

    this.btnToggleGrenades.addEventListener('click', () => {
      const room = this.client.room;
      if (!room || !this.client.isHost) return;
      if (room.phase !== 'lobby' && room.phase !== 'finished') return;
      this.client.updateSettings(
        room.courseId,
        !room.allowGrenades,
        room.requireAllStars,
        room.requireAllCheckpoints
      );
      this.btnToggleGrenades.blur();
    });

    this.btnToggleStars.addEventListener('click', () => {
      const room = this.client.room;
      if (!room || !this.client.isHost) return;
      if (room.phase !== 'lobby' && room.phase !== 'finished') return;
      this.client.updateSettings(
        room.courseId,
        room.allowGrenades,
        !room.requireAllStars,
        room.requireAllCheckpoints
      );
      this.btnToggleStars.blur();
    });

    this.btnToggleCheckpoints.addEventListener('click', () => {
      const room = this.client.room;
      if (!room || !this.client.isHost) return;
      if (room.phase !== 'lobby' && room.phase !== 'finished') return;
      this.client.updateSettings(
        room.courseId,
        room.allowGrenades,
        room.requireAllStars,
        !room.requireAllCheckpoints
      );
      this.btnToggleCheckpoints.blur();
    });

    this.elActionPrimary.addEventListener('click', () => {
      const room = this.client.room;
      if (!room) return;
      if (this.client.isHost) {
        const unready = this.client.getUnreadyPlayers();
        if (unready.length > 0) {
          this.callbacks.onNotify(t('toastRoomNeedAllReady', { count: unready.length }), 2200);
          this.elActionPrimary.blur();
          return;
        }
        this.client.startRace();
      } else {
        const me = room.players.find((p) => p.playerId === this.client.sessionPlayerId);
        this.client.setReady(!(me?.ready ?? false));
      }
      this.elActionPrimary.blur();
    });

    this.elActionNudgeStart.addEventListener('click', () => {
      if (!this.client.inRoom || this.client.isHost) return;
      const sent = this.client.sendNudge('start_now');
      if (!sent) {
        this.callbacks.onNotify(t('toastRoomNudgeCooldown'), 1400);
      }
      this.elActionNudgeStart.blur();
    });

    const handleNudgeClick = (e: Event) => {
      const target = (e.target as HTMLElement | null)?.closest<HTMLElement>('[data-nudge-kind]');
      if (!target) return;
      const kind = target.dataset.nudgeKind;
      const targetId = target.dataset.targetId || undefined;
      if (kind !== 'ready_up' && kind !== 'start_now') return;
      const sent = this.client.sendNudge(kind, targetId);
      if (!sent) {
        this.callbacks.onNotify(t('toastRoomNudgeCooldown'), 1400);
      }
      target.blur?.();
    };
    this.elMochiStage.addEventListener('click', handleNudgeClick);
    this.elRosterBody.addEventListener('click', handleNudgeClick);

    this.elActionSecondary.addEventListener('click', () => {
      this.hide();
      this.callbacks.onEnterTrackView();
      this.elActionSecondary.blur();
    });
  }

  /** Displays a live animated nudge bubble & attention glow inside the Room Modal. */
  showNudge(ev: RoomNudgeEvent): void {
    const expiresAt = Date.now() + 3200;
    const text = ev.kind === 'ready_up' ? t('roomNudgeReadyShort') : t('roomNudgeStartShort');
    this.activeBubbles.set(ev.fromPlayerId, { text, expiresAt });
    if (ev.targetPlayerId) {
      this.nudgedTargets.set(ev.targetPlayerId, expiresAt);
    }
    if (this.visible) {
      this.renderView();
    }
    if (this.bubbleCleanupTimer !== null) {
      window.clearTimeout(this.bubbleCleanupTimer);
    }
    this.bubbleCleanupTimer = window.setTimeout(() => {
      this.bubbleCleanupTimer = null;
      this.pruneExpiredNudges();
      if (this.visible) {
        this.renderView();
      }
    }, 3300);
  }

  private pruneExpiredNudges(): void {
    const now = Date.now();
    for (const [k, v] of this.activeBubbles.entries()) {
      if (v.expiresAt <= now) this.activeBubbles.delete(k);
    }
    for (const [k, exp] of this.nudgedTargets.entries()) {
      if (exp <= now) this.nudgedTargets.delete(k);
    }
  }

  private async handleCreateRoom(): Promise<void> {
    const known = COURSE_CATALOG.some((c) => c.id === this.currentCourseId);
    const courseId = known ? this.currentCourseId : COURSE_CATALOG[0].id;
    const ok = await this.client.createRoom({
      playerId: this.profile.playerId,
      nickname: this.profile.nickname,
      colorHex: this.profile.colorHex,
      courseId,
      allowGrenades: true,
    });
    if (!ok && this.visible) {
      this.showError(t('toastRoomConnectFail'));
    }
  }

  open(currentCourseId: string): void {
    if (this.client.unavailableReason) {
      this.callbacks.onNotify(this.client.unavailableReason(), 3000);
      return;
    }
    this.currentCourseId = currentCourseId;
    this.elBrowserMessage.textContent = '';
    this.visible = true;
    this.setConnectionState(this.client.connected);
    this.syncProfilePreview();
    this.renderView();
    this.root.classList.remove('hidden');
    this.elGrid.scrollTop = 0;
    this.elBrowserView.scrollTop = 0;
    this.btnClose.focus({ preventScroll: true });
    if (!this.client.inRoom) {
      this.refreshRooms();
    }
  }

  private refreshRooms(): void {
    this.elBrowserMessage.textContent = '';
    void this.client.requestRoomList().then(ok => {
      if (!ok && this.visible && !this.client.inRoom) this.showError(t('toastRoomConnectFail'));
    });
  }

  showError(message: string): void {
    if (this.visible && !this.client.inRoom) {
      this.elBrowserMessage.textContent = message;
      this.elBrowserView.scrollTop = 0;
    } else {
      this.callbacks.onNotify(message, 2500);
    }
  }

  toggle(currentCourseId: string): void {
    if (this.visible) this.hide();
    else this.open(currentCourseId);
  }

  hide(): void {
    this.client.cancelPendingEntry();
    this.visible = false;
    this.lastSyncedRoomCourseId = null;
    this.lastHeroCourseId = null;
    this.lastMapRenderKey = '';
    this.root.classList.add('hidden');
  }

  setConnectionState(connected: boolean): void {
    const connecting = this.client.connecting;
    this.elStatusPill.className = 'lb-status-pill ' + (connected ? 'online' : connecting ? 'connecting' : 'offline');
    this.elStatusPill.textContent = t(connected ? 'roomOnline' : connecting ? 'roomConnectingShort' : 'roomOffline');
    if (connecting) this.elBrowserMessage.textContent = '';
    if (this.visible && !this.client.inRoom && !connected) this.renderPublicList();
  }

  setEntryPending(pending: boolean): void {
    this.elBrowserView.setAttribute('aria-busy', String(pending));
    this.btnCreateRoom.disabled = pending;
    this.btnJoinCode.disabled = pending;
    if (pending) this.elBrowserMessage.textContent = '';
    if (this.visible && !this.client.inRoom) this.renderPublicList();
  }

  setPublicRooms(rooms: PublicRoomSummary[]): void {
    this.publicRooms = rooms;
    if (this.visible && !this.client.inRoom) {
      this.renderPublicList();
    }
  }

  syncRoomState(): void {
    this.setConnectionState(this.client.connected);
    this.syncProfilePreview();
    if (this.visible) {
      this.renderView();
    }
  }

  private syncProfilePreview(): void {
    this.elProfileDot.style.background = this.profile.colorHex;
    this.elProfileName.textContent = this.profile.nickname;
  }

  private renderView(): void {
    const room = this.client.room;
    if (!room) {
      this.lastSyncedRoomCourseId = null;
      this.lastHeroCourseId = null;
      this.lastMapRenderKey = '';
      this.elBrowserView.classList.remove('hidden');
      this.elActiveView.classList.add('hidden');
      this.renderPublicList();
      return;
    }

    this.elBrowserView.classList.add('hidden');
    const entering = this.elActiveView.classList.contains('hidden');
    this.elActiveView.classList.remove('hidden');
    this.renderActiveRoom(room);
    if (entering) {
      this.elGrid.scrollTop = 0;
      this.elBrowserMessage.textContent = '';
      this.elCodeInput.value = '';
      if (!this.client.isHost) this.elActionPrimary.focus({ preventScroll: true });
    }
  }

  private renderPublicList(): void {
    if (!this.client.connected) {
      const status = t(this.client.connecting ? 'roomConnecting' : 'roomOffline');
      this.elPublicList.innerHTML = `<div class="lb-empty-state">${status}</div>`;
      return;
    }
    if (this.publicRooms.length === 0) {
      this.elPublicList.innerHTML = `
        <div class="lb-empty-state">
          <div class="lb-empty-title">${t('roomEmptyTitle')}</div>
          <div class="lb-empty-sub">${t('roomEmptySub')}</div>
        </div>
      `;
      return;
    }

    this.elPublicList.innerHTML = '';
    for (const r of this.publicRooms) {
      const meta = getCourseMetaById(r.courseId);
      const theme = meta ? BIOME_THEMES[meta.biome] : null;
      const thumbUrl = meta ? getCourseThumbnail(meta) : '';
      const courseLabel = meta
        ? tCourseDisplayTitle(meta.id, meta.code, `${meta.code} · ${meta.name}`)
        : r.courseId;
      const ruleTag = [
        r.allowGrenades
          ? `<span class="room-chaos-tag">${renderUiIcon('grenade', 11)} ${t('roomChaosTag')}</span>`
          : `<span class="room-pure-tag">${renderUiIcon('pause', 10)} ${t('hudLadderPure')}</span>`,
        r.requireAllStars
          ? `<span class="room-stars-tag">${renderStarSvg(true, 11)} ${t('roomTagAllStars')}</span>`
          : '',
        r.requireAllCheckpoints
          ? `<span class="room-cp-tag">${renderUiIcon('flag', 10)} ${t('roomTagAllCp')}</span>`
          : '',
      ].join('');

      const seatsHtml = Array.from({ length: r.maxPlayers }, (_, i) => {
        return `<span class="pub-seat-pip${i < r.playerCount ? ' filled' : ''}"></span>`;
      }).join('');

      const row = document.createElement('div');
      row.className = 'room-public-row';
      if (theme) {
        row.style.borderLeftColor = theme.accentHex;
      }
      row.innerHTML = `
        <div class="room-pub-thumb">
          ${thumbUrl ? `<img src="${thumbUrl}" alt="" />` : ''}
          <span class="room-pub-code mono">${this.escapeHtml(r.code)}</span>
        </div>
        <div class="room-pub-info">
          <div class="room-pub-course">
            <span>${this.escapeHtml(courseLabel)}</span>
            ${ruleTag}
          </div>
          <div class="room-pub-meta">
            <span>${renderUiIcon('crown', 11)} ${this.escapeHtml(r.hostNickname)}</span>
            <span class="room-pub-phase phase-${r.phase}">${phaseLabel(r.phase)}</span>
          </div>
        </div>
        <div class="room-pub-occupancy">
          <div class="room-pub-pips" aria-hidden="true">${seatsHtml}</div>
          <div class="room-pub-count mono">${t('roomSquadCount', { cur: r.playerCount, max: r.maxPlayers })}</div>
        </div>
        <button type="button" class="lb-challenge-btn" ${r.playerCount >= r.maxPlayers || this.client.entering ? 'disabled' : ''}>${t('btnJoin')}</button>
      `;
      const btn = row.querySelector<HTMLButtonElement>('button');
      btn?.addEventListener('click', () => {
        void this.client.joinRoom({
          code: r.code,
          playerId: this.profile.playerId,
          nickname: this.profile.nickname,
          colorHex: this.profile.colorHex,
        }).then(ok => { if (!ok && this.visible) this.showError(t('toastRoomConnectFail')); });
      });
      this.elPublicList.appendChild(row);
    }
  }

  private renderActiveRoom(room: RoomSnapshot): void {
    const isHost = this.client.isHost;
    const isLockedByRace = room.phase === 'countdown' || room.phase === 'racing';
    const canEdit = isHost && !isLockedByRace;
    this.elActiveView.classList.toggle('read-only', !canEdit);
    this.elActiveView.classList.toggle('is-host', isHost);

    this.elActiveCode.textContent = room.code;
    this.elActivePhase.innerHTML = `<span class="phase-pulse-dot" aria-hidden="true"></span>${this.escapeHtml(phaseLabel(room.phase))}`;
    this.elActivePhase.className = `room-phase-badge phase-${room.phase}`;
    this.btnCopyLink.innerHTML = `${renderUiIcon('copy', 13)} <span>${this.escapeHtml(t('roomCopyLink'))}</span>`;
    this.btnLeaveRoom.innerHTML = `${renderUiIcon('logout', 13)} <span>${this.escapeHtml(t('roomLeave'))}</span>`;

    // Contextual edit hints (clearly communicate host control vs live race lock)
    if (canEdit) {
      this.elStageHint.innerHTML = this.escapeHtml(t('roomMapPreviewHint'));
      this.elRuleHint.innerHTML = this.escapeHtml(t('roomRuleToggleHint'));
    } else if (isLockedByRace) {
      const lockMsg = `${renderUiIcon('lock', 11)} ${this.escapeHtml(t('roomMapLockedRacing'))}`;
      this.elStageHint.innerHTML = lockMsg;
      this.elRuleHint.innerHTML = lockMsg;
    } else {
      const hostMsg = `${renderUiIcon('lock', 11)} ${this.escapeHtml(t('roomMapHostOnly'))}`;
      this.elStageHint.innerHTML = hostMsg;
      this.elRuleHint.innerHTML = hostMsg;
    }

    // Selected Map Hero Preview Card + 5-Tier Difficulty Tabs + Visual Mini-Map Selector Grid
    // Only re-render when selected map, active tier tab, edit permission, or locale changes!
    const selectedMeta = getCourseMetaById(room.courseId) ?? COURSE_CATALOG[0];
    if (this.lastSyncedRoomCourseId !== selectedMeta.id) {
      this.lastSyncedRoomCourseId = selectedMeta.id;
      this.selectedTier =
        selectedMeta.order === 0
          ? '训练'
          : (selectedMeta.difficulty as OfficialDifficultyTier);
    }

    const mapRenderKey = `${selectedMeta.id}|${this.selectedTier}|${canEdit ? 1 : 0}|${getLocale()}`;
    if (mapRenderKey !== this.lastMapRenderKey) {
      const heroSwapped =
        this.lastHeroCourseId !== null && this.lastHeroCourseId !== selectedMeta.id;
      this.lastHeroCourseId = selectedMeta.id;
      this.lastMapRenderKey = mapRenderKey;

      const selectedTheme = BIOME_THEMES[selectedMeta.biome];
      const selectedThumb = getCourseThumbnail(selectedMeta);
      const localizedBiome = tBiomeLabel(selectedMeta.biome, selectedTheme.label);
      const localizedName = tCourseName(selectedMeta.id, selectedMeta.name);
      this.elSelectedName.textContent = `${selectedMeta.code} · ${localizedName}`;
      const localizedDesc = tCourseDesc(selectedMeta.id, selectedMeta.description);
      const localizedDiff = tDifficulty(selectedMeta.difficulty);

      this.elStageHero.style.setProperty('--stage-accent', selectedTheme.accentHex);
      this.elStageHero.innerHTML = `
        <img class="room-hero-img${heroSwapped ? ' is-swapped' : ''}" src="${selectedThumb}" alt="${this.escapeHtml(localizedName)}" />
        <div class="room-hero-scrim"></div>
        <div class="room-hero-top">
          <span class="room-hero-biome" style="border-left-color:${selectedTheme.accentHex}">${this.escapeHtml(localizedBiome)}</span>
          <span class="stage-diff ${DIFF_CLASS[selectedMeta.difficulty]}">${this.escapeHtml(localizedDiff)}</span>
        </div>
        <div class="room-hero-bottom">
          <div class="room-hero-title-group">
            <span class="room-hero-code mono">${this.escapeHtml(selectedMeta.code)}</span>
            <div>
              <div class="room-hero-name">${this.escapeHtml(localizedName)}</div>
              <div class="room-hero-desc">${this.escapeHtml(localizedDesc)}</div>
            </div>
          </div>
          ${
            selectedMeta.order > 0
              ? `<div class="room-hero-medals mono">
                  <span class="room-hero-medal">${renderMedalSvg('gold', 20)} ${formatRaceTime(selectedMeta.medals.gold)}</span>
                </div>`
              : ''
          }
        </div>
      `;

      const tierList: RoomTierTab[] = canEdit ? ['new', ...OFFICIAL_DIFFICULTY_TIERS, '训练'] : [];
      this.elTierTabs.innerHTML = '';
      for (const tier of tierList) {
        const count = roomCourses(tier).length;
        const label = tier === 'new' ? t('courseTierNew') : tDifficulty(tier);
        const tabBtn = document.createElement('button');
        tabBtn.type = 'button';
        tabBtn.role = 'tab';
        tabBtn.setAttribute('aria-selected', String(this.selectedTier === tier));
        tabBtn.className = `tier-tab-btn${this.selectedTier === tier ? ' active' : ''}`;
        tabBtn.style.setProperty('--tier-accent', TIER_ACCENT[tier]);
        tabBtn.innerHTML = `<span class="tier-tab-dot" aria-hidden="true"></span><span>${this.escapeHtml(label)}</span><span class="tier-tab-count mono">${count}</span>`;
        tabBtn.addEventListener('click', () => {
          if (this.selectedTier === tier) return;
          this.selectedTier = tier;
          const latest = this.client.room;
          if (latest) this.renderActiveRoom(latest);
          tabBtn.blur();
        });
        this.elTierTabs.appendChild(tabBtn);
      }

      const visibleCourses = canEdit ? roomCourses(this.selectedTier) : [];
      this.elCoursePills.innerHTML = '';
      for (const meta of visibleCourses) {
        const theme = BIOME_THEMES[meta.biome];
        const thumb = getCourseThumbnail(meta);
        const isSelected = meta.id === room.courseId;
        const tile = document.createElement('button');
        tile.type = 'button';
        tile.className = `room-map-tile${isSelected ? ' active' : ''}${!canEdit ? ' locked' : ''}`;
        tile.style.setProperty('--tile-accent', theme.accentHex);
        tile.disabled = !canEdit;
        tile.innerHTML = `
          <div class="room-map-tile-thumb">
            <img class="${meta.skyPreview ? 'sky-thumb' : ''}" src="${thumb}" alt="" loading="lazy" />
            <span class="room-map-tile-code mono">${this.escapeHtml(meta.code)}</span>
            ${isSelected ? `<span class="room-map-tile-check">${renderUiIcon('check', 11)}</span>` : ''}
          </div>
          <span class="room-map-tile-name">${this.escapeHtml(tCourseName(meta.id, meta.name))}</span>
        `;
        if (canEdit) {
          tile.addEventListener('click', () => {
            const latestRoom = this.client.room;
            if (!latestRoom || meta.id === latestRoom.courseId) return;
            // Optimistically update ONLY the modal preview image & active tile for zero-latency feel;
            // actual background terrain switching happens smoothly behind a black curtain on race start.
            latestRoom.courseId = meta.id;
            this.lastSyncedRoomCourseId = meta.id;
            this.renderActiveRoom(latestRoom);
            this.client.updateSettings(
              meta.id,
              latestRoom.allowGrenades,
              latestRoom.requireAllStars,
              latestRoom.requireAllCheckpoints
            );
          });
        }
        this.elCoursePills.appendChild(tile);
      }
    }

    // Tactile 3-Rule Enable / Pause Switchboard
    // 1. Shared Grenades
    this.btnToggleGrenades.disabled = !canEdit;
    this.btnToggleGrenades.classList.toggle('active', room.allowGrenades);
    this.btnToggleGrenades.classList.toggle('paused', !room.allowGrenades);
    this.btnToggleGrenades.classList.toggle('locked', !canEdit);
    this.btnToggleGrenades.setAttribute('aria-pressed', String(room.allowGrenades));
    this.elGrenadeIco.innerHTML = room.allowGrenades
      ? renderUiIcon('grenade', 18)
      : renderUiIcon('pause', 16);
    this.elGrenadeState.textContent = room.allowGrenades
      ? t('roomRuleStateOn')
      : t('roomRuleStatePaused');
    this.elGrenadeVal.textContent = room.allowGrenades
      ? t('roomGrenadesOn')
      : t('roomGrenadesOff');

    // 2. Collect All Stars Required
    const reqStars = Boolean(room.requireAllStars);
    this.btnToggleStars.disabled = !canEdit;
    this.btnToggleStars.classList.toggle('active', reqStars);
    this.btnToggleStars.classList.toggle('paused', !reqStars);
    this.btnToggleStars.classList.toggle('locked', !canEdit);
    this.btnToggleStars.setAttribute('aria-pressed', String(reqStars));
    this.elStarsIco.innerHTML = reqStars
      ? renderStarSvg(true, 18)
      : renderStarSvg(false, 18);
    this.elStarsState.textContent = reqStars
      ? t('roomRuleStateOn')
      : t('roomRuleStatePaused');
    this.elStarsVal.textContent = reqStars
      ? t('roomRuleStarsOn')
      : t('roomRuleStarsOff');

    // 3. All Checkpoints Required
    const reqCp = Boolean(room.requireAllCheckpoints);
    this.btnToggleCheckpoints.disabled = !canEdit;
    this.btnToggleCheckpoints.classList.toggle('active', reqCp);
    this.btnToggleCheckpoints.classList.toggle('paused', !reqCp);
    this.btnToggleCheckpoints.classList.toggle('locked', !canEdit);
    this.btnToggleCheckpoints.setAttribute('aria-pressed', String(reqCp));
    this.elCpIco.innerHTML = reqCp
      ? renderUiIcon('flag', 17)
      : renderUiIcon('pause', 16);
    this.elCpState.textContent = reqCp
      ? t('roomRuleStateOn')
      : t('roomRuleStatePaused');
    this.elCpVal.textContent = reqCp
      ? t('roomRuleCheckpointsOn')
      : t('roomRuleCheckpointsOff');

    for (const [control, info] of [
      [this.btnToggleGrenades, this.elGrenadeVal],
      [this.btnToggleStars, this.elStarsVal],
      [this.btnToggleCheckpoints, this.elCpVal],
    ]) {
      control.title = info.textContent ?? '';
      control.setAttribute('aria-describedby', info.id);
    }

    // Roster sorted by finish place / progress
    const sorted = this.sortPlayers(room.players);
    const readyCount = room.players.filter((p) => p.isHost || p.ready).length;
    const allReady = readyCount === room.players.length && room.players.length > 0;
    const readyPct =
      room.players.length > 0 ? Math.round((readyCount / room.players.length) * 100) : 0;

    this.elRosterTitle.textContent = t('roomRosterTitle', {
      cur: room.players.length,
      max: room.maxPlayers,
    });
    const readyLabel = t('roomReadySummary', { ready: readyCount, total: room.players.length });
    if (this.elReadySummary.textContent !== readyLabel) this.elReadySummary.textContent = readyLabel;
    this.elReadySummary.classList.toggle('all-ready', allReady);

    // Visual 8-Seat Mochi Squad Stage (instantly shows how many Mochis joined & clickable to nudge!)
    this.pruneExpiredNudges();
    const canNudgeInPhase = room.phase === 'lobby' || room.phase === 'finished';
    const stageSeats: string[] = [];
    for (let i = 0; i < room.maxPlayers; i++) {
      const p = sorted[i];
      if (!p) {
        stageSeats.push(`
          <div class="mochi-seat is-empty" title="${this.escapeHtml(t('roomEmptySlot'))}">
            <div class="mochi-seat-figure">${renderEmptyMochiSlotSvg(30)}</div>
            <span class="mochi-seat-name">${this.escapeHtml(t('roomEmptySlot'))}</span>
          </div>
        `);
        continue;
      }

      const isMe = p.playerId === this.client.sessionPlayerId;
      const isReady = p.isHost || p.ready;
      const pct = Math.max(0, Math.min(100, Math.round((p.finished ? 1 : p.progress) * 100)));
      const seatMood = p.finished
        ? 'done'
        : room.phase === 'racing'
          ? 'normal'
          : isReady
            ? 'ready'
            : 'waiting';

      const seatStateClass = p.finished
        ? 'is-done'
        : room.phase === 'racing'
          ? 'is-racing'
          : isReady
            ? 'is-ready'
            : 'is-waiting';

      const canHostPoke = isHost && canNudgeInPhase && !p.isHost && !isReady;
      const bubble = this.activeBubbles.get(p.playerId);
      const isTargetPulsing = this.nudgedTargets.has(p.playerId);

      let badgeHtml = '';
      if (p.finished && p.place !== null) {
        badgeHtml = `<span class="mochi-seat-badge badge-done mono">#${p.place}</span>`;
      } else if (room.phase === 'racing') {
        badgeHtml = `<span class="mochi-seat-badge badge-racing mono">${pct}%</span>`;
      } else if (isReady) {
        badgeHtml = `<span class="mochi-seat-badge badge-ready">${renderUiIcon('check', 9)}</span>`;
      } else {
        badgeHtml = `<span class="mochi-seat-badge badge-wait">…</span>`;
      }

      const crownHtml = p.isHost
        ? `<span class="mochi-seat-crown" title="${this.escapeHtml(t('roomHostLabel'))}">${renderUiIcon('crown', 10)}</span>`
        : '';
      const bubbleHtml = bubble
        ? `<span class="mochi-seat-bubble">${this.escapeHtml(bubble.text)}</span>`
        : '';
      const nudgeHintHtml = canHostPoke
        ? `<span class="mochi-seat-poke-tag">${this.escapeHtml(t('roomNudgeReadyShort'))}</span>`
        : '';

      const seatTitle = canHostPoke
        ? `${p.nickname} · ${t('roomNudgePokeTip')}`
        : `${p.nickname} · ${isReady ? t('roomStatusReady') : t('roomStatusWait')}`;
      const seatClass = `mochi-seat ${seatStateClass}${isMe ? ' is-me' : ''}${canHostPoke ? ' is-nudgeable' : ''}${isTargetPulsing ? ' is-nudged-pulse' : ''}`;
      const innerSeat = `
        ${bubbleHtml}
        ${crownHtml}
        <div class="mochi-seat-figure">
          ${renderMochiAvatarSvg(p.colorHex, 32, seatMood)}
          ${badgeHtml}
        </div>
        <span class="mochi-seat-name">${this.escapeHtml(p.nickname)}</span>
        ${nudgeHintHtml}
      `;

      if (canHostPoke) {
        stageSeats.push(
          `<button type="button" class="${seatClass}" data-nudge-kind="ready_up" data-target-id="${this.escapeHtml(p.playerId)}" style="--seat-color:${this.escapeHtml(p.colorHex)}" title="${this.escapeHtml(seatTitle)}">${innerSeat}</button>`
        );
      } else {
        stageSeats.push(
          `<div class="${seatClass}" style="--seat-color:${this.escapeHtml(p.colorHex)}" title="${this.escapeHtml(seatTitle)}">${innerSeat}</div>`
        );
      }
    }

    this.elMochiStage.innerHTML = `
      <div class="mochi-seat-grid">${stageSeats.join('')}</div>
      <div class="mochi-readiness-bar">
        <div class="mochi-readiness-fill${allReady ? ' is-all' : ''}" style="width:${readyPct}%"></div>
      </div>
    `;

    this.elRosterBody.innerHTML = '';
    for (const p of sorted) {
      const isMe = p.playerId === this.client.sessionPlayerId;
      const isReady = p.isHost || p.ready;
      const pct = Math.max(0, Math.min(100, Math.round((p.finished ? 1 : p.progress) * 100)));
      const showBar = room.phase === 'racing' || room.phase === 'finished';
      const avatarMood = p.finished
        ? 'done'
        : room.phase === 'racing'
          ? 'normal'
          : isReady
            ? 'ready'
            : 'waiting';
      const canHostPoke = isHost && canNudgeInPhase && !p.isHost && !isReady;
      const bubble = this.activeBubbles.get(p.playerId);

      const row = document.createElement('div');
      row.className = `room-roster-row${isMe ? ' is-me' : ''}${p.finished ? ' is-done' : ''}${!showBar && isReady ? ' is-ready' : ''}${this.nudgedTargets.has(p.playerId) ? ' is-nudged-pulse' : ''}`;
      row.style.setProperty('--racer-color', p.colorHex);

      let stateHtml = '';
      if (p.finished && p.place !== null && p.finishTimeSec !== null) {
        stateHtml = `<span class="roster-finish-badge mono">#${p.place} · ${formatRaceTime(p.finishTimeSec)}</span>`;
      } else if (room.phase === 'racing') {
        stateHtml = `<span class="roster-racing-tag mono">${pct}%</span>`;
      } else if (isReady) {
        stateHtml = `<span class="roster-ready-tag">${renderUiIcon('check', 11)} ${this.escapeHtml(t('roomStatusReady'))}</span>`;
      } else {
        stateHtml = `<span class="roster-wait-tag">${this.escapeHtml(t('roomStatusWait'))}</span>`;
      }

      const nudgeBtnHtml = canHostPoke
        ? `<button type="button" class="roster-nudge-btn" data-nudge-kind="ready_up" data-target-id="${this.escapeHtml(p.playerId)}" title="${this.escapeHtml(t('roomNudgePokeTip'))}">${this.escapeHtml(t('roomNudgeReadyShort'))}</button>`
        : '';
      const inlineBubbleHtml = bubble
        ? `<span class="roster-inline-bubble">💬 ${this.escapeHtml(bubble.text)}</span>`
        : '';

      row.innerHTML = `
        <div class="room-roster-main">
          <div class="room-roster-left">
            <span class="room-roster-avatar">${renderMochiAvatarSvg(p.colorHex, 26, avatarMood)}</span>
            <div class="room-roster-identity">
              <div class="room-roster-name-line">
                <span class="lb-player-name">${this.escapeHtml(p.nickname)}</span>
                ${p.isHost ? `<span class="room-host-tag">${renderUiIcon('crown', 10)} ${this.escapeHtml(t('roomHostLabel'))}</span>` : ''}
                ${isMe ? `<span class="lb-me-tag">${this.escapeHtml(t('lbTagMe'))}</span>` : ''}
                ${inlineBubbleHtml}
              </div>
              ${
                showBar
                  ? `<div class="room-roster-prog-track"><div class="room-roster-prog-fill" style="width:${pct}%;background:${this.escapeHtml(p.colorHex)}"></div></div>`
                  : ''
              }
            </div>
          </div>
          <div class="room-roster-right">${nudgeBtnHtml}${stateHtml}</div>
        </div>
      `;
      this.elRosterBody.appendChild(row);
    }

    // Footer action buttons
    const amINudged = this.nudgedTargets.has(this.client.sessionPlayerId);
    const syncing = this.client.readyPending;
    this.elActionPrimary.setAttribute('aria-busy', String(syncing));
    if (isHost) {
      this.elActionNudgeStart.classList.add('hidden');
      const waitingReady = !allReady && room.phase !== 'racing';
      this.elActionPrimary.disabled = room.phase === 'countdown' || waitingReady;
      this.elActionPrimary.className = `steam-btn-primary room-cta-btn${waitingReady ? ' is-waiting-ready' : ''}${amINudged && allReady ? ' is-nudged-pulse' : ''}`;
      const label = waitingReady
        ? t('roomBtnHostWaitReady', { ready: readyCount, total: room.players.length })
        : room.phase === 'finished'
          ? t('roomBtnHostRematch')
          : room.phase === 'racing'
            ? t('roomBtnHostRestart')
            : t('roomBtnHostStart');
      this.elActionPrimary.innerHTML = `${renderUiIcon(waitingReady ? 'lock' : 'play', 13)} <span>${this.escapeHtml(label)}</span>`;
    } else {
      const me = room.players.find((p) => p.playerId === this.client.sessionPlayerId);
      const isReady = Boolean(me?.ready);
      const canToggleReady = room.phase === 'lobby' || room.phase === 'finished';
      this.elActionPrimary.disabled = !canToggleReady || syncing;
      this.elActionPrimary.className = `${isReady ? 'steam-btn-ghost' : 'steam-btn-emerald'} room-cta-btn${amINudged && !isReady ? ' is-nudged-pulse' : ''}`;
      const label = syncing ? t('roomReadySyncing') : !canToggleReady
        ? t('roomBtnWaitHost')
        : isReady
          ? t('roomBtnGuestUnready')
          : t('roomBtnGuestReady');
      this.elActionPrimary.innerHTML = `${renderUiIcon(isReady ? 'pause' : 'check', 13)} <span>${this.escapeHtml(label)}</span>`;

      // Non-host guests get a crisp dedicated "快发车！" button in lobby/finished!
      this.elActionNudgeStart.classList.toggle('hidden', !canNudgeInPhase || !allReady || syncing);
      this.elActionNudgeStart.innerHTML = `${renderUiIcon('play', 12)} <span>${this.escapeHtml(t('roomNudgeStartShort'))}</span>`;
      this.elActionNudgeStart.title = t('roomNudgeUrgeHostTip');
    }

    const secLabel = room.phase === 'racing' ? t('roomBtnBackTrack') : t('roomBtnWarmup');
    this.elActionSecondary.innerHTML = `${renderUiIcon('flag', 13)} <span>${this.escapeHtml(secLabel)}</span>`;
  }

  private sortPlayers(players: RoomPlayerSnapshot[]): RoomPlayerSnapshot[] {
    return [...players].sort((a, b) => {
      if (a.finished && b.finished) {
        return (a.place ?? 99) - (b.place ?? 99);
      }
      if (a.finished !== b.finished) return a.finished ? -1 : 1;
      if (a.checkpointId !== b.checkpointId) return b.checkpointId - a.checkpointId;
      if (a.progress !== b.progress) return b.progress - a.progress;
      if (a.isHost !== b.isHost) return a.isHost ? -1 : 1;
      return a.nickname.localeCompare(b.nickname);
    });
  }

  private escapeHtml(str: string): string {
    return str
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;');
  }
}
