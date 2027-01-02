import { storageKeys } from './platform/storageKeys';
import { BgmSceneState } from './engine/audio/BgmSequencer';
import { SoundEngine } from './engine/audio/SoundEngine';
import { KeyBindings } from './engine/input/KeyBindings';
import { cycleFocus, followTextInputs } from './ui/dialogKeys';
import { KeyboardInput } from './engine/input/KeyboardInput';
import { TouchControls, detectTouchDevice } from './engine/input/TouchControls';
import { dist } from './engine/math/Vec2';
import { FixedLoop } from './engine/physics/FixedLoop';
import { PHYSICS_PRESETS, cloneConfig } from './engine/physics/PhysicsConfig';
import { TerrainMat } from './engine/physics/PixelTerrain';
import { WormBody } from './engine/physics/WormBody';
import { Camera } from './engine/render/Camera';
import { ParticleSystem } from './engine/render/Particles';
import {
  GhostRenderItem,
  MochiSpeechBubble,
  RemoteRacerRenderItem,
  Renderer,
} from './engine/render/Renderer';
import { WaterSystem } from './engine/render/WaterSystem';
import { GhostPlayer, GhostRecorder } from './game/GhostSystem';
import { Grenade } from './game/Grenade';
import { InteractiveWorld } from './game/InteractiveWorld';
import type { RivalGhostChallenge } from './game/LeaderboardClient';
import { PlayerProfile, getHeadbandColorPreset } from './game/PlayerProfile';
import type { RoomCraterEvent, RoomNudgeEvent, RoomSnapshot } from './game/RoomClient';
import type { Rooms } from './platform/contracts';
import { online } from './platform/online';
import type { WireRopeState } from '../shared/netCodec';
import {
  CourseRecord,
  MedalTier,
  RaceStorage,
  evaluateMedal,
  formatDelta,
  raceDeltaMs,
  formatRaceTime,
} from './game/RaceStorage';
import {
  LocaleId,
  applyStaticI18n,
  cycleLocale,
  getLocale,
  getLocaleMeta,
  onLocaleChange,
  setLocale,
  t,
  tBgmTitle,
  tBgmVolLabel,
  tBiomeLabel,
  tCourseDesc,
  tCourseDisplayTitle,
  tCourseName,
  tHeadbandColor,
} from './i18n/i18n';
import { BIOME_THEMES } from './maps/BiomeTheme';
import {
  COURSE_CATALOG,
  CourseMeta,
  getCourseMetaById,
  getLinkedCourse,
  getNextOfficialCourse,
} from './maps/OfficialCourses';
import { canPrebakeThumbnails } from './maps/CourseThumbnail';
import {
  CustomPngBlueprint,
  buildCourseFromPngBlueprint,
  loadPngBlueprintFromFile,
} from './maps/PngMapLoader';
import { CourseData } from './maps/SandboxMap';
import { raceMask, racePercent, remainingFlags } from './ui/raceReadouts';
import { CourseModal } from './ui/CourseModal';
import { FinishModal } from './ui/FinishModal';
import {
  renderEmptyMochiSlotSvg,
  renderMedalSvg,
  renderMochiAvatarSvg,
  renderStarSvg,
  renderUiIcon,
} from './ui/GameIcons';
import { KeybindModal } from './ui/KeybindModal';
import { LeaderboardModal } from './ui/LeaderboardModal';
import { PngImportModal } from './ui/PngImportModal';
import { ProfileSetupModal } from './ui/ProfileSetupModal';
import { RoomModal } from './ui/RoomModal';

function getStateLabel(loco: WormBody['locomotion']): string {
  switch (loco) {
    case 'ground':
      return t('hudStateGround');
    case 'air':
      return t('hudStateAir');
    case 'rope':
      return t('hudStateRope');
    case 'rope_roll':
      return t('hudStateRoll');
  }
}

const ACTIVE_COURSE_STORAGE_KEY = storageKeys.lastCourse;
const PHYSICS_HZ = 120;

class MochiRopeApp {
  private appRoot = document.getElementById('app')!;
  private canvas = document.getElementById('game-canvas') as HTMLCanvasElement;
  private config = cloneConfig(PHYSICS_PRESETS.waClassic);
  private sound = new SoundEngine();
  private particles = new ParticleSystem();
  private interactive = new InteractiveWorld();
  private camera = new Camera();
  private renderer = new Renderer(this.canvas);
  private storage = new RaceStorage();
  private profile = new PlayerProfile();
  private keyBindings = new KeyBindings();
  private leaderboardClient = online.leaderboards();
  private roomClient: Rooms;
  private activeRaceStartMs: number | null = null;
  private lastNetAnchorCount = 0;
  private lastNetRopeState: WireRopeState = 0;
  private lastNetSentX = 0;
  private lastNetSentY = 0;
  private mochiBubbles = new Map<
    string,
    { text: string; accentHex: string; startedAtMs: number; durationMs: number }
  >();
  private nudgedTargets = new Map<string, number>();
  private ghostRecorder = new GhostRecorder();
  private ghostPlayer = new GhostPlayer();
  private rivalGhostPlayer = new GhostPlayer();
  private activeRival: RivalGhostChallenge | null = null;
  private tuningPanel: { visible: boolean; toggle: () => void; hide: () => void } | null = null;
  private finishModal: FinishModal;
  private rematch = document.getElementById('rematch-dialog') as HTMLDialogElement;
  private courseModal: CourseModal;
  private leaderboardModal: LeaderboardModal;
  private roomModal: RoomModal;
  private keybindModal: KeybindModal;
  private pngImportModal: PngImportModal;
  private profileSetupModal: ProfileSetupModal;
  private pendingInviteCode: string | null = null;
  private pendingStageLink = false;
  private roomPressUntilMs = 0;
  private input: KeyboardInput;
  private touchControls: TouchControls;
  private isTouchDevice = detectTouchDevice();
  private compactLayout = false;
  private safeInsets = { top: 0, right: 0, bottom: 0, left: 0 };

  private customBlueprints: CustomPngBlueprint[] = [];
  private activeSource:
    | { kind: 'official'; meta: CourseMeta }
    | { kind: 'custom'; bp: CustomPngBlueprint };

  private course!: CourseData;
  private record!: CourseRecord;
  private water!: WaterSystem;
  private worm!: WormBody;
  private grenades: Grenade[] = [];

  private inTitleScreen = true;
  private bootLoading = true;
  private titleMenuIndex = 0;
  private pauseOpen = false;
  private pauseMenuIndex = 0;
  private pauseMenuButtons: HTMLButtonElement[] = [];
  private simTime = 0;
  private raceTimer = 0;
  private timerRunning = false;
  private finished = false;
  private activeCheckpointId = 0;
  private routeProgress = 0;
  private visitedCheckpointIds = new Set<number>();
  private finishBlockNoticeCooldown = 0;
  private wasFinishLocked = false;
  private currentSplits: Record<number, number> = {};
  private falls = 0;
  private splashRespawnDelay = 0;
  private submergedBubbleTimer = 0;
  private waterfallMistTimer = 0;
  private hitStopTimer = 0;
  private showDebug = false;
  private showGhost = true;
  private speedTrailTimer = 0;
  private dragCounter = 0;
  private lastPaceTier: MedalTier | 'free' | null = null;

  // Trick popup tracking
  private lastBendCount = 0;
  private wrapPopupCooldown = 0;
  private wallKickPopupCooldown = 0;

  // Real-time multiplayer countdown & shared crater sync
  private countdownTargetMs: number | null = null;
  private lastCountdownDigit = -1;
  private goBannerTimer = 0;
  private roomLadderTimer = 0;
  private lastLadderHtml = '';
  private lastMpTrackHtml = '';
  private mpLadderCollapsed = detectTouchDevice();
  private raceLadderOpen = false;
  private lastRoomAllowGrenades: boolean | null = null;
  private lastRoomRequireStars: boolean | null = null;
  private lastRoomRequireCp: boolean | null = null;
  private appliedCraterIds = new Set<string>();

  // Cinematic black-screen stage transition state
  private stageFadeToken = 0;
  private stageTransitioning = false;
  private pendingStageCourseId: string | null = null;
  private stageFadeTimer: number | null = null;
  private stageFadeRaf1: number | null = null;
  private stageFadeRaf2: number | null = null;
  private pendingRaceGo = false;

  // Boot Loading Screen elements
  private elBootLoader = document.getElementById('boot-loader');
  private elBootFill = document.getElementById('boot-progress-fill') as HTMLElement | null;
  private elBootHook = document.getElementById('boot-progress-hook') as HTMLElement | null;
  private elBootStatus = document.getElementById('boot-status-text');
  private elBootPct = document.getElementById('boot-progress-pct');
  private elBootTip = document.getElementById('boot-tip-text');

  // Title Screen elements
  private elTitleOverlay = document.getElementById('title-overlay')!;
  private elTitleLangBar = document.getElementById('title-lang-bar') as HTMLSelectElement;
  private btnTitleSettings = document.getElementById('btn-title-settings') as HTMLButtonElement;
  private icoTitleLang = document.getElementById('ico-title-lang');
  private elTitleStats = document.getElementById('title-progress-stats')!;
  private titleMenuButtons: HTMLButtonElement[];
  private btnTitlePlay = document.getElementById('btn-title-play') as HTMLButtonElement;
  private btnTitleCourses = document.getElementById('btn-title-courses') as HTMLButtonElement;
  private btnTitleRooms = document.getElementById('btn-title-rooms') as HTMLButtonElement;
  private btnTitleLeaderboard = document.getElementById('btn-title-leaderboard') as HTMLButtonElement;
  private btnTitleSandbox = document.getElementById('btn-title-sandbox') as HTMLButtonElement;
  private btnTitleProfile = document.getElementById('btn-title-profile') as HTMLButtonElement;
  private elTitleProfileDot = document.getElementById('title-profile-dot') as HTMLElement;
  private elTitleProfileName = document.getElementById('title-profile-name')!;

  // Borderless Steam Speedrun HUD elements
  private elBiomeBar = document.getElementById('hud-biome-bar') as HTMLElement;
  private elCourseName = document.getElementById('hud-course-name')!;
  private elBiomeTag = document.getElementById('hud-biome-tag')!;
  private elReadouts = document.getElementById('race-readouts')!;
  private lastReadoutMask = '';
  private elStageCode = document.getElementById('hud-stage-code')!;
  private elFlags = document.getElementById('hud-flags')!;
  private elStars = document.getElementById('hud-stars')!;
  private elGrenadeBadge = document.getElementById('hud-grenade-badge')!;
  private elHudRivalBadge = document.getElementById('hud-rival-badge')!;
  private elHudRivalText = document.getElementById('hud-rival-text')!;
  private btnHudClearRival = document.getElementById('btn-hud-clear-rival') as HTMLButtonElement;
  private elHudRoomLadder = document.getElementById('hud-room-ladder')!;
  private btnRaceProgress = document.getElementById('btn-race-progress') as HTMLButtonElement;
  private elRacePercent = document.getElementById('race-progress-pct')!;
  private elRaceNeed = document.getElementById('race-progress-need')!;
  private elStageFadeCurtain = document.getElementById('stage-fade-curtain')!;
  private elRaceCountdown = document.getElementById('race-countdown')!;
  private elRaceCountdownNum = document.getElementById('race-countdown-num')!;
  private elRaceCountdownSub = document.getElementById('race-countdown-sub')!;
  private elPb = document.getElementById('hud-pb')!;
  private elTimer = document.getElementById('hud-timer')!;
  private elNextMedal = document.getElementById('hud-next-medal')!;
  private elNextMedalIcon = document.getElementById('hud-next-medal-icon')!;
  private elNextMedalTime = document.getElementById('hud-next-medal-time')!;
  private elProgressTrack = document.getElementById('hud-progress-track')!;
  private elHudMpTrackBar = document.getElementById('hud-mp-track-bar')!;
  private elCornerKeys = document.getElementById('hud-top-right')!;
  private elStageIntro = document.getElementById('stage-intro')!;
  private elStageIntroKicker = document.getElementById('stage-intro-kicker')!;
  private elStageIntroTitle = document.getElementById('stage-intro-title')!;
  private elStageIntroHint = document.getElementById('stage-intro-hint')!;
  private elFlowBar = document.getElementById('hud-bottom-speed')!;
  private ropePrompt = '';
  private elSpeed = document.getElementById('hud-speed')!;
  private elSpeedFill = document.getElementById('hud-speed-fill') as HTMLElement;
  private elState = document.getElementById('hud-state')!;
  private elSplit = document.getElementById('hud-split')!;
  private elSplitCp = document.getElementById('hud-split-cp')!;
  private elSplitTime = document.getElementById('hud-split-time')!;
  private elSplitDelta = document.getElementById('hud-split-delta')!;
  private elToast = document.getElementById('hud-toast')!;
  private elDropOverlay = document.getElementById('global-drop-overlay')!;

  // Subtle corner key links
  private btnRooms = document.getElementById('btn-rooms') as HTMLButtonElement;
  private elBtnRoomsLabel = document.getElementById('btn-rooms-label')!;
  private btnLeaderboard = document.getElementById('btn-leaderboard') as HTMLButtonElement;
  private btnCourses = document.getElementById('btn-courses') as HTMLButtonElement;
  private btnReset = document.getElementById('btn-reset') as HTMLButtonElement;
  private btnPause = document.getElementById('btn-pause') as HTMLButtonElement;

  // Left-Curtain Pause Menu elements
  private elPauseModal = document.getElementById('pause-modal')!;
  private elPauseCourseName = document.getElementById('pause-course-name')!;
  private btnPauseResume = document.getElementById('btn-pause-resume') as HTMLButtonElement;
  private btnPauseRestart = document.getElementById('btn-pause-restart') as HTMLButtonElement;
  private btnPauseCourses = document.getElementById('btn-pause-courses') as HTMLButtonElement;
  private btnPauseLeaderboard = document.getElementById('btn-pause-leaderboard') as HTMLButtonElement;
  private btnPauseRooms = document.getElementById('btn-pause-rooms') as HTMLButtonElement;
  private btnPauseKeybinds = document.getElementById('btn-pause-keybinds') as HTMLButtonElement;
  private btnPauseTuning = document.getElementById('btn-pause-tuning') as HTMLButtonElement | null;
  private btnPauseTitle = document.getElementById('btn-pause-title') as HTMLButtonElement;
  private btnPauseGhost = document.getElementById('btn-pause-ghost') as HTMLButtonElement;
  private btnPauseMute = document.getElementById('btn-pause-mute') as HTMLButtonElement;
  private btnPauseMusic = document.getElementById('btn-pause-music') as HTMLButtonElement;
  private btnPauseBgmTrack = document.getElementById('btn-pause-bgm-track') as HTMLButtonElement;
  private btnPauseBgmVol = document.getElementById('btn-pause-bgm-vol') as HTMLButtonElement;
  // Portrait orientation guard & Mobile Pause Toggle elements
  private elRotateOverlay = document.getElementById('rotate-overlay');
  private btnRotateDismiss = document.getElementById('btn-rotate-dismiss') as HTMLButtonElement | null;
  private btnPauseTouchMode = document.getElementById('btn-pause-touch-mode') as HTMLButtonElement | null;
  private btnPauseTouchOpacity = document.getElementById('btn-pause-touch-opacity') as HTMLButtonElement | null;
  private btnPauseFullscreen = document.getElementById('btn-pause-fullscreen') as HTMLButtonElement | null;
  private icoPauseTouchMode = document.getElementById('ico-pause-touch-mode');
  private icoPauseTouchOpacity = document.getElementById('ico-pause-touch-opacity');
  private icoPauseFullscreen = document.getElementById('ico-pause-fullscreen');
  private valPauseTouchMode = document.getElementById('val-pause-touch-mode');
  private valPauseTouchOpacity = document.getElementById('val-pause-touch-opacity');
  private valPauseFullscreen = document.getElementById('val-pause-fullscreen');

  private btnPauseRopeMode = document.getElementById('btn-pause-rope-mode') as HTMLButtonElement | null;
  private btnPauseLang = document.getElementById('btn-pause-lang') as HTMLButtonElement;
  private btnPauseDebug = document.getElementById('btn-pause-debug') as HTMLButtonElement;
  private icoPauseRopeMode = document.getElementById('ico-pause-rope-mode');
  private icoPauseGhost = document.getElementById('ico-pause-ghost')!;
  private icoPauseMute = document.getElementById('ico-pause-mute')!;
  private icoPauseMusic = document.getElementById('ico-pause-music')!;
  private icoPauseBgmTrack = document.getElementById('ico-pause-bgm-track')!;
  private icoPauseBgmVol = document.getElementById('ico-pause-bgm-vol')!;
  private icoPauseLang = document.getElementById('ico-pause-lang')!;
  private icoPauseDebug = document.getElementById('ico-pause-debug')!;
  private valPauseRopeMode = document.getElementById('val-pause-rope-mode');
  private valPauseGhost = document.getElementById('val-pause-ghost')!;
  private valPauseMute = document.getElementById('val-pause-mute')!;
  private valPauseMusic = document.getElementById('val-pause-music')!;
  private valPauseBgmTrack = document.getElementById('val-pause-bgm-track')!;
  private valPauseBgmVol = document.getElementById('val-pause-bgm-vol')!;
  private valPauseLang = document.getElementById('val-pause-lang')!;
  private valPauseDebug = document.getElementById('val-pause-debug')!;
  private elPauseBgmMeta = document.getElementById('pause-bgm-meta')!;

  private toastTimer: number | null = null;
  private splitHideTimer: number | null = null;
  private stageIntroTimer: number | null = null;

