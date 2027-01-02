import type { PlayerProfile } from '../game/PlayerProfile';
import { formatFinishTime, formatRaceTime } from '../game/RaceStorage';
import type { PublicRoomSummary, RoomNudgeEvent, RoomPlayerSnapshot, RoomSnapshot } from '../game/RoomClient';
import type { Rooms } from '../platform/contracts';
import { online } from '../platform/online';
import { onLocaleChange, t, tBiomeLabel, tCourseName, tDifficulty } from '../i18n/i18n';
import { BIOME_THEMES } from '../maps/BiomeTheme';
import { getCourseThumbnail } from '../maps/CourseThumbnail';
import { COURSE_CATALOG, getCourseMetaById } from '../maps/OfficialCourses';
import type { CourseModal } from './CourseModal';
import { renderMochiAvatarSvg, renderStarSvg, renderUiIcon } from './GameIcons';
import {
  canConfirmStage, changesSince, readiness, rules, settingsMatch, staging, type RoomRule, type RoomSettings,
} from './roomStaging';

export interface RoomModalCallbacks {
  onRequestStart: () => void;
  onEnterTrackView: () => void;
  onOpenProfileEditor: () => void;
  onNotify: (msg: string, durationMs?: number) => void;
}

const el = (id: string) => document.getElementById(id)!;
const btn = (id: string) => el('btn-room-' + id) as HTMLButtonElement;
const ruleInfo = {
  allowGrenades: { id: 'grenades', name: 'roomBlast', short: 'roomMiniBlast', on: 'roomAllowed', off: 'roomDisabled' },
  requireAllStars: { id: 'stars', name: 'roomAllStars', short: 'roomMiniStars', on: 'roomCollect', off: 'roomOptional' },
  requireAllCheckpoints: { id: 'checkpoints', name: 'roomAllFlags', short: 'roomMiniFlags', on: 'roomRequired', off: 'roomOptional' },
} as const;

function phaseLabel(phase: RoomSnapshot['phase']): string {
  return t(({ lobby: 'phaseLobby', countdown: 'phaseCountdown', racing: 'phaseRacing', finished: 'phaseFinished' } as const)[phase]);
}
function courseLabel(id: string): string {
  const meta = getCourseMetaById(id);
  return meta ? `${meta.code} · ${tCourseName(meta.id, meta.name)}` : id;
}
function caption(button: HTMLButtonElement, label: string, icon?: Parameters<typeof renderUiIcon>[0]): void {
  button.innerHTML = icon ? renderUiIcon(icon, 16) : '';
  const span = document.createElement('span');
  span.textContent = label;
  button.append(span);
}

export class RoomModal {
  visible = false;
  private root = el('room-modal');
  private sheet = this.root.querySelector<HTMLElement>('.room-sheet')!;
  private browser = el('room-browser-view');
  private message = el('room-browser-message');
  private code = el('room-code-input') as HTMLInputElement;
  private active = el('room-active-view');
  private list = el('room-public-list');
  private roster = el('room-roster-body');
  private currentCourseId = COURSE_CATALOG[0].id;
  private publicRooms: PublicRoomSummary[] = [];
  private inviteCode = '';
  private listed = false;
  private lastRoom?: RoomSnapshot;
  private stageShown = '';
  private rosterKey = '';
  private pending?: { settings: RoomSettings; timeout: number };
  private change = '';
  private changeTimer?: number;
  private nudge?: RoomNudgeEvent;
  private nudgeTimer?: number;

