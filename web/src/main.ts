import './styles/main.css';
import { benchAudio } from './audio/benchAudio';
import { androidBridge } from './bridge/androidBridge';
import {
  DIFFICULTY_META,
  FULL_BUILD_PINOUT_ROWS,
  getLevelById,
  LEVELS,
  SHOP_CATEGORY_LABELS,
  SHOP_ITEMS,
  type LevelDef,
  type LevelDifficulty,
  type LevelSessionTelemetry,
  type ShopCategory,
} from './game/levels';
import {
  areAllExercisesCompleted,
  getCompletedExerciseCount,
  getTechnicianRank,
  isLevelUnlocked,
  loadProgress,
  purchaseOrEquipShopItem,
  recordExamResult,
  recordLevelCompletion,
  saveProgress,
  type PlayerProgress,
} from './game/progression';
import { getNextWireHint } from './game/wireHints';
import { measureWithMultimeter, runContinuityCheck, simulateCircuit } from './sim/circuitEngine';
import {
  createDefaultBetaflightConfig,
  FC_BOARD_LIST,
  FC_BOARD_PROFILES,
  getEffectivePadLabel,
  getPackFullVoltage,
  getPadFunctionNote,
  getRecommendedWireGauge,
  GPS_MODULE_LIST,
  GPS_MODULE_PROFILES,
  PAD_BY_ID,
  WIRE_COLOR_HEX,
  WIRE_COLOR_LABELS,
  WIRE_GAUGE_META,
} from './sim/hardwareCatalog';
import type {
  BetaflightConfig,
  FcBoardId,
  GpsModuleId,
  HardwareSelection,
  MultimeterDialMode,
  MultimeterReading,
  PackCells,
  RadioTxState,
  SimulationReport,
  SmokeStopperMode,
  Vec3,
  Wire,
  WireColor,
  WireGauge,
} from './sim/types';
import {
  DroneWorkbench3D,
  type BenchToolMode,
  type ViewLayout,
} from './scene/DroneWorkbench3D';

/* App — Main interactive workbench controller
   Owns active level/exam session, Tap-to-Route waypoints, AWG gauges, 4S/6S LiPo + 1000µF Cap,
   Betaflight Configurator companion, UNI-T UT136B+ digital multimeter with 3D +/- probes,
   selectable 1A/2A/OFF Smoke Stopper, RC Radio Transmitter, CW/CCW indicators, 9g servo, and shop. */

const WIRE_COLORS: WireColor[] = ['red', 'black', 'yellow', 'green', 'blue', 'white', 'orange'];
const VTX_SA_PRESETS = ['R1 · 25mW', 'R4 · 200mW', 'R8 · 800mW'];
type BfTabId = 'ports' | 'receiver' | 'motors' | 'modes';

class DronePlayApp {
  private workbench: DroneWorkbench3D;
  private progress: PlayerProgress = loadProgress();
  private activeLevel: LevelDef = LEVELS[0];
  private wires: Wire[] = [];
  private undoStack: Wire[][] = [];
  private wireCounter = 1;

  private toolMode: BenchToolMode = 'wire';
  private selectedColor: WireColor = 'red';
  private selectedAwg: WireGauge = 12;
  private activeFromPadId: string | null = null;
  private activeWaypoints: Vec3[] = [];
  private selectedWireId: string | null = null;

  private powered = false;
  private packCells: PackCells = this.progress.selectedPackCells ?? 4;
  private smokeStopperMode: SmokeStopperMode = '2a';
  private betaflightConfig: BetaflightConfig = createDefaultBetaflightConfig(
    this.progress.selectedFcBoardId,
    true,
  );
  private activeBfTab: BfTabId = 'ports';

  // Blind Certification Exam state
  private examStartMs = 0;
  private examElapsedSec = 0;
  private examMistakes = 0;
  private examTimerInterval: number | null = null;

  // UNI-T UT136B+ Digital Multimeter state
  private meterOpen = false;
  private meterMinimized = false;
  private meterDial: MultimeterDialMode = 'CONT';
  private meterHold = false;
  private meterBacklight = false;
  private meterRedPadId: string | null = null;
  private meterBlackPadId: string | null = null;
  private meterActiveSlot: 'red' | 'black' = 'red';
  private meterHeldReading: MultimeterReading | null = null;
  private meterPos: { x: number; y: number } | null = null;
  private meterDragState: { pointerId: number; offsetX: number; offsetY: number } | null = null;

  private txState: RadioTxState = {
    bound: false,
    armed: false,
    throttlePct: 0,
    vtxPresetLabel: VTX_SA_PRESETS[0],
  };
  private txVtxPresetIdx = 0;
  private telemetry: LevelSessionTelemetry = {
    continuityChecked: false,
    hadMagicSmoke: false,
    smokeStopperProtected: false,
    txThrottleTested: false,
    txVtxChanged: false,
    txServoMoved: false,
  };
  private levelCompletedShown = false;
  private panelCollapsed = false;
  private toastTimer: number | null = null;
  private activeLevelFilter: 'all' | LevelDifficulty = 'all';
  private activeShopFilter: 'all' | ShopCategory = 'all';
  private servoSweepEnabled = true;
  private servoAngleDeg = 0;

  // Cached DOM references
  private elLevelLabel = document.getElementById('hud-level-label')!;
  private elBoardLabel = document.getElementById('hud-board-label')!;
  private btnBetaflight = document.getElementById('btn-betaflight')!;
  private elProgressChip = document.getElementById('hud-progress-chip')!;
  private elCoins = document.getElementById('hud-coins')!;
  private elRank = document.getElementById('hud-rank')!;
  private elMissionTitle = document.getElementById('mission-title')!;
  private elMissionSubtitle = document.getElementById('mission-subtitle')!;
  private elMissionBody = document.getElementById('mission-body')!;
  private elCompactState = document.getElementById('compact-state-pill')!;
  private elExamHudBar = document.getElementById('exam-hud-bar')!;
  private elExamTimer = document.getElementById('exam-timer')!;
  private elExamScore = document.getElementById('exam-score')!;
  private btnPackToggle = document.getElementById('btn-pack-toggle')!;
  private elTelePackLabel = document.getElementById('tele-pack-label')!;
  private elTeleVolts = document.getElementById('tele-volts')!;
  private elTeleAmps = document.getElementById('tele-amps')!;
  private elTeleState = document.getElementById('tele-state')!;
  private elBfQuickBar = document.getElementById('bf-quick-bar')!;
  private elMotorDirBar = document.getElementById('motor-dir-bar')!;
  private elTxBar = document.getElementById('tx-control-bar')!;
  private elTxLinkBadge = document.getElementById('tx-link-badge')!;
  private btnTxBind = document.getElementById('btn-tx-bind') as HTMLButtonElement;
  private btnTxArm = document.getElementById('btn-tx-arm') as HTMLButtonElement;
  private btnTxVtx = document.getElementById('btn-tx-vtx') as HTMLButtonElement;
  private elTxThrottleRow = document.getElementById('tx-throttle-row')!;
  private elTxThrottleSlider = document.getElementById('tx-throttle-slider') as HTMLInputElement;
  private elTxThrottleVal = document.getElementById('tx-throttle-val')!;
  private elTxAuxRow = document.getElementById('tx-aux-row')!;
  private elTxAuxSlider = document.getElementById('tx-aux-slider') as HTMLInputElement;
  private elTxAuxVal = document.getElementById('tx-aux-val')!;
  private elRefSheetBar = document.getElementById('ref-sheet-bar')!;
  private elServoBar = document.getElementById('servo-control-bar')!;
  private btnServoSweep = document.getElementById('btn-servo-sweep') as HTMLButtonElement;
  private elServoSlider = document.getElementById('servo-angle-slider') as HTMLInputElement;
  private elServoDegVal = document.getElementById('servo-deg-val')!;
  private elContinuityBanner = document.getElementById('continuity-banner')!;
  private elProbeBanner = document.getElementById('probe-banner')!;
  private elFaultSection = document.getElementById('fault-section')!;
  private elFaultList = document.getElementById('fault-list')!;
  private elObjectiveList = document.getElementById('objective-list')!;
  private btnHint = document.getElementById('btn-hint')!;
  private elHintBox = document.getElementById('hint-box')!;
  private elRealWorldTip = document.getElementById('real-world-tip')!;
  private elRouteBar = document.getElementById('route-bar')!;
  private elRouteStatus = document.getElementById('route-status-text')!;
  private elToast = document.getElementById('bench-toast')!;

  // UNI-T UT136B+ DOM references (Full + Minimized Mini-LCD)
  private elUtDock = document.getElementById('ut136b-dock')!;
  private elUtFullHolster = document.getElementById('ut-full-holster')!;
  private elUtMiniBar = document.getElementById('ut-mini-bar')!;
  private elUtMiniLcd = document.getElementById('ut-mini-lcd')!;
  private elUtMiniMode = document.getElementById('ut-mini-mode')!;
  private elUtMiniValue = document.getElementById('ut-mini-value')!;
  private elUtMiniUnit = document.getElementById('ut-mini-unit')!;
  private btnUtMiniVdc = document.getElementById('btn-ut-mini-vdc')!;
  private btnUtMiniCont = document.getElementById('btn-ut-mini-cont')!;
  private btnUtMiniRed = document.getElementById('btn-ut-mini-red')!;
  private btnUtMiniBlack = document.getElementById('btn-ut-mini-black')!;
  private elUtMiniRedLabel = document.getElementById('ut-mini-red-label')!;
  private elUtMiniBlackLabel = document.getElementById('ut-mini-black-label')!;
  private elUtLcd = document.getElementById('ut-lcd')!;
  private elUtLcdMode = document.getElementById('ut-lcd-mode')!;
  private elUtLcdHold = document.getElementById('ut-lcd-hold')!;
  private elUtLcdValue = document.getElementById('ut-lcd-value')!;
  private elUtLcdUnit = document.getElementById('ut-lcd-unit')!;
  private btnUtProbeRed = document.getElementById('btn-ut-probe-red')!;
  private btnUtProbeBlack = document.getElementById('btn-ut-probe-black')!;
  private elUtRedPadLabel = document.getElementById('ut-red-pad-label')!;
  private elUtBlackPadLabel = document.getElementById('ut-black-pad-label')!;
  private elUtDetailMsg = document.getElementById('ut-detail-msg')!;
  private btnMeterToggle = document.getElementById('btn-continuity')!;
  private elMeterBtnLabel = document.getElementById('meter-btn-label')!;

  private btnPower = document.getElementById('btn-power')!;
  private elPowerKicker = document.getElementById('power-kicker')!;
  private elPowerLabel = document.getElementById('power-label')!;
  private btnSmokeStopper = document.getElementById('btn-smoke-stopper')!;
  private elStopperLabel = document.getElementById('stopper-label')!;

  private modalBackdrop = document.getElementById('modal-backdrop')!;
  private modalBoards = document.getElementById('modal-boards')!;
  private modalBetaflight = document.getElementById('modal-betaflight')!;
  private modalLevels = document.getElementById('modal-levels')!;
  private modalReference = document.getElementById('modal-reference')!;
  private modalShop = document.getElementById('modal-shop')!;
  private modalComplete = document.getElementById('modal-complete')!;

  constructor() {
    const viewport = document.getElementById('viewport-canvas')!;
    this.workbench = new DroneWorkbench3D(viewport, {
      onPadTap: (padId) => this.handlePadTap(padId),
      onWireTap: (wireId) => this.handleWireTap(wireId),
      onBenchWaypointTap: (point) => this.handleBenchWaypointTap(point),
      onEmptyTap: () => this.clearSelection(),
      onMeterProbeTap: (slot) => this.selectMeterProbeSlot(slot),
    });

    window.__dronePlaySetPaused = (paused: boolean) => {
      this.workbench.setPaused(paused);
    };
    document.addEventListener('visibilitychange', () => {
      this.workbench.setPaused(document.hidden);
    });
    window.addEventListener('resize', () => this.clampMeterPosition());

    // Auto-collapse mission panel on portrait OR compact landscape phones so the 3D workbench gets max room
    if (window.innerWidth <= 680 || window.innerHeight <= 560) {
      this.setPanelCollapsed(true);
    }

    this.buildColorSwatches();
    this.bindUiEvents();
    this.applyHardwareSelection();
    this.applyShopCosmetics();
    this.loadLevel(LEVELS[0].id);
  }

  private get smokeStopperEnabled(): boolean {
    return this.smokeStopperMode !== 'off';
  }

  private getSimOptions() {
    return {
      powered: this.powered,
      smokeStopperEnabled: this.smokeStopperEnabled,
      smokeStopperMode: this.smokeStopperMode,
      packCells: this.packCells,
      betaflightConfig: this.betaflightConfig,
      hardware: this.getHardwareSelection(),
      txState: this.txState,
    };
  }

  private getHardwareSelection(): HardwareSelection {
    return {
      fcBoardId: this.progress.selectedFcBoardId,
      gpsModuleId: this.progress.selectedGpsModuleId,
    };
  }

  private padLabel(padId: string): string {
    return getEffectivePadLabel(padId, this.getHardwareSelection());
  }

  private setPanelCollapsed(collapsed: boolean): void {
    this.panelCollapsed = collapsed;
    this.elMissionBody.classList.toggle('hidden', collapsed);
    document.getElementById('btn-toggle-panel')!.textContent = collapsed ? '+' : '−';
  }