  constructor() {
    this.appRoot.classList.toggle('mode-touch', this.isTouchDevice);

    this.touchControls = new TouchControls({
      onFirstTouch: () => this.sound.unlock(),
      onThrowGrenade: () => {
        if (!this.isGameplayBlocked()) this.throwGrenade();
      },
      onReset: () => this.triggerQuickReset(),
      onCheckpoint: () => {
        if (!this.isGameplayBlocked()) this.respawnAtCheckpoint(t('toastCheckpointBack'));
      },
    });

    this.titleMenuButtons = [
      this.btnTitlePlay,
      this.btnTitleCourses,
      this.btnTitleRooms,
      this.btnTitleLeaderboard,
      this.btnTitleSandbox,
    ];
    this.pauseMenuButtons = [
      this.btnPauseResume,
      this.btnPauseRestart,
      this.btnPauseCourses,
      this.btnPauseLeaderboard,
      this.btnPauseRooms,
      this.btnPauseKeybinds,
      ...(import.meta.env.DEV && this.btnPauseTuning ? [this.btnPauseTuning] : []),
      this.btnPauseTitle,
    ];

    const savedId =
      typeof localStorage !== 'undefined'
        ? localStorage.getItem(ACTIVE_COURSE_STORAGE_KEY)
        : null;
    const linked = getLinkedCourse(window.location.search);
    this.pendingStageLink = !!linked;
    const initialMeta = linked || (savedId && getCourseMetaById(savedId)) || COURSE_CATALOG[0];
    this.activeSource = { kind: 'official', meta: initialMeta };

    this.roomClient = online.rooms({
      onConnectionChanged: (connected) => {
        this.roomModal?.setConnectionState(connected);
        this.syncRoomHud();
      },
      onEntryPending: (pending) => this.roomModal.setEntryPending(pending),
      onReadyPendingChange: () => {
        this.roomModal.syncRoomState();
        this.renderRoomLadder();
      },
      onRoomList: (rooms) => this.roomModal.setPublicRooms(rooms),
      onRoomState: (room, entering) => this.handleRoomStateUpdate(room, entering),
      onLeftRoom: () => this.handleLeftRoom(),
      onCountdown: (raceStartLocalMs, courseId, allowGrenades, room) =>
        this.handleRoomCountdown(raceStartLocalMs, courseId, allowGrenades, room),
      onRaceGo: (room) => this.handleRoomRaceGo(room),
      onRemoteGrenadeThrow: (ev) => {
        if (!this.isGrenadeAllowed() || this.stageTransitioning) return;
        const activeRoom = this.roomClient.room;
        if (activeRoom && this.course && this.course.id !== activeRoom.courseId) return;
        const g = new Grenade({ x: ev.x, y: ev.y }, { x: ev.vx, y: ev.vy }, ev.fuseSec, {
          id: ev.id,
          isRemote: true,
        });
        // Time-compensated fast-forward spawn so flying grenades align in space & fuse across RTT
        if (typeof ev.fireServerMs === 'number' && this.course) {
          const serverNowMs = Date.now() + this.roomClient.serverOffsetMs;
          const elapsedSec = Math.max(0, Math.min(0.45, (serverNowMs - ev.fireServerMs) / 1000));
          const stepDt = 1 / PHYSICS_HZ;
          let rem = elapsedSec;
          while (rem > 0.0005 && g.alive) {
            const dtStep = Math.min(stepDt, rem);
            g.step(dtStep, this.course.terrain, this.config);
            rem -= dtStep;
          }
        }
        if (g.alive) {
          this.grenades.push(g);
        }
      },
      onTerrainCrater: (ev) => {
        if (this.stageTransitioning) return;
        const activeRoom = this.roomClient.room;
        if (activeRoom && this.course && this.course.id !== activeRoom.courseId) return;
        this.applySharedCrater(ev, true);
      },
      onRoomNudge: (ev) => this.handleRoomNudge(ev),
      onPlayerFinished: (ev) => {
        this.sound.playChime(true, ev.place === 1);
        this.showToast(
          t('toastRoomPlayerFinished', {
            place: ev.place,
            nick: ev.nickname,
            time: formatRaceTime(ev.timeSec),
          }),
          2400
        );
        this.renderRoomLadder();
      },
      onPlayerLeft: (nickname) => {
        this.showToast(t('toastRoomPlayerLeft', { nick: nickname }), 1600);
        this.renderRoomLadder();
      },
      onError: (msg, code) => {
        if (code === 'room_full') msg = t('roomFull');
        if (code === 'room_not_found') msg = t('roomNotFound');
        if (code === 'room_connect_failed') msg = t('toastRoomConnectFail');
        if (code === 'room_ready_timeout') msg = t('roomReadyTimeout');
        this.roomModal.showError(msg);
      },
    });

    // Physics Tuning Panel is strictly DEV-only (completely tree-shaken out of production `vite build`!)
    if (import.meta.env.DEV) {
      void import('./ui/TuningPanel').then(({ TuningPanel }) => {
        this.tuningPanel = new TuningPanel(this.config, (msg) => this.showToast(msg));
      });
    } else {
      document.getElementById('tuning-panel')?.remove();
      this.btnPauseTuning?.remove();
    }

    this.keybindModal = new KeybindModal(this.keyBindings, {
      onCaptureStateChange: (capturing) => {
        if (this.input) this.input.capturePaused = capturing;
      },
      onNotify: (msg, ms) => this.showToast(msg, ms),
    });
    this.keyBindings.onChange(() => {
      this.syncKeycapHints();
      this.syncPauseToggles();
      this.renderRoomLadder();
      this.touchControls?.syncContext(
        this.worm?.rope.state === 'attached',
        this.course ? this.isGrenadeAllowed() : false,
        true,
        this.keyBindings.getRopeControlMode()
      );
    });
    this.finishModal = new FinishModal(
      this.keyBindings,
      () => {
        this.sound.playUiClick();
        this.resetCourse();
      },
      () => {
        this.sound.playUiClick();
        this.goToNextCourse();
      },
      () => {
        this.sound.playUiClick();
        this.courseModal.open(this.course.id, this.customBlueprints);
      },
      (focusNickname) => {
        this.sound.playUiClick();
        this.leaderboardModal.open(this.course.id, Boolean(focusNickname));
      },
      () => {
        this.sound.playUiClick();
        if (!this.tryStartMultiplayerRace()) {
          this.finishModal.hide();
          this.roomModal.open(this.course.id);
        }
      },
      () => {
        this.sound.playUiClick();
        this.roomModal.open(this.course.id);
      },
      () => {
        if (this.roomClient.inRoom && this.roomClient.isHost) {
          this.showToast(
            this.isTouchDevice ? t('touchRoomExploreHost') : t('toastExploreHostHint', {
              r: this.keyBindings.getPrimaryLabel('reset'),
              p: this.keyBindings.getPrimaryLabel('toggleRooms'),
            }),
            2800
          );
        }
      }
    );
    this.courseModal = new CourseModal(
      this.storage,
      (meta) => {
        this.sound.playUiClick();
        this.exitTitleScreen(true);
        this.loadOfficialCourse(meta);
      },
      (bp) => {
        this.sound.playUiClick();
        this.exitTitleScreen(true);
        this.loadCustomBlueprint(bp);
      },
      (file) => void this.handlePngFile(file)
    );
    this.leaderboardModal = new LeaderboardModal(this.profile, this.leaderboardClient, {
      onChallengeRival: (courseId, challenge) => this.startRivalChallenge(courseId, challenge),
      onClearRival: () => this.clearRivalChallenge(true),
      onProfileUpdated: (nick, hex) => {
        this.syncProfileUi();
        this.roomClient.updateProfile(nick, hex);
        this.roomModal.syncRoomState();
      },
      onNotify: (msg, ms) => this.showToast(msg, ms),
    });
    this.roomModal = new RoomModal(this.profile, this.roomClient, this.courseModal, {
      onRequestStart: () => this.tryStartMultiplayerRace(),
      onEnterTrackView: () => {
        this.exitTitleScreen(true);
        this.closePause();
        const room = this.roomClient.room;
        if (room && this.course.id !== room.courseId) {
          const meta = getCourseMetaById(room.courseId);
          if (meta) this.loadOfficialCourse(meta);
        }
        this.syncRoomHud();
      },
      onOpenProfileEditor: () => {
        this.profileSetupModal.open(false);
      },
      onNotify: (msg, ms) => this.showToast(msg, ms),
    });
    this.profileSetupModal = new ProfileSetupModal(this.profile, {
      onSaved: (nick, hex) => {
        this.syncProfileUi();
        this.roomClient.updateProfile(nick, hex);
        this.roomModal.syncRoomState();
        void this.leaderboardClient.syncProfile(this.profile.playerId, nick, hex);
        if (this.pendingInviteCode) {
          const code = this.pendingInviteCode;
          this.pendingInviteCode = null;
          this.roomModal.open(this.course.id, code);
        } else if (this.pendingStageLink) {
          this.pendingStageLink = false;
          this.exitTitleScreen(false);
        } else {
          const colorPreset = getHeadbandColorPreset(hex);
          this.showToast(
            t('toastProfileSaved', { nick, color: tHeadbandColor(hex, colorPreset.name) }),
            1900
          );
        }
      },
      onSoundClick: () => {
        this.sound.unlock();
        this.sound.playUiClick();
      },
      onSoundChime: () => {
        this.sound.unlock();
        this.sound.playChime(false, true);
      },
    });
    this.pngImportModal = new PngImportModal((bp) => {
      const idx = this.customBlueprints.findIndex((b) => b.id === bp.id);
      if (idx >= 0) this.customBlueprints[idx] = bp;
      else this.customBlueprints.push(bp);
      this.exitTitleScreen(true);
      this.loadCustomBlueprint(bp);
    });

    this.input = new KeyboardInput(
      {
      onDialogKeyDown: (event) => this.handleDialogKeyDown(event),
      onMenuNav: (dir) => {
        if (this.bootLoading) return true;
        if (
          this.inTitleScreen &&
          !this.courseModal.visible &&
          !this.leaderboardModal.visible &&
          !this.roomModal.visible &&
          !this.keybindModal.visible &&
          !this.pngImportModal.visible
        ) {
          this.sound.unlock();
          this.sound.playUiClick();
          this.setTitleMenuIndex(
            (this.titleMenuIndex + dir + this.titleMenuButtons.length) %
              this.titleMenuButtons.length
          );
          this.titleMenuButtons[this.titleMenuIndex].focus({ preventScroll: true });
          return true;
        }
        if (this.pauseOpen) {
          this.sound.playUiClick();
          this.setPauseMenuIndex(
            (this.pauseMenuIndex + dir + this.pauseMenuButtons.length) %
              this.pauseMenuButtons.length
          );
          return true;
        }
        return false;
      },
      onStartPress: () => {
        if (this.bootLoading) return true;
        if (
          this.inTitleScreen &&
          !this.courseModal.visible &&
          !this.leaderboardModal.visible &&
          !this.roomModal.visible &&
          !this.keybindModal.visible &&
          !this.pngImportModal.visible
        ) {
          this.sound.unlock();
          this.sound.playUiClick();
          this.activateTitleMenuItem(this.titleMenuIndex);
          return true;
        }
        if (this.pauseOpen) {
          this.sound.playUiClick();
          this.pauseMenuButtons[this.pauseMenuIndex]?.click();
          return true;
        }
        if (this.finishModal.visible) {
          this.sound.playUiClick();
          this.finishModal.triggerConfirm();
          return true;
        }
        return false;
      },
      onEscape: () => {
        if (this.bootLoading) return;
        this.handleEscape();
      },
      onThrowGrenade: () => {
        if (!this.isGameplayBlocked()) this.throwGrenade();
      },
      onReset: () => this.triggerQuickReset(),
      onCheckpoint: () => {
        if (!this.isGameplayBlocked()) this.respawnAtCheckpoint(t('toastCheckpointBack'));
      },
      onToggleMute: () => {
        if (!this.bootLoading) this.toggleMute();
      },
      onToggleMusic: () => {
        if (!this.bootLoading) this.toggleMusic();
      },
      onCycleBgm: () => {
        if (!this.bootLoading) this.cycleBgmTrack();
      },
      onTogglePanel: () => {
        if (this.bootLoading || !import.meta.env.DEV || !this.tuningPanel) return;
        if (
          !this.inTitleScreen &&
          !this.courseModal.visible &&
          !this.leaderboardModal.visible &&
          !this.roomModal.visible &&
          !this.keybindModal.visible &&
          !this.pngImportModal.visible
        ) {
          this.closePause();
          this.tuningPanel.toggle();
        }
      },
      onToggleDebug: () => {
        if (!this.bootLoading) this.toggleDebug();
      },
      onToggleGhost: () => {
        if (!this.bootLoading) this.toggleGhost();
      },
      onToggleCourses: () => {
        if (this.bootLoading || this.pngImportModal.visible || this.keybindModal.visible) return;
        this.finishModal.hide();
        this.leaderboardModal.hide();
        this.roomModal.hide();
        this.closePause();
        this.courseModal.toggle(this.course.id, this.customBlueprints);
      },
      onToggleLeaderboard: () => {
        if (this.bootLoading || this.pngImportModal.visible || this.keybindModal.visible) return;
        this.sound.unlock();
        this.sound.playUiClick();
        this.finishModal.hide();
        this.courseModal.hide();
        this.roomModal.hide();
        this.closePause();
        this.leaderboardModal.toggle(this.course.id);
      },
      onToggleRooms: () => {
        if (this.bootLoading || this.pngImportModal.visible || this.keybindModal.visible) return;
        this.sound.unlock();
        this.sound.playUiClick();
        this.finishModal.hide();
        this.courseModal.hide();
        this.leaderboardModal.hide();
        this.closePause();
        this.roomModal.toggle(this.course.id);
      },
    },
    this.keyBindings
    );

    this.initStaticIcons();
    document.getElementById('race-progress-icon')!.innerHTML = renderUiIcon('users', 15);
    this.bindUi();
    if (this.isTouchDevice) followTextInputs();
    this.bindGlobalPngDrop();
    this.syncProfileUi();
    this.syncMobileOrientation();
    this.applyLocale();
    onLocaleChange(() => this.applyLocale());

    void this.runBootSequence();
  }

  private isPortraitBlocked(): boolean {
    return false;
  }

  private syncMobileOrientation(): void {
    const wasCompact = this.compactLayout;
    this.compactLayout = this.isTouchDevice || window.innerWidth <= 960 || window.innerHeight <= 680;
    const isPortrait = this.compactLayout && window.innerHeight > window.innerWidth;
    this.appRoot.classList.toggle('mode-compact', this.compactLayout);
    this.appRoot.classList.toggle('mode-portrait', isPortrait);
    if (wasCompact !== this.compactLayout && this.roomClient.inRoom) this.syncRoomHud();
    if (this.isTouchDevice) {
      const style = getComputedStyle(this.appRoot);
      this.safeInsets.top = parseFloat(style.getPropertyValue('--safe-top')) || 0;
      this.safeInsets.right = parseFloat(style.getPropertyValue('--safe-right')) || 0;
      this.safeInsets.bottom = parseFloat(style.getPropertyValue('--safe-bottom')) || 0;
      this.safeInsets.left = parseFloat(style.getPropertyValue('--safe-left')) || 0;
    }
    // Keep the same speed readout across rotations. The lower half of a
    // vertical course must remain clear even when the camera hits a map edge.
    if (isPortrait && this.elFlowBar.parentElement !== this.elTimer.parentElement) {
      this.elNextMedal.after(this.elFlowBar);
    } else if (!isPortrait && this.elFlowBar.parentElement !== this.elReadouts) {
      this.elReadouts.append(this.elFlowBar);
    }
    this.elRotateOverlay?.classList.add('hidden');
  }

  private triggerQuickReset(): void {
    if (
      this.bootLoading ||
      this.inTitleScreen ||
      this.courseModal.visible ||
      this.leaderboardModal.visible ||
      this.roomModal.visible ||
      this.keybindModal.visible ||
      this.pngImportModal.visible
    ) {
      return;
    }
    if (this.rematch.open) return;
    if (this.finishModal.visible) {
      this.finishModal.triggerRetry();
      return;
    }
    if (this.roomClient.inRoom) {
      this.closePause();
      if (this.roomClient.isHost && (this.finished || this.roomClient.room?.phase !== 'racing')) {
        this.tryStartMultiplayerRace();
        return;
      }
      this.worm.respawn(this.course.spawn, this.course.spawnFacing);
      this.splashRespawnDelay = 0;
      this.showToast(t('toastRoomRespawn'), 1500);
      return;
    }
    this.closePause();
    this.resetCourse();
  }

  private nextFrame(): Promise<void> {
    return new Promise((resolve) => window.requestAnimationFrame(() => resolve()));
  }

  private sleep(ms: number): Promise<void> {
    return new Promise((resolve) => window.setTimeout(resolve, ms));
  }

  private setBootProgress(pct: number, statusText: string): void {
    const clamped = Math.max(0, Math.min(100, Math.round(pct)));
    if (this.elBootFill) this.elBootFill.style.width = `${clamped}%`;
    if (this.elBootHook) this.elBootHook.style.left = `${clamped}%`;
    if (this.elBootPct) this.elBootPct.textContent = `${clamped}%`;
    if (this.elBootStatus) this.elBootStatus.textContent = statusText;
  }

  /**
   * Real multi-stage async startup pipeline:
   * 1) Displays the animated MOCHI ROPE Logo & localized pro tip immediately on frame 0
   * 2) Builds the active PixelTerrain & starts the 120Hz live canvas loop
   * 3) Warms available stage thumbnails across animation frames
   * 4) Smoothly dissolves into the live animated Title Screen (or previews the ?room=XXXX invitation)
   */
  private async runBootSequence(): Promise<void> {
    const bootStartedAt = performance.now();
    const tips = ['loadTip1', 'loadTip2', 'loadTip3', 'loadTip4'] as const;
    const pickedTip = tips[Math.floor(Math.random() * tips.length)];
    if (this.elBootTip) {
      this.elBootTip.dataset.i18n = pickedTip;
      this.elBootTip.textContent = t(pickedTip);
    }

    this.setBootProgress(12, t('loadStageInit'));
    await this.nextFrame();
    await this.nextFrame();

    // Stage 1: Build active biome terrain, physics & start 120Hz render loop behind splash
    this.setBootProgress(30, t('loadStageTerrain'));
    await this.nextFrame();
    this.loadActiveSource(true);
    this.applyLocale();

    const loop = new FixedLoop(
      PHYSICS_HZ,
      (dt) => this.step(dt),
      (_alpha, frameDt) => this.render(frameDt)
    );
    loop.start();

    // Warm only the initial gallery. Production includes sampled masks for all
    // tiers, so subsequent tabs can render without building full-size terrains.
    const tier = getCourseMetaById(this.course.id)?.difficulty;
    const initialStages = !this.pendingStageLink && canPrebakeThumbnails()
      ? COURSE_CATALOG.filter(m => m.difficulty === tier || !m.order)
      : [];
    const totalStages = initialStages.length;
    const PREBAKE_BATCH = 5;
    for (let i = 0; i < totalStages; i += PREBAKE_BATCH) {
      const end = Math.min(totalStages, i + PREBAKE_BATCH);
      const pct = 34 + Math.round((end / totalStages) * 52);
      this.setBootProgress(pct, t('loadStagePreviews', { done: end, total: totalStages }));
      await this.nextFrame();
      for (let k = i; k < end; k++) {
        this.courseModal.prebakeThumbnail(initialStages[k]);
      }
    }

    // Stage 3: Finalize audio/HUD sync & optional ?room=XXXX deep-link
    this.setBootProgress(94, t('loadStageAudio'));
    await this.nextFrame();
    const validInvite = online.readRoomInvite(window.location.search);
    if (validInvite && this.profile.hasCompletedOnboarding) {
      this.roomModal.open(this.course.id, validInvite);
    } else if (validInvite) {
      this.pendingInviteCode = validInvite;
    }

    // Ensure graceful minimum splash presentation (~1.1s total) so the brand logo breathes smoothly
    const reducedMotion =
      typeof window !== 'undefined' &&
      window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
    const minDurationMs = reducedMotion ? 220 : 1080;
    const elapsed = performance.now() - bootStartedAt;
    if (elapsed < minDurationMs) {
      await this.sleep(minDurationMs - elapsed);
    }

    this.setBootProgress(100, t('loadStageReady'));
    await this.sleep(reducedMotion ? 80 : 280);

    this.bootLoading = false;
    if (this.elBootLoader) {
      this.elBootLoader.classList.add('is-done');
      window.setTimeout(() => {
        this.elBootLoader?.classList.add('hidden');
      }, 520);
    }

    // First-open cute Mochi welcome & nickname/color customization studio!
    if (!this.profile.hasCompletedOnboarding) {
      window.setTimeout(() => {
        if (!this.profile.hasCompletedOnboarding) {
          this.profileSetupModal.open(true);
        }
      }, 240);
    } else if (this.pendingStageLink) {
      this.pendingStageLink = false;
      this.exitTitleScreen(false);
    }
  }

  private initStaticIcons(): void {
    if (this.icoTitleLang) this.icoTitleLang.innerHTML = renderUiIcon('globe', 16);
    document.getElementById('ico-title-settings')!.innerHTML = renderUiIcon('sliders', 16);
    document.getElementById('ico-title-start')!.innerHTML = renderUiIcon('arrowRight', 24);
    document.getElementById('ico-title-courses')!.innerHTML = renderUiIcon('map', 21);
    document.getElementById('ico-title-rooms')!.innerHTML = renderUiIcon('users', 21);
    document.getElementById('ico-title-board')!.innerHTML = renderUiIcon('trophy', 17);
    document.getElementById('ico-title-sandbox')!.innerHTML = renderUiIcon('gamepad', 17);
    if (this.icoPauseRopeMode) this.icoPauseRopeMode.innerHTML = renderUiIcon('spark', 15);
    this.icoPauseGhost.innerHTML = renderUiIcon('ghost', 15);
    this.icoPauseMusic.innerHTML = renderUiIcon('music', 15);
    this.icoPauseBgmTrack.innerHTML = renderUiIcon('disc', 15);
    this.icoPauseBgmVol.innerHTML = renderUiIcon('volume', 15);
    this.icoPauseLang.innerHTML = renderUiIcon('globe', 15);
    if (this.icoPauseTouchMode) this.icoPauseTouchMode.innerHTML = renderUiIcon('gamepad', 15);
    if (this.icoPauseTouchOpacity) this.icoPauseTouchOpacity.innerHTML = renderUiIcon('eye', 15);
    if (this.icoPauseFullscreen) this.icoPauseFullscreen.innerHTML = renderUiIcon('expand', 15);
    this.icoPauseDebug.innerHTML = renderUiIcon('debug', 15);
  }