  constructor(
    private readonly profile: PlayerProfile,
    private readonly client: Rooms,
    private readonly courses: CourseModal,
    private readonly callbacks: RoomModalCallbacks
  ) {
    btn('close').onclick = () => this.hide();
    this.root.addEventListener('click', event => { if (event.target === this.root) this.hide(); });
    btn('profile-edit').onclick = callbacks.onOpenProfileEditor;
    btn('create').onclick = () => {
      const courseId = getCourseMetaById(this.currentCourseId)?.id ?? COURSE_CATALOG[0].id;
      void this.enter(this.client.createRoom({ ...this.identity(), courseId, allowGrenades: true }));
    };
    btn('join').onclick = () => this.join(this.code.value);
    this.code.addEventListener('input', () => {
      this.message.textContent = '';
      this.code.value = this.code.value.toUpperCase().replace(/[^A-Z0-9]/g, '');
      this.describeCode();
    });
    this.code.addEventListener('keydown', e => {
      if (e.key === 'Enter' && !e.isComposing) {
        e.preventDefault();
        this.join(this.code.value);
      }
    });
    btn('refresh').onclick = () => this.refreshRooms();
    btn('copy-link').onclick = () => { void this.copyLink(); };
    btn('leave').onclick = () => {
      this.client.leaveRoom();
      this.callbacks.onNotify(t('toastRoomLeft'), 1500);
    };
    btn('change').onclick = () => this.pickStage();
    for (const key of rules) {
      btn(ruleInfo[key].id).onclick = () => {
        const room = this.client.room;
        if (room && this.canEdit(room)) this.sendSettings(room, key);
      };
    }
    btn('primary').onclick = () => {
      const room = this.client.room;
      if (!room || this.pending || !this.client.connected) return;
      if (this.client.isHost) this.callbacks.onRequestStart();
      else if (staging(room) && !this.client.readyPending) {
        const me = room.players.find(p => p.playerId === this.client.sessionPlayerId);
        if (me) this.client.setReady(!me.ready);
      }
    };
    this.active.addEventListener('click', e => {
      const target = (e.target as Element)?.closest<HTMLElement>('[data-nudge-kind]');
      const kind = target?.dataset.nudgeKind;
      if (kind !== 'ready_up' && kind !== 'start_now') return;
      if (!this.client.sendNudge(kind, target?.dataset.targetId)) this.callbacks.onNotify(t('toastRoomNudgeCooldown'), 1400);
    });
    btn('secondary').onclick = () => {
      this.hide();
      this.callbacks.onEnterTrackView();
    };
    this.localize();
    onLocaleChange(() => {
      this.localize();
      this.change = this.stageShown = this.rosterKey = '';
      this.syncRoomState();
    });
  }

  get confirmingInvite(): boolean { return this.visible && !!this.inviteCode; }

  private localize(): void {
    caption(btn('copy-link'), t('roomInviteCopy'), 'copy');
    btn('copy-link').title = t('roomCopyLink');
    caption(btn('leave'), t('roomExit'), 'logout');
    btn('leave').title = t('roomLeave');
    caption(btn('change'), t('changeCourse'), 'map');
    btn('nudge-ready').textContent = t('roomRemind');
    btn('nudge-start').textContent = t('roomNudgeStartShort');
    btn('nudge-start').title = t('roomNudgeUrgeHostTip');
    for (const key of rules) {
      const info = ruleInfo[key];
      const control = btn(info.id);
      const icon = key === 'requireAllStars' ? renderStarSvg(true, 16)
        : renderUiIcon(key === 'allowGrenades' ? 'grenade' : 'flag', 16);
      control.innerHTML = `${icon}<span class="rule-long">${t(info.name)}</span>
        <span class="rule-short">${t(info.short)}</span><b></b><i aria-hidden="true"></i>`;
    }
  }

  private identity() {
    const { playerId, nickname, colorHex } = this.profile;
    return { playerId, nickname, colorHex };
  }

  private join(value: string): void {
    const code = value.trim().toUpperCase();
    this.code.blur();
    if (!/^[A-Z0-9]{4}$/.test(code)) return this.showError(t('toastRoomNeedCode'));
    if (!this.client.entering && !(code === this.code.value && btn('join').disabled)) {
      void this.enter(this.client.joinRoom({ ...this.identity(), code }));
    }
  }

  private async enter(result: Promise<boolean>): Promise<void> {
    if (!(await result) && this.visible && !this.client.inRoom) this.showError(t('toastRoomConnectFail'));
  }

  private async copyLink(): Promise<void> {
    const code = this.client.room?.code;
    if (!code) return;
    const url = online.roomLink(code);
    if (url && navigator.clipboard?.writeText) {
      try {
        await navigator.clipboard.writeText(url);
        this.callbacks.onNotify(t('toastRoomCopied', { code }), 2000);
        return;
      } catch { /* Show a manual room code when clipboard access is unavailable. */ }
    }
    this.callbacks.onNotify(t('toastRoomInviteFallback', { code }), 3200);
  }

  open(currentCourseId: string, invitation = ''): void {
    if (this.client.unavailableReason) {
      this.callbacks.onNotify(this.client.unavailableReason(), 3000);
      return;
    }
    this.currentCourseId = currentCourseId;
    this.message.textContent = '';
    this.inviteCode = this.code.value = invitation;
    this.listed = false;
    this.visible = true;
    this.root.classList.remove('hidden');
    this.syncRoomState();
    this.browser.scrollTop = 0;
    btn(invitation ? 'join' : 'close').focus({ preventScroll: true });
    if (!this.client.inRoom) this.refreshRooms();
  }