  private buildColorSwatches(): void {
    const container = document.getElementById('color-swatches')!;
    container.innerHTML = '';
    for (const color of WIRE_COLORS) {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = `swatch-btn${color === this.selectedColor ? ' active' : ''}`;
      btn.style.backgroundColor = WIRE_COLOR_HEX[color];
      btn.dataset.color = color;
      btn.title = WIRE_COLOR_LABELS[color];
      btn.setAttribute('aria-label', WIRE_COLOR_LABELS[color]);
      btn.addEventListener('click', () => this.selectWireColor(color));
      container.appendChild(btn);
    }
  }

  private selectWireColor(color: WireColor): void {
    this.selectedColor = color;
    const buttons = document.querySelectorAll<HTMLButtonElement>('#color-swatches .swatch-btn');
    buttons.forEach((b) => b.classList.toggle('active', b.dataset.color === color));
    if (this.activeFromPadId) {
      this.workbench.setActiveRoute(this.activeFromPadId, this.activeWaypoints, color);
    }
  }

  private selectWireGauge(awg: WireGauge, silent = false): void {
    this.selectedAwg = awg;
    const buttons = document.querySelectorAll<HTMLButtonElement>('#awg-selector .awg-btn');
    buttons.forEach((b) => b.classList.toggle('active', Number(b.dataset.awg) === awg));
    if (!silent) {
      const meta = WIRE_GAUGE_META[awg];
      benchAudio.playPadSelect();
      this.showToast(`Wire Gauge: ${meta.label} (${meta.purpose})`);
    }
  }

  private bindUiEvents(): void {
    document.getElementById('btn-levels')!.addEventListener('click', () => this.openLevelsModal());
    document.getElementById('btn-boards')!.addEventListener('click', () => this.openBoardsModal());
    this.btnBetaflight.addEventListener('click', () => this.openBetaflightModal());
    document.getElementById('btn-open-bf-inline')!.addEventListener('click', () => this.openBetaflightModal());
    document.getElementById('btn-bf-save')!.addEventListener('click', () => {
      this.closeModals();
      benchAudio.playMotorBeaconChirp();
      androidBridge.hapticSuccess();
      this.showToast('Betaflight configuration saved & FC rebooted!');
      this.recomputeAndRender();
    });
    document.querySelectorAll<HTMLButtonElement>('#bf-tabs .filter-tab').forEach((btn) => {
      btn.addEventListener('click', () => {
        const tab = (btn.dataset.bfTab ?? 'ports') as BfTabId;
        this.activeBfTab = tab;
        this.renderBetaflightModalBody();
      });
    });

    this.btnPackToggle.addEventListener('click', () => this.togglePackCells());
    document.getElementById('btn-submit-exam')!.addEventListener('click', () => this.handleSubmitExam());

    document.querySelectorAll<HTMLButtonElement>('#awg-selector .awg-btn').forEach((btn) => {
      btn.addEventListener('click', () => {
        const awg = Number(btn.dataset.awg) as WireGauge;
        this.selectWireGauge(awg);
      });
    });

    document.getElementById('btn-shop')!.addEventListener('click', () => this.openShopModal());
    document.getElementById('btn-open-ref-sheet')!.addEventListener('click', () => this.openReferenceSheetModal());

    document.getElementById('btn-view-spread')!.addEventListener('click', () => this.setLayout('spread'));
    document.getElementById('btn-view-stack')!.addEventListener('click', () => this.setLayout('stack'));
    document.getElementById('btn-cam-top')!.addEventListener('click', () => {
      this.workbench.setCameraPreset('top');
      this.showToast('Top-down soldering camera');
    });

    document.getElementById('btn-beep-test')!.addEventListener('click', () => this.triggerMotorBeepDiagnostic());

    const btnMute = document.getElementById('btn-mute')!;
    btnMute.addEventListener('click', () => {
      const next = !benchAudio.isMuted();
      benchAudio.setMuted(next);
      btnMute.textContent = next ? '🔇' : '🔊';
    });

    document.getElementById('panel-header-bar')!.addEventListener('click', () => {
      this.setPanelCollapsed(!this.panelCollapsed);
    });

    document.getElementById('tool-wire')!.addEventListener('click', () => this.setToolMode('wire'));
    document.getElementById('tool-cut')!.addEventListener('click', () => this.setToolMode('cut'));
    document.getElementById('tool-probe')!.addEventListener('click', () => this.setToolMode('probe'));

    document.getElementById('btn-undo-bend')!.addEventListener('click', () => {
      if (this.activeWaypoints.length > 0) {
        this.activeWaypoints.pop();
        benchAudio.playWireCut();
        this.syncRouteOverlay();
      }
    });
    document.getElementById('btn-cancel-route')!.addEventListener('click', () => {
      this.clearSelection();
      benchAudio.playWireCut();
    });

    document.getElementById('btn-undo')!.addEventListener('click', () => this.undoWireEdit());
    document.getElementById('btn-reset-level')!.addEventListener('click', () => {
      this.loadLevel(this.activeLevel.id);
      this.showToast('Bench reset to level start');
    });

    this.btnHint.addEventListener('click', () => this.triggerGuideHint());

    // RC Radio Transmitter Controls
    this.btnTxBind.addEventListener('click', () => this.handleTxBindToggle());
    this.btnTxArm.addEventListener('click', () => this.handleTxArmToggle());
    this.btnTxVtx.addEventListener('click', () => this.handleTxVtxCycle());
    this.elTxThrottleSlider.addEventListener('input', () => this.handleTxThrottleInput());
    this.elTxAuxSlider.addEventListener('input', () => this.handleTxAuxInput());

    this.btnServoSweep.addEventListener('click', () => {
      this.servoSweepEnabled = !this.servoSweepEnabled;
      this.btnServoSweep.textContent = `Auto-Sweep: ${this.servoSweepEnabled ? 'ON' : 'OFF'}`;
      this.btnServoSweep.classList.toggle('active-toggle', this.servoSweepEnabled);
      this.elServoDegVal.textContent = this.servoSweepEnabled ? 'AUTO' : `${this.servoAngleDeg}°`;
      this.workbench.setServoControl(this.servoSweepEnabled, this.servoAngleDeg);
      benchAudio.playPadSelect();
    });

    this.elServoSlider.addEventListener('input', () => {
      this.servoSweepEnabled = false;
      this.servoAngleDeg = Number(this.elServoSlider.value);
      this.btnServoSweep.textContent = 'Auto-Sweep: OFF';
      this.btnServoSweep.classList.remove('active-toggle');
      this.elServoDegVal.textContent = `${this.servoAngleDeg}°`;
      this.workbench.setServoControl(false, this.servoAngleDeg);
    });
    this.btnMeterToggle.addEventListener('click', () => this.toggleMultimeter());
    document.getElementById('btn-ut-min')!.addEventListener('click', () => this.setMeterMinimized(true));
    document.getElementById('btn-ut-expand')!.addEventListener('click', () => this.setMeterMinimized(false));
    document.getElementById('btn-ut-close')!.addEventListener('click', () => this.toggleMultimeter(false));
    document.getElementById('btn-ut-mini-close')!.addEventListener('click', () => this.toggleMultimeter(false));
    this.btnUtMiniVdc.addEventListener('click', () => this.setMeterDial('VDC'));
    this.btnUtMiniCont.addEventListener('click', () => this.setMeterDial('CONT'));
    this.btnUtMiniRed.addEventListener('click', () => this.selectMeterProbeSlot('red'));
    this.btnUtMiniBlack.addEventListener('click', () => this.selectMeterProbeSlot('black'));
    this.bindMultimeterDrag(document.getElementById('ut-drag-handle')!);
    this.bindMultimeterDrag(document.getElementById('ut-mini-drag-handle')!);
    document.getElementById('btn-ut-select')!.addEventListener('click', () => this.cycleMeterSelect());
    document.getElementById('btn-ut-hold')!.addEventListener('click', () => this.toggleMeterHold());
    document.getElementById('btn-ut-bl')!.addEventListener('click', () => this.toggleMeterBacklight());

    document.getElementById('ut-dial-off')!.addEventListener('click', () => this.setMeterDial('OFF'));
    document.getElementById('ut-dial-vdc')!.addEventListener('click', () => this.setMeterDial('VDC'));
    document.getElementById('ut-dial-cont')!.addEventListener('click', () => {
      const next = this.meterDial === 'OHM' || this.meterDial === 'DIODE' ? this.meterDial : 'CONT';
      this.setMeterDial(next);
    });
    document.getElementById('ut-sub-cont')!.addEventListener('click', () => this.setMeterDial('CONT'));
    document.getElementById('ut-sub-ohm')!.addEventListener('click', () => this.setMeterDial('OHM'));
    document.getElementById('ut-sub-diode')!.addEventListener('click', () => this.setMeterDial('DIODE'));

    this.btnUtProbeRed.addEventListener('click', () => this.selectMeterProbeSlot('red'));
    this.btnUtProbeBlack.addEventListener('click', () => this.selectMeterProbeSlot('black'));
    document.getElementById('btn-ut-swap')!.addEventListener('click', () => this.swapMeterProbes());
    document.getElementById('btn-ut-quick-xt60')!.addEventListener('click', () => this.runQuickXt60Probe());
    document.getElementById('btn-ut-clear')!.addEventListener('click', () => this.clearMeterProbes());

    this.btnSmokeStopper.addEventListener('click', () => this.cycleSmokeStopper());
    this.btnPower.addEventListener('click', () => this.togglePower());

    document.querySelectorAll('.modal-close').forEach((btn) =>
      btn.addEventListener('click', () => this.closeModals()),
    );
    this.modalBackdrop.addEventListener('click', (ev) => {
      if (ev.target === this.modalBackdrop) this.closeModals();
    });
    document.getElementById('btn-complete-stay')!.addEventListener('click', () => this.closeModals());
    document.getElementById('btn-complete-next')!.addEventListener('click', () => {
      this.closeModals();
      const next = LEVELS.find((l) => l.number === this.activeLevel.number + 1);
      if (next && isLevelUnlocked(this.progress, next.id)) {
        this.loadLevel(next.id);
      } else if (!this.activeLevel.isExam && areAllExercisesCompleted(this.progress)) {
        this.loadLevel('ref-full-build');
      }
    });
  }

  private applyHardwareSelection(): void {
    const hw = this.getHardwareSelection();
    const fc = FC_BOARD_PROFILES[hw.fcBoardId];
    const gps = GPS_MODULE_PROFILES[hw.gpsModuleId];
    this.elBoardLabel.textContent = `${fc.shortName} · ${gps.shortName}`;
    this.workbench.setHardwareSelection(hw);
  }

  private setLayout(layout: ViewLayout): void {
    this.workbench.setLayout(layout);
    document.getElementById('btn-view-spread')!.classList.toggle('active', layout === 'spread');
    document.getElementById('btn-view-stack')!.classList.toggle('active', layout === 'stack');
    this.workbench.setCameraPreset('iso');
  }

  private setToolMode(mode: BenchToolMode): void {
    this.toolMode = mode;
    this.activeFromPadId = null;
    this.activeWaypoints = [];
    this.selectedWireId = null;
    this.workbench.setToolMode(mode);
    this.workbench.setSelectedWire(null);
    this.syncRouteOverlay();
    document.getElementById('tool-wire')!.classList.toggle('active', mode === 'wire');
    document.getElementById('tool-cut')!.classList.toggle('active', mode === 'cut');
    document.getElementById('tool-probe')!.classList.toggle('active', mode === 'probe');
    if (mode !== 'probe') {
      this.elProbeBanner.classList.add('hidden');
    }
    this.showToast(
      mode === 'wire'
        ? 'Wire Mode: Tap Pad A → optional mat bends → Pad B'
        : mode === 'cut'
          ? 'Cut Mode: Tap any wire in 3D to strip it'
          : 'Probe Mode: Tap any pad or wire to inspect voltage & role',
    );
  }

  private stopExamTimer(): void {
    if (this.examTimerInterval !== null) {
      window.clearInterval(this.examTimerInterval);
      this.examTimerInterval = null;
    }
  }

  private formatExamTime(sec: number): string {
    const m = Math.floor(sec / 60);
    const s = sec % 60;
    return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
  }

  private computeLiveExamScore(): number {
    const penalty = this.examMistakes * 10 + (this.telemetry.hadMagicSmoke ? 25 : 0);
    return Math.max(0, 100 - penalty);
  }

  private updateExamHudStrip(): void {
    if (!this.activeLevel.isExam) {
      this.elExamHudBar.classList.add('hidden');
      return;
    }
    this.elExamHudBar.classList.remove('hidden');
    this.elExamTimer.textContent = this.formatExamTime(this.examElapsedSec);
    this.elExamScore.textContent = `${this.computeLiveExamScore()}%`;
  }

  private setPackCells(cells: PackCells, persist = true): void {
    this.packCells = cells;
    if (persist) {
      this.progress = { ...this.progress, selectedPackCells: cells };
      saveProgress(this.progress);
    }
    this.workbench.setPackCells(cells);
    benchAudio.playMeterDialClick();
    androidBridge.hapticTick();
    this.showToast(
      cells === 6
        ? '6S LiPo (25.2V) installed — solder 1000µF 35V Low-ESR Cap on ESC!'
        : '4S LiPo (16.8V) pack installed.',
    );
    this.recomputeAndRender();
  }