  private applyLocale(): void {
    applyStaticI18n();
    const cur = getLocale();
    this.elTitleLangBar.value = cur;
    for (const [button, service] of [
      [this.btnTitleRooms, this.roomClient], [this.btnTitleLeaderboard, this.leaderboardClient],
    ] as const) {
      const reason = service.unavailableReason?.();
      const label = button.querySelector<HTMLElement>('[data-i18n]')!;
      if (reason) {
        button.title = reason;
        label.dataset.serviceStatus = t('titleNotConnected');
      } else {
        button.removeAttribute('title');
        delete label.dataset.serviceStatus;
      }
    }
    document.getElementById('home-language')!.textContent = getLocaleMeta(cur).nativeName;
    const name = t('brandLogo');
    const split = name.includes(' ') ? name.indexOf(' ') + 1 : 2;
    document.getElementById('title-first')!.textContent = name.slice(0, split);
    document.getElementById('title-last')!.textContent = name.slice(split);
    this.valPauseLang.textContent = getLocaleMeta(cur).nativeName;
    this.syncKeycapHints();
    if (this.course) {
      this.syncCourseHudMeta();
      this.syncRivalHud();
    }
    this.syncRoomHud();
    this.wasFinishLocked = this.getFinishLockStatus().locked;
    this.syncPauseToggles();
    this.touchControls?.syncContext(
      this.worm?.rope.state === 'attached',
      this.course ? this.isGrenadeAllowed() : false,
      true,
      this.keyBindings.getRopeControlMode()
    );
    this.updateTitleStats();
    this.lastPaceTier = null;
  }

  private getLocalizedCourseTitle(): string {
    if (this.activeSource.kind === 'official') {
      const m = this.activeSource.meta;
      return tCourseDisplayTitle(m.id, m.code, this.course.name);
    }
    return this.course.name;
  }

  private syncKeycapHints(): void {
    const kb = this.keyBindings;
    const setCap = (id: string, text: string) => {
      const el = document.getElementById(id);
      if (el) el.textContent = text;
    };

    const gKey = kb.getPrimaryLabel('throwGrenade');
    this.ropePrompt = this.isTouchDevice
      ? t(kb.getRopeControlMode() === 'hold' ? 'touchBtnHoldRope' : 'touchBtnRope')
      : kb.getRopeControlMode() === 'hold'
        ? t('hintHoldKey', { key: kb.getPrimaryLabel('fireRope') })
        : kb.getPrimaryLabel('fireRope');
    this.elGrenadeBadge.innerHTML = `${renderUiIcon('grenade', 13)} <span>${gKey}</span>`;
    this.elGrenadeBadge.title = t('hudGrenadeTooltip', { key: gKey });

    setCap('cap-hud-rooms', kb.getPrimaryLabel('toggleRooms'));
    setCap('cap-hud-lb', kb.getPrimaryLabel('toggleLeaderboard'));
    setCap('cap-hud-courses', kb.getPrimaryLabel('toggleCourses'));
    setCap('cap-hud-reset', kb.getPrimaryLabel('reset'));

    setCap('cap-pause-reset', kb.getPrimaryLabel('reset'));
    setCap('cap-pause-courses', kb.getPrimaryLabel('toggleCourses'));
    setCap('cap-pause-lb', kb.getPrimaryLabel('toggleLeaderboard'));
    setCap('cap-pause-rooms', kb.getPrimaryLabel('toggleRooms'));
    setCap('cap-pause-ghost', kb.getPrimaryLabel('toggleGhost'));
    setCap('cap-pause-mute', kb.getPrimaryLabel('toggleMute'));
    setCap('cap-pause-music', kb.getPrimaryLabel('toggleMusic'));
    setCap('cap-pause-bgm', kb.getPrimaryLabel('cycleBgm'));

    const legend = document.getElementById('pause-controls-legend');
    if (legend) {
      const mv = `${kb.getPrimaryLabel('moveLeft')}${kb.getPrimaryLabel('moveRight')}`;
      const aim = `${kb.getPrimaryLabel('aimUp')}${kb.getPrimaryLabel('aimDown')}`;
      const rope = kb.getPrimaryLabel('fireRope');
      const jump = kb.getPrimaryLabel('forwardJump');
      const bgm = kb.getPrimaryLabel('cycleBgm');
      const ropeLegend =
        kb.getRopeControlMode() === 'hold' ? t('legendRopeHold') : t('legendRope');
      legend.innerHTML = `
        <div><em class="key-glyph">${mv}</em> ${t('legendMove')} · <em class="key-glyph">${aim}</em> ${t('legendAim')}</div>
        <div><em class="key-glyph">${rope}</em> ${ropeLegend} · <em class="key-glyph">${jump}</em> ${t('legendJump')}</div>
        <div><em class="key-glyph">${gKey}</em> ${t('legendGrenade')} · <em class="key-glyph">${bgm}</em> ${t('legendBgm')} · <em class="key-glyph">${t('legendZoom')}</em> ${t('legendZoomAction')}</div>
      `;
    }
  }

  private setTitleMenuIndex(idx: number): void {
    this.titleMenuIndex = idx;
    this.titleMenuButtons.forEach((btn, i) => {
      btn.classList.toggle('selected', i === idx);
    });
  }

  private activateTitleMenuItem(idx: number): void {
    if (idx === 0) {
      this.exitTitleScreen(false);
    } else if (idx === 1) {
      this.courseModal.open(this.course.id, this.customBlueprints);
    } else if (idx === 2) {
      this.roomModal.open(this.course.id);
    } else if (idx === 3) {
      this.leaderboardModal.open(this.course.id, false);
    } else if (idx === 4) {
      const sandbox = COURSE_CATALOG.find((c) => c.order === 0);
      this.exitTitleScreen(true);
      if (sandbox) this.loadOfficialCourse(sandbox);
    }
  }

  private getFinishLockStatus(): {
    locked: boolean;
    missingStars: number;
    missingCps: number;
    starsGot: number;
    totalStars: number;
    cpsGot: number;
    totalCps: number;
    badgeText: string | null;
  } {
    const room = this.roomClient.room;
    const starsGot = this.interactive ? this.interactive.collectedStarsCount : 0;
    const totalStars = this.interactive ? this.interactive.totalStarsCount : 0;
    const cpsGot = this.visitedCheckpointIds.size;
    const totalCps = this.course ? this.course.checkpoints.length : 0;

    if (!room) {
      return {
        locked: false,
        missingStars: 0,
        missingCps: 0,
        starsGot,
        totalStars,
        cpsGot,
        totalCps,
        badgeText: null,
      };
    }

    const missingStars =
      room.requireAllStars && totalStars > 0 ? Math.max(0, totalStars - starsGot) : 0;
    const missingCps =
      room.requireAllCheckpoints && totalCps > 0 ? Math.max(0, totalCps - cpsGot) : 0;
    const locked = missingStars > 0 || missingCps > 0;

    let badgeText: string | null = null;
    if (locked) {
      const parts: string[] = [];
      if (missingStars > 0) parts.push(`★ ${starsGot}/${totalStars}`);
      if (missingCps > 0) parts.push(`CP ${cpsGot}/${totalCps}`);
      badgeText = parts.join(' · ');
    }

    return { locked, missingStars, missingCps, starsGot, totalStars, cpsGot, totalCps, badgeText };
  }

  private checkFinishJustUnlocked(pos: { x: number; y: number }): void {
    const nowLocked = this.getFinishLockStatus().locked;
    if (this.wasFinishLocked && !nowLocked) {
      this.sound.playChime(false, true);
      this.interactive.spawnPopup(pos.x, pos.y - 44, t('popFinishUnlocked'), '#46f092', 1.15);
      this.showToast(t('popFinishUnlocked'), 1500);
    }
    this.wasFinishLocked = nowLocked;
  }

  private isGrenadeAllowed(): boolean {
    if (this.roomClient.inRoom && this.roomClient.room) {
      return this.roomClient.room.allowGrenades;
    }
    return this.course.allowGrenades;
  }

  private syncRoomHud(): void {
    const room = this.roomClient.room;
    if (!room) {
      this.appRoot.classList.remove('mode-multiplayer');
      this.btnRooms.classList.remove('room-connected');
      this.btnRooms.removeAttribute('aria-label');
      this.elBtnRoomsLabel.textContent = t('hudRoom');
      this.elHudRoomLadder.classList.add('hidden');
      this.elHudRoomLadder.innerHTML = '';
      this.btnRaceProgress.hidden = true;
      this.raceLadderOpen = false;
      this.lastLadderHtml = '';
      this.elHudMpTrackBar.classList.add('hidden');
      this.elHudMpTrackBar.innerHTML = '';
      this.lastMpTrackHtml = '';
      this.lastRoomAllowGrenades = null;
      this.lastRoomRequireStars = null;
      this.lastRoomRequireCp = null;
      this.syncRivalHud();
      if (this.course) {
        this.elGrenadeBadge.classList.toggle('hidden', !this.course.allowGrenades);
      }
      return;
    }

    this.appRoot.classList.add('mode-multiplayer');
    this.btnRooms.classList.add('room-connected');
    const roomLabel = `${t('hudRoomCode', { code: room.code })} · ${room.players.length}/${room.maxPlayers}`;
    this.elBtnRoomsLabel.textContent = this.compactLayout ? room.code : roomLabel;
    this.btnRooms.setAttribute('aria-label', roomLabel);
    this.elHudRivalBadge.classList.add('hidden');
    // Rule badge lives cleanly inside the multiplayer telemetry deck (no duplicate tag clutter!)
    this.elGrenadeBadge.classList.add('hidden');
    this.renderRoomLadder();
  }

