import { PlayerProfile } from '../game/PlayerProfile';
import { formatRaceTime } from '../game/RaceStorage';
import {
  PublicRoomSummary,
  RoomClient,
  RoomPlayerSnapshot,
  RoomSnapshot,
} from '../game/RoomClient';
import { onLocaleChange, t, tCourseDisplayTitle, tCourseName } from '../i18n/i18n';
import { BIOME_THEMES } from '../maps/BiomeTheme';
import { COURSE_CATALOG, getCourseMetaById } from '../maps/OfficialCourses';
import { renderUiIcon } from './GameIcons';

export interface RoomModalCallbacks {
  onEnterTrackView: () => void;
  onOpenProfileEditor: () => void;
  onNotify: (msg: string, durationMs?: number) => void;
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
  private elCoursePills: HTMLElement;
  private btnToggleGrenades: HTMLButtonElement;
  private elGrenadeVal: HTMLElement;
  private elRosterTitle: HTMLElement;
  private elRosterBody: HTMLElement;
  private elActionPrimary: HTMLButtonElement;
  private elActionSecondary: HTMLButtonElement;

  visible = false;
  private currentCourseId = COURSE_CATALOG[0].id;
  private publicRooms: PublicRoomSummary[] = [];

  constructor(
    private readonly profile: PlayerProfile,
    private readonly client: RoomClient,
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
    this.elCoursePills = document.getElementById('room-course-pills')!;
    this.btnToggleGrenades = document.getElementById('btn-room-grenades') as HTMLButtonElement;
    this.elGrenadeVal = document.getElementById('room-grenades-val')!;
    this.elRosterTitle = document.getElementById('room-roster-title')!;
    this.elRosterBody = document.getElementById('room-roster-body')!;
    this.elActionPrimary = document.getElementById('btn-room-primary') as HTMLButtonElement;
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
      this.hide();
      this.callbacks.onOpenProfileEditor();
      this.btnProfileEdit.blur();
    });

    this.btnCreateRoom.addEventListener('click', () => {
      void this.handleCreateRoom();
      this.btnCreateRoom.blur();
    });

    const handleJoin = async () => {
      const code = this.elCodeInput.value.trim().toUpperCase();
      if (code.length < 3) {
        this.callbacks.onNotify(t('toastRoomNeedCode'), 1500);
        return;
      }
      const ok = await this.client.joinRoom({
        code,
        playerId: this.profile.playerId,
        nickname: this.profile.nickname,
        colorHex: this.profile.colorHex,
      });
      if (!ok) {
        this.callbacks.onNotify(t('toastRoomConnectFail'), 2200);
      }
    };

    this.btnJoinCode.addEventListener('click', () => {
      void handleJoin();
      this.btnJoinCode.blur();
    });

    this.elCodeInput.addEventListener('keydown', (e) => {
      if (e.key === 'Enter') {
        e.preventDefault();
        void handleJoin();
      }
    });

    this.btnRefreshRooms.addEventListener('click', () => {
      void this.client.requestRoomList();
      this.btnRefreshRooms.blur();
    });

    this.btnCopyLink.addEventListener('click', () => {
      const room = this.client.room;
      if (!room) return;
      const url = `${window.location.origin}${window.location.pathname}?room=${room.code}`;
      if (navigator.clipboard && typeof navigator.clipboard.writeText === 'function') {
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
      this.client.updateSettings(room.courseId, !room.allowGrenades);
      this.btnToggleGrenades.blur();
    });

    this.elActionPrimary.addEventListener('click', () => {
      const room = this.client.room;
      if (!room) return;
      if (this.client.isHost) {
        this.client.startRace();
      } else {
        const me = room.players.find((p) => p.playerId === this.client.sessionPlayerId);
        this.client.setReady(!(me?.ready ?? false));
      }
      this.elActionPrimary.blur();
    });

    this.elActionSecondary.addEventListener('click', () => {
      this.hide();
      this.callbacks.onEnterTrackView();
      this.elActionSecondary.blur();
    });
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
    if (!ok) {
      this.callbacks.onNotify(t('toastRoomConnectFail'), 2200);
    }
  }

  open(currentCourseId: string): void {
    this.currentCourseId = currentCourseId;
    this.visible = true;
    this.setConnectionState(this.client.connected);
    this.syncProfilePreview();
    this.renderView();
    this.root.classList.remove('hidden');
    if (!this.client.inRoom) {
      void this.client.requestRoomList();
    }
  }

  toggle(currentCourseId: string): void {
    if (this.visible) this.hide();
    else this.open(currentCourseId);
  }

  hide(): void {
    this.visible = false;
    this.root.classList.add('hidden');
  }

  setConnectionState(connected: boolean): void {
    this.elStatusPill.className = connected ? 'lb-status-pill online' : 'lb-status-pill offline';
    this.elStatusPill.textContent = connected ? t('roomOnline') : t('roomOffline');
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
      this.elBrowserView.classList.remove('hidden');
      this.elActiveView.classList.add('hidden');
      this.renderPublicList();
      return;
    }

    this.elBrowserView.classList.add('hidden');
    this.elActiveView.classList.remove('hidden');
    this.renderActiveRoom(room);
  }

  private renderPublicList(): void {
    if (!this.client.connected) {
      this.elPublicList.innerHTML = `<div class="lb-empty-state">${t('roomConnecting')}</div>`;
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
      const courseLabel = meta
        ? tCourseDisplayTitle(meta.id, meta.code, `${meta.code} · ${meta.name}`)
        : r.courseId;
      const row = document.createElement('div');
      row.className = 'room-public-row';
      row.innerHTML = `
        <div class="room-pub-code mono">${this.escapeHtml(r.code)}</div>
        <div class="room-pub-info">
          <div class="room-pub-course">${this.escapeHtml(courseLabel)} ${r.allowGrenades ? `<span class="room-chaos-tag">${t('roomChaosTag')}</span>` : ''}</div>
          <div class="room-pub-meta">${t('roomHostLabel')}: ${this.escapeHtml(r.hostNickname)} · ${phaseLabel(r.phase)}</div>
        </div>
        <div class="room-pub-count mono">${r.playerCount}/${r.maxPlayers}</div>
        <button type="button" class="lb-challenge-btn" ${r.playerCount >= r.maxPlayers ? 'disabled' : ''}>${t('btnJoin')}</button>
      `;
      const btn = row.querySelector<HTMLButtonElement>('button');
      btn?.addEventListener('click', () => {
        void this.client.joinRoom({
          code: r.code,
          playerId: this.profile.playerId,
          nickname: this.profile.nickname,
          colorHex: this.profile.colorHex,
        });
      });
      this.elPublicList.appendChild(row);
    }
  }

  private renderActiveRoom(room: RoomSnapshot): void {
    const isHost = this.client.isHost;
    this.elActiveCode.textContent = room.code;
    this.elActivePhase.textContent = phaseLabel(room.phase);
    this.elActivePhase.className = `room-phase-badge phase-${room.phase}`;
    this.btnCopyLink.innerHTML = `${renderUiIcon('copy', 13)} ${t('roomCopyLink')}`;

    // Stage pills (host can switch anytime in lobby or finished)
    const canEdit = isHost && (room.phase === 'lobby' || room.phase === 'finished');
    const ordered = [
      ...COURSE_CATALOG.filter((c) => c.order > 0).sort((a, b) => a.order - b.order),
      ...COURSE_CATALOG.filter((c) => c.order === 0),
    ];
    this.elCoursePills.innerHTML = '';
    for (const meta of ordered) {
      const theme = BIOME_THEMES[meta.biome];
      const pill = document.createElement('button');
      pill.type = 'button';
      pill.className = `room-stage-pill${meta.id === room.courseId ? ' active' : ''}`;
      pill.disabled = !canEdit;
      pill.innerHTML = `<span class="lb-tab-pip" style="background:${theme.accentHex}"></span><span>${meta.code} ${tCourseName(meta.id, meta.name)}</span>`;
      if (canEdit) {
        pill.addEventListener('click', () => {
          this.client.updateSettings(meta.id, room.allowGrenades);
        });
      }
      this.elCoursePills.appendChild(pill);
    }

    // Shared Grenade Destruction toggle
    this.btnToggleGrenades.disabled = !canEdit;
    this.btnToggleGrenades.classList.toggle('active', room.allowGrenades);
    this.elGrenadeVal.textContent = room.allowGrenades
      ? t('roomGrenadesOn')
      : t('roomGrenadesOff');

    // Roster sorted by finish place / progress
    const sorted = this.sortPlayers(room.players);
    this.elRosterTitle.textContent = t('roomRosterTitle', {
      cur: room.players.length,
      max: room.maxPlayers,
    });
    this.elRosterBody.innerHTML = '';
    for (const p of sorted) {
      const isMe = p.playerId === this.client.sessionPlayerId;
      const row = document.createElement('div');
      row.className = `room-roster-row${isMe ? ' is-me' : ''}${p.finished ? ' is-done' : ''}`;

      let stateHtml = '';
      if (p.finished && p.place !== null && p.finishTimeSec !== null) {
        stateHtml = `<span class="roster-finish-badge mono">#${p.place} · ${formatRaceTime(p.finishTimeSec)}</span>`;
      } else if (room.phase === 'racing') {
        stateHtml = `<span class="roster-racing-tag">${Math.round(p.progress * 100)}%</span>`;
      } else if (p.isHost || p.ready) {
        stateHtml = `<span class="roster-ready-tag">${t('roomStatusReady')}</span>`;
      } else {
        stateHtml = `<span class="roster-wait-tag">${t('roomStatusWait')}</span>`;
      }

      row.innerHTML = `
        <div class="room-roster-left">
          <span class="lb-player-dot" style="background:${this.escapeHtml(p.colorHex)}"></span>
          <span class="lb-player-name">${this.escapeHtml(p.nickname)}</span>
          ${p.isHost ? `<span class="room-host-tag">${renderUiIcon('crown', 11)} ${t('roomHostLabel')}</span>` : ''}
          ${isMe ? `<span class="lb-me-tag">${t('lbTagMe')}</span>` : ''}
        </div>
        <div class="room-roster-right">${stateHtml}</div>
      `;
      this.elRosterBody.appendChild(row);
    }

    // Footer action buttons
    if (isHost) {
      this.elActionPrimary.disabled = room.phase === 'countdown';
      this.elActionPrimary.className = 'steam-btn-primary';
      this.elActionPrimary.textContent =
        room.phase === 'finished'
          ? t('roomBtnHostRematch')
          : room.phase === 'racing'
            ? t('roomBtnHostRestart')
            : t('roomBtnHostStart');
    } else {
      const me = room.players.find((p) => p.playerId === this.client.sessionPlayerId);
      const isReady = Boolean(me?.ready);
      this.elActionPrimary.disabled = room.phase !== 'lobby';
      this.elActionPrimary.className = isReady ? 'steam-btn-ghost' : 'steam-btn-emerald';
      this.elActionPrimary.textContent =
        room.phase !== 'lobby'
          ? t('roomBtnWaitHost')
          : isReady
            ? t('roomBtnGuestUnready')
            : t('roomBtnGuestReady');
    }

    this.elActionSecondary.textContent =
      room.phase === 'racing' ? t('roomBtnBackTrack') : t('roomBtnWarmup');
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
