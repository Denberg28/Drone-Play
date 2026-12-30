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
  recordLevelCompletion,
  saveProgress,
  type PlayerProgress,
} from './game/progression';
import { getNextWireHint } from './game/wireHints';
import { measureWithMultimeter, runContinuityCheck, simulateCircuit } from './sim/circuitEngine';
import {
  FC_BOARD_LIST,
  FC_BOARD_PROFILES,
  getEffectivePadLabel,
  getPadFunctionNote,
  GPS_MODULE_LIST,
  GPS_MODULE_PROFILES,
  PAD_BY_ID,
  WIRE_COLOR_HEX,
  WIRE_COLOR_LABELS,
} from './sim/hardwareCatalog';
import type {
  FcBoardId,
  GpsModuleId,
  HardwareSelection,
  MultimeterDialMode,
  MultimeterReading,
  RadioTxState,
  SimulationReport,
  Vec3,
  Wire,
  WireColor,
} from './sim/types';
import {
  DroneWorkbench3D,
  type BenchToolMode,
  type ViewLayout,
} from './scene/DroneWorkbench3D';

/* App — Main interactive workbench controller
   Owns active level session, Tap-to-Route waypoints, real FC/GPS board selection,
   UNI-T UT136B+ digital multimeter with 3D +/- probes, RC Radio Transmitter, CW/CCW indicators, 9g servo, and shop. */

const WIRE_COLORS: WireColor[] = ['red', 'black', 'yellow', 'green', 'blue', 'white', 'orange'];
const VTX_SA_PRESETS = ['R1 · 25mW', 'R4 · 200mW', 'R8 · 800mW'];

class DronePlayApp {
  private workbench: DroneWorkbench3D;
  private progress: PlayerProgress = loadProgress();
  private activeLevel: LevelDef = LEVELS[0];
  private wires: Wire[] = [];
  private undoStack: Wire[][] = [];
  private wireCounter = 1;

  private toolMode: BenchToolMode = 'wire';
  private selectedColor: WireColor = 'red';
  private activeFromPadId: string | null = null;
  private activeWaypoints: Vec3[] = [];
  private selectedWireId: string | null = null;

  private powered = false;
  private smokeStopperEnabled = true;

  // UNI-T UT136B+ Digital Multimeter state
  private meterOpen = false;
  private meterDial: MultimeterDialMode = 'CONT';
  private meterHold = false;
  private meterBacklight = false;
  private meterRedPadId: string | null = null;
  private meterBlackPadId: string | null = null;
  private meterActiveSlot: 'red' | 'black' = 'red';
  private meterHeldReading: MultimeterReading | null = null;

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
  private elProgressChip = document.getElementById('hud-progress-chip')!;
  private elCoins = document.getElementById('hud-coins')!;
  private elRank = document.getElementById('hud-rank')!;
  private elMissionTitle = document.getElementById('mission-title')!;
  private elMissionSubtitle = document.getElementById('mission-subtitle')!;
  private elMissionBody = document.getElementById('mission-body')!;
  private elCompactState = document.getElementById('compact-state-pill')!;
  private elTeleVolts = document.getElementById('tele-volts')!;
  private elTeleAmps = document.getElementById('tele-amps')!;
  private elTeleState = document.getElementById('tele-state')!;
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
  private elHintBox = document.getElementById('hint-box')!;
  private elRealWorldTip = document.getElementById('real-world-tip')!;
  private elRouteBar = document.getElementById('route-bar')!;
  private elRouteStatus = document.getElementById('route-status-text')!;
  private elToast = document.getElementById('bench-toast')!;

  // UNI-T UT136B+ DOM references
  private elUtDock = document.getElementById('ut136b-dock')!;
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
  private elPowerLabel = document.getElementById('power-label')!;
  private btnSmokeStopper = document.getElementById('btn-smoke-stopper')!;
  private elStopperLabel = document.getElementById('stopper-label')!;