  toggle(currentCourseId: string): void {
    if (this.visible) this.hide();
    else this.open(currentCourseId);
  }

  hide(): void {
    if (this.courses.pickingForRoom) this.courses.hide(false);
    this.client.cancelPendingEntry();
    this.visible = false;
    this.root.classList.add('hidden');
  }

  private refreshRooms(): void {
    this.message.textContent = '';
    void this.client.requestRoomList().then(ok => {
      if (!ok && this.visible && !this.client.inRoom) this.showError(t('toastRoomConnectFail'));
    });
  }

  showError(message: string): void {
    if (this.visible && !this.client.inRoom) {
      this.message.textContent = message;
      this.browser.scrollTop = 0;
    } else this.callbacks.onNotify(message, 2500);
  }

  setConnectionState(connected: boolean): void {
    const pill = el('room-status-pill');
    pill.classList.toggle('online', connected);
    pill.textContent = t(connected ? 'roomOnline' : this.client.connecting ? 'roomConnectingShort' : 'roomOffline');
    if (this.visible && !this.client.inRoom && !connected) this.renderPublicList();
  }

  setEntryPending(pending: boolean): void {
    this.browser.setAttribute('aria-busy', String(pending));
    btn('create').disabled = this.code.disabled = pending;
    if (pending) this.message.textContent = '';
    if (this.visible && !this.client.inRoom) this.renderPublicList();
  }

  setPublicRooms(rooms: PublicRoomSummary[]): void {
    this.publicRooms = rooms;
    this.listed = true;
    if (this.visible && !this.client.inRoom) this.renderPublicList();
  }

  private describeCode(): void {
    const code = this.code.value.trim().toUpperCase();
    const match = this.listed && this.client.connected ? this.publicRooms.find(r => r.code === code) : undefined;
    const desc = el('room-invitation');
    const full = !!match && match.playerCount >= match.maxPlayers;
    desc.textContent = match
      ? `${courseLabel(match.courseId)} · ${phaseLabel(match.phase)} · ${match.playerCount}/${match.maxPlayers}`
      : code && code === this.inviteCode && this.listed ? t('roomNotFound') : t('roomEnterCode');
    desc.classList.toggle('matched', !!match);
    btn('join').disabled = this.client.entering || full;
    btn('join').textContent = t(full ? 'roomAtLimit' : 'btnJoin');
  }

  private renderPublicList(): void {
    this.describeCode();
    this.list.replaceChildren();
    if (!this.client.connected || !this.listed || !this.publicRooms.length) {
      this.list.textContent = !this.client.connected && !this.client.connecting ? t('roomOffline')
        : t(!this.listed ? 'roomConnecting' : 'roomLobbyEmpty');
      return;
    }
    for (const room of this.publicRooms) {
      const meta = getCourseMetaById(room.courseId);
      const row = document.createElement('div');
      row.className = 'room-public-row';
      if (meta) {
        const image = new Image();
        image.src = getCourseThumbnail(meta);
        image.alt = '';
        row.append(image);
      }
      const content = document.createElement('div');
      const title = document.createElement('b');
      title.textContent = courseLabel(room.courseId);
      const line = document.createElement('span');
      line.textContent = `${room.code} · ${phaseLabel(room.phase)} · ${room.hostNickname}`;
      content.append(title, line);
      const seats = document.createElement('strong');
      seats.textContent = `${room.playerCount}/${room.maxPlayers}`;
      const full = room.playerCount >= room.maxPlayers;
      const join = document.createElement('button');
      join.type = 'button';
      join.disabled = full || this.client.entering;
      join.textContent = t(full ? 'roomAtLimit' : 'btnJoin');
      join.setAttribute('aria-label', `${join.textContent} ${room.code}`);
      join.onclick = () => this.join(room.code);
      row.append(content, seats, join);
      this.list.append(row);
    }
  }

  private canEdit(room: RoomSnapshot): boolean {
    return this.client.connected && this.client.isHost && staging(room) && !this.pending;
  }

  private pickStage(): void {
    const opened = this.client.room;
    if (!opened || !this.canEdit(opened)) return;
    this.courses.openForRoom(opened.courseId, btn('change'), meta => {
      const live = this.client.room;
      if (canConfirmStage(opened, live, this.client.sessionPlayerId) && this.canEdit(live) && live.courseId !== meta.id) {
        this.sendSettings(live, undefined, meta.id);
      }
    });
  }