  private togglePackCells(): void {
    this.setPackCells(this.packCells === 4 ? 6 : 4, true);
  }

  private loadLevel(levelId: string): void {
    this.stopExamTimer();
    this.activeLevel = getLevelById(levelId);
    this.wires = this.activeLevel.starterWires.map((w) => ({
      ...w,
      waypoints: w.waypoints ? w.waypoints.map((p) => ({ ...p })) : undefined,
    }));
    this.undoStack = [];
    this.powered = false;
    this.activeFromPadId = null;
    this.activeWaypoints = [];
    this.selectedWireId = null;
    this.levelCompletedShown = false;

    this.packCells = this.activeLevel.defaultPackCells ?? this.progress.selectedPackCells ?? 4;
    this.workbench.setPackCells(this.packCells);
    this.workbench.setBlindExamMode(Boolean(this.activeLevel.blindExam));

    this.betaflightConfig = createDefaultBetaflightConfig(
      this.progress.selectedFcBoardId,
      !this.activeLevel.initialBetaflightUnconfigured,
    );

    this.examMistakes = 0;
    this.examElapsedSec = 0;
    if (this.activeLevel.isExam) {
      this.examStartMs = Date.now();
      this.examTimerInterval = window.setInterval(() => {
        this.examElapsedSec = Math.floor((Date.now() - this.examStartMs) / 1000);
        this.updateExamHudStrip();
      }, 1000);
    }

    this.txVtxPresetIdx = 0;
    this.txState = {
      bound: false,
      armed: false,
      throttlePct: 0,
      vtxPresetLabel: VTX_SA_PRESETS[0],
    };
    this.elTxThrottleSlider.value = '0';
    this.elTxThrottleVal.textContent = '0%';
    this.elTxAuxSlider.value = '0';
    this.elTxAuxVal.textContent = '0°';
    this.telemetry = {
      continuityChecked: false,
      hadMagicSmoke: false,
      smokeStopperProtected: false,
      txThrottleTested: false,
      txVtxChanged: false,
      txServoMoved: false,
    };

    this.elContinuityBanner.classList.add('hidden');
    this.elProbeBanner.classList.add('hidden');
    this.elHintBox.classList.add('hidden');

    this.meterRedPadId = null;
    this.meterBlackPadId = null;
    this.meterActiveSlot = 'red';
    this.meterHold = false;
    this.meterHeldReading = null;

    this.workbench.setVisibleComponents(this.activeLevel.visibleComponents);
    this.workbench.setActiveRoute(null, [], this.selectedColor);
    this.workbench.setHintPads([]);
    this.workbench.setSelectedWire(null);
    this.workbench.setMultimeterProbes(null, null);
    this.workbench.setRadioThrottleSpeed(0, false);
    this.syncRouteOverlay();

    this.recomputeAndRender();
  }

  private syncRouteOverlay(): void {
    this.workbench.setActiveRoute(this.activeFromPadId, this.activeWaypoints, this.selectedColor);
    if (!this.activeFromPadId) {
      this.elRouteBar.classList.add('hidden');
      return;
    }
    const pad = PAD_BY_ID[this.activeFromPadId];
    const lbl = `${pad?.componentId.toUpperCase() ?? ''} ${this.padLabel(this.activeFromPadId)}`;
    const bends = this.activeWaypoints.length;
    this.elRouteStatus.textContent =
      bends > 0
        ? `Routing ${lbl} (${this.selectedAwg} AWG · ${bends} bend${bends > 1 ? 's' : ''}) — tap target pad`
        : `Routing ${lbl} (${this.selectedAwg} AWG) — tap mat to bend, or tap target pad`;
    this.elRouteBar.classList.remove('hidden');
  }

  private pushUndoSnapshot(): void {
    this.undoStack.push(
      this.wires.map((w) => ({
        ...w,
        waypoints: w.waypoints ? w.waypoints.map((p) => ({ ...p })) : undefined,
      })),
    );
    if (this.undoStack.length > 30) this.undoStack.shift();
  }

  private undoWireEdit(): void {
    const prev = this.undoStack.pop();
    if (!prev) {
      this.showToast('Nothing to undo');
      return;
    }
    this.wires = prev;
    this.powered = false;
    this.telemetry.continuityChecked = false;
    this.elContinuityBanner.classList.add('hidden');
    benchAudio.playWireCut();
    androidBridge.hapticTick();
    this.recomputeAndRender();
  }

  private clearSelection(): void {
    this.activeFromPadId = null;
    this.activeWaypoints = [];
    this.selectedWireId = null;
    this.workbench.setSelectedWire(null);
    this.syncRouteOverlay();
  }

  private handleBenchWaypointTap(point: Vec3): void {
    if (!this.activeFromPadId || this.toolMode !== 'wire') return;
    if (this.activeWaypoints.length >= 6) {
      this.showToast('Max 6 routing bends per wire — tap destination pad');
      return;
    }
    this.activeWaypoints.push(point);
    benchAudio.playWaypointDrop();
    androidBridge.hapticTick();
    this.syncRouteOverlay();
  }

  private handlePadTap(padId: string): void {
    const pad = PAD_BY_ID[padId];
    if (!pad) return;
    const label = this.padLabel(padId);

    if (this.toolMode === 'probe') {
      if (this.meterOpen && this.meterDial !== 'OFF') {
        this.placeMeterProbe(padId);
        return;
      }
      benchAudio.playPadSelect();
      androidBridge.hapticTick();
      const note = getPadFunctionNote(padId, this.getHardwareSelection());
      this.elProbeBanner.innerHTML = `<strong>PROBE · ${pad.componentId.toUpperCase()} ${label}</strong> (${pad.role} · max ${pad.maxVoltage}V)<br/>${note}`;
      this.elProbeBanner.classList.remove('hidden');
      this.setPanelCollapsed(false);
      return;
    }

    if (this.toolMode !== 'wire') return;

    if (!this.activeFromPadId) {
      this.activeFromPadId = padId;
      this.activeWaypoints = [];
      this.selectWireColor(pad.recommendedColor);
      this.selectWireGauge(getRecommendedWireGauge(padId), true);
      benchAudio.playPadSelect();
      androidBridge.hapticTick();
      this.syncRouteOverlay();
      return;
    }

    if (this.activeFromPadId === padId) {
      this.clearSelection();
      return;
    }

    const duplicate = this.wires.find(
      (w) =>
        (w.fromPadId === this.activeFromPadId && w.toPadId === padId) ||
        (w.fromPadId === padId && w.toPadId === this.activeFromPadId),
    );
    if (duplicate) {
      this.showToast('Wire already connects those two pads');
      this.clearSelection();
      return;
    }

    const fromLabel = this.padLabel(this.activeFromPadId);
    this.pushUndoSnapshot();
    this.wires.push({
      id: `user_w_${this.wireCounter++}`,
      fromPadId: this.activeFromPadId,
      toPadId: padId,
      color: this.selectedColor,
      awg: this.selectedAwg,
      waypoints: this.activeWaypoints.length > 0 ? this.activeWaypoints.map((p) => ({ ...p })) : undefined,
    });

    this.telemetry.continuityChecked = false;
    this.elContinuityBanner.classList.add('hidden');
    this.elHintBox.classList.add('hidden');
    this.workbench.setHintPads([]);

    this.activeFromPadId = null;
    this.activeWaypoints = [];
    this.syncRouteOverlay();

    benchAudio.playSolderSnap();
    androidBridge.hapticTick();
    this.showToast(`Soldered ${fromLabel} ↔ ${label} (${this.selectedAwg} AWG)`);
    this.recomputeAndRender();
  }

  private handleWireTap(wireId: string): void {
    const wire = this.wires.find((w) => w.id === wireId);
    if (!wire) return;

    const fromPad = PAD_BY_ID[wire.fromPadId];
    const toPad = PAD_BY_ID[wire.toPadId];
    const fromLabel = this.padLabel(wire.fromPadId);
    const toLabel = this.padLabel(wire.toPadId);

    if (this.toolMode === 'cut') {
      this.pushUndoSnapshot();
      this.wires = this.wires.filter((w) => w.id !== wireId);
      this.telemetry.continuityChecked = false;
      this.elContinuityBanner.classList.add('hidden');
      this.selectedWireId = null;
      this.workbench.setSelectedWire(null);
      benchAudio.playWireCut();
      androidBridge.hapticTick();
      this.showToast(`Cut wire ${fromLabel} ↔ ${toLabel}`);
      this.recomputeAndRender();
      return;
    }

    this.selectedWireId = wireId;
    this.workbench.setSelectedWire(wireId);
    benchAudio.playPadSelect();
    const awgTag = wire.awg ? `${wire.awg} AWG` : 'auto AWG';
    this.elProbeBanner.innerHTML = `<strong>WIRE INSPECT:</strong> ${fromPad?.componentId.toUpperCase()} ${fromLabel} ↔ ${toPad?.componentId.toUpperCase()} ${toLabel} (${wire.color}, ${awgTag}). <button id="btn-inline-cut" class="text-btn" type="button">Cut Wire</button>`;
    this.elProbeBanner.classList.remove('hidden');
    this.setPanelCollapsed(false);
    document.getElementById('btn-inline-cut')?.addEventListener('click', () => {
      if (!this.selectedWireId) return;
      const targetId = this.selectedWireId;
      this.pushUndoSnapshot();
      this.wires = this.wires.filter((w) => w.id !== targetId);
      this.telemetry.continuityChecked = false;
      this.elContinuityBanner.classList.add('hidden');
      this.elProbeBanner.classList.add('hidden');
      this.selectedWireId = null;
      this.workbench.setSelectedWire(null);
      benchAudio.playWireCut();
      androidBridge.hapticTick();
      this.recomputeAndRender();
    });
  }

  /* App — Interactive UNI-T UT136B+ Digital Multimeter (Draggable, Minimizable, Independent +/- Probes) */
  private bindMultimeterDrag(handleEl: HTMLElement): void {
    handleEl.addEventListener('pointerdown', (ev) => {
      if ((ev.target as HTMLElement | null)?.closest('button')) return;
      ev.preventDefault();
      ev.stopPropagation();
      const rect = this.elUtDock.getBoundingClientRect();
      this.meterDragState = {
        pointerId: ev.pointerId,
        offsetX: ev.clientX - rect.left,
        offsetY: ev.clientY - rect.top,
      };
      this.elUtDock.classList.add('dragging');
      handleEl.setPointerCapture(ev.pointerId);
    });

    handleEl.addEventListener('pointermove', (ev) => {
      if (!this.meterDragState || ev.pointerId !== this.meterDragState.pointerId) return;
      ev.preventDefault();
      ev.stopPropagation();
      this.applyMeterPosition(
        ev.clientX - this.meterDragState.offsetX,
        ev.clientY - this.meterDragState.offsetY,
      );
    });

    const endDrag = (ev: PointerEvent) => {
      if (!this.meterDragState || ev.pointerId !== this.meterDragState.pointerId) return;
      this.meterDragState = null;
      this.elUtDock.classList.remove('dragging');
      if (handleEl.hasPointerCapture(ev.pointerId)) {
        handleEl.releasePointerCapture(ev.pointerId);
      }
    };
    handleEl.addEventListener('pointerup', endDrag);
    handleEl.addEventListener('pointercancel', endDrag);
  }

  private applyMeterPosition(rawX: number, rawY: number): void {
    const rect = this.elUtDock.getBoundingClientRect();
    const w = rect.width || (this.meterMinimized ? 274 : 240);
    const h = rect.height || (this.meterMinimized ? 68 : 300);
    const pad = 8;
    const maxX = Math.max(pad, window.innerWidth - w - pad);
    const maxY = Math.max(pad, window.innerHeight - h - pad);
    const x = Math.round(Math.max(pad, Math.min(maxX, rawX)));
    const y = Math.round(Math.max(pad, Math.min(maxY, rawY)));
    this.meterPos = { x, y };
    this.elUtDock.style.left = `${x}px`;
    this.elUtDock.style.top = `${y}px`;
    this.elUtDock.style.right = 'auto';
    this.elUtDock.style.bottom = 'auto';
  }

  private clampMeterPosition(): void {
    if (!this.meterOpen || !this.meterPos) return;
    this.applyMeterPosition(this.meterPos.x, this.meterPos.y);
  }

  private setMeterMinimized(minimized: boolean): void {
    this.meterMinimized = minimized;
    this.elUtDock.classList.toggle('minimized', minimized);
    this.elUtFullHolster.classList.toggle('hidden', minimized);
    this.elUtMiniBar.classList.toggle('hidden', !minimized);
    benchAudio.playPadSelect();
    androidBridge.hapticTick();
    if (this.meterPos) {
      window.requestAnimationFrame(() => this.clampMeterPosition());
    }
    this.refreshMultimeterDisplay(false);
  }