  private modalBackdrop = document.getElementById('modal-backdrop')!;
  private modalBoards = document.getElementById('modal-boards')!;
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
    });

    window.__dronePlaySetPaused = (paused: boolean) => {
      this.workbench.setPaused(paused);
    };
    document.addEventListener('visibilitychange', () => {
      this.workbench.setPaused(document.hidden);
    });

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

  private bindUiEvents(): void {
    document.getElementById('btn-levels')!.addEventListener('click', () => this.openLevelsModal());
    document.getElementById('btn-boards')!.addEventListener('click', () => this.openBoardsModal());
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

    document.getElementById('btn-hint')!.addEventListener('click', () => this.triggerGuideHint());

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
    document.getElementById('btn-ut-close')!.addEventListener('click', () => this.toggleMultimeter(false));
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

    this.btnSmokeStopper.addEventListener('click', () => this.toggleSmokeStopper());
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
      if (next) {
        this.loadLevel(next.id);
      } else if (areAllExercisesCompleted(this.progress)) {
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

  private loadLevel(levelId: string): void {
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
        ? `Routing ${lbl} (${bends} bend${bends > 1 ? 's' : ''}) — tap destination pad`
        : `Routing ${lbl} — tap mat to bend, or tap target pad`;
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
    this.showToast(`Soldered ${fromLabel} ↔ ${label}`);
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
    this.elProbeBanner.innerHTML = `<strong>WIRE INSPECT:</strong> ${fromPad?.componentId.toUpperCase()} ${fromLabel} ↔ ${toPad?.componentId.toUpperCase()} ${toLabel} (${wire.color}). <button id="btn-inline-cut" class="text-btn" type="button">Cut Wire</button>`;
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

  /* App — Interactive UNI-T UT136B+ Digital Multimeter with 3D + Red / - Black Probes */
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
      benchAudio.playMeterDialClick();
      androidBridge.hapticTick();
      this.workbench.setMultimeterProbes(this.meterRedPadId, this.meterBlackPadId);
      this.refreshMultimeterDisplay(false);
      this.showToast('UNI-T UT136B+ ready — tap pads to place + Red and − Black probes!');
    } else {
      this.meterHold = false;
      this.meterHeldReading = null;
      this.workbench.setMultimeterProbes(null, null);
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
      this.workbench.setMultimeterProbes(null, null);
    } else {
      this.workbench.setMultimeterProbes(this.meterRedPadId, this.meterBlackPadId);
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
        powered: this.powered,
        smokeStopperEnabled: this.smokeStopperEnabled,
        hardware: this.getHardwareSelection(),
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
    document.getElementById('btn-ut-bl')!.classList.toggle('active-key', this.meterBacklight);
    benchAudio.playPadSelect();
  }

  private selectMeterProbeSlot(slot: 'red' | 'black'): void {
    this.meterActiveSlot = slot;
    if (this.toolMode !== 'probe') {
      this.setToolMode('probe');
    }
    benchAudio.playPadSelect();
    androidBridge.hapticTick();
    this.refreshMultimeterDisplay(false);
    this.showToast(
      slot === 'red'
        ? 'Tap any 3D pad to place + RED (VΩmA) probe'
        : 'Tap any 3D pad to place − BLACK (COM) probe',
    );
  }

  private placeMeterProbe(padId: string): void {
    if (this.meterActiveSlot === 'red') {
      this.meterRedPadId = padId;
      this.meterActiveSlot = 'black';
    } else {
      this.meterBlackPadId = padId;
      this.meterActiveSlot = 'red';
    }
    this.meterHold = false;
    this.meterHeldReading = null;
    this.workbench.setMultimeterProbes(this.meterRedPadId, this.meterBlackPadId);
    androidBridge.hapticTick();
    this.refreshMultimeterDisplay(true);
  }

  private swapMeterProbes(): void {
    const tmp = this.meterRedPadId;
    this.meterRedPadId = this.meterBlackPadId;
    this.meterBlackPadId = tmp;
    this.meterHold = false;
    this.meterHeldReading = null;
    this.workbench.setMultimeterProbes(this.meterRedPadId, this.meterBlackPadId);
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
    this.workbench.setMultimeterProbes(null, null);
    benchAudio.playWireCut();
    this.refreshMultimeterDisplay(false);
  }

  private runQuickXt60Probe(): void {
    this.meterRedPadId = 'esc:bat_pos';
    this.meterBlackPadId = 'esc:bat_neg';
    this.meterHold = false;
    this.meterHeldReading = null;
    this.meterDial = this.powered ? 'VDC' : 'CONT';
    this.workbench.setMultimeterProbes(this.meterRedPadId, this.meterBlackPadId);

    if (!this.powered) {
      const res = runContinuityCheck(this.wires);
      this.telemetry.continuityChecked = res.passed;
      this.elContinuityBanner.classList.remove('hidden', 'pass', 'fail');
      this.elContinuityBanner.classList.add(res.passed ? 'pass' : 'fail');
      this.elContinuityBanner.innerHTML = `<strong>UT136B+ XT60 CHECK: ${res.resistanceLabel}</strong><br/>${res.summary}`;
      if (!res.passed) {
        this.workbench.setHintPads(res.shortedPadIds);
      }
    }

    this.refreshMultimeterDisplay(true);
    this.recomputeAndRender();
  }

  private formatProbePadName(padId: string | null): string {
    if (!padId) return 'Tap 3D pad…';
    const pad = PAD_BY_ID[padId];
    if (!pad) return padId;
    return `${pad.componentId.toUpperCase()} ${this.padLabel(padId)}`;
  }

  private refreshMultimeterDisplay(playAudio: boolean): void {
    const reading =
      this.meterHold && this.meterHeldReading
        ? this.meterHeldReading
        : measureWithMultimeter(this.wires, {
            dialMode: this.meterDial,
            redPadId: this.meterRedPadId,
            blackPadId: this.meterBlackPadId,
            powered: this.powered,
            smokeStopperEnabled: this.smokeStopperEnabled,
            hardware: this.getHardwareSelection(),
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

    this.btnUtProbeRed.classList.toggle('active-slot', this.meterActiveSlot === 'red');
    this.btnUtProbeBlack.classList.toggle('active-slot', this.meterActiveSlot === 'black');
    this.elUtRedPadLabel.textContent = this.formatProbePadName(this.meterRedPadId);
    this.elUtBlackPadLabel.textContent = this.formatProbePadName(this.meterBlackPadId);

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

  private toggleSmokeStopper(): void {
    this.smokeStopperEnabled = !this.smokeStopperEnabled;
    this.btnSmokeStopper.classList.toggle('active', this.smokeStopperEnabled);
    this.btnSmokeStopper.setAttribute('aria-pressed', String(this.smokeStopperEnabled));
    this.elStopperLabel.textContent = `Stopper: ${this.smokeStopperEnabled ? 'ON' : 'OFF'}`;
    benchAudio.playPadSelect();
    androidBridge.hapticTick();
    if (!this.smokeStopperEnabled) {
      this.showToast('Warning: Smoke Stopper OFF — shorts will burn hardware!');
    }
    this.recomputeAndRender();
  }

  /** Plays authentic brushless motor stator beep signatures tied to exact electrical faults */
  private playMotorDiagnosticAudio(report: SimulationReport): void {
    if (report.smokeStopperTripped) {
      benchAudio.playSmokeStopperTrip();
      androidBridge.hapticFault();
      this.showToast('SMOKE STOPPER TRIPPED! Relay cut power — fix critical fault.');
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
      this.showToast('3 ESC beeps + DShot warning tone! Inspect UART/I2C/signal fault.');
      return;
    }

    // Real FPV ear check: ESC powered without FC power or DShot signal -> ONLY first 3 rising ESC beeps!
    const hasMotorsLevel = this.activeLevel.visibleComponents.includes('motor1');
    const fullFcAndSignalOk =
      report.subsystems.fcPowered && (!hasMotorsLevel || report.subsystems.escSignalsReady);

    if (fullFcAndSignalOk) {
      benchAudio.playMotorFullStartupBeeps();
      androidBridge.hapticSuccess();
      this.showToast('5-Tone BLHeli Motor Beep OK! ESC power + FC signal locked.');
    } else {
      benchAudio.playMotorEscOnlyBeeps();
      androidBridge.hapticTick();
      this.showToast('3 ESC Beeps ONLY! ESC has 4S power, but FC power or S1–S4 signal is missing.');
    }
  }

  private triggerMotorBeepDiagnostic(): void {
    const report = simulateCircuit(this.wires, {
      powered: this.powered,
      smokeStopperEnabled: this.smokeStopperEnabled,
      hardware: this.getHardwareSelection(),
      txState: this.txState,
    });
    if (!this.powered) {
      benchAudio.playMotorBeaconChirp();
      this.showToast('Power ON to hear live BLHeli motor startup & fault beep diagnostics!');
      return;
    }
    this.playMotorDiagnosticAudio(report);
  }

  private handleTxBindToggle(): void {
    const report = simulateCircuit(this.wires, {
      powered: this.powered,
      smokeStopperEnabled: this.smokeStopperEnabled,
      hardware: this.getHardwareSelection(),
      txState: this.txState,
    });
    if (!this.powered || !report.subsystems.elrsLinked || report.faults.length > 0) {
      benchAudio.playContinuityShortBeep();
      androidBridge.hapticFault();
      this.showToast('Power ON with clean ELRS RX wiring (4V5, G, crossed TX↔RX) first!');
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
    const report = simulateCircuit(this.wires, {
      powered: this.powered,
      smokeStopperEnabled: this.smokeStopperEnabled,
      hardware: this.getHardwareSelection(),
      txState: this.txState,
    });
    if (!report.subsystems.txBound || report.faults.length > 0) {
      benchAudio.playPadSelect();
      this.showToast('Bind 2.4GHz Radio Transmitter cleanly before ARMing!');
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
    const report = simulateCircuit(this.wires, {
      powered: this.powered,
      smokeStopperEnabled: this.smokeStopperEnabled,
      hardware: this.getHardwareSelection(),
      txState: this.txState,
    });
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
    const report = simulateCircuit(this.wires, {
      powered: this.powered,
      smokeStopperEnabled: this.smokeStopperEnabled,
      hardware: this.getHardwareSelection(),
      txState: this.txState,
    });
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
    const report = simulateCircuit(this.wires, {
      powered: this.powered,
      smokeStopperEnabled: this.smokeStopperEnabled,
      hardware: this.getHardwareSelection(),
      txState: this.txState,
    });

    if (this.powered) {
      if (report.smokeStopperTripped) this.telemetry.smokeStopperProtected = true;
      if (report.magicSmoke) this.telemetry.hadMagicSmoke = true;
      if (report.faults.length > 0) this.setPanelCollapsed(false);
      this.playMotorDiagnosticAudio(report);
    } else {
      benchAudio.playWireCut();
      this.showToast('LiPo unplugged — bench safe.');
    }

    this.recomputeAndRender();
  }

  private triggerGuideHint(): void {
    const hw = this.getHardwareSelection();
    const report = simulateCircuit(this.wires, {
      powered: this.powered,
      smokeStopperEnabled: this.smokeStopperEnabled,
      hardware: hw,
      txState: this.txState,
    });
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
    const report = simulateCircuit(this.wires, {
      powered: this.powered,
      smokeStopperEnabled: this.smokeStopperEnabled,
      hardware: this.getHardwareSelection(),
      txState: this.txState,
    });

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
        : `Lvl ${this.activeLevel.number} · ${this.activeLevel.title}`;
    this.elProgressChip.textContent = `${doneCount}/${evalRes.objectives.length}`;
    this.elCoins.textContent = String(this.progress.coins);
    this.elRank.textContent = rank.title;

    this.elMissionTitle.textContent = this.activeLevel.title;
    this.elMissionSubtitle.textContent = this.activeLevel.subtitle;
    this.elRealWorldTip.textContent = `Bench Skill: ${this.activeLevel.realWorldTip}`;

    this.elTeleVolts.textContent = `${report.batteryVoltage.toFixed(1)}V`;
    this.elTeleAmps.textContent = `${report.estimatedCurrentAmps.toFixed(2)}A`;

    // Motor Rotation Direction HUD Strip (CW / CCW + live REV indicator when 2 phases swapped)
    const hasMotors = this.activeLevel.visibleComponents.includes('motor1');
    this.elMotorDirBar.classList.toggle('hidden', !hasMotors);
    if (hasMotors) {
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
        noteEl.textContent = anyReversed ? 'REVERSED PHASE!' : 'Swap 2 wires to flip';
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

    let stateText = 'SAFE OFF';
    let stateClass = 'state-off';
    if (!report.powered) {
      stateText = 'SAFE OFF';
      stateClass = 'state-off';
    } else if (report.smokeStopperTripped) {
      stateText = 'TRIPPED';
      stateClass = 'state-warn';
    } else if (report.magicSmoke) {
      stateText = 'SMOKE!';
      stateClass = 'state-danger';
    } else if (report.faults.length > 0) {
      stateText = `${report.faults.length} FAULT${report.faults.length > 1 ? 'S' : ''}`;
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

    if (report.faults.length > 0) {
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
    const fcList = document.getElementById('fc-board-list')!;
    const gpsList = document.getElementById('gps-module-list')!;
    fcList.innerHTML = '';
    gpsList.innerHTML = '';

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

  private selectFcBoard(fcBoardId: FcBoardId): void {
    this.progress = { ...this.progress, selectedFcBoardId: fcBoardId };
    saveProgress(this.progress);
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
      `Active Hardware: ${fc.name} + ${gps.name} (switch boards anytime to update pad labels).`;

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
          ? `All ${total}/${total} exercises mastered — Full Connection Reference Sample UNLOCKED!`
          : `Progress: ${completed}/${total} exercises cleared. Complete all ${total} to unlock the Full Connection Reference Sample!`;
    }

    const tabsEl = document.getElementById('levels-filter-tabs')!;
    tabsEl.innerHTML = '';

    const tierTabs: Array<{ key: 'all' | LevelDifficulty; label: string }> = [
      { key: 'all', label: `All (${LEVELS.length})` },
      { key: 'beginner', label: 'Beginner' },
      { key: 'intermediate', label: 'Intermediate' },
      { key: 'advanced', label: 'Advanced' },
      { key: 'expert', label: 'Expert' },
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
      const starsStr = record ? '★'.repeat(record.stars) + '☆'.repeat(3 - record.stars) : '☆☆☆';
      const tierInfo = DIFFICULTY_META[lvl.difficulty];

      const metaText = lvl.isSandbox
        ? 'All 12 Parts · Unlimited Wiring'
        : lvl.isReference
          ? unlocked
            ? 'UNLOCKED · Pre-Wired 12-Part 3D Blueprint + Pinout Chart'
            : `Complete all ${total} exercises to unlock (${completed}/${total} done)`
          : `${starsStr} · Reward: +${lvl.coinReward} coins · ${lvl.skillFocus}`;

      const row = document.createElement('div');
      row.className = `level-row${lvl.id === this.activeLevel.id ? ' current' : ''}${unlocked ? '' : ' locked'}`;
      row.innerHTML = `
        <div>
          <div class="row-title"><span class="tier-badge ${tierInfo.badgeClass}">${tierInfo.label}</span>${lvl.isSandbox ? 'Sandbox' : lvl.isReference ? 'Master Sample' : `Lvl ${lvl.number}`} · ${lvl.title}</div>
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
  ): void {
    this.closeModals();
    document.getElementById('complete-heading')!.textContent = `Level ${this.activeLevel.number} Passed!`;
    document.getElementById('complete-stars')!.textContent = '★'.repeat(stars) + '☆'.repeat(3 - stars);
    document.getElementById('complete-summary')!.textContent = summary;
    document.getElementById('complete-rewards')!.textContent =
      coinsDelta > 0
        ? `+${coinsDelta} Coins  ·  +${xpDelta} Tech XP`
        : 'Mastered! Replay anytime or advance to the next build.';
    document.getElementById('complete-tip')!.textContent = `Real-World Transfer: ${this.activeLevel.realWorldTip}`;

    const hasNext = LEVELS.some((l) => l.number === this.activeLevel.number + 1);
    const unlockedMasterRef = !hasNext && areAllExercisesCompleted(this.progress);
    const nextBtn = document.getElementById('btn-complete-next')!;
    nextBtn.textContent = unlockedMasterRef ? 'Open Master Reference →' : 'Next Exercise →';
    nextBtn.classList.toggle('hidden', !hasNext && !unlockedMasterRef);

    this.modalBackdrop.classList.remove('hidden');
    this.modalComplete.classList.remove('hidden');
  }

  private closeModals(): void {
    this.modalBackdrop.classList.add('hidden');
    this.modalBoards.classList.add('hidden');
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