  // Each update sends all three rules. Prevent a second tap from overwriting
  // an in-flight change with stale values. Never mutate the client snapshot.
  private sendSettings(room: RoomSnapshot, toggle?: RoomRule, courseId = room.courseId): void {
    const { allowGrenades, requireAllStars, requireAllCheckpoints } = room;
    const next = { courseId, allowGrenades, requireAllStars, requireAllCheckpoints };
    if (toggle) next[toggle] = !next[toggle];
    this.pending = {
      settings: next,
      timeout: window.setTimeout(() => {
        this.pending = undefined;
        this.syncRoomState();
        if (this.visible) this.showError(t('roomSettingsTimeout'));
      }, 12000),
    };
    this.renderActive(room);
    this.client.updateSettings(courseId, next.allowGrenades, next.requireAllStars, next.requireAllCheckpoints);
  }

  showNudge(event: RoomNudgeEvent): void {
    this.nudge = event;
    clearTimeout(this.nudgeTimer);
    this.nudgeTimer = window.setTimeout(() => {
      this.nudge = undefined;
      if (this.visible && this.client.room) this.renderActive(this.client.room);
    }, 3200);
    if (this.visible && this.client.room) this.renderActive(this.client.room);
  }

  private describeChanges(room: RoomSnapshot): void {
    const changes = changesSince(this.lastRoom, room);
    if (!changes.length) return;
    this.change = changes.map(key => {
      if (key === 'hostPlayerId') {
        const name = room.players.find(p => p.playerId === room.hostPlayerId)?.nickname ?? '';
        return this.client.isHost ? t('roomNowHost') : t('roomHostNow', { name });
      }
      if (key === 'courseId') return t('roomNewStage', { stage: getCourseMetaById(room.courseId)?.code ?? room.courseId });
      return `${t(ruleInfo[key].short)} · ${t(room[key] ? 'roomOn' : 'roomOff')}`;
    }).join(' / ');
    clearTimeout(this.changeTimer);
    this.changeTimer = window.setTimeout(() => {
      this.change = '';
      if (this.visible && this.client.room) this.renderActions(this.client.room);
    }, 5000);
  }

  syncRoomState(): void {
    const room = this.client.room;
    const joined = room?.code !== this.lastRoom?.code;
    if (this.courses.pickingForRoom && (!room || !this.canEdit(room) || joined || this.lastRoom?.courseId !== room.courseId)) {
      this.courses.hide(false);
      if (this.visible) btn('close').focus({ preventScroll: true });
    }
    if (this.pending && (joined || !room || !staging(room) || !this.client.isHost ||
        settingsMatch(this.pending.settings, room))) {
      clearTimeout(this.pending.timeout);
      this.pending = undefined;
    }
    if (joined) {
      this.nudge = undefined;
      this.change = this.stageShown = this.rosterKey = '';
    }
    if (room) this.describeChanges(room);
    this.lastRoom = room ?? undefined;
    if (!this.visible) return;
    this.setConnectionState(this.client.connected);
    this.sheet.classList.toggle('has-room', !!room);
    this.browser.classList.toggle('hidden', !!room);
    const entering = !!room && this.active.classList.contains('hidden');
    this.active.classList.toggle('hidden', !room);
    this.sheet.querySelector<HTMLElement>('.room-tools')!.hidden = !room;
    el('room-active-code').hidden = el('room-active-phase').hidden = !room;
    el('room-modal-title').textContent = t(room ? 'roomStaging' : 'roomHeading');
    if (!room) {
      el('room-profile-dot').innerHTML = renderMochiAvatarSvg(this.profile.colorHex, 28);
      el('room-profile-name').textContent = this.profile.nickname;
      this.renderPublicList();
      if (joined) {
        btn('close').focus({ preventScroll: true });
        // The room client owns recovery on socket loss. Opening a parallel
        // list connection here would cancel its pending automatic rejoin.
        if (this.client.connected) this.refreshRooms();
        else this.message.textContent = t('roomRejoining');
      }
      return;
    }
    this.renderActive(room);
    if (entering) {
      this.inviteCode = this.message.textContent = this.code.value = '';
      this.roster.scrollTop = 0;
      btn(this.client.isHost ? 'change' : 'primary').focus({ preventScroll: true });
    }
  }