  private toggleMultimeter(forceState?: boolean): void {
    const next = typeof forceState === 'boolean' ? forceState : !this.meterOpen;
    this.meterOpen = next;
    this.elUtDock.classList.toggle('hidden', !next);
    this.btnMeterToggle.classList.toggle('active-meter', next);
    this.btnMeterToggle.setAttribute('aria-pressed', String(next));
    this.elMeterBtnLabel.textContent = next ? 'Meter: ON' : 'Meter ±';

    if (next) {
      if (this.meterDial === 'OFF') {
        this.meterDial = this.powered ? 'VDC' : 'CONT';
      }
      this.setToolMode('probe');
      if (window.innerWidth <= 680 || window.innerHeight <= 560) {
        this.setPanelCollapsed(true);
      }
      this.elUtDock.classList.toggle('minimized', this.meterMinimized);
      this.elUtFullHolster.classList.toggle('hidden', this.meterMinimized);
      this.elUtMiniBar.classList.toggle('hidden', !this.meterMinimized);
      benchAudio.playMeterDialClick();
      androidBridge.hapticTick();
      this.workbench.setMultimeterProbes(
        this.meterRedPadId,
        this.meterBlackPadId,
        this.meterActiveSlot,
      );
      this.refreshMultimeterDisplay(false);
      if (this.meterPos) {
        window.requestAnimationFrame(() => this.clampMeterPosition());
      }
      this.showToast('UNI-T UT136B+ ready — drag window, minimize (−), or select +/− probe independently!');
    } else {
      this.meterHold = false;
      this.meterHeldReading = null;
      this.workbench.setMultimeterProbes(null, null, this.meterActiveSlot);
      benchAudio.playPadSelect();
    }
  }

  private setMeterDial(mode: MultimeterDialMode): void {
    this.meterDial = mode;
    this.meterHold = false;
    this.meterHeldReading = null;
    benchAudio.playMeterDialClick();
    androidBridge.hapticTick();
    if (mode === 'OFF') {
      this.workbench.setMultimeterProbes(null, null, this.meterActiveSlot);
    } else {
      this.workbench.setMultimeterProbes(
        this.meterRedPadId,
        this.meterBlackPadId,
        this.meterActiveSlot,
      );
    }
    this.refreshMultimeterDisplay(true);
  }

  private cycleMeterSelect(): void {
    if (this.meterDial === 'OFF' || this.meterDial === 'VDC') {
      this.setMeterDial('CONT');
      return;
    }
    const order: MultimeterDialMode[] = ['CONT', 'OHM', 'DIODE'];
    const idx = order.indexOf(this.meterDial);
    this.setMeterDial(order[(idx + 1) % order.length]);
  }

  private toggleMeterHold(): void {
    if (this.meterDial === 'OFF') return;
    this.meterHold = !this.meterHold;
    if (this.meterHold) {
      this.meterHeldReading = measureWithMultimeter(this.wires, {
        dialMode: this.meterDial,
        redPadId: this.meterRedPadId,
        blackPadId: this.meterBlackPadId,
        ...this.getSimOptions(),
      });
    } else {
      this.meterHeldReading = null;
    }
    benchAudio.playPadSelect();
    androidBridge.hapticTick();
    this.refreshMultimeterDisplay(false);
  }

  private toggleMeterBacklight(): void {
    this.meterBacklight = !this.meterBacklight;
    this.elUtLcd.classList.toggle('backlit', this.meterBacklight);
    this.elUtMiniLcd.classList.toggle('backlit', this.meterBacklight);
    document.getElementById('btn-ut-bl')!.classList.toggle('active-key', this.meterBacklight);
    benchAudio.playPadSelect();
  }

  private selectMeterProbeSlot(slot: 'red' | 'black'): void {
    this.meterActiveSlot = slot;
    if (this.toolMode !== 'probe') {
      this.setToolMode('probe');
    }
    this.workbench.setMultimeterProbes(this.meterRedPadId, this.meterBlackPadId, slot);
    benchAudio.playPadSelect();
    androidBridge.hapticTick();
    this.refreshMultimeterDisplay(false);
    this.showToast(
      slot === 'red'
        ? '+ RED probe selected — tap pads to move + RED independently'
        : '− BLK probe selected — tap pads to move − BLK independently',
    );
  }

  private placeMeterProbe(padId: string): void {
    // Independent probe control: auto-advance ONLY if the opposite lead isn't placed yet.
    // Once both leads are placed, the selected probe (+ or -) stays locked so you can walk one lead across pads!
    if (this.meterActiveSlot === 'red') {
      this.meterRedPadId = padId;
      if (this.meterBlackPadId === null) {
        this.meterActiveSlot = 'black';
      }
    } else {
      this.meterBlackPadId = padId;
      if (this.meterRedPadId === null) {
        this.meterActiveSlot = 'red';
      }
    }
    this.meterHold = false;
    this.meterHeldReading = null;
    this.workbench.setMultimeterProbes(
      this.meterRedPadId,
      this.meterBlackPadId,
      this.meterActiveSlot,
    );
    androidBridge.hapticTick();
    this.refreshMultimeterDisplay(true);
  }

  private swapMeterProbes(): void {
    const tmp = this.meterRedPadId;
    this.meterRedPadId = this.meterBlackPadId;
    this.meterBlackPadId = tmp;
    this.meterHold = false;
    this.meterHeldReading = null;
    this.workbench.setMultimeterProbes(
      this.meterRedPadId,
      this.meterBlackPadId,
      this.meterActiveSlot,
    );
    benchAudio.playMeterDialClick();
    androidBridge.hapticTick();
    this.refreshMultimeterDisplay(true);
  }

  private clearMeterProbes(): void {
    this.meterRedPadId = null;
    this.meterBlackPadId = null;
    this.meterActiveSlot = 'red';
    this.meterHold = false;
    this.meterHeldReading = null;
    this.workbench.setMultimeterProbes(null, null, 'red');
    benchAudio.playWireCut();
    this.refreshMultimeterDisplay(false);
  }

  private runQuickXt60Probe(): void {
    this.meterRedPadId = 'esc:bat_pos';
    this.meterBlackPadId = 'esc:bat_neg';
    this.meterActiveSlot = 'red';
    this.meterHold = false;
    this.meterHeldReading = null;
    this.meterDial = this.powered ? 'VDC' : 'CONT';
    this.workbench.setMultimeterProbes(this.meterRedPadId, this.meterBlackPadId, 'red');

    if (!this.powered) {
      const res = runContinuityCheck(this.wires);
      this.telemetry.continuityChecked = res.passed;
      this.elContinuityBanner.classList.remove('hidden', 'pass', 'fail');
      this.elContinuityBanner.classList.add(res.passed ? 'pass' : 'fail');
      this.elContinuityBanner.innerHTML = `<strong>UT136B+ XT60 CHECK: ${res.resistanceLabel}</strong><br/>${res.summary}`;
      if (!res.passed && !this.activeLevel.blindExam) {
        this.workbench.setHintPads(res.shortedPadIds);
      }
    }

    this.refreshMultimeterDisplay(true);
    this.recomputeAndRender();
  }

  private formatProbePadName(padId: string | null, compact = false): string {
    if (!padId) return compact ? 'Tap pad…' : 'Tap 3D pad…';
    const pad = PAD_BY_ID[padId];
    if (!pad) return padId;
    return compact
      ? `${pad.componentId.toUpperCase()} ${this.padLabel(padId)}`
      : `${pad.componentId.toUpperCase()} ${this.padLabel(padId)}`;
  }

  private refreshMultimeterDisplay(playAudio: boolean): void {
    const reading =
      this.meterHold && this.meterHeldReading
        ? this.meterHeldReading
        : measureWithMultimeter(this.wires, {
            dialMode: this.meterDial,
            redPadId: this.meterRedPadId,
            blackPadId: this.meterBlackPadId,
            ...this.getSimOptions(),
          });

    // Update dial & sub-mode highlights
    const isResistanceGroup =
      this.meterDial === 'CONT' || this.meterDial === 'OHM' || this.meterDial === 'DIODE';
    document.getElementById('ut-dial-off')!.classList.toggle('active', this.meterDial === 'OFF');
    document.getElementById('ut-dial-vdc')!.classList.toggle('active', this.meterDial === 'VDC');
    document.getElementById('ut-dial-cont')!.classList.toggle('active', isResistanceGroup);

    document.getElementById('ut-sub-cont')!.classList.toggle('active', this.meterDial === 'CONT');
    document.getElementById('ut-sub-ohm')!.classList.toggle('active', this.meterDial === 'OHM');
    document.getElementById('ut-sub-diode')!.classList.toggle('active', this.meterDial === 'DIODE');

    document.getElementById('btn-ut-hold')!.classList.toggle('active-key', this.meterHold);
    this.elUtLcdHold.classList.toggle('hidden', !this.meterHold);
    this.elUtLcd.classList.toggle('lcd-off', this.meterDial === 'OFF');
    this.elUtLcd.classList.toggle('lcd-danger', reading.status === 'danger');

    this.elUtLcdMode.textContent = reading.lcdModeTag;
    this.elUtLcdValue.textContent = reading.lcdPrimary;
    this.elUtLcdUnit.textContent = reading.lcdUnit;

    // Sync Minimized Mini-LCD Strip (LCD + DC V + Continuity + Independent +/- Probe Pills)
    const miniModeIcon =
      this.meterDial === 'VDC'
        ? 'DC'
        : this.meterDial === 'CONT'
          ? '🔊'
          : this.meterDial === 'OHM'
            ? 'Ω'
            : this.meterDial === 'DIODE'
              ? '▶|'
              : 'OFF';
    this.elUtMiniMode.textContent = miniModeIcon;
    this.elUtMiniValue.textContent = reading.lcdPrimary;
    this.elUtMiniUnit.textContent = reading.lcdUnit;
    this.elUtMiniLcd.classList.toggle('backlit', this.meterBacklight);
    this.elUtMiniLcd.classList.toggle('lcd-off', this.meterDial === 'OFF');
    this.elUtMiniLcd.classList.toggle('lcd-danger', reading.status === 'danger');
    this.btnUtMiniVdc.classList.toggle('active', this.meterDial === 'VDC');
    this.btnUtMiniCont.classList.toggle('active', isResistanceGroup);

    const redActive = this.meterActiveSlot === 'red';
    this.btnUtProbeRed.classList.toggle('active-slot', redActive);
    this.btnUtProbeBlack.classList.toggle('active-slot', !redActive);
    this.btnUtMiniRed.classList.toggle('active-slot', redActive);
    this.btnUtMiniBlack.classList.toggle('active-slot', !redActive);

    const redTagEl = this.btnUtProbeRed.querySelector('.ut-jack-tag');
    const blackTagEl = this.btnUtProbeBlack.querySelector('.ut-jack-tag');
    if (redTagEl) redTagEl.textContent = redActive ? 'MOVE' : 'HOLD';
    if (blackTagEl) blackTagEl.textContent = !redActive ? 'MOVE' : 'HOLD';

    this.elUtRedPadLabel.textContent = this.formatProbePadName(this.meterRedPadId);
    this.elUtBlackPadLabel.textContent = this.formatProbePadName(this.meterBlackPadId);
    this.elUtMiniRedLabel.textContent = this.formatProbePadName(this.meterRedPadId, true);
    this.elUtMiniBlackLabel.textContent = this.formatProbePadName(this.meterBlackPadId, true);

    this.elUtDetailMsg.textContent = reading.detail;
    this.elUtDetailMsg.className = `ut-detail-msg status-${reading.status}`;

    // Manual +/- probe check across unpowered BAT+/BAT- satisfies level Continuity Check objective!
    if (reading.verifiesSafePowerBus && !this.telemetry.continuityChecked) {
      this.telemetry.continuityChecked = true;
      this.elContinuityBanner.classList.remove('hidden', 'fail');
      this.elContinuityBanner.classList.add('pass');
      this.elContinuityBanner.innerHTML = `<strong>UT136B+ VERIFIED (${reading.lcdPrimary} ${reading.lcdUnit})</strong><br/>${reading.detail}`;
      this.recomputeAndRender();
    }

    if (playAudio) {
      if (reading.beep === 'continuous') {
        benchAudio.playContinuityShortBeep();
        if (reading.status === 'danger') androidBridge.hapticFault();
      } else if (reading.beep === 'cap_chirp') {
        benchAudio.playMeterCapChirp();
        androidBridge.hapticSuccess();
      } else if (reading.beep === 'warning') {
        benchAudio.playMeterLiveWarning();
        androidBridge.hapticFault();
      } else {
        benchAudio.playPadSelect();
      }
    }
  }

  private cycleSmokeStopper(): void {
    const order: SmokeStopperMode[] = ['1a', '2a', 'off'];
    const idx = order.indexOf(this.smokeStopperMode);
    this.smokeStopperMode = order[(idx + 1) % order.length];
    const active = this.smokeStopperMode !== 'off';
    this.btnSmokeStopper.classList.toggle('active', active);
    this.btnSmokeStopper.setAttribute('aria-pressed', String(active));
    this.elStopperLabel.textContent =
      this.smokeStopperMode === '1a'
        ? 'Stopper: 1A'
        : this.smokeStopperMode === '2a'
          ? 'Stopper: 2A'
          : 'Stopper: OFF';
    benchAudio.playPadSelect();
    androidBridge.hapticTick();
    if (this.smokeStopperMode === '1a') {
      this.showToast('VIFLY 1A Mode: Ultra-safe first plug-in (trips if motors draw >1.2A)');
    } else if (this.smokeStopperMode === '2a') {
      this.showToast('VIFLY 2A Mode: Allows idle bench motor test (trips on high throttle or short)');
    } else {
      this.showToast('Warning: Smoke Stopper OFF — direct LiPo! Shorts will burn hardware!');
    }
    this.recomputeAndRender();
  }