  private renderRoomLadder(): void {
    const room = this.roomClient.room;
    if (!room || this.inTitleScreen) {
      this.btnRaceProgress.hidden = true;
      this.elHudRoomLadder.classList.add('hidden');
      this.elHudMpTrackBar.classList.add('hidden');
      return;
    }

    const sorted = [...room.players].sort((a, b) => {
      if (a.finished && b.finished) return (a.place ?? 99) - (b.place ?? 99);
      if (a.finished !== b.finished) return a.finished ? -1 : 1;
      if (a.checkpointId !== b.checkpointId) return b.checkpointId - a.checkpointId;
      return b.progress - a.progress;
    });

    const gKey = this.keyBindings.getPrimaryLabel('throwGrenade');
    const pKey = this.keyBindings.getPrimaryLabel('toggleRooms');
    const isHost = this.roomClient.isHost;
    const isInRace = room.phase === 'countdown' || room.phase === 'racing';
    const canHostEdit = isHost && !isInRace;
    const collapsed = isInRace ? !this.raceLadderOpen : this.mpLadderCollapsed;

    // A closed race roster leaves only the local progress and finish requirements.
    this.btnRaceProgress.hidden = !isInRace;
    this.renderMpTrackBar(room, sorted);
    if (this.finishModal.visible) {
      this.finishModal.updateRoomStandings(room, this.roomClient.sessionPlayerId, isHost);
    }
    if (isInRace) {
      this.updateRaceProgress(room);
      if (collapsed) {
        this.elHudRoomLadder.classList.add('hidden');
        return;
      }
    }

    const phaseText =
      room.phase === 'lobby'
        ? t('phaseLobby')
        : room.phase === 'countdown'
          ? t('phaseCountdown')
          : room.phase === 'racing'
            ? t('phaseRacing')
            : t('phaseFinished');

    const starsGot = this.interactive ? this.interactive.collectedStarsCount : 0;
    const totalStars = this.interactive ? this.interactive.totalStarsCount : 0;
    const cpsGot = this.visitedCheckpointIds.size;
    const totalCps = this.course ? this.course.checkpoints.length : 0;

    const reqStars = Boolean(room.requireAllStars);
    const reqCp = Boolean(room.requireAllCheckpoints);
    const starsMet = totalStars === 0 || starsGot >= totalStars;
    const cpsMet = totalCps === 0 || cpsGot >= totalCps;

    const renderRuleChip = (opts: {
      ruleKey: 'grenades' | 'stars' | 'checkpoints';
      active: boolean;
      satisfied?: boolean;
      themeCls: string;
      iconHtml: string;
      label: string;
      sub?: string;
      tip: string;
    }): string => {
      const cls = `hud-mp-rule-chip ${opts.themeCls}${opts.active ? ' is-on' : ' is-paused'}${opts.satisfied ? ' is-met' : ''}${canHostEdit ? ' interactive' : ''}`;
      const inner = `
        <span class="hud-mp-rule-chip-ico">${opts.iconHtml}</span>
        <span class="hud-mp-rule-chip-label">${opts.label}</span>
        ${opts.sub ? `<span class="hud-mp-rule-chip-sub mono">${opts.sub}</span>` : ''}
      `;
      return canHostEdit
        ? `<button type="button" data-ladder-action="toggle-rule" data-rule="${opts.ruleKey}" class="${cls}" title="${opts.tip}">${inner}</button>`
        : `<div class="${cls}" title="${opts.tip}">${inner}</div>`;
    };

    const ruleStripHtml = `<div class="hud-mp-rules-row">
      ${renderRuleChip({
        ruleKey: 'grenades',
        active: room.allowGrenades,
        themeCls: 'theme-blast',
        iconHtml: room.allowGrenades ? renderUiIcon('grenade', 11) : renderUiIcon('pause', 10),
        label: t('hudMpRuleBlastShort'),
        sub: room.allowGrenades && !this.isTouchDevice ? gKey : undefined,
        tip: t('hudMpRuleToggleTip'),
      })}
      ${renderRuleChip({
        ruleKey: 'stars',
        active: reqStars,
        satisfied: reqStars && starsMet,
        themeCls: 'theme-stars',
        iconHtml: renderStarSvg(reqStars, 11),
        label: t('hudMpRuleStarsShort'),
        sub: reqStars && totalStars > 0 ? (starsMet ? '✓' : `${starsGot}/${totalStars}`) : undefined,
        tip: t('hudMpRuleTipStars'),
      })}
      ${renderRuleChip({
        ruleKey: 'checkpoints',
        active: reqCp,
        satisfied: reqCp && cpsMet,
        themeCls: 'theme-cp',
        iconHtml: reqCp ? renderUiIcon('flag', 10) : renderUiIcon('pause', 10),
        label: t('hudMpRuleCpShort'),
        sub: reqCp && totalCps > 0 ? (cpsMet ? '✓' : `${cpsGot}/${totalCps}`) : undefined,
        tip: t('hudMpRuleTipCp'),
      })}
    </div>`;

    const readyCount = room.players.filter((p) => p.isHost || p.ready).length;
    const allReady = readyCount === room.players.length && room.players.length > 0;
    const canNudgeInPhase = room.phase === 'lobby' || room.phase === 'finished';
    const nowMs = Date.now();
    this.pruneExpiredNudges(nowMs);
    const amINudged = this.nudgedTargets.has(this.roomClient.sessionPlayerId);

    const squadSeatsHtml = isInRace
      ? ''
      : Array.from({ length: room.maxPlayers }, (_, i) => {
          const p = sorted[i];
          if (!p) {
            return `<span class="hud-mochi-pip is-empty" title="${t('roomEmptySlot')}">${renderEmptyMochiSlotSvg(22)}</span>`;
          }
          const isMe = p.playerId === this.roomClient.sessionPlayerId;
          const isReady = p.isHost || p.ready;
          const safeTitleNick = p.nickname.replace(/"/g, '&quot;');
          const safePid = p.playerId.replace(/"/g, '&quot;');
          const canHostPoke = isHost && canNudgeInPhase && !p.isHost && !isReady;
          const canGuestUrge = !isHost && canNudgeInPhase && p.isHost;
          const mood = p.finished
            ? 'done'
            : isReady
              ? 'ready'
              : 'waiting';
          const stateCls = p.finished
            ? 'is-done'
            : isReady
              ? 'is-ready'
              : 'is-waiting';
          const miniBadge =
            p.finished && p.place !== null
              ? `<span class="hud-mochi-pip-badge badge-done mono">#${p.place}</span>`
              : isReady
                ? `<span class="hud-mochi-pip-badge badge-ready">${renderUiIcon('check', 7)}</span>`
                : `<span class="hud-mochi-pip-badge badge-wait">…</span>`;
          const pipCls = `hud-mochi-pip ${stateCls}${isMe ? ' is-me' : ''}${canHostPoke || canGuestUrge ? ' is-nudgeable' : ''}${this.nudgedTargets.has(p.playerId) ? ' is-nudged-pulse' : ''}`;
          const pipTip = canHostPoke
            ? `${safeTitleNick} · ${t('roomNudgePokeTip')}`
            : canGuestUrge
              ? `${safeTitleNick} · ${t('roomNudgeUrgeHostTip')}`
              : `${safeTitleNick} · ${isReady ? t('roomStatusReady') : t('roomStatusWait')}`;
          if (canHostPoke) {
            return `<button type="button" data-ladder-action="nudge-ready" data-target-id="${safePid}" class="${pipCls}" title="${pipTip}">${renderMochiAvatarSvg(p.colorHex, 24, mood)}${miniBadge}</button>`;
          }
          if (canGuestUrge) {
            return `<button type="button" data-ladder-action="nudge-start" data-target-id="${safePid}" class="${pipCls}" title="${pipTip}">${renderMochiAvatarSvg(p.colorHex, 24, mood)}${miniBadge}</button>`;
          }
          return `<span class="${pipCls}" title="${pipTip}">${renderMochiAvatarSvg(p.colorHex, 24, mood)}${miniBadge}</span>`;
        }).join('');

    const squadStripHtml = isInRace
      ? ''
      : `
      <div class="hud-mochi-squad">
        <div class="hud-mochi-squad-head">
          <span class="hud-mochi-count mono">${t('roomSquadCount', { cur: room.players.length, max: room.maxPlayers })}</span>
          <span class="hud-mochi-ready-pill${allReady ? ' is-all' : ''}">${
            allReady
              ? `${renderUiIcon('check', 10)} ${t('roomAllReady')}`
              : t('roomReadySummary', { ready: readyCount, total: room.players.length })
          }</span>
        </div>
        <div class="hud-mochi-pips">${squadSeatsHtml}</div>
      </div>
    `;

    const rowsHtml = collapsed
      ? ''
      : `<div class="hud-ladder-list">${sorted
          .slice(0, isInRace ? 8 : 6)
          .map((p, idx) => {
            const isMe = p.playerId === this.roomClient.sessionPlayerId;
            const isReady = p.isHost || p.ready;
            const safeNick = p.nickname
              .replace(/&/g, '&amp;')
              .replace(/</g, '&lt;')
              .replace(/>/g, '&gt;');
            const safePid = p.playerId.replace(/"/g, '&quot;');
            const pct = racePercent(p);
            const avatarMood = p.finished
              ? 'done'
              : room.phase === 'racing'
                ? 'normal'
                : isReady
                  ? 'ready'
                  : 'waiting';
            const canHostPoke = isHost && canNudgeInPhase && !p.isHost && !isReady;
            const canGuestUrge = !isHost && canNudgeInPhase && p.isHost;
            const bubble = this.mochiBubbles.get(p.playerId);
            const bubbleChip =
              !isInRace && bubble && nowMs - bubble.startedAtMs < bubble.durationMs
                ? `<span class="hud-ladder-bubble">💬 ${bubble.text}</span>`
                : '';

            let statHtml: string;
            if (p.finished && p.finishTimeSec !== null) {
              statHtml = `<span class="hud-ladder-stat is-done mono">${formatRaceTime(p.finishTimeSec)}</span>`;
            } else if (isInRace) {
              statHtml = `<span class="hud-ladder-stat mono">${pct}%</span>`;
            } else if (canHostPoke) {
              statHtml = `<button type="button" data-ladder-action="nudge-ready" data-target-id="${safePid}" class="hud-ladder-nudge-chip" title="${t('roomNudgePokeTip')}">${t('roomNudgeReadyShort')}</button>`;
            } else if (canGuestUrge) {
              statHtml = `<button type="button" data-ladder-action="nudge-start" data-target-id="${safePid}" class="hud-ladder-nudge-chip is-start" title="${t('roomNudgeUrgeHostTip')}">${t('roomNudgeStartShort')}</button>`;
            } else if (isReady) {
              statHtml = `<span class="hud-ladder-chip is-ready">${renderUiIcon('check', 9)} ${t('hudMpReadyTag')}</span>`;
            } else {
              statHtml = `<span class="hud-ladder-chip is-wait">${t('hudMpWaitTag')}</span>`;
            }
            const posClass =
              idx === 0 ? ' pos-1' : idx === 1 ? ' pos-2' : idx === 2 ? ' pos-3' : '';
            const showBar = isInRace || room.phase === 'finished';
            const avatarSize = isInRace ? 17 : 20;
            return `<div class="hud-ladder-row${posClass}${isMe ? ' is-me' : ''}${!showBar && isReady ? ' is-ready' : ''}${this.nudgedTargets.has(p.playerId) ? ' is-nudged-pulse' : ''}">
              <div class="hud-ladder-top">
                <span class="hud-ladder-pos mono">#${idx + 1}</span>
                <span class="hud-ladder-avatar">${renderMochiAvatarSvg(p.colorHex, avatarSize, avatarMood)}</span>
                <span class="hud-ladder-name">${safeNick}</span>
                ${!isInRace && p.isHost ? `<span class="hud-ladder-crown">${renderUiIcon('crown', 10)}</span>` : ''}
                ${bubbleChip}
                ${statHtml}
              </div>
              ${
                showBar
                  ? `<div class="hud-ladder-bar"><div class="hud-ladder-bar-fill" style="width:${pct}%;background:${p.colorHex}"></div></div>`
                  : ''
              }
            </div>`;
          })
          .join('')}</div>`;

    // Hide bulky start/config/rule buttons during active countdown & racing so top-left view stays wide open!
    let actionsHtml = '';
    if (!collapsed && !isInRace) {
      if (isHost) {
        const waitingReady = !allReady;
        const startLabel = waitingReady
          ? t('roomBtnHostWaitReady', { ready: readyCount, total: room.players.length })
          : room.phase === 'lobby'
            ? t('hudMpStartBtn')
            : t('hudLadderRematch');
        actionsHtml = `<div class="hud-ladder-actions">
            <button type="button" data-ladder-action="rematch" class="hud-ladder-btn primary${waitingReady ? ' is-waiting-ready' : ''}${amINudged && allReady ? ' is-nudged-pulse' : ''}">${renderUiIcon(waitingReady ? 'lock' : 'play', 10)} <span>${startLabel}</span></button>
            <button type="button" data-ladder-action="room" class="hud-ladder-btn">${renderUiIcon('sliders', 11)} <span>${t('hudMpOpenDeck')}</span><em class="key-glyph">${pKey}</em></button>
          </div>`;
      } else {
        const me = room.players.find((p) => p.playerId === this.roomClient.sessionPlayerId);
        const isReady = Boolean(me?.ready);
        const syncing = this.roomClient.readyPending;
        const readyText = syncing ? t('roomReadySyncing') : isReady ? t('roomBtnGuestUnready') : t('roomBtnGuestReady');
        actionsHtml = `<div class="hud-ladder-actions">
            <button type="button" data-ladder-action="toggle-ready" ${syncing ? 'disabled aria-busy="true"' : ''} class="hud-ladder-btn ${isReady ? 'is-ready' : 'primary'}${amINudged && !isReady ? ' is-nudged-pulse' : ''}">${renderUiIcon(isReady ? 'pause' : 'check', 10)} <span>${readyText}</span></button>
            <button type="button" data-ladder-action="nudge-start" class="hud-ladder-btn is-nudge-start" title="${t('roomNudgeUrgeHostTip')}">${renderUiIcon('play', 10)} <span>${t('roomNudgeStartShort')}</span></button>
          </div>`;
      }
    }

    const netStats = this.roomClient.getNetworkStats();
    const displayRtt =
      netStats.transport === 'p2p' && netStats.p2pRttMs !== null
        ? netStats.p2pRttMs
        : netStats.transport === 'hybrid' && netStats.p2pRttMs !== null
          ? netStats.p2pRttMs
          : netStats.wsRttMs;
    const modeLabel =
      netStats.transport === 'p2p'
        ? 'UDP'
        : netStats.transport === 'hybrid'
          ? 'UDP+WS'
          : 'WS';
    const qualityCls =
      displayRtt === null
        ? ''
        : displayRtt <= 65
          ? ' net-good'
          : displayRtt <= 150
            ? ' net-ok'
            : ' net-warn';
    const p2pGlowCls = netStats.transport === 'p2p' ? ' net-p2p' : '';
    const rttText = displayRtt !== null ? `${displayRtt}ms` : '--';
    const netTooltip = t('hudMpNetTip', {
      mode: modeLabel,
      p2p: netStats.p2pOpenCount,
      total: netStats.remotePeerCount,
      rtt: displayRtt ?? '--',
      jitter: netStats.avgJitterMs,
      buf: netStats.avgBufferDelayMs,
    });
    const netPillHtml = `<span class="hud-net-pill mono${qualityCls}${p2pGlowCls}" title="${netTooltip}"><span class="hud-net-dot" aria-hidden="true"></span>${modeLabel} ${rttText}</span>`;

    const nextHtml = `
      <div class="hud-ladder-head">
        <div class="hud-ladder-room-id">
          <span class="hud-live-pulse" aria-hidden="true"></span>
          <span class="mono">${isInRace ? room.code : `ROOM ${room.code}`}</span>
          ${isInRace ? '' : `<span class="hud-ladder-phase phase-${room.phase}">${phaseText}</span>`}
        </div>
        <div class="hud-ladder-head-right">
          ${netPillHtml}
          <button type="button" data-ladder-action="toggle-collapse" class="hud-ladder-collapse" title="${t('hudMpCollapseTip')}">${renderUiIcon(collapsed ? 'chevronDown' : 'chevronUp', 12)}</button>
        </div>
      </div>
      ${isInRace ? '' : ruleStripHtml}
      ${squadStripHtml}
      ${rowsHtml}
      ${actionsHtml}
    `;
    if (nextHtml !== this.lastLadderHtml) {
      this.lastLadderHtml = nextHtml;
      this.elHudRoomLadder.innerHTML = nextHtml;
    }
    this.elHudRoomLadder.classList.toggle('is-racing-compact', isInRace);
    this.elHudRoomLadder.classList.toggle('is-collapsed', collapsed);
    this.elHudRoomLadder.classList.remove('hidden');
  }

  private updateRaceProgress(room: RoomSnapshot): void {
    const me = room.players.find(p => p.playerId === this.roomClient.sessionPlayerId);
    const pct = racePercent(me) + '%';
    const { missingStars, missingCps } = this.getFinishLockStatus();
    const need = [];
    if (missingStars) need.push('★' + missingStars);
    if (missingCps) {
      const ids = remainingFlags(this.course.checkpoints, this.visitedCheckpointIds);
      need.push(t('hudMpFlags', { ids }));
    }
    const label = need.length ? t('hudMpNeed') + ' ' + need.join('  ') : '';
    if (this.elRacePercent.textContent !== pct) this.elRacePercent.textContent = pct;
    if (this.elRaceNeed.textContent !== label) this.elRaceNeed.textContent = label;
    this.elRaceNeed.hidden = !label;
    this.btnRaceProgress.setAttribute('aria-expanded', String(this.raceLadderOpen));
    this.btnRaceProgress.setAttribute('aria-label', [t('hudMpProgress'), pct, label, t('hudMpCollapseTip')].filter(Boolean).join(' '));
  }

  private renderMpTrackBar(room: RoomSnapshot, sorted: RoomSnapshot['players']): void {
    if (!this.course) {
      this.elHudMpTrackBar.classList.add('hidden');
      return;
    }
    const startX = this.course.spawn.x;
    const endX = this.course.finishPos.x;
    const span = Math.abs(endX - startX) > 40 ? endX - startX : 1;

    const cpHtml = this.course.checkpoints
      .map((cp) => {
        const fraction = this.course.raceLine?.flags[cp.id - 1] ?? (cp.pos.x - startX) / span;
        const pct = Math.max(8, Math.min(92, Math.round(fraction * 100)));
        const reached = this.visitedCheckpointIds.has(cp.id);
        return `<span class="mp-rail-cp${reached ? ' reached' : ''}" style="left:${pct}%"></span>`;
      })
      .join('');

    const leaderId = sorted[0]?.playerId ?? '';
    const pinsHtml = room.players
      .map((p) => {
        const isMe = p.playerId === this.roomClient.sessionPlayerId;
        const isLeader = p.playerId === leaderId && (p.finished || p.progress > 0.02);
        const pct = Math.max(0, Math.min(100, (p.finished ? 1 : p.progress) * 100));
        return `<span class="mp-rail-pin${isMe ? ' is-me' : ''}${isLeader ? ' is-leader' : ''}" style="left:${pct.toFixed(1)}%;background:${p.colorHex};color:${p.colorHex}" title="${p.nickname.replace(/"/g, '')}"></span>`;
      })
      .join('');

    const me = room.players.find((p) => p.playerId === this.roomClient.sessionPlayerId);
    const myPct = Math.max(0, Math.min(100, (me?.finished ? 1 : me?.progress ?? 0) * 100));

    const nextTrackHtml = `
      <span class="mp-rail-end mp-rail-start" aria-hidden="true"></span>
      <div class="mp-rail-line">
        <div class="mp-rail-fill" style="width:${myPct.toFixed(1)}%"></div>
        ${cpHtml}
        ${pinsHtml}
      </div>
      <span class="mp-rail-end mp-rail-finish" aria-hidden="true">${renderUiIcon('flag', 10)}</span>
    `;

    if (nextTrackHtml !== this.lastMpTrackHtml) {
      this.lastMpTrackHtml = nextTrackHtml;
      this.elHudMpTrackBar.innerHTML = nextTrackHtml;
    }
    this.elHudMpTrackBar.classList.remove('hidden');
  }

  /** Route every start action (room, standings, shortcuts and pause) through
   * the same confirmation. A response only applies to the original round. */
  private tryStartMultiplayerRace(confirmed = false): boolean {
    const room = this.roomClient.room;
    if (!room || !this.roomClient.connected || !this.roomClient.isHost || room.phase === 'countdown') return false;
    const unready = this.roomClient.getUnreadyPlayers();
    if (unready.length > 0) {
      this.showToast(t('toastRoomNeedAllReady', { count: unready.length }), 2400);
      return false;
    }
    const others = room.players.filter(p => !p.finished && p.playerId !== this.roomClient.sessionPlayerId);
    if (!confirmed && room.phase === 'racing' && others.length) {
      if (this.rematch.open) return true;
      const { code, courseId, raceStartAtMs } = room;
      document.getElementById('rematch-message')!.textContent = t('resultRematchWarn', { n: others.length });
      this.rematch.returnValue = 'cancel';
      this.rematch.addEventListener('close', () => {
        this.input.clearQueued();
        const current = this.roomClient.room;
        if (this.rematch.returnValue === 'restart' && current?.code === code &&
            current.courseId === courseId && current.raceStartAtMs === raceStartAtMs) {
          this.tryStartMultiplayerRace(true);
        }
      }, { once: true });
      this.rematch.showModal();
      return true;
    }
    this.roomClient.startRace();
    return true;
  }

  private handleRoomNudge(ev: RoomNudgeEvent): void {
    const now = Date.now();
    const durationMs = 3400;
    const bubbleText =
      ev.kind === 'ready_up' ? t('roomNudgeReadyShort') : t('roomNudgeStartShort');
    this.mochiBubbles.set(ev.fromPlayerId, {
      text: bubbleText,
      accentHex: ev.fromColorHex,
      startedAtMs: now,
      durationMs,
    });
    if (ev.targetPlayerId) {
      this.nudgedTargets.set(ev.targetPlayerId, now + durationMs);
    }

    const isTargetedAtMe = ev.targetPlayerId === this.roomClient.sessionPlayerId;
    this.sound.playNudgePop(isTargetedAtMe);

    if (ev.kind === 'ready_up') {
      this.showToast(
        isTargetedAtMe
          ? t('toastRoomNudgeReadyTarget', { from: ev.fromNickname })
          : t('toastRoomNudgeReadyOther', { from: ev.fromNickname, target: ev.targetNickname }),
        2400
      );
    } else {
      this.showToast(
        isTargetedAtMe
          ? t('toastRoomNudgeStartHost', { from: ev.fromNickname })
          : t('toastRoomNudgeStartOther', { from: ev.fromNickname }),
        2400
      );
    }

    this.roomModal.showNudge(ev);
    this.renderRoomLadder();
  }

  private pruneExpiredNudges(nowMs: number): void {
    for (const [pid, b] of this.mochiBubbles.entries()) {
      if (nowMs - b.startedAtMs >= b.durationMs) {
        this.mochiBubbles.delete(pid);
      }
    }
    for (const [pid, exp] of this.nudgedTargets.entries()) {
      if (exp <= nowMs) {
        this.nudgedTargets.delete(pid);
      }
    }
  }

  private sampleSpeechBubble(playerId: string, nowMs: number): MochiSpeechBubble | null {
    const b = this.mochiBubbles.get(playerId);
    if (!b) return null;
    const age = nowMs - b.startedAtMs;
    if (age < 0 || age >= b.durationMs) return null;
    const popT = Math.min(1, age / 180);
    const popScale = popT < 1 ? 0.65 + Math.sin(popT * Math.PI * 0.72) * 0.45 : 1.0;
    const rem = b.durationMs - age;
    const alpha = rem < 450 ? Math.max(0, rem / 450) : 1.0;
    return { text: b.text, accentHex: b.accentHex, alpha, popScale };
  }

  private sampleNudgedPulse(playerId: string, nowMs: number): number {
    const exp = this.nudgedTargets.get(playerId);
    if (!exp || exp <= nowMs) return 0;
    const rem = exp - nowMs;
    // Repeating playful pulse wave while targeted
    return ((rem % 750) / 750) * Math.min(1, rem / 500);
  }

  private clearStageFadeTimers(): void {
    if (this.stageFadeTimer !== null) {
      window.clearTimeout(this.stageFadeTimer);
      this.stageFadeTimer = null;
    }
    if (this.stageFadeRaf1 !== null) {
      window.cancelAnimationFrame(this.stageFadeRaf1);
      this.stageFadeRaf1 = null;
    }
    if (this.stageFadeRaf2 !== null) {
      window.cancelAnimationFrame(this.stageFadeRaf2);
      this.stageFadeRaf2 = null;
    }
  }

  private cancelStageTransition(): void {
    this.stageFadeToken++;
    this.clearStageFadeTimers();
    this.stageTransitioning = false;
    this.pendingStageCourseId = null;
    this.pendingRaceGo = false;
    this.elStageFadeCurtain.classList.remove('is-instant', 'is-blackout');
  }

  private transitionStageWithFade(opts: {
    targetCourseId: string;
    instantBlackout?: boolean;
    onSwap: () => void;
    onReveal?: () => void;
  }): void {
    const token = ++this.stageFadeToken;
    this.clearStageFadeTimers();
    this.stageTransitioning = true;
    this.pendingStageCourseId = opts.targetCourseId;

    const curtain = this.elStageFadeCurtain;
    const reducedMotion =
      typeof window !== 'undefined' &&
      window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
    const blackoutMs = opts.instantBlackout ? 0 : reducedMotion ? 60 : 170;

    if (opts.instantBlackout) {
      curtain.classList.add('is-instant', 'is-blackout');
      void curtain.offsetWidth;
    } else {
      curtain.classList.remove('is-instant');
      void curtain.offsetWidth;
      curtain.classList.add('is-blackout');
    }

    const performSwapAndReveal = () => {
      if (token !== this.stageFadeToken) return;
      this.stageFadeTimer = null;

      // Wait 1 painted black frame before running heavy synchronous terrain generation
      this.stageFadeRaf1 = window.requestAnimationFrame(() => {
        if (token !== this.stageFadeToken) return;
        this.stageFadeRaf1 = null;

        try {
          opts.onSwap();
        } catch (err) {
          this.cancelStageTransition();
          throw err;
        }

        // Wait 1 rendered frame so the brand-new course is already drawn behind the solid black curtain,
        // then lift the curtain smoothly (black-screen fade-in!)
        this.stageFadeRaf2 = window.requestAnimationFrame(() => {
          if (token !== this.stageFadeToken) return;
          this.stageFadeRaf2 = null;
          this.stageTransitioning = false;
          this.pendingStageCourseId = null;

          curtain.classList.remove('is-instant');
          void curtain.offsetWidth;
          curtain.classList.remove('is-blackout');
          opts.onReveal?.();
        });
      });
    };

    if (blackoutMs <= 0) {
      performSwapAndReveal();
    } else {
      this.stageFadeTimer = window.setTimeout(performSwapAndReveal, blackoutMs);
    }
  }

  private handleRoomStateUpdate(room: RoomSnapshot, entering: boolean): void {
    const prevGrenades = this.lastRoomAllowGrenades;
    const prevStars = this.lastRoomRequireStars;
    const prevCp = this.lastRoomRequireCp;
    this.lastRoomAllowGrenades = room.allowGrenades;
    this.lastRoomRequireStars = Boolean(room.requireAllStars);
    this.lastRoomRequireCp = Boolean(room.requireAllCheckpoints);

    if (!this.roomModal.visible) {
      if (prevGrenades !== null && prevGrenades !== room.allowGrenades) {
        const gKey = this.keyBindings.getPrimaryLabel('throwGrenade');
        this.showToast(
          room.allowGrenades
            ? this.isTouchDevice ? t('touchRoomRuleEnabled') : t('toastRoomRuleEnabled', { key: gKey })
            : t('toastRoomRulePaused'),
          1900
        );
      } else if (prevStars !== null && prevStars !== Boolean(room.requireAllStars)) {
        this.showToast(
          room.requireAllStars ? t('toastRoomStarsOn') : t('toastRoomStarsOff'),
          1900
        );
      } else if (prevCp !== null && prevCp !== Boolean(room.requireAllCheckpoints)) {
        this.showToast(
          room.requireAllCheckpoints ? t('toastRoomCpOn') : t('toastRoomCpOff'),
          1900
        );
      }
    }

    this.roomModal.syncRoomState();

    // A join (or reconnect) can arrive after the one-shot race_countdown.
    // Use the original server start time. Preserve the runner if the same
    // race is still loaded after a short connection loss.
    if (entering && (room.phase === 'countdown' || room.phase === 'racing') &&
        room.raceStartAtMs !== null && (this.activeRaceStartMs !== room.raceStartAtMs ||
        this.course.id !== room.courseId || !this.timerRunning || this.inTitleScreen)) {
      this.handleRoomCountdown(
        room.raceStartAtMs - this.roomClient.serverOffsetMs, room.courseId, room.allowGrenades, room
      );
      return;
    }

    // During lobby/finished, clicking maps in RoomModal only updates the modal's preview image
    // (zero background terrain rebuild stutter). Actual course switching happens on race start
    // behind a smooth black-screen fade-in, or immediately with fade-in when joining an active race!
    const isActiveRacePhase = room.phase === 'racing' || room.phase === 'countdown';
    if (
      isActiveRacePhase &&
      this.course &&
      this.course.id !== room.courseId &&
      this.pendingStageCourseId !== room.courseId
    ) {
      const meta = getCourseMetaById(room.courseId);
      if (meta) {
        this.transitionStageWithFade({
          targetCourseId: meta.id,
          onSwap: () => {
            this.roomModal.hide();
            this.finishModal.hide();
            this.leaderboardModal.hide();
            this.courseModal.hide();
            this.closePause();
            this.exitTitleScreen(true);
            this.loadOfficialCourse(meta);
            this.roomClient.resetRemotePositions(this.course.spawn);
            const latestRoom = this.roomClient.room;
            if (latestRoom && latestRoom.courseId === this.course.id) {
              for (const c of latestRoom.craters) {
                if (!this.appliedCraterIds.has(c.id)) {
                  this.applySharedCrater(c, false);
                }
              }
            }
            this.syncRoomHud();
            this.roomModal.syncRoomState();
          },
        });
      }
    }

    // Replay any existing shared craters onto terrain only when matching the loaded course
    if (!this.stageTransitioning && this.course && this.course.id === room.courseId) {
      for (const c of room.craters) {
        if (!this.appliedCraterIds.has(c.id)) {
          this.applySharedCrater(c, false);
        }
      }
    }
    this.syncRoomHud();
    this.wasFinishLocked = this.getFinishLockStatus().locked;
    this.syncPauseToggles();
    if (this.finishModal.visible) {
      this.finishModal.updateRoomStandings(
        room,
        this.roomClient.sessionPlayerId,
        this.roomClient.isHost
      );
    }
    if (room.phase === 'finished' && this.finished && !this.roomModal.visible && !this.finishModal.visible) {
      this.showToast(
        this.isTouchDevice ? t('touchRoomRoundOver') :
          t('toastRoomAllFinished', { key: this.keyBindings.getPrimaryLabel('toggleRooms') }),
        2800
      );
    }
  }

  private handleLeftRoom(): void {
    this.rematch.close();
    this.cancelStageTransition();
    this.countdownTargetMs = null;
    this.goBannerTimer = 0;
    this.elRaceCountdown.classList.add('hidden');
    this.roomModal.syncRoomState();
    this.syncRoomHud();
  }

  private handleRoomCountdown(
    raceStartLocalMs: number,
    courseId: string,
    allowGrenades: boolean,
    room: RoomSnapshot
  ): void {
    this.rematch.close();
    this.raceLadderOpen = false;
    // Freeze gameplay & anchor the synchronized countdown immediately while blacking out
    this.countdownTargetMs = raceStartLocalMs;
    this.lastCountdownDigit = -1;
    this.goBannerTimer = 0;
    this.pendingRaceGo = false;
    this.elRaceCountdown.classList.add('hidden');
    this.elStageIntro.classList.add('hidden');
    this.elToast.classList.add('hidden');

    const baseCountdownSub = allowGrenades
      ? this.isTouchDevice
        ? `${t('hudRoomCode', { code: room.code })} · ${t('roomRuleBlastTitle')}`
        : t('countdownSubChaos', {
          code: room.code,
          key: this.keyBindings.getPrimaryLabel('throwGrenade'),
        })
      : t('countdownSubPure', { code: room.code });
    const extraRules: string[] = [];
    if (room.requireAllStars) extraRules.push(t('roomRuleStarsTitle'));
    if (room.requireAllCheckpoints) extraRules.push(t('roomRuleCheckpointsTitle'));
    const countdownSubText =
      extraRules.length > 0
        ? `${baseCountdownSub} · ${extraRules.join(' · ')}`
        : baseCountdownSub;

    const remMs = raceStartLocalMs - Date.now();
    const instantBlackout = remMs <= 420;

    this.transitionStageWithFade({
      targetCourseId: courseId,
      instantBlackout,
      onSwap: () => {
        this.roomModal.hide();
        this.finishModal.hide();
        this.leaderboardModal.hide();
        this.courseModal.hide();
        this.closePause();
        this.exitTitleScreen(true);

        const meta = getCourseMetaById(courseId);
        if (meta && this.course.id !== courseId) {
          this.activeSource = { kind: 'official', meta };
          try {
            localStorage.setItem(ACTIVE_COURSE_STORAGE_KEY, meta.id);
          } catch {
            // ignore
          }
          this.loadActiveSource(false, false);
          this.sound.onCourseChanged(this.course.biome);
        } else {
          this.loadActiveSource(false, false);
        }
        this.roomClient.resetRemotePositions(this.course.spawn);

        const latestRoom = this.roomClient.room;
        if (latestRoom && latestRoom.courseId === this.course.id) {
          for (const c of latestRoom.craters) {
            if (!this.appliedCraterIds.has(c.id)) {
              this.applySharedCrater(c, false);
            }
          }
        }

        this.syncRoomHud();
        this.roomModal.syncRoomState();
      },
      onReveal: () => {
        this.elRaceCountdownSub.textContent = countdownSubText;
        if (
          this.pendingRaceGo ||
          (this.countdownTargetMs !== null && Date.now() >= this.countdownTargetMs)
        ) {
          this.pendingRaceGo = false;
          this.triggerCountdownGo();
        } else if (this.countdownTargetMs !== null) {
          this.elRaceCountdown.classList.remove('hidden');
        }
      },
    });
  }

  private handleRoomRaceGo(room: RoomSnapshot): void {
    if (this.stageTransitioning) {
      this.pendingRaceGo = true;
      return;
    }
    if (this.countdownTargetMs !== null) {
      this.triggerCountdownGo();
    }
    this.roomModal.syncRoomState();
    this.syncRoomHud();
    void room;
  }

  private triggerCountdownGo(): void {
    this.activeRaceStartMs = this.roomClient.room?.raceStartAtMs ?? null;
    this.countdownTargetMs = null;
    this.lastCountdownDigit = 0;
    this.goBannerTimer = 0.7;
    this.elRaceCountdownNum.textContent = 'GO!';
    this.elRaceCountdownNum.className = 'race-countdown-num is-go';
    this.elRaceCountdown.classList.remove('hidden');
    this.sound.playCountdownBeep(true);
    this.timerRunning = true;
    this.elCornerKeys.classList.add('racing');
    this.ghostRecorder.reset();
    this.raceTimer = this.roomElapsedSec() ?? 0;
    this.ghostRecorder.capture(this.raceTimer, this.worm, true);
  }

  private roomElapsedSec(): number | null {
    const room = this.roomClient.room;
    if (!room || !this.activeRaceStartMs || room.raceStartAtMs !== this.activeRaceStartMs ||
        room.courseId !== this.course.id || room.phase === 'lobby') return null;
    return Math.max(0, (Date.now() + this.roomClient.serverOffsetMs - this.activeRaceStartMs) / 1000);
  }

  private applySharedCrater(ev: RoomCraterEvent, playEffects: boolean): void {
    if (this.appliedCraterIds.has(ev.id)) return;
    this.appliedCraterIds.add(ev.id);

    // Remove matching flying remote grenade if still ticking
    const idx = this.grenades.findIndex((g) => g.id === ev.id);
    if (idx >= 0) {
      this.grenades.splice(idx, 1);
    }

    const destroyed = this.course.terrain.carveCircle(ev.x, ev.y, ev.radius);
    if (destroyed > 0) {
      this.renderer.markTerrainDirty();
    }

    if (!playEffects) return;

    this.sound.playExplosion();
    this.particles.spawnExplosion({ x: ev.x, y: ev.y }, ev.radius);
    this.camera.addShake(9);

    // If opponent's grenade blew up our own grappling hook rock, snap free dramatically!
    if (this.worm.rope.detachIfAnchorDestroyed(this.course.terrain)) {
      this.sound.playRopeDetach();
      this.worm.locomotion = 'rope_roll';
      this.interactive.spawnPopup(
        this.worm.pos.x,
        this.worm.pos.y - 24,
        t('popAnchorBlown'),
        '#ff9460',
        1.12
      );
    }

    // Apply chaotic blast knockback if our Mochi Hero is within shockwave reach!
    const d = dist(this.worm.pos, { x: ev.x, y: ev.y });
    const blastReach = ev.radius * 2.4;
    if (d < blastReach && d > 1) {
      const strength = (1 - d / blastReach) * 380;
      const nx = (this.worm.pos.x - ev.x) / d;
      const ny = (this.worm.pos.y - ev.y) / d;
      this.worm.vel.x += nx * strength;
      this.worm.vel.y += ny * strength - 75;
      this.worm.triggerJellyWobble(0.45, Math.atan2(ny, nx));
      if (this.worm.locomotion === 'ground') {
        this.worm.locomotion = 'rope_roll';
      }
      if (ev.nickname) {
        this.interactive.spawnPopup(
          this.worm.pos.x,
          this.worm.pos.y - 28,
          t('popBlastedBy', { name: ev.nickname }),
          '#ff8f66',
          1.04
        );
      }
    }
  }

  private computeLocalProgress(): number {
    if (this.course.raceLine) {
      this.routeProgress = this.course.raceLine.project(this.worm.pos, this.routeProgress);
      return Math.min(0.99, this.routeProgress);
    }
    // Waypoint polyline progress across [spawn -> CP1 -> CP2 -> ... -> finish]
    // so U-turn switchbacks, 3-deck spirals, and vertical towers all track 0% -> 100% accurately!
    const waypoints = [
      this.course.spawn,
      ...this.course.checkpoints.map((cp) => cp.pos),
      this.course.finishPos,
    ];
    if (waypoints.length < 2) return 0;

    const segLengths: number[] = [];
    let totalLen = 0;
    for (let i = 0; i < waypoints.length - 1; i++) {
      const len = Math.max(1, dist(waypoints[i], waypoints[i + 1]));
      segLengths.push(len);
      totalLen += len;
    }
    if (totalLen <= 1) return 0;

    const segIdx = Math.max(0, Math.min(waypoints.length - 2, this.activeCheckpointId));
    let covered = 0;
    for (let i = 0; i < segIdx; i++) {
      covered += segLengths[i];
    }

    const a = waypoints[segIdx];
    const b = waypoints[segIdx + 1];
    const abx = b.x - a.x;
    const aby = b.y - a.y;
    const abLenSq = Math.max(1, abx * abx + aby * aby);
    const apx = this.worm.pos.x - a.x;
    const apy = this.worm.pos.y - a.y;
    const tSeg = Math.max(0, Math.min(1, (apx * abx + apy * aby) / abLenSq));

    return Math.max(0, Math.min(0.99, (covered + tSeg * segLengths[segIdx]) / totalLen));
  }

  private syncProfileUi(): void {
    this.elTitleProfileDot.innerHTML = renderMochiAvatarSvg(this.profile.colorHex, 38);
    this.elTitleProfileName.textContent = this.profile.nickname;
  }

  private syncRivalHud(): void {
    if (!this.activeRival || this.activeRival.entry.courseId !== this.course.id) {
      this.elHudRivalBadge.classList.add('hidden');
      this.elHudRivalText.innerHTML = '';
      return;
    }
    const r = this.activeRival;
    const safeNick = r.entry.nickname
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;');
    this.elHudRivalText.innerHTML = `${renderUiIcon('swords', 12)} VS #${r.rankNumber} ${safeNick} <span class="mono">${formatRaceTime(r.entry.timeSec)}</span>`;
    this.elHudRivalBadge.classList.remove('hidden');
  }

  private startRivalChallenge(courseId: string, challenge: RivalGhostChallenge): void {
    this.activeRival = challenge;
    this.rivalGhostPlayer.load(challenge.frames);
    this.rivalGhostPlayer.resetCursor();
    this.showGhost = true;
    this.leaderboardModal.setActiveRival(challenge);
    this.exitTitleScreen(true);
    this.closePause();
    this.finishModal.hide();

    if (this.course.id !== courseId) {
      const meta = getCourseMetaById(courseId);
      if (meta) {
        this.loadOfficialCourse(meta);
      }
    } else {
      this.resetCourse();
    }
    this.syncRivalHud();
    this.syncPauseToggles();
    this.showToast(
      t('toastRivalLoaded', {
        rank: challenge.rankNumber,
        nick: challenge.entry.nickname,
        time: formatRaceTime(challenge.entry.timeSec),
      }),
      2400
    );
  }

  private clearRivalChallenge(notify = false): void {
    this.activeRival = null;
    this.rivalGhostPlayer.load([]);
    this.leaderboardModal.setActiveRival(null);
    this.syncRivalHud();
    this.syncPauseToggles();
    if (notify) {
      this.showToast(
        this.ghostPlayer.hasGhost() ? t('toastRivalClearedPb') : t('toastRivalCleared'),
        1500
      );
    }
  }

  private isGameplayBlocked(): boolean {
    return (
      this.bootLoading ||
      this.stageTransitioning ||
      this.inTitleScreen ||
      this.pauseOpen ||
      this.courseModal.visible ||
      this.leaderboardModal.visible ||
      this.roomModal.visible ||
      this.keybindModal.visible ||
      this.pngImportModal.visible ||
      this.profileSetupModal.visible ||
      this.finishModal.visible ||
      this.countdownTargetMs !== null
    );
  }

  private handleDialogKeyDown(event: KeyboardEvent): boolean {
    if (this.rematch.open) {
      if (event.repeat && (event.code === 'Space' || event.code === 'Enter')) event.preventDefault();
      return true;
    }
    const id = this.profileSetupModal.visible ? 'profile-setup-modal'
      : this.keybindModal.visible ? 'keybind-modal'
      : this.pngImportModal.visible ? 'png-modal'
      : this.courseModal.visible ? 'course-modal'
      : this.roomModal.visible ? 'room-modal'
      : this.leaderboardModal.visible ? 'leaderboard-modal'
      : this.finishModal.visible ? 'finish-modal'
      : this.pauseOpen && this.inTitleScreen ? 'pause-modal'
      : null;
    if (!id && this.inTitleScreen && !this.bootLoading) {
      if (event.code === 'Tab') {
        cycleFocus(this.elTitleOverlay, event);
        return true;
      }
      if (event.target === this.elTitleLangBar) return true;
      if (event.target instanceof HTMLButtonElement && this.elTitleOverlay.contains(event.target) &&
          (event.code === 'Enter' || event.code === 'Space')) {
        if (event.repeat) event.preventDefault();
        return true;
      }
    }
    if (!id) return false;
    if (event.isComposing) return true;
    const root = document.getElementById(id)!;
    const code = event.code;
    if (code === 'Tab') {
      cycleFocus(root, event);
      return true;
    }
    if (code === 'Escape') {
      event.preventDefault();
      if (!event.repeat) this.handleEscape();
      return true;
    }
    if (event.target instanceof HTMLElement && event.target.matches('input,select,textarea')) {
      return true;
    }
    if (id === 'course-modal' && this.courseModal.navigate(event)) return true;
    if (code === 'Space' || code === 'Enter') {
      // The focused button owns activation, including a non-primary results action.
      if (root.contains(document.activeElement) && document.activeElement instanceof HTMLButtonElement) {
        if (event.repeat) event.preventDefault();
        return true;
      }
      if (id === 'finish-modal') return false;
      event.preventDefault();
      return true;
    }
    // Keep explicit menu shortcuts, but never queue moves or toggle ghosts behind a dialog.
    if (id === 'finish-modal' && this.keyBindings.matches('reset', code)) return false;
    if (this.courseModal.pickingForRoom) return true;
    if (['course-modal', 'leaderboard-modal', 'room-modal', 'finish-modal'].includes(id)) {
      if (this.keyBindings.matches('toggleRooms', code) ||
          this.keyBindings.matches('toggleLeaderboard', code) ||
          this.keyBindings.matches('toggleCourses', code)) return false;
    }
    return true;
  }

  private handleEscape(): void {
    if (this.profileSetupModal.visible) {
      this.pendingInviteCode = null;
      this.pendingStageLink = false;
      this.profileSetupModal.hide();
      return;
    }
    if (this.keybindModal.visible) {
      this.keybindModal.hide();
      return;
    }
    if (this.pngImportModal.visible) {
      this.pngImportModal.hide();
      return;
    }
    if (this.courseModal.visible) {
      this.courseModal.hide();
      return;
    }
    if (this.roomModal.visible) {
      this.roomModal.hide();
      return;
    }
    if (this.leaderboardModal.visible) {
      this.leaderboardModal.hide();
      return;
    }
    if (this.finishModal.visible) {
      this.finishModal.hide();
      return;
    }
    if (this.tuningPanel?.visible) {
      this.tuningPanel.hide();
      return;
    }
    if (this.inTitleScreen && this.pauseOpen) {
      this.closePause();
    } else if (!this.inTitleScreen) {
      this.sound.playUiClick();
      this.togglePause();
    }
  }

  private showStageIntro(): void {
    const theme = BIOME_THEMES[this.course.biome];
    const localizedBiome = tBiomeLabel(this.course.biome, theme.label);
    let codePart: string;
    let titlePart: string;
    if (this.activeSource.kind === 'official') {
      const m = this.activeSource.meta;
      codePart = t('hudStagePrefix', { code: m.code });
      titlePart = tCourseName(m.id, m.name);
    } else {
      codePart = t('hudCustomStage');
      titlePart = this.course.name;
    }

    this.elStageIntroKicker.textContent = `${codePart} · ${localizedBiome}`;
    this.elStageIntroTitle.textContent = titlePart;
    // Narrow cards have no description. Show the route tip before the first
    // input, never over a room countdown or a race already in progress.
    const showHint = this.course.sky && !this.roomClient.inRoom && !this.timerRunning;
    this.elStageIntro.classList.toggle('sky-intro', !!showHint);
    this.elStageIntroHint.textContent = showHint ? tCourseDesc(this.course.id, this.course.description) : '';
    this.elStageIntro.classList.remove('hidden');

    if (this.stageIntroTimer !== null) {
      window.clearTimeout(this.stageIntroTimer);
    }
    this.stageIntroTimer = window.setTimeout(() => {
      this.elStageIntro.classList.add('hidden');
      this.stageIntroTimer = null;
    }, showHint ? 3800 : 2000);
  }

  private exitTitleScreen(suppressIntro: boolean): void {
    if (!this.inTitleScreen) return;
    this.inTitleScreen = false;
    this.appRoot.classList.remove('mode-title');
    this.elTitleOverlay.classList.add('hidden');
    this.elTitleOverlay.inert = true;
    this.input.clearQueued();
    this.syncRoomHud();

    if (!suppressIntro) {
      this.showStageIntro();
    }
  }

  private enterTitleScreen(): void {
    this.closePause();
    this.finishModal.hide();
    this.courseModal.hide();
    this.leaderboardModal.hide();
    this.roomModal.hide();
    this.keybindModal.hide();
    this.tuningPanel?.hide();
    this.inTitleScreen = true;
    this.appRoot.classList.add('mode-title');
    this.elTitleOverlay.classList.remove('hidden');
    this.elTitleOverlay.inert = false;
    this.setTitleMenuIndex(0);
    this.loadActiveSource(true);
    this.updateTitleStats();
    this.syncProfileUi();
    this.syncRoomHud();
  }

  private updateTitleStats(): void {
    if (this.course) {
      const stageLabel = document.getElementById('title-stage')!;
      stageLabel.textContent = stageLabel.title = this.getLocalizedCourseTitle();
      const returning = this.activeSource.kind === 'custom' || this.activeSource.meta.order !== 1 ||
        this.record.attempts > 0 || this.record.bestTimeSec !== null;
      document.getElementById('title-start-label')!.textContent = t(returning ? 'titleContinue' : 'titlePlay');
    }
    let officialCount = 0;
    let golds = 0;
    let totalStars = 0;
    for (const meta of COURSE_CATALOG) {
      if (meta.order <= 0) continue;
      officialCount++;
      const rec = this.storage.getRecord(meta.id);
      if (rec.bestMedal === 'gold') golds++;
      totalStars += Math.min(3, rec.bestStars || 0);
    }
    this.elTitleStats.innerHTML = `
      <span title="${t('tallyGold')}">${renderMedalSvg('gold', 24)}<b>${golds}</b> / ${officialCount}</span>
      <span title="${t('tallyStars')}">${renderStarSvg(true, 19)}<b>${totalStars}</b> / ${officialCount * 3}</span>
    `;
  }

  private setPauseMenuIndex(idx: number): void {
    this.pauseMenuIndex = idx;
    this.pauseMenuButtons.forEach((btn, i) => {
      btn.classList.toggle('selected', i === idx);
    });
  }

  private openPause(): void {
    this.pauseOpen = true;
    this.setPauseMenuIndex(0);
    this.syncPauseToggles();
    this.elPauseModal.classList.remove('hidden');
    if (this.inTitleScreen) this.btnPauseResume.focus({ preventScroll: true });
  }

  private closePause(): void {
    if (this.pauseOpen && this.inTitleScreen) this.btnTitleSettings.focus({ preventScroll: true });
    this.pauseOpen = false;
    this.elPauseModal.classList.add('hidden');
    this.input.clearQueued();
  }

  private togglePause(): void {
    if (this.pauseOpen) this.closePause();
    else this.openPause();
  }

  private syncPauseToggles(): void {
    document.getElementById('pause-heading')!.textContent = t(this.inTitleScreen ? 'titleSettings' : 'pauseHeading');
    this.btnPauseResume.querySelector('.curtain-text')!.textContent = t(this.inTitleScreen ? 'btnBack' : 'pauseResume');
    const ropeMode = this.keyBindings.getRopeControlMode();
    if (this.valPauseRopeMode) {
      this.valPauseRopeMode.textContent =
        ropeMode === 'hold' ? t('ropeModeHoldShort') : t('ropeModeToggleShort');
    }
    this.btnPauseRopeMode?.classList.toggle('active', true);

    const hasGhost = this.ghostPlayer.hasGhost() || this.rivalGhostPlayer.hasGhost();
    this.btnPauseGhost.classList.toggle('active', this.showGhost);
    this.valPauseGhost.textContent = this.showGhost
      ? this.activeRival
        ? t('valChallenging')
        : hasGhost
          ? t('valOn')
          : t('valPending')
      : t('valOff');

    const sfxOn = !this.sound.muted;
    this.btnPauseMute.classList.toggle('active', sfxOn);
    this.icoPauseMute.innerHTML = renderUiIcon(sfxOn ? 'soundOn' : 'soundOff', 15);
    this.valPauseMute.textContent = sfxOn ? t('valOn') : t('valMuted');

    const musicOn = this.sound.musicEnabled && sfxOn;
    this.btnPauseMusic.classList.toggle('active', musicOn);
    this.valPauseMusic.textContent = this.sound.musicEnabled ? t('valOn') : t('valOff');

    const biome = this.course ? this.course.biome : 'emerald';
    const bgmMode = this.sound.getBgmMode();
    const activeSong = this.sound.getActiveSong(biome);
    const songTitle = tBgmTitle(activeSong.id, activeSong.title);
    this.btnPauseBgmTrack.classList.toggle('active', musicOn);
    this.valPauseBgmTrack.textContent =
      bgmMode === 'auto'
        ? t('valAutoTrack', { title: songTitle })
        : t('valFixedTrack', { title: songTitle });

    const volPreset = this.sound.getBgmVolumePreset();
    this.btnPauseBgmVol.classList.toggle('active', musicOn);
    this.valPauseBgmVol.textContent = tBgmVolLabel(volPreset.index, volPreset.label);
    this.elPauseBgmMeta.textContent = t('pauseBgmMeta', { subtitle: activeSong.subtitle });

    this.valPauseLang.textContent = getLocaleMeta().nativeName;

    if (this.valPauseTouchMode) {
      this.valPauseTouchMode.textContent =
        this.touchControls.joyMode === 'floating'
          ? t('pauseTouchFloating')
          : t('pauseTouchFixed');
    }
    if (this.valPauseTouchOpacity) {
      this.valPauseTouchOpacity.textContent = `${this.touchControls.opacityPercent}%`;
    }
    const isFs = typeof document !== 'undefined' && Boolean(document.fullscreenElement);
    this.btnPauseFullscreen?.classList.toggle('active', isFs);
    if (this.valPauseFullscreen) {
      this.valPauseFullscreen.textContent = isFs ? t('valOn') : t('valOff');
    }

    this.btnPauseDebug.classList.toggle('active', this.showDebug);
    this.valPauseDebug.textContent = this.showDebug ? t('valOn') : t('valOff');

    const restartTextEl = this.btnPauseRestart.querySelector('.curtain-text');
    if (restartTextEl) {
      restartTextEl.textContent =
        this.roomClient.inRoom && this.roomClient.isHost
          ? t('pauseHostRematch')
          : t('pauseRestart');
    }
  }

  private bindUi(): void {
    const unlock = () => this.sound.unlock();
    window.addEventListener('keydown', unlock, { once: true });
    window.addEventListener('pointerdown', unlock, { once: true });
    // Audio unlocks on pointerdown, but the room opens on click. Give that
    // click a head start over the first MP3, even on a slow touch device.
    for (const button of [this.btnTitleRooms, this.btnRooms, this.btnPauseRooms]) {
      button.addEventListener('pointerdown', () => {
        this.roomPressUntilMs = performance.now() + 1000;
      });
    }

    this.canvas.addEventListener(
      'wheel',
      (e) => {
        e.preventDefault();
        this.camera.adjustZoom(e.deltaY > 0 ? -0.08 : 0.08);
      },
      { passive: false }
    );

    // Title Menu Hover & Click
    this.titleMenuButtons.forEach((btn, idx) => {
      btn.addEventListener('focus', () => this.setTitleMenuIndex(idx));
      btn.addEventListener('mouseenter', () => {
        if (this.titleMenuIndex !== idx) {
          this.setTitleMenuIndex(idx);
        }
      });
      btn.addEventListener('click', () => {
        this.sound.unlock();
        this.sound.playUiClick();
        this.setTitleMenuIndex(idx);
        this.activateTitleMenuItem(idx);
        btn.blur();
      });
    });

    // Title Screen Nickname Profile trigger -> opens Cute Mochi Studio!
    this.btnTitleProfile.addEventListener('click', () => {
      this.sound.unlock();
      this.sound.playUiClick();
      this.profileSetupModal.open(false);
      this.btnTitleProfile.blur();
    });

    this.elTitleLangBar.addEventListener('change', () => {
      this.sound.unlock();
      this.sound.playUiClick();
      setLocale(this.elTitleLangBar.value as LocaleId);
      this.elTitleLangBar.blur();
    });
    this.btnTitleSettings.addEventListener('click', () => {
      this.sound.unlock();
      this.sound.playUiClick();
      this.openPause();
    });

    // HUD Active Rival quick cancel
    this.btnHudClearRival.addEventListener('click', () => {
      this.sound.playUiClick();
      this.clearRivalChallenge(true);
      this.btnHudClearRival.blur();
    });

    this.btnRaceProgress.addEventListener('click', () => {
      if (this.btnRaceProgress.hidden) return;
      this.sound.unlock();
      this.sound.playUiClick();
      this.raceLadderOpen = !this.raceLadderOpen;
      this.renderRoomLadder();
    });

    // HUD Live Room Ladder delegated buttons (always available even during 自由探索!)
    this.elHudRoomLadder.addEventListener('click', (e) => {
      const target = (e.target as HTMLElement | null)?.closest<HTMLButtonElement>('[data-ladder-action]');
      if (!target) return;
      const action = target.dataset.ladderAction;
      this.sound.unlock();
      this.sound.playUiClick();
      if (action === 'rematch' && this.roomClient.inRoom && this.roomClient.isHost) {
        this.finishModal.hide();
        this.closePause();
        this.tryStartMultiplayerRace();
      } else if (action === 'room') {
        this.finishModal.hide();
        this.closePause();
        this.roomModal.open(this.course.id);
      } else if (action === 'toggle-rule' && this.roomClient.inRoom && this.roomClient.isHost) {
        const room = this.roomClient.room;
        if (room && (room.phase === 'lobby' || room.phase === 'finished')) {
          const ruleKey = target.dataset.rule ?? 'grenades';
          this.roomClient.updateSettings(
            room.courseId,
            ruleKey === 'grenades' ? !room.allowGrenades : room.allowGrenades,
            ruleKey === 'stars' ? !room.requireAllStars : room.requireAllStars,
            ruleKey === 'checkpoints' ? !room.requireAllCheckpoints : room.requireAllCheckpoints
          );
        }
      } else if (action === 'toggle-ready' && this.roomClient.inRoom && !this.roomClient.isHost) {
        const room = this.roomClient.room;
        if (room && (room.phase === 'lobby' || room.phase === 'finished')) {
          const me = room.players.find((p) => p.playerId === this.roomClient.sessionPlayerId);
          this.roomClient.setReady(!(me?.ready ?? false));
        }
      } else if (action === 'nudge-ready' && this.roomClient.inRoom && this.roomClient.isHost) {
        const targetId = target.dataset.targetId;
        if (targetId && !this.roomClient.sendNudge('ready_up', targetId)) {
          this.showToast(t('toastRoomNudgeCooldown'), 1400);
        }
      } else if (action === 'nudge-start' && this.roomClient.inRoom && !this.roomClient.isHost) {
        if (!this.roomClient.sendNudge('start_now')) {
          this.showToast(t('toastRoomNudgeCooldown'), 1400);
        }
      } else if (action === 'toggle-collapse') {
        if (!this.btnRaceProgress.hidden) {
          this.raceLadderOpen = false;
          this.btnRaceProgress.focus({ preventScroll: true });
        } else {
          this.mpLadderCollapsed = !this.mpLadderCollapsed;
        }
        this.renderRoomLadder();
      }
      target.blur();
    });

    // Direct in-world click-to-poke on Mochi avatars during lobby warm-up!
    this.canvas.addEventListener('click', (e) => {
      if (this.inTitleScreen || this.pauseOpen || this.roomModal.visible || this.finishModal.visible) {
        return;
      }
      const room = this.roomClient.room;
      if (!room || (room.phase !== 'lobby' && room.phase !== 'finished')) return;
      const rect = this.canvas.getBoundingClientRect();
      const sx = e.clientX - rect.left;
      const sy = e.clientY - rect.top;
      const worldX = this.camera.x + (sx - rect.width * 0.5) / this.camera.zoom;
      const worldY = this.camera.y + (sy - rect.height * 0.5) / this.camera.zoom;

      for (const p of room.players) {
        if (p.playerId === this.roomClient.sessionPlayerId) continue;
        const r = this.roomClient.remoteRacers.get(p.playerId);
        const pos = r ? r.pos : this.course.spawn;
        if (Math.hypot(worldX - pos.x, worldY - pos.y) <= 36) {
          this.sound.unlock();
          if (this.roomClient.isHost && !p.isHost && !p.ready) {
            if (!this.roomClient.sendNudge('ready_up', p.playerId)) {
              this.showToast(t('toastRoomNudgeCooldown'), 1400);
            }
          } else if (!this.roomClient.isHost && p.isHost) {
            if (!this.roomClient.sendNudge('start_now')) {
              this.showToast(t('toastRoomNudgeCooldown'), 1400);
            }
          }
          break;
        }
      }
    });

    // Subtle corner key links
    this.btnRooms.addEventListener('click', () => {
      this.sound.unlock();
      this.sound.playUiClick();
      this.finishModal.hide();
      this.courseModal.hide();
      this.leaderboardModal.hide();
      this.closePause();
      this.roomModal.toggle(this.course.id);
      this.btnRooms.blur();
    });
    this.btnLeaderboard.addEventListener('click', () => {
      this.sound.unlock();
      this.sound.playUiClick();
      this.finishModal.hide();
      this.courseModal.hide();
      this.roomModal.hide();
      this.closePause();
      this.leaderboardModal.toggle(this.course.id);
      this.btnLeaderboard.blur();
    });
    this.btnCourses.addEventListener('click', () => {
      this.sound.playUiClick();
      this.finishModal.hide();
      this.leaderboardModal.hide();
      this.roomModal.hide();
      this.closePause();
      this.courseModal.toggle(this.course.id, this.customBlueprints);
      this.btnCourses.blur();
    });
    this.btnReset.addEventListener('click', () => {
      this.sound.playUiClick();
      this.closePause();
      if (this.roomClient.inRoom) {
        if (this.roomClient.isHost && (this.finished || this.roomClient.room?.phase !== 'racing')) {
          this.finishModal.hide();
          this.tryStartMultiplayerRace();
        } else {
          this.worm.respawn(this.course.spawn, this.course.spawnFacing);
          this.splashRespawnDelay = 0;
          this.showToast(t('toastRoomRespawn'), 1500);
        }
      } else {
        this.resetCourse();
      }
      this.btnReset.blur();
    });
    this.btnPause.addEventListener('click', () => {
      this.sound.playUiClick();
      this.togglePause();
      this.btnPause.blur();
    });

    // Left-Curtain Pause Menu (mouse hover syncs keyboard selection cleanly!)
    this.pauseMenuButtons.forEach((btn, idx) => {
      btn.addEventListener('mouseenter', () => {
        if (this.pauseMenuIndex !== idx) this.setPauseMenuIndex(idx);
      });
    });
    this.elPauseModal.addEventListener('click', (e) => {
      if (e.target === this.elPauseModal) {
        this.sound.playUiClick();
        this.closePause();
      }
    });
    this.btnPauseResume.addEventListener('click', () => {
      this.sound.playUiClick();
      this.closePause();
      this.btnPauseResume.blur();
    });
    const btnPauseTouchBack = document.getElementById('btn-pause-touch-back') as HTMLButtonElement | null;
    btnPauseTouchBack?.addEventListener('click', () => {
      this.sound.playUiClick();
      this.closePause();
      btnPauseTouchBack.blur();
    });
    this.btnPauseRestart.addEventListener('click', () => {
      this.sound.playUiClick();
      this.closePause();
      if (this.roomClient.inRoom && this.roomClient.isHost) {
        this.tryStartMultiplayerRace();
      } else if (this.roomClient.inRoom) {
        this.worm.respawn(this.course.spawn, this.course.spawnFacing);
        this.splashRespawnDelay = 0;
        this.showToast(t('toastRoomRespawn'), 1300);
      } else {
        this.resetCourse();
      }
      this.btnPauseRestart.blur();
    });
    this.btnPauseCourses.addEventListener('click', () => {
      this.sound.playUiClick();
      this.closePause();
      this.courseModal.open(this.course.id, this.customBlueprints);
      this.btnPauseCourses.blur();
    });
    this.btnPauseLeaderboard.addEventListener('click', () => {
      this.sound.playUiClick();
      this.closePause();
      this.leaderboardModal.open(this.course.id, false);
      this.btnPauseLeaderboard.blur();
    });
    this.btnPauseRooms.addEventListener('click', () => {
      this.sound.playUiClick();
      this.closePause();
      this.roomModal.open(this.course.id);
      this.btnPauseRooms.blur();
    });
    this.btnPauseKeybinds.addEventListener('click', () => {
      this.sound.playUiClick();
      this.closePause();
      this.keybindModal.open();
      this.btnPauseKeybinds.blur();
    });
    if (import.meta.env.DEV && this.btnPauseTuning) {
      this.btnPauseTuning.addEventListener('click', () => {
        this.sound.playUiClick();
        this.closePause();
        this.tuningPanel?.toggle();
        this.btnPauseTuning?.blur();
      });
    }
    this.btnPauseTitle.addEventListener('click', () => {
      this.sound.playUiClick();
      this.enterTitleScreen();
      this.btnPauseTitle.blur();
    });
    this.btnPauseGhost.addEventListener('click', () => {
      this.sound.playUiClick();
      this.toggleGhost();
      this.btnPauseGhost.blur();
    });
    this.btnPauseMute.addEventListener('click', () => {
      this.toggleMute();
      this.btnPauseMute.blur();
    });
    this.btnPauseMusic.addEventListener('click', () => {
      this.toggleMusic();
      this.btnPauseMusic.blur();
    });
    this.btnPauseBgmTrack.addEventListener('click', () => {
      this.cycleBgmTrack();
      this.btnPauseBgmTrack.blur();
    });
    this.btnPauseBgmVol.addEventListener('click', () => {
      this.cycleBgmVolume();
      this.btnPauseBgmVol.blur();
    });
    this.btnPauseRopeMode?.addEventListener('click', () => {
      this.sound.unlock();
      this.sound.playUiClick();
      const mode = this.keyBindings.toggleRopeControlMode();
      const label = mode === 'hold' ? t('ropeModeHoldShort') : t('ropeModeToggleShort');
      this.showToast(t('toastRopeModeChanged', { mode: label }), 1800);
      this.btnPauseRopeMode?.blur();
    });
    this.btnPauseLang.addEventListener('click', () => {
      this.sound.unlock();
      this.sound.playUiClick();
      const meta = cycleLocale();
      this.showToast(t('toastLangChanged', { lang: meta.nativeName }), 1600);
      this.btnPauseLang.blur();
    });
    this.btnPauseTouchMode?.addEventListener('click', () => {
      this.sound.unlock();
      this.sound.playUiClick();
      const mode = this.touchControls.toggleJoyMode();
      this.syncPauseToggles();
      this.showToast(
        t('toastTouchModeChanged', {
          mode: mode === 'floating' ? t('pauseTouchFloating') : t('pauseTouchFixed'),
        }),
        1600
      );
      this.btnPauseTouchMode?.blur();
    });
    this.btnPauseTouchOpacity?.addEventListener('click', () => {
      this.sound.unlock();
      this.sound.playUiClick();
      const pct = this.touchControls.cycleOpacity();
      this.syncPauseToggles();
      this.showToast(t('toastTouchOpacityChanged', { pct }), 1400);
      this.btnPauseTouchOpacity?.blur();
    });
    this.btnPauseFullscreen?.addEventListener('click', () => {
      this.sound.unlock();
      this.sound.playUiClick();
      void this.toggleFullscreen();
      this.btnPauseFullscreen?.blur();
    });
    this.btnRotateDismiss?.addEventListener('click', () => {
      this.sound.unlock();
      this.sound.playUiClick();
      this.syncMobileOrientation();
      this.btnRotateDismiss?.blur();
    });
    window.addEventListener('resize', () => this.syncMobileOrientation());
    window.addEventListener('orientationchange', () => this.syncMobileOrientation());
    document.addEventListener('fullscreenchange', () => this.syncPauseToggles());
    this.btnPauseDebug.addEventListener('click', () => {
      this.sound.playUiClick();
      this.toggleDebug();
      this.btnPauseDebug.blur();
    });
  }

  private bindGlobalPngDrop(): void {
    window.addEventListener('dragenter', (e) => {
      if (e.dataTransfer?.types.includes('Files')) {
        e.preventDefault();
        if (this.roomClient.inRoom) return;
        this.dragCounter++;
        this.elDropOverlay.classList.remove('hidden');
      }
    });
    window.addEventListener('dragover', (e) => {
      if (e.dataTransfer?.types.includes('Files')) {
        e.preventDefault();
      }
    });
    window.addEventListener('dragleave', () => {
      if (this.dragCounter > 0) this.dragCounter--;
      if (this.dragCounter === 0) {
        this.elDropOverlay.classList.add('hidden');
      }
    });
    window.addEventListener('drop', (e) => {
      e.preventDefault();
      this.dragCounter = 0;
      this.elDropOverlay.classList.add('hidden');
      const file = e.dataTransfer?.files?.[0];
      if (file && file.type.startsWith('image/') && !this.roomClient.inRoom) {
        this.courseModal.hide();
        this.finishModal.hide();
        this.closePause();
        void this.handlePngFile(file);
      }
    });
  }

  private async handlePngFile(file: File): Promise<void> {
    try {
      const bp = await loadPngBlueprintFromFile(file);
      this.pngImportModal.open(bp);
    } catch (err) {
      const msg = err instanceof Error ? err.message : t('pngLoadError');
      this.showToast(msg, 3400);
    }
  }

  private loadOfficialCourse(meta: CourseMeta): void {
    this.activeSource = { kind: 'official', meta };
    try {
      localStorage.setItem(ACTIVE_COURSE_STORAGE_KEY, meta.id);
    } catch {
      // ignore
    }
    this.loadActiveSource(false, true);
  }

  private loadCustomBlueprint(bp: CustomPngBlueprint): void {
    this.activeSource = { kind: 'custom', bp };
    this.loadActiveSource(false, true);
  }

  private goToNextCourse(): void {
    const next = getNextOfficialCourse(this.course.id);
    if (next) {
      this.loadOfficialCourse(next);
    }
  }

  private loadActiveSource(isSilentBoot: boolean, playStageIntro = false): void {
    this.finishModal.hide();
    this.course =
      this.activeSource.kind === 'official'
        ? this.activeSource.meta.build(false)
        : buildCourseFromPngBlueprint(this.activeSource.bp, false);

    this.record = this.storage.getRecord(this.course.id);
    this.ghostPlayer.load(this.record.ghostFrames);
    this.ghostRecorder.reset();
    if (this.activeRival && this.activeRival.entry.courseId !== this.course.id) {
      this.activeRival = null;
      this.rivalGhostPlayer.load([]);
      this.leaderboardModal.setActiveRival(null);
    } else {
      this.rivalGhostPlayer.resetCursor();
    }
    this.interactive.load(
      this.course.stars ?? [],
      this.course.pads ?? [],
      this.course.rings ?? [],
      this.course.sky
    );
    this.water = new WaterSystem(
      this.course.terrain.width,
      this.course.terrain.height,
      this.course.terrain.waterLevel
    );
    this.renderer.markTerrainDirty();
    this.grenades.length = 0;
    this.appliedCraterIds.clear();
    this.particles.clear();
    this.activeCheckpointId = 0;
    this.routeProgress = 0;
    this.visitedCheckpointIds.clear();
    this.finishBlockNoticeCooldown = 0;
    this.wasFinishLocked = this.getFinishLockStatus().locked;
    this.currentSplits = {};
    this.falls = 0;
    this.raceTimer = 0;
    this.activeRaceStartMs = null;
    this.timerRunning = false;
    this.finished = false;
    this.splashRespawnDelay = 0;
    this.submergedBubbleTimer = 0;
    this.hitStopTimer = 0;
    this.lastBendCount = 0;
    this.wrapPopupCooldown = 0;
    this.wallKickPopupCooldown = 0;
    this.lastPaceTier = null;

    if (!this.worm) {
      this.worm = new WormBody(this.course.spawn);
    } else {
      this.worm.respawn(this.course.spawn, this.course.spawnFacing);
    }
    this.worm.facing = this.course.spawnFacing;
    this.camera.snapTo(
      this.worm.pos,
      this.canvas.clientWidth || window.innerWidth,
      this.canvas.clientHeight || window.innerHeight
    );
    this.elSplit.classList.add('hidden');
    this.elCornerKeys.classList.remove('racing');
    if (playStageIntro) {
      this.sound.onCourseChanged(this.course.biome);
    }
    this.syncCourseHudMeta();
    this.syncRivalHud();
    this.syncPauseToggles();
    this.touchControls?.syncContext(
      false,
      this.isGrenadeAllowed(),
      true,
      this.keyBindings.getRopeControlMode()
    );

    if (!isSilentBoot && !this.inTitleScreen && playStageIntro) {
      this.showStageIntro();
    }
  }

  private syncCourseHudMeta(): void {
    const theme = BIOME_THEMES[this.course.biome];
    const localizedCourse = this.getLocalizedCourseTitle();
    const localizedBiome = tBiomeLabel(this.course.biome, theme.label);
    this.elCourseName.textContent = localizedCourse;
    this.elStageCode.textContent = this.activeSource.kind === 'official'
      ? this.activeSource.meta.code : t('hudCustomStage');
    this.elPauseCourseName.textContent = `${localizedCourse} · ${localizedBiome}`;
    this.elBiomeTag.textContent = localizedBiome;
    this.elBiomeBar.style.background = theme.accentHex;
    this.elBiomeBar.style.color = theme.accentHex;
    this.elGrenadeBadge.classList.toggle('hidden', !this.isGrenadeAllowed());
    this.elPb.textContent =
      this.record.bestTimeSec !== null ? formatRaceTime(this.record.bestTimeSec) : '--:--.--';

    this.rebuildProgressTrack();
    this.syncProgressTrack();
    this.syncStarsHud();
  }

  private rebuildProgressTrack(): void {
    this.elProgressTrack.innerHTML = '';
    const cps = this.course.checkpoints;

    const startNode = document.createElement('span');
    startNode.className = 'prog-node reached';
    startNode.dataset.cp = '0';
    this.elProgressTrack.appendChild(startNode);

    for (const cp of cps) {
      const line = document.createElement('span');
      line.className = 'prog-line';
      line.dataset.lineCp = String(cp.id);
      this.elProgressTrack.appendChild(line);

      const node = document.createElement('span');
      node.className = 'prog-node';
      node.dataset.cp = String(cp.id);
      this.elProgressTrack.appendChild(node);
    }

    const finLine = document.createElement('span');
    finLine.className = 'prog-line';
    finLine.dataset.lineFinish = '1';
    this.elProgressTrack.appendChild(finLine);

    const finNode = document.createElement('span');
    finNode.className = 'prog-node finish-node';
    finNode.dataset.finish = '1';
    this.elProgressTrack.appendChild(finNode);
  }

  private syncProgressTrack(): void {
    const total = this.course.checkpoints.length;
    this.elFlags.hidden = !total;
    this.elFlags.innerHTML = total
      ? `${renderUiIcon('flag', 14)}<b>${this.visitedCheckpointIds.size}</b>/${total}` : '';
    const nodes = this.elProgressTrack.querySelectorAll<HTMLElement>('.prog-node');
    nodes.forEach((n) => {
      if (n.dataset.finish) {
        n.classList.toggle('reached', this.finished);
        return;
      }
      const id = Number(n.dataset.cp ?? 0);
      const reached = id === 0 || this.visitedCheckpointIds.has(id);
      const isCurrent = !this.finished && id === this.activeCheckpointId;
      n.classList.toggle('reached', reached);
      n.classList.toggle('skipped', !reached && (id < this.activeCheckpointId || this.finished));
      n.classList.toggle('current', isCurrent);
    });

    const lines = this.elProgressTrack.querySelectorAll<HTMLElement>('.prog-line');
    lines.forEach((l) => {
      if (l.dataset.lineFinish) {
        l.classList.toggle('reached', this.finished);
        return;
      }
      const id = Number(l.dataset.lineCp ?? 0);
      l.classList.toggle('reached', id <= this.activeCheckpointId || this.finished);
    });
  }

  private syncStarsHud(): void {
    const total = this.interactive.totalStarsCount;
    if (total <= 0) {
      this.elStars.innerHTML = '';
      this.elStars.style.display = 'none';
      return;
    }
    this.elStars.style.display = '';
    this.elStars.innerHTML = `${renderStarSvg(true, 15)}<b>${this.interactive.collectedStarsCount}</b>/${total}`;
  }

  private toggleGhost(): void {
    this.showGhost = !this.showGhost;
    this.syncPauseToggles();
    this.showToast(
      this.showGhost
        ? this.activeRival
          ? t('toastGhostRivalOn', {
              rank: this.activeRival.rankNumber,
              nick: this.activeRival.entry.nickname,
            })
          : this.ghostPlayer.hasGhost()
            ? t('toastGhostOn')
            : t('toastGhostEmpty', {
                key: this.keyBindings.getPrimaryLabel('toggleLeaderboard'),
              })
        : t('toastGhostOff'),
      1800
    );
  }

  private toggleMute(): void {
    const muted = this.sound.toggleMute();
    this.syncPauseToggles();
    this.showToast(muted ? t('toastSfxMuted') : t('toastSfxOn'), 1400);
  }

  private toggleMusic(): void {
    const enabled = this.sound.toggleMusic();
    this.syncPauseToggles();
    const song = this.sound.getActiveSong(this.course.biome);
    this.showToast(
      enabled
        ? t('toastMusicOn', { title: tBgmTitle(song.id, song.title) })
        : t('toastMusicOff'),
      1600
    );
  }

  private cycleBgmTrack(): void {
    this.sound.unlock();
    this.sound.playUiClick();
    if (!this.sound.musicEnabled) {
      this.sound.toggleMusic();
    }
    const { mode, song } = this.sound.cycleBgmMode(this.course.biome);
    this.syncPauseToggles();
    const prefix = mode === 'auto' ? t('toastBgmAuto') : t('toastBgmSwitch');
    this.showToast(
      t('toastBgmDetail', {
        prefix,
        title: tBgmTitle(song.id, song.title),
        bpm: song.bpm,
      }),
      2000
    );
  }

  private cycleBgmVolume(): void {
    this.sound.unlock();
    this.sound.playUiClick();
    const preset = this.sound.cycleBgmVolume();
    this.syncPauseToggles();
    this.showToast(
      t('toastBgmVol', { label: tBgmVolLabel(preset.index, preset.label) }),
      1300
    );
  }

  private async toggleFullscreen(): Promise<void> {
    try {
      if (document.fullscreenElement) {
        await document.exitFullscreen();
      } else if (document.documentElement.requestFullscreen) {
        await document.documentElement.requestFullscreen();
        const orient = screen.orientation as ScreenOrientation & {
          lock?: (o: string) => Promise<void>;
        };
        orient?.lock?.('landscape').catch(() => {});
      } else {
        this.showToast(t('toastFullscreenUnsupported'), 2600);
      }
    } catch {
      this.showToast(t('toastFullscreenUnsupported'), 2600);
    }
    this.syncPauseToggles();
  }

  private toggleDebug(): void {
    this.showDebug = !this.showDebug;
    this.syncPauseToggles();
    this.showToast(this.showDebug ? t('toastDebugOn') : t('toastDebugOff'), 1500);
  }

  private resetCourse(): void {
    this.loadActiveSource(false, false);
  }

  private respawnAtCheckpoint(reason?: string): void {
    const cp = this.course.checkpoints.find((c) => c.id === this.activeCheckpointId);
    const targetPos = cp ? cp.pos : this.course.spawn;
    const facing = cp ? cp.facing : this.course.spawnFacing;
    this.worm.respawn(targetPos, facing);
    this.routeProgress = cp ? this.course.raceLine?.flags[cp.id - 1] ?? 0 : 0;
    this.splashRespawnDelay = 0;
    if (reason) {
      this.showToast(reason, 1800);
    }
  }

  private throwGrenade(): void {
    if (this.splashRespawnDelay > 0) return;
    if (!this.isGrenadeAllowed()) {
      this.showToast(
        t('toastGrenadeLocked', { key: this.keyBindings.getPrimaryLabel('throwGrenade') }),
        2200
      );
      return;
    }
    this.sound.unlock();

    const dir = this.worm.getAimDir();
    const tossSpeed = this.worm.rope.state === 'attached' ? 180 : 270;
    const vx = this.worm.vel.x * 0.78 + dir.x * tossSpeed;
    const vy = this.worm.vel.y * 0.78 + dir.y * tossSpeed - 40;
    const spawnPos = {
      x: this.worm.pos.x + dir.x * 10,
      y: this.worm.pos.y + dir.y * 10,
    };
    const grenade = new Grenade(spawnPos, { x: vx, y: vy }, 2.0);
    this.grenades.push(grenade);
    if (this.roomClient.inRoom) {
      this.roomClient.sendGrenadeThrow(grenade.id, spawnPos.x, spawnPos.y, vx, vy, 2.0);
    }
    this.sound.playJump('forward');
  }

  private showSplitBadge(cpLabel: string, splitSec: number, prevSplitSec?: number): void {
    this.elSplitCp.textContent = cpLabel;
    this.elSplitTime.textContent = formatRaceTime(splitSec);

    this.elSplit.classList.remove('hidden');
    this.elSplitDelta.classList.remove('delta-fast', 'delta-slow', 'delta-first');

    if (prevSplitSec !== undefined) {
      const ms = raceDeltaMs(splitSec, prevSplitSec);
      this.elSplitDelta.textContent = ms ? formatDelta(ms / 1000) : t('timeTied');
      if (ms) this.elSplitDelta.classList.add(ms < 0 ? 'delta-fast' : 'delta-slow');
    } else {
      this.elSplitDelta.textContent = t('hudSplitRecording');
      this.elSplitDelta.classList.add('delta-first');
    }

    if (this.splitHideTimer !== null) {
      window.clearTimeout(this.splitHideTimer);
    }
    this.splitHideTimer = window.setTimeout(() => {
      this.elSplit.classList.add('hidden');
      this.splitHideTimer = null;
    }, 1100);
  }

  private step(dt: number): void {
    this.simTime += dt;

    // Tick synchronized 3-2-1-GO multiplayer countdown banner
    if (this.countdownTargetMs !== null && !this.stageTransitioning) {
      const remMs = this.countdownTargetMs - Date.now();
      if (remMs <= 0) {
        this.triggerCountdownGo();
      } else {
        const digit = Math.min(3, Math.max(1, Math.ceil(remMs / 1000)));
        if (digit !== this.lastCountdownDigit) {
          this.lastCountdownDigit = digit;
          this.elRaceCountdownNum.className = 'race-countdown-num';
          this.elRaceCountdownNum.textContent = String(digit);
          void this.elRaceCountdownNum.offsetWidth;
          this.sound.playCountdownBeep(false);
        }
      }
    } else if (this.goBannerTimer > 0) {
      this.goBannerTimer -= dt;
      if (this.goBannerTimer <= 0) {
        this.elRaceCountdown.classList.add('hidden');
      }
    }

    const heroSpeed = Math.hypot(this.worm.vel.x, this.worm.vel.y);
    const bgmScene: BgmSceneState =
      this.pauseOpen ||
      this.courseModal.visible ||
      this.leaderboardModal.visible ||
      this.roomModal.visible ||
      this.keybindModal.visible ||
      this.pngImportModal.visible
        ? 'pause'
        : this.inTitleScreen
          ? 'title'
          : heroSpeed >= 450 && this.timerRunning && !this.finished
            ? 'flow'
            : 'play';
    const deferMusicLoad = !this.roomClient.inRoom && (
      this.pendingInviteCode !== null || this.roomModal.confirmingInvite || this.roomClient.connecting || this.roomClient.entering ||
      (this.roomModal.visible && this.roomClient.connected && this.roomClient.wsRttMs === null) ||
      this.roomPressUntilMs > performance.now()
    );
    this.sound.updateBgm(this.course.biome, bgmScene, deferMusicLoad);

    const blocked =
      this.bootLoading ||
      this.inTitleScreen ||
      this.pauseOpen ||
      this.courseModal.visible ||
      this.leaderboardModal.visible ||
      this.roomModal.visible ||
      this.keybindModal.visible ||
      this.pngImportModal.visible ||
      this.profileSetupModal.visible ||
      this.countdownTargetMs !== null ||
      this.isPortraitBlocked();

    this.touchControls.setActive(this.isTouchDevice && !blocked && !this.finishModal.visible);

    // A room clock continues under menus and catches up after a throttled
    // mobile tab. Solo timing remains deterministic at 120 physics steps/s.
    const onlineTime = this.roomElapsedSec();
    if (onlineTime !== null && this.timerRunning && !this.finished) {
      this.raceTimer = Math.max(this.raceTimer, onlineTime);
      // The room keeps moving while this player views a menu or respawns.
      this.interactive.raceTime = this.raceTimer;
    }

    if (blocked) {
      this.input.pollPhysicsInput();
      this.touchControls.pollPhysicsInput();
      this.sound.updateWind(0);
      this.water.update(dt, this.simTime, this.course.waterfalls);
      this.waterfallMistTimer += dt;
      if (this.waterfallMistTimer >= 0.11) {
        this.waterfallMistTimer = 0;
        const theme = BIOME_THEMES[this.course.biome];
        for (const wf of this.course.waterfalls) {
          this.particles.spawnWaterfallMist(wf.x, this.course.terrain.waterLevel, wf.width, theme);
        }
      }
      this.particles.update(dt, this.course.terrain);
      return;
    }

    if (this.hitStopTimer > 0) {
      this.hitStopTimer = Math.max(0, this.hitStopTimer - dt);
      this.particles.update(dt * 0.35, this.course.terrain);
      return;
    }

    if (this.wrapPopupCooldown > 0) this.wrapPopupCooldown -= dt;
    if (this.wallKickPopupCooldown > 0) this.wallKickPopupCooldown -= dt;

    const kbIn = this.input.pollPhysicsInput();
    const tcIn = this.touchControls.pollPhysicsInput();
    const inState = {
      left: kbIn.left || tcIn.left,
      right: kbIn.right || tcIn.right,
      up: kbIn.up || tcIn.up,
      down: kbIn.down || tcIn.down,
      firePressed: kbIn.firePressed || tcIn.firePressed,
      fireHeld: Boolean(kbIn.fireHeld || tcIn.fireHeld),
      ropeMode: this.keyBindings.getRopeControlMode(),
      forwardJumpPressed: kbIn.forwardJumpPressed || tcIn.forwardJumpPressed,
      highJumpPressed: kbIn.highJumpPressed || tcIn.highJumpPressed,
      backflipPressed: kbIn.backflipPressed || tcIn.backflipPressed,
    };

    if (
      !this.timerRunning &&
      !this.finished &&
      (inState.left ||
        inState.right ||
        inState.firePressed ||
        inState.forwardJumpPressed ||
        inState.highJumpPressed ||
        inState.backflipPressed)
    ) {
      this.timerRunning = true;
      this.elCornerKeys.classList.add('racing');
      this.elStageIntro.classList.add('hidden');
      this.storage.incrementAttempt(this.course.id);
      this.ghostRecorder.reset();
      this.ghostRecorder.capture(0, this.worm, true);
      this.ghostPlayer.resetCursor();
      this.rivalGhostPlayer.resetCursor();
    }

    if (this.timerRunning && !this.finished && onlineTime === null) {
      this.raceTimer += dt;
    }

    // Solo replays use an integer tick clock, rooms the server start time.
    const courseTime = onlineTime === null ? Math.round(this.raceTimer * PHYSICS_HZ) / PHYSICS_HZ : this.raceTimer;
    if (this.splashRespawnDelay > 0) {
      // Collision processing is suspended during the splash, but moving
      // obstacles must stay in motion until the racer returns to the flag.
      this.interactive.raceTime = courseTime;
      this.splashRespawnDelay -= dt;
      this.sound.updateWind(0);
      this.worm.stepSubmerged(dt);
      this.submergedBubbleTimer += dt;
      if (this.submergedBubbleTimer >= 0.055) {
        this.submergedBubbleTimer = 0;
        this.water.spawnSubmergedBubble(this.worm.pos.x, this.worm.pos.y - 4);
      }
      if (this.splashRespawnDelay <= 0) {
        this.respawnAtCheckpoint();
      }
    } else {
      this.worm.step(dt, inState, this.course.terrain, this.config, {
        onShoot: () => this.sound.playRopeShoot(),
        onAttach: (pos, mat) => {
          this.sound.playHookAttach(mat);
          this.particles.spawnHookSparks(pos, mat);
        },
        onDetach: () => this.sound.playRopeDetach(),
        onMiss: () => this.sound.playRopeMiss(),
        onReelTick: (reelingIn) => this.sound.playReelTick(reelingIn),
        onJump: (kind) => this.sound.playJump(kind),
        onLand: (_pos, impact) => this.sound.playLand(impact),
        onWallBounce: (pos, normal, impactSpeed) => {
          const onRope = this.worm.locomotion === 'rope';
          this.sound.playWallBounce(impactSpeed, onRope);
          this.particles.spawnWallBounce(pos, normal, impactSpeed, onRope, this.worm.vel);
          if (onRope && impactSpeed > 310) {
            this.camera.addShake(Math.min(6, (impactSpeed - 280) * 0.018));
            this.hitStopTimer = 0.016;
            if (this.wallKickPopupCooldown <= 0) {
              this.wallKickPopupCooldown = 0.75;
              this.interactive.spawnPopup(pos.x, pos.y - 18, t('popWallKick'), '#ffb266', 0.98);
            }
          }
        },
        onWaterSplash: (pos, impactVy) => {
          const theme = BIOME_THEMES[this.course.biome];
          this.falls++;
          this.water.splash(pos.x, impactVy, 4, true);
          this.sound.playWaterSplash(impactVy);
          this.particles.spawnWaterSplash(pos, impactVy, theme);
          this.camera.addShake(Math.min(8, 3 + impactVy * 0.012));
          this.splashRespawnDelay = 0.72;
          this.submergedBubbleTimer = 0;
          const cpLabel =
            this.activeCheckpointId > 0
              ? `CP ${this.activeCheckpointId}`
              : t('toastStartPoint');
          const splashVerb =
            theme.liquidKind === 'lava'
              ? t('popSplashLava')
              : theme.liquidKind === 'astral'
                ? t('popSplashAbyss')
                : t('popSplashWater');
          this.interactive.spawnPopup(pos.x, pos.y - 16, splashVerb, '#ff7b82', 1.0);
          if (!this.roomClient.inRoom) this.touchControls.hintRetry();
          this.showToast(
            this.isTouchDevice || this.roomClient.inRoom
              ? t('toastSplashResume', { verb: splashVerb, cp: cpLabel })
              : t('toastSplashReturn', {
                  verb: splashVerb,
                  cp: cpLabel,
                  key: this.keyBindings.getPrimaryLabel('reset'),
                }),
            1900
          );
        },
      });

      const speed = Math.hypot(this.worm.vel.x, this.worm.vel.y);
      this.sound.updateWind(speed);

      const bends = this.worm.rope.state === 'attached' ? this.worm.rope.bendCount : 0;
      if (
        bends >= 2 &&
        bends > this.lastBendCount &&
        speed > 240 &&
        this.wrapPopupCooldown <= 0
      ) {
        this.wrapPopupCooldown = 1.05;
        this.interactive.spawnPopup(
          this.worm.pos.x,
          this.worm.pos.y - 24,
          t('popCornerWrap'),
          '#7cf2ff',
          0.96
        );
      }
      this.lastBendCount = bends;

      if (this.finishBlockNoticeCooldown > 0) {
        this.finishBlockNoticeCooldown = Math.max(0, this.finishBlockNoticeCooldown - dt);
      }

      this.interactive.step(dt, this.worm, this.config.maxSpeed, {
        onStarCollect: (pos, count, total) => {
          this.sound.playStarCollect(count);
          this.particles.spawnStarBurst(pos, '#ffe866', '#ffffff');
          if (count === total) {
            this.particles.spawnConfetti(pos, false);
          }
          this.syncStarsHud();
          this.checkFinishJustUnlocked(pos);
          if (this.roomClient.inRoom) this.renderRoomLadder();
        },
        onBouncePad: (pos, normal, power) => {
          this.sound.playBouncePad();
          this.particles.spawnWallBounce(pos, normal, power, true, this.worm.vel);
          this.camera.addShake(4.2);
        },
        onMoverHit: (pos, normal, speed) => {
          this.sound.playWallBounce(speed, true);
          this.particles.spawnWallBounce(pos, normal, speed, true, this.worm.vel);
          this.camera.addShake(Math.min(4, speed / 130));
        },
        onBoostRing: (pos) => {
          this.sound.playBoostRing();
          this.particles.spawnStarBurst(pos, '#5ef4ff', '#ffffff');
          this.camera.addShake(4.6);
          this.hitStopTimer = 0.014;
        },
      }, courseTime);

      if (speed > 380) {
        this.speedTrailTimer += dt;
        if (this.speedTrailTimer >= 0.024) {
          this.speedTrailTimer = 0;
          this.particles.spawnSpeedTrail(this.worm.pos, this.worm.vel);
        }
      }

      // Checkpoints + live split delta comparison
      for (const cp of this.course.checkpoints) {
        if (!this.visitedCheckpointIds.has(cp.id) && dist(this.worm.pos, cp.pos) <= cp.radius) {
          this.visitedCheckpointIds.add(cp.id);
          if (cp.id > this.activeCheckpointId) {
            this.activeCheckpointId = cp.id;
          }
          this.currentSplits[cp.id] = Math.round(this.raceTimer * 1000) / 1000;
          this.syncProgressTrack();

          const prevSplit = this.record.bestSplits[cp.id];
          const ahead = prevSplit !== undefined && raceDeltaMs(this.raceTimer, prevSplit) < 0;
          this.sound.playChime(false, ahead);
          this.particles.spawnStarBurst(cp.pos, ahead ? '#46f092' : '#5ef4ff', '#ffffff');
          this.interactive.spawnPopup(
            cp.pos.x,
            cp.pos.y - 38,
            ahead ? t('hudFaster') : `CP ${cp.id}`,
            ahead ? '#46f092' : '#8ef4ff',
            1.06
          );
          this.showSplitBadge(`CP ${cp.id}`, this.raceTimer, prevSplit);
          this.checkFinishJustUnlocked(cp.pos);
          if (this.roomClient.inRoom) this.renderRoomLadder();
        }
      }

      // Finish line (enforces active multiplayer rules: All Stars / All Checkpoints!)
      if (!this.finished && dist(this.worm.pos, this.course.finishPos) <= this.course.finishRadius) {
        const lockStatus = this.getFinishLockStatus();
        if (lockStatus.locked) {
          if (this.finishBlockNoticeCooldown <= 0) {
            this.finishBlockNoticeCooldown = 1.8;
            this.sound.playUiClick();
            const reasons: string[] = [];
            if (lockStatus.missingStars > 0) {
              reasons.push(t('toastFinishBlockedStars', { n: lockStatus.missingStars }));
            }
            if (lockStatus.missingCps > 0) {
              reasons.push(t('toastFinishBlockedCp', { n: lockStatus.missingCps }));
            }
            this.interactive.spawnPopup(
              this.course.finishPos.x,
              this.course.finishPos.y - 48,
              t('popFinishLocked'),
              '#ff9666',
              1.12
            );
            this.showToast(t('toastFinishBlockedFull', { reasons: reasons.join(' · ') }), 2200);
          }
        } else {
          this.finished = true;
          this.timerRunning = false;
          this.elCornerKeys.classList.remove('racing');
          this.syncProgressTrack();
          this.ghostRecorder.capture(this.raceTimer, this.worm, true);

          const starsGot = this.interactive.collectedStarsCount;
          const totalStars = this.interactive.totalStarsCount;
          const previousFrames = this.record.ghostFrames;
          const submitFrames = this.ghostRecorder.getFrames();
          const result = this.storage.saveCompletion(
            this.course.id,
            this.raceTimer,
            this.currentSplits,
            this.course.medals,
            submitFrames,
            starsGot,
            totalStars,
            this.falls
          );
          this.record = result.record;
          this.syncCourseHudMeta();
          this.updateTitleStats();

          this.sound.duckBgm(1.65);
          this.sound.playChime(true, result.isNewPb);
          this.particles.spawnConfetti(
            this.course.finishPos,
            result.isNewPb || result.medalEarned === 'gold'
          );
          const nextMeta =
            this.activeSource.kind === 'official'
              ? getNextOfficialCourse(this.course.id)
              : null;
          const rivalSummary =
            this.activeRival && this.activeRival.entry.courseId === this.course.id
              ? {
                  rankNumber: this.activeRival.rankNumber,
                  nickname: this.activeRival.entry.nickname,
                  timeSec: this.activeRival.entry.timeSec,
                }
              : null;
          const finishCourseId = this.course.id;
          const finishTime = this.raceTimer;

          // A warmup, or an arrival after the room's time limit, still earns a
          // personal result. Only the server assigns places for the current race.
          const room = this.roomClient.room;
          const sessionPlayerId = this.roomClient.sessionPlayerId;
          const inRace = room?.phase === 'racing' && room.courseId === finishCourseId &&
            this.activeRaceStartMs !== null && this.activeRaceStartMs === room.raceStartAtMs &&
            room.players.some(p => p.playerId === sessionPlayerId && !p.finished);
          if (inRace) {
            this.roomClient.sendPlayerFinish(finishTime, starsGot, this.falls);
          }

          const roomMatch = room
            ? { room, sessionPlayerId, isHost: this.roomClient.isHost, personalOnly: !inRace }
            : null;

          const boardAvailable = this.activeSource.kind === 'official' && !this.leaderboardClient.unavailableReason?.();
          const runId = this.finishModal.show({
            course: this.course,
            currentFrames: submitFrames,
            previousFrames,
            boardAvailable,
            finishTimeSec: finishTime,
            medalEarned: result.medalEarned,
            rankEarned: result.rankEarned,
            starsCollected: starsGot,
            totalStars,
            falls: this.falls,
            prevBestSec: result.prevBestSec,
            currentSplits: this.currentSplits,
            prevSplits: result.prevSplits,
            hasGhostSaved: this.record.ghostFrames.length >= 2,
            nextCourseId: nextMeta?.id ?? null,
            nextCourseName: nextMeta
              ? tCourseDisplayTitle(nextMeta.id, nextMeta.code, `${nextMeta.code} · ${nextMeta.name}`)
              : null,
            playerNickname: this.profile.nickname,
            rivalChallenge: rivalSummary,
            roomMatch,
          });

          // Official runs and their existing 30 Hz ghosts use the platform board.
          if (boardAvailable) {
            void this.leaderboardClient
              .submitRun(finishCourseId, {
                playerId: this.profile.playerId,
                nickname: this.profile.nickname,
                colorHex: this.profile.colorHex,
                timeSec: finishTime,
                medal: result.medalEarned,
                rank: result.rankEarned,
                stars: starsGot,
                totalStars,
                falls: this.falls,
                splits: this.currentSplits,
                ghostFrames: submitFrames,
              })
              .then(resp => this.finishModal.updateOnlineRank(runId, resp?.accepted
                ? { online: true, rank: resp.rank, totalPlayers: resp.totalPlayers }
                : { online: false }))
              .catch(() => this.finishModal.updateOnlineRank(runId, { online: false }));
          }
        }
      }
    }

    if (this.timerRunning && !this.finished) {
      this.ghostRecorder.capture(this.raceTimer, this.worm);
    }

    for (let i = this.grenades.length - 1; i >= 0; i--) {
      const g = this.grenades[i];
      g.step(dt, this.course.terrain, this.config, {
        onBounce: (pos, speed) => {
          this.sound.playGrenadeBounce(speed);
          this.particles.spawnHookSparks(pos, TerrainMat.Dirt);
        },
        onFuseTick: (secLeft) => {
          this.sound.playGrenadeTick(secLeft);
        },
        onSplash: (pos) => {
          const theme = BIOME_THEMES[this.course.biome];
          const spd = Math.max(120, Math.hypot(g.vel.x, g.vel.y));
          this.water.splash(pos.x, spd * 0.7, 3, true);
          this.sound.playWaterSplash(spd * 0.75);
          this.particles.spawnWaterSplash(pos, spd * 0.75, theme);
        },
        onExplode: (pos, radius, destroyed) => {
          this.appliedCraterIds.add(g.id);
          if (this.roomClient.inRoom) {
            this.roomClient.sendGrenadeExplode(g.id, pos.x, pos.y, radius);
          }
          this.sound.playExplosion();
          this.particles.spawnExplosion(pos, radius);
          this.camera.addShake(12);
          this.hitStopTimer = 0.024;
          if (destroyed > 0) {
            this.renderer.markTerrainDirty();
            if (destroyed >= 40) {
              this.interactive.spawnPopup(
                pos.x,
                pos.y - 24,
                t('popBlastShortcut'),
                '#ff9460',
                1.1
              );
            }
          }
          if (this.worm.rope.detachIfAnchorDestroyed(this.course.terrain)) {
            this.sound.playRopeDetach();
            this.worm.locomotion = 'rope_roll';
          }
          const d = dist(this.worm.pos, pos);
          const blastReach = radius * 2.4;
          if (d < blastReach && d > 1) {
            const strength = (1 - d / blastReach) * 380;
            const nx = (this.worm.pos.x - pos.x) / d;
            const ny = (this.worm.pos.y - pos.y) / d;
            this.worm.vel.x += nx * strength;
            this.worm.vel.y += ny * strength - 75;
            this.worm.triggerJellyWobble(0.45, Math.atan2(ny, nx));
            if (this.worm.locomotion === 'ground') {
              this.worm.locomotion = 'rope_roll';
            }
          }
        },
      });
      if (!g.alive) {
        this.grenades.splice(i, 1);
      }
    }

    this.water.update(dt, this.simTime, this.course.waterfalls);
    this.waterfallMistTimer += dt;
    if (this.waterfallMistTimer >= 0.095) {
      this.waterfallMistTimer = 0;
      const theme = BIOME_THEMES[this.course.biome];
      for (const wf of this.course.waterfalls) {
        this.particles.spawnWaterfallMist(wf.x, this.course.terrain.waterLevel, wf.width, theme);
      }
    }

    if (this.isTouchDevice) {
      this.touchControls.syncContext(
        this.worm.rope.state === 'attached',
        this.isGrenadeAllowed(),
        false,
        this.keyBindings.getRopeControlMode()
      );
    }

    this.particles.update(dt, this.course.terrain);

    // Stream compact 30Hz binary racer state (P2P UDP fast-path + WS fallback, immediate flush on rope/teleport transitions)
    if (this.roomClient.inRoom) {
      const rope = this.worm.rope;
      const wireRopeState: WireRopeState =
        rope.state === 'shooting'
          ? 1
          : rope.state === 'attached'
            ? 2
            : rope.state === 'retracting'
              ? 3
              : 0;
      const pointsFlat: number[] = [];
      if (wireRopeState === 2 && rope.anchors.length > 0) {
        for (const anc of rope.anchors) {
          pointsFlat.push(Math.round(anc.pos.x * 10) / 10, Math.round(anc.pos.y * 10) / 10);
        }
      } else if (wireRopeState === 1 || wireRopeState === 3) {
        pointsFlat.push(Math.round(rope.tipPos.x * 10) / 10, Math.round(rope.tipPos.y * 10) / 10);
      }
      const prog = this.finished ? 1 : this.computeLocalProgress();
      const anchorCount = pointsFlat.length;
      const movedJump = Math.hypot(
        this.worm.pos.x - this.lastNetSentX,
        this.worm.pos.y - this.lastNetSentY
      );
      const urgentEvent =
        wireRopeState !== this.lastNetRopeState ||
        anchorCount !== this.lastNetAnchorCount ||
        movedJump > 140;
      const sent = this.roomClient.sendPlayerState(
        {
          x: this.worm.pos.x,
          y: this.worm.pos.y,
          vx: this.worm.vel.x,
          vy: this.worm.vel.y,
          f: this.worm.facing,
          r: this.worm.locomotion === 'rope_roll' || this.worm.isBackflipping ? 1 : 0,
          a: this.worm.spinAngle,
          cp: this.activeCheckpointId,
          prog,
          rs: wireRopeState,
          p: pointsFlat.length >= 2 ? pointsFlat : undefined,
        },
        urgentEvent
      );
      if (sent) {
        this.lastNetRopeState = wireRopeState;
        this.lastNetAnchorCount = anchorCount;
        this.lastNetSentX = this.worm.pos.x;
        this.lastNetSentY = this.worm.pos.y;
      }

      const localRoomPlayer = this.roomClient.room?.players.find(
        (p) => p.playerId === this.roomClient.sessionPlayerId
      );
      if (localRoomPlayer && !localRoomPlayer.finished) {
        localRoomPlayer.checkpointId = Math.max(localRoomPlayer.checkpointId, this.activeCheckpointId);
        localRoomPlayer.progress = prog;
      }

      this.roomLadderTimer += dt;
      if (this.roomLadderTimer >= 0.2) {
        this.roomLadderTimer = 0;
        this.renderRoomLadder();
      }
    }
  }

  private render(frameDt: number): void {
    // Advance remote racer interpolation once per display frame for zero fixed-step aliasing
    if (this.roomClient.inRoom) {
      this.roomClient.stepRemoteInterpolation(frameDt);
    }

    const viewW = this.canvas.clientWidth;
    const viewH = this.canvas.clientHeight;

    this.camera.update(
      frameDt,
      this.worm.pos,
      this.worm.vel,
      this.course.terrain.width,
      this.course.terrain.height,
      viewW,
      viewH,
      this.inTitleScreen
    );
    if (this.course.sky && this.isTouchDevice && !this.inTitleScreen) {
      this.camera.keepClearOfControls(this.worm.pos, viewW, viewH, this.safeInsets);
    }

    // Strictly single-ghost mode (hidden during live multiplayer rooms so screen shows live racers cleanly!)
    const ghosts: GhostRenderItem[] = [];
    if (
      !this.inTitleScreen &&
      !this.roomClient.inRoom &&
      this.showGhost &&
      (this.timerRunning || this.finished)
    ) {
      if (
        this.activeRival &&
        this.activeRival.entry.courseId === this.course.id &&
        this.rivalGhostPlayer.hasGhost()
      ) {
        const rivalSample = this.rivalGhostPlayer.sampleAt(this.raceTimer);
        if (rivalSample) {
          ghosts.push({
            sample: rivalSample,
            label: `#${this.activeRival.rankNumber} ${this.activeRival.entry.nickname}`,
            accentHex: this.activeRival.entry.colorHex,
            isRival: true,
            isChampion: this.activeRival.rankNumber === 1,
          });
        }
      } else if (this.ghostPlayer.hasGhost()) {
        const pbSample = this.ghostPlayer.sampleAt(this.raceTimer);
        if (pbSample) {
          ghosts.push({
            sample: pbSample,
            label: 'PB',
            accentHex: '#4ee3ff',
            isRival: false,
          });
        }
      }
    }

    const nowWallMs = Date.now();
    this.pruneExpiredNudges(nowWallMs);

    const remoteRacers: RemoteRacerRenderItem[] = [];
    if (!this.inTitleScreen && this.roomClient.inRoom && this.roomClient.room) {
      for (const p of this.roomClient.room.players) {
        if (p.playerId === this.roomClient.sessionPlayerId) continue;
        const r = this.roomClient.remoteRacers.get(p.playerId);
        remoteRacers.push({
          pos: r ? r.pos : this.course.spawn,
          facing: r ? r.facing : this.course.spawnFacing,
          isRolling: r ? r.isRolling : false,
          spinAngle: r ? r.spinAngle : 0,
          anchors: r ? r.anchors : [],
          ropeState: r ? r.ropeState : 0,
          ropeTip: r ? r.ropeTip : null,
          nickname: p.nickname,
          colorHex: p.colorHex,
          place: p.place,
          finished: p.finished,
          speechBubble: this.sampleSpeechBubble(p.playerId, nowWallMs),
          nudgedPulse: this.sampleNudgedPulse(p.playerId, nowWallMs),
        });
      }
    }

    const heroSpeechBubble =
      !this.inTitleScreen && this.roomClient.inRoom
        ? this.sampleSpeechBubble(this.roomClient.sessionPlayerId, nowWallMs)
        : null;

    // In a multiplayer room, use our server-assigned unique headband color so every Mochi is distinct!
    let heroHeadbandHex = this.profile.colorHex;
    let heroHeadbandDarkHex = this.profile.colorDarkHex;
    if (this.roomClient.inRoom && this.roomClient.room) {
      const meInRoom = this.roomClient.room.players.find(
        (p) => p.playerId === this.roomClient.sessionPlayerId
      );
      if (meInRoom) {
        const preset = getHeadbandColorPreset(meInRoom.colorHex);
        heroHeadbandHex = preset.hex;
        heroHeadbandDarkHex = preset.darkHex;
      }
    }

    const finishLock = this.getFinishLockStatus();

    this.renderer.render({
      course: this.course,
      worm: this.worm,
      ghosts,
      remoteRacers,
      heroHeadbandHex,
      heroHeadbandDarkHex,
      heroSpeechBubble,
      interactive: this.interactive,
      grenades: this.grenades,
      particles: this.particles,
      water: this.water,
      camera: this.camera,
      timeSec: this.simTime,
      activeCheckpointId: this.activeCheckpointId,
      visitedCheckpointIds: this.visitedCheckpointIds,
      finished: this.finished,
      timerRunning: this.timerRunning,
      showDebug: this.showDebug,
      showMinimap: !this.inTitleScreen && !(this.course.sky && this.compactLayout && viewH > viewW &&
        !this.elStageIntro.classList.contains('hidden')),
      compactMobile: this.compactLayout,
      safeInsets: this.safeInsets,
      ropePrompt: this.ropePrompt,
      maxRopeLength: this.config.maxRopeLength,
      multiplayerRoomCode: this.roomClient.room?.code ?? null,
      multiplayerMapBadge: this.roomClient.inRoom ? t('hudMpMapBadge') : null,
      allowGrenades: this.isGrenadeAllowed(),
      finishLockLabel: finishLock.badgeText,
    });

    if (this.inTitleScreen) return;

    const mask = raceMask(this.worm, this.camera, this.renderer.frameShake, viewW, viewH, this.safeInsets.top);
    if (this.lastReadoutMask !== mask) {
      this.elReadouts.style.maskImage = mask;
      this.lastReadoutMask = mask;
    }

    // Keep the live clock steady. Only replace the medal when the threshold changes.
    const raceTime = this.raceTimer;
    const m = this.course.medals;
    const clock = formatRaceTime(raceTime);
    if (this.elTimer.textContent !== clock) this.elTimer.textContent = clock;

    const pace = evaluateMedal(raceTime, m);
    const paceTier = pace === 'none' ? 'free' : pace;

    if (paceTier !== this.lastPaceTier) {
      this.lastPaceTier = paceTier;
      if (paceTier === 'gold') {
        this.elTimer.className = 'timer-display mono pace-gold';
        this.elNextMedal.className = 'medal-pace-target';
        this.elNextMedalIcon.innerHTML = renderMedalSvg('gold', 24);
        this.elNextMedalTime.textContent = formatRaceTime(m.gold);
      } else if (paceTier === 'silver') {
        this.elTimer.className = 'timer-display mono pace-silver';
        this.elNextMedal.className = 'medal-pace-target tier-silver';
        this.elNextMedalIcon.innerHTML = renderMedalSvg('silver', 24);
        this.elNextMedalTime.textContent = formatRaceTime(m.silver);
      } else if (paceTier === 'bronze') {
        this.elTimer.className = 'timer-display mono pace-bronze';
        this.elNextMedal.className = 'medal-pace-target tier-bronze';
        this.elNextMedalIcon.innerHTML = renderMedalSvg('bronze', 24);
        this.elNextMedalTime.textContent = formatRaceTime(m.bronze);
      } else {
        this.elTimer.className = 'timer-display mono';
        this.elNextMedal.className = 'medal-pace-target tier-free';
        this.elNextMedalIcon.innerHTML = renderMedalSvg('none', 22);
        this.elNextMedalTime.textContent = t('hudFreeFinish');
      }
    }

    // Compact speed readout in the top strip
    const speed = Math.round(Math.hypot(this.worm.vel.x, this.worm.vel.y));
    if (this.elSpeed.textContent !== String(speed)) this.elSpeed.textContent = String(speed);
    const pct = Math.min(100, Math.round((speed / this.config.maxSpeed) * 100));
    this.elSpeedFill.style.transform = `scaleX(${pct / 100})`;

    const isHot = speed >= 460;
    const isIdle = speed < 110;
    this.elFlowBar.classList.toggle('flow-hot', isHot);
    this.elFlowBar.classList.toggle('flow-idle', isIdle);

    if (isHot) {
      this.elState.textContent = 'FLOW!';
      this.elState.className = 'flow-mode-label state-hot';
    } else {
      this.elState.textContent = getStateLabel(this.worm.locomotion);
      this.elState.className =
        this.worm.locomotion === 'rope' ? 'flow-mode-label state-rope' : 'flow-mode-label';
    }
  }

  private showToast(msg: string, durationMs = 2200): void {
    this.elToast.textContent = msg;
    this.elToast.classList.remove('hidden');
    if (this.toastTimer !== null) {
      window.clearTimeout(this.toastTimer);
    }
    this.toastTimer = window.setTimeout(() => {
      this.elToast.classList.add('hidden');
      this.toastTimer = null;
    }, durationMs);
  }
}

new MochiRopeApp();