  private renderActive(room: RoomSnapshot): void {
    const editable = this.client.isHost && staging(room);
    el('room-active-code').textContent = room.code;
    el('room-active-phase').textContent = phaseLabel(room.phase);
    btn('change').hidden = !editable;
    btn('change').setAttribute('aria-disabled', String(!this.canEdit(room)));
    this.active.classList.toggle('can-edit', editable);
    this.active.classList.toggle('is-host', this.client.isHost);
    if (this.stageShown !== room.courseId) {
      this.stageShown = room.courseId;
      const meta = getCourseMetaById(room.courseId);
      const thumb = el('room-stage-thumb') as HTMLImageElement;
      const title = el('room-selected-name');
      title.textContent = '';
      thumb.hidden = !meta;
      if (meta) {
        // Reuse the tiny panorama while the single full-resolution scene loads.
        // An old request finishing late must never replace the new course.
        const scene = new Image();
        thumb.src = getCourseThumbnail(meta);
        scene.onload = () => {
          if (this.stageShown === meta.id) thumb.src = scene.src;
        };
        scene.src = `${import.meta.env.BASE_URL}room-scenes/${meta.id}.webp`;
        const number = document.createElement('strong');
        number.textContent = meta.code;
        const name = document.createElement('span');
        name.textContent = tCourseName(meta.id, meta.name);
        title.append(number, ' ', name);
        title.title = courseLabel(meta.id);
      } else title.textContent = room.courseId;
      el('room-stage-time').textContent = meta ? t('courseGoldLine', { time: formatRaceTime(meta.medals.gold) }) : '';
      el('room-stage-info').textContent = meta ? `${tDifficulty(meta.difficulty)} · ${tBiomeLabel(meta.biome, BIOME_THEMES[meta.biome].label)}` : '';
    }
    el('room-rule-permission').textContent = t(staging(room) ? 'roomOwnerOnly' : 'roomMapLockedRacing');
    for (const key of rules) {
      const info = ruleInfo[key];
      const control = btn(info.id);
      control.setAttribute('aria-pressed', String(room[key]));
      control.disabled = !editable;
      control.setAttribute('aria-disabled', String(!this.canEdit(room)));
      const state = t(room[key] ? info.on : info.off);
      control.querySelector('b')!.textContent = state;
      control.title = `${t(info.name)} · ${state}`;
      control.setAttribute('aria-label', control.title);
    }
    this.renderRoster(room);
    this.renderActions(room);
  }

  private renderRoster(room: RoomSnapshot): void {
    const me = this.client.sessionPlayerId;
    const { ready, total, host } = readiness(room, me);
    const racing = room.phase === 'racing';
    const roster = [...room.players];
    if (racing) {
      roster.sort((a, b) => (a.place ?? Infinity) - (b.place ?? Infinity) ||
        b.checkpointId - a.checkpointId || b.progress - a.progress);
    } else roster.sort((a, b) => Number(b.isHost) - Number(a.isHost));
    const key = JSON.stringify([room.maxPlayers, room.phase, me, this.client.readyPending,
      this.nudge, roster.map(p => [p.playerId, p.nickname, p.isHost, p.colorHex, p.ready,
        p.place, p.finished, p.finishTimeSec, racing ? Math.round(p.progress * 100) : 0])]);
    if (key === this.rosterKey) return;
    this.rosterKey = key;
    el('room-roster-title').innerHTML = `${t('roomTeam')} <span>${total}/${room.maxPlayers}</span>`;
    el('room-ready-summary').textContent = racing
      ? t('resultComplete', { done: roster.filter(p => p.finished).length, total })
      : t('roomReadySummary', { ready, total });
    const previous = document.activeElement as HTMLElement | null;
    const focusedId = previous && this.roster.contains(previous) ? previous.dataset.targetId : undefined;
    const scroll = this.roster.scrollTop;
    this.roster.replaceChildren(...roster.map(player => this.makeRow(player, host && staging(room), racing)));
    this.roster.scrollTop = scroll;
    if (focusedId) {
      const target = [...this.roster.querySelectorAll('button')].find(b => b.dataset.targetId === focusedId);
      (target ?? btn('secondary')).focus({ preventScroll: true });
    }
  }