  /** Plays authentic brushless motor stator beep signatures tied to exact electrical faults */
  private playMotorDiagnosticAudio(report: SimulationReport): void {
    if (report.smokeStopperTripped) {
      benchAudio.playSmokeStopperTrip();
      androidBridge.hapticFault();
      const overcurrentOnly = report.faults.every((f) => f.severity !== 'critical');
      this.showToast(
        overcurrentOnly
          ? `VIFLY ${this.smokeStopperMode.toUpperCase()} LIMITER TRIPPED! Load exceeded current limit — switch to 2A or OFF.`
          : 'SMOKE STOPPER TRIPPED! Relay cut power — fix critical fault.',
      );
      return;
    }

    if (report.magicSmoke) {
      benchAudio.playMagicSmokeFault();
      androidBridge.hapticFault();
      this.showToast('MAGIC SMOKE! Unprotected critical fault — cut power immediately!');
      return;
    }

    if (!report.subsystems.escPowered) {
      benchAudio.playPadSelect();
      this.showToast('No motor beeps: ESC has no battery power yet (check LIPO+/LIPO-).');
      return;
    }

    const hasMotorPhaseFault = report.faults.some((f) => f.code === 'MOTOR_PHASE_ERROR');
    if (hasMotorPhaseFault) {
      benchAudio.playMotorPhaseFaultBuzz();
      androidBridge.hapticFault();
      this.showToast('MOTOR STUTTER BUZZ! Check 3-phase motor wires (open or cross-bank phase).');
      return;
    }

    if (report.faults.length > 0) {
      benchAudio.playDshotWarningBeeps();
      androidBridge.hapticFault();
      this.showToast(
        this.activeLevel.blindExam
          ? 'ESC warning beep! Check wiring, capacitor, AWG & Betaflight blindly.'
          : '3 ESC beeps + DShot warning tone! Inspect UART/I2C/signal fault.',
      );
      return;
    }

    // Real FPV ear check: ESC powered without FC power or DShot signal -> ONLY first 3 rising ESC beeps!
    const hasMotorsLevel = this.activeLevel.visibleComponents.includes('motor1');
    const fullFcAndSignalOk =
      report.subsystems.fcPowered && (!hasMotorsLevel || report.subsystems.escSignalsReady);

    if (fullFcAndSignalOk) {
      benchAudio.playMotorFullStartupBeeps();
      androidBridge.hapticSuccess();
      this.showToast(`5-Tone BLHeli Motor Beep OK (${this.packCells}S)! ESC power + FC signal locked.`);
    } else {
      benchAudio.playMotorEscOnlyBeeps();
      androidBridge.hapticTick();
      this.showToast(`3 ESC Beeps ONLY! ESC has ${this.packCells}S power, but FC power or S1–S4 signal is missing.`);
    }
  }

  private triggerMotorBeepDiagnostic(): void {
    const report = simulateCircuit(this.wires, this.getSimOptions());
    if (!this.powered) {
      benchAudio.playMotorBeaconChirp();
      this.showToast('Power ON to hear live BLHeli motor startup & fault beep diagnostics!');
      return;
    }
    this.playMotorDiagnosticAudio(report);
  }

  private handleTxBindToggle(): void {
    const report = simulateCircuit(this.wires, this.getSimOptions());
    if (!this.powered || !report.subsystems.elrsLinked || report.faults.length > 0) {
      benchAudio.playContinuityShortBeep();
      androidBridge.hapticFault();
      this.showToast('Power ON with clean ELRS RX wiring (4V5, G, crossed TX↔RX) first!');
      return;
    }
    if (!report.subsystems.bfPortsReady || !report.subsystems.bfReceiverReady) {
      benchAudio.playContinuityShortBeep();
      androidBridge.hapticFault();
      this.showToast('Open BF Config first: set Serial RX UART & CRSF Receiver protocol!');
      return;
    }
    this.txState.bound = !this.txState.bound;
    if (!this.txState.bound) {
      this.txState.armed = false;
      this.txState.throttlePct = 0;
      this.elTxThrottleSlider.value = '0';
      this.elTxThrottleVal.textContent = '0%';
      this.workbench.setRadioThrottleSpeed(0, false);
      benchAudio.playWireCut();
      this.showToast('Radio Transmitter unbound — failsafe disarmed.');
    } else {
      benchAudio.playContinuityPass();
      androidBridge.hapticSuccess();
      this.showToast('ELRS 2.4GHz BOUND! CRSF Telemetry Locked (LQ 100%, -42 dBm).');
    }
    this.recomputeAndRender();
  }

  private handleTxArmToggle(): void {
    const report = simulateCircuit(this.wires, this.getSimOptions());
    if (!report.subsystems.txBound || report.faults.length > 0) {
      benchAudio.playPadSelect();
      this.showToast('Bind 2.4GHz Radio Transmitter cleanly before ARMing!');
      return;
    }
    if (!report.subsystems.bfModesReady) {
      benchAudio.playContinuityShortBeep();
      this.showToast('Open BF Config → Modes tab and enable ARM (AUX1) first!');
      return;
    }
    this.txState.armed = !this.txState.armed;
    if (!this.txState.armed) {
      this.txState.throttlePct = 0;
      this.elTxThrottleSlider.value = '0';
      this.elTxThrottleVal.textContent = '0%';
      this.workbench.setRadioThrottleSpeed(0, false);
      benchAudio.playWireCut();
      this.showToast('AUX1 DISARMED — motors safe.');
    } else {
      this.workbench.setRadioThrottleSpeed(this.txState.throttlePct, true);
      benchAudio.playMotorBeaconChirp();
      androidBridge.hapticSuccess();
      this.showToast('AUX1 ARMED! Raise Throttle slider to test CW/CCW rotor response.');
    }
    this.recomputeAndRender();
  }

  private handleTxThrottleInput(): void {
    const val = Number(this.elTxThrottleSlider.value);
    if (!this.txState.bound || !this.txState.armed) {
      this.elTxThrottleSlider.value = '0';
      this.elTxThrottleVal.textContent = '0%';
      this.showToast('Bind & ARM the Radio Transmitter first to command Throttle!');
      return;
    }
    this.txState.throttlePct = val;
    this.elTxThrottleVal.textContent = `${val}%`;
    if (val >= 15) {
      this.telemetry.txThrottleTested = true;
    }
    this.workbench.setRadioThrottleSpeed(val, true);
    this.recomputeAndRender();
  }

  private handleTxVtxCycle(): void {
    const report = simulateCircuit(this.wires, this.getSimOptions());
    if (!report.subsystems.txBound) {
      this.showToast('Bind Radio Transmitter first to send SmartAudio commands!');
      return;
    }
    if (!report.subsystems.vtxSmartAudioLinked) {
      benchAudio.playContinuityShortBeep();
      this.showToast('VTX SmartAudio not linked! Wire VTX SA → FC T1 (TX pad).');
      return;
    }
    this.txVtxPresetIdx = (this.txVtxPresetIdx + 1) % VTX_SA_PRESETS.length;
    this.txState.vtxPresetLabel = VTX_SA_PRESETS[this.txVtxPresetIdx];
    this.telemetry.txVtxChanged = true;
    benchAudio.playSolderSnap();
    androidBridge.hapticSuccess();
    this.showToast(`SmartAudio TX Sent: 5.8GHz VTX switched to ${this.txState.vtxPresetLabel}!`);
    this.recomputeAndRender();
  }

  private handleTxAuxInput(): void {
    const deg = Number(this.elTxAuxSlider.value);
    const report = simulateCircuit(this.wires, this.getSimOptions());
    if (!report.subsystems.txBound || !report.subsystems.servoActive) {
      this.elTxAuxSlider.value = '0';
      this.elTxAuxVal.textContent = '0°';
      this.showToast('Bind Radio TX and wire 9g Servo (5V/G/S9) to drive AUX2!');
      return;
    }
    this.servoSweepEnabled = false;
    this.servoAngleDeg = deg;
    this.elServoSlider.value = String(deg);
    this.btnServoSweep.textContent = 'Auto-Sweep: OFF';
    this.btnServoSweep.classList.remove('active-toggle');
    this.elServoDegVal.textContent = `${deg}°`;
    this.elTxAuxVal.textContent = `${deg}°`;
    this.workbench.setServoControl(false, deg);
    if (Math.abs(deg) >= 15) {
      this.telemetry.txServoMoved = true;
    }
    this.recomputeAndRender();
  }

  private togglePower(): void {
    this.powered = !this.powered;
    if (!this.powered) {
      this.txState.bound = false;
      this.txState.armed = false;
      this.txState.throttlePct = 0;
      this.elTxThrottleSlider.value = '0';
      this.elTxThrottleVal.textContent = '0%';
      this.workbench.setRadioThrottleSpeed(0, false);
    }
    const report = simulateCircuit(this.wires, this.getSimOptions());

    if (this.powered) {
      if (report.smokeStopperTripped) {
        this.telemetry.smokeStopperProtected = true;
        if (this.activeLevel.isExam && report.faults.some((f) => f.severity === 'critical')) {
          this.examMistakes++;
        }
      }
      if (report.magicSmoke) {
        this.telemetry.hadMagicSmoke = true;
        if (this.activeLevel.isExam) this.examMistakes++;
      }
      if (report.faults.length > 0 && !this.activeLevel.blindExam) {
        this.setPanelCollapsed(false);
      }
      this.playMotorDiagnosticAudio(report);
    } else {
      benchAudio.playWireCut();
      this.showToast('LiPo unplugged — bench safe.');
    }

    this.recomputeAndRender();
  }

  private handleSubmitExam(): void {
    if (!this.activeLevel.isExam) return;
    const report = simulateCircuit(this.wires, this.getSimOptions());
    const evalRes = this.activeLevel.evaluate(report, this.telemetry);
    const passThreshold = this.activeLevel.examPassScore ?? 80;

    if (!evalRes.completed) {
      this.examMistakes++;
      this.updateExamHudStrip();
      benchAudio.playContinuityShortBeep();
      androidBridge.hapticFault();
      const pending = evalRes.objectives.filter((o) => !o.done).length;
      this.showToast(`Exam NOT ready: ${pending} checklist item(s) still incomplete (-10% penalty).`);
      return;
    }

    this.stopExamTimer();
    const finalScore = this.computeLiveExamScore();
    const passed = finalScore >= passThreshold;
    const coins = passed ? Math.round((this.activeLevel.coinReward * finalScore) / 100) : 0;
    const rec = recordExamResult(
      this.progress,
      this.activeLevel.id,
      finalScore,
      this.examElapsedSec,
      passed,
      coins,
    );
    this.progress = rec.next;
    saveProgress(this.progress);
    this.elCoins.textContent = String(this.progress.coins);
    this.elRank.textContent = getTechnicianRank(this.progress.xp).title;

    if (passed) {
      benchAudio.playLevelComplete();
      androidBridge.hapticSuccess();
    } else {
      benchAudio.playDshotWarningBeeps();
      androidBridge.hapticFault();
    }

    const stars: 1 | 2 | 3 = finalScore >= 95 ? 3 : finalScore >= 85 ? 2 : 1;
    this.openCompleteModal(
      stars,
      rec.coinsDelta,
      rec.xpDelta,
      passed
        ? `CERTIFIED! Score: ${finalScore}% in ${this.formatExamTime(this.examElapsedSec)} (Pass ≥ ${passThreshold}%).`
        : `Score ${finalScore}% — below ${passThreshold}% pass mark due to mistakes/magic smoke. Reset & retry cleanly!`,
      passed ? 'EXAM CERTIFIED' : 'EXAM RETRY',
      passed ? `Exam Passed (${finalScore}%)` : `Exam Failed (${finalScore}%)`,
    );
  }

  private triggerGuideHint(): void {
    if (this.activeLevel.blindExam) {
      this.showToast('Guide hints are disabled during Blind Certification Exams!');
      return;
    }
    const hw = this.getHardwareSelection();
    const report = simulateCircuit(this.wires, this.getSimOptions());
    const hint = getNextWireHint(
      this.activeLevel.id,
      this.wires,
      report,
      this.telemetry.continuityChecked,
      hw,
    );
    this.elHintBox.textContent = `GUIDE: ${hint.message}`;
    this.elHintBox.classList.remove('hidden');
    this.setPanelCollapsed(false);
    this.workbench.setHintPads(hint.padIds);
    benchAudio.playPadSelect();
  }

  private recomputeAndRender(): void {
    const report = simulateCircuit(this.wires, this.getSimOptions());

    this.workbench.syncCircuitState(this.wires, report);
    this.renderHud(report);
    if (this.meterOpen) {
      this.refreshMultimeterDisplay(false);
    }
  }

  private renderHud(report: SimulationReport): void {
    const evalRes = this.activeLevel.evaluate(report, this.telemetry);
    const doneCount = evalRes.objectives.filter((o) => o.done).length;
    const rank = getTechnicianRank(this.progress.xp);

    this.elLevelLabel.textContent = this.activeLevel.isSandbox
      ? 'Sandbox'
      : this.activeLevel.isReference
        ? 'Master Reference'
        : this.activeLevel.isExam
          ? `Exam ${this.activeLevel.number - 100} · ${this.activeLevel.title.replace(/^Blind (Master )?Exam [IVX]+:\s*/, '')}`
          : `Lvl ${this.activeLevel.number} · ${this.activeLevel.title}`;
    this.elProgressChip.textContent = `${doneCount}/${evalRes.objectives.length}`;
    this.elCoins.textContent = String(this.progress.coins);
    this.elRank.textContent = rank.title;

    this.elMissionTitle.textContent = this.activeLevel.title;
    this.elMissionSubtitle.textContent = this.activeLevel.subtitle;
    this.elRealWorldTip.textContent = `Bench Skill: ${this.activeLevel.realWorldTip}`;

    this.updateExamHudStrip();

    // 4S / 6S LiPo Pack indicator
    this.elTelePackLabel.textContent = `${this.packCells}S PACK ⇄`;
    this.btnPackToggle.classList.toggle('pack-6s', this.packCells === 6);
    this.elPowerKicker.textContent = `XT60 ${this.packCells}S LIPO`;

    this.elTeleVolts.textContent = `${report.batteryVoltage.toFixed(1)}V`;
    this.elTeleAmps.textContent = `${report.estimatedCurrentAmps.toFixed(2)}A`;

    // Betaflight Quick Status Bar & Top Button Highlight
    const showBfBar =
      Boolean(this.activeLevel.initialBetaflightUnconfigured) ||
      this.activeLevel.isSandbox ||
      this.activeLevel.isReference ||
      this.activeLevel.isExam;
    this.elBfQuickBar.classList.toggle('hidden', !showBfBar);
    this.btnBetaflight.classList.toggle('bf-warn', !report.subsystems.bfConfigComplete);
    if (showBfBar) {
      const setChip = (id: string, ok: boolean) => {
        const el = document.getElementById(id);
        if (!el) return;
        el.classList.toggle('ok', ok);
        el.classList.toggle('warn', !ok);
      };
      setChip('bf-chip-ports', report.subsystems.bfPortsReady);
      setChip('bf-chip-rx', report.subsystems.bfReceiverReady);
      setChip('bf-chip-motors', report.subsystems.bfMotorsAligned);
      setChip('bf-chip-modes', report.subsystems.bfModesReady);
    }

    // Motor Rotation Direction HUD Strip (CW / CCW + Props-In / Props-Out + BF Software Reverse)
    const hasMotors = this.activeLevel.visibleComponents.includes('motor1');
    this.elMotorDirBar.classList.toggle('hidden', !hasMotors);
    if (hasMotors) {
      const dirTitle = document.getElementById('motor-dir-title');
      if (dirTitle) {
        dirTitle.textContent = this.betaflightConfig.propsOut
          ? 'MOTOR ROTATION (PROPS-OUT)'
          : 'MOTOR ROTATION (PROPS-IN)';
      }
      const motorPosShort: Record<number, string> = {
        1: 'M1 RR',
        2: 'M2 FR',
        3: 'M3 RL',
        4: 'M4 FL',
      };
      let anyReversed = false;
      for (const ms of report.subsystems.motors) {
        const cell = document.getElementById(`mdir-${ms.motorIndex}`);
        if (!cell) continue;
        const activeDir = ms.actualDirection ?? ms.expectedDirection;
        const arrow = activeDir === 'CW' ? '↻' : '↺';
        if (ms.directionReversed) anyReversed = true;
        cell.textContent = ms.directionReversed
          ? `${motorPosShort[ms.motorIndex]} · ${activeDir} ${arrow} REV`
          : ms.softwareReversed
            ? `${motorPosShort[ms.motorIndex]} · ${activeDir} ${arrow} BF`
            : `${motorPosShort[ms.motorIndex]} · ${activeDir} ${arrow}`;
        const baseDirClass = activeDir === 'CW' ? 'dir-cw' : 'dir-ccw';
        const statusClass = ms.faulted
          ? ' faulted'
          : ms.directionReversed
            ? ' reversed'
            : ms.spinning
              ? ' spinning'
              : '';
        cell.className = `mdir-cell ${baseDirClass}${statusClass}`;
      }
      const noteEl = document.getElementById('motor-dir-note');
      if (noteEl) {
        noteEl.textContent = anyReversed ? 'REVERSED! Fix in BF or swap' : 'Swap 2 wires or BF REV';
        noteEl.classList.toggle('is-rev', anyReversed);
      }
    }

    // RC Radio Transmitter Panel (visible whenever ELRS is on the bench)
    const hasElrs = this.activeLevel.visibleComponents.includes('elrs');
    const hasVtx = this.activeLevel.visibleComponents.includes('vtx');
    const hasServo = this.activeLevel.visibleComponents.includes('servo');
    this.elTxBar.classList.toggle('hidden', !hasElrs);
    if (hasElrs) {
      const bound = report.subsystems.txBound;
      const armed = report.subsystems.txArmed;
      this.elTxLinkBadge.textContent = bound ? 'BOUND · LQ 100% · -42dBm' : 'UNBOUND';
      this.elTxLinkBadge.classList.toggle('bound', bound);
      this.btnTxBind.textContent = bound ? 'UNBIND TX' : 'BIND TX ↔ RX';
      this.btnTxBind.classList.toggle('active-toggle', bound);
      this.btnTxArm.textContent = armed ? 'ARM: ON' : 'ARM: OFF';
      this.btnTxArm.classList.toggle('active-toggle', armed);
      this.btnTxVtx.classList.toggle('hidden', !hasVtx);
      this.btnTxVtx.textContent = `VTX: ${this.txState.vtxPresetLabel}`;
      this.btnTxVtx.classList.toggle('active-toggle', report.subsystems.vtxSmartAudioLinked && bound);
      this.elTxThrottleRow.classList.toggle('hidden', !hasMotors);
      this.elTxAuxRow.classList.toggle('hidden', !hasServo);
    }

    // Master Reference Pinout Sheet Shortcut
    this.elRefSheetBar.classList.toggle('hidden', !this.activeLevel.isReference);
    this.elServoBar.classList.toggle('hidden', !hasServo);
    this.btnHint.classList.toggle('hidden', Boolean(this.activeLevel.blindExam));

    let stateText = 'SAFE OFF';
    let stateClass = 'state-off';
    if (!report.powered) {
      stateText = this.activeLevel.blindExam ? 'BLIND OFF' : 'SAFE OFF';
      stateClass = 'state-off';
    } else if (report.smokeStopperTripped) {
      stateText = 'TRIPPED';
      stateClass = 'state-warn';
    } else if (report.magicSmoke) {
      stateText = 'SMOKE!';
      stateClass = 'state-danger';
    } else if (report.faults.length > 0) {
      stateText = this.activeLevel.blindExam
        ? 'FAULT!'
        : `${report.faults.length} FAULT${report.faults.length > 1 ? 'S' : ''}`;
      stateClass = 'state-warn';
    } else if (report.subsystems.escPowered) {
      stateText = 'LIVE OK';
      stateClass = 'state-ok';
    } else {
      stateText = 'NO LOAD';
      stateClass = 'state-off';
    }

    this.elTeleState.className = `tele-value ${stateClass}`;
    this.elTeleState.textContent = stateText;
    this.elCompactState.className = `compact-state-pill ${stateClass}`;
    this.elCompactState.textContent = stateText;

    this.btnPower.classList.toggle(
      'energized',
      report.powered && !report.magicSmoke && !report.smokeStopperTripped,
    );
    this.btnPower.classList.toggle('faulted', report.magicSmoke || report.smokeStopperTripped);
    this.btnPower.setAttribute('aria-pressed', String(report.powered));
    this.elPowerLabel.textContent = report.powered ? 'CUT POWER' : 'POWER ON';

    // In Blind Exam Mode, hide the spoiler fault cards so students must diagnose with UT136B+ & Beeps!
    if (report.faults.length > 0 && !this.activeLevel.blindExam) {
      this.elFaultSection.classList.remove('hidden');
      this.elFaultList.innerHTML = report.faults
        .map(
          (f) => `
          <div class="fault-card ${f.severity}">
            <div class="fault-card-head">
              <span>${f.title}</span>
              <span class="fault-code-badge">${f.code}</span>
            </div>
            <div>${f.detail}</div>
            <div class="fault-fix">Fix: ${f.fixHint}</div>
          </div>`,
        )
        .join('');
    } else {
      this.elFaultSection.classList.add('hidden');
      this.elFaultList.innerHTML = '';
    }

    this.elObjectiveList.innerHTML = evalRes.objectives
      .map(
        (obj) => `
        <li class="objective-item ${obj.done ? 'done' : ''}">
          <span class="obj-check">${obj.done ? '✓' : ''}</span>
          <span>${obj.label}</span>
        </li>`,
      )
      .join('');

    if (
      evalRes.completed &&
      !this.activeLevel.isSandbox &&
      !this.activeLevel.isReference &&
      !this.activeLevel.isExam &&
      !this.levelCompletedShown &&
      evalRes.stars > 0
    ) {
      this.levelCompletedShown = true;
      const result = recordLevelCompletion(
        this.progress,
        this.activeLevel.id,
        evalRes.stars as 1 | 2 | 3,
        evalRes.coinsEarned,
      );
      this.progress = result.next;
      saveProgress(this.progress);
      this.elCoins.textContent = String(this.progress.coins);
      this.elRank.textContent = getTechnicianRank(this.progress.xp).title;

      benchAudio.playLevelComplete();
      androidBridge.hapticSuccess();
      this.openCompleteModal(
        evalRes.stars as 1 | 2 | 3,
        result.coinsDelta,
        result.xpDelta,
        evalRes.summary,
      );
    }
  }

  private applyShopCosmetics(): void {
    const mat = SHOP_ITEMS.find((i) => i.id === this.progress.equippedMatId) ?? SHOP_ITEMS[0];
    const motor =
      SHOP_ITEMS.find((i) => i.id === this.progress.equippedMotorId) ??
      SHOP_ITEMS.find((i) => i.category === 'motors')!;
    const stack =
      SHOP_ITEMS.find((i) => i.id === this.progress.equippedStackId) ??
      SHOP_ITEMS.find((i) => i.category === 'stack')!;
    const grom =
      SHOP_ITEMS.find((i) => i.id === this.progress.equippedGrommetId) ??
      SHOP_ITEMS.find((i) => i.category === 'grommets')!;
    this.workbench.setShopCosmetics(mat.value, motor.value, stack.value, grom.value);
  }

  private openBoardsModal(): void {
    this.closeModals();
    const packList = document.getElementById('pack-cell-list')!;
    const fcList = document.getElementById('fc-board-list')!;
    const gpsList = document.getElementById('gps-module-list')!;
    packList.innerHTML = '';
    fcList.innerHTML = '';
    gpsList.innerHTML = '';

    const packChoices: Array<{ cells: PackCells; title: string; sub: string; meta: string }> = [
      {
        cells: 4,
        title: '4S LiPo 1500mAh (16.8V Full)',
        sub: 'Classic 4S freestyle & trainer pack — forgiving voltage headroom on 35V ESC MOSFETs.',
        meta: '4× 4.2V cells · Nominal 14.8V · Full 16.80V',
      },
      {
        cells: 6,
        title: '6S LiPo 1300mAh (25.2V Full)',
        sub: 'High-efficiency modern 5" pro pack — requires Low-ESR 1000µF 35V capacitor on ESC!',
        meta: '6× 4.2V cells · Nominal 22.2V · Full 25.20V · Cap mandatory',
      },
    ];

    for (const p of packChoices) {
      const selected = this.packCells === p.cells;
      const row = document.createElement('div');
      row.className = `board-row${selected ? ' current' : ''}`;
      row.innerHTML = `
        <div>
          <div class="row-title">${p.title}</div>
          <div class="row-sub">${p.sub}</div>
          <div class="row-meta">${p.meta}</div>
        </div>
      `;
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = selected ? 'util-btn' : 'pill-btn pill-primary';
      btn.disabled = selected;
      btn.textContent = selected ? 'Active' : 'Select';
      btn.addEventListener('click', () => {
        this.setPackCells(p.cells, true);
        this.openBoardsModal();
      });
      row.appendChild(btn);
      packList.appendChild(row);
    }

    for (const fc of FC_BOARD_LIST) {
      const selected = this.progress.selectedFcBoardId === fc.id;
      const row = document.createElement('div');
      row.className = `board-row${selected ? ' current' : ''}`;
      row.innerHTML = `
        <div>
          <div class="row-title">${fc.name}</div>
          <div class="row-sub">${fc.description}</div>
          <div class="row-meta">${fc.mcu} · ELRS: ${fc.elrsUartLabel} · GPS: ${fc.gpsUartLabel}</div>
        </div>
      `;
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = selected ? 'util-btn' : 'pill-btn pill-primary';
      btn.disabled = selected;
      btn.textContent = selected ? 'Active' : 'Select';
      btn.addEventListener('click', () => {
        this.selectFcBoard(fc.id);
        this.openBoardsModal();
      });
      row.appendChild(btn);
      fcList.appendChild(row);
    }

    for (const gps of GPS_MODULE_LIST) {
      const selected = this.progress.selectedGpsModuleId === gps.id;
      const pinSeq = gps.pinOrder.map((p) => PAD_BY_ID[p]?.label ?? p).join(' · ');
      const row = document.createElement('div');
      row.className = `board-row${selected ? ' current' : ''}`;
      row.innerHTML = `
        <div>
          <div class="row-title">${gps.name}</div>
          <div class="row-sub">${gps.description}</div>
          <div class="row-meta">${gps.chipset} · Pins: ${pinSeq}</div>
        </div>
      `;
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = selected ? 'util-btn' : 'pill-btn pill-primary';
      btn.disabled = selected;
      btn.textContent = selected ? 'Active' : 'Select';
      btn.addEventListener('click', () => {
        this.selectGpsModule(gps.id);
        this.openBoardsModal();
      });
      row.appendChild(btn);
      gpsList.appendChild(row);
    }

    this.modalBackdrop.classList.remove('hidden');
    this.modalBoards.classList.remove('hidden');
  }