  private makeRow(player: RoomPlayerSnapshot, hostCanRemind: boolean, racing: boolean): HTMLElement {
    const self = player.playerId === this.client.sessionPlayerId;
    const ready = player.ready || player.isHost;
    const done = player.finished && player.finishTimeSec !== null;
    const row = document.createElement('div');
    row.className = `room-player-row${self ? ' is-me' : ''}${ready ? ' is-ready' : ''}`;
    row.setAttribute('role', 'listitem');
    row.innerHTML = `${renderMochiAvatarSvg(player.colorHex, 33, done ? 'done' : ready ? 'ready' : 'waiting')}
      <div class="room-player"><b></b>${player.isHost ? `<em>${t('roomHostLabel')}</em>` : ''}
        ${self ? `<small>${t('lbTagMe')}</small>` : ''}</div><span class="seat-status"></span>`;
    row.querySelector('b')!.textContent = player.nickname;
    row.title = player.nickname;
    const state = row.querySelector<HTMLElement>('.seat-status')!;
    if (racing) {
      state.textContent = done ? `#${player.place}  ${formatFinishTime(player.finishTimeSec!)}`
        : t('finishPodiumRacing', { pct: Math.round(player.progress * 100) });
    } else if (self && this.client.readyPending) state.textContent = t('roomReadySyncing');
    else if (this.nudge?.fromPlayerId === player.playerId) {
      state.textContent = t(this.nudge.kind === 'ready_up' ? 'roomNudgeReadyShort' : 'roomNudgeStartShort');
    } else if (ready) state.innerHTML = renderUiIcon('check', 13) + t('roomStatusReady');
    else state.textContent = t('roomNotReady');
    if (hostCanRemind && !ready) {
      const remind = document.createElement('button');
      remind.type = 'button';
      remind.className = 'seat-nudge';
      remind.dataset.targetId = player.playerId;
      remind.dataset.nudgeKind = 'ready_up';
      remind.title = `${t('roomRemind')} · ${player.nickname}`;
      remind.setAttribute('aria-label', remind.title);
      row.append(remind);
    }
    return row;
  }

  private renderActions(room: RoomSnapshot): void {
    const { host, waiting, all, self, readySelf } = readiness(room, this.client.sessionPlayerId);
    const race = room.phase === 'racing';
    const canPrepare = staging(room);
    const busy = this.client.readyPending || !!this.pending;
    const primary = btn('primary');
    primary.setAttribute('aria-busy', String(busy));
    primary.disabled = !this.client.connected || busy || !self ||
      (host ? !race && (!canPrepare || !all) : !canPrepare);
    primary.classList.toggle('cancel-ready', !host && readySelf);
    primary.classList.toggle('is-nudged', !!this.nudge && this.nudge.targetPlayerId === self?.playerId);

    if (busy) caption(primary, t('roomReadySyncing'));
    else if (host) {
      const label = race ? t('resultRematch') : !all ? t('roomWait') : room.phase === 'finished'
        ? t('roomAgain') : room.phase === 'countdown' ? phaseLabel(room.phase) : t('roomStart');
      caption(primary, label, all || race ? 'play' : 'lock');
    } else {
      caption(primary, canPrepare ? t(readySelf ? 'roomBtnGuestUnready' : 'roomBtnGuestReady') : phaseLabel(room.phase),
        readySelf ? 'pause' : 'check');
    }

    const remind = btn('nudge-ready');
    remind.hidden = !host || !canPrepare || !waiting.length;
    remind.dataset.targetId = waiting[0]?.playerId ?? '';
    if (waiting.length) {
      remind.textContent = t('roomRemind');
      remind.title = `${t('roomRemind')} · ${waiting[0].nickname}`;
    }
    btn('nudge-start').hidden = host || !canPrepare || !all || busy;
    caption(btn('secondary'), t(canPrepare ? 'roomWarm' : 'roomBack'), 'flag');

    const notice = el('room-notice-title');
    const detail = el('room-notice-detail');
    const waitFor = () => waiting.length === 1 ? t('roomWaitName', { name: waiting[0].nickname })
      : t('roomWaitMany', { name: waiting[0].nickname, more: waiting.length - 1 });
    let main: string;
    let more = '';
    if (!canPrepare) {
      main = phaseLabel(room.phase);
      more = t('roomMapLockedRacing');
    } else if (host) {
      main = !all ? waitFor() : this.change || t('roomAllReady');
      more = !all ? this.change || t('roomHostWarmup') : this.change ? t('roomAllReady') : '';
    } else if (this.change) {
      main = `${this.change} · ${t(readySelf ? 'roomStillReady' : 'roomReview')}`;
    } else if (busy) main = t('roomReadySyncing');
    else if (readySelf) {
      main = t('roomReadyNow');
      more = all ? t('roomPendingHost') : waitFor();
    } else main = t('roomCheck');
    if (notice.textContent !== main) notice.textContent = notice.title = main;
    if (detail.textContent !== more) detail.textContent = more;
    notice.classList.toggle('ok', readySelf && (!host || all));
  }
}