  private openBetaflightModal(): void {
    this.closeModals();
    this.renderBetaflightModalBody();
    this.modalBackdrop.classList.remove('hidden');
    this.modalBetaflight.classList.remove('hidden');
    benchAudio.playPadSelect();
  }

  private renderBetaflightModalBody(): void {
    const hw = this.getHardwareSelection();
    const fc = FC_BOARD_PROFILES[hw.fcBoardId];
    const report = simulateCircuit(this.wires, this.getSimOptions());

    document.getElementById('bf-board-sub')!.textContent =
      `${fc.name} · ELRS: ${fc.elrsUartLabel} · GPS: ${fc.gpsUartLabel} · VTX SA: UART${fc.vtxUartNum}`;

    document.querySelectorAll<HTMLButtonElement>('#bf-tabs .filter-tab').forEach((btn) => {
      btn.classList.toggle('active', btn.dataset.bfTab === this.activeBfTab);
    });

    const body = document.getElementById('bf-tab-body')!;
    body.innerHTML = '';

    const uartOptions = (current: number | null) => {
      const opts = [
        { val: '', label: 'OFF (Disabled)' },
        { val: '1', label: 'UART1' },
        { val: '2', label: 'UART2' },
        { val: '3', label: 'UART3' },
        { val: '6', label: 'UART6' },
      ];
      return opts
        .map(
          (o) =>
            `<option value="${o.val}" ${String(current ?? '') === o.val ? 'selected' : ''}>${o.label}</option>`,
        )
        .join('');
    };

    if (this.activeBfTab === 'ports') {
      const card = document.createElement('div');
      card.className = 'bf-section-card';
      card.innerHTML = `
        <div class="bf-note">Match each software UART port to the physical TX/RX pads soldered on your <strong>${fc.shortName}</strong> board!</div>
        <div class="bf-port-row">
          <div class="bf-port-info">
            <span class="bf-port-title">Serial RX (ELRS 2.4GHz)</span>
            <span class="bf-port-sub">Physical pads: ${this.padLabel('fc:tx1')} / ${this.padLabel('fc:rx1')}</span>
          </div>
          <select id="bf-sel-rx" class="bf-select">${uartOptions(this.betaflightConfig.serialRxUart)}</select>
        </div>
        <div class="bf-port-row">
          <div class="bf-port-info">
            <span class="bf-port-title">Sensor Input · GPS (UBLOX)</span>
            <span class="bf-port-sub">Physical pads: ${this.padLabel('fc:tx2')} / ${this.padLabel('fc:rx2')}</span>
          </div>
          <select id="bf-sel-gps" class="bf-select">${uartOptions(this.betaflightConfig.gpsUart)}</select>
        </div>
        <div class="bf-port-row">
          <div class="bf-port-info">
            <span class="bf-port-title">Peripherals · VTX (IRC Tramp / SmartAudio)</span>
            <span class="bf-port-sub">Physical TX pad: ${this.padLabel('fc:tx_vtx')}</span>
          </div>
          <select id="bf-sel-vtx" class="bf-select">${uartOptions(this.betaflightConfig.vtxSaUart)}</select>
        </div>
      `;
      body.appendChild(card);

      const parseUart = (v: string) => (v === '' ? null : Number(v));
      document.getElementById('bf-sel-rx')!.addEventListener('change', (e) => {
        this.betaflightConfig.serialRxUart = parseUart((e.target as HTMLSelectElement).value);
        this.recomputeAndRender();
        this.renderBetaflightModalBody();
      });
      document.getElementById('bf-sel-gps')!.addEventListener('change', (e) => {
        this.betaflightConfig.gpsUart = parseUart((e.target as HTMLSelectElement).value);
        this.recomputeAndRender();
        this.renderBetaflightModalBody();
      });
      document.getElementById('bf-sel-vtx')!.addEventListener('change', (e) => {
        this.betaflightConfig.vtxSaUart = parseUart((e.target as HTMLSelectElement).value);
        this.recomputeAndRender();
        this.renderBetaflightModalBody();
      });
    } else if (this.activeBfTab === 'receiver') {
      const card = document.createElement('div');
      card.className = 'bf-section-card';
      const thrPct = this.txState.armed ? this.txState.throttlePct : 0;
      const aux1Pct = this.txState.armed ? 100 : 10;
      const aux2Pct = Math.round(((this.servoAngleDeg + 60) / 120) * 100);
      card.innerHTML = `
        <div class="bf-note">ExpressLRS 2.4GHz receivers communicate using full-duplex <strong>CRSF</strong> serial protocol (never SBUS or IBUS).</div>
        <div class="bf-port-row">
          <div class="bf-port-info">
            <span class="bf-port-title">Serial Receiver Provider</span>
            <span class="bf-port-sub">Select CRSF for ExpressLRS 2.4GHz</span>
          </div>
          <select id="bf-sel-proto" class="bf-select">
            <option value="CRSF" ${this.betaflightConfig.rxProtocol === 'CRSF' ? 'selected' : ''}>CRSF (ELRS)</option>
            <option value="SBUS" ${this.betaflightConfig.rxProtocol === 'SBUS' ? 'selected' : ''}>SBUS (FrSky)</option>
            <option value="IBUS" ${this.betaflightConfig.rxProtocol === 'IBUS' ? 'selected' : ''}>IBUS (FlySky)</option>
          </select>
        </div>
        <div class="bf-rx-bars">
          <div class="bf-rx-bar-row"><span>THROTTLE</span><div class="bf-rx-track"><div class="bf-rx-fill" style="width:${thrPct}%"></div></div><span>${1000 + thrPct * 10}</span></div>
          <div class="bf-rx-bar-row"><span>AUX1 ARM</span><div class="bf-rx-track"><div class="bf-rx-fill" style="width:${aux1Pct}%"></div></div><span>${this.txState.armed ? '2000' : '1000'}</span></div>
          <div class="bf-rx-bar-row"><span>AUX2 PAN</span><div class="bf-rx-track"><div class="bf-rx-fill" style="width:${aux2Pct}%"></div></div><span>${1000 + aux2Pct * 10}</span></div>
        </div>
      `;
      body.appendChild(card);

      document.getElementById('bf-sel-proto')!.addEventListener('change', (e) => {
        this.betaflightConfig.rxProtocol = (e.target as HTMLSelectElement).value as 'CRSF' | 'SBUS' | 'IBUS';
        this.recomputeAndRender();
        this.renderBetaflightModalBody();
      });
    } else if (this.activeBfTab === 'motors') {
      const card = document.createElement('div');
      card.className = 'bf-section-card';
      card.innerHTML = `
        <div class="bf-note">Verify physical motor spin (Props OFF!). Toggle <strong>Reverse</strong> in firmware to fix a backwards motor without desoldering 3-phase wires!</div>
        <div class="bf-port-row">
          <div class="bf-port-info">
            <span class="bf-port-title">Motor Direction Layout</span>
            <span class="bf-port-sub">${this.betaflightConfig.propsOut ? 'Props-Out (M1 CCW, M2 CW, M3 CW, M4 CCW)' : 'Props-In Standard (M1 CW, M2 CCW, M3 CCW, M4 CW)'}</span>
          </div>
          <button id="btn-bf-props-dir" class="bf-toggle-btn${this.betaflightConfig.propsOut ? ' on' : ''}" type="button">
            ${this.betaflightConfig.propsOut ? 'Props-Out' : 'Props-In'}
          </button>
        </div>
        <div id="bf-motor-grid" class="bf-motor-grid"></div>
      `;
      body.appendChild(card);

      document.getElementById('btn-bf-props-dir')!.addEventListener('click', () => {
        this.betaflightConfig.propsOut = !this.betaflightConfig.propsOut;
        benchAudio.playPadSelect();
        this.recomputeAndRender();
        this.renderBetaflightModalBody();
      });

      const grid = document.getElementById('bf-motor-grid')!;
      const posNames: Record<number, string> = {
        1: 'M1 Rear-Right',
        2: 'M2 Front-Right',
        3: 'M3 Rear-Left',
        4: 'M4 Front-Left',
      };
      for (const ms of report.subsystems.motors) {
        const mCard = document.createElement('div');
        mCard.className = `bf-motor-card${ms.directionReversed ? ' mismatch' : ''}`;
        const actualStr = ms.actualDirection
          ? `${ms.actualDirection} ${ms.actualDirection === 'CW' ? '↻' : '↺'}`
          : 'UNWIRED';
        const statusLabel = ms.directionReversed
          ? `REVERSED! Need ${ms.expectedDirection}`
          : ms.phasesConnected === 3
            ? `OK (${ms.expectedDirection})`
            : `${ms.phasesConnected}/3 phases`;
        mCard.innerHTML = `
          <div class="bf-motor-top">
            <span>${posNames[ms.motorIndex]}</span>
            <span>${actualStr}</span>
          </div>
          <div class="bf-port-sub">${statusLabel}</div>
        `;
        const revBtn = document.createElement('button');
        revBtn.type = 'button';
        revBtn.className = `bf-toggle-btn${ms.softwareReversed ? ' on' : ''}`;
        revBtn.textContent = ms.softwareReversed ? 'FW Direction: REVERSED' : 'FW Direction: NORMAL';
        revBtn.addEventListener('click', () => {
          this.betaflightConfig.motorReversed[ms.motorIndex] =
            !this.betaflightConfig.motorReversed[ms.motorIndex];
          benchAudio.playPadSelect();
          this.recomputeAndRender();
          this.renderBetaflightModalBody();
        });
        mCard.appendChild(revBtn);
        grid.appendChild(mCard);
      }
    } else {
      const card = document.createElement('div');
      card.className = 'bf-section-card';
      card.innerHTML = `
        <div class="bf-note">Assign radio AUX switches so Betaflight allows safe bench ARMing, DShot Beeper, and GPS Rescue failsafe.</div>
        <div class="bf-port-row">
          <div class="bf-port-info">
            <span class="bf-port-title">ARM (AUX1 · 1800–2100)</span>
            <span class="bf-port-sub">Required before Radio Transmitter can arm motors</span>
          </div>
          <button id="btn-bf-arm" class="bf-toggle-btn${this.betaflightConfig.armAuxEnabled ? ' on' : ''}" type="button">
            ${this.betaflightConfig.armAuxEnabled ? 'ENABLED' : 'DISABLED'}
          </button>
        </div>
        <div class="bf-port-row">
          <div class="bf-port-info">
            <span class="bf-port-title">BEEPER (AUX3 · DShot Beacon)</span>
            <span class="bf-port-sub">Chirp brushless motors to locate downed quad</span>
          </div>
          <button id="btn-bf-beeper" class="bf-toggle-btn${this.betaflightConfig.beeperAuxEnabled ? ' on' : ''}" type="button">
            ${this.betaflightConfig.beeperAuxEnabled ? 'ENABLED' : 'DISABLED'}
          </button>
        </div>
        <div class="bf-port-row">
          <div class="bf-port-info">
            <span class="bf-port-title">GPS RESCUE (AUX4 · Return-To-Home)</span>
            <span class="bf-port-sub">Requires M10 GPS UART + Compass lock</span>
          </div>
          <button id="btn-bf-rescue" class="bf-toggle-btn${this.betaflightConfig.gpsRescueEnabled ? ' on' : ''}" type="button">
            ${this.betaflightConfig.gpsRescueEnabled ? 'ENABLED' : 'DISABLED'}
          </button>
        </div>
      `;
      body.appendChild(card);

      document.getElementById('btn-bf-arm')!.addEventListener('click', () => {
        this.betaflightConfig.armAuxEnabled = !this.betaflightConfig.armAuxEnabled;
        benchAudio.playPadSelect();
        this.recomputeAndRender();
        this.renderBetaflightModalBody();
      });
      document.getElementById('btn-bf-beeper')!.addEventListener('click', () => {
        this.betaflightConfig.beeperAuxEnabled = !this.betaflightConfig.beeperAuxEnabled;
        benchAudio.playPadSelect();
        this.recomputeAndRender();
        this.renderBetaflightModalBody();
      });
      document.getElementById('btn-bf-rescue')!.addEventListener('click', () => {
        this.betaflightConfig.gpsRescueEnabled = !this.betaflightConfig.gpsRescueEnabled;
        benchAudio.playPadSelect();
        this.recomputeAndRender();
        this.renderBetaflightModalBody();
      });
    }

    const statusEl = document.getElementById('bf-footer-status')!;
    const sub = report.subsystems;
    statusEl.textContent = sub.bfConfigComplete
      ? '✓ Ports · CRSF · Motors · ARM Ready'
      : `Pending: ${[
          !sub.bfPortsReady ? 'Ports' : '',
          !sub.bfReceiverReady ? 'CRSF' : '',
          !sub.bfMotorsAligned ? 'Motors' : '',
          !sub.bfModesReady ? 'ARM' : '',
        ]
          .filter(Boolean)
          .join(' · ')}`;
  }

  private selectFcBoard(fcBoardId: FcBoardId): void {
    this.progress = { ...this.progress, selectedFcBoardId: fcBoardId };
    saveProgress(this.progress);
    if (!this.activeLevel.initialBetaflightUnconfigured) {
      this.betaflightConfig = createDefaultBetaflightConfig(fcBoardId, true);
    }
    this.applyHardwareSelection();
    benchAudio.playSolderSnap();
    androidBridge.hapticTick();
    this.showToast(`Mounted ${FC_BOARD_PROFILES[fcBoardId].name}`);
    this.recomputeAndRender();
  }

  private selectGpsModule(gpsModuleId: GpsModuleId): void {
    this.progress = { ...this.progress, selectedGpsModuleId: gpsModuleId };
    saveProgress(this.progress);
    this.applyHardwareSelection();
    benchAudio.playSolderSnap();
    androidBridge.hapticTick();
    this.showToast(`Mounted ${GPS_MODULE_PROFILES[gpsModuleId].name} (pin order updated!)`);
    this.recomputeAndRender();
  }

  private openReferenceSheetModal(): void {
    this.closeModals();
    const hw = this.getHardwareSelection();
    const fc = FC_BOARD_PROFILES[hw.fcBoardId];
    const gps = GPS_MODULE_PROFILES[hw.gpsModuleId];
    document.getElementById('ref-board-sub')!.textContent =
      `Active Hardware: ${fc.name} + ${gps.name} (${this.packCells}S ${getPackFullVoltage(this.packCells).toFixed(1)}V).`;

    const tbody = document.getElementById('ref-pinout-tbody')!;
    tbody.innerHTML = FULL_BUILD_PINOUT_ROWS.map((r) => {
      const fromPad = PAD_BY_ID[r.fromPadId];
      const toPad = PAD_BY_ID[r.toPadId];
      const fromStr = `${fromPad?.componentId.toUpperCase() ?? ''} ${getEffectivePadLabel(r.fromPadId, hw)}`;
      const toStr = `${toPad?.componentId.toUpperCase() ?? ''} ${getEffectivePadLabel(r.toPadId, hw)}`;
      return `
        <tr>
          <td>${r.subsystem}</td>
          <td class="ref-pad-code">${fromStr}</td>
          <td class="ref-pad-code">${toStr}</td>
          <td>${r.wireColor}</td>
          <td>${r.note}</td>
        </tr>`;
    }).join('');

    this.modalBackdrop.classList.remove('hidden');
    this.modalReference.classList.remove('hidden');
  }

  private openLevelsModal(): void {
    this.closeModals();
    const { completed, total } = getCompletedExerciseCount(this.progress);
    const subEl = document.getElementById('levels-sub-text');
    if (subEl) {
      subEl.textContent =
        completed >= total
          ? `All ${total}/${total} exercises mastered — Full Connection Reference UNLOCKED! Try Blind Exam Mode!`
          : `Progress: ${completed}/${total} exercises cleared + 3 Blind Certification Exams ready!`;
    }

    const tabsEl = document.getElementById('levels-filter-tabs')!;
    tabsEl.innerHTML = '';

    const tierTabs: Array<{ key: 'all' | LevelDifficulty; label: string }> = [
      { key: 'all', label: `All (${LEVELS.length})` },
      { key: 'beginner', label: 'Beginner' },
      { key: 'intermediate', label: 'Intermediate' },
      { key: 'advanced', label: 'Advanced' },
      { key: 'expert', label: 'Expert' },
      { key: 'exam', label: 'Exam' },
      { key: 'reference', label: 'Reference' },
      { key: 'sandbox', label: 'Sandbox' },
    ];
    for (const tab of tierTabs) {
      const tbtn = document.createElement('button');
      tbtn.type = 'button';
      tbtn.className = `filter-tab${this.activeLevelFilter === tab.key ? ' active' : ''}`;
      tbtn.textContent = tab.label;
      tbtn.addEventListener('click', () => {
        this.activeLevelFilter = tab.key;
        this.openLevelsModal();
      });
      tabsEl.appendChild(tbtn);
    }

    const grid = document.getElementById('levels-grid')!;
    grid.innerHTML = '';

    const filteredLevels =
      this.activeLevelFilter === 'all'
        ? LEVELS
        : LEVELS.filter((l) => l.difficulty === this.activeLevelFilter);

    let lastTier: LevelDifficulty | null = null;
    for (const lvl of filteredLevels) {
      if (this.activeLevelFilter === 'all' && lvl.difficulty !== lastTier) {
        lastTier = lvl.difficulty;
        const hdr = document.createElement('div');
        hdr.className = 'tier-group-header';
        hdr.textContent = `${DIFFICULTY_META[lvl.difficulty].label} Tier`;
        grid.appendChild(hdr);
      }

      const unlocked = isLevelUnlocked(this.progress, lvl.id);
      const record = this.progress.completedLevels[lvl.id];
      const examRec = this.progress.examResults[lvl.id];
      const starsStr = record ? '★'.repeat(record.stars) + '☆'.repeat(3 - record.stars) : '☆☆☆';
      const tierInfo = DIFFICULTY_META[lvl.difficulty];

      const metaText = lvl.isSandbox
        ? 'All 13 Parts · 4S/6S · Betaflight · UT136B+'
        : lvl.isReference
          ? unlocked
            ? 'UNLOCKED · Pre-Wired 13-Part 3D Blueprint + Pinout Chart'
            : `Complete all ${total} exercises to unlock (${completed}/${total} done)`
          : lvl.isExam
            ? examRec?.passed
              ? `CERTIFIED (${examRec.score}% · ${this.formatExamTime(examRec.timeSec)}) · +${lvl.coinReward} coins`
              : `BLIND MODE · Pass ≥ ${lvl.examPassScore ?? 80}% · Reward: +${lvl.coinReward} coins`
            : `${starsStr} · Reward: +${lvl.coinReward} coins · ${lvl.skillFocus}`;

      const numPrefix = lvl.isSandbox
        ? 'Sandbox'
        : lvl.isReference
          ? 'Master Sample'
          : lvl.isExam
            ? `Exam ${lvl.number - 100}`
            : `Lvl ${lvl.number}`;

      const row = document.createElement('div');
      row.className = `level-row${lvl.id === this.activeLevel.id ? ' current' : ''}${unlocked ? '' : ' locked'}`;
      row.innerHTML = `
        <div>
          <div class="row-title"><span class="tier-badge ${tierInfo.badgeClass}">${tierInfo.label}</span>${numPrefix} · ${lvl.title}</div>
          <div class="row-sub">${lvl.subtitle}</div>
          <div class="row-meta">${metaText}</div>
        </div>
      `;

      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = unlocked ? 'pill-btn pill-primary' : 'util-btn';
      btn.disabled = !unlocked;
      btn.textContent = unlocked
        ? lvl.id === this.activeLevel.id
          ? 'Active'
          : lvl.isReference
            ? 'Open'
            : lvl.isExam
              ? 'Take Exam'
              : 'Start'
        : 'Locked';
      btn.addEventListener('click', () => {
        this.loadLevel(lvl.id);
        this.closeModals();
      });
      row.appendChild(btn);
      grid.appendChild(row);
    }

    this.modalBackdrop.classList.remove('hidden');
    this.modalLevels.classList.remove('hidden');
  }

  private openShopModal(): void {
    this.closeModals();
    document.getElementById('shop-coins-val')!.textContent = String(this.progress.coins);
    document.getElementById('shop-rank-val')!.textContent = getTechnicianRank(this.progress.xp).title;

    const tabsEl = document.getElementById('shop-filter-tabs')!;
    tabsEl.innerHTML = '';
    const shopTabs: Array<{ key: 'all' | ShopCategory; label: string }> = [
      { key: 'all', label: `All (${SHOP_ITEMS.length})` },
      { key: 'mat', label: 'Mats' },
      { key: 'motors', label: 'Motors' },
      { key: 'stack', label: 'Standoffs' },
      { key: 'grommets', label: 'Grommets' },
    ];
    for (const tab of shopTabs) {
      const tbtn = document.createElement('button');
      tbtn.type = 'button';
      tbtn.className = `filter-tab${this.activeShopFilter === tab.key ? ' active' : ''}`;
      tbtn.textContent = tab.label;
      tbtn.addEventListener('click', () => {
        this.activeShopFilter = tab.key;
        this.openShopModal();
      });
      tabsEl.appendChild(tbtn);
    }

    const grid = document.getElementById('shop-grid')!;
    grid.innerHTML = '';

    const filteredItems =
      this.activeShopFilter === 'all'
        ? SHOP_ITEMS
        : SHOP_ITEMS.filter((i) => i.category === this.activeShopFilter);

    let lastCat: ShopCategory | null = null;
    for (const item of filteredItems) {
      if (this.activeShopFilter === 'all' && item.category !== lastCat) {
        lastCat = item.category;
        const hdr = document.createElement('div');
        hdr.className = 'tier-group-header';
        hdr.textContent = SHOP_CATEGORY_LABELS[item.category];
        grid.appendChild(hdr);
      }

      const owned = this.progress.ownedShopIds.includes(item.id);
      const equipped =
        this.progress.equippedMatId === item.id ||
        this.progress.equippedMotorId === item.id ||
        this.progress.equippedStackId === item.id ||
        this.progress.equippedGrommetId === item.id;

      const row = document.createElement('div');
      row.className = 'shop-row';
      row.innerHTML = `
        <div class="shop-row-left">
          <div class="shop-swatch" style="background:${item.value}"></div>
          <div>
            <div class="row-title">${item.name}</div>
            <div class="row-sub">${item.description}</div>
          </div>
        </div>
      `;

      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = equipped ? 'util-btn' : 'pill-btn pill-primary';
      btn.disabled = equipped || (!owned && this.progress.coins < item.cost);
      btn.textContent = equipped ? 'Equipped' : owned ? 'Equip' : `◈ ${item.cost}`;
      btn.addEventListener('click', () => {
        const res = purchaseOrEquipShopItem(this.progress, item.id);
        if (res.ok) {
          this.progress = res.next;
          saveProgress(this.progress);
          this.applyShopCosmetics();
          this.elCoins.textContent = String(this.progress.coins);
          benchAudio.playSolderSnap();
          androidBridge.hapticSuccess();
          this.openShopModal();
        }
        this.showToast(res.message);
      });
      row.appendChild(btn);
      grid.appendChild(row);
    }

    this.modalBackdrop.classList.remove('hidden');
    this.modalShop.classList.remove('hidden');
  }

  private openCompleteModal(
    stars: 1 | 2 | 3,
    coinsDelta: number,
    xpDelta: number,
    summary: string,
    customBadge?: string,
    customHeading?: string,
  ): void {
    this.closeModals();
    document.getElementById('complete-badge')!.textContent = customBadge ?? 'BENCH VERIFIED';
    document.getElementById('complete-heading')!.textContent =
      customHeading ?? `Level ${this.activeLevel.number} Passed!`;
    document.getElementById('complete-stars')!.textContent = '★'.repeat(stars) + '☆'.repeat(3 - stars);
    document.getElementById('complete-summary')!.textContent = summary;
    document.getElementById('complete-rewards')!.textContent =
      coinsDelta > 0
        ? `+${coinsDelta} Coins  ·  +${xpDelta} Tech XP`
        : 'Mastered! Replay anytime or advance to the next build.';
    document.getElementById('complete-tip')!.textContent = `Real-World Transfer: ${this.activeLevel.realWorldTip}`;

    const nextLevel = LEVELS.find((l) => l.number === this.activeLevel.number + 1);
    const hasNext = Boolean(nextLevel && isLevelUnlocked(this.progress, nextLevel.id));
    const unlockedMasterRef =
      !this.activeLevel.isExam && !hasNext && areAllExercisesCompleted(this.progress);
    const nextBtn = document.getElementById('btn-complete-next')!;
    nextBtn.textContent = unlockedMasterRef
      ? 'Open Master Reference →'
      : this.activeLevel.isExam
        ? 'Next Exam →'
        : 'Next Exercise →';
    nextBtn.classList.toggle('hidden', !hasNext && !unlockedMasterRef);

    this.modalBackdrop.classList.remove('hidden');
    this.modalComplete.classList.remove('hidden');
  }

  private closeModals(): void {
    this.modalBackdrop.classList.add('hidden');
    this.modalBoards.classList.add('hidden');
    this.modalBetaflight.classList.add('hidden');
    this.modalLevels.classList.add('hidden');
    this.modalReference.classList.add('hidden');
    this.modalShop.classList.add('hidden');
    this.modalComplete.classList.add('hidden');
  }

  private showToast(msg: string): void {
    this.elToast.textContent = msg;
    this.elToast.classList.remove('hidden');
    if (this.toastTimer !== null) window.clearTimeout(this.toastTimer);
    this.toastTimer = window.setTimeout(() => {
      this.elToast.classList.add('hidden');
    }, 3000);
  }
}

window.addEventListener('DOMContentLoaded', () => {
  new DronePlayApp();
});
